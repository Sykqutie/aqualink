'use strict';

const { createClient } = require('@supabase/supabase-js');
const config = require('../../config/env');
const { ApiError } = require('../utils/response');

const authOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

/**
 * The service-role client bypasses RLS and is ONLY ever used on the server.
 * Every request is additionally checked by our own middleware before a query runs.
 */
const admin = config.databaseConfigured
  ? createClient(config.supabaseUrl, config.serviceKey, authOptions)
  : null;

/** The anon/publishable client is used for Supabase Auth sign-in and token verification. */
const authClient = config.supabaseUrl && config.anonKey
  ? createClient(config.supabaseUrl, config.anonKey, authOptions)
  : null;

function requireAdmin() {
  if (!admin) {
    throw new ApiError(503, 'Database is not configured. Set SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY.');
  }
  return admin;
}

function requireAuthClient() {
  if (!authClient) {
    throw new ApiError(503, 'Authentication is not configured. Check Supabase environment variables.');
  }
  return authClient;
}

/** Convert a Supabase error into a consistent API error. */
function dbError(error, fallbackStatus = 400) {
  if (!error) return null;
  const message = error.message || 'Database request failed';
  return new ApiError(fallbackStatus, message, error.details || error.hint || undefined);
}

/**
 * Unwrap a Supabase response and throw on error.
 * Used for single-row reads and writes.
 */
function unwrap(response, fallbackStatus = 400) {
  if (response.error) throw dbError(response.error, fallbackStatus);
  return response.data;
}

module.exports = { admin, authClient, requireAdmin, requireAuthClient, dbError, unwrap };
