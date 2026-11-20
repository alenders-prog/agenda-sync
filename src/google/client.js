// OAuth 2.0-client voor Google (officiële google-auth-library).
// Docs: https://developers.google.com/identity/protocols/oauth2/web-server

const { OAuth2Client } = require('google-auth-library');
const { config } = require('../config');
const tokenStore = require('../storage/tokenStore');

let client = null;
let credentialsLoaded = false;
// Tijdens het inwisselen van de code vuurt de bibliotheek ook een 'tokens'-event;
// die tokens mogen pas na controle (handleCallback) worden opgeslagen.
let exchanging = false;

function getClient() {
  if (client) return client;
  if (!config.google.clientId || !config.google.clientSecret) {
    throw new Error('Google is niet geconfigureerd (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).');
  }

  client = new OAuth2Client({
    clientId: config.google.clientId,
    clientSecret: config.google.clientSecret,
    redirectUri: config.google.redirectUri,
  });

  // Bij het verversen stuurt Google een nieuw access token; samenvoegen en opslaan.
  client.on('tokens', (tokens) => {
    if (exchanging || !credentialsLoaded) return;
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
    if (!saved) throw new Error('Google Agenda is nog niet gekoppeld.');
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
    state,
    login_hint: config.google.expectedAccount || undefined,
  });
}

/** Wisselt de code in; geeft het e-mailadres van het gekoppelde account terug. */
async function handleCallback(code) {
  const c = getClient();
  let tokens;
  exchanging = true;
  try {
    ({ tokens } = await c.getToken(code));
  } finally {
    exchanging = false;
  }
  const ticket = await c.verifyIdToken({ idToken: tokens.id_token, audience: config.google.clientId });
  const email = (ticket.getPayload().email || '').toLowerCase();

  if (config.google.expectedAccount && email !== config.google.expectedAccount) {
    throw Object.assign(new Error(`Gekoppeld als ${email}, verwacht ${config.google.expectedAccount}.`), {
      code: 'WRONG_ACCOUNT',
    });
  }
  const granted = (tokens.scope || '').split(' ');
  if (!granted.includes(CALENDAR_SCOPE)) {
    throw Object.assign(new Error('Toestemming voor de agenda is niet gegeven.'), { code: 'SCOPE_MISSING' });
  }

  c.setCredentials(tokens);
  credentialsLoaded = true;
  await tokenStore.saveTokens('google', { ...tokens, account: email });
  return email;
}

const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned';

async function getStatus() {
  const saved = await tokenStore.loadTokens('google');
  const hasToken = Boolean(saved && saved.refresh_token);
  const hasScope = hasToken && (saved.scope || '').split(' ').includes(CALENDAR_SCOPE);
  return {
    connected: hasToken && hasScope,
    // Wel een token, maar zonder agenda-toestemming: opnieuw koppelen nodig.
    needsReconnect: hasToken && !hasScope,
    account: (saved && saved.account) || null,
  };
}

async function disconnect() {
  const saved = await tokenStore.loadTokens('google');
  if (saved) {
    try {
      await getClient().revokeToken(saved.refresh_token || saved.access_token);
    } catch (err) {
      console.warn('Intrekken bij Google mislukt (token wel verwijderd):', err.message);
    }
  }
  await tokenStore.deleteTokens('google');
  if (client) client.setCredentials({});
  credentialsLoaded = false;
}

module.exports = { getAuthorizedClient, getAuthUrl, handleCallback, getStatus, disconnect };
