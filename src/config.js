// Centrale configuratie. Alle waarden komen uit environment variables (.env);
// er staan hier bewust geen secrets.

// Onzichtbare spaties/regeleinden (bijv. na plakken of via een CLI) weghalen.
for (const [key, value] of Object.entries(process.env)) {
  if (typeof value === 'string' && value !== value.trim()) process.env[key] = value.trim();
}

const list = (value) =>
  (value || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

const publicUrl = (process.env.PUBLIC_URL || 'http://localhost:3200').replace(/\/$/, '');

const config = {
  port: Number(process.env.PORT) || 3200,
  publicUrl,
  timeZone: process.env.TIMEZONE || 'Europe/Amsterdam',

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: process.env.GOOGLE_REDIRECT_URI || `${publicUrl}/auth/google/callback`,
    calendarId: process.env.GOOGLE_CALENDAR_ID || 'primary',
    // Optioneel: alleen dit Google-account mag gekoppeld worden.
    expectedAccount: (process.env.GOOGLE_EXPECTED_ACCOUNT || '').toLowerCase(),
    // Insluitbare boekingspagina (afsprakenschema), eindigt op ?gv=true.
    bookingPageUrl: process.env.GOOGLE_BOOKING_PAGE_URL || '',
    // Vraag in het boekingsformulier waarin de naam van de cliënt staat.
    clientFieldLabel: process.env.GOOGLE_BOOKING_CLIENT_FIELD || 'Namen klanten',
    scopes: [
      'openid',
      'email', // om te tonen/controleren welk account gekoppeld is
      // Afspraken lezen en bewerken in agenda's die de gebruiker zelf bezit.
      'https://www.googleapis.com/auth/calendar.events.owned',
    ],
  },

  // De externe partij boekt altijd met dit adres; zo herkent de app zijn afspraken.
  externalBookerEmail: (process.env.EXTERNAL_BOOKER_EMAIL || '').toLowerCase(),

  supabase: {
    url: process.env.SUPABASE_URL,
    secretKey: process.env.SUPABASE_SECRET_KEY, // alleen server
    publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY, // mag naar de browser (alleen voor inloggen)
  },

  access: {
    // Mogen inloggen en afspraken beheren.
    users: list(process.env.ALLOWED_EMAILS),
    // Mogen daarnaast Google koppelen/ontkoppelen.
    admins: list(process.env.ADMIN_EMAILS),
  },
};

function missingSettings() {
  const required = {
    GOOGLE_CLIENT_ID: config.google.clientId,
    GOOGLE_CLIENT_SECRET: config.google.clientSecret,
    GOOGLE_BOOKING_PAGE_URL: config.google.bookingPageUrl,
    EXTERNAL_BOOKER_EMAIL: config.externalBookerEmail,
    SUPABASE_URL: config.supabase.url,
    SUPABASE_SECRET_KEY: config.supabase.secretKey,
    SUPABASE_PUBLISHABLE_KEY: config.supabase.publishableKey,
    TOKEN_ENCRYPTION_KEY: process.env.TOKEN_ENCRYPTION_KEY,
    ADMIN_EMAILS: config.access.admins.length ? 'ok' : '',
  };
  return Object.entries(required)
    .filter(([, v]) => !v)
    .map(([k]) => k);
}

module.exports = { config, missingSettings };
