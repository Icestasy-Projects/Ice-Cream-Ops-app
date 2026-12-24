'use client';
import { useEffect, useState, useCallback, useMemo } from 'react';
import { createClient } from '@/lib/supabase';
import ScreenHeader from '@/components/ScreenHeader';
import LoadingSpinner from '@/components/LoadingSpinner';
import { RefreshCw, Search, Download, ChevronDown, ChevronUp, Leaf, ChevronsUpDown, X, History } from 'lucide-react';

interface RmItem {
  rm_item_id: number;
  ingredient_name: string;
  unit: string;
  qty_on_hand: number;
  category: string;
}

type StatusType = 'critical' | 'low' | 'ok' | 'unknown';

function computeStatus(onHand: number, weekly: number | undefined): StatusType {
  if (!weekly || weekly <= 0) return 'unknown';
  const threshold = Math.ceil(weekly * 2.5);
  if (onHand < weekly) return 'critical';
  if (onHand < threshold) return 'low';
  return 'ok';
}

function StatusBadge({ status }: { status: StatusType }) {
  const map: Record<StatusType, string> = {
    critical: 'bg-red-100 text-red-700',
    low: 'bg-amber-100 text-amber-700',
    ok: 'bg-green-100 text-green-700',
    unknown: 'bg-gray-100 text-gray-400',
  };
  const label: Record<StatusType, string> = {
    critical: 'Critical', low: 'Low', ok: 'OK', unknown: '—',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold whitespace-nowrap ${map[status]}`}>
      {label[status]}
    </span>
  );
}

type SortCol = 'name' | 'onhand' | 'weekly' | 'threshold' | 'status';

function SortTh({ col, label, sort, onSort, align = 'right' }: {
  col: SortCol; label: string; sort: { col: SortCol; asc: boolean };
  onSort: (c: SortCol) => void; align?: 'left' | 'right' | 'center';
}) {
  const active = sort.col === col;
  return (
    <th
      onClick={() => onSort(col)}
      className={`px-4 py-2 text-xs font-semibold text-gray-500 cursor-pointer select-none hover:text-gray-800 whitespace-nowrap text-${align}`}
    >
      <span className="inline-flex items-center gap-1">
        {align === 'right' && (active ? (sort.asc ? '▲' : '▼') : <ChevronsUpDown size={10} className="text-gray-300" />)}
        {label}
        {align !== 'right' && (active ? (sort.asc ? ' ▲' : ' ▼') : <ChevronsUpDown size={10} className="text-gray-300 ml-1" />)}
      </span>
    </th>
  );
}

interface LedgerRow {
  id: number;
  qty_delta: number;
  movement: string;
  ref_table: string | null;
  created_at: string;
  note: string | null;
}

const MOVEMENT_LABELS: Record<string, { label: string; color: string }> = {
  opening:       { label: 'Opening Stock',   color: 'text-blue-600 bg-blue-50' },
  purchase:      { label: 'Received',         color: 'text-green-600 bg-green-50' },
  issue_to_prep: { label: 'Used in Prep',     color: 'text-orange-600 bg-orange-50' },
  issue_to_fg:   { label: 'Used in Production', color: 'text-orange-600 bg-orange-50' },
  adjustment:    { label: 'Adjustment',       color: 'text-purple-600 bg-purple-50' },
  transfer:      { label: 'Transfer',         color: 'text-indigo-600 bg-indigo-50' },
  waste:         { label: 'Waste',            color: 'text-red-600 bg-red-50' },
};

function RmHistoryPanel({
  item, onClose,
}: {
  item: RmItem;
  onClose: () => void;
}) {
  const supabase = createClient();
  const [rows, setRows] = useState<LedgerRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.schema('production').from('rm_ledger')
      .select('id, qty_delta, movement, ref_table, created_at, note')
      .eq('rm_item_id', item.rm_item_id)
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => {
        setRows((data || []) as LedgerRow[]);
        setLoading(false);
      });
  }, [item.rm_item_id, supabase]);

  // Running balance from oldest to newest, then reverse for display
  const withBalance = useMemo(() => {
    const sorted = [...rows].reverse();
    let bal = 0;
    const result = sorted.map(r => { bal += r.qty_delta; return { ...r, balance: bal }; });
    return result.reverse();
  }, [rows]);

  function fmt(dt: string) {
    return new Date(dt).toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: true,
    });
  }

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/30 z-40" onClick={onClose} />

      {/* Panel */}
      <div className="fixed right-0 top-0 h-full w-full max-w-md bg-surface shadow-2xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <div className="flex items-center gap-2">
              <History size={16} className="text-orange-500" />
              <h2 className="font-bold text-gray-900">{item.ingredient_name}</h2>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              Current stock: <span className="font-bold text-gray-700">{item.qty_on_hand} {item.unit}</span>
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center h-32">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-orange-500" />
            </div>
          ) : rows.length === 0 ? (
            <p className="text-center text-gray-400 py-12 text-sm">No ledger entries yet.</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="text-left px-4 py-2.5 font-semibold text-gray-500">Date</th>
                  <th className="text-left px-4 py-2.5 font-semibold text-gray-500">Type</th>
                  <th className="text-right px-4 py-2.5 font-semibold text-gray-500">Qty</th>
                  <th className="text-right px-4 py-2.5 font-semibold text-gray-500">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {withBalance.map(row => {
                  const mv = MOVEMENT_LABELS[row.movement] ?? { label: row.movement, color: 'text-gray-600 bg-gray-50' };
                  const isPositive = row.qty_delta > 0;
                  return (
                    <tr key={row.id} className="hover:bg-orange-50/30">
                      <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap">{fmt(row.created_at)}</td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${mv.color}`}>
                          {mv.label}
                        </span>
                        {row.note && <p className="text-gray-400 text-xs mt-0.5 truncate max-w-[120px]">{row.note}</p>}
                      </td>
                      <td className={`px-4 py-2.5 text-right font-bold whitespace-nowrap ${isPositive ? 'text-green-600' : 'text-red-500'}`}>
                        {isPositive ? '+' : ''}{row.qty_delta} {item.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right text-gray-700 font-semibold whitespace-nowrap">
                        {row.balance} {item.unit}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}

function CategorySection({
  category, items, weeklyReq, onSelectItem,
}: {
  category: string;
  items: RmItem[];
  weeklyReq: Record<number, number>;
  onSelectItem: (item: RmItem) => void;
}) {
  const [open, setOpen] = useState(true);
  const [sort, setSort] = useState<{ col: SortCol; asc: boolean }>({ col: 'status', asc: true });

  function toggleSort(col: SortCol) {
    setSort(s => s.col === col ? { col, asc: !s.asc } : { col, asc: true });
  }

  const withStatus = useMemo(() => {
    const rows = items.map(item => ({
      ...item,
      weekly: weeklyReq[item.rm_item_id],
      threshold: weeklyReq[item.rm_item_id] ? Math.ceil(weeklyReq[item.rm_item_id] * 2.5) : undefined,
      status: computeStatus(item.qty_on_hand, weeklyReq[item.rm_item_id]),
    }));
    const ord: Record<StatusType, number> = { critical: 0, low: 1, ok: 2, unknown: 3 };
    return rows.sort((a, b) => {
      let cmp = 0;
      if (sort.col === 'name') cmp = a.ingredient_name.localeCompare(b.ingredient_name);
      else if (sort.col === 'onhand') cmp = a.qty_on_hand - b.qty_on_hand;
      else if (sort.col === 'weekly') cmp = (a.weekly ?? 0) - (b.weekly ?? 0);
      else if (sort.col === 'threshold') cmp = (a.threshold ?? 0) - (b.threshold ?? 0);
      else cmp = ord[a.status] - ord[b.status] || a.ingredient_name.localeCompare(b.ingredient_name);
      return sort.asc ? cmp : -cmp;
    });
  }, [items, weeklyReq, sort]);

  const crit = withStatus.filter(i => i.status === 'critical').length;
  const low = withStatus.filter(i => i.status === 'low').length;

  return (
    <div className="mb-4 rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
      {/* Category header */}
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-orange-50 transition-colors text-left touch-manipulation"
      >
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-bold text-gray-800 text-sm">{category}</span>
          <span className="text-xs text-gray-400">{items.length} item{items.length !== 1 ? 's' : ''}</span>
          {crit > 0 && <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">{crit} critical</span>}
          {low > 0 && <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">{low} low</span>}
          {crit === 0 && low === 0 && <span className="text-xs font-semibold text-green-600">All OK</span>}
        </div>
        {open ? <ChevronUp size={16} className="text-gray-400 shrink-0" /> : <ChevronDown size={16} className="text-gray-400 shrink-0" />}
      </button>

      {open && (
        <div className="overflow-x-auto">
          <table className="text-sm" style={{ width: '100%', minWidth: '520px' }}>
            <colgroup>
              <col style={{ width: 'auto' }} />
              <col style={{ width: '110px' }} />
              <col style={{ width: '110px' }} />
              <col style={{ width: '110px' }} />
              <col style={{ width: '80px' }} />
            </colgroup>
            <thead>
              <tr className="border-b border-gray-100 bg-surface">
                <SortTh col="name" label="Ingredient" sort={sort} onSort={toggleSort} align="left" />
                <SortTh col="onhand" label="In Hand" sort={sort} onSort={toggleSort} />
                <SortTh col="weekly" label="Wkly Req" sort={sort} onSort={toggleSort} />
                <SortTh col="threshold" label="Threshold" sort={sort} onSort={toggleSort} />
                <SortTh col="status" label="Status" sort={sort} onSort={toggleSort} align="center" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {withStatus.map(item => (
                <tr
                  key={item.rm_item_id}
                  onClick={() => onSelectItem(item)}
                  className={`hover:bg-orange-50 transition-colors cursor-pointer ${
                    item.status === 'critical' ? 'bg-red-50/40' :
                    item.status === 'low' ? 'bg-amber-50/40' : ''
                  }`}
                >
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className="font-medium text-gray-900 text-xs">{item.ingredient_name}</span>
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <span className="font-bold text-gray-900 text-xs">{item.qty_on_hand}</span>
                    <span className="text-gray-400 text-xs ml-1">{item.unit}</span>
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    {item.weekly ? (
                      <span className="text-indigo-600 font-semibold text-xs">{item.weekly} {item.unit}</span>
                    ) : <span className="text-gray-300 text-xs">—</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    {item.threshold ? (
                      <span className="text-orange-600 font-semibold text-xs">{item.threshold} {item.unit}</span>
                    ) : <span className="text-gray-300 text-xs">—</span>}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <StatusBadge status={item.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function RawMaterialsDashboard() {
  const supabase = createClient();
  const [items, setItems] = useState<RmItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [weeklyReq, setWeeklyReq] = useState<Record<number, number>>({});
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | StatusType>('all');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [selectedItem, setSelectedItem] = useState<RmItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [stockRes, itemsRes, catsRes] = await Promise.all([
      supabase.schema('production').from('v_rm_stock').select('*').order('ingredient_name'),
      supabase.schema('production').from('rm_items').select('id, category_id'),
      supabase.schema('production').from('rm_categories').select('id, name'),
    ]);
    const catMap = new Map<number, string>(
      (catsRes.data || []).map((c: Record<string, unknown>) => [c.id as number, c.name as string])
    );
    const itemCatMap = new Map<number, string>(
      (itemsRes.data || []).map((i: Record<string, unknown>) => [
        i.id as number,
        catMap.get(i.category_id as number) || 'Other',
      ])
    );
    setItems(
      (stockRes.data || []).map((r: Record<string, unknown>) => ({
        rm_item_id: r.rm_item_id as number,
        ingredient_name: r.ingredient_name as string,
        unit: r.unit as string,
        qty_on_hand: (r.qty_on_hand as number) || 0,
        category: itemCatMap.get(r.rm_item_id as number) || 'Other',
      }))
    );
    setLoading(false);
    setLastUpdated(new Date());
  }, [supabase]);

  useEffect(() => {
    fetch('/api/weekly-req')
      .then(r => r.json())
      .then(d => { if (d.rm) setWeeklyReq(d.rm); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const channel = supabase.channel('rm-dash').on('postgres_changes', {
      event: '*', schema: 'production', table: 'rm_ledger',
    }, load).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [supabase, load]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return items.filter(item => {
      if (q && !item.ingredient_name.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) return false;
      if (filterStatus !== 'all') {
        const s = computeStatus(item.qty_on_hand, weeklyReq[item.rm_item_id]);
        if (s !== filterStatus) return false;
      }
      return true;
    });
  }, [items, search, filterStatus, weeklyReq]);

  const grouped = useMemo(() => {
    const g: Record<string, RmItem[]> = {};
    for (const item of filtered) {
      if (!g[item.category]) g[item.category] = [];
      g[item.category].push(item);
    }
    return Object.entries(g).sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  const allWithStatus = useMemo(() =>
    items.map(i => computeStatus(i.qty_on_hand, weeklyReq[i.rm_item_id])),
    [items, weeklyReq]
  );
  const critCount = allWithStatus.filter(s => s === 'critical').length;
  const lowCount = allWithStatus.filter(s => s === 'low').length;

  const filterBtns: { key: 'all' | StatusType; label: string; cls: string }[] = [
    { key: 'all', label: `All (${items.length})`, cls: 'bg-gray-100 text-gray-700 hover:bg-gray-200' },
    { key: 'critical', label: `Critical (${critCount})`, cls: 'bg-red-100 text-red-700 hover:bg-red-200' },
    { key: 'low', label: `Low (${lowCount})`, cls: 'bg-amber-100 text-amber-700 hover:bg-amber-200' },
    { key: 'ok', label: 'OK', cls: 'bg-green-100 text-green-700 hover:bg-green-200' },
  ];

  return (
    <div className="space-y-4">
      <ScreenHeader
        icon={Leaf} iconColor="text-orange-500"
        title="Raw Materials Stock"
        description="Weekly requirements from 42-day order history (6-week avg). Threshold = 2.5× weekly req."
      />

      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between flex-wrap">
        <div className="flex gap-2 flex-wrap">
          {filterBtns.map(btn => (
            <button
              key={btn.key}
              onClick={() => setFilterStatus(btn.key)}
              className={`text-xs font-bold px-3 py-1.5 rounded-full transition-colors touch-manipulation ${btn.cls} ${filterStatus === btn.key ? 'ring-2 ring-offset-1 ring-gray-400' : ''}`}
            >
              {btn.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/api/reports/stock-export"
            download
            className="flex items-center gap-1.5 text-xs font-semibold text-green-700 bg-green-50 border border-green-200 px-3 py-1.5 rounded-xl hover:bg-green-100 touch-manipulation"
          >
            <Download size={13} />
            Export
          </a>
          <div className="flex items-center gap-2">
            {lastUpdated && (
              <span className="text-xs text-gray-400 hidden sm:block">
                Updated {lastUpdated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
            )}
            <button onClick={load} className="flex items-center gap-2 text-gray-500 text-sm hover:text-orange-600 touch-manipulation">
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          placeholder="Search ingredient or category..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-surface"
        />
      </div>

      {loading ? (
        <LoadingSpinner text="Loading stock levels..." />
      ) : grouped.length === 0 ? (
        <p className="text-center text-gray-400 py-12">No items match your filter.</p>
      ) : (
        <div>
          {grouped.map(([category, catItems]) => (
            <CategorySection
              key={category}
              category={category}
              items={catItems}
              weeklyReq={weeklyReq}
              onSelectItem={setSelectedItem}
            />
          ))}
        </div>
      )}

      {selectedItem && (
        <RmHistoryPanel item={selectedItem} onClose={() => setSelectedItem(null)} />
      )}
    </div>
  );
}
