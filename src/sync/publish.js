// Publiceert de vrije blokken naar de Outlook-beschikbaarheidsagenda.
// Eén run tegelijk; een tweede aanroep wacht op de lopende run.

const { loadRules } = require('../availability/rules');
const { computeSlots, queryRange } = require('../availability/slots');
const { getBusyIntervals } = require('../google/freebusy');
const outlook = require('../microsoft/calendar');
const { planPublish } = require('./plan');
const { config } = require('../config');

const DAY = 24 * 60 * 60 * 1000;
let running = Promise.resolve();
let lastResult = null;

async function runPublish(now = new Date()) {
  const rules = loadRules();
  const { timeMin, timeMax } = queryRange(rules, now);

  const googleBusy = await getBusyIntervals(timeMin, timeMax);
  const { id: calendarId } = await outlook.ensureCalendar();
  // Ook de afgelopen week, zodat verlopen ongeboekte blokken worden opgeruimd.
  const outlookEvents = await outlook.listEvents(calendarId, new Date(now.getTime() - 7 * DAY), timeMax);

  const plan = planPublish({
    googleBusy,
    outlookEvents,
    computeSlots: (busy) => computeSlots({ rules, busy, now, timeZone: config.timeZone }),
  });

  for (const b of plan.toDelete) await outlook.deleteEvent(b.id);
  for (const s of plan.toCreate) await outlook.createBlock(calendarId, s);

  lastResult = {
    at: now.toISOString(),
    available: plan.slots.length,
    created: plan.toCreate.length,
    deleted: plan.toDelete.length,
    unchanged: plan.kept,
    bookings: plan.bookings.length,
    conflicts: plan.conflicts.map((c) => ({ start: c.start.toISOString(), end: c.end.toISOString() })),
  };
  return lastResult;
}

function publish() {
  const result = running.then(() => runPublish());
  running = result.catch(() => {});
  return result;
}

module.exports = { publish, getLastResult: () => lastResult };
