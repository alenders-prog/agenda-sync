// Versleuteling van tokens met AES-256-GCM. De sleutel staat in .env
// (TOKEN_ENCRYPTION_KEY, 32 bytes base64) en nooit in de database.

const crypto = require('node:crypto');

const PREFIX = 'enc:v1:';

function getKey() {
  const raw = process.env.TOKEN_ENCRYPTION_KEY;
  if (!raw) return null;
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32) throw new Error('TOKEN_ENCRYPTION_KEY moet 32 bytes (base64) zijn.');
  return key;
}

function encrypt(plaintext, key = getKey()) {
  if (!key) throw new Error('TOKEN_ENCRYPTION_KEY ontbreekt in .env.');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

function decrypt(payload, key = getKey()) {
  if (!payload.startsWith(PREFIX)) throw new Error('Onbekend formaat van versleutelde gegevens.');
  if (!key) throw new Error('TOKEN_ENCRYPTION_KEY ontbreekt in .env.');
  const buf = Buffer.from(payload.slice(PREFIX.length), 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12));
  decipher.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8');
}

module.exports = { encrypt, decrypt, getKey };
