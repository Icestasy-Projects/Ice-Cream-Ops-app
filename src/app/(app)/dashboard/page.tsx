'use client';
import { useEffect, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase';
import Link from 'next/link';
import { useUser } from '@/hooks/useUser';
import { useRole } from '@/hooks/useRole';
import { AlertTriangle, Package, Beaker, Box, FlaskConical, Users, TestTube, ArrowRight, Truck } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import { formatNumber } from '@/lib/utils';
import { Decode, Odometer } from '@/components/Motion';
import { ROLE_LABELS } from '@/lib/roles';
import type { AppRole } from '@/lib/roles';

interface Action {
  href: string;
  icon: React.ElementType;
  iconColor: string;
  label: string;
  desc: string;
  color: string;
}

const ALL_ACTIONS: Action[] = [
  { href: '/receive',   icon: Package,    iconColor: 'text-blue-500',   label: 'Receive Ingredients',  desc: 'Log a new delivery of raw materials',        color: 'bg-blue-50 border-blue-100' },
  { href: '/make-prep', icon: TestTube,   iconColor: 'text-purple-500', label: 'Make Kitchen Mix',      desc: 'Make a batch of flavour mix in the kitchen',  color: 'bg-purple-50 border-purple-100' },
  { href: '/transfer',  icon: ArrowRight, iconColor: 'text-amber-500',  label: 'Transfer to Factory',   desc: 'Move mix from kitchen to the factory',        color: 'bg-yellow-50 border-yellow-100' },
  { href: '/make-tubs', icon: Box,        iconColor: 'text-pink-500',   label: 'Make Bulks and Packs',   desc: 'Record production from factory stock',                color: 'bg-pink-50 border-pink-100' },
  { href: '/dispatch',  icon: Truck,      iconColor: 'text-green-600',  label: 'Dispatch Order',        desc: 'Send finished stock to a customer',            color: 'bg-green-50 border-green-100' },
];

const KITCHEN_ACTIONS = new Set(['/receive', '/make-prep', '/transfer']);
const FACTORY_ACTIONS = new Set(['/make-tubs', '/dispatch']);

function actionsForRole(role: AppRole | null): Action[] {
  if (!role) return [];
  if (role === 'super_admin') return ALL_ACTIONS;
  if (role === 'kitchen') return ALL_ACTIONS.filter(a => KITCHEN_ACTIONS.has(a.href));
  if (role === 'factory') return ALL_ACTIONS.filter(a => FACTORY_ACTIONS.has(a.href));
  return [];
}

interface StockSummary {
  rmCritical: number; rmLow: number;
  prepCritical: number; prepLow: number;
  fgCritical: number; fgLow: number;
  fgOnHand: number;
}

export default function DashboardPage() {
  const { displayName, loading: userLoading } = useUser();
  const { role, loading: roleLoading } = useRole();
  const [summary, setSummary] = useState<StockSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const supabase = createClient();

  const loadSummary = useCallback(async () => {
    const [rmAlerts, prepAlerts, fgAlerts, fgStock] = await Promise.all([
      supabase.schema('production').from('v_stock_alerts_rm').select('status'),
      supabase.schema('production').from('v_stock_alerts_prep').select('status'),
      supabase.schema('production').from('v_stock_alerts_fg').select('status'),
      supabase.schema('production').from('v_fg_stock').select('qty_on_hand'),
    ]);
    const rm = rmAlerts.data || [];
    const prep = prepAlerts.data || [];
    const fg = fgAlerts.data || [];
    const fgData = fgStock.data || [];
    setSummary({
      rmCritical: rm.filter(r => r.status === 'critical').length,
      rmLow: rm.filter(r => r.status === 'low').length,
      prepCritical: prep.filter(r => r.status === 'critical').length,
      prepLow: prep.filter(r => r.status === 'low').length,
      fgCritical: fg.filter(r => r.status === 'critical').length,
      fgLow: fg.filter(r => r.status === 'low').length,
      fgOnHand: fgData.reduce((s, r) => s + ((r.qty_on_hand as number) || 0), 0),
    });
    setSummaryLoading(false);
  }, [supabase]);

  useEffect(() => { loadSummary(); }, [loadSummary]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  if (userLoading || roleLoading) return <LoadingSpinner />;

  if (!role) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <h2 className="font-display text-2xl font-semibold text-gray-900 mb-2">No role assigned</h2>
        <p className="text-gray-500 text-sm max-w-xs">Your account hasn&apos;t been assigned a role yet. Ask your Super Admin to set up your account.</p>
      </div>
    );
  }

  const actions = actionsForRole(role);
  const showRM    = role === 'kitchen'  || role === 'super_admin';
  const showPrep  = role === 'factory'  || role === 'super_admin';
  const showFG    = role === 'factory'  || role === 'super_admin';

  const relevantAlerts = (summary ? [
    showRM  ? summary.rmCritical + summary.rmLow : 0,
    showPrep ? summary.prepCritical + summary.prepLow : 0,
    showFG  ? summary.fgCritical + summary.fgLow : 0,
  ] : []).reduce((a, b) => a + b, 0);

  const stockTiles = [
    showRM && { href: '/dashboards/raw-materials', icon: Package, label: 'Raw materials', crit: summary?.rmCritical ?? 0, low: summary?.rmLow ?? 0, ok: 'All OK' },
    showPrep && { href: '/dashboards/prep', icon: Beaker, label: 'Prep and mix', crit: summary?.prepCritical ?? 0, low: summary?.prepLow ?? 0, ok: 'All OK' },
    showFG && { href: '/dashboards/finished-goods', icon: Box, label: 'Finished goods', crit: summary?.fgCritical ?? 0, low: summary?.fgLow ?? 0, ok: `${formatNumber(summary?.fgOnHand ?? 0)} units` },
  ].filter(Boolean) as { href: string; icon: React.ElementType; label: string; crit: number; low: number; ok: string }[];

  return (
    <div className="space-y-8">
      <div>
        <Decode as="h1" className="home-greeting" text={`${greeting}, ${displayName.split(' ')[0]}.`} />
        <p className="text-gray-500 mt-3 text-[15px]">
          {ROLE_LABELS[role]} · {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </div>

      {relevantAlerts > 0 && (
        <div className="bg-amber-100 text-amber-700 rounded-[20px] px-5 py-4 flex items-center gap-3.5">
          <AlertTriangle className="shrink-0" size={22} />
          <div>
            <p className="font-bold">{relevantAlerts} item{relevantAlerts > 1 ? 's' : ''} need attention</p>
            <p className="text-sm opacity-80">Open a stock card below to see which.</p>
          </div>
        </div>
      )}

      {!summaryLoading && summary && stockTiles.length > 0 && (
        <section>
          <h2 className="font-display text-xl font-semibold text-gray-900 mb-3">Stock</h2>
          <div className={`grid gap-3 ${stockTiles.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : stockTiles.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
            {stockTiles.map(t => {
              const Icon = t.icon;
              const tone = t.crit > 0 ? 'text-red-600' : t.low > 0 ? 'text-amber-700' : 'text-green-700';
              const num = t.crit > 0 ? String(t.crit) : t.low > 0 ? String(t.low) : t.ok.match(/^[\d,]+/)?.[0] ?? '';
              const word = t.crit > 0 ? 'critical' : t.low > 0 ? 'low' : num ? t.ok.slice(num.length).trim() : t.ok;
              return (
                <Link key={t.href} href={t.href}
                  className="card flex items-center gap-4 hover:border-brand-300 hover:-translate-y-0.5 transition-all touch-manipulation !p-4 sm:!p-5">
                  <span className="shrink-0 w-12 h-12 rounded-2xl bg-brand-100 flex items-center justify-center">
                    <Icon size={22} className="text-brand-600" strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-gray-500">{t.label}</span>
                    <span className={`flex items-baseline gap-2 stat-num text-2xl leading-tight ${tone}`}>
                      {num && <Odometer text={num} />}
                      <span>{word}</span>
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <h2 className="font-display text-xl font-semibold text-gray-900 mb-3">Do something</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {actions.map(a => {
            const Icon = a.icon;
            return (
              <Link key={a.href} href={a.href}
                className="card flex items-center gap-3.5 hover:border-brand-300 hover:-translate-y-0.5 transition-all touch-manipulation !p-4">
                <span className="shrink-0 w-11 h-11 rounded-xl bg-brand-100 flex items-center justify-center">
                  <Icon size={21} className="text-brand-600" strokeWidth={1.8} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-bold text-gray-900 leading-tight">{a.label}</span>
                  <span className="hidden sm:block text-xs text-gray-500 mt-0.5 leading-snug">{a.desc}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {role === 'super_admin' && (
        <section>
          <h2 className="font-display text-xl font-semibold text-gray-900 mb-3">Admin</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { href: '/admin/flavours', icon: FlaskConical, label: 'Manage flavours' },
              { href: '/admin/rm-items', icon: Package, label: 'Manage ingredients' },
              { href: '/admin/users', icon: Users, label: 'Manage employees' },
            ].map(({ href, icon: Icon, label }) => (
              <Link key={href} href={href}
                className="card flex items-center gap-3.5 hover:border-brand-300 hover:-translate-y-0.5 transition-all touch-manipulation !p-4">
                <span className="shrink-0 w-11 h-11 rounded-xl bg-brand-100 flex items-center justify-center">
                  <Icon size={21} className="text-brand-600" strokeWidth={1.8} />
                </span>
                <span className="text-[15px] font-bold text-gray-900 leading-tight">{label}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
