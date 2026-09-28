// Supabase-client voor de server. Gebruikt de secret key (service role):
// die mag NOOIT naar de browser. Docs: https://supabase.com/docs/reference/javascript

const { createClient } = require('@supabase/supabase-js');
const { config } = require('../config');

let client = null;

function isSupabaseConfigured() {
  return Boolean(config.supabase.url && config.supabase.secretKey);
}

function getSupabase() {
  if (client) return client;
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is niet geconfigureerd. Ontbrekend in .env: SUPABASE_URL en/of SUPABASE_SECRET_KEY');
  }
  client = createClient(config.supabase.url, config.supabase.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

module.exports = { getSupabase, isSupabaseConfigured };
