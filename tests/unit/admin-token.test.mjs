import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_TOKEN_AAD,
  ADMIN_TOKEN_PATH,
  AUTO_TOKEN_AAD,
  MIN_ADMIN_PASSPHRASE_LENGTH,
  createAdminTokenRecord,
  decryptAdminTokenRecord,
  decryptAutoAdminToken,
  fetchAdminTokenRecord,
  isAdminTokenRecord,
  readAdminTokenRecord,
} from '../../src/library/import/admin-token.js';

const PASSPHRASE = 'correct horse battery staple';
const TOKEN = 'github_pat_synthetic_token';

async function newLibraryKey() {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

test('round-trips both copies and never serializes the token', async () => {
  const libraryKey = await newLibraryKey();
  const { record, key } = await createAdminTokenRecord({
    token: TOKEN,
    passphrase: PASSPHRASE,
    libraryKey,
  });
  const text = JSON.stringify(record);

  assert.equal(isAdminTokenRecord(record), true);
  assert.equal(record.version, 2);
  assert.ok(record.auto);
  assert.equal(text.includes(TOKEN), false);
  assert.equal(text.includes(PASSPHRASE), false);
  assert.equal(record.iterations, 600000);
  assert.equal(record.kdf, 'PBKDF2-SHA256');

  const read = await readAdminTokenRecord(record, PASSPHRASE);
  assert.equal(read.token, TOKEN);
  assert.equal(await decryptAdminTokenRecord(record, key), TOKEN);
  assert.equal(await decryptAutoAdminToken(record, libraryKey), TOKEN);
});

test('rejects a short passphrase, an empty token and a missing library key', async () => {
  const libraryKey = await newLibraryKey();
  await assert.rejects(createAdminTokenRecord({ token: TOKEN, passphrase: 'short', libraryKey }));
  await assert.rejects(createAdminTokenRecord({ token: '   ', passphrase: PASSPHRASE, libraryKey }));
  await assert.rejects(createAdminTokenRecord({ token: TOKEN, passphrase: PASSPHRASE }));
  assert.equal(MIN_ADMIN_PASSPHRASE_LENGTH, 12);
});

test('a wrong passphrase, wrong library key and tampered copies fail', async () => {
  const libraryKey = await newLibraryKey();
  const otherLibraryKey = await newLibraryKey();
  const { record } = await createAdminTokenRecord({
    token: TOKEN,
    passphrase: PASSPHRASE,
    libraryKey,
  });

  await assert.rejects(readAdminTokenRecord(record, 'wrong passphrase value'));
  await assert.rejects(decryptAutoAdminToken(record, otherLibraryKey));

  await assert.rejects(decryptAdminTokenRecord(
    { ...record, data: record.data.slice(0, -4) + 'AAAA' },
    await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
  ));
  await assert.rejects(decryptAutoAdminToken(
    { ...record, auto: { ...record.auto, data: record.auto.data.slice(0, -4) + 'AAAA' } },
    libraryKey,
  ));

  assert.equal(ADMIN_TOKEN_AAD, 'library-admin-token-v1');
  assert.equal(AUTO_TOKEN_AAD, 'library-admin-token-auto-v1');
  assert.equal(ADMIN_TOKEN_PATH, 'library/admin-token.json');
});

test('a version 1 record without the auto copy stays readable', async () => {
  const libraryKey = await newLibraryKey();
  const { record } = await createAdminTokenRecord({
    token: TOKEN,
    passphrase: PASSPHRASE,
    libraryKey,
  });
  const { auto, ...admin } = record;
  const legacy = { ...admin, version: 1 };

  assert.equal(isAdminTokenRecord(legacy), true);
  assert.equal((await readAdminTokenRecord(legacy, PASSPHRASE)).token, TOKEN);
  await assert.rejects(decryptAutoAdminToken(legacy, libraryKey));
});

test('isAdminTokenRecord rejects malformed records', async () => {
  assert.equal(isAdminTokenRecord(null), false);
  assert.equal(isAdminTokenRecord({ version: 3 }), false);
  assert.equal(isAdminTokenRecord({
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: 1,
    salt: '',
    iv: '',
    data: '',
  }), false);

  const libraryKey = await newLibraryKey();
  const { record } = await createAdminTokenRecord({
    token: TOKEN,
    passphrase: PASSPHRASE,
    libraryKey,
  });
  assert.equal(isAdminTokenRecord(record), true);
  assert.equal(isAdminTokenRecord({ ...record, salt: 'AAAA' }), false);
  assert.equal(isAdminTokenRecord({ ...record, iv: 'AAAA' }), false);
  assert.equal(isAdminTokenRecord({ ...record, data: 'not base64!' }), false);
  assert.equal(isAdminTokenRecord({ ...record, auto: undefined }), false);
  assert.equal(isAdminTokenRecord({ ...record, auto: { ...record.auto, iv: 'AAAA' } }), false);
  assert.equal(isAdminTokenRecord({ ...record, auto: { ...record.auto, data: '' } }), false);
});

test('fetchAdminTokenRecord returns null on 404 and parses a record', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (calls.length === 1) return { ok: false, status: 404, json: async () => null };
    return { ok: true, status: 200, json: async () => ({ version: 1 }) };
  };

  assert.equal(await fetchAdminTokenRecord({ fetchImpl, cacheBust: 7 }), null);
  assert.deepEqual(await fetchAdminTokenRecord({ fetchImpl, cacheBust: 8 }), { version: 1 });
  assert.match(calls[0].url, /library\/admin-token\.json\?ts=7/);
  assert.equal(calls[0].init.cache, 'no-store');
});

test('fetchAdminTokenRecord prefers raw GitHub on github.io', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200, json: async () => ({ version: 2 }) };
  };

  assert.deepEqual(
    await fetchAdminTokenRecord({ fetchImpl, cacheBust: 11, hostname: 'btpikprojects.github.io' }),
    { version: 2 },
  );
  assert.equal(
    calls[0].url,
    'https://raw.githubusercontent.com/btpikprojects/holzviewer/main/library/admin-token.json?ts=11',
  );
  assert.equal(calls[0].init.cache, 'no-store');
  assert.equal(calls.length, 1);
});

test('fetchAdminTokenRecord falls back to the Pages copy when raw fails', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (calls.length === 1) return { ok: false, status: 404, json: async () => null };
    if (calls.length === 2) return { ok: true, status: 200, json: async () => ({ version: 2 }) };
    return { ok: false, status: 404, json: async () => null };
  };

  assert.deepEqual(
    await fetchAdminTokenRecord({ fetchImpl, cacheBust: 12, hostname: 'btpikprojects.github.io' }),
    { version: 2 },
  );
  assert.match(calls[0], /^https:\/\/raw\.githubusercontent\.com\/btpikprojects\/holzviewer\/main\/library\/admin-token\.json\?ts=12$/);
  assert.match(calls[1], /^library\/admin-token\.json\?ts=12$/);

  assert.equal(
    await fetchAdminTokenRecord({ fetchImpl, cacheBust: 13, hostname: 'btpikprojects.github.io' }),
    null,
  );
  assert.equal(calls.length, 4);
  assert.match(calls[2], /^https:\/\/raw\.githubusercontent\.com\//);
  assert.match(calls[3], /^library\/admin-token\.json\?ts=13$/);
});
