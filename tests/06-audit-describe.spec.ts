/**
 * The Activity page's sentences. Pure logic: no browser, no login.
 */
import { test, expect } from '@playwright/test';
import { describe, changesText, safeSearch } from '../src/lib/auditDescribe';

test.describe('Activity sentences', () => {
  test('app actions read as sentences', () => {
    expect(describe({ action: 'api_request', entity: '/api/record-production', entity_id: null, detail: { method: 'POST' } }).title).toBe('Recorded production');
    expect(describe({ action: 'api_request', entity: '/api/admin/seed-aug-notes', entity_id: null, detail: { method: 'POST' } }).title).toBe('Ran a data seeding tool');
    expect(describe({ action: 'api_request', entity: '/api/unknown/thing', entity_id: null, detail: { method: 'DELETE' } }).title).toBe('DELETE /api/unknown/thing');
  });

  test('database changes show before and after', () => {
    const d = describe({ action: 'update', entity: 'production.rm_items', entity_id: '7', detail: { changes: { reorder_level: { from: 5, to: 8 } } } });
    expect(d.title).toBe('Changed an ingredient #7');
    expect(d.detail).toBe('reorder_level: 5 → 8');
    expect(d.kind).toBe('change');
  });

  test('secret-looking fields are never shown', () => {
    const t = changesText({ password_hash: { from: 'aaa', to: 'bbb' }, role: { from: 'a', to: 'b' } });
    expect(t).not.toContain('aaa');
    expect(t).not.toContain('bbb');
    expect(t).toContain('password_hash changed');
  });

  test('refusals and sign-ins', () => {
    const r = describe({ action: 'access_denied', entity: 'admin route', entity_id: null, detail: { needed: ['super_admin'] } });
    expect(r.title).toBe('Was refused access');
    expect(r.detail).toBe('needed super_admin');
    expect(describe({ action: 'login', entity: 'auth.sessions', entity_id: null, detail: {} }).kind).toBe('login');
  });

  test('search text cannot alter a filter', () => {
    expect(safeSearch('a,b(c)')).toBe('abc');
    expect(safeSearch(null)).toBe('');
  });
});
