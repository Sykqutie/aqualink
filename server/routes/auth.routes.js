'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const controller = require('../controllers/auth.controller');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/error');
const rules = require('../middleware/validate');
const { asyncHandler } = require('../utils/response');

const router = express.Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, error: { message: 'Too many attempts. Please try again in 15 minutes.' } }
});

router.post('/register', authLimiter, rules.register, validate, asyncHandler(controller.register));
router.post('/register-owner', authLimiter, rules.registerOwner, validate, asyncHandler(controller.registerOwner));
router.post('/login', authLimiter, rules.login, validate, asyncHandler(controller.login));
router.post('/logout', requireAuth, asyncHandler(controller.logout));
router.get('/me', requireAuth, asyncHandler(controller.me));
router.get('/profile', requireAuth, asyncHandler(controller.getProfile));
router.patch('/profile', requireAuth, rules.updateProfile, validate, asyncHandler(controller.updateProfile));
router.patch('/password', requireAuth, rules.changePassword, validate, asyncHandler(controller.changePassword));

module.exports = router;
