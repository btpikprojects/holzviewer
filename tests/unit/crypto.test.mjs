import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptJson,
  deriveKey,
  encryptJson,
  randomBytes,
  toBase64,
  verifyKey,
} from '../../src/security/crypto.js';

function config() {
  return { salt: toBase64(randomBytes(16)), iterations: 1000 };
}

test('catalog round-trips with the same key', async () => {
  const settings = config();
  const key = await deriveKey('correct horse battery staple', settings);
  const payload = { version: 3, projects: [{ name: 'Project B' }] };
  const { iv, data } = await encryptJson(key, payload, 'library-catalog-v3');
  assert.deepEqual(await decryptJson(key, iv, data, 'library-catalog-v3'), payload);
});

test('wrong password fails verification', async () => {
  const settings = config();
  const key = await deriveKey('right', settings);
  const wrong = await deriveKey('wrong', settings);
  const check = await encryptJson(key, { ok: true }, 'library-check');
  assert.equal(await verifyKey(wrong, { ...settings, check: { iv: check.iv, data: toBase64(check.data) } }), false);
});
