'use strict';

const { validationResult } = require('express-validator');
const config = require('../../config/env');
const { fail, ApiError } = require('../utils/response');

function validate(req, res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();
  return fail(res, 400, 'Please check the highlighted fields.', errors.array().map((item) => ({
    field: item.path || item.param,
    message: item.msg
  })));
}

function notFound(req, res) {
  if (req.path.startsWith('/api/')) return fail(res, 404, 'API endpoint not found.');
  return res.status(404).send('Page not found');
}

function errorHandler(error, req, res, next) { // eslint-disable-line no-unused-vars
  let status = error.status || 500;
  let message = error.message || 'Something went wrong. Please try again.';

  if (error instanceof ApiError) {
    status = error.status;
  } else if (error && error.code === '23505') {
    status = 409;
    message = 'This record already exists.';
  } else if (error && error.code === 'PGRST116') {
    status = 404;
    message = 'Record not found.';
  }

  if (status >= 500 && config.isProduction) message = 'Something went wrong. Please try again.';
  if (status >= 500) console.error('[AquaLink error]', error);
  return fail(res, status, message, error.details);
}

module.exports = { validate, notFound, errorHandler };
