'use strict';

const STATUSES = Object.freeze({
  ORDER_RECEIVED: 'order_received',
  PREPARING: 'preparing',
  ASSIGNED: 'assigned',
  OUT_FOR_DELIVERY: 'out_for_delivery',
  DELIVERED: 'delivered',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled'
});

const STATUS_LABELS = Object.freeze({
  order_received: 'Order Received',
  preparing: 'Preparing Order',
  assigned: 'Assigned to Rider',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  rejected: 'Rejected',
  cancelled: 'Cancelled'
});

const TRACKING_STEPS = Object.freeze([
  STATUSES.ORDER_RECEIVED,
  STATUSES.PREPARING,
  STATUSES.ASSIGNED,
  STATUSES.OUT_FOR_DELIVERY,
  STATUSES.DELIVERED
]);

/** Who is allowed to move an order from one status to the next. */
const ALLOWED_TRANSITIONS = Object.freeze({
  order_received: ['preparing', 'rejected', 'cancelled'],
  preparing: ['assigned', 'cancelled'],
  assigned: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled']
});

const OWNER_ONLY_TRANSITIONS = Object.freeze(['preparing', 'rejected', 'cancelled', 'assigned']);
const RIDER_ONLY_TRANSITIONS = Object.freeze(['out_for_delivery', 'delivered']);

const DELIVERY_TYPES = Object.freeze(['rush', 'scheduled']);
const RESERVATION_STATUSES = Object.freeze(['pending', 'approved', 'rejected', 'rescheduled']);
const PAYMENT_STATUSES = Object.freeze(['unpaid', 'paid']);
const ROLES = Object.freeze(['customer', 'rider', 'owner']);
const EXPENSE_CATEGORIES = Object.freeze([
  'Fuel',
  'Electricity',
  'Water Utilities',
  'Maintenance',
  'Supplies',
  'Salaries',
  'Other'
]);
const FEEDBACK_TYPES = Object.freeze(['feedback', 'complaint', 'suggestion']);

function canTransition(from, to) {
  return Boolean(ALLOWED_TRANSITIONS[from] && ALLOWED_TRANSITIONS[from].includes(to));
}

function isTerminal(status) {
  return [STATUSES.DELIVERED, STATUSES.CANCELLED, STATUSES.REJECTED].includes(status);
}

function statusRank(status) {
  const index = TRACKING_STEPS.indexOf(status);
  return index === -1 ? -1 : index;
}

module.exports = {
  STATUSES,
  STATUS_LABELS,
  TRACKING_STEPS,
  ALLOWED_TRANSITIONS,
  OWNER_ONLY_TRANSITIONS,
  RIDER_ONLY_TRANSITIONS,
  DELIVERY_TYPES,
  RESERVATION_STATUSES,
  PAYMENT_STATUSES,
  ROLES,
  EXPENSE_CATEGORIES,
  FEEDBACK_TYPES,
  canTransition,
  isTerminal,
  statusRank
};
