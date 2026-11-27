'use strict';

const db = require('./db');
const { ApiError } = require('../utils/response');
const { STATUSES } = require('../utils/constants');

const ORDER_SELECT = `
  id, order_number, customer_id, delivery_type, status, reservation_status,
  scheduled_date, scheduled_time, instructions, total_amount, cod_status,
  stock_deducted, created_at, updated_at,
  customer:customers!orders_customer_id_fkey(id, full_name, phone, email, address),
  items:order_items(id, product_id, quantity, unit_price, line_total, product:products(id, name, unit)),
  delivery:deliveries(id, rider_id, status, priority, assigned_at, delivered_at,
    rider:riders(id, full_name, phone, email)),
  reservation:reservations(id, status, requested_date, requested_time, approved_date, approved_time, notes, reviewed_at),
  cod:cod_collections(id, amount, collected_at, rider_id),
  history:delivery_status_history(id, status, note, created_at)
`;

async function rpc(name, args) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    const message = error.message || 'The operation could not be completed.';
    if (message.includes('not found')) throw new ApiError(404, message);
    if (message.includes('cannot') || message.includes('Invalid') || message.includes('Only ') || message.includes('must')) {
      throw new ApiError(400, message);
    }
    throw new ApiError(400, message, error.hint || error.details || undefined);
  }
  return data;
}

async function createOrder(customerId, payload) {
  return rpc('rpc_create_order', {
    p_customer_id: customerId,
    p_delivery_type: payload.deliveryType,
    p_items: JSON.stringify(payload.items),
    p_instructions: payload.instructions || null,
    p_scheduled_date: payload.scheduledDate || null,
    p_scheduled_time: payload.scheduledTime || null
  });
}

async function listOrders({ customerId, status, deliveryType, dateFrom, dateTo, search, riderId, limit = 200 } = {}) {
  const supabase = db.requireAdmin();
  let query = supabase.from('orders').select(ORDER_SELECT).order('created_at', { ascending: false }).limit(limit);
  if (customerId) query = query.eq('customer_id', customerId);
  if (status) query = query.eq('status', status);
  if (deliveryType) query = query.eq('delivery_type', deliveryType);
  if (dateFrom) query = query.gte('created_at', `${dateFrom}T00:00:00Z`);
  if (dateTo) query = query.lte('created_at', `${dateTo}T23:59:59Z`);
  if (riderId) {
    const { data: deliveries } = await supabase.from('deliveries').select('order_id').eq('rider_id', riderId);
    query = query.in('id', deliveries.length ? deliveries.map((item) => item.order_id) : ['00000000-0000-0000-0000-000000000000']);
  }
  const { data, error } = await query;
  if (error) throw db.dbError(error, 500);
  let rows = data || [];
  if (search) {
    const needle = String(search).toLowerCase();
    rows = rows.filter((row) => [
      row.order_number,
      row.customer && row.customer.full_name,
      row.customer && row.customer.phone,
      row.customer && row.customer.address
    ].some((value) => value && String(value).toLowerCase().includes(needle)));
  }
  return rows;
}

async function getOrder(orderId, user) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('orders').select(ORDER_SELECT).eq('id', orderId).maybeSingle();
  if (error) throw db.dbError(error, 500);
  if (!data) throw new ApiError(404, 'Order not found.');
  if (user.role === 'customer' && data.customer_id !== user.id) throw new ApiError(403, 'You cannot view this order.');
  if (user.role === 'rider' && (!data.delivery || data.delivery.rider_id !== user.id)) {
    throw new ApiError(403, 'This delivery is not assigned to you.');
  }
  return data;
}

async function getPublicTracking(reference, user) {
  const supabase = db.requireAdmin();
  let query = supabase.from('orders').select(ORDER_SELECT).or(`id.eq.${reference},order_number.eq.${reference}`);
  if (user && user.role === 'customer') query = query.eq('customer_id', user.id);
  const { data, error } = await query.maybeSingle();
  if (error) throw db.dbError(error, 500);
  if (!data) throw new ApiError(404, 'Order not found.');
  return data;
}

async function approveOrder(orderId, actorId) {
  return rpc('rpc_approve_order', { p_order_id: orderId, p_actor: actorId });
}

async function rejectOrder(orderId, actorId, reason) {
  return rpc('rpc_reject_order', { p_order_id: orderId, p_actor: actorId, p_reason: reason || null });
}

async function cancelOrder(orderId, actorId, reason) {
  return rpc('rpc_cancel_order', { p_order_id: orderId, p_actor: actorId, p_reason: reason || null });
}

async function assignRider(orderId, riderId, actorId) {
  return rpc('rpc_assign_rider', { p_order_id: orderId, p_rider_id: riderId, p_actor: actorId });
}

async function updateDeliveryStatus(deliveryId, actorId, status, note) {
  return rpc('rpc_update_delivery', {
    p_delivery_id: deliveryId,
    p_actor: actorId,
    p_new_status: status,
    p_note: note || null
  });
}

async function recordCod(orderId, actorId, amount, note) {
  return rpc('rpc_record_cod', {
    p_order_id: orderId,
    p_actor: actorId,
    p_amount: amount,
    p_note: note || null
  });
}

async function listDeliveries({ riderId, status, dateFrom, dateTo } = {}) {
  const supabase = db.requireAdmin();
  let query = supabase
    .from('deliveries')
    .select(`
      id, order_id, rider_id, status, priority, assigned_at, delivered_at, created_at, updated_at,
      rider:riders(id, full_name, phone, email),
      order:orders!deliveries_order_id_fkey(
        id, order_number, status, delivery_type, total_amount, cod_status, scheduled_date,
        scheduled_time, instructions, created_at,
        customer:customers!orders_customer_id_fkey(id, full_name, phone, email, address),
        items:order_items(id, quantity, unit_price, line_total, product:products(id, name, unit))
      ),
      history:delivery_status_history(id, status, note, created_at)
    `)
    .order('created_at', { ascending: false })
    .limit(300);
  if (riderId) query = query.eq('rider_id', riderId);
  if (status) query = query.eq('status', status);
  if (dateFrom) query = query.gte('created_at', `${dateFrom}T00:00:00Z`);
  if (dateTo) query = query.lte('created_at', `${dateTo}T23:59:59Z`);
  const { data, error } = await query;
  if (error) throw db.dbError(error, 500);
  return data || [];
}

async function getStatusHistory(deliveryId) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase
    .from('delivery_status_history')
    .select('id, status, note, created_at, changed_by')
    .eq('delivery_id', deliveryId)
    .order('created_at', { ascending: true });
  if (error) throw db.dbError(error, 500);
  return data || [];
}

async function orderCounts() {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('orders').select('status, delivery_type, created_at, total_amount');
  if (error) throw db.dbError(error, 500);
  return data || [];
}

module.exports = {
  ORDER_SELECT,
  rpc,
  createOrder,
  listOrders,
  getOrder,
  getPublicTracking,
  approveOrder,
  rejectOrder,
  cancelOrder,
  assignRider,
  updateDeliveryStatus,
  recordCod,
  listDeliveries,
  getStatusHistory,
  orderCounts
};
