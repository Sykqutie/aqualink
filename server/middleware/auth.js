'use strict';

const authService = require('../services/auth.service');
const config = require('../../config/env');
const { fail, ApiError, asyncHandler } = require('../utils/response');

const ACCESS_COOKIE = 'al_access';
const REFRESH_COOKIE = 'al_refresh';

function setSessionCookies(res, session) {
  const options = {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: 1000 * 60 * 60 * 24 * 7
  };
  res.cookie(ACCESS_COOKIE, session.access_token, options);
  if (session.refresh_token) res.cookie(REFRESH_COOKIE, session.refresh_token, options);
}

function clearSessionCookies(res) {
  const options = { httpOnly: true, secure: config.cookieSecure, sameSite: 'lax', path: '/' };
  res.clearCookie(ACCESS_COOKIE, options);
  res.clearCookie(REFRESH_COOKIE, options);
}

const requireAuth = asyncHandler(async (req, res, next) => {
  try {
    req.user = await authService.getUserFromToken(req.cookies[ACCESS_COOKIE]);
  } catch (error) {
    return next(error);
  }

  if (!req.user && req.cookies[REFRESH_COOKIE]) {
    try {
      const session = await authService.refreshSession(req.cookies[REFRESH_COOKIE]);
      if (session) {
        req.user = await authService.getUserFromToken(session.access_token);
        if (req.user) setSessionCookies(res, session);
      }
    } catch (_) {
      // Treat a failed refresh as an unauthenticated request.
    }
  }

  if (!req.user) {
    clearSessionCookies(res);
    return fail(res, 401, 'Please sign in to continue.');
  }
  req.authToken = req.cookies[ACCESS_COOKIE];
  next();
});

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return fail(res, 401, 'Please sign in to continue.');
    if (!roles.includes(req.user.role)) return fail(res, 403, 'You do not have permission to perform this action.');
    next();
  };
}

function requireDatabase(req, res, next) {
  if (!config.databaseConfigured) {
    return fail(res, 503, 'Database is not configured. Add your Supabase credentials to .env and restart the server.');
  }
  next();
}

module.exports = {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  setSessionCookies,
  clearSessionCookies,
  requireAuth,
  requireRole,
  requireDatabase
};
