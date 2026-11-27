'use strict';

const db = require('../services/db');
const { ok, ApiError } = require('../utils/response');

async function listMine(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('customer_feedback').select(`
    id, order_id, rating, satisfaction, type, comment, status, created_at,
    order:orders!customer_feedback_order_id_fkey(id, order_number, status, created_at),
    resolution:complaint_resolutions(response, resolved_at, resolver:profiles!complaint_resolutions_resolved_by_fkey(full_name))
  `).eq('customer_id', req.user.id).order('created_at', { ascending: false });
  if (error) throw new ApiError(500, error.message);
  return ok(res, { feedback: data || [] });
}

async function create(req, res) {
  const supabase = db.requireAdmin();
  const body = req.body;
  let orderId = body.orderId || null;
  if (orderId) {
    const { data: order, error: orderError } = await supabase
      .from('orders').select('id, customer_id, status').eq('id', orderId).single();
    if (orderError || !order) throw new ApiError(404, 'Order not found.');
    if (order.customer_id !== req.user.id) throw new ApiError(403, 'You can only rate your own orders.');
    if (order.status !== 'delivered') throw new ApiError(400, 'You can only rate a completed delivery.');
    const { data: existing } = await supabase.from('customer_feedback').select('id').eq('order_id', orderId).eq('customer_id', req.user.id).maybeSingle();
    if (existing) throw new ApiError(409, 'You have already submitted feedback for this order.');
  }
  const { data, error } = await supabase.from('customer_feedback').insert({
    order_id: orderId,
    customer_id: req.user.id,
    type: body.type,
    rating: Number(body.rating),
    satisfaction: body.satisfaction || null,
    comment: String(body.comment).trim(),
    status: body.type === 'complaint' ? 'open' : 'closed'
  }).select().single();
  if (error) throw new ApiError(400, error.message);
  if (body.type === 'complaint') {
    await supabase.from('notifications').insert({
      role: 'owner', type: 'complaint', title: 'New customer complaint',
      message: String(body.comment).slice(0, 200), reference_id: data.id
    });
  }
  return ok(res, { feedback: data }, 201);
}

async function listAll(req, res) {
  const supabase = db.requireAdmin();
  let query = supabase.from('customer_feedback').select(`
    id, order_id, customer_id, rating, satisfaction, type, comment, status, created_at,
    customer:customers!customer_feedback_customer_id_fkey(id, full_name, phone),
    order:orders!customer_feedback_order_id_fkey(id, order_number),
    resolution:complaint_resolutions(response, resolved_at, resolver:profiles!complaint_resolutions_resolved_by_fkey(full_name))
  `).order('created_at', { ascending: false }).limit(400);
  if (req.query.type) query = query.eq('type', req.query.type);
  if (req.query.status) query = query.eq('status', req.query.status);
  const { data, error } = await query;
  if (error) throw new ApiError(500, error.message);
  return ok(res, { feedback: data || [] });
}

async function resolve(req, res) {
  const supabase = db.requireAdmin();
  const id = req.params.id;
  const { data: feedback, error: findError } = await supabase
    .from('customer_feedback').select('id, status, customer_id, type').eq('id', id).single();
  if (findError || !feedback) throw new ApiError(404, 'Feedback not found.');
  const { error } = await supabase.from('complaint_resolutions').upsert({
    feedback_id: id,
    response: String(req.body.response).trim(),
    resolved_by: req.user.id,
    resolved_at: new Date().toISOString()
  }, { onConflict: 'feedback_id' });
  if (error) throw new ApiError(400, error.message);
  await supabase.from('customer_feedback').update({ status: 'resolved', updated_at: new Date().toISOString() }).eq('id', id);
  await supabase.from('notifications').insert({
    user_id: feedback.customer_id, role: 'customer', type: 'complaint',
    title: 'Your complaint was resolved', message: String(req.body.response).slice(0, 200), reference_id: id
  });
  return ok(res, { resolved: true });
}

module.exports = { listMine, create, listAll, resolve };
