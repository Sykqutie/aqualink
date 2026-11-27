-- Development seed data. Safe to run more than once.
-- Customer/rider/owner accounts are created with scripts/seed-dev-accounts.js
-- because Supabase Auth users require the Auth Admin API.

insert into public.business_settings (business_name, contact_number, email, address, low_stock_threshold)
select 'AquaLink Water Refilling Station', '+63 900 000 0000', 'hello@aqualink.example', '123 Water Street, Your City', 10
where not exists (select 1 from public.business_settings);

insert into public.products (name, category, description, price, stock_quantity, low_stock_threshold, unit)
select * from (values
  ('Purified Water 500ml', 'Bottled Water', 'Single-use purified bottled water', 20.00, 120, 24, 'bottle'),
  ('Purified Water 1L', 'Bottled Water', 'Everyday purified drinking water', 35.00, 90, 18, 'bottle'),
  ('Purified Water 5L', 'Bottled Water', 'Family-size purified water jug', 95.00, 40, 8, 'jug'),
  ('Mineral Water 1L', 'Mineral Water', 'Natural mineral water', 45.00, 36, 10, 'bottle'),
  ('Distilled Water 4L', 'Distilled Water', 'For appliances and laboratory use', 110.00, 12, 6, 'jug'),
  ('Water Dispenser Refill', 'Refill Service', 'Refill of a customer water dispenser container', 70.00, 30, 6, 'refill')
) as v(name, category, description, price, stock_quantity, low_stock_threshold, unit)
where not exists (select 1 from public.products where name = v.name);

insert into public.inventory (product_id, quantity)
select p.id, p.stock_quantity from public.products p
on conflict (product_id) do nothing;

insert into public.inventory_movements (product_id, change_quantity, movement_type, note)
select p.id, p.stock_quantity, 'restock', 'Development seed stock'
from public.products p
where not exists (
  select 1 from public.inventory_movements m
  where m.product_id = p.id and m.movement_type = 'restock' and m.note = 'Development seed stock'
);
