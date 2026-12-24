'use client';
import { useEffect, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase';
import { useUser } from '@/hooks/useUser';
import toast from 'react-hot-toast';
import ScreenHeader from '@/components/ScreenHeader';
import LoadingSpinner from '@/components/LoadingSpinner';
import ConfirmModal from '@/components/ConfirmModal';
import { parseSupabaseError, formatNumber } from '@/lib/utils';
import { CheckCircle, ChevronDown, ArrowRight, FlaskConical, Factory } from 'lucide-react';

interface PrepStock {
  prep_product_id: number;
  product_name: string;
  unit: string;
  qty_kitchen: number;  // litres from DB
  qty_factory: number;  // litres from DB
  kitchen_bulks: number;
  factory_bulks: number;
}

export default function TransferPage() {
  const supabase = createClient();
  const { user } = useUser();

  const [stock, setStock] = useState<PrepStock[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<PrepStock | null>(null);
  const [useCustomQty, setUseCustomQty] = useState(false);
  const [customQty, setCustomQty] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const loadStock = useCallback(async () => {
    const { data } = await supabase
      .schema('production')
      .from('v_prep_stock')
      .select('prep_product_id, product_name, unit, qty_kitchen, qty_factory')
      .gt('qty_kitchen', 0)
      .order('product_name');
    setStock((data || []).map((r: Record<string, unknown>) => ({
      prep_product_id: r.prep_product_id as number,
      product_name: r.product_name as string,
      unit: r.unit as string,
      qty_kitchen: (r.qty_kitchen as number) || 0,
      qty_factory: (r.qty_factory as number) || 0,
      kitchen_bulks: ((r.qty_kitchen as number) || 0) / 4,
      factory_bulks: ((r.qty_factory as number) || 0) / 4,
    })));
    setLoading(false);
  }, [supabase]);

  useEffect(() => { loadStock(); }, [loadStock]);

  // effectiveQty is in Bulks; convert to litres for DB insert
  const effectiveBulks = useCustomQty && customQty ? parseFloat(customQty) : (selected ? selected.kitchen_bulks : 0);

  function handleSelect(s: PrepStock) {
    if (selected?.prep_product_id === s.prep_product_id) {
      setSelected(null);
    } else {
      setSelected(s);
      setUseCustomQty(false);
      setCustomQty('');
      setLastResult(null);
    }
    setNote('');
  }

  async function handleSubmit() {
    if (!selected) return;
    setSubmitting(true);
    try {
      const bulksToTransfer = useCustomQty && customQty && parseFloat(customQty) > 0
        ? parseFloat(customQty)
        : selected.kitchen_bulks;
      const litres = bulksToTransfer * 4;

      const { error } = await supabase
        .schema('production')
        .from('prep_transfers')
        .insert({
          prep_product_id: selected.prep_product_id,
          qty: litres,
          transferred_by: user?.id,
          note: note || null,
        });

      if (error) throw new Error(error.message);

      setLastResult(`Transferred ${formatNumber(bulksToTransfer, 1)} Bulk${bulksToTransfer !== 1 ? 's' : ''} of ${selected.product_name} from kitchen to factory.`);
      toast.success(`Transferred ${formatNumber(bulksToTransfer, 1)} Bulk${bulksToTransfer !== 1 ? 's' : ''} of ${selected.product_name} to the factory!`);
      setShowConfirm(false);
      setSelected(null);
      setNote('');
      setUseCustomQty(false);
      setCustomQty('');
      await loadStock();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.toLowerCase().includes('insufficient')) {
        toast.error(`Not enough ${selected.product_name} in the kitchen (have ${formatNumber(selected.kitchen_bulks, 1)} Bulks).`);
      } else {
        toast.error(parseSupabaseError(msg));
      }
      setShowConfirm(false);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <LoadingSpinner text="Loading kitchen stock..." />;

  return (
    <div className="space-y-4">
      <ScreenHeader
        icon={ArrowRight} iconColor="text-amber-500"
        title="Transfer to Factory"
        description="Move flavour mix from the kitchen to the factory floor so the factory can make bulks and packs."
      />

      {lastResult && (
        <div className="bg-green-50 border border-green-200 rounded-2xl p-4 flex items-start gap-3">
          <CheckCircle className="text-green-600 shrink-0 mt-0.5" size={20} />
          <p className="text-green-800 font-medium">{lastResult}</p>
        </div>
      )}

      {stock.length === 0 ? (
        <div className="card text-center py-10">
          <FlaskConical size={40} className="text-gray-300 mx-auto mb-3" />
          <p className="font-bold text-gray-900 text-lg">No mix in the kitchen right now</p>
          <p className="text-gray-500 mt-2">Make a kitchen batch first, then come back here to transfer it.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {stock.map(s => {
            const isSelected = selected?.prep_product_id === s.prep_product_id;
            return (
              <div key={s.prep_product_id} className="overflow-hidden rounded-2xl border-2 transition-all"
                style={{ borderColor: isSelected ? 'rgb(249 115 22)' : 'rgb(243 244 246)' }}>
                {/* Flavour card row */}
                <button
                  onClick={() => handleSelect(s)}
                  className={`w-full text-left px-5 py-4 transition-all touch-manipulation ${
                    isSelected ? 'bg-orange-50' : 'bg-surface hover:bg-gray-50'
                  }`}
                >
                  <p className="font-bold text-gray-900">{s.product_name}</p>
                  <div className="flex gap-4 mt-1">
                    <span className="text-sm text-blue-600 flex items-center gap-1"><FlaskConical size={13} /> Kitchen: {formatNumber(s.kitchen_bulks, 1)} Bulks</span>
                    <span className="text-sm text-green-600 flex items-center gap-1"><Factory size={13} /> Factory: {formatNumber(s.factory_bulks, 1)} Bulks</span>
                  </div>
                </button>

                {/* Inline transfer form — accordion */}
                {isSelected && (
                  <div className="border-t border-orange-100 bg-orange-50 px-5 py-4 space-y-4">
                    {/* Transfer all banner */}
                    <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4">
                      <p className="font-bold text-blue-800 text-lg">
                        Transfer all {formatNumber(s.kitchen_bulks, 1)} Bulks
                      </p>
                      <p className="text-blue-600 text-sm mt-1">Moves everything from kitchen to factory — the usual action.</p>
                    </div>

                    <button onClick={() => setShowConfirm(true)} className="btn-primary w-full">
                      Transfer All {formatNumber(s.kitchen_bulks, 1)} Bulks to Factory
                    </button>

                    {/* Advanced: specific amount */}
                    <details className="border border-orange-200 rounded-2xl overflow-hidden bg-surface">
                      <summary className="px-4 py-3 cursor-pointer text-gray-500 text-sm font-medium hover:bg-gray-50 flex items-center gap-2">
                        <ChevronDown size={16} />
                        Transfer a specific amount instead (Advanced)
                      </summary>
                      <div className="px-4 pb-4 space-y-3 bg-gray-50">
                        <p className="text-xs text-gray-500 pt-3">Available in kitchen: {formatNumber(s.kitchen_bulks, 1)} Bulks</p>
                        <input
                          type="number" min="0.25" max={s.kitchen_bulks} step="0.25"
                          value={customQty}
                          onChange={e => { setCustomQty(e.target.value); setUseCustomQty(true); }}
                          placeholder="Amount in Bulks"
                          className="input-field"
                        />
                        {customQty && parseFloat(customQty) > 0 && (
                          <button onClick={() => setShowConfirm(true)} className="btn-secondary w-full">
                            Transfer {customQty} Bulks
                          </button>
                        )}
                      </div>
                    </details>

                    {/* Note */}
                    <div>
                      <label className="label-text block mb-2">Note (optional)</label>
                      <textarea value={note} onChange={e => setNote(e.target.value)} placeholder="Any notes..." className="input-field" rows={2} />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showConfirm && selected && (
        <ConfirmModal
          title="Confirm Transfer"
          message={
            <div className="space-y-2">
              <p>Moving from <strong>Kitchen → Factory</strong>:</p>
              <p className="text-xl font-bold text-gray-900">
                {formatNumber(effectiveBulks, 1)} Bulk{effectiveBulks !== 1 ? 's' : ''} of {selected.product_name}
              </p>
              <p className="text-sm text-gray-500">Kitchen stock decreases. Factory stock increases.</p>
            </div>
          }
          confirmLabel="Yes, Transfer Now"
          onConfirm={handleSubmit}
          onCancel={() => setShowConfirm(false)}
          loading={submitting}
        />
      )}
    </div>
  );
}
