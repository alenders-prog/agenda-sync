const test = require('node:test');
const assert = require('node:assert/strict');
const { planPublish } = require('../src/sync/plan');

const iv = (s, e) => ({ start: new Date(`2026-09-29T${s}:00Z`), end: new Date(`2026-09-29T${e}:00Z`) });

// Eenvoudige "slotberekening": vaste kandidaten, min. alles wat bezet is.
const candidates = [iv('07:30', '08:30'), iv('09:00', '10:00'), iv('10:30', '11:30')];
const computeSlots = (busy) => candidates.filter((c) => !busy.some((b) => c.start < b.end && c.end > b.start));

test('lege agenda: alle vrije blokken worden aangemaakt', () => {
  const plan = planPublish({ googleBusy: [], outlookEvents: [], computeSlots });
  assert.equal(plan.toCreate.length, 3);
  assert.equal(plan.toDelete.length, 0);
});

test('bestaande blokken blijven staan, alleen ontbrekende worden aangemaakt', () => {
  const outlookEvents = [{ id: 'a', kind: 'block', ...iv('07:30', '08:30') }];
  const plan = planPublish({ googleBusy: [], outlookEvents, computeSlots });
  assert.equal(plan.kept, 1);
  assert.deepEqual(plan.toCreate.map((s) => s.start.toISOString()), ['2026-09-29T09:00:00.000Z', '2026-09-29T10:30:00.000Z']);
});

test('nieuwe Google-afspraak verwijdert het ongeboekte blok', () => {
  const outlookEvents = [{ id: 'a', kind: 'block', ...iv('09:00', '10:00') }];
  const plan = planPublish({ googleBusy: [iv('09:15', '09:45')], outlookEvents, computeSlots });
  assert.deepEqual(plan.toDelete.map((b) => b.id), ['a']);
});

test('een boeking wordt nooit verwijderd en blokkeert het tijdstip', () => {
  const outlookEvents = [{ id: 'b', kind: 'booking', subject: 'Cliënt X', ...iv('09:00', '10:00') }];
  const plan = planPublish({ googleBusy: [], outlookEvents, computeSlots });
  assert.equal(plan.toDelete.length, 0);
  assert.ok(!plan.toCreate.some((s) => s.start.toISOString() === '2026-09-29T09:00:00.000Z'));
});

test('boeking over een Google-afspraak heen wordt als conflict gemeld', () => {
  const outlookEvents = [{ id: 'b', kind: 'booking', ...iv('09:00', '10:00') }];
  const plan = planPublish({ googleBusy: [iv('09:30', '10:30')], outlookEvents, computeSlots });
  assert.deepEqual(plan.conflicts.map((c) => c.id), ['b']);
  assert.equal(plan.toDelete.length, 0);
});

test('dubbele blokken voor hetzelfde tijdstip worden opgeruimd', () => {
  const outlookEvents = [
    { id: 'a1', kind: 'block', ...iv('07:30', '08:30') },
    { id: 'a2', kind: 'block', ...iv('07:30', '08:30') },
  ];
  const plan = planPublish({ googleBusy: [], outlookEvents, computeSlots });
  assert.deepEqual(plan.toDelete.map((b) => b.id), ['a2']);
});
