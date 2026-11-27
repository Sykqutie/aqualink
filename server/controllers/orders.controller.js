'use strict';

const orderService = require('../services/order.service');
const db = require('../services/db');
const { ok, ApiError } = require('../utils/response');
const { STATUSES, OWNER_ONLY_TRANSITIONS, RIDER_ONLY_TRANSITIONS, canTransition } = require('../utils/constants');

async function listMine(req, res) {
  const rows = await orderService.listOrders({ customerId: req.user.id, status: req.query.status, search: req.query.search });
  return ok(res, { orders: rows });
}

async function listAll(req, res) {
  const rows = await orderService.listOrders({
    status: req.query.status,
    deliveryType: req.query.deliveryType,
    dateFrom: req.query.dateFrom,
    dateTo: req.query.dateTo,
    search: req.query.search,
    riderId: req.query.riderId
  });
  return ok(res, { orders: rows });
}

async function create(req, res) {
  const result = await orderService.createOrder(req.user.id, req.body);
  return ok(res, { order: result }, 201);
}

async function getOne(req, res) {
  const order = await orderService.getOrder(req.params.id, req.user);
  return ok(res, { order });
}

async function track(req, res) {
  const order = await orderService.getPublicTracking(req.params.reference, req.user);
  return ok(res, { order });
}

async function approve(req, res) {
  const order = await orderService.approveOrder(req.params.id, req.user.id);
  return ok(res, { order });
}

async function reject(req, res) {
  const order = await orderService.rejectOrder(req.params.id, req.user.id, req.body.reason);
  return ok(res, { order });
}

async function cancel(req, res) {
  const order = await orderService.cancelOrder(req.params.id, req.user.id, req.body.reason);
  return ok(res, { order });
}

async function reviewReservation(req, res) {
  const { decision, date, time, note } = req.body;
  const supabase = db.requireAdmin();
  const { data: reservation, error: findError } = await supabase
    .from('reservations').select('id, order_id, status').eq('order_id', req.params.id).maybeSingle();
  if (findError) throw new ApiError(500, findError.message);
  if (!reservation) throw new ApiError(404, 'No reservation found for this order.');
  if (!['pending', 'rescheduled'].includes(reservation.status)) {
    throw new ApiError(400, 'This reservation has already been reviewed.');
  }
  const updates = {
    status: decision,
    reviewed_by: req.user.id,
    reviewed_at: new Date().toISOString(),
    notes: note || null,
    updated_at: new Date().toISOString()
  };
  if (decision === 'rescheduled') {
    if (!date || !time) throw new ApiError(400, 'Choose a new date and time when rescheduling.');
    updates.approved_date = date;
    updates.approved_time = time;
  }
  const { data: updated, error } = await supabase.from('reservations').update(updates).eq('id', reservation.id).select().single();
  if (error) throw new ApiError(400, error.message);

  if (decision === 'rejected') {
    const result = await orderService.rejectOrder(req.params.id, req.user.id, note || 'Reservation rejected');
    return ok(res, { reservation: updated, order: result });
  }

  const orderUpdates = { reservation_status: decision, updated_at: new Date().toISOString() };
  if (decision === 'rescheduled') {
    orderUpdates.scheduled_date = date;
    orderUpdates.scheduled_time = time;
  }
  await supabase.from('orders').update(orderUpdates).eq('id', req.params.id);
  await supabase.from('notifications').insert({
    user_id: (await supabase.from('orders').select('customer_id').eq('id', req.params.id).single()).data.customer_id,
    role: 'customer',
    type: 'reservation',
    title: decision === 'approved' ? 'Reservation approved' : 'Reservation rescheduled',
    message: decision === 'approved' ? 'Your scheduled delivery was approved.' : `New schedule: ${date} at ${time}`,
    reference_id: req.params.id
  });
  return ok(res, { reservation: updated });
}

async function recordCod(req, res) {
  const { orderId, amount, note } = req.body;
  const order = await orderService.getOrder(orderId, req.user);
  if (req.user.role !== 'rider') throw new ApiError(403, 'Only the assigned rider can record COD.');
  if (!order.delivery || order.delivery.rider_id !== req.user.id) {
    throw new ApiError(403, 'This delivery is not assigned to you.');
  }
  const result = await orderService.recordCod(orderId, req.user.id, amount, note);
  return ok(res, { collection: result });
}

async function updateStatus(req, res) {
  const { orderId, status } = req.body;
  const order = await orderService.getOrder(orderId, req.user);
  if (order.status === status) return ok(res, { order });
  if (!canTransition(order.status, status)) {
    throw new ApiError(400, `Cannot change status from ${order.status} to ${status}.`);
  }

  if (req.user.role === 'owner') {
    if (!OWNER_ONLY_TRANSITIONS.includes(status)) {
      throw new ApiError(403, 'Use the rider workflow for delivery progress updates.');
    }
    if (status === STATUSES.PREPARING) return ok(res, { order: await orderService.approveOrder(orderId, req.user.id) });
    if (status === STATUSES.REJECTED) return ok(res, { order: await orderService.rejectOrder(orderId, req.user.id, req.body.note) });
    if (status === STATUSES.CANCELLED) return ok(res, { order: await orderService.cancelOrder(orderId, req.user.id, req.body.note) });
    if (status === STATUSES.ASSIGNED) {
      if (!req.body.riderId) throw new ApiError(400, 'Select a rider before assigning.');
      return ok(res, { order: await orderService.assignRider(orderId, req.body.riderId, req.user.id) });
    }
  }

  if (req.user.role === 'rider') {
    if (!RIDER_ONLY_TRANSITIONS.includes(status)) throw new ApiError(403, 'Riders cannot set this status.');
    if (!order.delivery || order.delivery.rider_id !== req.user.id) {
      throw new ApiError(403, 'This delivery is not assigned to you.');
    }
    return ok(res, { order: await orderService.updateDeliveryStatus(order.delivery.id, req.user.id, status, req.body.note) });
  }
  throw new ApiError(403, 'You cannot update this order.');
}

module.exports = {
  listMine, listAll, create, getOne, track, approve, reject, cancel,
  reviewReservation, recordCod, updateStatus
};
