// Laadt en controleert de beschikbaarheidsregels uit config/availability.json.

const fs = require('node:fs');
const path = require('node:path');
const { WEEKDAYS } = require('./time');

const RULES_PATH = path.join(__dirname, '..', '..', 'config', 'availability.json');
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function validateRules(raw) {
  const errors = [];
  const positive = (key) => {
    if (!Number.isInteger(raw[key]) || raw[key] <= 0) errors.push(`${key} moet een positief geheel getal zijn`);
  };
  const nonNegative = (key) => {
    if (typeof raw[key] !== 'number' || raw[key] < 0) errors.push(`${key} moet 0 of groter zijn`);
  };

  positive('slotDurationMinutes');
  nonNegative('bufferMinutes');
  nonNegative('minNoticeHours');
  nonNegative('maxDaysAhead');
  if (raw.slotIntervalMinutes != null && (!Number.isInteger(raw.slotIntervalMinutes) || raw.slotIntervalMinutes <= 0)) {
    errors.push('slotIntervalMinutes moet leeg (null) of een positief geheel getal zijn');
  }

  const weeklyHours = raw.weeklyHours || {};
  for (const day of Object.keys(weeklyHours)) {
    if (!WEEKDAYS.includes(day)) errors.push(`onbekende dag "${day}" in weeklyHours`);
  }
  for (const day of WEEKDAYS) {
    for (const w of weeklyHours[day] || []) {
      if (!HHMM.test(w.start) || !HHMM.test(w.end)) {
        errors.push(`${day}: tijden moeten het formaat HH:MM hebben`);
      } else if (toMinutes(w.end) <= toMinutes(w.start)) {
        errors.push(`${day}: eindtijd ${w.end} ligt niet na begintijd ${w.start}`);
      }
    }
  }

  if (errors.length) {
    throw new Error(`Ongeldige config/availability.json:\n - ${errors.join('\n - ')}`);
  }

  return {
    slotDurationMinutes: raw.slotDurationMinutes,
    bufferMinutes: raw.bufferMinutes,
    // Standaard sluiten blokken aan met de buffer ertussen: 09:30, 11:00, 12:30, ...
    slotIntervalMinutes: raw.slotIntervalMinutes ?? raw.slotDurationMinutes + raw.bufferMinutes,
    minNoticeHours: raw.minNoticeHours,
    maxDaysAhead: raw.maxDaysAhead,
    weeklyHours: Object.fromEntries(WEEKDAYS.map((d) => [d, weeklyHours[d] || []])),
  };
}

// Elke keer opnieuw inlezen, zodat wijzigingen zonder herstart gelden.
function loadRules() {
  return validateRules(JSON.parse(fs.readFileSync(RULES_PATH, 'utf8')));
}

module.exports = { loadRules, validateRules };
