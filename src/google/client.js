// OAuth 2.0-client voor Google (officiële google-auth-library).
// Docs: https://developers.google.com/identity/protocols/oauth2/web-server

const { OAuth2Client } = require('google-auth-library');
const { config, missingGoogleSettings } = require('../config');
const tokenStore = require('../storage/tokenStore');

let client = null;
let credentialsLoaded = false;

function getClient() {
  if (client) return client;

  const missing = missingGoogleSettings();
  if (missing.length) {
    throw new Error(`Google is niet geconfigureerd. Ontbrekend in .env: ${missing.join(', ')}`);
  }

  client = new OAuth2Client({
    clientId: config.google.clientId,
    clientSecret: config.google.clientSecret,
    redirectUri: config.google.redirectUri,
  });

  // Google stuurt bij het verversen een nieuw access token (en soms een nieuw
  // refresh token). Voeg dat samen met wat er al was en sla het op.
  client.on('tokens', (tokens) => {
    tokenStore
      .loadTokens('google')
      .then((saved) => tokenStore.saveTokens('google', { ...(saved || {}), ...tokens }))
      .catch((err) => console.error('Google-tokens opslaan mislukt:', err.message));
  });

  return client;
}

/** Client met opgeslagen tokens, klaar voor API-aanroepen. */
async function getAuthorizedClient() {
  const c = getClient();
  if (!credentialsLoaded) {
    const saved = await tokenStore.loadTokens('google');
    if (!saved) throw new Error('Google Agenda is nog niet gekoppeld. Ga naar /auth/google.');
    c.setCredentials(saved);
    credentialsLoaded = true;
  }
  return c;
}

function getAuthUrl(state) {
  return getClient().generateAuthUrl({
    access_type: 'offline', // levert een refresh token op
    prompt: 'consent', // zorgt dat het refresh token ook bij herautorisatie komt
    scope: config.google.scopes,
    include_granted_scopes: true,
    state,
  });
}

async function handleCallback(code) {
  const c = getClient();
  const { tokens } = await c.getToken(code);
  c.setCredentials(tokens);
  credentialsLoaded = true;
  await tokenStore.saveTokens('google', tokens);
}

async function isConnected() {
  if (missingGoogleSettings().length) return false;
  const saved = await tokenStore.loadTokens('google');
  return Boolean(saved && saved.refresh_token);
}

async function disconnect() {
  const saved = await tokenStore.loadTokens('google');
  if (saved && missingGoogleSettings().length === 0) {
    try {
      await getClient().revokeToken(saved.refresh_token || saved.access_token);
    } catch (err) {
      console.warn('Intrekken bij Google mislukt (token lokaal wel verwijderd):', err.message);
    }
  }
  await tokenStore.deleteTokens('google');
  if (client) client.setCredentials({});
  credentialsLoaded = false;
}

module.exports = { getAuthorizedClient, getAuthUrl, handleCallback, isConnected, disconnect };
