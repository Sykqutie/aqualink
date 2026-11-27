'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../server');

let server;
let base;

test.before(async () => {
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('static portal and role pages are served', async () => {
  const portal = await fetch(`${base}/`);
  assert.equal(portal.status, 200);
  assert.match(await portal.text(), /AquaLink/);

  for (const page of ['customer/login.html', 'customer/register.html', 'rider/login.html', 'owner/login.html', 'owner/register.html', 'owner/dashboard.html']) {
    const response = await fetch(`${base}/${page}`);
    assert.equal(response.status, 200, `${page} should be served`);
  }
});

test('protected API endpoints require a session', async () => {
  for (const path of ['/api/auth/me', '/api/orders', '/api/orders/mine', '/api/deliveries/mine', '/api/reports/dashboard']) {
    const response = await fetch(`${base}${path}`);
    assert.equal(response.status, 401, `${path} should reject anonymous requests`);
    const body = await response.json();
    assert.equal(body.success, false);
  }
});

test('invalid login input is rejected by validation', async () => {
  const response = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email', password: '' })
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.success, false);
  assert.ok(body.error.details.length >= 2);
});

test('owner registration requires a server-side bootstrap credential', async () => {
  const response = await fetch(`${base}/api/auth/register-owner`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Test Owner', email: `owner-${Date.now()}@example.com`,
      phone: '09171234567', address: '123 Water Street',
      password: 'StrongPass123!'
    })
  });
  assert.equal(response.status, 403);
  const body = await response.json();
  assert.equal(body.success, false);
  assert.match(body.error.message, /not enabled|already exists/);
});

test('unknown API routes return JSON 404', async () => {
  const response = await fetch(`${base}/api/does-not-exist`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { success: false, error: { message: 'API endpoint not found.' } });
});
