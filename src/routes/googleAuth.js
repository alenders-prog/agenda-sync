// Terugkeer van Google na het koppelen (GET /auth/google/callback).
// De koppeling is gestart door een ingelogde beheerder via /api/admin/google/connect;
// de versleutelde state bewijst dat.

const express = require('express');
const google = require('../google/client');
const { readState } = require('../auth/oauthState');
const { config } = require('../config');

const router = express.Router();

router.get('/auth/google/callback', async (req, res) => {
  const { code, state, error } = req.query;
  const admin = readState(state);

  if (!admin || !config.access.admins.includes(admin)) {
    return res.redirect('/?google=ongeldig');
  }
  if (error || !code) {
    return res.redirect('/?google=geweigerd');
  }
  try {
    await google.handleCallback(String(code));
    res.redirect('/?google=gekoppeld');
  } catch (err) {
    console.error('Google-koppeling mislukt:', err.message);
    const reason = err.code === 'WRONG_ACCOUNT' ? 'verkeerd-account' : err.code === 'SCOPE_MISSING' ? 'geen-toestemming' : 'fout';
    res.redirect(`/?google=${reason}`);
  }
});

module.exports = router;
