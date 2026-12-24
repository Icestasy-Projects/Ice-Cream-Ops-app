-- Record production and deduct raw materials from the recipe.
-- The factory enters what was made per flavour and format, all formats of one flavour together.
-- Raw materials are put in for lots of 10 bulks (4 L each) but aeration makes a lot yield 10 to 15
-- bulks, so the bulks made are floored to a multiple of 10 before the recipe is applied:
-- 33 bulks made -> ingredients for 30 bulks (120 L of recipe). From 1 up to 10 bulks still uses one
-- whole lot (flavours like kaju katli and pista give less than 10); under 1 bulk charges nothing. Smaller packs count as bulks by
-- volume (12 cups = 2 L = half a bulk; a dozen 50 ml samples = 0.6 L = 0.15 bulk).
-- No remainder is carried over: a lot that gave 15 bulks must not be charged again later.
-- Recipe quantities (production.prep_recipes) are per batch of prep_products.batch_yield_l.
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

-- 2. Record production for one flavour: p_items = [{"fg_sku_id": 1, "units": 33}, ...]
drop function if exists production.record_production(bigint, numeric, uuid, text);
create or replace function production.record_production(
  p_items   jsonb,
  p_user_id uuid,
  p_note    text default null
) returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  c_bulk_l    constant numeric := 4;    -- litres in one bulk
  c_lot       constant numeric := 10;   -- bulks of raw material put in per lot
  c_max_yield constant numeric := 15;   -- most bulks one lot can give
  v_flavour   bigint;
  v_flav_row  bigint;
  v_litres    numeric := 0;
  v_bulks     numeric;
  v_lots      integer;
  v_charged   numeric;
  v_charged_l numeric;
  v_prep      bigint;
  v_yield     numeric;
  v_first_id  bigint;
  v_unit_id   bigint;
  v_unit_ids  bigint[] := '{}';
  v_lines     integer := 0;
  v_ids       bigint[] := '{}';
  v_short     jsonb;
  v_has_recipe boolean := false;
  v_lpu       numeric;
  v_sku       bigint;
  v_units     numeric;
  it          jsonb;
  r           record;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Enter a quantity for at least one format';
  end if;

  -- 1. Validate and total the litres; every SKU must be the same flavour
  for it in select * from jsonb_array_elements(p_items) loop
    v_sku   := (it->>'fg_sku_id')::bigint;
    v_units := (it->>'units')::numeric;
    if v_units is null or v_units <= 0 then
      raise exception 'Quantity must be greater than 0';
    end if;
    select (pf.unit_volume_ml * pf.units_per_pack) / 1000.0, s.flavour_id
      into v_lpu, v_flav_row
      from sales.skus s
      join sales.pack_formats pf on pf.id = s.pack_format_id
     where s.id = v_sku;
    if v_lpu is null or v_lpu = 0 then
      raise exception 'Cannot determine litres per unit for SKU %', v_sku;
    end if;
    if v_flavour is null then v_flavour := v_flav_row;
    elsif v_flavour is distinct from v_flav_row then
      raise exception 'All formats in one entry must be the same flavour';
    end if;
    v_litres := v_litres + v_units * v_lpu;
  end loop;

  v_bulks     := v_litres / c_bulk_l;
  -- 10 or more: whole lots of 10. 1 to under 10: one lot (some flavours, e.g. kaju katli and pista,
  -- give less than 10 from a lot). Under 1 bulk (only a few cups or samples): nothing is charged.
  v_lots      := case when v_bulks >= c_lot then floor(v_bulks / c_lot) when v_bulks >= 1 then 1 else 0 end;
  v_charged   := v_lots * c_lot;
  v_charged_l := v_charged * c_bulk_l;

  perform set_config('icestasy.ledger_write_allowed', '1', true);
  perform set_config('icestasy.allow_negative_rm', '1', true);

  -- 2. Finished goods: the fg_units trigger posts the fg_ledger line for each format
  for it in select * from jsonb_array_elements(p_items) loop
    insert into production.fg_units(fg_sku_id, qty_produced, produced_by, status, note)
    values ((it->>'fg_sku_id')::bigint, (it->>'units')::numeric, p_user_id, 'posted', p_note)
    returning id into v_unit_id;
    v_unit_ids := v_unit_ids || v_unit_id;
    if v_first_id is null then v_first_id := v_unit_id; end if;
  end loop;

  -- 3. Raw materials: the recipe scaled to the bulks charged (whole lots of 10)
  select id, batch_yield_l into v_prep, v_yield
    from production.prep_products
   where flavour_id = v_flavour and status = 'active'
   order by id
   limit 1;

  if v_prep is not null and coalesce(v_yield, 0) > 0 then
    select exists(select 1 from production.prep_recipes
                   where prep_product_id = v_prep and qty_per_unit is not null and qty_per_unit > 0)
      into v_has_recipe;
    if v_lots > 0 then
      for r in
        select rm_item_id, qty_per_unit
          from production.prep_recipes
         where prep_product_id = v_prep and qty_per_unit is not null and qty_per_unit > 0
      loop
        insert into production.rm_ledger(rm_item_id, qty_delta, movement, ref_table, ref_id, owner_id, note)
        values (r.rm_item_id, -round(r.qty_per_unit * v_charged_l / v_yield, 4),
                'issue_to_fg', 'fg_units', v_first_id, p_user_id,
                format('%s bulks made, ingredients for %s', round(v_bulks, 2), v_charged));
        v_lines := v_lines + 1;
        v_ids := v_ids || r.rm_item_id;
      end loop;
    end if;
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
    'fg_unit_ids',    to_jsonb(v_unit_ids),
    'litres',         round(v_litres, 4),
    'bulks_made',     round(v_bulks, 2),
    'bulks_charged',  v_charged,
    'lots',           v_lots,
    'over_max',       (v_lots > 0 and v_bulks / v_lots > c_max_yield),
    'rm_lines',       v_lines,
    'recipe_found',   v_has_recipe,
    'short_items',    v_short
  );
end $function$;

revoke all on function production.record_production(jsonb, uuid, text) from public, anon, authenticated;
grant execute on function production.record_production(jsonb, uuid, text) to service_role;
