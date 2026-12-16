/**
 * sales.orders.status, simplified lifecycle (mirrors Icestasy-order-desk/order_status.py):
 *   draft -> approved -> dispatched -> delivered ; hold ; cancelled
 * Payment is not an order status. Legacy values on old rows / from external importers are
 * not rewritten; they are treated as their canonical status here. The database trigger
 * sales.normalize_order_status() maps them on any new write and rejects unknown values.
 */
export const LEGACY_TO_CANONICAL: Record<string, string> = {
  pending_approval: 'draft',
  confirmed: 'approved',
  in_production: 'approved',
  invoiced: 'approved',
  rejected: 'cancelled',
  unpaid: 'delivered',
  partially_paid: 'delivered',
  paid: 'delivered',
};

/** Every stored value (canonical + legacy aliases) that means one of `canonical`. */
export function statusesFor(...canonical: string[]): string[] {
  const wanted = new Set(canonical);
  const out = new Set(canonical);
  for (const [legacy, canon] of Object.entries(LEGACY_TO_CANONICAL)) {
    if (wanted.has(canon)) out.add(legacy);
  }
  return Array.from(out);
}

/** Approved, not yet shipped: what the Dispatch screen can pick up. */
export const DISPATCHABLE_STATUSES = statusesFor('approved');
/** Real sales (approved, on the way, or delivered): stock demand and weekly requirement. */
export const BILLABLE_STATUSES = statusesFor('approved', 'dispatched', 'delivered');
