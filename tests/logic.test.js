'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const constants = require('../server/utils/constants');
const { toCsv, escapeCsv } = require('../server/utils/csv');
const { ApiError, ok } = require('../server/utils/response');
const { requireRole } = require('../server/middleware/auth');

test('delivery status transitions follow the defined workflow', () => {
  assert.equal(constants.canTransition('order_received', 'preparing'), true);
  assert.equal(constants.canTransition('preparing', 'assigned'), true);
  assert.equal(constants.canTransition('assigned', 'out_for_delivery'), true);
  assert.equal(constants.canTransition('out_for_delivery', 'delivered'), true);
  assert.equal(constants.canTransition('order_received', 'delivered'), false);
  assert.equal(constants.canTransition('assigned', 'preparing'), false);
  assert.equal(constants.isTerminal('delivered'), true);
  assert.equal(constants.isTerminal('assigned'), false);
  assert.deepEqual(constants.TRACKING_STEPS, [
    'order_received', 'preparing', 'assigned', 'out_for_delivery', 'delivered'
  ]);
});

test('CSV output quotes commas, quotes and newlines', () => {
  assert.equal(escapeCsv('plain'), 'plain');
  assert.equal(escapeCsv('a,b'), '"a,b"');
  assert.equal(escapeCsv('say "hi"'), '"say ""hi"""');
  const csv = toCsv(
    [{ key: 'name', label: 'Name' }, { key: 'amount', label: 'Amount' }],
    [{ name: 'Water, 5L', amount: 95 }]
  );
  assert.equal(csv, 'Name,Amount\r\n"Water, 5L",95');
});

test('API error helper keeps status codes', () => {
  const error = new ApiError(403, 'Forbidden', [{ field: 'role' }]);
  assert.equal(error.status, 403);
  assert.equal(error.message, 'Forbidden');
  assert.equal(error.details[0].field, 'role');
});

test('role middleware rejects wrong roles and allows permitted roles', () => {
  const middleware = requireRole('owner');
  function fakeRes() {
    return {
      statusCode: null,
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; }
    };
  }
  const denied = fakeRes();
  middleware({ user: { role: 'customer' } }, denied, () => assert.fail('next should not run'));
  assert.equal(denied.statusCode, 403);

  const unauthenticated = fakeRes();
  middleware({}, unauthenticated, () => assert.fail('next should not run'));
  assert.equal(unauthenticated.statusCode, 401);

  let called = false;
  middleware({ user: { role: 'owner' } }, fakeRes(), () => { called = true; });
  assert.equal(called, true);
});

test('ok() wraps data consistently', () => {
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  ok(res, { orders: [] }, 201);
  assert.equal(res.code, 201);
  assert.deepEqual(res.body, { success: true, data: { orders: [] } });
});
