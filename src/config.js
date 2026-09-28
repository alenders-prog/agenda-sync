// Centrale configuratie. Alle waarden komen uit environment variables (.env);
// er staan hier bewust geen secrets.

const config = {
  port: Number(process.env.PORT) || 3200,
  timeZone: process.env.TIMEZONE || 'Europe/Amsterdam',

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3200/auth/google/callback',
    // Kommagescheiden lijst van agenda's die als "bezet" meetellen.
    calendarIds: (process.env.GOOGLE_CALENDAR_IDS || 'primary')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
    // Alleen vrij/bezet-informatie: geen titels, beschrijvingen of locaties.
    scopes: ['https://www.googleapis.com/auth/calendar.freebusy'],
  },

  microsoft: {
    clientId: process.env.MS_CLIENT_ID,
    clientSecret: process.env.MS_CLIENT_SECRET,
    tenantId: process.env.MS_TENANT_ID,
    redirectUri: process.env.MS_REDIRECT_URI || 'http://localhost:3200/auth/microsoft/callback',
    // Optioneel: waarschuw als met een ander account wordt ingelogd.
    expectedAccount: (process.env.MS_EXPECTED_ACCOUNT || '').toLowerCase(),
    calendarName: process.env.MS_CALENDAR_NAME || 'Mariska – Beschikbaarheid',
    blockSubject: process.env.MS_BLOCK_SUBJECT || 'Beschikbaar',
    // Gedelegeerde rechten: de app handelt alleen namens de ingelogde gebruiker.
    scopes: ['User.Read', 'Calendars.ReadWrite'],
  },

  supabase: {
    url: process.env.SUPABASE_URL,
    secretKey: process.env.SUPABASE_SECRET_KEY,
  },

  booking: {
    ownerName: process.env.BOOKING_OWNER_NAME || 'Mariska',
    // Zonder Outlook-koppeling boekingen weigeren (true) of alleen in de database opslaan (false, om te testen).
    requireOutlook: process.env.BOOKING_REQUIRE_OUTLOOK !== 'false',
  },
};

function missingGoogleSettings() {
  const missing = [];
  if (!config.google.clientId) missing.push('GOOGLE_CLIENT_ID');
  if (!config.google.clientSecret) missing.push('GOOGLE_CLIENT_SECRET');
  return missing;
}

function missingMicrosoftSettings() {
  const missing = [];
  if (!config.microsoft.clientId) missing.push('MS_CLIENT_ID');
  if (!config.microsoft.clientSecret) missing.push('MS_CLIENT_SECRET');
  if (!config.microsoft.tenantId) missing.push('MS_TENANT_ID');
  return missing;
}

module.exports = { config, missingGoogleSettings, missingMicrosoftSettings };
