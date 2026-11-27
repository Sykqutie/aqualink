'use strict';

const orderService = require('../services/order.service');
const db = require('../services/db');
const { ok, ApiError } = require('../utils/response');
const { STATUSES, RIDER_ONLY_TRANSITIONS } = require('../utils/constants');

async function listMine(req, res) {
  const rows = await orderService.listDeliveries({ riderId: req.user.id, status: req.query.status });
  return ok(res, { deliveries: rows });
}

async function listAll(req, res) {
  const rows = await orderService.listDeliveries({
    status: req.query.status,
    dateFrom: req.query.dateFrom,
    dateTo: req.query.dateTo
  });
  return ok(res, { deliveries: rows });
}

async function getOne(req, res) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.from('deliveries').select(`
    id, order_id, rider_id, status, priority, assigned_at, delivered_at, created_at,
    rider:riders(id, full_name, phone, email),
    order:orders!deliveries_order_id_fkey(
      id, order_number, status, delivery_type, total_amount, cod_status, instructions,
      scheduled_date, scheduled_time, created_at,
      customer:customers!orders_customer_id_fkey(id, full_name, phone, email, address),
      items:order_items(id, quantity, unit_price, line_total, product:products(id, name, unit))
    )
  `).eq('id', req.params.id).maybeSingle();
  if (error) throw new ApiError(500, error.message);
  if (!data) throw new ApiError(404, 'Delivery not found.');
  if (req.user.role === 'rider' && data.rider_id !== req.user.id) {
    throw new ApiError(403, 'This delivery is not assigned to you.');
  }
  return ok(res, { delivery: data });
}

async function updateStatus(req, res) {
  const deliveryId = req.params.id || req.body.deliveryId;
  const { status, note } = req.body;
  if (req.body.deliveryId && req.params.id && req.body.deliveryId !== req.params.id) {
    throw new ApiError(400, 'Delivery identifier does not match the URL.');
  }
  if (req.user.role === 'rider') {
    if (!RIDER_ONLY_TRANSITIONS.includes(status)) throw new ApiError(403, 'Riders can only mark deliveries out for delivery or delivered.');
    const supabase = db.requireAdmin();
    const { data: delivery, error } = await supabase.from('deliveries').select('id, rider_id, status').eq('id', deliveryId).maybeSingle();
    if (error) throw new ApiError(500, error.message);
    if (!delivery) throw new ApiError(404, 'Delivery not found.');
    if (delivery.rider_id !== req.user.id) throw new ApiError(403, 'You can only update your own deliveries.');
  }
  const result = await orderService.updateDeliveryStatus(deliveryId, req.user.id, status, note);
  return ok(res, { delivery: result });
}

async function assign(req, res) {
  const { orderId, riderId } = req.body;
  const result = await orderService.assignRider(orderId, riderId, req.user.id);
  return ok(res, { delivery: result });
}

async function history(req, res) {
  const rows = await orderService.listDeliveries({
    riderId: req.user.role === 'rider' ? req.user.id : req.query.riderId,
    status: STATUSES.DELIVERED
  });
  return ok(res, { deliveries: rows });
}

async function timeline(req, res) {
  const rows = await orderService.getStatusHistory(req.params.id);
  return ok(res, { history: rows });
}

module.exports = { listMine, listAll, getOne, updateStatus, assign, history, timeline };
