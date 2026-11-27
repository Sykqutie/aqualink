-- Verifies that RLS isolates customers and riders from each other's records.
-- Run after schema.sql + migrations (and local-auth-shim.sql for local Docker tests).

-- Fixture: two customers, two riders, one owner, one order per customer.
insert into auth.users (id, email, raw_user_meta_data) values
  ('90000000-0000-0000-0000-000000000001', 'rls-owner@test.local', '{"role":"owner","full_name":"RLS Owner"}'::jsonb),
  ('90000000-0000-0000-0000-000000000002', 'rls-rider-a@test.local', '{"role":"rider","full_name":"Rider A"}'::jsonb),
  ('90000000-0000-0000-0000-000000000003', 'rls-rider-b@test.local', '{"role":"rider","full_name":"Rider B"}'::jsonb),
  ('90000000-0000-0000-0000-000000000004', 'rls-customer-a@test.local', '{"role":"customer","full_name":"Customer A"}'::jsonb),
  ('90000000-0000-0000-0000-000000000005', 'rls-customer-b@test.local', '{"role":"customer","full_name":"Customer B"}'::jsonb);

insert into public.customers (id, user_id, full_name, phone, email, address) values
  ('90000000-0000-0000-0000-000000000004', '90000000-0000-0000-0000-000000000004', 'Customer A', '09170000004', 'rls-customer-a@test.local', 'Address A'),
  ('90000000-0000-0000-0000-000000000005', '90000000-0000-0000-0000-000000000005', 'Customer B', '09170000005', 'rls-customer-b@test.local', 'Address B');

insert into public.riders (id, user_id, full_name, phone, email) values
  ('90000000-0000-0000-0000-000000000002', '90000000-0000-0000-0000-000000000002', 'Rider A', '09170000002', 'rls-rider-a@test.local'),
  ('90000000-0000-0000-0000-000000000003', '90000000-0000-0000-0000-000000000003', 'Rider B', '09170000003', 'rls-rider-b@test.local');

insert into public.products (id, name, category, price, stock_quantity, low_stock_threshold, unit)
values ('90000000-0000-0000-0000-999999999999', 'RLS Test Water', 'Bottled Water', 40, 100, 5, 'jug');
insert into public.inventory (product_id, quantity)
values ('90000000-0000-0000-0000-999999999999', 100);

select public.rpc_create_order(
  '90000000-0000-0000-0000-000000000004', 'rush',
  '[{"productId":"90000000-0000-0000-0000-999999999999","quantity":1}]'::jsonb
);
select public.rpc_create_order(
  '90000000-0000-0000-0000-000000000005', 'rush',
  '[{"productId":"90000000-0000-0000-0000-999999999999","quantity":1}]'::jsonb
);

-- Approve both orders; assign only the first one to Rider A.
do $$
declare
  v_order_a uuid;
  v_order_b uuid;
begin
  select id into v_order_a from public.orders
   where customer_id = '90000000-0000-0000-0000-000000000004';
  select id into v_order_b from public.orders
   where customer_id = '90000000-0000-0000-0000-000000000005';
  perform public.rpc_approve_order(v_order_a, '90000000-0000-0000-0000-000000000001');
  perform public.rpc_approve_order(v_order_b, '90000000-0000-0000-0000-000000000001');
  perform public.rpc_assign_rider(v_order_a, '90000000-0000-0000-0000-000000000002',
    '90000000-0000-0000-0000-000000000001');
  perform set_config('test.rls_order_a', v_order_a::text, false);
  perform set_config('test.rls_order_b', v_order_b::text, false);
end $$;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

begin;
set local role authenticated;

do $$
declare
  v_count integer;
begin
  -- Customer A sees only their own order.
  perform set_config('test.uid', '90000000-0000-0000-0000-000000000004', false);
  select count(*) into v_count from public.orders;
  if v_count <> 1 then raise exception 'customer A visibility incorrect: %', v_count; end if;
  select count(*) into v_count from public.orders where id = current_setting('test.rls_order_b')::uuid;
  if v_count <> 0 then raise exception 'customer A can read customer B order'; end if;

  -- Customer B sees only their own order.
  perform set_config('test.uid', '90000000-0000-0000-0000-000000000005', false);
  select count(*) into v_count from public.orders;
  if v_count <> 1 then raise exception 'customer B visibility incorrect: %', v_count; end if;
  select count(*) into v_count from public.orders where id = current_setting('test.rls_order_a')::uuid;
  if v_count <> 0 then raise exception 'customer B can read customer A order'; end if;

  -- Rider A sees only the assigned delivery; Rider B sees none.
  perform set_config('test.uid', '90000000-0000-0000-0000-000000000002', false);
  select count(*) into v_count from public.deliveries;
  if v_count <> 1 then raise exception 'assigned rider visibility incorrect: %', v_count; end if;
  perform set_config('test.uid', '90000000-0000-0000-0000-000000000003', false);
  select count(*) into v_count from public.deliveries;
  if v_count <> 0 then raise exception 'unassigned rider can read deliveries'; end if;

  -- Rider B cannot insert COD for an order assigned to Rider A.
  begin
    insert into public.cod_collections(order_id, rider_id, amount)
    values (current_setting('test.rls_order_a')::uuid, '90000000-0000-0000-0000-000000000003', 40);
    raise exception 'RLS allowed a rider to collect COD for another rider';
  exception when insufficient_privilege or check_violation then
    null;
  end;

  -- Owner sees every order.
  perform set_config('test.uid', '90000000-0000-0000-0000-000000000001', false);
  select count(*) into v_count from public.orders
   where id in (current_setting('test.rls_order_a')::uuid, current_setting('test.rls_order_b')::uuid);
  if v_count <> 2 then raise exception 'owner visibility incorrect: %', v_count; end if;
end $$;

reset role;
commit;

\echo 'All AquaLink RLS assertions passed.'
