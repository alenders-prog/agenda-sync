const test = require('node:test');
const assert = require('node:assert/strict');
const { computeSlots } = require('../src/availability/slots');
const { validateRules } = require('../src/availability/rules');
const { zonedTimeToUtc } = require('../src/availability/time');

const TZ = 'Europe/Amsterdam';

function rules(overrides = {}) {
  return validateRules({
    slotDurationMinutes: 60,
    bufferMinutes: 30,
    slotIntervalMinutes: null,
    minNoticeHours: 0,
    maxDaysAhead: 0,
    weeklyHours: { tuesday: [{ start: '09:30', end: '15:00' }] },
    ...overrides,
  });
}

// Dinsdag 29 september 2026, 06:00 lokale tijd (zomertijd, UTC+2).
const tuesdayMorning = new Date('2026-09-29T04:00:00Z');
const labels = (slots) =>
  slots.map((s) =>
    [s.start, s.end]
      .map((d) => d.toLocaleTimeString('nl-NL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }))
      .join('–')
  );

test('lege dag: blokken van 60 min met 30 min buffer ertussen', () => {
  const slots = computeSlots({ rules: rules(), busy: [], now: tuesdayMorning, timeZone: TZ });
  assert.deepEqual(labels(slots), ['09:30–10:30', '11:00–12:00', '12:30–13:30', '14:00–15:00']);
});

test('bezette tijd plus buffer blokkeert overlappende blokken', () => {
  // Afspraak 12:15-12:45 blokkeert (met buffer) 11:45-13:15.
  const busy = [{ start: new Date('2026-09-29T10:15:00Z'), end: new Date('2026-09-29T10:45:00Z') }];
  const slots = computeSlots({ rules: rules(), busy, now: tuesdayMorning, timeZone: TZ });
  assert.deepEqual(labels(slots), ['09:30–10:30', '14:00–15:00']);
});

test('afspraak die precies op de buffergrens eindigt blokkeert niet', () => {
  // Afspraak 08:00-09:00 + 30 min buffer = 09:30: eerste blok blijft vrij.
  const busy = [{ start: new Date('2026-09-29T06:00:00Z'), end: new Date('2026-09-29T07:00:00Z') }];
  const slots = computeSlots({ rules: rules(), busy, now: tuesdayMorning, timeZone: TZ });
  assert.equal(labels(slots)[0], '09:30–10:30');
});

test('minimale vooraankondiging sluit te vroege blokken uit', () => {
  // Nu 10:00 lokaal, 2 uur vooraf -> eerste blok vanaf 12:00.
  const now = new Date('2026-09-29T08:00:00Z');
  const slots = computeSlots({ rules: rules({ minNoticeHours: 2 }), busy: [], now, timeZone: TZ });
  assert.deepEqual(labels(slots), ['12:30–13:30', '14:00–15:00']);
});

test('alleen ingestelde weekdagen', () => {
  const slots = computeSlots({ rules: rules({ maxDaysAhead: 7 }), busy: [], now: tuesdayMorning, timeZone: TZ });
  const dates = [...new Set(slots.map((s) => s.date))];
  assert.deepEqual(dates, ['2026-09-29', '2026-10-06']);
});

test('zomer- en wintertijd worden goed omgerekend', () => {
  // 27 okt 2026 is na de overgang naar wintertijd (25 okt): 09:30 = 08:30 UTC.
  assert.equal(zonedTimeToUtc({ year: 2026, month: 10, day: 27 }, '09:30', TZ).toISOString(), '2026-10-27T08:30:00.000Z');
  assert.equal(zonedTimeToUtc({ year: 2026, month: 10, day: 20 }, '09:30', TZ).toISOString(), '2026-10-20T07:30:00.000Z');
});

test('ongeldige configuratie wordt geweigerd', () => {
  assert.throws(() => rules({ weeklyHours: { tuesday: [{ start: '15:00', end: '09:30' }] } }), /eindtijd/);
  assert.throws(() => rules({ weeklyHours: { dinsdag: [] } }), /onbekende dag/);
});
