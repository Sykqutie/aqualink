'use strict';

const { body, query, param } = require('express-validator');
const {
  DELIVERY_TYPES,
  STATUSES,
  RESERVATION_STATUSES,
  EXPENSE_CATEGORIES,
  FEEDBACK_TYPES,
  ROLES
} = require('../utils/constants');

const email = (field = 'email') => body(field).isEmail().withMessage('Enter a valid email address.').normalizeEmail();
const uuid = (field) => body(field).isUUID().withMessage('Invalid identifier.');
const positiveNumber = (field) => body(field).isFloat({ gt: 0 }).withMessage('Must be greater than zero.');
const nonNegativeInt = (field) => body(field).isInt({ min: 0 }).withMessage('Must be zero or more.');

const registerFields = [
  body('fullName').trim().isLength({ min: 2, max: 120 }).withMessage('Name must be 2-120 characters.'),
  email(),
  body('phone').trim().matches(/^[0-9+\-\s()]{7,20}$/).withMessage('Enter a valid contact number.'),
  body('password').isLength({ min: 8, max: 72 }).withMessage('Password must be at least 8 characters.'),
  body('address').trim().isLength({ min: 5, max: 300 }).withMessage('Enter a complete delivery address.')
];

const rules = {
  register: registerFields,
  registerOwner: [
    ...registerFields,
    body('bootstrapCode').optional().trim().isLength({ max: 200 }).withMessage('Invalid bootstrap code.')
  ],
  login: [email(), body('password').notEmpty().withMessage('Password is required.')],
  updateProfile: [
    body('fullName').optional().trim().isLength({ min: 2, max: 120 }).withMessage('Name must be 2-120 characters.'),
    body('phone').optional().trim().matches(/^[0-9+\-\s()]{7,20}$/).withMessage('Enter a valid contact number.'),
    body('address').optional().trim().isLength({ min: 5, max: 300 }).withMessage('Enter a complete delivery address.')
  ],
  changePassword: [
    body('newPassword').isLength({ min: 8, max: 72 }).withMessage('Password must be at least 8 characters.')
  ],
  createOrder: [
    uuid('customerId'),
    body('deliveryType').isIn(DELIVERY_TYPES).withMessage('Choose rush or scheduled delivery.'),
    body('items').isArray({ min: 1 }).withMessage('Add at least one product.'),
    body('items.*.productId').isUUID().withMessage('Invalid product.'),
    body('items.*.quantity').isInt({ min: 1, max: 999 }).withMessage('Quantity must be between 1 and 999.'),
    body('instructions').optional().trim().isLength({ max: 500 }).withMessage('Instructions are too long.'),
    body('scheduledDate').optional({ nullable: true }).isISO8601().withMessage('Invalid schedule date.'),
    body('scheduledTime').optional({ nullable: true }).matches(/^([01]\d|2[0-3]):[0-5]\d$/).withMessage('Invalid schedule time.')
  ],
  orderStatus: [
    uuid('orderId'),
    body('status').isIn(Object.values(STATUSES)).withMessage('Invalid status.'),
    body('note').optional().trim().isLength({ max: 300 })
  ],
  assignRider: [uuid('orderId'), uuid('riderId')],
  deliveryStatus: [
    uuid('deliveryId'),
    body('status').isIn(Object.values(STATUSES)).withMessage('Invalid status.'),
    body('note').optional().trim().isLength({ max: 300 })
  ],
  reviewReservation: [
    uuid('orderId'),
    body('decision').isIn(RESERVATION_STATUSES).withMessage('Invalid decision.'),
    body('date').optional({ nullable: true }).isISO8601().withMessage('Invalid date.'),
    body('time').optional({ nullable: true }).matches(/^([01]\d|2[0-3]):[0-5]\d$/).withMessage('Invalid time.'),
    body('note').optional().trim().isLength({ max: 300 })
  ],
  codCollection: [
    uuid('orderId'),
    positiveNumber('amount'),
    body('note').optional().trim().isLength({ max: 200 })
  ],
  product: [
    body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Product name is required.'),
    body('category').trim().isLength({ min: 2, max: 80 }).withMessage('Category is required.'),
    body('description').optional({ nullable: true }).trim().isLength({ max: 500 }),
    positiveNumber('price'),
    nonNegativeInt('stockQuantity'),
    nonNegativeInt('lowStockThreshold'),
    body('unit').trim().isLength({ min: 1, max: 20 }).withMessage('Unit is required.')
  ],
  restock: [uuid('productId'), body('quantity').isInt({ min: 1, max: 100000 }).withMessage('Enter a positive quantity.'), body('note').optional().trim().isLength({ max: 200 })],
  rider: [
    body('fullName').trim().isLength({ min: 2, max: 120 }).withMessage('Name is required.'),
    email(),
    body('phone').trim().matches(/^[0-9+\-\s()]{7,20}$/).withMessage('Enter a valid contact number.'),
    body('password').optional().isLength({ min: 8, max: 72 }).withMessage('Password must be at least 8 characters.')
  ],
  expense: [
    body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Expense name is required.'),
    body('category').isIn(EXPENSE_CATEGORIES).withMessage('Choose a valid category.'),
    positiveNumber('amount'),
    body('expenseDate').isISO8601().withMessage('Choose a valid date.'),
    body('description').optional({ nullable: true }).trim().isLength({ max: 500 })
  ],
  feedback: [
    uuid('orderId').optional(),
    body('type').isIn(FEEDBACK_TYPES).withMessage('Choose a valid feedback type.'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5.'),
    body('satisfaction').optional().isIn(['very_satisfied', 'satisfied', 'neutral', 'dissatisfied']).withMessage('Invalid satisfaction value.'),
    body('comment').trim().isLength({ min: 3, max: 1000 }).withMessage('Please enter at least 3 characters.')
  ],
  resolveFeedback: [body('response').trim().isLength({ min: 3, max: 1000 }).withMessage('Enter a resolution note.')],
  settings: [
    body('fullName').optional().trim().isLength({ min: 2, max: 120 }),
    body('phone').optional().trim().matches(/^[0-9+\-\s()]{7,20}$/),
    body('businessName').optional().trim().isLength({ max: 120 })
  ],
  dateRange: [
    query('from').optional().isISO8601().withMessage('Invalid start date.'),
    query('to').optional().isISO8601().withMessage('Invalid end date.')
  ],
  uuidParam: (field = 'id') => [param(field).isUUID().withMessage('Invalid identifier.')],
  roleParam: [body('role').isIn(ROLES).withMessage('Invalid role.')]
};

module.exports = rules;
