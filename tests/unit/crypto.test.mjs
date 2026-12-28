import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptJson,
  deriveKey,
  encryptBytes,
  encryptJson,
  exportRawKey,
  importDecryptKey,
  randomBytes,
  textBytes,
  toBase64,
  verifyKey,
} from '../../src/security/crypto.js';

function config() {
  return { salt: toBase64(randomBytes(16)), iterations: 1000 };
}

test('catalog round-trips with the same key', async () => {
  const settings = config();
  const key = await deriveKey('correct horse battery staple', settings);
  const payload = { version: 3, projects: [{ name: 'project-b' }] };
  const { iv, data } = await encryptJson(key, payload, 'library-catalog-v3');
  assert.deepEqual(await decryptJson(key, iv, data, 'library-catalog-v3'), payload);
});

test('password verification accepts the right key and rejects the wrong one', async () => {
  const settings = config();
  const key = await deriveKey('right', settings);
  const wrong = await deriveKey('wrong', settings);
  const check = await encryptBytes(key, textBytes('holzviewer-check-v1'), 'library-check');
  const configWithCheck = { ...settings, check: { iv: check.iv, data: toBase64(check.data) } };
  assert.equal(await verifyKey(key, configWithCheck), true);
  assert.equal(await verifyKey(wrong, configWithCheck), false);
});

test('derived keys export to raw bytes and import as decrypt-only keys', async () => {
  const settings = config();
  const key = await deriveKey('export me', settings);
  assert.equal(key.extractable, true);

  const raw = await exportRawKey(key);
  assert.equal(raw.length, 32);

  const payload = { version: 3, projects: [{ id: 'project-a' }] };
  const { iv, data } = await encryptJson(key, payload, 'library-catalog-v3');
  const check = await encryptBytes(key, textBytes('holzviewer-check-v1'), 'library-check');
  const readOnly = await importDecryptKey(raw);
  assert.equal(readOnly.extractable, false);
  assert.deepEqual(Array.from(readOnly.usages), ['decrypt']);

  assert.deepEqual(await decryptJson(readOnly, iv, data, 'library-catalog-v3'), payload);
  assert.equal(
    await verifyKey(readOnly, { ...settings, check: { iv: check.iv, data: toBase64(check.data) } }),
    true,
  );
  await assert.rejects(encryptJson(readOnly, payload, 'library-catalog-v3'));
  await assert.rejects(importDecryptKey(new Uint8Array(16)));
});
