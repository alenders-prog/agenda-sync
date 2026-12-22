const test = require('node:test');
const assert = require('node:assert/strict');
const { authorized } = require('../src/routes/keepalive');

test('keepalive: alleen met de juiste sleutel', () => {
  assert.equal(authorized('Bearer geheim', 'geheim'), true);
  assert.equal(authorized('Bearer geheim', 'geheim\n'), true);
  assert.equal(authorized('Bearer fout', 'geheim'), false);
  assert.equal(authorized(undefined, 'geheim'), false);
  assert.equal(authorized('Bearer ', ''), false);
  assert.equal(authorized('Bearer geheim', undefined), false);
});
