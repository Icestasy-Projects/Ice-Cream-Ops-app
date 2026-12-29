import { createClient } from '@supabase/supabase-js';
import { headers } from 'next/headers';

export const ACTOR_HEADER = 'X-Actor-Auth-Id';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Who is making this request, as set by the middleware from the signed-in session (never from the caller). */
export function currentActor(): string | null {
  try {
    const id = headers().get('x-actor-id');
    return id && UUID.test(id) ? id.toLowerCase() : null;
  } catch {
    return null; // not inside a request
  }
}

/**
 * The service-role database client for server routes. It sends the signed-in person's login id on every call, and the
 * audit triggers record it (public.audit_actor()), so a change made through a server route shows who made it.
 */
export function serviceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://acngdpcpxburkzqxjpbf.supabase.co').trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const actor = currentActor();
  return createClient(url, key, actor ? { global: { headers: { [ACTOR_HEADER]: actor } } } : undefined);
}
