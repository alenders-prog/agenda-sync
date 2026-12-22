const path = require('node:path');
const express = require('express');
const { config, missingSettings } = require('./config');
const apiRoutes = require('./routes/api');
const googleAuthRoutes = require('./routes/googleAuth');
const keepaliveRoutes = require('./routes/keepalive');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // achter de proxy van Vercel/Render: juiste IP en https

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // Onze pagina mag zelf niet in een iframe van een andere site.
    'Content-Security-Policy': "frame-ancestors 'none'",
  });
  next();
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Lokaal: statische bestanden uit public/ (incl. public/vendor/supabase.js,
// aangemaakt door scripts/copy-vendor.js). Op Vercel serveert het CDN public/
// en wordt dit genegeerd; de headers staan daar in vercel.json.
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: '10m' }));
app.use(keepaliveRoutes); // vóór apiRoutes: geen login, wel CRON_SECRET
app.use(apiRoutes);
app.use(googleAuthRoutes);

// Foutafhandeling: details alleen in de serverlog, niet naar de browser.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' });
});

if (require.main === module) {
  app.listen(config.port, () => {
    console.log(`Agenda Sync draait op ${config.publicUrl} (poort ${config.port})`);
    const missing = missingSettings();
    if (missing.length) console.warn(`Let op, ontbrekend in .env: ${missing.join(', ')}`);
    if (config.google.bookingPageUrl && !config.google.bookingPageUrl.includes('gv=true')) {
      console.warn('Let op: GOOGLE_BOOKING_PAGE_URL moet de insluitlink zijn (…/appointments/schedules/…?gv=true).');
    }
  });
}

module.exports = app;
