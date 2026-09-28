// Tijdzone-hulpfuncties zonder externe bibliotheek. Werkt met IANA-tijdzones
// (bijv. Europe/Amsterdam) en houdt rekening met zomer-/wintertijd.

const partsCache = new Map();

function getFormatter(timeZone) {
  if (!partsCache.has(timeZone)) {
    partsCache.set(
      timeZone,
      new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    );
  }
  return partsCache.get(timeZone);
}

/** Kalenderdatum en kloktijd van een moment in de gegeven tijdzone. */
function zonedParts(date, timeZone) {
  const p = {};
  for (const { type, value } of getFormatter(timeZone).formatToParts(date)) p[type] = value;
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
  };
}

/** Verschil (ms) tussen lokale tijd in `timeZone` en UTC op moment `date`. */
function offsetMs(date, timeZone) {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * Zet een lokale datum + tijd (in `timeZone`) om naar een Date (UTC-moment).
 * @param {{year:number, month:number, day:number}} ymd  maand 1-12
 * @param {string} hhmm  bijv. "09:30"
 */
function zonedTimeToUtc(ymd, hhmm, timeZone) {
  const [h, m] = hhmm.split(':').map(Number);
  const naive = Date.UTC(ymd.year, ymd.month - 1, ymd.day, h, m);
  // Twee iteraties vangen de wisseling rond zomer-/wintertijd op.
  let guess = naive - offsetMs(new Date(naive), timeZone);
  guess = naive - offsetMs(new Date(guess), timeZone);
  return new Date(guess);
}

/** Tel dagen op bij een kalenderdatum (zonder tijdzone-effecten). */
function addDays(ymd, days) {
  const d = new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day + days));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function weekdayName(ymd) {
  return WEEKDAYS[new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day)).getUTCDay()];
}

function ymdKey(ymd) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${ymd.year}-${pad(ymd.month)}-${pad(ymd.day)}`;
}

module.exports = { zonedParts, zonedTimeToUtc, addDays, weekdayName, ymdKey, WEEKDAYS };
