'use strict';

const express = require('express');
const controller = require('../controllers/notifications.controller');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/error');
const rules = require('../middleware/validate');
const { asyncHandler } = require('../utils/response');

const router = express.Router();
router.get('/', requireAuth, asyncHandler(controller.list));
router.patch('/read-all', requireAuth, asyncHandler(controller.markAllRead));
router.patch('/:id/read', requireAuth, rules.uuidParam('id'), validate, asyncHandler(controller.markRead));

module.exports = router;
