import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { serviceClient } from '@/lib/serviceClient';
import { createServerComponentClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { randomInt } from 'crypto';

// Unambiguous characters only (no 0/O, 1/l/I) so it can be read out or typed from a message.
const PW_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
function generateTempPassword(length = 12): string {
  let out = '';
  for (let i = 0; i < length; i++) out += PW_ALPHABET[randomInt(PW_ALPHABET.length)];
  return out;
}

function errMsg(e: unknown): string {
  if (!e) return 'Unknown error';
  if (typeof e === 'string') return e;
  if (typeof e === 'object') {
    const o = e as Record<string, unknown>;
    if (o.message && typeof o.message === 'string') return o.message;
    if (o.msg && typeof o.msg === 'string') return o.msg;
    const s = JSON.stringify(e);
    return s === '{}' ? 'Supabase returned an empty error — check SUPABASE_SERVICE_ROLE_KEY in Vercel env vars' : s;
  }
  return String(e);
}

export async function POST(req: NextRequest) {
  try {
    const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    // Verify caller is authenticated and is a super_admin
    const cookieStore = cookies();
    const supabase = createServerComponentClient({ cookies: () => cookieStore });
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
    }

    const { data: profile } = await supabase
      .schema('production')
      .from('user_profiles')
      .select('role')
      .eq('user_id', user.id)
      .maybeSingle();

    if (profile?.role !== 'super_admin') {
      return NextResponse.json({ error: 'Only Super Admins can create users' }, { status: 403 });
    }

    const { full_name, email, role } = await req.json();

    if (!full_name || !email || !role) {
      return NextResponse.json({ error: 'full_name, email, and role are required' }, { status: 400 });
    }

    const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://acngdpcpxburkzqxjpbf.supabase.co';
    const adminClient = serviceClient();

    // Check if auth user already exists (e.g. registered via sales app)
    const { data: existingUsers } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
    const existingUser = existingUsers?.users?.find(u => u.email?.toLowerCase() === email.toLowerCase());

    let newUserId: string;
    let tempPassword: string | null = null;

    if (existingUser) {
      // User already has an auth account — just link them to this ops profile
      newUserId = existingUser.id;
    } else {
      // Create a new auth account with a random one-time password (shown once to the admin)
      tempPassword = generateTempPassword();
      const createRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
          'apikey': SERVICE_ROLE_KEY,
        },
        body: JSON.stringify({ email, password: tempPassword, email_confirm: true }),
      });

      const createBody = await createRes.json();

      if (!createRes.ok || !createBody.id) {
        return NextResponse.json({
          error: createBody.msg || createBody.message || createBody.error_description || JSON.stringify(createBody),
          raw: JSON.stringify(createBody),
          status_code: createRes.status,
        }, { status: 400 });
      }

      newUserId = createBody.id;
    }

    const { error: profileError } = await adminClient
      .schema('production')
      .from('user_profiles')
      .upsert({
        user_id: newUserId,
        role,
        full_name,
        email,
        must_change_password: true,
      }, { onConflict: 'user_id' });

    if (profileError) {
      // Only roll back auth user deletion if we just created it
      if (!existingUser) {
        await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${newUserId}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${SERVICE_ROLE_KEY}`, 'apikey': SERVICE_ROLE_KEY },
        });
      }
      return NextResponse.json({ error: errMsg(profileError) }, { status: 500 });
    }

    return NextResponse.json({ success: true, user_id: newUserId, linked_existing: !!existingUser, temp_password: tempPassword });
  } catch (e: unknown) {
    return NextResponse.json({ error: errMsg(e) }, { status: 500 });
  }
}
