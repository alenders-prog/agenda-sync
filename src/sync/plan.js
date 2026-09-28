// Pure logica (geen netwerk): bepaalt welke "Beschikbaar"-blokken in Outlook
// aangemaakt of verwijderd moeten worden. Boekingen worden nooit aangeraakt.

const { mergeIntervals } = require('../google/freebusy');

const key = (iv) => `${iv.start.toISOString()}|${iv.end.toISOString()}`;
const overlaps = (a, b) => a.start < b.end && a.end > b.start;

/**
 * @param {object} p
 * @param {Array<{start: Date, end: Date}>} p.googleBusy
 * @param {Array<{id, start: Date, end: Date, kind: 'block'|'booking'}>} p.outlookEvents
 * @param {(busy) => Array<{start: Date, end: Date}>} p.computeSlots  busy -> vrije blokken
 */
function planPublish({ googleBusy, outlookEvents, computeSlots }) {
  const blocks = outlookEvents.filter((e) => e.kind === 'block');
  const bookings = outlookEvents.filter((e) => e.kind === 'booking');

  // Outlook-boekingen tellen net zo zwaar als Google-afspraken.
  const busy = mergeIntervals([...googleBusy, ...bookings.map((b) => ({ start: b.start, end: b.end }))]);
  const slots = computeSlots(busy);

  const wanted = new Map(slots.map((s) => [key(s), s]));
  const existing = new Map();
  const toDelete = [];
  for (const b of blocks) {
    // Dubbele blokken (bijv. na een onderbroken run) opruimen.
    if (wanted.has(key(b)) && !existing.has(key(b))) existing.set(key(b), b);
    else toDelete.push(b);
  }
  const toCreate = slots.filter((s) => !existing.has(key(s)));

  // Boekingen die over een Google-afspraak heen vallen: melden, niet wijzigen.
  const conflicts = bookings.filter((b) => googleBusy.some((g) => overlaps(b, g)));

  return { slots, toCreate, toDelete, kept: existing.size, bookings, conflicts };
}

module.exports = { planPublish };
