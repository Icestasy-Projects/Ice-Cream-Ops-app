'use client';
import { useEffect, useState, useCallback, useMemo } from 'react';
import { createClient } from '@/lib/supabase';
import toast from 'react-hot-toast';
import ScreenHeader from '@/components/ScreenHeader';
import LoadingSpinner from '@/components/LoadingSpinner';
import ConfirmModal from '@/components/ConfirmModal';
import { parseSupabaseError, formatNumber } from '@/lib/utils';
import { Info, AlertTriangle } from 'lucide-react';

interface FgSku {
  fg_sku_id: number;
  product_name: string;
  unit: string;
  qty_on_hand: number;
}

interface ShortItem { name: string; unit: string; on_hand: number }
interface ProductionResult {
  bulks_made: number;
  bulks_charged: number;
  lots: number;
  over_max: boolean;
  recipe_found: boolean;
  short_items: ShortItem[];
}

const PRODUCTION_FORMATS = ['4L Bulk', '12 Cups', '12 Square', '500ml', '150ml', '50 ml Samples'];
const SAMPLES_PER_DOZEN = 12;

// Raw materials go in per lot of 10 bulks; aeration makes a lot give 10 to 15 bulks.
const LOT_BULKS = 10;
const MAX_LOT_YIELD = 15;
// Bulks (4 L) in one stocked unit, by volume: 12 cups = 12 x 150 ml, and so on.
const BULKS_PER_UNIT: Record<string, number> = {
  '4L Bulk': 1, '12 Cups': 0.45, '500ml': 0.125, '150ml': 0.0375, '50 ml Samples': 0.0125,
};

// Names shown on the page for each stock unit
function labels(unit: string | undefined) {
  if (unit === '4L Bulk') return { one: 'Bulk', many: 'Bulks' };
  if (unit === '12 Cups' || unit === '12 Square') return { one: 'Cup pack', many: 'Cup packs' };
  if (unit === '500ml') return { one: 'Tub', many: 'Tubs' };
  if (unit === '150ml') return { one: 'Cup', many: 'Cups' };
  if (unit === '50 ml Samples') return { one: 'Sample dozen', many: 'Sample dozens' };
  return { one: 'unit', many: 'units' };
}

// Counted units per stocked unit: the factory counts samples in dozens, stock is one per sample
const countFactor = (unit: string | undefined) => (unit === '50 ml Samples' ? SAMPLES_PER_DOZEN : 1);

export default function ProductionPage() {
  const supabase = createClient();

  const [skus, setSkus] = useState<FgSku[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFlavour, setSelectedFlavour] = useState('');
  const [qtys, setQtys] = useState<Record<number, string>>({});
  const [note, setNote] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadSkus = useCallback(async () => {
    const { data } = await supabase
      .schema('production')
      .from('v_fg_stock')
      .select('fg_sku_id, product_name, unit, qty_on_hand')
      .order('product_name');
    setSkus((data || []).map((r: Record<string, unknown>) => ({
      fg_sku_id: r.fg_sku_id as number,
      product_name: r.product_name as string,
      unit: r.unit as string,
      qty_on_hand: (r.qty_on_hand as number) || 0,
    })));
    setLoading(false);
  }, [supabase]);

  useEffect(() => { loadSkus(); }, [loadSkus]);

  const flavours = useMemo(() =>
    Array.from(new Set(skus.map(s => s.product_name))).sort(), [skus]);

  const flavourSkus = useMemo(() =>
    skus.filter(s => s.product_name === selectedFlavour && PRODUCTION_FORMATS.includes(s.unit))
      .sort((a, b) => PRODUCTION_FORMATS.indexOf(a.unit) - PRODUCTION_FORMATS.indexOf(b.unit)),
    [skus, selectedFlavour]
  );

  function reset() {
    setSelectedFlavour('');
    setQtys({});
    setNote('');
  }

  function handleFlavourChange(name: string) {
    setSelectedFlavour(name);
    setQtys({});
    setNote('');
  }

  // What was entered, per format
  const entries = flavourSkus
    .map(s => ({ sku: s, counted: parseFloat(qtys[s.fg_sku_id] || '') || 0 }))
    .filter(e => e.counted > 0);
  const canSubmit = entries.length > 0;

  // Preview of the rule the server applies: bulks made, floored to whole lots of 10
  const bulksMade = entries.reduce((sum, e) => sum + e.counted * countFactor(e.sku.unit) * (BULKS_PER_UNIT[e.sku.unit] ?? 0), 0);
  // 10 or more: whole lots of 10. From 1 up to 10: one lot (some flavours give under 10 per lot). Under 1: nothing.
  const lots = bulksMade >= LOT_BULKS ? Math.floor(bulksMade / LOT_BULKS + 1e-9) : bulksMade >= 1 ? 1 : 0;
  const bulksCharged = lots * LOT_BULKS;
  const overMax = lots > 0 && bulksMade / lots > MAX_LOT_YIELD;
  const fmt = (n: number) => formatNumber(n, Number.isInteger(n) ? 0 : 2);
  const summary = entries.map(e => `${e.counted} ${(e.counted !== 1 ? labels(e.sku.unit).many : labels(e.sku.unit).one).toLowerCase()}`).join(', ');

  async function handleSubmit() {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/record-production', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: entries.map(e => ({ fg_sku_id: e.sku.fg_sku_id, units: e.counted * countFactor(e.sku.unit) })),
          note: note || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unknown error');

      const result = json as ProductionResult;
      toast.success(`${summary} of ${selectedFlavour} added to stock`);
      if (!result.recipe_found) {
        toast('No recipe for this flavour, so no ingredients were deducted.', { icon: '⚠️', duration: 7000 });
      } else if (result.lots === 0) {
        toast('Under 1 bulk made, so no ingredients were deducted.', { icon: 'ℹ️', duration: 7000 });
      } else if (result.short_items?.length) {
        toast(
          `Ingredient stock is below zero for ${result.short_items.map(i => i.name).join(', ')}. Check the receipts.`,
          { icon: '⚠️', duration: 9000 }
        );
      }
      setShowConfirm(false);
      reset();
      await loadSkus();
    } catch (e: unknown) {
      toast.error(parseSupabaseError(e instanceof Error ? e.message : String(e)));
      setShowConfirm(false);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <LoadingSpinner text="Loading products..." />;

  const ingredientLine = !canSubmit ? null : lots === 0
    ? 'Under 1 bulk: no ingredients are deducted.'
    : `Ingredients are deducted for ${fmt(bulksCharged)} bulks (${lots} ${lots === 1 ? 'lot' : 'lots'} of ${LOT_BULKS}).`;

  return (
    <div className="space-y-4">
      <ScreenHeader title="Production" />

      <div className="card space-y-5">

        {/* Step 1: Flavour */}
        <div>
          <label className="label-text block mb-1">Flavour</label>
          <select value={selectedFlavour} onChange={e => handleFlavourChange(e.target.value)} className="input-field">
            <option value="">— Select a flavour —</option>
            {flavours.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>

        {/* Step 2: what was made, per format */}
        {selectedFlavour && flavourSkus.length > 0 && (
          <div className="space-y-3">
            <p className="label-text">How many were made?</p>
            {flavourSkus.map(s => {
              const names = labels(s.unit);
              return (
                <div key={s.fg_sku_id} className="rounded-2xl border border-pink-200 bg-pink-50 p-3 flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-pink-800">{names.many}</p>
                    <p className="text-xs text-gray-500">{s.unit} · in stock {formatNumber(s.qty_on_hand / countFactor(s.unit), 2)}</p>
                  </div>
                  <input
                    type="number" min="0" step="1" inputMode="numeric"
                    value={qtys[s.fg_sku_id] || ''}
                    onChange={e => setQtys(q => ({ ...q, [s.fg_sku_id]: e.target.value }))}
                    onWheel={e => e.currentTarget.blur()}
                    placeholder="0"
                    aria-label={`${names.many} made`}
                    className="input-field w-28 text-right"
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* What will be deducted */}
        {canSubmit && (
          <div className="rounded-xl px-4 py-3 text-sm bg-surface text-pink-800 border border-pink-200 space-y-1">
            <p className="font-bold flex items-center gap-2"><Info size={14} className="shrink-0" /> {fmt(bulksMade)} bulks made in total</p>
            <p>{ingredientLine}</p>
            {lots > 0 && bulksMade > bulksCharged && bulksMade >= LOT_BULKS && (
              <p className="text-xs text-gray-500">The extra {fmt(bulksMade - bulksCharged)} come from aeration and are not charged.</p>
            )}
            {overMax && (
              <p className="text-xs font-semibold text-amber-700 flex items-start gap-1.5">
                <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                One lot gives at most {MAX_LOT_YIELD} bulks, so {fmt(bulksMade)} looks too high. Check the count.
              </p>
            )}
          </div>
        )}

        {selectedFlavour && flavourSkus.length > 0 && (
          <>
            <div>
              <label className="label-text block mb-1">Note <span className="text-gray-400 font-normal">(optional)</span></label>
              <textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="Any notes..."
                className="input-field"
                rows={2}
              />
            </div>

            {canSubmit && (
              <button onClick={() => setShowConfirm(true)} className="btn-primary w-full">
                Record production of {selectedFlavour}
              </button>
            )}
          </>
        )}
      </div>

      {showConfirm && canSubmit && (
        <ConfirmModal
          title="Confirm Production"
          message={
            <div className="space-y-3">
              <p className="text-xl font-bold text-gray-900">{selectedFlavour}</p>
              <p className="text-sm text-gray-700">{summary}</p>
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-sm text-blue-800 flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>Added to finished stock. {ingredientLine}</span>
              </div>
            </div>
          }
          confirmLabel="Yes, Record Production"
          onConfirm={handleSubmit}
          onCancel={() => setShowConfirm(false)}
          loading={submitting}
        />
      )}
    </div>
  );
}
