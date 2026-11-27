'use strict';

const db = require('../services/db');
const { ok, ApiError } = require('../utils/response');
const { toCsv } = require('../utils/csv');

const SALES_SELECT = `
  id, order_id, customer_id, total_amount, cod_collected_amount, payment_status, sold_at, created_at,
  order:orders!sales_order_id_fkey(id, order_number, status, delivery_type, created_at,
    customer:customers!orders_customer_id_fkey(id, full_name, phone),
    items:order_items(id, quantity, line_total, product:products(id, name))),
  cod:cod_collections!cod_collections_order_id_fkey(id, amount, collected_at, rider_id)
`;

async function list(req, res) {
  const supabase = db.requireAdmin();
  let query = supabase.from('sales').select(SALES_SELECT).order('created_at', { ascending: false }).limit(500);
  if (req.query.dateFrom) query = query.gte('created_at', `${req.query.dateFrom}T00:00:00Z`);
  if (req.query.dateTo) query = query.lte('created_at', `${req.query.dateTo}T23:59:59Z`);
  if (req.query.paymentStatus) query = query.eq('payment_status', req.query.paymentStatus);
  const { data, error } = await query;
  if (error) throw new ApiError(500, error.message);
  return ok(res, { sales: data || [] });
}

function sums(rows) {
  const total = rows.reduce((sum, row) => sum + Number(row.total_amount || 0), 0);
  const collected = rows.reduce((sum, row) => sum + Number(row.cod_collected_amount || 0), 0);
  return { orders: rows.length, total, collected, unpaid: total - collected };
}

async function summary(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('sales').select('total_amount, cod_collected_amount, payment_status, created_at, sold_at');
  if (error) throw new ApiError(500, error.message);
  const rows = data || [];
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = new Date(now); startOfWeek.setDate(now.getDate() - ((now.getDay() + 6) % 7)); startOfWeek.setHours(0, 0, 0, 0);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const inRange = (date, start) => new Date(date) >= start;
  const today = rows.filter((row) => inRange(row.created_at, startOfToday));
  const week = rows.filter((row) => inRange(row.created_at, startOfWeek));
  const month = rows.filter((row) => inRange(row.created_at, startOfMonth));
  return ok(res, {
    today: sums(today), week: sums(week), month: sums(month), all: sums(rows),
    unpaidOrders: rows.filter((row) => row.payment_status === 'unpaid').length
  });
}

async function exportCsv(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('sales').select(SALES_SELECT).order('created_at', { ascending: false });
  if (error) throw new ApiError(500, error.message);
  const rows = (data || []).map((row) => ({
    order: row.order && row.order.order_number,
    customer: row.order && row.order.customer && row.order.customer.full_name,
    total: row.total_amount,
    collected: row.cod_collected_amount,
    status: row.payment_status,
    date: row.created_at
  }));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="aqualink-sales.csv"');
  return res.send(toCsv([
    { key: 'order', label: 'Order' }, { key: 'customer', label: 'Customer' },
    { key: 'total', label: 'Total' }, { key: 'collected', label: 'COD Collected' },
    { key: 'status', label: 'Payment Status' }, { key: 'date', label: 'Date' }
  ], rows));
}

module.exports = { list, summary, exportCsv };
