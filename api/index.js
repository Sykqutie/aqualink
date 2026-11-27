/**
 * Vercel serverless entry point.
 * The Express application is defined once in server.js and reused locally and on Vercel.
 */
const app = require('../server');

module.exports = app;
