// Slaat OAuth-tokens op, per provider ("google", "microsoft").
//  - Supabase geconfigureerd: tabel oauth_tokens, altijd versleuteld.
//  - Anders: lokaal bestand tokens/<provider>.json (map staat in .gitignore),
//    versleuteld als TOKEN_ENCRYPTION_KEY is ingesteld.

const fs = require('node:fs');
const path = require('node:path');
const { getSupabase, isSupabaseConfigured } = require('../db/supabase');
const { encrypt, decrypt, getKey } = require('./encryption');

const TOKEN_DIR = path.join(__dirname, '..', '..', 'tokens');

// Scheidt omgevingen die dezelfde database delen (bijv. lokaal vs. online):
// met TOKEN_NAMESPACE=prod wordt "google" opgeslagen als "prod:google".
const keyFor = (provider) =>
  process.env.TOKEN_NAMESPACE ? `${process.env.TOKEN_NAMESPACE}:${provider}` : provider;
const tokenPath = (provider) => path.join(TOKEN_DIR, `${provider}.json`);

function serialize(tokens) {
  const json = JSON.stringify(tokens);
  return getKey() ? encrypt(json) : json;
}

function deserialize(text) {
  return JSON.parse(text.startsWith('enc:') ? decrypt(text) : text);
}

async function loadTokens(provider) {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabase()
      .from('oauth_tokens')
      .select('data')
      .eq('provider', keyFor(provider))
      .maybeSingle();
    if (error) throw new Error(`Tokens lezen mislukt: ${error.message}`);
    return data ? deserialize(data.data) : null;
  }
  try {
    return deserialize(fs.readFileSync(tokenPath(provider), 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

async function saveTokens(provider, tokens) {
  if (isSupabaseConfigured()) {
    if (!getKey()) throw new Error('TOKEN_ENCRYPTION_KEY is verplicht bij opslag in Supabase.');
    const { error } = await getSupabase()
      .from('oauth_tokens')
      .upsert({ provider: keyFor(provider), data: serialize(tokens), updated_at: new Date().toISOString() });
    if (error) throw new Error(`Tokens opslaan mislukt: ${error.message}`);
    return;
  }
  fs.mkdirSync(TOKEN_DIR, { recursive: true });
  fs.writeFileSync(tokenPath(provider), serialize(tokens), { mode: 0o600 });
}

async function deleteTokens(provider) {
  if (isSupabaseConfigured()) {
    const { error } = await getSupabase().from('oauth_tokens').delete().eq('provider', keyFor(provider));
    if (error) throw new Error(`Tokens verwijderen mislukt: ${error.message}`);
    return;
  }
  fs.rmSync(tokenPath(provider), { force: true });
}

module.exports = { loadTokens, saveTokens, deleteTokens };
