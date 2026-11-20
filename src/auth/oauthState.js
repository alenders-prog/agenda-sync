// Ondertekende, versleutelde "state" voor de Google-koppeling. Werkt zonder
// serversessie (ook serverless) en bindt de koppeling aan de beheerder die hem startte.

const crypto = require('node:crypto');
const { encrypt, decrypt } = require('../storage/encryption');

const TTL_MS = 10 * 60 * 1000;

function createState(email, now = Date.now()) {
  const payload = { email, exp: now + TTL_MS, nonce: crypto.randomBytes(8).toString('hex') };
  return Buffer.from(encrypt(JSON.stringify(payload))).toString('base64url');
}

/** Geeft het e-mailadres van de beheerder terug, of null bij een ongeldige/verlopen state. */
function readState(state, now = Date.now()) {
  try {
    const payload = JSON.parse(decrypt(Buffer.from(String(state), 'base64url').toString()));
    return payload.exp > now ? payload.email : null;
  } catch {
    return null;
  }
}

module.exports = { createState, readState };
