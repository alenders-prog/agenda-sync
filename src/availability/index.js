// Combineert regels + alle bezette momenten tot een lijst vrije blokken:
//  - Google Agenda (bron, leidend)
//  - boekingen in de Outlook-beschikbaarheidsagenda (als Microsoft gekoppeld is)
//  - boekingen via de boekingspagina in Supabase (als Supabase ingesteld is)

const { loadRules } = require('./rules');
const { computeSlots, queryRange } = require('./slots');
const { getBusyIntervals, mergeIntervals } = require('../google/freebusy');
const microsoft = require('../microsoft/client');
const outlook = require('../microsoft/calendar');
const bookings = require('../bookings/repository');
const { isSupabaseConfigured } = require('../db/supabase');
const { config } = require('../config');

async function collectBusy(timeMin, timeMax) {
  const [googleBusy, outlookBusy, dbBusy] = await Promise.all([
    getBusyIntervals(timeMin, timeMax),
    (async () => {
      if (!(await microsoft.getAccount())) return [];
      const { id } = await outlook.ensureCalendar();
      const events = await outlook.listEvents(id, timeMin, timeMax);
      return events.filter((e) => e.kind === 'booking');
    })(),
    isSupabaseConfigured() ? bookings.listActiveIntervals(timeMin, timeMax) : [],
  ]);
  return mergeIntervals([...googleBusy, ...outlookBusy, ...dbBusy].map((b) => ({ start: b.start, end: b.end })));
}

async function getAvailableSlots(now = new Date()) {
  const rules = loadRules();
  const { timeMin, timeMax } = queryRange(rules, now);
  const busy = await collectBusy(timeMin, timeMax);
  return computeSlots({ rules, busy, now, timeZone: config.timeZone });
}

module.exports = { getAvailableSlots };
