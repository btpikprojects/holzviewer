import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProjectLink,
  buildViewLink,
  decodeViewToken,
  encodeViewToken,
  parseViewHash,
  readProjectLink,
} from '../../src/core/share-link.js';
import { randomBytes } from '../../src/security/crypto.js';

test('buildProjectLink adds and replaces the project parameter', () => {
  assert.equal(
    buildProjectLink('https://example.test/holzviewer/', 'imported-123'),
    'https://example.test/holzviewer/?project=imported-123',
  );
  assert.equal(
    buildProjectLink('https://example.test/holzviewer/?project=old&debug=1#frag', 'new id'),
    'https://example.test/holzviewer/?project=new+id&debug=1',
  );
});

test('buildProjectLink removes the parameter for empty ids', () => {
  assert.equal(
    buildProjectLink('https://example.test/holzviewer/?project=old&debug=1', ''),
    'https://example.test/holzviewer/?debug=1',
  );
  assert.equal(
    buildProjectLink('https://example.test/holzviewer/?debug=1', null),
    'https://example.test/holzviewer/?debug=1',
  );
});

test('readProjectLink parses and trims the project id', () => {
  assert.equal(readProjectLink('?project=%20abc-1%20'), 'abc-1');
  assert.equal(readProjectLink('?debug&project=id'), 'id');
  assert.equal(readProjectLink('?debug'), null);
  assert.equal(readProjectLink('?project='), null);
  assert.equal(readProjectLink(''), null);
});

test('buildViewLink adds the project and a view token in the fragment', () => {
  const token = 'A'.repeat(43);
  assert.equal(
    buildViewLink('https://example.test/holzviewer/?project=old&debug=1#view=old', 'new id', token),
    `https://example.test/holzviewer/?project=new+id&debug=1#view=${token}`,
  );
  assert.equal(
    buildViewLink('https://example.test/holzviewer/?project=id', 'id', ''),
    'https://example.test/holzviewer/?project=id',
  );
});

test('view tokens round-trip raw 32-byte keys and reject malformed ones', () => {
  const raw = randomBytes(32);
  const token = encodeViewToken(raw);
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(decodeViewToken(token), raw);
  assert.equal(decodeViewToken('short'), null);
  assert.equal(decodeViewToken(''), null);
  assert.throws(() => encodeViewToken(randomBytes(16)));
});

test('parseViewHash returns the key only when the fragment has a valid view token', () => {
  const raw = randomBytes(32);
  const token = encodeViewToken(raw);
  const parsed = parseViewHash(`#view=${token}`);
  assert.equal(parsed.token, token);
  assert.deepEqual(parsed.bytes, raw);
  assert.deepEqual(parseViewHash('#view=bad'), { token: '', bytes: null });
  assert.deepEqual(parseViewHash('#view='), { token: '', bytes: null });
  assert.equal(parseViewHash('#other=1'), null);
  assert.equal(parseViewHash(''), null);
  const withExtra = parseViewHash(`#view=${token}&debug=1`);
  assert.equal(withExtra.token, token);
  assert.deepEqual(withExtra.bytes, raw);
});
