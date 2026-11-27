'use strict';

const express = require('express');
const controller = require('../controllers/catalog.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/error');
const rules = require('../middleware/validate');
const { asyncHandler } = require('../utils/response');

const router = express.Router();
const owner = [requireAuth, requireRole('owner')];

router.get('/products', requireAuth, asyncHandler(controller.listProducts));
router.get('/inventory', owner, asyncHandler(controller.getInventory));
router.get('/inventory/movements', owner, asyncHandler(controller.movements));
router.post('/products', owner, rules.product, validate, asyncHandler(controller.createProduct));
router.patch('/products/:id', owner, rules.uuidParam('id'), validate, asyncHandler(controller.updateProduct));
router.post('/products/:id/archive', owner, rules.uuidParam('id'), validate, asyncHandler(controller.archiveProduct));
router.post('/products/:id/restock', owner, rules.restock, validate, asyncHandler(controller.restock));

module.exports = router;
