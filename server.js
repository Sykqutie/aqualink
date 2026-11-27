'use strict';

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const config = require('./config/env');
const apiRoutes = require('./server/routes');
const { notFound, errorHandler } = require('./server/middleware/error');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: false
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir, { index: 'index.html', extensions: ['html'] }));

app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, error: { message: 'Too many requests. Please slow down.' } }
}));
app.use('/api', apiRoutes);
app.use(notFound);
app.use(errorHandler);

if (require.main === module) {
  app.listen(config.port, () => {
    console.log(`AquaLink running at http://localhost:${config.port}`);
    if (!config.databaseConfigured) {
      console.warn('Warning: Supabase environment variables are missing. API routes will respond with 503 until configured.');
    }
  });
}

module.exports = app;
