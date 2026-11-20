const test = require('node:test');
const assert = require('node:assert/strict');
const { toAppointment, withNotesSection, validateUpdate, titlePatch } = require('../src/google/appointments');

const EXTERNAL = 'richardkoolmees@zorgzaamscheiden.nl';

const event = (overrides = {}) => ({
  id: 'e1',
  status: 'confirmed',
  summary: 'Intake (Cliënt X)',
  description: 'Geboekt via Google',
  start: { dateTime: '2026-09-29T09:30:00+02:00' },
  end: { dateTime: '2026-09-29T10:30:00+02:00' },
  attendees: [
    { email: 'mariska.noordam@hotmail.com', organizer: true },
    { email: 'RichardKoolmees@zorgzaamscheiden.nl', displayName: 'Cliënt X' },
  ],
  ...overrides,
});

test('afspraak met de externe partij als gast wordt herkend', () => {
  const a = toAppointment(event(), EXTERNAL);
  assert.equal(a.id, 'e1');
  assert.equal(a.clientName, 'Cliënt X');
  assert.equal(a.start, '2026-09-29T09:30:00+02:00');
});

test('privéafspraken van Mariska worden nooit teruggegeven', () => {
  assert.equal(toAppointment(event({ attendees: undefined, summary: 'Tandarts' }), EXTERNAL), null);
  assert.equal(toAppointment(event({ attendees: [{ email: 'iemand@anders.nl' }] }), EXTERNAL), null);
});

test('geannuleerde afspraken worden overgeslagen', () => {
  assert.equal(toAppointment(event({ status: 'cancelled' }), EXTERNAL), null);
});

test('alleen de velden die de pagina nodig heeft (geen beschrijving/gastenlijst)', () => {
  const a = toAppointment(event(), EXTERNAL);
  assert.deepEqual(Object.keys(a).sort(), ['clientName', 'end', 'id', 'notes', 'start', 'title']);
});

test('eigen naam en notitie gaan voor op Google-gegevens', () => {
  const a = toAppointment(
    event({ extendedProperties: { private: { agendaSyncClientName: 'Cliënt Y', agendaSyncNotes: 'Bellen vooraf' } } }),
    EXTERNAL
  );
  assert.equal(a.clientName, 'Cliënt Y');
  assert.equal(a.notes, 'Bellen vooraf');
});

test('notitieblok in de beschrijving wordt vervangen, niet gestapeld', () => {
  const once = withNotesSection('Geboekt via Google', { clientName: 'A', notes: 'eerste' });
  const twice = withNotesSection(once, { clientName: 'B', notes: '' });
  assert.equal(twice, 'Geboekt via Google\n\n— Agenda Sync —\nCliënt: B');
  assert.equal(withNotesSection('', { clientName: 'C', notes: 'x' }), '— Agenda Sync —\nCliënt: C\nNotitie: x');
});

test('cliëntnaam uit het boekingsformulier ("Namen klanten"), tekst en HTML', () => {
  const text = 'Geboekt door\nSander Lenders\nhome@dalstein.nl\n\nNamen klanten\nJanssens\n';
  const html = '<b>Geboekt door</b><br>Sander Lenders<br>home@dalstein.nl<br><br><b>Namen klanten</b><br>Janssens &amp; Pietersen<br>';
  assert.equal(toAppointment(event({ description: text }), EXTERNAL).clientName, 'Janssens');
  assert.equal(toAppointment(event({ description: html }), EXTERNAL).clientName, 'Janssens & Pietersen');
  assert.equal(toAppointment(event({ description: 'Namen klanten: De Vries' }), EXTERNAL).clientName, 'De Vries');
});

test('zonder formulierveld valt de naam terug op de boeker', () => {
  assert.equal(toAppointment(event({ description: 'iets anders' }), EXTERNAL).clientName, 'Cliënt X');
});

test('nieuwe boeking krijgt de cliëntnaam als titel', () => {
  const e = event({ summary: 'Intake ZS (Richard Koolmees)', description: 'Namen klanten\nJanssens' });
  const patch = titlePatch(e);
  assert.equal(patch.summary, 'Janssens – Intake ZS');
  assert.deepEqual(patch.extendedProperties.private, { agendaSyncTitled: '1', agendaSyncBaseTitle: 'Intake ZS' });
});

test('titel wordt maar één keer automatisch aangepast (handmatige titel blijft)', () => {
  const e = event({
    summary: 'Door Mariska aangepast',
    description: 'Namen klanten\nJanssens',
    extendedProperties: { private: { agendaSyncTitled: '1' } },
  });
  assert.equal(titlePatch(e), null);
});

test('zonder "Namen klanten" blijft de titel van Google staan', () => {
  assert.equal(titlePatch(event({ summary: 'Intake ZS (Richard Koolmees)', description: 'Geboekt door\nRichard' })), null);
});

test('invoercontrole begrenst lengtes', () => {
  assert.equal(validateUpdate({ clientName: '  Jan   Jansen ', notes: 'ok' }).value.clientName, 'Jan Jansen');
  assert.equal(validateUpdate({ clientName: 'x'.repeat(101) }).ok, false);
  assert.equal(validateUpdate({ notes: 'x'.repeat(1001) }).ok, false);
});
