-- AquaLink core schema
-- Run this file first in the Supabase SQL editor (or via the Supabase CLI).
-- Then apply the files in supabase/migrations/ in numerical order.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum ('customer', 'rider', 'owner');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.order_status as enum (
    'order_received', 'preparing', 'assigned', 'out_for_delivery',
    'delivered', 'rejected', 'cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.delivery_type as enum ('rush', 'scheduled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.reservation_status as enum ('pending', 'approved', 'rejected', 'rescheduled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_status as enum ('unpaid', 'paid');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.movement_type as enum ('restock', 'order_deduct', 'order_release', 'adjustment');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.feedback_type as enum ('feedback', 'complaint', 'suggestion');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.feedback_status as enum ('open', 'resolved', 'closed');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Creates a role record for every new Supabase Auth user.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.profiles (id, email, full_name, phone, role)
  values (
    new.id,
    lower(new.email),
    coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), split_part(new.email, '@', 1)),
    nullif(new.raw_user_meta_data->>'phone', ''),
    coalesce((new.raw_user_meta_data->>'role')::public.user_role, 'customer')
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  phone text,
  role public.user_role not null default 'customer',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Role records share their primary key with the auth profile. This is a deliberate
-- invariant: req.user.id (profiles.id) is used throughout the API as customers.id
-- and riders.id, so the two identifiers must never diverge.
create table if not exists public.customers (
  id uuid primary key references public.profiles(id) on delete cascade,
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  full_name text not null,
  phone text not null,
  email text not null,
  address text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.riders (
  id uuid primary key references public.profiles(id) on delete cascade,
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  full_name text not null,
  phone text not null,
  email text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Products and inventory
-- ---------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  description text,
  price numeric(10, 2) not null check (price > 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  low_stock_threshold integer not null default 10 check (low_stock_threshold >= 0),
  unit text not null default 'pcs',
  is_available boolean not null default true,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inventory (
  product_id uuid primary key references public.products(id) on delete cascade,
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now()
);

-- Keep the cached stock figure on products in sync with the inventory ledger.
create or replace function public.sync_inventory_to_product()
returns trigger language plpgsql as $$
begin
  update public.products
     set stock_quantity = new.quantity,
         is_available = case when new.quantity > 0 then is_available else false end,
         updated_at = now()
   where id = new.product_id;
  return new;
end $$;

drop trigger if exists inventory_sync_product on public.inventory;
create trigger inventory_sync_product
  after insert or update of quantity on public.inventory
  for each row execute function public.sync_inventory_to_product();

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create sequence if not exists public.order_number_seq start with 1000;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('AL-' || lpad(nextval('public.order_number_seq')::text, 6, '0')),
  customer_id uuid not null references public.customers(id) on delete restrict,
  delivery_type public.delivery_type not null default 'rush',
  status public.order_status not null default 'order_received',
  reservation_status public.reservation_status,
  scheduled_date date,
  scheduled_time time,
  instructions text,
  total_amount numeric(10, 2) not null check (total_amount >= 0),
  cod_status public.payment_status not null default 'unpaid',
  stock_deducted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_schedule_complete check (
    (delivery_type = 'scheduled' and scheduled_date is not null and scheduled_time is not null)
    or delivery_type = 'rush'
  )
);

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  order_id uuid references public.orders(id) on delete restrict,
  change_quantity integer not null,
  movement_type public.movement_type not null,
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint inventory_movements_order_product_unique
    unique (order_id, product_id, movement_type)
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  line_total numeric(10, 2) not null check (line_total >= 0),
  created_at timestamptz not null default now(),
  constraint order_items_order_product_unique unique (order_id, product_id)
);

create table if not exists public.deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  rider_id uuid references public.riders(id) on delete set null,
  status public.order_status not null default 'order_received',
  priority public.delivery_type not null default 'rush',
  assigned_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.delivery_status_history (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.deliveries(id) on delete cascade,
  status public.order_status not null,
  note text,
  changed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  requested_date date not null,
  requested_time time not null,
  approved_date date,
  approved_time time,
  status public.reservation_status not null default 'pending',
  notes text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cod_collections (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete restrict,
  rider_id uuid not null references public.riders(id) on delete restrict,
  amount numeric(10, 2) not null check (amount > 0),
  collected_at timestamptz not null default now(),
  note text,
  created_at timestamptz not null default now(),
  constraint cod_collections_unique_order unique (order_id)
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  total_amount numeric(10, 2) not null check (total_amount >= 0),
  cod_collected_amount numeric(10, 2) not null default 0 check (cod_collected_amount >= 0),
  payment_status public.payment_status not null default 'unpaid',
  sold_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sales_unique_order unique (order_id)
);

-- ---------------------------------------------------------------------------
-- Feedback, expenses, notifications, settings
-- ---------------------------------------------------------------------------
create table if not exists public.customer_feedback (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  customer_id uuid not null references public.customers(id) on delete cascade,
  type public.feedback_type not null default 'feedback',
  rating integer not null check (rating between 1 and 5),
  satisfaction text,
  comment text not null,
  status public.feedback_status not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint feedback_unique_order unique (order_id)
);

create table if not exists public.complaint_resolutions (
  id uuid primary key default gen_random_uuid(),
  feedback_id uuid not null unique references public.customer_feedback(id) on delete cascade,
  response text not null,
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null check (category in (
    'Fuel', 'Electricity', 'Water Utilities', 'Maintenance',
    'Supplies', 'Salaries', 'Other'
  )),
  amount numeric(10, 2) not null check (amount > 0),
  expense_date date not null default current_date,
  description text,
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  role public.user_role,
  type text not null,
  title text not null,
  message text not null,
  reference_id uuid,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.business_settings (
  id uuid primary key default gen_random_uuid(),
  business_name text not null default 'AquaLink Water Refilling Station',
  contact_number text,
  email text,
  address text,
  low_stock_threshold integer not null default 10,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
drop trigger if exists trg_customers_updated on public.customers;
create trigger trg_customers_updated before update on public.customers for each row execute function public.set_updated_at();
drop trigger if exists trg_riders_updated on public.riders;
create trigger trg_riders_updated before update on public.riders for each row execute function public.set_updated_at();
drop trigger if exists trg_products_updated on public.products;
create trigger trg_products_updated before update on public.products for each row execute function public.set_updated_at();
drop trigger if exists trg_inventory_updated on public.inventory;
create trigger trg_inventory_updated before update on public.inventory for each row execute function public.set_updated_at();
drop trigger if exists trg_orders_updated on public.orders;
create trigger trg_orders_updated before update on public.orders for each row execute function public.set_updated_at();
drop trigger if exists trg_deliveries_updated on public.deliveries;
create trigger trg_deliveries_updated before update on public.deliveries for each row execute function public.set_updated_at();
drop trigger if exists trg_reservations_updated on public.reservations;
create trigger trg_reservations_updated before update on public.reservations for each row execute function public.set_updated_at();
drop trigger if exists trg_sales_updated on public.sales;
create trigger trg_sales_updated before update on public.sales for each row execute function public.set_updated_at();
drop trigger if exists trg_feedback_updated on public.customer_feedback;
create trigger trg_feedback_updated before update on public.customer_feedback for each row execute function public.set_updated_at();
drop trigger if exists trg_expenses_updated on public.expenses;
create trigger trg_expenses_updated before update on public.expenses for each row execute function public.set_updated_at();
drop trigger if exists trg_settings_updated on public.business_settings;
create trigger trg_settings_updated before update on public.business_settings for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Indexes for frequently filtered/reporting columns
-- ---------------------------------------------------------------------------
create index if not exists idx_orders_customer on public.orders(customer_id);
create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_orders_created on public.orders(created_at desc);
create index if not exists idx_orders_delivery_type on public.orders(delivery_type);
create index if not exists idx_order_items_order on public.order_items(order_id);
create index if not exists idx_order_items_product on public.order_items(product_id);
create index if not exists idx_deliveries_rider on public.deliveries(rider_id);
create index if not exists idx_deliveries_status on public.deliveries(status);
create index if not exists idx_delivery_history_delivery on public.delivery_status_history(delivery_id, created_at);
create index if not exists idx_cod_rider on public.cod_collections(rider_id);
create index if not exists idx_cod_collected on public.cod_collections(collected_at desc);
create index if not exists idx_sales_created on public.sales(created_at desc);
create index if not exists idx_sales_customer on public.sales(customer_id);
create index if not exists idx_expenses_date on public.expenses(expense_date desc);
create index if not exists idx_expenses_category on public.expenses(category);
create index if not exists idx_feedback_customer on public.customer_feedback(customer_id);
create index if not exists idx_feedback_type_status on public.customer_feedback(type, status);
create index if not exists idx_notifications_user on public.notifications(user_id, created_at desc);
create index if not exists idx_notifications_role on public.notifications(role, created_at desc);
create index if not exists idx_inventory_movements_product on public.inventory_movements(product_id, created_at desc);
create index if not exists idx_products_available on public.products(is_available, is_archived);

-- ---------------------------------------------------------------------------
-- Supabase API role grants. RLS still limits anon/authenticated access;
-- service_role is used only by the server and bypasses RLS by design.
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant select on all tables in schema public to anon;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;

alter default privileges in schema public grant select on tables to anon;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
