// Dagelijkse tik zodat het gratis Supabase-project niet na een week zonder verkeer
// wordt gepauzeerd. Vercel Cron roept GET /api/keepalive aan (zie vercel.json) en
// stuurt dan "Authorization: Bearer <CRON_SECRET>" mee. Doet één lichte telling op
// de database; geeft geen gegevens terug.

const crypto = require('node:crypto');
const express = require('express');
const { getSupabase, isSupabaseConfigured } = require('../db/supabase');

/** Alleen met de juiste CRON_SECRET; zonder ingestelde sleutel altijd weigeren. */
function authorized(header, secret) {
  const s = (secret || '').trim();
  if (!s || typeof header !== 'string') return false;
  const expected = Buffer.from(`Bearer ${s}`);
  const given = Buffer.from(header.trim());
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

const router = express.Router();

router.get('/api/keepalive', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!authorized(req.get('authorization'), process.env.CRON_SECRET)) return res.status(401).json({ error: 'Niet toegestaan.' });
  if (!isSupabaseConfigured()) return res.status(503).json({ error: 'Database niet geconfigureerd.' });
  const { error } = await getSupabase().from('oauth_tokens').select('provider', { count: 'exact', head: true });
  if (error) {
    console.error('Keepalive: database gaf een fout', error.code || '');
    return res.status(502).json({ status: 'error' });
  }
  res.json({ status: 'ok' });
});

module.exports = router;
module.exports.authorized = authorized;
