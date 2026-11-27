'use strict';

const express = require('express');
const controller = require('../controllers/orders.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/error');
const rules = require('../middleware/validate');
const { asyncHandler } = require('../utils/response');

const router = express.Router();
const owner = [requireAuth, requireRole('owner')];
const customer = [requireAuth, requireRole('customer')];

router.get('/mine', customer, asyncHandler(controller.listMine));
router.post('/', customer, rules.createOrder, validate, asyncHandler(controller.create));
router.get('/track/:reference', requireAuth, asyncHandler(controller.track));
router.get('/', owner, rules.dateRange, validate, asyncHandler(controller.listAll));
router.get('/:id', requireAuth, rules.uuidParam('id'), validate, asyncHandler(controller.getOne));
router.post('/:id/approve', owner, rules.uuidParam('id'), validate, asyncHandler(controller.approve));
router.post('/:id/reject', owner, rules.uuidParam('id'), validate, asyncHandler(controller.reject));
router.post('/:id/cancel', owner, rules.uuidParam('id'), validate, asyncHandler(controller.cancel));
router.post('/:id/reservation/review', owner, rules.uuidParam('id'), validate, asyncHandler(controller.reviewReservation));
router.post('/cod', requireRole('rider'), rules.codCollection, validate, asyncHandler(controller.recordCod));
router.post('/status', requireAuth, rules.orderStatus, validate, asyncHandler(controller.updateStatus));

module.exports = router;
