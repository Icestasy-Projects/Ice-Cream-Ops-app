/**
 * POST /api/record-production
 * Records what the factory made for one flavour and format, and deducts raw materials from the
 * flavour's recipe (litres made / batch yield x recipe quantity). Prep stock is not used.
 *
 * Body: { fg_sku_id, units, note? }  (units: bulks, 12-cup packs, 500ml, 150ml or single samples)
 */
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/requireRole';
import { logAudit } from '@/lib/audit';

const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://acngdpcpxburkzqxjpbf.supabase.co').trim();

export async function POST(req: NextRequest) {
  try {
    const guard = await requireRole(['factory'], 'record-production');
    if (!guard.ok) return guard.response;

    const body = await req.json() as { fg_sku_id?: number; units?: number; note?: string | null };
    const fgSkuId = Number(body.fg_sku_id);
    const units = Number(body.units);
    if (!Number.isInteger(fgSkuId) || fgSkuId <= 0) {
      return NextResponse.json({ error: 'fg_sku_id is required' }, { status: 400 });
    }
    if (!Number.isFinite(units) || units <= 0) {
      return NextResponse.json({ error: 'Quantity must be greater than 0' }, { status: 400 });
    }

    const admin = createSupabaseClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const { data, error } = await admin.schema('production').rpc('record_production', {
      p_fg_sku_id: fgSkuId,
      p_units: units,
      p_user_id: guard.userId,
      p_note: body.note ?? null,
    });
    if (error) throw new Error(error.message);

    await logAudit({
      action: 'record_production', actorId: guard.userId, actorRole: guard.role,
      entity: 'fg_units', entityId: String((data as { fg_unit_id?: number })?.fg_unit_id ?? ''),
      detail: { fg_sku_id: fgSkuId, units },
    });
    return NextResponse.json(data);
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
