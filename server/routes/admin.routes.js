'use strict';

const express = require('express');
const controller = require('../controllers/admin.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/error');
const rules = require('../middleware/validate');
const { asyncHandler } = require('../utils/response');

const router = express.Router();
const owner = [requireAuth, requireRole('owner')];

router.get('/customers', owner, asyncHandler(controller.listCustomers));
router.get('/customers/:id', owner, rules.uuidParam('id'), validate, asyncHandler(controller.getCustomer));
router.get('/riders', owner, asyncHandler(controller.listRiders));
router.get('/riders/performance', owner, asyncHandler(controller.riderPerformance));
router.post('/riders', owner, rules.rider, validate, asyncHandler(controller.createRider));
router.patch('/riders/:id', owner, rules.uuidParam('id'), validate, asyncHandler(controller.updateRider));
router.get('/assignments', owner, asyncHandler(controller.ownerAssignments));

router.get('/expenses', owner, rules.dateRange, validate, asyncHandler(controller.listExpenses));
router.post('/expenses', owner, rules.expense, validate, asyncHandler(controller.createExpense));
router.patch('/expenses/:id', owner, rules.uuidParam('id'), validate, asyncHandler(controller.updateExpense));
router.delete('/expenses/:id', owner, rules.uuidParam('id'), validate, asyncHandler(controller.deleteExpense));

router.get('/settings', owner, asyncHandler(controller.getSettings));
router.patch('/settings', owner, rules.settings, validate, asyncHandler(controller.updateSettings));

module.exports = router;
