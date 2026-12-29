import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { serviceClient } from '@/lib/serviceClient';
import { createServerComponentClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://acngdpcpxburkzqxjpbf.supabase.co';

// Sets the signed-in user's new password and clears their "must change password" flag.
// Done on the server because user_profiles only allows users to read their own row; a
// browser-side update is silently ignored, which left people stuck on the change-password page.
export async function POST(req: Request) {
  try {
    const supabase = createServerComponentClient({ cookies: () => cookies() });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 8) {
      return NextResponse.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
    }

    const admin = serviceClient();
    const { error: passError } = await admin.auth.admin.updateUserById(user.id, { password });
    if (passError) return NextResponse.json({ error: passError.message }, { status: 400 });

    // Only now, with the password really changed, drop the flag.
    const { data: updated, error: flagError } = await admin.schema('production').from('user_profiles')
      .update({ must_change_password: false }).eq('user_id', user.id).select('user_id');
    if (flagError) return NextResponse.json({ error: flagError.message }, { status: 500 });
    if (!updated?.length) return NextResponse.json({ error: 'No profile found for this account.' }, { status: 404 });

    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
