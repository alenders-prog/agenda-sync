const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.TOKEN_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
process.env.ALLOWED_EMAILS = 'richardkoolmees@zorgzaamscheiden.nl';
process.env.ADMIN_EMAILS = 'mariska.noordam@hotmail.com, Alenders@dalstein.nl';

const { encrypt, decrypt } = require('../src/storage/encryption');
const { createState, readState } = require('../src/auth/oauthState');
const { roleFor } = require('../src/auth/requireUser');

test('tokens worden versleuteld en alleen met de juiste sleutel ontsleuteld', () => {
  const secret = JSON.stringify({ refresh_token: 'geheim' });
  const enc = encrypt(secret);
  assert.ok(enc.startsWith('enc:v1:') && !enc.includes('geheim'));
  assert.equal(decrypt(enc), secret);
  assert.throws(() => decrypt(enc, crypto.randomBytes(32)));
});

test('OAuth-state: geldig, verlopen en vervalst', () => {
  const now = Date.now();
  const state = createState('alenders@dalstein.nl', now);
  assert.equal(readState(state, now + 1000), 'alenders@dalstein.nl');
  assert.equal(readState(state, now + 11 * 60 * 1000), null);
  assert.equal(readState(state.slice(0, -4) + 'AAAA', now), null);
  assert.equal(readState('onzin', now), null);
});

test('rollen: beheerder, gebruiker, geen toegang (hoofdletterongevoelig)', () => {
  assert.equal(roleFor('alenders@dalstein.nl'), 'admin');
  assert.equal(roleFor('richardkoolmees@zorgzaamscheiden.nl'), 'user');
  assert.equal(roleFor('iemand@anders.nl'), null);
});
