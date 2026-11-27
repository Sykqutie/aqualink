-- Atomic business transactions. All functions are SECURITY DEFINER so stock,
-- status and payment updates happen in a single database transaction.

create or replace function public.assert_owner(p_actor uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_actor is null or not exists (
    select 1 from public.profiles where id = p_actor and role = 'owner' and is_active = true
  ) then
    raise exception 'Only an owner can perform this action.';
  end if;
end $$;

create or replace function public.add_notification(
  p_user_id uuid, p_role public.user_role, p_type text, p_title text, p_message text, p_reference uuid
)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.notifications(user_id, role, type, title, message, reference_id)
  values (p_user_id, p_role, p_type, p_title, p_message, p_reference);
end $$;

-- ---------------------------------------------------------------------------
-- Create an order. Prices always come from the database, never from the client.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_create_order(
  p_customer_id uuid,
  p_delivery_type public.delivery_type,
  p_items jsonb,
  p_instructions text default null,
  p_scheduled_date date default null,
  p_scheduled_time time default null
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_order public.orders;
  v_item jsonb;
  v_items jsonb := '{}'::jsonb;
  v_product uuid;
  v_quantity integer;
  v_price numeric(10,2);
  v_stock integer;
  v_available boolean;
  v_archived boolean;
  v_total numeric(10,2) := 0;
  v_customer_user uuid;
begin
  if p_customer_id is null or not exists (select 1 from public.customers where id = p_customer_id) then
    raise exception 'Customer account not found.';
  end if;
  if p_delivery_type = 'scheduled' and (p_scheduled_date is null or p_scheduled_time is null) then
    raise exception 'Scheduled deliveries require a date and time.';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one product to the order.';
  end if;

  -- Merge duplicate products so the unique (order_id, product_id) constraint is respected.
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product := (v_item->>'productId')::uuid;
    v_quantity := (v_item->>'quantity')::integer;
    if v_product is null or v_quantity is null or v_quantity < 1 then
      raise exception 'Invalid product quantity.';
    end if;
    v_items := jsonb_set(v_items, array[v_product::text], to_jsonb(coalesce((v_items->>v_product::text)::integer, 0) + v_quantity));
  end loop;

  if not exists (select 1 from jsonb_object_keys(v_items)) then
    raise exception 'Invalid order items.';
  end if;

  for v_product, v_quantity in
    select key::uuid, (value)::integer from jsonb_each_text(v_items)
  loop
    select price, stock_quantity, is_available, is_archived
      into v_price, v_stock, v_available, v_archived
      from public.products where id = v_product;
    if not found then raise exception 'A selected product no longer exists.'; end if;
    if v_archived or not v_available then raise exception 'A selected product is currently unavailable.'; end if;
    if v_quantity > v_stock then raise exception 'Insufficient stock for the selected product.'; end if;
    v_total := v_total + (v_price * v_quantity);
  end loop;

  insert into public.orders(
    customer_id, delivery_type, status, reservation_status, scheduled_date,
    scheduled_time, instructions, total_amount
  ) values (
    p_customer_id, p_delivery_type, 'order_received',
    case when p_delivery_type = 'scheduled' then 'pending'::public.reservation_status else null end,
    p_scheduled_date, p_scheduled_time, p_instructions, v_total
  ) returning * into v_order;

  for v_product, v_quantity in
    select key::uuid, (value)::integer from jsonb_each_text(v_items)
  loop
    select price into v_price from public.products where id = v_product;
    insert into public.order_items(order_id, product_id, quantity, unit_price, line_total)
      values (v_order.id, v_product, v_quantity, v_price, v_price * v_quantity);
  end loop;

  insert into public.deliveries(order_id, rider_id, status, priority)
    values (v_order.id, null, 'order_received', p_delivery_type);

  if p_delivery_type = 'scheduled' then
    insert into public.reservations(order_id, requested_date, requested_time, status)
      values (v_order.id, p_scheduled_date, p_scheduled_time, 'pending');
  end if;

  select user_id into v_customer_user from public.customers where id = p_customer_id;
  perform public.add_notification(v_customer_user, 'customer', 'order', 'Order received',
    'Order ' || v_order.order_number || ' has been received.', v_order.id);
  perform public.add_notification(null, 'owner',
    case when p_delivery_type = 'rush' then 'rush_order' else 'reservation' end,
    case when p_delivery_type = 'rush' then 'New rush order' else 'New reservation' end,
    'Order ' || v_order.order_number || ' was placed.', v_order.id);

  return jsonb_build_object(
    'id', v_order.id, 'orderNumber', v_order.order_number,
    'totalAmount', v_order.total_amount, 'status', v_order.status,
    'deliveryType', v_order.delivery_type
  );
end $$;

-- ---------------------------------------------------------------------------
-- Approve an order: deduct stock exactly once and create the sales record.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_approve_order(p_order_id uuid, p_actor uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_order public.orders;
  v_item record;
  v_stock integer;
  v_user uuid;
begin
  perform public.assert_owner(p_actor);
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_order.status <> 'order_received' then
    raise exception 'Only a received order can be approved.';
  end if;
  if v_order.stock_deducted then raise exception 'Stock was already deducted for this order.'; end if;

  for v_item in
    select oi.product_id, oi.quantity, p.name
      from public.order_items oi join public.products p on p.id = oi.product_id
     where oi.order_id = p_order_id
  loop
    select quantity into v_stock from public.inventory where product_id = v_item.product_id for update;
    if coalesce(v_stock, 0) < v_item.quantity then
      raise exception 'Insufficient stock to approve this order (%).', v_item.name;
    end if;
    insert into public.inventory_movements(product_id, order_id, change_quantity, movement_type, note, created_by)
      values (v_item.product_id, p_order_id, -v_item.quantity, 'order_deduct', 'Order approved', p_actor);
    update public.inventory set quantity = quantity - v_item.quantity where product_id = v_item.product_id;
  end loop;

  update public.orders
     set status = 'preparing', stock_deducted = true,
         reservation_status = case when delivery_type = 'scheduled' then 'approved'::public.reservation_status else reservation_status end,
         updated_at = now()
   where id = p_order_id;

  update public.deliveries set status = 'preparing', updated_at = now() where order_id = p_order_id;
  update public.reservations
     set status = 'approved', reviewed_by = p_actor, reviewed_at = now(), updated_at = now()
   where order_id = p_order_id and status = 'pending';

  insert into public.delivery_status_history(delivery_id, status, note, changed_by)
    select id, 'preparing', 'Order approved by owner', p_actor from public.deliveries where order_id = p_order_id;

  insert into public.sales(order_id, customer_id, total_amount, payment_status)
    values (p_order_id, v_order.customer_id, v_order.total_amount, 'unpaid')
    on conflict (order_id) do nothing;

  select user_id into v_user from public.customers where id = v_order.customer_id;
  perform public.add_notification(v_user, 'customer', 'order', 'Order approved',
    'Order ' || v_order.order_number || ' is being prepared.', p_order_id);

  return jsonb_build_object('id', p_order_id, 'status', 'preparing', 'stockDeducted', true);
end $$;

-- ---------------------------------------------------------------------------
-- Reject an order and release any stock that had already been deducted.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_reject_order(p_order_id uuid, p_actor uuid, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_order public.orders;
  v_item record;
  v_user uuid;
begin
  perform public.assert_owner(p_actor);
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_order.status not in ('order_received', 'preparing') then
    raise exception 'This order can no longer be rejected.';
  end if;

  if v_order.stock_deducted then
    for v_item in select product_id, quantity from public.order_items where order_id = p_order_id loop
      insert into public.inventory_movements(product_id, order_id, change_quantity, movement_type, note, created_by)
        values (v_item.product_id, p_order_id, v_item.quantity, 'order_release', 'Order rejected', p_actor);
      update public.inventory set quantity = quantity + v_item.quantity where product_id = v_item.product_id;
    end loop;
  end if;

  update public.orders
     set status = 'rejected', reservation_status = case when reservation_status is not null then 'rejected'::public.reservation_status else null end,
         updated_at = now()
   where id = p_order_id;
  update public.deliveries set status = 'rejected', updated_at = now() where order_id = p_order_id;
  update public.reservations
     set status = 'rejected', reviewed_by = p_actor, reviewed_at = now(), notes = p_reason, updated_at = now()
   where order_id = p_order_id;
  insert into public.delivery_status_history(delivery_id, status, note, changed_by)
    select id, 'rejected', coalesce(p_reason, 'Order rejected by owner'), p_actor from public.deliveries where order_id = p_order_id;
  delete from public.sales where order_id = p_order_id;

  select user_id into v_user from public.customers where id = v_order.customer_id;
  perform public.add_notification(v_user, 'customer', 'order', 'Order rejected',
    coalesce(p_reason, 'Your order was rejected. Please contact the station.'), p_order_id);

  return jsonb_build_object('id', p_order_id, 'status', 'rejected');
end $$;

-- ---------------------------------------------------------------------------
-- Cancel an order at any pre-completion stage.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_cancel_order(p_order_id uuid, p_actor uuid, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_order public.orders;
  v_item record;
  v_user uuid;
begin
  perform public.assert_owner(p_actor);
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_order.status in ('delivered', 'cancelled', 'rejected') then
    raise exception 'A completed, rejected or cancelled order cannot be cancelled again.';
  end if;
  if exists (select 1 from public.cod_collections where order_id = p_order_id) then
    raise exception 'An order with collected COD cannot be cancelled.';
  end if;

  if v_order.stock_deducted then
    for v_item in select product_id, quantity from public.order_items where order_id = p_order_id loop
      insert into public.inventory_movements(product_id, order_id, change_quantity, movement_type, note, created_by)
        values (v_item.product_id, p_order_id, v_item.quantity, 'order_release', 'Order cancelled', p_actor);
      update public.inventory set quantity = quantity + v_item.quantity where product_id = v_item.product_id;
    end loop;
  end if;

  update public.orders set status = 'cancelled', updated_at = now() where id = p_order_id;
  update public.deliveries set status = 'cancelled', updated_at = now() where order_id = p_order_id;
  update public.reservations set status = 'rejected', notes = p_reason, updated_at = now() where order_id = p_order_id;
  insert into public.delivery_status_history(delivery_id, status, note, changed_by)
    select id, 'cancelled', coalesce(p_reason, 'Order cancelled by owner'), p_actor from public.deliveries where order_id = p_order_id;
  delete from public.sales where order_id = p_order_id;

  select user_id into v_user from public.customers where id = v_order.customer_id;
  perform public.add_notification(v_user, 'customer', 'order', 'Order cancelled',
    coalesce(p_reason, 'Your order was cancelled.'), p_order_id);

  return jsonb_build_object('id', p_order_id, 'status', 'cancelled');
end $$;

-- ---------------------------------------------------------------------------
-- Assign or reassign a rider. Only an owner may call this.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_assign_rider(p_order_id uuid, p_rider_id uuid, p_actor uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_delivery public.deliveries;
  v_order public.orders;
  v_customer_user uuid;
  v_rider_user uuid;
  v_rider_name text;
begin
  perform public.assert_owner(p_actor);
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_order.status not in ('preparing', 'assigned') then
    raise exception 'Only a preparing or assigned order can be assigned to a rider.';
  end if;
  select * into v_delivery from public.deliveries where order_id = p_order_id for update;
  if not found then raise exception 'Delivery record not found.'; end if;

  select user_id, full_name into v_rider_user, v_rider_name
    from public.riders where id = p_rider_id and is_active = true;
  if not found then raise exception 'Active rider not found.'; end if;

  update public.deliveries
     set rider_id = p_rider_id, status = 'assigned', assigned_at = now(), updated_at = now()
   where id = v_delivery.id;
  update public.orders set status = 'assigned', updated_at = now() where id = p_order_id;
  insert into public.delivery_status_history(delivery_id, status, note, changed_by)
    values (v_delivery.id, 'assigned', 'Assigned to ' || v_rider_name, p_actor);

  select user_id into v_customer_user from public.customers where id = v_order.customer_id;
  perform public.add_notification(v_rider_user, 'rider', 'assignment', 'New delivery assigned',
    'Order ' || v_order.order_number || ' has been assigned to you.', p_order_id);
  perform public.add_notification(v_customer_user, 'customer', 'rider', 'Rider assigned',
    v_rider_name || ' has been assigned to your delivery.', p_order_id);

  return jsonb_build_object('id', v_delivery.id, 'orderId', p_order_id, 'riderId', p_rider_id, 'status', 'assigned');
end $$;

-- ---------------------------------------------------------------------------
-- Rider status update. Only the assigned rider is allowed to move a delivery.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_update_delivery(
  p_delivery_id uuid, p_actor uuid, p_new_status public.order_status, p_note text default null
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_delivery public.deliveries;
  v_order public.orders;
  v_customer_user uuid;
  v_rider_id uuid;
  v_new_status_text text;
begin
  select r.id into v_rider_id
    from public.riders r join public.profiles p on p.id = r.user_id
   where r.user_id = p_actor and p.role = 'rider' and p.is_active = true and r.is_active = true;
  if v_rider_id is null then raise exception 'Only an active rider can update deliveries.'; end if;

  select * into v_delivery from public.deliveries where id = p_delivery_id for update;
  if not found then raise exception 'Delivery not found.'; end if;
  if v_delivery.rider_id is null or v_delivery.rider_id <> v_rider_id then
    raise exception 'You can only update deliveries assigned to you.';
  end if;

  v_new_status_text := p_new_status::text;
  if not (
    (v_delivery.status = 'assigned' and v_new_status_text = 'out_for_delivery') or
    (v_delivery.status = 'out_for_delivery' and v_new_status_text = 'delivered')
  ) then
    raise exception 'Invalid delivery status transition.';
  end if;

  select * into v_order from public.orders where id = v_delivery.order_id for update;

  update public.deliveries
     set status = p_new_status,
         delivered_at = case when p_new_status = 'delivered' then now() else delivered_at end,
         updated_at = now()
   where id = p_delivery_id;
  update public.orders set status = p_new_status, updated_at = now() where id = v_order.id;
  insert into public.delivery_status_history(delivery_id, status, note, changed_by)
    values (p_delivery_id, p_new_status, p_note, p_actor);

  if p_new_status = 'delivered' then
    update public.sales set sold_at = now(), updated_at = now() where order_id = v_order.id;
  end if;

  select user_id into v_customer_user from public.customers where id = v_order.customer_id;
  perform public.add_notification(v_customer_user, 'customer', 'delivery',
    case when p_new_status = 'delivered' then 'Order delivered' else 'Order out for delivery' end,
    'Order ' || v_order.order_number || ' is now ' || replace(v_new_status_text, '_', ' ') || '.', v_order.id);
  perform public.add_notification(null, 'owner', 'delivery',
    case when p_new_status = 'delivered' then 'Delivery completed' else 'Delivery in progress' end,
    'Order ' || v_order.order_number || ' is now ' || replace(v_new_status_text, '_', ' ') || '.', v_order.id);

  return jsonb_build_object('id', p_delivery_id, 'orderId', v_order.id, 'status', p_new_status);
end $$;

-- ---------------------------------------------------------------------------
-- Record COD exactly once; the unique order_id constraint is the final guard.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_record_cod(
  p_order_id uuid, p_actor uuid, p_amount numeric, p_note text default null
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_order public.orders;
  v_delivery public.deliveries;
  v_collection_id uuid;
  v_customer_user uuid;
  v_rider_id uuid;
begin
  select r.id into v_rider_id
    from public.riders r join public.profiles p on p.id = r.user_id
   where r.user_id = p_actor and p.role = 'rider' and p.is_active = true and r.is_active = true;
  if v_rider_id is null then raise exception 'Only an active rider can record COD.'; end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  select * into v_delivery from public.deliveries where order_id = p_order_id for update;
  if not found or v_delivery.rider_id is null or v_delivery.rider_id <> v_rider_id then
    raise exception 'You can only collect COD for your own deliveries.';
  end if;
  if v_order.status not in ('out_for_delivery', 'delivered') then
    raise exception 'COD can only be recorded once the order is out for delivery.';
  end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Enter a valid collected amount.'; end if;
  if abs(p_amount - v_order.total_amount) > 0.01 then
    raise exception 'Collected amount must match the order total.';
  end if;
  if exists (select 1 from public.cod_collections where order_id = p_order_id) then
    raise exception 'COD has already been recorded for this order.';
  end if;

  insert into public.cod_collections(order_id, rider_id, amount, note, collected_at)
    values (p_order_id, v_rider_id, p_amount, p_note, now())
    returning id into v_collection_id;

  update public.orders set cod_status = 'paid', updated_at = now() where id = p_order_id;
  update public.sales
     set cod_collected_amount = p_amount, payment_status = 'paid', sold_at = coalesce(sold_at, now()), updated_at = now()
   where order_id = p_order_id;

  select user_id into v_customer_user from public.customers where id = v_order.customer_id;
  perform public.add_notification(null, 'owner', 'cod', 'COD collected',
    'Cash of ' || p_amount::text || ' was collected for order ' || v_order.order_number || '.', p_order_id);
  perform public.add_notification(v_customer_user, 'customer', 'payment', 'Payment recorded',
    'Your cash payment for order ' || v_order.order_number || ' was recorded.', p_order_id);

  return jsonb_build_object('id', v_collection_id, 'orderId', p_order_id, 'amount', p_amount, 'status', 'paid');
end $$;

grant execute on function public.rpc_create_order(uuid, public.delivery_type, jsonb, text, date, time) to authenticated, service_role;
grant execute on function public.rpc_approve_order(uuid, uuid) to authenticated, service_role;
grant execute on function public.rpc_reject_order(uuid, uuid, text) to authenticated, service_role;
grant execute on function public.rpc_cancel_order(uuid, uuid, text) to authenticated, service_role;
grant execute on function public.rpc_assign_rider(uuid, uuid, uuid) to authenticated, service_role;
grant execute on function public.rpc_update_delivery(uuid, uuid, public.order_status, text) to authenticated, service_role;
grant execute on function public.rpc_record_cod(uuid, uuid, numeric, text) to authenticated, service_role;
