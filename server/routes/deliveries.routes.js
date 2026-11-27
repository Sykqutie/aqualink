'use strict';

const express = require('express');
const controller = require('../controllers/deliveries.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/error');
const rules = require('../middleware/validate');
const { asyncHandler } = require('../utils/response');

const router = express.Router();
const owner = [requireAuth, requireRole('owner')];
const rider = [requireAuth, requireRole('rider')];

router.get('/mine', rider, asyncHandler(controller.listMine));
router.get('/history', requireAuth, [requireRole('rider', 'owner')], asyncHandler(controller.history));
router.get('/', owner, rules.dateRange, validate, asyncHandler(controller.listAll));
router.post('/assign', owner, rules.assignRider, validate, asyncHandler(controller.assign));
router.patch('/:id/status', requireAuth, rules.deliveryStatus, validate, asyncHandler(controller.updateStatus));
router.get('/:id/timeline', requireAuth, rules.uuidParam('id'), validate, asyncHandler(controller.timeline));
router.get('/:id', requireAuth, rules.uuidParam('id'), validate, asyncHandler(controller.getOne));

module.exports = router;
