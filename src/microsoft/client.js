// OAuth 2.0 (authorization code + PKCE) voor Microsoft 365 via de officiële MSAL-bibliotheek.
// Docs: https://learn.microsoft.com/entra/identity-platform/v2-oauth2-auth-code-flow
//
// De MSAL-tokencache (met refresh token) wordt bewaard in tokens/microsoft.json.

const msal = require('@azure/msal-node');
const { config, missingMicrosoftSettings } = require('../config');
const tokenStore = require('../storage/tokenStore');

let app = null;

const cachePlugin = {
  async beforeCacheAccess(ctx) {
    const saved = await tokenStore.loadTokens('microsoft');
    if (saved) ctx.tokenCache.deserialize(JSON.stringify(saved));
  },
  async afterCacheAccess(ctx) {
    if (ctx.cacheHasChanged) await tokenStore.saveTokens('microsoft', JSON.parse(ctx.tokenCache.serialize()));
  },
};

function getApp() {
  if (app) return app;

  const missing = missingMicrosoftSettings();
  if (missing.length) {
    throw new Error(`Microsoft is niet geconfigureerd. Ontbrekend in .env: ${missing.join(', ')}`);
  }

  app = new msal.ConfidentialClientApplication({
    auth: {
      clientId: config.microsoft.clientId,
      clientSecret: config.microsoft.clientSecret,
      authority: `https://login.microsoftonline.com/${config.microsoft.tenantId}`,
    },
    cache: { cachePlugin },
  });
  return app;
}

async function getAuthUrl(state, codeChallenge) {
  return getApp().getAuthCodeUrl({
    scopes: config.microsoft.scopes,
    redirectUri: config.microsoft.redirectUri,
    state,
    codeChallenge,
    codeChallengeMethod: 'S256',
    prompt: 'select_account',
    loginHint: config.microsoft.expectedAccount || undefined,
  });
}

async function handleCallback(code, codeVerifier) {
  const result = await getApp().acquireTokenByCode({
    code,
    codeVerifier,
    scopes: config.microsoft.scopes,
    redirectUri: config.microsoft.redirectUri,
  });
  return result.account;
}

async function getAccount() {
  if (missingMicrosoftSettings().length) return null;
  const accounts = await getApp().getTokenCache().getAllAccounts();
  return accounts[0] || null;
}

async function getAccessToken() {
  const account = await getAccount();
  if (!account) throw new Error('Microsoft 365 is nog niet gekoppeld. Ga naar /auth/microsoft.');
  const result = await getApp().acquireTokenSilent({ account, scopes: config.microsoft.scopes });
  return result.accessToken;
}

async function disconnect() {
  await tokenStore.deleteTokens('microsoft');
  app = null; // in-memory cache weggooien
}

module.exports = { getAuthUrl, handleCallback, getAccount, getAccessToken, disconnect };
