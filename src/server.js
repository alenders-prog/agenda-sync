const express = require('express');
const { config, missingGoogleSettings, missingMicrosoftSettings } = require('./config');
const google = require('./google/client');
const microsoft = require('./microsoft/client');
const googleAuthRoutes = require('./routes/googleAuth');
const microsoftAuthRoutes = require('./routes/microsoftAuth');
const adminRoutes = require('./routes/admin');
const adminMicrosoftRoutes = require('./routes/adminMicrosoft');
const publicRoutes = require('./routes/public');
const { isSupabaseConfigured } = require('./db/supabase');
const { localOnly } = require('./middleware/localOnly');

const app = express();

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

async function googleSection() {
  const missing = missingGoogleSettings();
  if (missing.length) {
    return `<p>Google: <strong>niet geconfigureerd</strong> (ontbreekt in .env: ${missing.join(', ')})</p>`;
  }
  if (!(await google.isConnected())) {
    return `<p>Google: <strong>niet gekoppeld</strong> – <a href="/auth/google">Google Agenda koppelen</a></p>`;
  }
  return `<p>Google: <strong>gekoppeld</strong></p>
  <ul>
    <li><a href="/admin/google/busy?days=7">Bezette tijden komende 7 dagen</a></li>
    <li><a href="/admin/availability">Berekende vrije blokken</a></li>
  </ul>
  <form method="post" action="/auth/google/disconnect"><button>Google ontkoppelen</button></form>`;
}

async function microsoftSection() {
  const missing = missingMicrosoftSettings();
  if (missing.length) {
    return `<p>Microsoft 365: <strong>niet geconfigureerd</strong> (ontbreekt in .env: ${missing.join(', ')})</p>`;
  }
  const account = await microsoft.getAccount();
  if (!account) {
    return `<p>Microsoft 365: <strong>niet gekoppeld</strong> – <a href="/auth/microsoft">Outlook-agenda koppelen</a></p>`;
  }
  return `<p>Microsoft 365: <strong>gekoppeld</strong> als ${escapeHtml(account.username)}</p>
  <ul>
    <li><a href="/admin/microsoft/status">Status en agenda "${escapeHtml(config.microsoft.calendarName)}"</a></li>
    <li><a href="/admin/microsoft/events">Blokken en boekingen in Outlook</a></li>
    <li><a href="/admin/microsoft/permissions">Met wie is de agenda gedeeld</a></li>
  </ul>
  <form method="post" action="/admin/microsoft/publish"><button>Vrije blokken nu naar Outlook publiceren</button></form>
  <form method="post" action="/admin/microsoft/share">
    <p>Agenda delen met (kan bewerken):
      <input type="email" name="email" required placeholder="naam@zorgzaamscheiden.nl">
      <input type="hidden" name="role" value="write">
      <button>Delen</button></p>
  </form>
  <form method="post" action="/auth/microsoft/disconnect"><button>Microsoft ontkoppelen</button></form>`;
}

app.get('/', localOnly, async (req, res, next) => {
  try {
    res.send(`<!doctype html>
<html lang="nl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Agenda Sync</title>
</head>
<body>
  <h1>Agenda Sync werkt</h1>
  <h2>Bron: Google Agenda</h2>
  ${await googleSection()}
  <h2>Doel: Outlook-agenda</h2>
  ${await microsoftSection()}
  <h2>Boekingspagina</h2>
  <p>Database (Supabase): <strong>${isSupabaseConfigured() ? 'ingesteld' : 'niet ingesteld'}</strong>
    · Outlook verplicht bij boeken: <strong>${config.booking.requireOutlook ? 'ja' : 'nee (testmodus)'}</strong></p>
  <p><a href="/boeken">Boekingspagina openen</a> (deze link kun je delen)</p>
</body>
</html>`);
  } catch (err) {
    next(err);
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use(publicRoutes);
app.use(googleAuthRoutes);
app.use(microsoftAuthRoutes);
app.use(adminRoutes);
app.use(adminMicrosoftRoutes);

// Foutafhandeling: details alleen in de serverlog, niet naar de browser.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('Er ging iets mis. Zie de serverlog voor details.');
});

app.listen(config.port, () => {
  console.log(`Agenda Sync draait op http://localhost:${config.port}`);
});
