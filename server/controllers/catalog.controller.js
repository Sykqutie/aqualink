'use strict';

const db = require('../services/db');
const { ok, ApiError } = require('../utils/response');

async function listProducts(req, res) {
  const supabase = db.requireAdmin();
  let query = supabase.from('products').select('*').eq('is_archived', false).order('name', { ascending: true });
  if (req.query.available === 'true') query = query.eq('is_available', true);
  const { data, error } = await query;
  if (error) throw new ApiError(500, error.message);
  return ok(res, { products: data || [] });
}

async function getInventory(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('products')
    .select('id, name, category, price, unit, stock_quantity, low_stock_threshold, is_available, is_archived, updated_at')
    .order('name', { ascending: true });
  if (error) throw new ApiError(500, error.message);
  return ok(res, { products: data || [] });
}

async function createProduct(req, res) {
  const supabase = db.requireAdmin();
  const { name, category, description, price, stockQuantity, lowStockThreshold, unit } = req.body;
  const { data: product, error } = await supabase.from('products').insert({
    name: String(name).trim(),
    category: String(category).trim(),
    description: description ? String(description).trim() : null,
    price: Number(price),
    stock_quantity: Number(stockQuantity),
    low_stock_threshold: Number(lowStockThreshold),
    unit: String(unit).trim(),
    is_available: Number(stockQuantity) > 0
  }).select().single();
  if (error) throw new ApiError(400, error.message);
  const { error: invError } = await supabase.from('inventory').insert({
    product_id: product.id, quantity: Number(stockQuantity), updated_at: new Date().toISOString()
  });
  if (invError) throw new ApiError(400, invError.message);
  await supabase.from('inventory_movements').insert({
    product_id: product.id,
    change_quantity: Number(stockQuantity),
    movement_type: 'restock',
    note: 'Initial stock',
    created_by: req.user.id
  });
  return ok(res, { product }, 201);
}

async function updateProduct(req, res) {
  const supabase = db.requireAdmin();
  const body = req.body;
  const updates = { updated_at: new Date().toISOString() };
  const map = {
    name: 'name', category: 'category', description: 'description', unit: 'unit',
    price: 'price', stockQuantity: 'stock_quantity', lowStockThreshold: 'low_stock_threshold',
    isAvailable: 'is_available', isArchived: 'is_archived'
  };
  Object.keys(map).forEach((key) => {
    if (body[key] !== undefined) updates[map[key]] = key.startsWith('is') ? Boolean(body[key]) : (key === 'price' ? Number(body[key]) : (typeof body[key] === 'number' ? body[key] : String(body[key]).trim()));
  });
  const { data, error } = await supabase.from('products').update(updates).eq('id', req.params.id).select().single();
  if (error) throw new ApiError(400, error.message);
  if (updates.stock_quantity !== undefined) {
    await supabase.from('inventory').upsert({ product_id: req.params.id, quantity: updates.stock_quantity, updated_at: updates.updated_at });
  }
  return ok(res, { product: data });
}

async function archiveProduct(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('products')
    .update({ is_archived: true, is_available: false, updated_at: new Date().toISOString() })
    .eq('id', req.params.id).select().single();
  if (error) throw new ApiError(400, error.message);
  return ok(res, { product: data });
}

async function restock(req, res) {
  const supabase = db.requireAdmin();
  const quantity = Number(req.body.quantity);
  const { data: product, error: findError } = await supabase.from('products').select('id, stock_quantity').eq('id', req.params.id).single();
  if (findError || !product) throw new ApiError(404, 'Product not found.');
  const newQuantity = Number(product.stock_quantity) + quantity;
  const { error } = await supabase.from('products').update({
    stock_quantity: newQuantity, is_available: true, updated_at: new Date().toISOString()
  }).eq('id', product.id);
  if (error) throw new ApiError(400, error.message);
  await supabase.from('inventory').upsert({ product_id: product.id, quantity: newQuantity, updated_at: new Date().toISOString() });
  const { data: movement, error: movementError } = await supabase.from('inventory_movements').insert({
    product_id: product.id,
    change_quantity: quantity,
    movement_type: 'restock',
    note: req.body.note || 'Manual restock',
    created_by: req.user.id
  }).select().single();
  if (movementError) throw new ApiError(400, movementError.message);
  return ok(res, { productId: product.id, stockQuantity: newQuantity, movement });
}

async function movements(req, res) {
  const supabase = db.requireAdmin();
  let query = supabase.from('inventory_movements').select(`
    id, product_id, order_id, change_quantity, movement_type, note, created_at,
    product:products(id, name, unit), created_by_profile:profiles!inventory_movements_created_by_fkey(full_name)
  `).order('created_at', { ascending: false }).limit(300);
  if (req.query.productId) query = query.eq('product_id', req.query.productId);
  const { data, error } = await query;
  if (error) throw new ApiError(500, error.message);
  return ok(res, { movements: data || [] });
}

module.exports = { listProducts, getInventory, createProduct, updateProduct, archiveProduct, restock, movements };
