-- End-to-end SQL test of AquaLink's atomic order workflow.
-- Run against a fresh local PostgreSQL database after schema.sql and migrations.

-- Test principals
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'owner@test.local', '{"role":"owner","full_name":"Owner"}'::jsonb),
  ('22222222-2222-2222-2222-222222222222', 'rider@test.local', '{"role":"rider","full_name":"Rider"}'::jsonb),
  ('33333333-3333-3333-3333-333333333333', 'customer@test.local', '{"role":"customer","full_name":"Customer"}'::jsonb),
  ('44444444-4444-4444-4444-444444444444', 'other-rider@test.local', '{"role":"rider","full_name":"Other Rider"}'::jsonb);

-- Profiles are created automatically by the handle_new_user trigger.

insert into public.customers (id, user_id, full_name, phone, email, address) values
  ('33333333-3333-3333-3333-333333333333', '33333333-3333-3333-3333-333333333333', 'Customer', '09171234567', 'customer@test.local', '123 Water Street');

insert into public.riders (id, user_id, full_name, phone, email) values
  ('22222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222', 'Rider', '09179876543', 'rider@test.local'),
  ('44444444-4444-4444-4444-444444444444', '44444444-4444-4444-4444-444444444444', 'Other Rider', '09170000000', 'other-rider@test.local');

insert into public.products (id, name, category, price, stock_quantity, low_stock_threshold, unit)
values ('11111111-2222-3333-4444-555555555555', 'Test Water 5L', 'Bottled Water', 35, 50, 5, 'jug');
insert into public.inventory (product_id, quantity)
values ('11111111-2222-3333-4444-555555555555', 50);

-- 1. Creating an order prices items from the database and creates a delivery + sale.
do $$
declare
  v_order jsonb;
  v_count integer;
begin
  v_order := public.rpc_create_order(
    p_customer_id := '33333333-3333-3333-3333-333333333333',
    p_delivery_type := 'rush',
    p_items := '[{"productId":"11111111-2222-3333-4444-555555555555","quantity":2}]'::jsonb
  );
  if v_order->>'status' <> 'order_received' then raise exception 'order status incorrect'; end if;
  if (v_order->>'totalAmount')::numeric <> 70 then raise exception 'price was not taken from the database'; end if;
  select count(*) into v_count from public.deliveries where order_id = (v_order->>'id')::uuid;
  if v_count <> 1 then raise exception 'delivery record missing'; end if;
  perform set_config('test.order_id', v_order->>'id', false);
end $$;

-- 2. Approval deducts stock exactly once and creates an unpaid sale.
do $$
declare
  v_order_id uuid := current_setting('test.order_id')::uuid;
  v_stock integer;
  v_sales integer;
begin
  v_stock := (select quantity from public.inventory where product_id = '11111111-2222-3333-4444-555555555555');
  perform public.rpc_approve_order(v_order_id, '11111111-1111-1111-1111-111111111111');
  if (select quantity from public.inventory where product_id = '11111111-2222-3333-4444-555555555555') <> v_stock - 2 then
    raise exception 'stock was not deducted';
  end if;
  select count(*) into v_sales from public.sales where order_id = v_order_id;
  if v_sales <> 1 then raise exception 'sales record missing'; end if;
  if (select status from public.orders where id = v_order_id) <> 'preparing' then raise exception 'status not preparing'; end if;
  begin
    perform public.rpc_approve_order(v_order_id, '11111111-1111-1111-1111-111111111111');
    raise exception 'second approval was not blocked';
  exception when others then
    if sqlerrm not like '%Only a received order%' then raise; end if;
  end;
end $$;

-- 3. Only an owner can assign a rider; assignment moves the order to "assigned".
do $$
begin
  begin
    perform public.rpc_assign_rider(current_setting('test.order_id')::uuid,
      '22222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222');
    raise exception 'rider was allowed to assign a rider';
  exception when others then
    if sqlerrm not like '%Only an owner%' then raise; end if;
  end;
  perform public.rpc_assign_rider(current_setting('test.order_id')::uuid,
    '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111');
  if (select status from public.orders where id = current_setting('test.order_id')::uuid) <> 'assigned' then
    raise exception 'assignment did not update order status';
  end if;
end $$;

-- 4. Only the assigned rider can move the delivery; workflow must be sequential.
do $$
declare
  v_delivery_id uuid := (select id from public.deliveries where order_id = current_setting('test.order_id')::uuid);
begin
  begin
    perform public.rpc_update_delivery(v_delivery_id, '44444444-4444-4444-4444-444444444444', 'out_for_delivery');
    raise exception 'unassigned rider was allowed to update delivery';
  exception when others then
    if sqlerrm not like '%assigned to you%' then raise; end if;
  end;
  begin
    perform public.rpc_update_delivery(v_delivery_id, '22222222-2222-2222-2222-222222222222', 'delivered');
    raise exception 'invalid status jump was allowed';
  exception when others then
    if sqlerrm not like '%Invalid delivery status transition%' then raise; end if;
  end;
  perform public.rpc_update_delivery(v_delivery_id, '22222222-2222-2222-2222-222222222222', 'out_for_delivery');
  perform public.rpc_update_delivery(v_delivery_id, '22222222-2222-2222-2222-222222222222', 'delivered');
  if (select status from public.orders where id = current_setting('test.order_id')::uuid) <> 'delivered' then
    raise exception 'order did not reach delivered';
  end if;
end $$;

-- 5. COD is recorded once, updates the sale and rejects duplicates.
do $$
declare
  v_order_id uuid := current_setting('test.order_id')::uuid;
begin
  perform public.rpc_record_cod(v_order_id, '22222222-2222-2222-2222-222222222222', 70, 'Cash received');
  if (select cod_status from public.orders where id = v_order_id) <> 'paid' then raise exception 'order COD not marked paid'; end if;
  if (select payment_status from public.sales where order_id = v_order_id) <> 'paid' then raise exception 'sale not marked paid'; end if;
  begin
    perform public.rpc_record_cod(v_order_id, '22222222-2222-2222-2222-222222222222', 70, 'Duplicate');
    raise exception 'duplicate COD was not blocked';
  exception when others then
    if sqlerrm not like '%already been recorded%' then raise; end if;
  end;
end $$;

-- 6. Cancelling an approved order releases stock and removes its sale.
do $$
declare
  v_order jsonb;
  v_order_id uuid;
  v_stock_before integer;
  v_stock_after integer;
begin
  v_stock_before := (select quantity from public.inventory where product_id = '11111111-2222-3333-4444-555555555555');
  v_order := public.rpc_create_order(
    p_customer_id := '33333333-3333-3333-3333-333333333333',
    p_delivery_type := 'rush',
    p_items := '[{"productId":"11111111-2222-3333-4444-555555555555","quantity":3}]'::jsonb
  );
  v_order_id := (v_order->>'id')::uuid;
  perform public.rpc_approve_order(v_order_id, '11111111-1111-1111-1111-111111111111');
  perform public.rpc_cancel_order(v_order_id, '11111111-1111-1111-1111-111111111111', 'Customer requested');
  v_stock_after := (select quantity from public.inventory where product_id = '11111111-2222-3333-4444-555555555555');
  if v_stock_after <> v_stock_before then raise exception 'stock was not released on cancellation'; end if;
  if exists (select 1 from public.sales where order_id = v_order_id) then raise exception 'cancelled sale was not removed'; end if;
end $$;

-- 7. Scheduled orders require a date/time and create a reservation for owner review.
do $$
declare
  v_order jsonb;
  v_order_id uuid;
begin
  begin
    perform public.rpc_create_order(
      p_customer_id := '33333333-3333-3333-3333-333333333333',
      p_delivery_type := 'scheduled',
      p_items := '[{"productId":"11111111-2222-3333-4444-555555555555","quantity":1}]'::jsonb
    );
    raise exception 'scheduled order without a date was allowed';
  exception when others then
    if sqlerrm not like '%require a date and time%' then raise; end if;
  end;
  v_order := public.rpc_create_order(
    p_customer_id := '33333333-3333-3333-3333-333333333333',
    p_delivery_type := 'scheduled',
    p_items := '[{"productId":"11111111-2222-3333-4444-555555555555","quantity":1}]'::jsonb,
    p_scheduled_date := current_date + 1,
    p_scheduled_time := '10:30'::time
  );
  v_order_id := (v_order->>'id')::uuid;
  if not exists (select 1 from public.reservations where order_id = v_order_id and status = 'pending') then
    raise exception 'reservation not created';
  end if;
end $$;

\echo 'All AquaLink SQL integration assertions passed.'
