/**
 * Turns a row of public.audit_log into a plain sentence for the Activity page. Pure functions, no database access.
 * Passwords and tokens are never logged, and any field that looks like one is hidden here as well.
 */
export interface AuditRow {
  action: string;
  entity: string | null;
  entity_id: string | null;
  detail: Record<string, unknown> | null;
}
export interface Described { title: string; detail: string; kind: 'action' | 'change' | 'people' | 'login' | 'other' }

export const LOGIN_ACTIONS = ['login', 'login_failed', 'logout'];
const SECRET_KEY = /pass|secret|token|hash|key/i;

const ROUTES: [RegExp, string][] = [
  [/^\/api\/admin\/create-user$/, 'Created an employee login'],
  [/^\/api\/admin\/delete-user$/, 'Deleted an employee login'],
  [/^\/api\/admin\/employees$/, 'Changed an employee'],
  [/^\/api\/admin\/cost-sheet$/, 'Changed the cost sheet'],
  [/^\/api\/admin\/rm-items$/, 'Changed ingredients'],
  [/^\/api\/admin\/rm-expenses$/, 'Changed ingredient spend'],
  [/^\/api\/admin\/opening-stock$/, 'Set opening stock'],
  [/^\/api\/admin\/reset-stock$/, 'Reset stock'],
  [/^\/api\/admin\/prep-products$/, 'Changed prep products'],
  [/^\/api\/admin\/fix-prep-products$/, 'Ran the prep products fix'],
  [/^\/api\/admin\/flavour-alignment$/, 'Changed flavour alignment'],
  [/^\/api\/admin\/sku-alignment$/, 'Changed SKU alignment'],
  [/^\/api\/admin\/delete-skus-by-format$/, 'Deleted SKUs by format'],
  [/^\/api\/admin\/seed-/, 'Ran a data seeding tool'],
  [/^\/api\/record-production$/, 'Recorded production'],
  [/^\/api\/dispatch-order$/, 'Dispatched an order'],
  [/^\/api\/make-prep$/, 'Made a kitchen mix'],
  [/^\/api\/daily-rm-usage$/, 'Saved the daily raw-material count'],
  [/^\/api\/weekly-req/, 'Ran the weekly requirement'],
  [/^\/api\/auth\/change-password$/, 'Changed a password'],
];
const ENTITIES: Record<string, string> = {
  'production.cost_sheet': 'a cost sheet line', 'production.rm_items': 'an ingredient', 'production.rm_categories': 'an ingredient category',
  'production.rm_costs': 'an ingredient cost', 'production.vendors': 'a vendor', 'production.stock_targets': 'a stock target',
  'production.prep_products': 'a prep product', 'production.prep_recipes': 'a prep recipe', 'production.fg_recipes': 'a finished-goods recipe',
  'production.rm_purchase_orders': 'a purchase order', 'production.rm_purchase_order_lines': 'a purchase order line',
  'production.rm_receipts': 'a receipt', 'production.rm_receipt_lines': 'a receipt line',
  'production.fg_dispatches': 'a dispatch', 'production.fg_adjustments': 'a stock adjustment', 'production.fg_units': 'a production batch',
  'production.daily_rm_entries': 'a daily count', 'production.daily_rm_variances': 'a count variance',
  'production.user_profiles': 'an employee profile', 'auth.users': 'a login account', 'auth.sessions': 'a session',
};
const SPECIAL: Record<string, string> = {
  login: 'Signed in', logout: 'Signed out', login_failed: 'Failed sign-in', access_denied: 'Was refused access',
  password_changed: 'Password changed', user_created: 'Login account created', ban_changed: 'Login account locked or unlocked',
};
const DB_ACTIONS: Record<string, string> = { insert: 'Added', update: 'Changed', delete: 'Deleted' };

export const clip = (v: unknown, n = 60): string => {
  const s = v === null || v === undefined || v === '' ? '—' : String(typeof v === 'object' ? JSON.stringify(v) : v);
  return s.length <= n ? s : s.slice(0, n - 1) + '…';
};

export function changesText(changes: unknown): string {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) return '';
  const entries = Object.entries(changes as Record<string, unknown>);
  const parts = entries.slice(0, 8).map(([k, v]) => {
    if (SECRET_KEY.test(k)) return `${k} changed`;
    if (v && typeof v === 'object' && ('from' in (v as object) || 'to' in (v as object))) {
      const o = v as { from?: unknown; to?: unknown };
      return `${k}: ${clip(o.from)} → ${clip(o.to)}`;
    }
    return `${k}: ${clip(v)}`;
  });
  return parts.join('; ') + (entries.length > 8 ? `; and ${entries.length - 8} more` : '');
}

export function describe(row: AuditRow): Described {
  const action = row.action || '';
  const entity = row.entity || '';
  const detail = row.detail || {};
  if (action === 'api_request') {
    const method = String(detail.method || '').toUpperCase();
    const hit = ROUTES.find(([re]) => re.test(entity));
    return { title: hit ? hit[1] : `${method} ${entity}`.trim(), detail: '', kind: 'action' };
  }
  if (SPECIAL[action]) {
    const email = detail.email as string | undefined;
    const needed = Array.isArray(detail.needed) ? `needed ${detail.needed.join(' or ')}` : '';
    return { title: SPECIAL[action], detail: email ? clip(email, 80) : needed, kind: LOGIN_ACTIONS.includes(action) ? 'login' : 'people' };
  }
  if (DB_ACTIONS[action]) {
    const what = ENTITIES[entity] || entity || 'a record';
    const ref = row.entity_id ? ` #${row.entity_id}` : '';
    return { title: `${DB_ACTIONS[action]} ${what}${ref}`, detail: changesText(detail.changes), kind: 'change' };
  }
  return { title: action ? action.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()) : 'Event', detail: changesText(detail.changes), kind: 'other' };
}

/** Characters that cannot change a PostgREST filter. */
export const safeSearch = (q: string | null): string => (q || '').replace(/[^A-Za-z0-9 _./@:#-]/g, '').slice(0, 60).trim();
