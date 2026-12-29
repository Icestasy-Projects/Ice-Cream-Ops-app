-- Audit trail for the Ops tables people edit: every insert, update and delete is written to public.audit_log
-- (what changed, before and after, and who, from auth.uid() when the browser made the change, or from the
-- X-Actor-Auth-Id header when a server route made it with the service role; see public.audit_actor()).
-- Ledgers (rm_ledger, fg_ledger, prep_ledger) are left out: they are already append-only records of every movement.
-- The trigger function swallows its own errors, so logging can never block a write.
do $$
declare t text;
begin
  foreach t in array array[
    'cost_sheet','rm_items','rm_categories','rm_costs','vendors','stock_targets',
    'prep_products','prep_recipes','fg_recipes',
    'rm_purchase_orders','rm_purchase_order_lines','rm_receipts','rm_receipt_lines',
    'fg_dispatches','fg_adjustments','fg_units','daily_rm_entries','daily_rm_variances'
  ] loop
    execute format('drop trigger if exists trg_audit on production.%I', t);
    execute format('create trigger trg_audit after insert or update or delete on production.%I for each row execute function public.audit_row(%L, %L)', t, 'id', '');
  end loop;
end $$;
