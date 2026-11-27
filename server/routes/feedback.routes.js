'use strict';

const express = require('express');
const controller = require('../controllers/feedback.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/error');
const rules = require('../middleware/validate');
const { asyncHandler } = require('../utils/response');

const router = express.Router();
const owner = [requireAuth, requireRole('owner')];
const customer = [requireAuth, requireRole('customer')];

router.get('/mine', customer, asyncHandler(controller.listMine));
router.post('/', customer, rules.feedback, validate, asyncHandler(controller.create));
router.get('/', owner, asyncHandler(controller.listAll));
router.post('/:id/resolve', owner, rules.resolveFeedback, validate, asyncHandler(controller.resolve));

module.exports = router;
