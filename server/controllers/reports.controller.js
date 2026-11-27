'use strict';

const db = require('../services/db');
const { ok, ApiError } = require('../utils/response');
const { toCsv } = require('../utils/csv');
const { TRACKING_STEPS, STATUS_LABELS } = require('../utils/constants');

function bucketByDate(rows, dateKey, days) {
  const result = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - offset);
    const key = date.toISOString().slice(0, 10);
    const matching = rows.filter((row) => String(row[dateKey] || '').slice(0, 10) === key);
    result.push({
      date: key,
      label: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      total: matching.reduce((sum, row) => sum + Number(row.total_amount || 0), 0),
      orders: matching.length
    });
  }
  return result;
}

function bucketByMonth(rows, dateKey, months) {
  const result = [];
  const now = new Date();
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = date.toISOString().slice(0, 7);
    const matching = rows.filter((row) => String(row[dateKey] || '').slice(0, 7) === key);
    result.push({
      month: key,
      label: date.toLocaleDateString('en-US', { month: 'short' }),
      total: matching.reduce((sum, row) => sum + Number(row.total_amount || 0), 0),
      orders: matching.length
    });
  }
  return result;
}

function inRange(row, key, from, to) {
  const value = String(row[key] || '').slice(0, 10);
  if (from && value < from) return false;
  if (to && value > to) return false;
  return true;
}

async function fetchAll(table, select) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from(table).select(select).limit(2000);
  if (error) throw new ApiError(500, error.message);
  return data || [];
}

async function dashboard(req, res) {
  const supabase = db.requireAdmin();
  const [orders, sales, expenses, products, customers, riders, deliveries] = await Promise.all([
    fetchAll('orders', 'id, status, delivery_type, total_amount, created_at, customer_id'),
    fetchAll('sales', 'id, total_amount, cod_collected_amount, payment_status, created_at'),
    fetchAll('expenses', 'id, amount, expense_date, created_at'),
    fetchAll('products', 'id, name, unit, stock_quantity, low_stock_threshold, is_archived, is_available'),
    supabase.from('customers').select('id, created_at'),
    supabase.from('riders').select('id, is_active'),
    fetchAll('deliveries', 'id, status, created_at')
  ]);
  const customerRows = customers.data || [];
  const riderRows = riders.data || [];

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todaySales = sales.filter((row) => new Date(row.created_at) >= startOfToday);
  const todayOrders = orders.filter((row) => String(row.created_at).slice(0, 10) === today);
  const activeProducts = products.filter((product) => !product.is_archived);
  const totalExpenses = expenses.reduce((sum, row) => sum + Number(row.amount), 0);
  const totalSales = sales.reduce((sum, row) => sum + Number(row.total_amount), 0);

  const statusDistribution = TRACKING_STEPS.map((status) => ({
    status, label: STATUS_LABELS[status], count: orders.filter((order) => order.status === status).length
  }));
  const productSales = await supabase.from('order_items').select(`
    product_id, quantity, line_total, product:products(id, name)
  `).limit(2000);
  const productMap = new Map();
  (productSales.data || []).forEach((item) => {
    const key = item.product_id;
    const current = productMap.get(key) || { name: item.product ? item.product.name : 'Unknown', quantity: 0, total: 0 };
    current.quantity += Number(item.quantity || 0);
    current.total += Number(item.line_total || 0);
    productMap.set(key, current);
  });

  return ok(res, {
    cards: {
      todaySales: todaySales.reduce((sum, row) => sum + Number(row.total_amount), 0),
      todayOrders: todayOrders.length,
      pendingOrders: orders.filter((order) => ['order_received', 'preparing'].includes(order.status)).length,
      activeDeliveries: deliveries.filter((delivery) => ['assigned', 'out_for_delivery'].includes(delivery.status)).length,
      completedDeliveries: deliveries.filter((delivery) => delivery.status === 'delivered').length,
      totalCustomers: customerRows.length,
      activeRiders: riderRows.filter((rider) => rider.is_active).length,
      lowStockProducts: activeProducts.filter((product) => Number(product.stock_quantity) <= Number(product.low_stock_threshold)).length,
      outOfStockProducts: activeProducts.filter((product) => Number(product.stock_quantity) <= 0).length,
      totalExpenses,
      netIncome: totalSales - totalExpenses
    },
    charts: {
      dailySales: bucketByDate(sales, 'created_at', 7),
      weeklySales: bucketByDate(sales, 'created_at', 28).reduce((acc, entry, index) => {
        const bucketIndex = Math.floor(index / 7);
        if (!acc[bucketIndex]) acc[bucketIndex] = { label: `Week ${bucketIndex + 1}`, total: 0, orders: 0 };
        acc[bucketIndex].total += entry.total;
        acc[bucketIndex].orders += entry.orders;
        return acc;
      }, []),
      monthlySales: bucketByMonth(sales, 'created_at', 6),
      statusDistribution,
      productSales: Array.from(productMap.values()).sort((a, b) => b.total - a.total).slice(0, 8),
      expensesVsIncome: bucketByMonth([
        ...sales.map((row) => ({ date: row.created_at, amount: Number(row.total_amount), kind: 'income' })),
        ...expenses.map((row) => ({ date: row.expense_date || row.created_at, amount: Number(row.amount), kind: 'expense' }))
      ], 'date', 6).map((bucket, index) => {
        const monthKey = bucket.month;
        return {
          month: monthKey,
          label: bucket.label,
          income: sales.filter((row) => String(row.created_at).slice(0, 7) === monthKey).reduce((sum, row) => sum + Number(row.total_amount), 0),
          expense: expenses.filter((row) => String(row.expense_date || row.created_at).slice(0, 7) === monthKey).reduce((sum, row) => sum + Number(row.amount), 0)
        };
      })
    },
    alerts: activeProducts
      .filter((product) => Number(product.stock_quantity) <= Number(product.low_stock_threshold))
      .sort((a, b) => Number(a.stock_quantity) - Number(b.stock_quantity))
      .slice(0, 10)
      .map((product) => ({
        id: product.id,
        name: product.name,
        unit: product.unit,
        stock_quantity: product.stock_quantity,
        low_stock_threshold: product.low_stock_threshold
      })),
    generatedAt: new Date().toISOString()
  });
}

async function salesReport(req, res) {
  const rows = await fetchAll('sales', `
    id, total_amount, cod_collected_amount, payment_status, created_at,
    order:orders!sales_order_id_fkey(order_number, delivery_type, customer:customers!orders_customer_id_fkey(full_name))
  `);
  const filtered = rows.filter((row) => inRange(row, 'created_at', req.query.dateFrom, req.query.dateTo));
  const total = filtered.reduce((sum, row) => sum + Number(row.total_amount), 0);
  const collected = filtered.reduce((sum, row) => sum + Number(row.cod_collected_amount), 0);
  return ok(res, {
    rows: filtered,
    summary: {
      transactions: filtered.length, total, collected,
      unpaid: total - collected,
      period: `${req.query.dateFrom || 'all'} to ${req.query.dateTo || 'all'}`
    }
  });
}

async function orderReport(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('orders').select(`
    id, order_number, status, delivery_type, total_amount, created_at,
    customer:customers!orders_customer_id_fkey(full_name, phone)
  `).order('created_at', { ascending: false }).limit(2000);
  if (error) throw new ApiError(500, error.message);
  const rows = (data || []).filter((row) => inRange(row, 'created_at', req.query.dateFrom, req.query.dateTo));
  return ok(res, { rows, summary: { orders: rows.length, revenue: rows.reduce((sum, row) => sum + Number(row.total_amount), 0) } });
}

async function deliveryReport(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('deliveries').select(`
    id, status, priority, assigned_at, delivered_at, created_at,
    rider:riders(full_name), order:orders!deliveries_order_id_fkey(order_number, total_amount, customer:customers!orders_customer_id_fkey(full_name))
  `).order('created_at', { ascending: false }).limit(2000);
  if (error) throw new ApiError(500, error.message);
  const rows = (data || []).filter((row) => inRange(row, 'created_at', req.query.dateFrom, req.query.dateTo));
  return ok(res, {
    rows,
    summary: {
      total: rows.length,
      delivered: rows.filter((row) => row.status === 'delivered').length,
      rush: rows.filter((row) => row.priority === 'rush').length
    }
  });
}

async function inventoryReport(req, res) {
  const rows = await fetchAll('products', 'id, name, category, price, stock_quantity, low_stock_threshold, unit, is_available, is_archived, updated_at');
  const active = rows.filter((row) => !row.is_archived);
  return ok(res, {
    rows: active,
    summary: {
      products: active.length,
      lowStock: active.filter((row) => Number(row.stock_quantity) <= Number(row.low_stock_threshold)).length,
      outOfStock: active.filter((row) => Number(row.stock_quantity) <= 0).length,
      inventoryValue: active.reduce((sum, row) => sum + Number(row.stock_quantity) * Number(row.price), 0)
    }
  });
}

async function expenseReport(req, res) {
  const rows = await fetchAll('expenses', 'id, name, category, amount, expense_date, description, created_at');
  const filtered = rows.filter((row) => inRange(row, 'expense_date', req.query.dateFrom, req.query.dateTo));
  const byCategory = {};
  filtered.forEach((row) => { byCategory[row.category] = (byCategory[row.category] || 0) + Number(row.amount); });
  return ok(res, {
    rows: filtered,
    summary: { expenses: filtered.length, total: filtered.reduce((sum, row) => sum + Number(row.amount), 0), byCategory }
  });
}

async function codReport(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('cod_collections').select(`
    id, amount, collected_at, rider_id,
    rider:riders(full_name), order:orders!cod_collections_order_id_fkey(order_number, total_amount)
  `).order('collected_at', { ascending: false }).limit(2000);
  if (error) throw new ApiError(500, error.message);
  const rows = (data || []).filter((row) => inRange(row, 'collected_at', req.query.dateFrom, req.query.dateTo));
  return ok(res, { rows, summary: { collections: rows.length, total: rows.reduce((sum, row) => sum + Number(row.amount), 0) } });
}

async function riderReport(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('deliveries').select(`
    id, status, rider_id, delivered_at, created_at, order:orders!deliveries_order_id_fkey(total_amount)
  `).limit(2000);
  if (error) throw new ApiError(500, error.message);
  const riders = await supabase.from('riders').select('id, full_name, is_active');
  const rows = (riders.data || []).map((rider) => {
    const assigned = (data || []).filter((item) => item.rider_id === rider.id);
    const completed = assigned.filter((item) => item.status === 'delivered');
    return {
      rider: rider.full_name, active: rider.is_active, assigned: assigned.length,
      completed: completed.length,
      completionRate: assigned.length ? Math.round((completed.length / assigned.length) * 100) : 0,
      revenue: completed.reduce((sum, item) => sum + Number(item.order && item.order.total_amount || 0), 0)
    };
  });
  return ok(res, { rows });
}

async function customerReport(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('customers').select(`
    id, full_name, phone, email, address, created_at,
    orders:orders(id, total_amount, status)
  `).order('created_at', { ascending: false }).limit(2000);
  if (error) throw new ApiError(500, error.message);
  const rows = (data || []).map((row) => ({
    id: row.id, name: row.full_name, phone: row.phone, email: row.email, address: row.address,
    joined: row.created_at, orders: row.orders.length,
    purchases: row.orders.reduce((sum, order) => sum + Number(order.total_amount), 0)
  }));
  return ok(res, { rows, summary: { customers: rows.length, purchases: rows.reduce((sum, row) => sum + row.purchases, 0) } });
}

async function profitReport(req, res) {
  const sales = await fetchAll('sales', 'id, total_amount, cod_collected_amount, created_at');
  const expenses = await fetchAll('expenses', 'id, amount, expense_date, created_at');
  const filteredSales = sales.filter((row) => inRange(row, 'created_at', req.query.dateFrom, req.query.dateTo));
  const filteredExpenses = expenses.filter((row) => inRange(row, 'expense_date', req.query.dateFrom, req.query.dateTo));
  const revenue = filteredSales.reduce((sum, row) => sum + Number(row.total_amount), 0);
  const expenseTotal = filteredExpenses.reduce((sum, row) => sum + Number(row.amount), 0);
  const collected = filteredSales.reduce((sum, row) => sum + Number(row.cod_collected_amount), 0);
  return ok(res, {
    rows: [
      { label: 'Gross revenue', value: revenue },
      { label: 'Expenses', value: expenseTotal },
      { label: 'Net profit', value: revenue - expenseTotal },
      { label: 'COD collected', value: collected },
      { label: 'Unpaid COD', value: revenue - collected }
    ],
    summary: { revenue, expenses: expenseTotal, netProfit: revenue - expenseTotal }
  });
}

const reportHandlers = {
  sales: salesReport,
  orders: orderReport,
  deliveries: deliveryReport,
  inventory: inventoryReport,
  expenses: expenseReport,
  cod: codReport,
  riders: riderReport,
  customers: customerReport,
  profit: profitReport
};

async function getReport(req, res) {
  const handler = reportHandlers[req.params.type];
  if (!handler) throw new ApiError(404, 'Unknown report type.');
  return handler(req, res);
}

async function exportReport(req, res) {
  const type = req.params.type;
  const handler = reportHandlers[type];
  if (!handler) throw new ApiError(404, 'Unknown report type.');

  // Reuse the handler's response payload by calling the Supabase queries directly through a fake res.
  let payload;
  await handler(req, {
    status() { return this; },
    json(body) { payload = body; return this; }
  });
  const rows = (payload && payload.data && (payload.data.rows || payload.data.products)) || [];
  if (!rows.length) throw new ApiError(404, 'No records found for this report.');
  const columns = Object.keys(rows[0])
    .filter((key) => typeof rows[0][key] !== 'object' && !key.startsWith('_'))
    .slice(0, 12)
    .map((key) => ({ key, label: key.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()) }));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="aqualink-${type}-report.csv"`);
  return res.send(toCsv(columns, rows));
}

module.exports = {
  dashboard, getReport, exportReport,
  salesReport, orderReport, deliveryReport, inventoryReport,
  expenseReport, codReport, riderReport, customerReport, profitReport
};
