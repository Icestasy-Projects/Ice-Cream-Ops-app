import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { serviceClient } from '@/lib/serviceClient';
import { NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/lib/requireSuperAdmin';

const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://acngdpcpxburkzqxjpbf.supabase.co').trim();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function adminClient(): any {
  return serviceClient();
}

export async function GET() {
  const denied = await requireSuperAdmin();
  if (denied) return denied;
  try {
    const admin = adminClient();
    const { data, error } = await admin.schema('production').from('prep_products')
      .select('id, name').eq('status', 'active').order('name');
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ items: data || [] });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
