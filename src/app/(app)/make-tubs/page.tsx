'use client';
import { useEffect, useState, useCallback, useMemo } from 'react';
import { createClient } from '@/lib/supabase';
import toast from 'react-hot-toast';
import ScreenHeader from '@/components/ScreenHeader';
import LoadingSpinner from '@/components/LoadingSpinner';
import ConfirmModal from '@/components/ConfirmModal';
import { parseSupabaseError, formatNumber } from '@/lib/utils';
import { Box, Info, AlertTriangle } from 'lucide-react';

interface FgSku {
  fg_sku_id: number;
  product_name: string;
  unit: string;
  qty_on_hand: number;
}

interface ShortItem { name: string; unit: string; on_hand: number }
interface ProductionResult {
  units: number;
  litres: number;
  recipe_found: boolean;
  short_items: ShortItem[];
}

const PRODUCTION_FORMATS = ['4L Bulk', '12 Cups', '12 Square', '500ml', '150ml', '50 ml Samples'];
const SAMPLES_PER_DOZEN = 12;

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
  const [selectedSku, setSelectedSku] = useState<FgSku | null>(null);
  const [qty, setQty] = useState('');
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
    setSelectedSku(null);
    setQty('');
    setNote('');
  }

  function handleFlavourChange(name: string) {
    setSelectedFlavour(name);
    setSelectedSku(null);
    setQty('');
    setNote('');
  }

  function handleSkuSelect(s: FgSku) {
    setSelectedSku(s);
    setQty('');
    setNote('');
  }

  const names = labels(selectedSku?.unit);
  const factor = countFactor(selectedSku?.unit);
  const counted = parseFloat(qty) || 0;
  const canSubmit = !!selectedSku && counted > 0;
  const plural = (n: number) => (n !== 1 ? names.many : names.one);

  async function handleSubmit() {
    if (!selectedSku || !canSubmit) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/record-production', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fg_sku_id: selectedSku.fg_sku_id,
          units: counted * factor,
          note: note || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unknown error');

      const result = json as ProductionResult;
      toast.success(`${counted} ${plural(counted)} of ${selectedSku.product_name} added to stock`);
      if (!result.recipe_found) {
        toast('No recipe for this flavour, so no ingredients were deducted.', { icon: '⚠️', duration: 7000 });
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

  return (
    <div className="space-y-4">
      <ScreenHeader
        icon={Box} iconColor="text-pink-500"
        title="Production"
        description="Record what was made. Bulks, 12 cups and samples are each counted on their own. Ingredients are deducted from the recipe."
      />

      <div className="card space-y-5">

        {/* Step 1: Flavour */}
        <div>
          <label className="label-text block mb-1">Flavour</label>
          <select value={selectedFlavour} onChange={e => handleFlavourChange(e.target.value)} className="input-field">
            <option value="">— Select a flavour —</option>
            {flavours.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>

        {/* Step 2: Format chips */}
        {selectedFlavour && flavourSkus.length > 0 && (
          <div>
            <label className="label-text block mb-2">Format</label>
            <div className="flex flex-wrap gap-2">
              {flavourSkus.map(s => (
                <button
                  key={s.fg_sku_id}
                  onClick={() => handleSkuSelect(s)}
                  className={`px-4 py-2.5 rounded-xl border-2 text-sm font-semibold transition-all touch-manipulation ${
                    selectedSku?.fg_sku_id === s.fg_sku_id
                      ? 'border-pink-500 bg-pink-50 text-pink-700'
                      : 'border-gray-200 bg-surface text-gray-700 hover:border-pink-300'
                  }`}
                >
                  <span>{s.unit}</span>
                  <span className="block text-xs font-normal text-gray-400 mt-0.5">
                    In stock: {formatNumber(s.qty_on_hand / countFactor(s.unit), 2)} {labels(s.unit).many}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 3: Quantity */}
        {selectedSku && (
          <>
            <div className="rounded-xl bg-gray-50 border border-gray-200 px-4 py-3 flex items-center justify-between">
              <p className="text-sm text-gray-500">Current stock — {selectedSku.unit}</p>
              <p className="text-lg font-bold text-gray-900">
                {formatNumber(selectedSku.qty_on_hand / factor, 2)} {names.many}
              </p>
            </div>

            <div className="rounded-2xl border border-pink-200 bg-pink-50 p-4 space-y-3">
              <p className="text-sm font-bold text-pink-800">How many {names.many.toLowerCase()} were made?</p>
              <div className="flex items-center gap-3">
                <input
                  type="number" min="0" step="1"
                  value={qty}
                  onChange={e => setQty(e.target.value)}
                  onWheel={e => e.currentTarget.blur()}
                  placeholder="e.g. 10"
                  className="input-field flex-1"
                />
                <span className="text-sm font-semibold text-pink-700 shrink-0">{names.many}</span>
              </div>
              <div className="rounded-xl px-3 py-2 text-xs flex items-start gap-2 bg-surface text-pink-700 border border-pink-200">
                <Info size={14} className="shrink-0 mt-0.5" />
                <span>Ingredients are deducted from this flavour&apos;s recipe. Nothing else to enter.</span>
              </div>
            </div>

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
                Record {counted} {plural(counted)} of {selectedSku.product_name}
              </button>
            )}
          </>
        )}
      </div>

      {showConfirm && selectedSku && (
        <ConfirmModal
          title="Confirm Production"
          message={
            <div className="space-y-3">
              <p className="text-xl font-bold text-gray-900">
                {counted} {plural(counted)} of {selectedSku.product_name}
              </p>
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-sm text-blue-800 flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>Added to finished stock. Ingredients are deducted from the recipe.</span>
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
