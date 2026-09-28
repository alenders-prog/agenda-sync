// OAuth-flow voor Google:
//   GET  /auth/google            -> doorsturen naar Google-toestemmingsscherm
//   GET  /auth/google/callback   -> code inwisselen voor tokens
//   POST /auth/google/disconnect -> tokens intrekken en verwijderen

const crypto = require('node:crypto');
const express = require('express');
const google = require('../google/client');
const { localOnly } = require('../middleware/localOnly');

const router = express.Router();
router.use('/auth/google', localOnly);

// Eenmalige "state"-waarden tegen CSRF, 10 minuten geldig.
const pendingStates = new Map();
const STATE_TTL_MS = 10 * 60 * 1000;

router.get('/auth/google', (req, res, next) => {
  try {
    const state = crypto.randomBytes(24).toString('hex');
    pendingStates.set(state, Date.now() + STATE_TTL_MS);
    res.redirect(google.getAuthUrl(state));
  } catch (err) {
    next(err);
  }
});

router.get('/auth/google/callback', async (req, res, next) => {
  const { code, state, error } = req.query;

  const expires = pendingStates.get(state);
  pendingStates.delete(state);
  if (!expires || expires < Date.now()) {
    return res.status(400).send('Ongeldige of verlopen state. Probeer opnieuw via /auth/google.');
  }
  if (error) {
    return res.status(400).send(`Google-autorisatie geweigerd: ${String(error)}`);
  }

  try {
    await google.handleCallback(String(code));
    res.redirect('/?google=connected');
  } catch (err) {
    next(err);
  }
});

router.post('/auth/google/disconnect', async (req, res, next) => {
  try {
    await google.disconnect();
    res.redirect('/?google=disconnected');
  } catch (err) {
    next(err);
  }
});

module.exports = router;
