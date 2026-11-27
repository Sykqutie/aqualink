'use strict';

/**
 * Creates the three development accounts through the Supabase Auth Admin API.
 * These are PLACEHOLDER credentials for local testing only. Change them immediately
 * before any real deployment.
 */
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env first.');
  process.exit(1);
}

const accounts = [
  {
    role: 'owner',
    email: process.env.DEV_OWNER_EMAIL || 'owner@aqualink.local',
    password: process.env.DEV_OWNER_PASSWORD || 'ChangeMe123!',
    fullName: 'Station Owner'
  },
  {
    role: 'rider',
    email: process.env.DEV_RIDER_EMAIL || 'rider@aqualink.local',
    password: process.env.DEV_RIDER_PASSWORD || 'ChangeMe123!',
    fullName: 'Sample Rider',
    phone: '+63 900 000 0001'
  },
  {
    role: 'customer',
    email: process.env.DEV_CUSTOMER_EMAIL || 'customer@aqualink.local',
    password: process.env.DEV_CUSTOMER_PASSWORD || 'ChangeMe123!',
    fullName: 'Sample Customer',
    phone: '+63 900 000 0002',
    address: '123 Water Street, Your City'
  }
];

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false }
});

(async () => {
  for (const account of accounts) {
    const { data: existing } = await supabase.from('profiles').select('id').eq('email', account.email).maybeSingle();
    if (existing) {
      console.log(`Skipped ${account.email} (already exists).`);
      continue;
    }
    const { data, error } = await supabase.auth.admin.createUser({
      email: account.email,
      password: account.password,
      email_confirm: true,
      user_metadata: { role: account.role, full_name: account.fullName, phone: account.phone || '' }
    });
    if (error) {
      console.error(`Failed to create ${account.email}: ${error.message}`);
      continue;
    }
    if (account.role === 'rider') {
      await supabase.from('riders').insert({
        id: data.user.id, user_id: data.user.id, full_name: account.fullName,
        email: account.email, phone: account.phone, is_active: true
      });
    }
    if (account.role === 'customer') {
      await supabase.from('customers').insert({
        id: data.user.id, user_id: data.user.id, full_name: account.fullName,
        email: account.email, phone: account.phone, address: account.address
      });
    }
    console.log(`Created ${account.role}: ${account.email} / ${account.password}`);
  }
  console.log('Development accounts ready. Change these passwords before deployment.');
})();
