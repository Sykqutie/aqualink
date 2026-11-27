'use strict';

const authService = require('../services/auth.service');
const db = require('../services/db');
const { ok, ApiError } = require('../utils/response');
const { setSessionCookies, clearSessionCookies, requireAuth } = require('../middleware/auth');

async function me(req, res) {
  if (!req.user) return ok(res, { user: null });
  return ok(res, { user: req.user });
}

async function login(req, res) {
  const { email, password } = req.body;
  const result = await authService.signIn(String(email).trim().toLowerCase(), password);
  setSessionCookies(res, result.session);
  return ok(res, { user: result.user });
}

async function register(req, res) {
  const { fullName, email, phone, password, address } = req.body;
  const result = await authService.registerCustomer({
    fullName: String(fullName).trim(),
    email: String(email).trim().toLowerCase(),
    phone: String(phone).trim(),
    password,
    address: String(address).trim()
  });
  setSessionCookies(res, result.session);
  return ok(res, { user: result.user }, 201);
}

async function registerOwner(req, res) {
  const { fullName, email, phone, password, bootstrapCode } = req.body;
  const result = await authService.registerOwner({
    fullName: String(fullName).trim(),
    email: String(email).trim().toLowerCase(),
    phone: String(phone).trim(),
    password,
    bootstrapCode: bootstrapCode ? String(bootstrapCode).trim() : undefined
  });
  setSessionCookies(res, result.session);
  return ok(res, { user: result.user }, 201);
}

async function logout(req, res) {
  try {
    await authService.signOut(req.cookies && req.cookies.al_access);
  } catch (_) { /* local logout still succeeds */ }
  clearSessionCookies(res);
  return ok(res, { loggedOut: true });
}

async function getProfile(req, res) {
  const supabase = db.requireAdmin();
  const { data: customer, error: customerError } = await supabase
    .from('customers').select('*').eq('user_id', req.user.id).maybeSingle();
  if (customerError) throw new ApiError(500, customerError.message);
  if (customer) return ok(res, { profile: customer, role: 'customer' });

  const { data: rider, error: riderError } = await supabase
    .from('riders').select('*').eq('user_id', req.user.id).maybeSingle();
  if (riderError) throw new ApiError(500, riderError.message);
  return ok(res, { profile: rider || req.user.profile, role: req.user.role });
}

async function updateProfile(req, res) {
  const supabase = db.requireAdmin();
  const updates = {};
  ['fullName', 'phone', 'address'].forEach((key) => {
    if (req.body[key] !== undefined) updates[key === 'fullName' ? 'full_name' : key] = String(req.body[key]).trim();
  });
  updates.updated_at = new Date().toISOString();

  const { error: profileError } = await supabase.from('profiles').update({
    full_name: updates.full_name,
    phone: updates.phone,
    updated_at: updates.updated_at
  }).eq('id', req.user.id);
  if (profileError) throw new ApiError(400, profileError.message);

  const table = req.user.role === 'customer' ? 'customers' : req.user.role === 'rider' ? 'riders' : null;
  if (table) {
    const row = {};
    if (updates.full_name) row.full_name = updates.full_name;
    if (updates.phone) row.phone = updates.phone;
    if (updates.address) row.address = updates.address;
    row.updated_at = updates.updated_at;
    const { error } = await supabase.from(table).update(row).eq('user_id', req.user.id);
    if (error) throw new ApiError(400, error.message);
  }
  return ok(res, { updated: true });
}

async function changePassword(req, res) {
  const supabase = db.requireAdmin();
  const { error } = await supabase.auth.admin.updateUserById(req.user.id, { password: req.body.newPassword });
  if (error) throw new ApiError(400, error.message);
  return ok(res, { updated: true });
}

module.exports = { me, login, register, registerOwner, logout, getProfile, updateProfile, changePassword, requireAuth };
