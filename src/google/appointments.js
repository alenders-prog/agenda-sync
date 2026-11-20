// Afspraken van de externe partij in Mariska's Google Agenda.
// Docs: https://developers.google.com/workspace/calendar/api/v3/reference/events
//
// Google markeert afspraken van een boekingspagina niet apart in de API. De app
// herkent ze daarom aan de externe partij als gast (EXTERNAL_BOOKER_EMAIL).
// Alle andere afspraken van Mariska worden nooit teruggegeven of gewijzigd.

const { getAuthorizedClient } = require('./client');
const { config } = require('../config');

const API = 'https://www.googleapis.com/calendar/v3';
const DAY = 24 * 60 * 60 * 1000;
const SECTION = '— Agenda Sync —';

const eventsUrl = (suffix = '') =>
  `${API}/calendars/${encodeURIComponent(config.google.calendarId)}/events${suffix}`;

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };

/** Beschrijving (tekst of HTML) naar losse, getrimde regels. */
function descriptionLines(description) {
  return String(description || '')
    .split(SECTION)[0]
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m])
    .split(/\r?\n/)
    .map((l) => l.trim());
}

/**
 * Antwoord op een vraag uit het boekingsformulier, bijv. "Namen klanten".
 * Google zet het label op een eigen regel met het antwoord eronder
 * (of op dezelfde regel na een dubbele punt).
 */
function bookingAnswer(description, label) {
  const lines = descriptionLines(description);
  const wanted = label.toLowerCase();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].toLowerCase();
    if (line.startsWith(`${wanted}:`)) return lines[i].slice(label.length + 1).trim() || null;
    if (line === wanted) {
      const answer = [];
      for (let j = i + 1; j < lines.length && lines[j]; j++) answer.push(lines[j]);
      return answer.join(', ') || null;
    }
  }
  return null;
}

/** Zet een Google-event om naar een afspraak, of null als het er geen van de externe partij is. */
function toAppointment(event, externalEmail, clientLabel = config.google.clientFieldLabel) {
  if (!event || event.status === 'cancelled') return null;
  const guest = (event.attendees || []).find((a) => (a.email || '').toLowerCase() === externalEmail);
  if (!guest) return null;
  const priv = (event.extendedProperties && event.extendedProperties.private) || {};
  return {
    id: event.id,
    start: event.start.dateTime || event.start.date,
    end: event.end.dateTime || event.end.date,
    title: event.summary || '',
    // Volgorde: zelf gewijzigd -> antwoord uit boekingsformulier -> naam van de boeker.
    clientName: priv.agendaSyncClientName ?? bookingAnswer(event.description, clientLabel) ?? guest.displayName ?? '',
    notes: priv.agendaSyncNotes ?? '',
  };
}

/** Titel van het schema zonder de boekersnaam: "Intake ZS (Richard Koolmees)" -> "Intake ZS". */
function baseTitle(event) {
  const priv = (event.extendedProperties && event.extendedProperties.private) || {};
  if (priv.agendaSyncBaseTitle) return priv.agendaSyncBaseTitle;
  const summary = event.summary || '';
  return summary.replace(/\s*\([^()]*\)\s*$/, '').trim() || summary;
}

const titleFor = (clientName, base) => (base ? `${clientName} – ${base}` : clientName);

/**
 * Bepaalt of een nieuwe boeking de cliëntnaam als titel moet krijgen.
 * Geeft de PATCH-body terug, of null als er niets te doen is. Een afspraak
 * wordt maar één keer automatisch hernoemd, zodat handmatige titels blijven staan.
 */
function titlePatch(event, clientLabel = config.google.clientFieldLabel) {
  const priv = (event.extendedProperties && event.extendedProperties.private) || {};
  if (priv.agendaSyncTitled) return null;
  const clientName = priv.agendaSyncClientName || bookingAnswer(event.description, clientLabel);
  if (!clientName) return null; // geen cliëntnaam ingevuld: titel van Google laten staan
  const base = baseTitle(event);
  return {
    summary: titleFor(clientName, base),
    extendedProperties: { private: { agendaSyncTitled: '1', agendaSyncBaseTitle: base } },
  };
}

/** Vervangt (of voegt toe) het Agenda Sync-blok onderaan de beschrijving, zodat Mariska het in Google ziet. */
function withNotesSection(description, { clientName, notes }) {
  const base = (description || '').split(SECTION)[0].trimEnd();
  const lines = [SECTION, `Cliënt: ${clientName || '-'}`];
  if (notes) lines.push(`Notitie: ${notes}`);
  return `${base ? `${base}\n\n` : ''}${lines.join('\n')}`;
}

function validateUpdate(body) {
  const clientName = String(body.clientName ?? '').trim().replace(/\s+/g, ' ');
  const notes = String(body.notes ?? '').trim();
  const errors = {};
  if (clientName.length > 100) errors.clientName = 'Maximaal 100 tekens.';
  if (notes.length > 1000) errors.notes = 'Maximaal 1000 tekens.';
  return { ok: Object.keys(errors).length === 0, errors, value: { clientName, notes } };
}

async function request(options) {
  const client = await getAuthorizedClient();
  const res = await client.request(options);
  return res.data;
}

async function listAppointments(now = new Date()) {
  const items = [];
  let pageToken;
  do {
    const params = new URLSearchParams({
      timeMin: new Date(now.getTime() - DAY).toISOString(),
      timeMax: new Date(now.getTime() + 180 * DAY).toISOString(),
      singleEvents: 'true',
      orderBy: 'startTime',
      q: config.externalBookerEmail, // voorselectie; hieronder exact gecontroleerd
      maxResults: '250',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const data = await request({ url: eventsUrl(`?${params}`) });
    items.push(...(data.items || []));
    pageToken = data.nextPageToken;
  } while (pageToken);

  const own = items.filter((e) => toAppointment(e, config.externalBookerEmail));

  // Nieuwe boekingen krijgen de cliëntnaam als titel (zonder mail aan de gasten).
  for (let i = 0; i < own.length; i++) {
    const patch = titlePatch(own[i]);
    if (!patch) continue;
    try {
      own[i] = await request({
        url: eventsUrl(`/${encodeURIComponent(own[i].id)}?sendUpdates=none`),
        method: 'PATCH',
        data: patch,
      });
    } catch (err) {
      console.error(`Titel aanpassen mislukt voor ${own[i].id}:`, err.message);
    }
  }

  return own.map((e) => toAppointment(e, config.externalBookerEmail));
}

/** Haalt één afspraak op en weigert alles wat niet van de externe partij is. */
async function getOwnAppointment(id) {
  let event;
  try {
    event = await request({ url: eventsUrl(`/${encodeURIComponent(id)}`) });
  } catch (err) {
    if (err.response && [404, 410].includes(err.response.status)) return null;
    throw err;
  }
  const appointment = toAppointment(event, config.externalBookerEmail);
  return appointment ? { appointment, event } : null;
}

async function updateAppointment(id, { clientName, notes }) {
  const found = await getOwnAppointment(id);
  if (!found) return null;
  const base = baseTitle(found.event);
  const event = await request({
    url: eventsUrl(`/${encodeURIComponent(id)}?sendUpdates=none`),
    method: 'PATCH',
    data: {
      // Titel gaat mee met de cliëntnaam; zonder naam blijft de huidige titel staan.
      ...(clientName ? { summary: titleFor(clientName, base) } : {}),
      description: withNotesSection(found.event.description, { clientName, notes }),
      extendedProperties: {
        private: {
          agendaSyncClientName: clientName,
          agendaSyncNotes: notes,
          agendaSyncTitled: '1',
          agendaSyncBaseTitle: base,
        },
      },
    },
  });
  return toAppointment(event, config.externalBookerEmail);
}

/** Annuleert de afspraak; Google stuurt de gasten een annuleringsmail. */
async function cancelAppointment(id) {
  const found = await getOwnAppointment(id);
  if (!found) return false;
  await request({ url: eventsUrl(`/${encodeURIComponent(id)}?sendUpdates=all`), method: 'DELETE' });
  return true;
}

module.exports = {
  listAppointments,
  updateAppointment,
  cancelAppointment,
  toAppointment,
  bookingAnswer,
  titlePatch,
  withNotesSection,
  validateUpdate,
};
