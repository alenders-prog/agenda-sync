// Berekent vrije tijdsblokken uit de beschikbaarheidsregels en bezette momenten.
// De uitkomst bevat uitsluitend start/eind van boekbare blokken.

const { zonedParts, zonedTimeToUtc, addDays, weekdayName, ymdKey } = require('./time');

const MINUTE = 60 * 1000;

/**
 * Pure functie (geen netwerk), zodat hij goed te testen is.
 * @param {object} p
 * @param {object} p.rules      resultaat van loadRules()
 * @param {Array<{start: Date, end: Date}>} p.busy  bezette intervallen
 * @param {Date} p.now
 * @param {string} p.timeZone
 * @returns {Array<{start: Date, end: Date, date: string}>}
 */
function computeSlots({ rules, busy, now, timeZone }) {
  const duration = rules.slotDurationMinutes * MINUTE;
  const step = rules.slotIntervalMinutes * MINUTE;
  const buffer = rules.bufferMinutes * MINUTE;
  const earliestStart = now.getTime() + rules.minNoticeHours * 60 * MINUTE;

  // Buffer aan beide kanten van elke bezette periode.
  const blocked = busy.map((b) => ({ start: b.start.getTime() - buffer, end: b.end.getTime() + buffer }));
  const overlapsBlocked = (s, e) => blocked.some((b) => s < b.end && e > b.start);

  const today = zonedParts(now, timeZone);
  const slots = [];

  for (let i = 0; i <= rules.maxDaysAhead; i++) {
    const ymd = addDays(today, i);
    for (const window of rules.weeklyHours[weekdayName(ymd)]) {
      const windowStart = zonedTimeToUtc(ymd, window.start, timeZone).getTime();
      const windowEnd = zonedTimeToUtc(ymd, window.end, timeZone).getTime();

      for (let s = windowStart; s + duration <= windowEnd; s += step) {
        const e = s + duration;
        if (s < earliestStart) continue;
        if (overlapsBlocked(s, e)) continue;
        slots.push({ start: new Date(s), end: new Date(e), date: ymdKey(ymd) });
      }
    }
  }

  return slots;
}

/** Periode waarover bezette tijden opgehaald moeten worden. */
function queryRange(rules, now) {
  const buffer = rules.bufferMinutes * MINUTE;
  return {
    timeMin: new Date(now.getTime() - buffer),
    // +2 dagen marge voor tijdzone en buffer aan het eind van de periode.
    timeMax: new Date(now.getTime() + (rules.maxDaysAhead + 2) * 24 * 60 * MINUTE),
  };
}

module.exports = { computeSlots, queryRange };
