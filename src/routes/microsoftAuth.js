// OAuth-flow voor Microsoft 365:
//   GET  /auth/microsoft            -> doorsturen naar Microsoft-inlogscherm
//   GET  /auth/microsoft/callback   -> code inwisselen voor tokens
//   POST /auth/microsoft/disconnect -> lokale tokens verwijderen

const crypto = require('node:crypto');
const express = require('express');
const msal = require('@azure/msal-node');
const microsoft = require('../microsoft/client');
const { config } = require('../config');
const { localOnly } = require('../middleware/localOnly');

const router = express.Router();
router.use('/auth/microsoft', localOnly);

const cryptoProvider = new msal.CryptoProvider();
const pending = new Map(); // state -> { verifier, expires }
const STATE_TTL_MS = 10 * 60 * 1000;

router.get('/auth/microsoft', async (req, res, next) => {
  try {
    const state = crypto.randomBytes(24).toString('hex');
    const { verifier, challenge } = await cryptoProvider.generatePkceCodes();
    pending.set(state, { verifier, expires: Date.now() + STATE_TTL_MS });
    res.redirect(await microsoft.getAuthUrl(state, challenge));
  } catch (err) {
    next(err);
  }
});

router.get('/auth/microsoft/callback', async (req, res, next) => {
  const { code, state, error, error_description: description } = req.query;

  const entry = pending.get(state);
  pending.delete(state);
  if (!entry || entry.expires < Date.now()) {
    return res.status(400).send('Ongeldige of verlopen state. Probeer opnieuw via /auth/microsoft.');
  }
  if (error) {
    return res.status(400).send(`Microsoft-autorisatie mislukt: ${String(error)} – ${String(description || '')}`);
  }

  try {
    const account = await microsoft.handleCallback(String(code), entry.verifier);
    const expected = config.microsoft.expectedAccount;
    if (expected && account.username.toLowerCase() !== expected) {
      await microsoft.disconnect();
      return res
        .status(400)
        .send(`Ingelogd als ${account.username}, maar verwacht werd ${expected}. Koppeling niet opgeslagen.`);
    }
    res.redirect('/?microsoft=connected');
  } catch (err) {
    next(err);
  }
});

router.post('/auth/microsoft/disconnect', async (req, res, next) => {
  try {
    await microsoft.disconnect();
    res.redirect('/?microsoft=disconnected');
  } catch (err) {
    next(err);
  }
});

module.exports = router;
