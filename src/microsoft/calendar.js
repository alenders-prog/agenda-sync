// Outlook-agenda "Mariska – Beschikbaarheid" beheren via Microsoft Graph.
// Docs:
//   agenda's:     https://learn.microsoft.com/graph/api/user-post-calendars
//   calendarView: https://learn.microsoft.com/graph/api/calendar-list-calendarview
//   events:       https://learn.microsoft.com/graph/api/calendar-post-events
//   delen:        https://learn.microsoft.com/graph/api/calendar-post-calendarpermissions

const { graph, graphList } = require('./graph');
const { config } = require('../config');

// Eigen extended property waarmee de app zijn "Beschikbaar"-blokken herkent.
// Bevat de oorspronkelijke start/eind van het blok.
const MARKER_ID = 'String {6f1c2b7e-3d4a-4e8b-9a51-7c2e9d0b4f36} Name AgendaSyncBlock';

let cachedCalendarId = null;

async function findCalendar() {
  const calendars = await graphList('/me/calendars?$select=id,name,canEdit,owner');
  return calendars.find((c) => c.name === config.microsoft.calendarName) || null;
}

/** Zoekt de beschikbaarheidsagenda op naam en maakt hem aan als hij nog niet bestaat. */
async function ensureCalendar() {
  if (cachedCalendarId) return { id: cachedCalendarId, created: false };
  let cal = await findCalendar();
  let created = false;
  if (!cal) {
    cal = await graph('POST', '/me/calendars', { body: { name: config.microsoft.calendarName } });
    created = true;
  }
  cachedCalendarId = cal.id;
  return { id: cal.id, created };
}

const toGraphTime = (date) => ({ dateTime: date.toISOString().replace('Z', ''), timeZone: 'UTC' });
const fromGraphTime = (t) => new Date(t.dateTime.endsWith('Z') ? t.dateTime : `${t.dateTime}Z`);
const markerValue = (start, end) => `${start.toISOString()}|${end.toISOString()}`;

/**
 * Alle events in de agenda binnen een periode, ingedeeld als:
 *  - kind "block":   een onveranderd "Beschikbaar"-blok van de app
 *  - kind "booking": al het andere (een bewerkt blok of een zelf toegevoegde afspraak)
 */
async function listEvents(calendarId, from, to) {
  const params = new URLSearchParams({
    startDateTime: from.toISOString(),
    endDateTime: to.toISOString(),
    $select: 'id,subject,start,end,showAs,isCancelled,lastModifiedDateTime',
    $expand: `singleValueExtendedProperties($filter=id eq '${MARKER_ID}')`,
    $top: '100',
  });
  const events = await graphList(`/me/calendars/${calendarId}/calendarView?${params}`, {
    headers: { Prefer: 'outlook.timezone="UTC"' },
  });

  return events
    .filter((e) => !e.isCancelled)
    .map((e) => {
      const start = fromGraphTime(e.start);
      const end = fromGraphTime(e.end);
      const marker = (e.singleValueExtendedProperties || [])[0];
      const isBlock =
        Boolean(marker) &&
        marker.value === markerValue(start, end) &&
        e.subject === config.microsoft.blockSubject;
      return { id: e.id, subject: e.subject, start, end, kind: isBlock ? 'block' : 'booking' };
    });
}

async function createBlock(calendarId, slot) {
  return graph('POST', `/me/calendars/${calendarId}/events`, {
    body: {
      subject: config.microsoft.blockSubject,
      body: {
        contentType: 'text',
        content:
          'Beschikbaar tijdstip. Boeken: wijzig de titel in de naam van de cliënt ' +
          '(en vul eventueel details aan). Een aangepast blok wordt als boeking behandeld.',
      },
      start: toGraphTime(slot.start),
      end: toGraphTime(slot.end),
      showAs: 'free',
      isReminderOn: false,
      singleValueExtendedProperties: [{ id: MARKER_ID, value: markerValue(slot.start, slot.end) }],
    },
  });
}

async function deleteEvent(eventId) {
  await graph('DELETE', `/me/events/${eventId}`);
}

/** Boeking via de boekingspagina als Outlook-event (zonder marker = telt als boeking). */
async function createBooking(calendarId, { start, end, name, email, bookingId }) {
  return graph('POST', `/me/calendars/${calendarId}/events`, {
    body: {
      subject: `${name} (online geboekt)`,
      body: {
        contentType: 'text',
        content: `Naam: ${name}\nE-mail: ${email}\n\nGeboekt via de boekingspagina van Agenda Sync.\nReferentie: ${bookingId}`,
      },
      start: toGraphTime(start),
      end: toGraphTime(end),
      showAs: 'busy',
      transactionId: bookingId, // voorkomt een dubbel event als de aanroep opnieuw wordt verstuurd
    },
  });
}

/** Verwijdert ongeboekte "Beschikbaar"-blokken die het tijdstip overlappen. */
async function deleteBlocksOverlapping(calendarId, start, end) {
  const events = await listEvents(calendarId, start, end);
  for (const e of events) {
    if (e.kind === 'block' && e.start < end && e.end > start) await deleteEvent(e.id);
  }
}

async function listPermissions(calendarId) {
  return graphList(`/me/calendars/${calendarId}/calendarPermissions`);
}

/** Deelt de agenda. Rol "write" = kan bewerken; kan alleen als Microsoft die rol toestaat. */
async function sharePermission(calendarId, email, role = 'write') {
  return graph('POST', `/me/calendars/${calendarId}/calendarPermissions`, {
    body: { emailAddress: { address: email }, role },
  });
}

async function updatePermissionRole(calendarId, permissionId, role) {
  return graph('PATCH', `/me/calendars/${calendarId}/calendarPermissions/${permissionId}`, {
    body: { role },
  });
}

async function getMe() {
  return graph('GET', '/me?$select=displayName,mail,userPrincipalName');
}

module.exports = {
  ensureCalendar,
  listEvents,
  createBlock,
  createBooking,
  deleteBlocksOverlapping,
  deleteEvent,
  listPermissions,
  sharePermission,
  updatePermissionRole,
  getMe,
  markerValue,
};
