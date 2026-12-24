-- Record production and deduct raw materials from the recipe.
-- The factory enters what was made per flavour and format. Litres made = units x litres per unit
-- (pack volume x units per pack). Raw materials leave stock in proportion to the flavour's recipe
-- (production.prep_recipes holds quantities per batch of prep_products.batch_yield_l).
-- Prep stock (prep_ledger) is not touched. Book stock may go negative: the weekly count corrects it.

-- 1. Ledger guard: same as before, but the raw-material "would go negative" check can be switched
--    off for one transaction by the production function (icestasy.allow_negative_rm = '1').
create or replace function production.fn_guard_ledger_write()
 returns trigger
 language plpgsql
 set search_path to ''
as $function$
declare
  prospective numeric;
begin
  if coalesce(current_setting('icestasy.ledger_write_allowed', true), '') <> '1' then
    raise exception
      'Direct insert into %.% is not allowed. Record the event instead: '
      'insert into prep_batches / prep_transfers / fg_batches / fg_dispatches / '
      'rm_receipt_lines, and the ledger updates itself.',
      TG_TABLE_SCHEMA, TG_TABLE_NAME;
  end if;

  if TG_TABLE_NAME = 'rm_ledger' then
    if coalesce(current_setting('icestasy.allow_negative_rm', true), '') <> '1' then
      select coalesce(sum(qty_delta), 0) into prospective
      from production.rm_ledger where rm_item_id = new.rm_item_id;
      prospective := prospective + new.qty_delta;
      if prospective < -0.0005 then
        raise exception
          'Insufficient stock: rm_item_id % would go to % (insert rejected). Receive more stock first.',
          new.rm_item_id, round(prospective,4);
      end if;
    end if;

  elsif TG_TABLE_NAME = 'prep_ledger' then
    select coalesce(sum(qty_delta), 0) into prospective
    from production.prep_ledger where prep_product_id = new.prep_product_id and location = new.location;
    prospective := prospective + new.qty_delta;
    if prospective < -0.0005 then
      raise exception
        'Insufficient stock: prep_product_id % at % would go to % (insert rejected). Make or transfer more prep first.',
        new.prep_product_id, new.location, round(prospective,4);
    end if;

  elsif TG_TABLE_NAME = 'fg_ledger' then
    select coalesce(sum(qty_delta), 0) into prospective
    from production.fg_ledger where fg_sku_id = new.fg_sku_id;
    prospective := prospective + new.qty_delta;
    if prospective < -0.0005 then
      raise exception
        'Insufficient stock: fg_sku_id % would go to % (insert rejected). Make more FG first.',
        new.fg_sku_id, round(prospective,4);
    end if;
  end if;

  return new;
end $function$;

-- 2. Record production for one flavour and format.
create or replace function production.record_production(
  p_fg_sku_id bigint,
  p_units     numeric,
  p_user_id   uuid,
  p_note      text default null
) returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_lpu      numeric;
  v_litres   numeric;
  v_flavour  bigint;
  v_prep     bigint;
  v_yield    numeric;
  v_unit_id  bigint;
  v_lines    integer := 0;
  v_ids      bigint[] := '{}';
  v_short    jsonb;
  r          record;
begin
  if p_units is null or p_units <= 0 then
    raise exception 'Quantity must be greater than 0';
  end if;

  -- litres per counted unit = unit volume x units per pack
  select (pf.unit_volume_ml * pf.units_per_pack) / 1000.0, s.flavour_id
    into v_lpu, v_flavour
    from sales.skus s
    join sales.pack_formats pf on pf.id = s.pack_format_id
   where s.id = p_fg_sku_id;

  if v_lpu is null or v_lpu = 0 then
    raise exception 'Cannot determine litres per unit for SKU %', p_fg_sku_id;
  end if;

  v_litres := p_units * v_lpu;

  perform set_config('icestasy.ledger_write_allowed', '1', true);
  perform set_config('icestasy.allow_negative_rm', '1', true);

  -- Finished goods: the fg_units trigger posts the fg_ledger line
  insert into production.fg_units(fg_sku_id, qty_produced, produced_by, status, note)
  values (p_fg_sku_id, p_units, p_user_id, 'posted', p_note)
  returning id into v_unit_id;

  -- Raw materials: recipe quantities are per batch of batch_yield_l
  select id, batch_yield_l into v_prep, v_yield
    from production.prep_products
   where flavour_id = v_flavour and status = 'active'
   order by id
   limit 1;

  if v_prep is not null and coalesce(v_yield, 0) > 0 then
    for r in
      select rm_item_id, qty_per_unit
        from production.prep_recipes
       where prep_product_id = v_prep and qty_per_unit is not null and qty_per_unit > 0
    loop
      insert into production.rm_ledger(rm_item_id, qty_delta, movement, ref_table, ref_id, owner_id, note)
      values (r.rm_item_id, -round(r.qty_per_unit * v_litres / v_yield, 4),
              'issue_to_fg', 'fg_units', v_unit_id, p_user_id,
              format('%s L made', round(v_litres, 2)));
      v_lines := v_lines + 1;
      v_ids := v_ids || r.rm_item_id;
    end loop;
  end if;

  -- Items now below zero (book stock short: receipt not entered yet, or a count is due)
  select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'unit', i.unit, 'on_hand', t.bal)), '[]'::jsonb)
    into v_short
    from (
      select rm_item_id, sum(qty_delta) as bal
        from production.rm_ledger
       where rm_item_id = any(v_ids)
       group by rm_item_id
      having sum(qty_delta) < -0.0005
    ) t
    join production.rm_items i on i.id = t.rm_item_id;

  return jsonb_build_object(
    'fg_unit_id',    v_unit_id,
    'units',         p_units,
    'litres',        round(v_litres, 4),
    'rm_lines',      v_lines,
    'recipe_found',  v_lines > 0,
    'short_items',   v_short
  );
end $function$;

revoke all on function production.record_production(bigint, numeric, uuid, text) from public, anon, authenticated;
grant execute on function production.record_production(bigint, numeric, uuid, text) to service_role;
