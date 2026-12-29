import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { serviceClient } from '@/lib/serviceClient';
import { createServerComponentClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/lib/requireSuperAdmin';

const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://acngdpcpxburkzqxjpbf.supabase.co').trim();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function adminClient(): any {
  return serviceClient();
}

async function checkAuth() {
  const cookieStore = cookies();
  const supabase = createServerComponentClient({ cookies: () => cookieStore });
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

// POST — create a new rm_item (and optionally a new category)
export async function POST(req: NextRequest) {
  const denied = await requireSuperAdmin();
  if (denied) return denied;
  try {
    const user = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });

    const { name, unit, category_id, new_category_name } = await req.json() as {
      name: string; unit: string; category_id: number | null; new_category_name?: string;
    };
    if (!name?.trim() || !unit?.trim()) {
      return NextResponse.json({ error: 'name and unit are required' }, { status: 400 });
    }

    const admin = adminClient();
    let catId: number | null = category_id ?? null;

    if (new_category_name?.trim()) {
      const { data: newCat, error: catErr } = await admin.schema('production').from('rm_categories')
        .insert({ name: new_category_name.trim() }).select('id').single();
      if (catErr || !newCat) return NextResponse.json({ error: catErr?.message || 'Failed to create category' }, { status: 500 });
      catId = newCat.id;
    }

    const { error } = await admin.schema('production').from('rm_items').insert({
      name: name.trim(), unit: unit.trim(), category_id: catId, is_stockable: true, reorder_level: 0, status: 'active',
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

// PATCH — update an rm_item
export async function PATCH(req: NextRequest) {
  const denied = await requireSuperAdmin();
  if (denied) return denied;
  try {
    const user = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });

    const { id, name, unit, category_id } = await req.json() as {
      id: number; name: string; unit: string; category_id: number | null;
    };
    if (!id || !name?.trim() || !unit?.trim()) {
      return NextResponse.json({ error: 'id, name and unit are required' }, { status: 400 });
    }

    const admin = adminClient();
    const { error } = await admin.schema('production').from('rm_items')
      .update({ name: name.trim(), unit: unit.trim(), category_id: category_id ?? null })
      .eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

// DELETE — remove an rm_item and its dependents
export async function DELETE(req: NextRequest) {
  const denied = await requireSuperAdmin();
  if (denied) return denied;
  try {
    const user = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get('id'));
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

    const admin = adminClient();
    await admin.schema('production').from('prep_recipes').delete().eq('rm_item_id', id);
    await admin.schema('production').from('rm_costs').delete().eq('rm_item_id', id);

    const { error } = await admin.schema('production').from('rm_items').delete().eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
