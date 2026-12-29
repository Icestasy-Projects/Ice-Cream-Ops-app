import { NextRequest, NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/lib/requireSuperAdmin';
import { serviceClient } from '@/lib/serviceClient';
import { describe, safeSearch, LOGIN_ACTIONS } from '@/lib/auditDescribe';

const PAGE_SIZE = 50;
const NAME_SOURCES: Record<string, { table: string; key: string; col: string }> = {
  'production.rm_items': { table: 'rm_items', key: 'id', col: 'name' },
  'production.vendors': { table: 'vendors', key: 'id', col: 'name' },
  'production.prep_products': { table: 'prep_products', key: 'id', col: 'name' },
  'production.user_profiles': { table: 'user_profiles', key: 'user_id', col: 'full_name' },
  'auth.users': { table: 'user_profiles', key: 'user_id', col: 'full_name' },
};
const dayStart = (d: string, plus = 0) => {
  const t = new Date(`${d.slice(0, 10)}T00:00:00+05:30`);
  if (Number.isNaN(t.getTime())) throw new Error('date');
  t.setUTCDate(t.getUTCDate() + plus);
  return t.toISOString();
};

/** The Activity page's data: who changed what in Ops, newest first. Super admin only, read only. */
export async function GET(req: NextRequest) {
  const denied = await requireSuperAdmin();
  if (denied) return denied;
  try {
    const p = req.nextUrl.searchParams;
    const kind = p.get('kind') || 'activity';
    const page = Math.max(parseInt(p.get('page') || '1', 10) || 1, 1);
    const db = serviceClient();

    // Ops users, to name people and to tell Ops sign-ins from Order Desk sign-ins (one login system serves both).
    const { data: profiles } = await db.schema('production').from('user_profiles').select('user_id, full_name, role');
    const people = new Map<string, { name: string; role: string }>((profiles || []).map(u => [u.user_id as string, { name: (u.full_name as string) || 'Unnamed', role: u.role as string }]));
    const ids = Array.from(people.keys());

    let q = db.schema('public').from('audit_log')
      .select('id, at, app, action, actor_auth_id, actor_role, entity, entity_id, detail, ip', { count: 'exact' });
    const mine = `app.eq.ops,entity.like.production.*`;
    if (kind === 'logins') q = q.in('action', LOGIN_ACTIONS).in('actor_auth_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
    else if (kind === 'people') q = q.or(`action.in.(password_changed,user_created,ban_changed,access_denied),entity.eq.production.user_profiles`).not('action', 'in', `(${LOGIN_ACTIONS.join(',')})`).or(mine);
    else if (kind === 'everything') q = q.or(ids.length ? `${mine},actor_auth_id.in.(${ids.join(',')})` : mine);
    else q = q.or(mine).not('action', 'in', `(${LOGIN_ACTIONS.join(',')})`);
    const from = p.get('from'), to = p.get('to');
    if (from) q = q.gte('at', dayStart(from));
    if (to) q = q.lt('at', dayStart(to, 1));
    const term = safeSearch(p.get('q'));
    if (term) q = q.or(`entity.ilike.*${term}*,entity_id.ilike.*${term}*,action.ilike.*${term}*`);
    const start = (page - 1) * PAGE_SIZE;
    const { data, count, error } = await q.order('at', { ascending: false }).order('id', { ascending: false }).range(start, start + PAGE_SIZE - 1);
    if (error) throw error;
    const rows = data || [];

    // Names for the records on this page.
    const names = new Map<string, string>();
    const want: Record<string, Set<string>> = {};
    for (const r of rows) {
      const src = r.entity && NAME_SOURCES[r.entity as string];
      if (src && r.entity_id) (want[r.entity as string] ||= new Set()).add(String(r.entity_id));
    }
    for (const [entity, set] of Object.entries(want)) {
      const s = NAME_SOURCES[entity];
      try {
        const { data: recs } = await db.schema('production').from(s.table).select(`${s.key}, ${s.col}`).in(s.key, Array.from(set));
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (recs as any[] | null || []).forEach(rec => names.set(`${entity}|${rec[s.key]}`, String(rec[s.col])));
      } catch { /* a name that cannot be looked up stays as the id */ }
    }

    const out = rows.map(r => {
      const d = describe(r as never);
      const label = names.get(`${r.entity}|${r.entity_id}`);
      let title = d.title;
      if (label) {
        title = title.replace(new RegExp(` #${String(r.entity_id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), ` ${label}`);
        if (r.entity === 'auth.users' && /^(Password|Login account)/.test(title)) title += `: ${label}`;
      }
      const who = r.actor_auth_id ? people.get(r.actor_auth_id as string) : undefined;
      return {
        id: r.id, at: r.at, title, detail: d.detail, kind: d.kind,
        who: who?.name || (r.actor_auth_id ? 'An unknown user' : ''), role: who?.role || r.actor_role || '',
        ip: r.ip || '', source: r.app === 'ops' ? 'app' : 'database',
      };
    });
    return NextResponse.json({ ok: true, rows: out, total: count ?? out.length, page, page_size: PAGE_SIZE });
  } catch {
    return NextResponse.json({ ok: false, error: 'Could not load the activity log' }, { status: 500 });
  }
}
