'use strict';

const db = require('../services/db');
const authService = require('../services/auth.service');
const orderService = require('../services/order.service');
const { ok, ApiError } = require('../utils/response');

async function listCustomers(req, res) {
  const supabase = db.requireAdmin();
  let query = supabase.from('customers').select(`
    id, user_id, full_name, phone, email, address, created_at, updated_at,
    orders:orders(id, order_number, total_amount, status, created_at),
    feedback:customer_feedback(id, rating, type, comment, status, created_at)
  `).order('created_at', { ascending: false }).limit(300);
  const { data, error } = await query;
  if (error) throw new ApiError(500, error.message);
  let rows = data || [];
  if (req.query.search) {
    const needle = String(req.query.search).toLowerCase();
    rows = rows.filter((row) => [row.full_name, row.phone, row.email, row.address]
      .some((value) => value && String(value).toLowerCase().includes(needle)));
  }
  return ok(res, { customers: rows });
}

async function getCustomer(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('customers').select(`
    id, user_id, full_name, phone, email, address, created_at,
    orders:orders(id, order_number, total_amount, status, created_at, items:order_items(quantity, line_total, product:products(name))),
    feedback:customer_feedback(id, rating, type, comment, status, created_at)
  `).eq('id', req.params.id).single();
  if (error || !data) throw new ApiError(404, 'Customer not found.');
  return ok(res, { customer: data });
}

async function listRiders(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('riders').select(`
    id, user_id, full_name, phone, email, is_active, created_at,
    deliveries:deliveries(id, status, created_at, order:orders(id, order_number, total_amount))
  `).order('created_at', { ascending: false }).limit(300);
  if (error) throw new ApiError(500, error.message);
  return ok(res, { riders: data || [] });
}

async function createRider(req, res) {
  const { fullName, email, phone, password } = req.body;
  if (!password) throw new ApiError(400, 'A temporary password is required for a new rider.');
  const userId = await authService.createRiderAccount({
    fullName: String(fullName).trim(), email: String(email).trim().toLowerCase(),
    phone: String(phone).trim(), password
  });
  return ok(res, { userId }, 201);
}

async function updateRider(req, res) {
  const supabase = db.requireAdmin();
  const body = req.body;
  const updates = { updated_at: new Date().toISOString() };
  if (body.fullName !== undefined) updates.full_name = String(body.fullName).trim();
  if (body.phone !== undefined) updates.phone = String(body.phone).trim();
  if (body.isActive !== undefined) updates.is_active = Boolean(body.isActive);
  const { data, error } = await supabase.from('riders').update(updates).eq('id', req.params.id).select().single();
  if (error) throw new ApiError(400, error.message);
  if (data.user_id) {
    await supabase.from('profiles').update({
      full_name: updates.full_name, phone: updates.phone,
      is_active: updates.is_active, updated_at: updates.updated_at
    }).eq('id', data.user_id);
  }
  return ok(res, { rider: data });
}

async function riderPerformance(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('deliveries').select(`
    id, rider_id, status, delivered_at, order:orders(id, total_amount),
    cod:cod_collections!cod_collections_order_id_fkey(id, amount, collected_at)
  `).limit(1000);
  if (error) throw new ApiError(500, error.message);
  const riders = await supabase.from('riders').select('id, full_name, is_active');
  const summary = (riders.data || []).map((rider) => {
    const owned = (data || []).filter((item) => item.rider_id === rider.id);
    const completed = owned.filter((item) => item.status === 'delivered');
    const collections = owned.reduce((sum, item) => sum + (item.cod ? Number(item.cod.amount) : 0), 0);
    return { ...rider, assigned: owned.length, completed: completed.length, collected: collections };
  });
  return ok(res, { riders: summary });
}

async function listExpenses(req, res) {
  const supabase = db.requireAdmin();
  let query = supabase.from('expenses').select(`
    id, name, category, amount, expense_date, description, created_at,
    recorded_by_profile:profiles!expenses_recorded_by_fkey(full_name)
  `).order('expense_date', { ascending: false }).limit(500);
  if (req.query.category) query = query.eq('category', req.query.category);
  if (req.query.dateFrom) query = query.gte('expense_date', req.query.dateFrom);
  if (req.query.dateTo) query = query.lte('expense_date', req.query.dateTo);
  if (req.query.search) query = query.ilike('name', `%${req.query.search}%`);
  const { data, error } = await query;
  if (error) throw new ApiError(500, error.message);
  return ok(res, { expenses: data || [] });
}

async function createExpense(req, res) {
  const supabase = db.requireAdmin();
  const body = req.body;
  const { data, error } = await supabase.from('expenses').insert({
    name: String(body.name).trim(),
    category: body.category,
    amount: Number(body.amount),
    expense_date: body.expenseDate,
    description: body.description ? String(body.description).trim() : null,
    recorded_by: req.user.id
  }).select().single();
  if (error) throw new ApiError(400, error.message);
  return ok(res, { expense: data }, 201);
}

async function updateExpense(req, res) {
  const supabase = db.requireAdmin();
  const body = req.body;
  const updates = { updated_at: new Date().toISOString() };
  if (body.name !== undefined) updates.name = String(body.name).trim();
  if (body.category !== undefined) updates.category = body.category;
  if (body.amount !== undefined) updates.amount = Number(body.amount);
  if (body.expenseDate !== undefined) updates.expense_date = body.expenseDate;
  if (body.description !== undefined) updates.description = body.description ? String(body.description).trim() : null;
  const { data, error } = await supabase.from('expenses').update(updates).eq('id', req.params.id).select().single();
  if (error) throw new ApiError(400, error.message);
  return ok(res, { expense: data });
}

async function deleteExpense(req, res) {
  const supabase = db.requireAdmin();
  const { error } = await supabase.from('expenses').delete().eq('id', req.params.id);
  if (error) throw new ApiError(400, error.message);
  return ok(res, { deleted: true });
}

async function getSettings(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('business_settings').select('*').limit(1).maybeSingle();
  if (error) throw new ApiError(500, error.message);
  return ok(res, { settings: data });
}

async function updateSettings(req, res) {
  const supabase = db.requireAdmin();
  const body = req.body;
  const updates = { updated_at: new Date().toISOString() };
  const map = {
    businessName: 'business_name', contactNumber: 'contact_number',
    email: 'email', address: 'address', lowStockThreshold: 'low_stock_threshold'
  };
  Object.keys(map).forEach((key) => {
    if (body[key] !== undefined) updates[map[key]] = typeof body[key] === 'number' ? body[key] : String(body[key]).trim();
  });
  const { data: existing } = await supabase.from('business_settings').select('id').limit(1).maybeSingle();
  if (existing) {
    const { data, error } = await supabase.from('business_settings').update(updates).eq('id', existing.id).select().single();
    if (error) throw new ApiError(400, error.message);
    return ok(res, { settings: data });
  }
  const { data, error } = await supabase.from('business_settings').insert(updates).select().single();
  if (error) throw new ApiError(400, error.message);
  return ok(res, { settings: data });
}

async function ownerAssignments(req, res) {
  const orders = await orderService.listOrders({ status: 'assigned', riderId: req.query.riderId });
  return ok(res, { orders });
}

module.exports = {
  listCustomers, getCustomer, listRiders, createRider, updateRider, riderPerformance,
  listExpenses, createExpense, updateExpense, deleteExpense,
  getSettings, updateSettings, ownerAssignments
};
