'use strict';

const db = require('./db');
const config = require('../../config/env');
const { ApiError } = require('../utils/response');
const { ROLES } = require('../utils/constants');

async function getProfile(userId) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, phone, role, is_active, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw db.dbError(error, 500);
  return data;
}

async function getUserFromToken(token) {
  if (!token) return null;
  const client = db.requireAuthClient();
  const { data, error } = await client.auth.getUser(token);
  if (error || !data || !data.user) return null;
  const profile = await getProfile(data.user.id);
  if (!profile) return null;

  // Bootstrap the first owner from OWNER_EMAILS without ever trusting the browser.
  const email = profile.email ? profile.email.toLowerCase() : '';
  if (profile.role !== 'owner' && config.ownerEmails.includes(email)) {
    const supabase = db.requireAdmin();
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ role: 'owner', is_active: true })
      .eq('id', profile.id);
    if (!updateError) {
      // Keep role-specific tables consistent.
      await supabase.from('customers').delete().eq('user_id', profile.id);
      await supabase.from('riders').delete().eq('user_id', profile.id);
      profile.role = 'owner';
      profile.is_active = true;
    }
  }

  if (!profile.is_active) throw new ApiError(403, 'This account has been deactivated. Please contact the owner.');
  if (!ROLES.includes(profile.role)) throw new ApiError(403, 'Your account does not have a valid role.');
  return { id: profile.id, email: profile.email, role: profile.role, fullName: profile.full_name, profile };
}

async function signIn(email, password) {
  const client = db.requireAuthClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new ApiError(401, 'Invalid email or password.');
  const user = await getUserFromToken(data.session.access_token);
  if (!user) throw new ApiError(403, 'No profile found for this account.');
  return { user, session: { access_token: data.session.access_token, refresh_token: data.session.refresh_token, expires_at: data.session.expires_at } };
}

async function refreshSession(refreshToken) {
  if (!refreshToken) return null;
  const { createClient } = require('@supabase/supabase-js');
  const client = createClient(config.supabaseUrl, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const { data, error } = await client.auth.refreshSession(refreshToken);
  if (error || !data.session) return null;
  return data.session;
}

async function registerCustomer({ fullName, email, phone, password, address }) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { role: 'customer', full_name: fullName, phone }
  });
  if (error) throw db.dbError(error, 400);
  const userId = data.user.id;
  const { error: customerError } = await supabase.from('customers').insert({
    id: userId,
    user_id: userId,
    full_name: fullName,
    email,
    phone,
    address
  });
  if (customerError) {
    // Avoid leaving an auth user without a profile if the insert fails.
    await supabase.auth.admin.deleteUser(userId);
    throw db.dbError(customerError, 400);
  }
  return signIn(email, password);
}

async function createRiderAccount({ fullName, email, phone, password }) {
  const supabase = db.requireAdmin();
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { role: 'rider', full_name: fullName, phone }
  });
  if (error) throw db.dbError(error, 400);
  const { error: riderError } = await supabase.from('riders').insert({
    id: data.user.id,
    user_id: data.user.id,
    full_name: fullName,
    email,
    phone,
    is_active: true
  });
  if (riderError) {
    await supabase.auth.admin.deleteUser(data.user.id);
    throw db.dbError(riderError, 400);
  }
  return data.user.id;
}

async function signOut(token) {
  if (!token || !db.authClient) return;
  try {
    await db.authClient.auth.signOut(token);
  } catch (_) {
    // Signing out locally (clearing the cookie) is sufficient.
  }
}

module.exports = {
  getProfile,
  getUserFromToken,
  signIn,
  refreshSession,
  registerCustomer,
  createRiderAccount,
  signOut
};
