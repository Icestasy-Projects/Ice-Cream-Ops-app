/**
 * POST /api/record-production
 * Records what the factory made for one flavour (all formats together) and deducts raw materials
 * from the flavour's recipe. Bulks made are floored to a multiple of 10 first (raw materials go in
 * per lot of 10 bulks and aeration gives 10 to 15), so 33 bulks deducts ingredients for 30.
 * Smaller packs count as bulks by volume. Prep stock is not used.
 *
 * Body: { items: [{ fg_sku_id, units }], note? }  (units: bulks, 12-cup packs, 500ml, 150ml or single samples)
 */
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { serviceClient } from '@/lib/serviceClient';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/requireRole';
import { logAudit } from '@/lib/audit';

const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://acngdpcpxburkzqxjpbf.supabase.co').trim();

export async function POST(req: NextRequest) {
  try {
    const guard = await requireRole(['factory'], 'record-production');
    if (!guard.ok) return guard.response;

    const body = await req.json() as { items?: { fg_sku_id?: number; units?: number }[]; note?: string | null };
    const items = (body.items || []).map(i => ({ fg_sku_id: Number(i.fg_sku_id), units: Number(i.units) }));
    if (!items.length) {
      return NextResponse.json({ error: 'Enter a quantity for at least one format' }, { status: 400 });
    }
    for (const i of items) {
      if (!Number.isInteger(i.fg_sku_id) || i.fg_sku_id <= 0) {
        return NextResponse.json({ error: 'fg_sku_id is required' }, { status: 400 });
      }
      if (!Number.isFinite(i.units) || i.units <= 0) {
        return NextResponse.json({ error: 'Quantity must be greater than 0' }, { status: 400 });
      }
    }

    const admin = serviceClient();
    const { data, error } = await admin.schema('production').rpc('record_production', {
      p_items: items,
      p_user_id: guard.userId,
      p_note: body.note ?? null,
    });
    if (error) throw new Error(error.message);

    await logAudit({
      action: 'record_production', actorId: guard.userId, actorRole: guard.role,
      entity: 'fg_units', entityId: String((data as { fg_unit_ids?: number[] })?.fg_unit_ids?.[0] ?? ''),
      detail: { items, bulks_charged: (data as { bulks_charged?: number })?.bulks_charged },
    });
    return NextResponse.json(data);
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
