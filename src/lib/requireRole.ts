import { createServerComponentClient } from '@supabase/auth-helpers-nextjs';
import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { logAudit } from './audit';

export type OpsRole = 'kitchen' | 'factory' | 'super_admin';

export type RoleGuard =
  | { ok: true; userId: string; role: OpsRole }
  | { ok: false; response: NextResponse };

/**
 * Guard for Ops route handlers that are not super_admin-only. Call first in every handler:
 *
 *   const guard = await requireRole(['kitchen'], 'make-prep');
 *   if (!guard.ok) return guard.response;
 *
 * `allowed` lists the roles that may use the route; super_admin is always allowed. An empty list
 * means super_admin only. A login with no Ops profile (for example someone who only has an
 * Order Desk login) is refused with 403. Fails closed: any error while checking is a refusal.
 * Refusals are written to the audit log.
 */
export async function requireRole(allowed: OpsRole[], action: string): Promise<RoleGuard> {
  let userId: string | null = null;
  let role: string | null = null;
  try {
    const cookieStore = cookies();
    const supabase = createServerComponentClient({ cookies: () => cookieStore });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { ok: false, response: NextResponse.json({ error: 'Not logged in' }, { status: 401 }) };
    userId = user.id;

    const { data: profile } = await supabase
      .schema('production').from('user_profiles')
      .select('role').eq('user_id', user.id).maybeSingle();
    role = (profile?.role as string | undefined) ?? null;

    const ok = role === 'super_admin' || (role !== null && (allowed as string[]).includes(role));
    if (ok) return { ok: true, userId: user.id, role: role as OpsRole };
  } catch {
    /* fall through: fail closed */
  }

  let ip: string | null = null;
  try { ip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() ?? null; } catch { /* ignore */ }
  await logAudit({
    action: 'access_denied', actorId: userId, actorRole: role,
    entity: action, detail: { needed: [...allowed, 'super_admin'] }, ip,
  });
  return { ok: false, response: NextResponse.json({ error: 'Not authorised' }, { status: 403 }) };
}
