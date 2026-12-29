'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import ScreenHeader from '@/components/ScreenHeader';
import LoadingSpinner from '@/components/LoadingSpinner';
import { useRole } from '@/hooks/useRole';
import { ROLE_LABELS, AppRole } from '@/lib/roles';

interface Entry {
  id: number; at: string; title: string; detail: string; kind: string;
  who: string; role: string; ip: string; source: 'app' | 'database';
}
interface Result { ok: boolean; rows: Entry[]; total: number; page: number; page_size: number; error?: string }

const KINDS = [
  { value: 'activity', label: 'Changes and actions' },
  { value: 'people', label: 'People and passwords' },
  { value: 'logins', label: 'Sign-ins' },
  { value: 'everything', label: 'Everything' },
];
const when = (v: string) =>
  new Date(v).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

export default function ActivityPage() {
  const { role, loading: roleLoading } = useRole();
  const router = useRouter();
  const [kind, setKind] = useState('activity');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!roleLoading && role !== 'super_admin') router.replace('/dashboard');
  }, [role, roleLoading, router]);

  const load = useCallback(async (pg: number, search: string) => {
    setLoading(true);
    const p = new URLSearchParams({ kind, page: String(pg) });
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    if (search.trim()) p.set('q', search.trim());
    try {
      const res = await fetch(`/api/admin/audit-log?${p}`);
      setData(await res.json());
    } catch {
      setData({ ok: false, rows: [], total: 0, page: pg, page_size: 50, error: 'Could not load the activity log' });
    }
    setLoading(false);
  }, [kind, from, to]);

  // Filters reload from page 1; the search box waits for a pause in typing.
  useEffect(() => {
    if (role !== 'super_admin') return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { setPage(1); load(1, q); }, 300);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [role, load, q]);

  const goTo = (pg: number) => { setPage(pg); load(pg, q); };
  if (roleLoading || role !== 'super_admin') return <LoadingSpinner />;

  const pages = data ? Math.max(Math.ceil(data.total / data.page_size), 1) : 1;
  return (
    <div className="space-y-4">
      <ScreenHeader title="Activity" />
      <p className="text-sm text-gray-500 max-w-3xl">
        Who changed what, newest first. A change made in the app shows who did it. A change recorded by the database alone shows what changed, and who when it was made through the app.
      </p>
      <div className="card">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500">Show
            <select className="input-field" value={kind} onChange={e => setKind(e.target.value)}>
              {KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500">From
            <input type="date" className="input-field" value={from} onChange={e => setFrom(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500">To
            <input type="date" className="input-field" value={to} onChange={e => setTo(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500 flex-1 min-w-[220px]">Search
            <input type="search" className="input-field" placeholder="Ingredient, vendor, action or id" value={q} onChange={e => setQ(e.target.value)} />
          </label>
        </div>

        <div className="mt-4">
          {loading && !data ? <LoadingSpinner /> : !data?.ok ? (
            <div className="text-sm text-red-600">{data?.error || 'Could not load the activity log'}</div>
          ) : data.rows.length === 0 ? (
            <div className="text-sm text-gray-500 py-4">Nothing matches. Widen the dates or clear the search.</div>
          ) : (
            <ul className={loading ? 'opacity-60' : ''}>
              {data.rows.map(r => (
                <li key={r.id} className="grid gap-1 sm:gap-4 sm:grid-cols-[2fr_1.2fr_1fr] py-3 border-b border-gray-100 last:border-0 text-sm">
                  <div>
                    <div className="font-semibold text-gray-900">{r.title}</div>
                    {r.detail && <div className="text-xs text-gray-500 break-words">{r.detail}</div>}
                  </div>
                  <div className="text-xs text-gray-500">
                    {r.who ? `${r.who}${r.role ? ' · ' + (ROLE_LABELS[r.role as AppRole] || r.role) : ''}` : 'Not recorded'}
                    {r.source === 'database' ? ' · database' : ''}
                  </div>
                  <div className="text-xs text-gray-500">{when(r.at)}{r.ip ? ` · ${r.ip}` : ''}</div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {data?.ok && data.rows.length > 0 && (
          <div className="mt-4 flex items-center gap-3 text-xs text-gray-500">
            <span>{data.total} entr{data.total === 1 ? 'y' : 'ies'} · page {data.page} of {pages}</span>
            <button type="button" className="btn-secondary" disabled={data.page <= 1} onClick={() => goTo(data.page - 1)}>Newer</button>
            <button type="button" className="btn-secondary" disabled={data.page >= pages} onClick={() => goTo(data.page + 1)}>Older</button>
          </div>
        )}
      </div>
    </div>
  );
}
