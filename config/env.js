'use strict';

try {
  require('dotenv').config();
} catch (_) {
  // dotenv is a dev dependency; on Vercel the variables are injected directly.
}

const isProduction = process.env.NODE_ENV === 'production';

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  port: Number(process.env.PORT) || 3000,
  supabaseUrl: (process.env.SUPABASE_URL || '').replace(/\/$/, ''),
  anonKey: process.env.SUPABASE_ANON_KEY || '',
  serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  ownerEmails: (process.env.OWNER_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
  ownerBootstrapCode: process.env.OWNER_BOOTSTRAP_CODE || '',
  cookieSecure: process.env.COOKIE_SECURE === 'true' || isProduction,
  get databaseConfigured() {
    return Boolean(this.supabaseUrl && this.serviceKey && this.anonKey);
  }
};

module.exports = config;
