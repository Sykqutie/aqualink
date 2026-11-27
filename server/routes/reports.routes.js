'use strict';

const express = require('express');
const controller = require('../controllers/reports.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/error');
const rules = require('../middleware/validate');
const { asyncHandler } = require('../utils/response');

const router = express.Router();
const owner = [requireAuth, requireRole('owner')];

router.get('/dashboard', owner, asyncHandler(controller.dashboard));
router.get('/:type/export', owner, asyncHandler(controller.exportReport));
router.get('/:type', owner, rules.dateRange, validate, asyncHandler(controller.getReport));

module.exports = router;
