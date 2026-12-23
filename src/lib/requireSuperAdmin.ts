import { createServerComponentClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { logAudit } from './audit';

/**
 * Guard for /api/admin/* route handlers. Call at the top of every handler:
 *
 *   const denied = await requireSuperAdmin();
 *   if (denied) return denied;
 *
 * Returns null when the caller is a logged-in super_admin, otherwise a 401/403 response.
 * Fails closed: any error while checking the role is treated as "not authorised".
 */
export async function requireSuperAdmin(): Promise<NextResponse | null> {
  try {
    const cookieStore = cookies();
    const supabase = createServerComponentClient({ cookies: () => cookieStore });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });

    const { data: profile } = await supabase
      .schema('production').from('user_profiles')
      .select('role').eq('user_id', user.id).maybeSingle();
    if (profile?.role !== 'super_admin') {
      await logAudit({ action: 'access_denied', actorId: user.id, actorRole: (profile?.role as string | undefined) ?? null, entity: 'admin route', detail: { needed: ['super_admin'] } });
      return NextResponse.json({ error: 'Not authorised' }, { status: 403 });
    }
    return null;
  } catch {
    return NextResponse.json({ error: 'Not authorised' }, { status: 403 });
  }
}
