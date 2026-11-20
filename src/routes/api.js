// API voor de pagina. Alles behalve /api/config vereist een login.
//   GET    /api/config                   -> gegevens om in te loggen (publiek)
//   GET    /api/me                       -> wie ben ik + boekingspagina
//   GET    /api/afspraken                -> afspraken van de externe partij
//   PATCH  /api/afspraken/:id            -> naam cliënt / notitie wijzigen
//   DELETE /api/afspraken/:id            -> annuleren
//   GET    /api/admin/status             -> Google-koppeling (beheerders)
//   POST   /api/admin/google/connect     -> start koppeling (beheerders)
//   POST   /api/admin/google/disconnect  -> ontkoppelen (beheerders)

const express = require('express');
const appointments = require('../google/appointments');
const google = require('../google/client');
const { requireUser, requireAdmin } = require('../auth/requireUser');
const { createState } = require('../auth/oauthState');
const { config, missingSettings } = require('../config');

const router = express.Router();
router.use('/api', express.json({ limit: '10kb' }));
router.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

/** Vertaalt bekende Google-fouten naar een begrijpelijke melding; anders door naar de algemene afhandeling. */
function handleGoogleError(err, res, next) {
  const status = err.response && err.response.status;
  const reason = err.response && err.response.data && (err.response.data.error || {});
  if (status === 403 || status === 401 || reason === 'invalid_grant' || err.message === 'invalid_grant') {
    console.error('Google-toegang geweigerd:', err.message);
    return res.status(503).json({
      error: 'De koppeling met Google Agenda werkt niet (meer). Een beheerder moet Google opnieuw koppelen.',
    });
  }
  next(err);
}

router.get('/api/config', (req, res) => {
  const missing = missingSettings();
  res.json({
    ready: missing.length === 0,
    missing, // alleen namen van instellingen, geen waarden
    supabaseUrl: config.supabase.url || null,
    supabasePublishableKey: config.supabase.publishableKey || null,
  });
});

router.use(['/api/me', '/api/afspraken', '/api/admin'], requireUser);

router.get('/api/me', (req, res) => {
  res.json({
    email: req.user.email,
    isAdmin: req.user.isAdmin,
    bookingPageUrl: config.google.bookingPageUrl,
    bookerEmail: config.externalBookerEmail,
  });
});

router.get('/api/afspraken', async (req, res, next) => {
  try {
    const status = await google.getStatus();
    if (status.needsReconnect) {
      return res.status(503).json({ error: 'De koppeling met Google Agenda mist de agenda-toestemming. Een beheerder moet Google opnieuw koppelen.' });
    }
    if (!status.connected) {
      return res.status(503).json({ error: 'De agenda is nog niet gekoppeld. Neem contact op met de beheerder.' });
    }
    res.json({ timeZone: config.timeZone, appointments: await appointments.listAppointments() });
  } catch (err) {
    handleGoogleError(err, res, next);
  }
});

router.patch('/api/afspraken/:id', async (req, res, next) => {
  const input = appointments.validateUpdate(req.body || {});
  if (!input.ok) return res.status(400).json({ error: 'Controleer de invoer.', fields: input.errors });
  try {
    const updated = await appointments.updateAppointment(req.params.id, input.value);
    if (!updated) return res.status(404).json({ error: 'Afspraak niet gevonden.' });
    res.json(updated);
  } catch (err) {
    handleGoogleError(err, res, next);
  }
});

router.delete('/api/afspraken/:id', async (req, res, next) => {
  try {
    const ok = await appointments.cancelAppointment(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Afspraak niet gevonden.' });
    res.status(204).end();
  } catch (err) {
    handleGoogleError(err, res, next);
  }
});

router.use('/api/admin', requireAdmin);

router.get('/api/admin/status', async (req, res, next) => {
  try {
    res.json({ google: await google.getStatus(), expectedAccount: config.google.expectedAccount || null });
  } catch (err) {
    next(err);
  }
});

router.post('/api/admin/google/connect', (req, res, next) => {
  try {
    res.json({ url: google.getAuthUrl(createState(req.user.email)) });
  } catch (err) {
    next(err);
  }
});

router.post('/api/admin/google/disconnect', async (req, res, next) => {
  try {
    await google.disconnect();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
