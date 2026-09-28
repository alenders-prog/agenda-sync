// Leest bezette momenten uit Google Agenda via freebusy.query.
// Docs: https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query
//
// Het antwoord bevat per agenda alleen { start, end }-intervallen: nooit
// titels, beschrijvingen, locaties of deelnemers.

const { getAuthorizedClient } = require('./client');
const { config } = require('../config');

const FREEBUSY_URL = 'https://www.googleapis.com/calendar/v3/freeBusy';

/**
 * @param {Date} timeMin
 * @param {Date} timeMax
 * @returns {Promise<Array<{start: Date, end: Date}>>} gesorteerde, samengevoegde bezette intervallen
 */
async function getBusyIntervals(timeMin, timeMax) {
  const client = await getAuthorizedClient();
  const res = await client.request({
    url: FREEBUSY_URL,
    method: 'POST',
    data: {
      timeMin: timeMin.toISOString(),
      timeMax: timeMax.toISOString(),
      timeZone: config.timeZone,
      items: config.google.calendarIds.map((id) => ({ id })),
    },
  });

  const intervals = [];
  for (const [calendarId, cal] of Object.entries(res.data.calendars || {})) {
    if (cal.errors && cal.errors.length) {
      // Liever falen dan ten onrechte tijd als "vrij" aanbieden.
      const reasons = cal.errors.map((e) => e.reason).join(', ');
      throw new Error(`Google Agenda "${calendarId}" kon niet worden gelezen: ${reasons}`);
    }
    for (const b of cal.busy || []) {
      intervals.push({ start: new Date(b.start), end: new Date(b.end) });
    }
  }

  return mergeIntervals(intervals);
}

function mergeIntervals(intervals) {
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged = [];
  for (const iv of sorted) {
    const last = merged[merged.length - 1];
    if (last && iv.start <= last.end) {
      if (iv.end > last.end) last.end = iv.end;
    } else {
      merged.push({ start: iv.start, end: iv.end });
    }
  }
  return merged;
}

module.exports = { getBusyIntervals, mergeIntervals };
