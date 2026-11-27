-- Convenience views used by reports and dashboards.

create or replace view public.low_stock_products as
select p.id, p.name, p.category, p.stock_quantity, p.low_stock_threshold, p.unit, p.price,
       case when p.stock_quantity <= 0 then 'out_of_stock' else 'low_stock' end as alert_level
from public.products p
where p.is_archived = false and p.stock_quantity <= p.low_stock_threshold;

create or replace view public.order_summary as
select o.id, o.order_number, o.customer_id, o.status, o.delivery_type, o.total_amount,
       o.cod_status, o.created_at, c.full_name as customer_name,
       d.id as delivery_id, d.rider_id, r.full_name as rider_name
from public.orders o
join public.customers c on c.id = o.customer_id
left join public.deliveries d on d.order_id = o.id
left join public.riders r on r.id = d.rider_id;

create or replace view public.rider_performance as
select r.id as rider_id, r.full_name as rider_name, r.is_active,
       count(d.id) as assigned_deliveries,
       count(d.id) filter (where d.status = 'delivered') as completed_deliveries,
       coalesce(sum(c.amount), 0) as cod_collected
from public.riders r
left join public.deliveries d on d.rider_id = r.id
left join public.cod_collections c on c.order_id = d.order_id
group by r.id, r.full_name, r.is_active;
