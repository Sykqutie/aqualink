'use strict';

const express = require('express');
const router = express.Router();

const routes = {
  '/auth': require('./auth.routes'),
  '/orders': require('./orders.routes'),
  '/deliveries': require('./deliveries.routes'),
  '/catalog': require('./catalog.routes'),
  '/admin': require('./admin.routes'),
  '/sales': require('./sales.routes'),
  '/feedback': require('./feedback.routes'),
  '/notifications': require('./notifications.routes'),
  '/reports': require('./reports.routes')
};

Object.entries(routes).forEach(([path, route]) => router.use(path, route));

module.exports = router;
