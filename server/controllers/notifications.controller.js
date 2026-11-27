'use strict';

const db = require('../services/db');
const { ok, ApiError } = require('../utils/response');

async function list(req, res) {
  const supabase = db.requireAdmin();
  const roleFilter = req.user.role;
  let query = supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100);
  if (roleFilter === 'owner') query = query.eq('role', 'owner');
  else query = query.eq('user_id', req.user.id);
  const { data, error } = await query;
  if (error) throw new ApiError(500, error.message);
  const rows = data || [];
  return ok(res, { notifications: rows, unread: rows.filter((item) => !item.is_read).length });
}

async function markRead(req, res) {
  const supabase = db.requireAdmin();
  let query = supabase.from('notifications').update({ is_read: true }).eq('id', req.params.id);
  if (req.user.role !== 'owner') query = query.eq('user_id', req.user.id);
  const { error } = await query;
  if (error) throw new ApiError(400, error.message);
  return ok(res, { updated: true });
}

async function markAllRead(req, res) {
  const supabase = db.requireAdmin();
  let query = supabase.from('notifications').update({ is_read: true }).eq('is_read', false);
  if (req.user.role === 'owner') query = query.eq('role', 'owner');
  else query = query.eq('user_id', req.user.id);
  const { error } = await query;
  if (error) throw new ApiError(400, error.message);
  return ok(res, { updated: true });
}

module.exports = { list, markRead, markAllRead };
