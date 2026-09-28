const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { validateBookingInput, isSlotAvailable } = require('../src/bookings/validate');
const { encrypt, decrypt } = require('../src/storage/encryption');

const slot = { start: '2026-09-29T07:30:00.000Z', end: '2026-09-29T08:30:00.000Z' };

test('geldige invoer wordt geaccepteerd en genormaliseerd', () => {
  const r = validateBookingInput({ ...slot, name: '  Jan   de Vries ', email: ' Jan@Example.NL ' });
  assert.equal(r.ok, true);
  assert.equal(r.value.name, 'Jan de Vries');
  assert.equal(r.value.email, 'jan@example.nl');
});

test('ontbrekende of foute velden geven per veld een melding', () => {
  const r = validateBookingInput({ start: 'x', end: 'y', name: 'J', email: 'geen-mail' });
  assert.equal(r.ok, false);
  assert.ok(r.errors.name && r.errors.email && r.errors.slot);
});

test('honeypot-veld markeert bots', () => {
  const r = validateBookingInput({ ...slot, name: 'Jan', email: 'jan@example.nl', website: 'spam' });
  assert.equal(r.isBot, true);
});

test('alleen een exact actueel vrij blok is boekbaar', () => {
  const slots = [{ start: new Date(slot.start), end: new Date(slot.end) }];
  assert.equal(isSlotAvailable(slots, new Date(slot.start), new Date(slot.end)), true);
  assert.equal(isSlotAvailable(slots, new Date('2026-09-29T07:45:00Z'), new Date('2026-09-29T08:45:00Z')), false);
});

test('tokens worden versleuteld en correct ontsleuteld', () => {
  const key = crypto.randomBytes(32);
  const secret = JSON.stringify({ refresh_token: 'geheim' });
  const enc = encrypt(secret, key);
  assert.ok(enc.startsWith('enc:v1:') && !enc.includes('geheim'));
  assert.equal(decrypt(enc, key), secret);
  assert.throws(() => decrypt(enc, crypto.randomBytes(32)));
});
