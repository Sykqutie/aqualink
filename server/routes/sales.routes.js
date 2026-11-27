'use strict';

const express = require('express');
const controller = require('../controllers/sales.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/error');
const rules = require('../middleware/validate');
const { asyncHandler } = require('../utils/response');

const router = express.Router();
const owner = [requireAuth, requireRole('owner')];

router.get('/summary', owner, asyncHandler(controller.summary));
router.get('/export.csv', owner, asyncHandler(controller.exportCsv));
router.get('/', owner, rules.dateRange, validate, asyncHandler(controller.list));

module.exports = router;
