-- Row Level Security for AquaLink.
-- The Node API uses the service role and performs its own authorization checks;
-- these policies are an additional layer for direct Supabase client access.

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'owner' and is_active = true
  );
$$;

create or replace function public.is_rider()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'rider' and is_active = true
  );
$$;

create or replace function public.owns_order(p_order_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.orders o
    join public.customers c on c.id = o.customer_id
    where o.id = p_order_id and c.user_id = auth.uid()
  );
$$;

create or replace function public.assigned_order(p_order_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.deliveries d
    join public.riders r on r.id = d.rider_id
    where d.order_id = p_order_id and r.user_id = auth.uid()
  );
$$;

create or replace function public.assigned_delivery(p_delivery_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.deliveries d
    join public.riders r on r.id = d.rider_id
    where d.id = p_delivery_id and r.user_id = auth.uid()
  );
$$;

-- Enable RLS on every business table.
alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.riders enable row level security;
alter table public.products enable row level security;
alter table public.inventory enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.deliveries enable row level security;
alter table public.delivery_status_history enable row level security;
alter table public.reservations enable row level security;
alter table public.cod_collections enable row level security;
alter table public.sales enable row level security;
alter table public.expenses enable row level security;
alter table public.customer_feedback enable row level security;
alter table public.complaint_resolutions enable row level security;
alter table public.notifications enable row level security;
alter table public.business_settings enable row level security;

-- profiles
drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists profiles_owner_all on public.profiles;
create policy profiles_owner_all on public.profiles for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- customers
drop policy if exists customers_select on public.customers;
create policy customers_select on public.customers for select to authenticated using (user_id = auth.uid() or public.is_owner());
drop policy if exists customers_insert_self on public.customers;
create policy customers_insert_self on public.customers for insert to authenticated with check (user_id = auth.uid());
drop policy if exists customers_owner_write on public.customers;
create policy customers_owner_write on public.customers for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- riders
drop policy if exists riders_select on public.riders;
create policy riders_select on public.riders for select to authenticated using (user_id = auth.uid() or public.is_owner());
drop policy if exists riders_owner_write on public.riders;
create policy riders_owner_write on public.riders for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- products / inventory
drop policy if exists products_read on public.products;
create policy products_read on public.products for select to authenticated using (true);
drop policy if exists products_owner_write on public.products;
create policy products_owner_write on public.products for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists inventory_read on public.inventory;
create policy inventory_read on public.inventory for select to authenticated using (true);
drop policy if exists inventory_owner_write on public.inventory;
create policy inventory_owner_write on public.inventory for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists movements_read on public.inventory_movements;
create policy movements_read on public.inventory_movements for select to authenticated using (public.is_owner());
drop policy if exists movements_owner_write on public.inventory_movements;
create policy movements_owner_write on public.inventory_movements for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- orders and line items
drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select to authenticated
  using (public.is_owner() or public.owns_order(id) or public.assigned_order(id));
drop policy if exists orders_insert_own on public.orders;
create policy orders_insert_own on public.orders for insert to authenticated with check (public.owns_order(customer_id));
drop policy if exists orders_owner_update on public.orders;
create policy orders_owner_update on public.orders for update to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists order_items_read on public.order_items;
create policy order_items_read on public.order_items for select to authenticated
  using (public.is_owner() or public.owns_order(order_id) or public.assigned_order(order_id));
drop policy if exists order_items_insert_own on public.order_items;
create policy order_items_insert_own on public.order_items for insert to authenticated with check (public.owns_order(order_id));

-- deliveries and history
drop policy if exists deliveries_read on public.deliveries;
create policy deliveries_read on public.deliveries for select to authenticated
  using (public.is_owner() or public.assigned_delivery(id) or public.owns_order(order_id));
drop policy if exists deliveries_owner_write on public.deliveries;
create policy deliveries_owner_write on public.deliveries for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists delivery_history_read on public.delivery_status_history;
create policy delivery_history_read on public.delivery_status_history for select to authenticated
  using (public.is_owner() or public.assigned_delivery(delivery_id) or public.owns_order((select order_id from public.deliveries where id = delivery_id)));

-- reservations
drop policy if exists reservations_read on public.reservations;
create policy reservations_read on public.reservations for select to authenticated
  using (public.is_owner() or public.owns_order(order_id) or public.assigned_order(order_id));
drop policy if exists reservations_customer_insert on public.reservations;
create policy reservations_customer_insert on public.reservations for insert to authenticated with check (public.owns_order(order_id));
drop policy if exists reservations_owner_write on public.reservations;
create policy reservations_owner_write on public.reservations for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- COD and sales. Riders.id equals profiles.id by schema invariant, so auth.uid()
-- can be compared directly with cod_collections.rider_id.
drop policy if exists cod_read on public.cod_collections;
create policy cod_read on public.cod_collections for select to authenticated
  using (public.is_owner() or public.assigned_order(order_id) or public.owns_order(order_id));
drop policy if exists cod_rider_insert on public.cod_collections;
create policy cod_rider_insert on public.cod_collections for insert to authenticated with check (rider_id = auth.uid() and public.assigned_order(order_id));
drop policy if exists sales_read on public.sales;
create policy sales_read on public.sales for select to authenticated using (public.is_owner() or public.owns_order(order_id));
drop policy if exists sales_owner_write on public.sales;
create policy sales_owner_write on public.sales for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- Feedback
drop policy if exists feedback_read on public.customer_feedback;
create policy feedback_read on public.customer_feedback for select to authenticated
  using (public.is_owner() or customer_id = auth.uid());
drop policy if exists feedback_insert_own on public.customer_feedback;
create policy feedback_insert_own on public.customer_feedback for insert to authenticated with check (customer_id = auth.uid());
drop policy if exists feedback_owner_update on public.customer_feedback;
create policy feedback_owner_update on public.customer_feedback for update to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists resolutions_read on public.complaint_resolutions;
create policy resolutions_read on public.complaint_resolutions for select to authenticated
  using (public.is_owner() or exists (select 1 from public.customer_feedback f where f.id = feedback_id and f.customer_id = auth.uid()));
drop policy if exists resolutions_owner_write on public.complaint_resolutions;
create policy resolutions_owner_write on public.complaint_resolutions for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- Expenses
drop policy if exists expenses_owner_all on public.expenses;
create policy expenses_owner_all on public.expenses for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- Notifications
drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications for select to authenticated
  using (user_id = auth.uid() or (role = 'owner' and public.is_owner()));
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Business settings
drop policy if exists settings_read on public.business_settings;
create policy settings_read on public.business_settings for select to authenticated using (true);
drop policy if exists settings_owner_write on public.business_settings;
create policy settings_owner_write on public.business_settings for all to authenticated using (public.is_owner()) with check (public.is_owner());
