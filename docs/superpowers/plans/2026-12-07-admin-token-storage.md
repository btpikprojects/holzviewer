# Admin Token Storage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the GitHub import token permanently in `library/admin-token.json`, encrypted with a separate admin passphrase, and never expose the token or passphrase in plaintext.

**Architecture:** A new crypto module turns `{token, passphrase}` into a versioned AES-GCM record and back. A small IndexedDB store caches only the non-extractable `CryptoKey` for this browser. The import dialog fetches the record, decrypts it into memory (never the DOM), and can save a new record as one small commit through the existing GitHub client.

**Tech Stack:** Browser Web Crypto (PBKDF2-SHA256 / AES-GCM-256), IndexedDB, existing GitHub Git Data API client, Node `node:test`, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-07-admin-token-storage-design.md`

## Global Constraints

- Never write the real token or admin passphrase into the repository, a commit, the DOM, `localStorage`, `sessionStorage`, the URL, logs or test files. Tests use synthetic values only.
- Record format: `{version:1, kdf:"PBKDF2-SHA256", iterations:600000, salt, iv, data}`, AES-GCM-256, AAD `library-admin-token-v1`, salt 16 random bytes, IV 12 random bytes, all base64.
- Admin passphrase minimum: 12 characters. Never store the passphrase itself.
- File path: `library/admin-token.json`.
- Do not change the library password, the library KDF or existing project encryption.
- Keep `btpikprojects/holzviewer` and `LorenzoDrake/holzviewer-source` in sync.
- `npm test`, `npm run lint` and `npm run build:app` must stay clean.

## Review Focus

- Wrong passphrase on load: no token is loaded, the message is clear, and no GitHub request is made.
- Stale cached key after a new salt: the old key must not be used; the admin is prompted again.
- Missing or corrupted `admin-token.json`: no crash; first-time save stays available or a clear error is shown.
- Token pasted with `Bearer `, whitespace or zero-width characters: normalized before verification, saving and use.
- IndexedDB unavailable: loading and saving still work; only the convenience cache is skipped.

---

### Task 1: Encrypted token record

**Files:**
- Create: `src/library/import/admin-token.js`
- Test: `tests/unit/admin-token.test.mjs`

**Interfaces:**
- Produces:
  - `ADMIN_TOKEN_PATH = 'library/admin-token.json'`
  - `ADMIN_TOKEN_AAD = 'library-admin-token-v1'`
  - `ADMIN_TOKEN_ITERATIONS = 600000`
  - `MIN_ADMIN_PASSPHRASE_LENGTH = 12`
  - `createAdminTokenRecord({ token, passphrase, iterations, random }) -> Promise<{ record, key }>`
  - `readAdminTokenRecord(record, passphrase) -> Promise<{ token, key }>`
  - `decryptAdminTokenRecord(record, key) -> Promise<string>`
  - `isAdminTokenRecord(value) -> boolean`
  - `fetchAdminTokenRecord({ fetchImpl, cacheBust }) -> Promise<record|null>`

- [ ] **Step 1: Write the failing tests**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_TOKEN_AAD,
  MIN_ADMIN_PASSPHRASE_LENGTH,
  createAdminTokenRecord,
  decryptAdminTokenRecord,
  fetchAdminTokenRecord,
  isAdminTokenRecord,
  readAdminTokenRecord,
} from '../../src/library/import/admin-token.js';

const PASSPHRASE = 'correct horse battery staple';
const TOKEN = 'github_pat_synthetic_token';

test('round-trips the token and never serializes it', async () => {
  const { record, key } = await createAdminTokenRecord({ token: TOKEN, passphrase: PASSPHRASE });
  const text = JSON.stringify(record);
  assert.equal(isAdminTokenRecord(record), true);
  assert.equal(text.includes(TOKEN), false);
  assert.equal(text.includes(PASSPHRASE), false);
  assert.equal(record.iterations, 600000);
  const read = await readAdminTokenRecord(record, PASSPHRASE);
  assert.equal(read.token, TOKEN);
  assert.equal(await decryptAdminTokenRecord(record, key), TOKEN);
});

test('rejects a short passphrase and an empty token', async () => {
  await assert.rejects(createAdminTokenRecord({ token: TOKEN, passphrase: 'short' }));
  await assert.rejects(createAdminTokenRecord({ token: '', passphrase: PASSPHRASE }));
  assert.equal(MIN_ADMIN_PASSPHRASE_LENGTH, 12);
});

test('a wrong passphrase and a wrong AAD fail', async () => {
  const { record } = await createAdminTokenRecord({ token: TOKEN, passphrase: PASSPHRASE });
  await assert.rejects(readAdminTokenRecord(record, 'wrong passphrase value'));
  const { key } = await createAdminTokenRecord({ token: TOKEN, passphrase: PASSPHRASE });
  const tampered = { ...record, data: record.data.slice(0, -4) + 'AAAA' };
  await assert.rejects(decryptAdminTokenRecord(tampered, key));
  assert.equal(ADMIN_TOKEN_AAD, 'library-admin-token-v1');
});

test('isAdminTokenRecord rejects malformed records', () => {
  assert.equal(isAdminTokenRecord(null), false);
  assert.equal(isAdminTokenRecord({ version: 2 }), false);
  assert.equal(isAdminTokenRecord({ version: 1, kdf: 'PBKDF2-SHA256', iterations: 1, salt: '', iv: '', data: '' }), false);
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/unit/admin-token.test.mjs`
Expected: FAIL with "Cannot find module .../admin-token.js".

- [ ] **Step 3: Implement `src/library/import/admin-token.js`**

Use `randomBytes`, `toBase64`, `textBytes`, `deriveKey`, `encryptJson`, `decryptJson` from `../../security/crypto.js`. `createAdminTokenRecord` generates a 16-byte salt, derives with the given iterations (default 600000), encrypts `{ token }` with the AAD, and returns the record plus the derived key. `readAdminTokenRecord` validates the record, derives with `record.salt/iterations`, and calls `decryptAdminTokenRecord`. Reject a passphrase shorter than 12 or a token that is empty after `trim()`. `isAdminTokenRecord` requires `version === 1`, `kdf === 'PBKDF2-SHA256'`, a positive integer `iterations`, and non-empty `salt`, `iv`, `data` strings. `fetchAdminTokenRecord` fetches `${ADMIN_TOKEN_PATH}?ts=${cacheBust}` with `{ cache: 'no-store' }`; 404 returns null; any other non-ok status throws an `Error` with `status` attached.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/unit/admin-token.test.mjs`
Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/library/import/admin-token.js tests/unit/admin-token.test.mjs
git commit -m "feat: add encrypted admin token record"
```

---

### Task 2: One-file commit helper

**Files:**
- Modify: `src/library/import/github-api.js`
- Test: `tests/unit/github-api.test.mjs`

**Interfaces:**
- Produces: `client.commitFile(path, base64, message) -> Promise<commitSha>`; retries the whole blob/tree/commit/ref sequence on `REF_CONFLICT` up to 3 attempts, reusing nothing between attempts.

- [ ] **Step 1: Write the failing test**

Add a test that returns a sequence: `GET ref`, `GET commit`, `POST blob`, `POST tree`, `POST commit`, `PATCH ref` (409), then the same five again, then `PATCH ref` (200). Assert `commitFile('library/admin-token.json', 'AAAA', 'Store encrypted import token')` resolves to the second commit sha, that the second commit body has `parents: [secondBase]`, and that the tree entry is the file path.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/unit/github-api.test.mjs`
Expected: FAIL with "client.commitFile is not a function".

- [ ] **Step 3: Implement `commitFile` in `github-api.js`**

```js
async function commitFile(path, base64, message) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const base = await getBase();
    const sha = await createBlob(base64);
    const tree = await createTree(base.treeSha, [{ path, sha }]);
    const commit = await createCommit({ message, tree, parents: [base.commitSha] });
    try {
      await updateRef(commit);
      return commit;
    } catch (error) {
      if (error?.code === 'REF_CONFLICT' && attempt < 3) continue;
      throw error;
    }
  }
  throw new LibraryImportError('REF_CONFLICT', 'The branch changed while the token was being saved.');
}
```

Expose `commitFile` in the returned client object.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/unit/github-api.test.mjs`
Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/library/import/github-api.js tests/unit/github-api.test.mjs
git commit -m "feat: add one-file GitHub commit helper"
```

---

### Task 3: Load a saved token after unlock

**Files:**
- Create: `src/library/import/admin-token-store.js`
- Modify: `src/library/import/import-ui.js`
- Test: `tests/import.spec.js`

**Interfaces:**
- `admin-token-store.js` consumes `KEYS`, `idbGet`, `idbPut`, `idbDelete` and produces:
  - `loadCachedAdminTokenKey(salt) -> Promise<CryptoKey|null>`
  - `saveCachedAdminTokenKey(key, salt) -> Promise<void>`
  - `clearCachedAdminTokenKey() -> Promise<void>`
- `import-ui.js` internally gains `savedToken`, `tokenRecord`, `tokenRun`, `currentToken()`, `loadSavedToken()` and the elements `passphrase`, `remember`, `loadSaved`.
- Test helper: `test.describe('admin saved token', ...)` uses `createAdminTokenRecord` in Node and routes `library/admin-token.json*`.

- [ ] **Step 1: Write the failing Playwright tests**

Add to `tests/import.spec.js`:

```js
import { createAdminTokenRecord } from '../src/library/import/admin-token.js';

const ADMIN_PASSPHRASE = 'saved token test passphrase';

async function routeSavedToken(page, record) {
  await page.route(/\/library\/admin-token\.json(\?.*)?$/, (route) => route.fulfill({
    status: 200,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify(record),
  }));
}
```

Test 1: open the dialog, assert `#importPassphrase` and `#btnImportTokenLoad` exist, enter `ADMIN_PASSPHRASE`, click load, expect `#importTokenStatus` to contain "Saved token loaded", assert `#importToken` still has value `''`, then click `#importTokenCheck` with the mocked verify route and expect the `Authorization` header to be `Bearer ${TEST_TOKEN}`. Test 2: enter `wrong passphrase value`, click load, expect "Wrong admin passphrase" and no `api.github.com` request. Test 3: after a cached key is stored, reopen the dialog and expect the token to load without entering the passphrase. Store the key from the page: import `/src/security/crypto.js` and `/src/library/import/admin-token-store.js`, derive the key from `ADMIN_PASSPHRASE` and the record's salt/iterations, then call `saveCachedAdminTokenKey(key, record.salt)`. Test 4: cache a key for a different salt, open the dialog, and expect the passphrase prompt instead of a load. Test 5: route `admin-token.json` as 404, open the dialog, and expect no error status and an enabled save flow (first-time mode). Test 6: set `globalThis.indexedDB` to `undefined` before opening the dialog, then load with the passphrase and expect the token to load; only the cache is skipped.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx playwright test tests/import.spec.js -g "saved token"`
Expected: FAIL; the passphrase field and load button do not exist.

- [ ] **Step 3: Implement the store and the load flow**

`admin-token-store.js` stores `{ key, salt }` under `KEYS`/`'adminTokenKey'`; `loadCachedAdminTokenKey` returns the key only when the stored salt matches. Wrap every IDB call so a failure returns null / is swallowed, matching the "IndexedDB unavailable" review focus.

In `import-ui.js`:
- Add `savedToken = ''` and `tokenRecord = null`; `currentToken()` returns `normalizeGitHubToken(elements.token.value) || savedToken`.
- `checkToken` and `startImport` use `currentToken()`.
- `openImportDialog` calls `void loadSavedToken()` after showing the dialog.
- `loadSavedToken` starts with `const run = ++tokenRun;` and returns early whenever `run !== tokenRun`, so a slow fetch cannot touch a closed or reopened dialog. It fetches the record; on 404 it sets `tokenRecord = null`, leaves `savedToken` empty, enables first-time save and returns without an error. With a record, set `tokenRecord = record`, use the cached key when the salt matches, otherwise `readAdminTokenRecord` with the passphrase. On success set `savedToken` and the status "Saved token loaded."; on failure set "Wrong admin passphrase or the saved token is damaged." and clear the cache. Never assign `savedToken` to an input.
- `clearToken` increments `tokenRun`, empties `savedToken` and `tokenRecord`, the token input and the passphrase input; it does not delete the cached key.
- Add `buildPassphraseRow()` with `#importPassphrase` (`type=password`, `autocomplete=off`), `#importRemember` (checked), `#btnImportTokenLoad` (hidden until a record exists) and a short hint: "The saved token is encrypted with this passphrase. It is never stored."

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx playwright test tests/import.spec.js -g "saved token"`
Expected: PASS.

- [ ] **Step 5: Run the full unit and import suites**

Run: `npm test` and `npx playwright test tests/import.spec.js`
Expected: PASS; no existing test regresses.

- [ ] **Step 6: Commit**

```bash
git add src/library/import/admin-token-store.js src/library/import/import-ui.js tests/import.spec.js
git commit -m "feat: load the encrypted token after library unlock"
```

---

### Task 4: Save, replace and forget the token

**Files:**
- Modify: `src/library/import/import-ui.js`
- Modify: `README.md`
- Test: `tests/import.spec.js`

**Interfaces:**
- `import-ui.js` produces `saveAdminToken()` and `forgetSavedToken()` and the elements `saveToken`, `forgetToken`, `passphraseConfirm`.
- The test route for `library/admin-token.json` is extended to serve the record written by the last commit, so a reload can load it.

- [ ] **Step 1: Write the failing Playwright tests**

Test 1 "saves only ciphertext and reloads it": unlock the synthetic library, open the dialog, fill `#importToken` with `Bearer ${TEST_TOKEN}` (a prefix that must be normalized away), fill `#importPassphrase` and `#importPassphraseConfirm` with `ADMIN_PASSPHRASE`, click `#btnImportTokenSave`, expect "Token saved to the repository." Assert `github.treePaths` contains `library/admin-token.json`; decode the blob for that path from `github.blobs` and assert it contains neither `TEST_TOKEN` nor `ADMIN_PASSPHRASE`, and that `JSON.parse` yields a valid record. Import `readAdminTokenRecord` from `src/library/import/admin-token.js` in the test and assert the decrypted token is exactly `TEST_TOKEN` (the `Bearer ` prefix was normalized). Assert the token input is now empty and the DOM, `localStorage`, `sessionStorage`, URL and IndexedDB contain no `TEST_TOKEN`.

Test 2 "a wrong passphrase refuses to overwrite": with an existing record, enter a different passphrase, fill a token, click save, expect an error and expect no new `library/admin-token.json` tree entry.

Test 3 "reload auto-loads with the cached key": after Test 1's save, reload, open the dialog via the module API, and expect "Saved token loaded" without typing the passphrase.

Test 4 "forget removes the browser key": click `#btnImportTokenForget`, expect the status to say forgotten, reopen the dialog and expect the passphrase prompt instead of an auto-load.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx playwright test tests/import.spec.js -g "saves only ciphertext|refuses to overwrite|reload auto-loads|forget removes"`
Expected: FAIL; the save/forget buttons do not exist.

- [ ] **Step 3: Implement save and forget**

`saveAdminToken`:
1. Require a typed token from `#importToken` and normalize it.
2. Require a passphrase of at least `MIN_ADMIN_PASSPHRASE_LENGTH`.
3. If a record exists, `readAdminTokenRecord(record, passphrase)` must succeed, otherwise show "The passphrase does not match the saved token." and stop. If no record exists, require `#importPassphraseConfirm` to equal the passphrase.
4. `createGitHubImportClient({ token: typed }).verify()`.
5. `createAdminTokenRecord({ token: typed, passphrase })`.
6. `api.commitFile(ADMIN_TOKEN_PATH, toBase64(textBytes(JSON.stringify(record, null, 2))), 'Store encrypted import token')`.
7. Set `tokenRecord`, `savedToken = typed`, clear the token and passphrase inputs.
8. If `#importRemember` is checked, `saveCachedAdminTokenKey(key, record.salt)`, otherwise `clearCachedAdminTokenKey()`.
9. Status "Token saved to the repository."

`forgetSavedToken` clears `savedToken`, calls `clearCachedAdminTokenKey()`, and sets "Saved token forgotten on this browser. The encrypted copy stays in the repository."

Update the README token paragraph: the token is now stored encrypted in `library/admin-token.json` under a separate admin passphrase; the passphrase is never stored; `Forget` removes only the browser cache; the ciphertext is public, so the passphrase must be long and must differ from the library password.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx playwright test tests/import.spec.js -g "saves only ciphertext|refuses to overwrite|reload auto-loads|forget removes"`
Expected: PASS.

- [ ] **Step 5: Run the full verification**

Run: `npm test`, `npm run lint`, `npm run build:app`, and `npx playwright test tests/import.spec.js`.
Expected: all PASS, lint 0 errors.

- [ ] **Step 6: Commit**

```bash
git add src/library/import/import-ui.js README.md tests/import.spec.js
git commit -m "feat: save the token encrypted in the repository"
```

---

## Deployment (after the tasks)

1. Merge `feature/library-import` into `main` locally and push to `btpikprojects/holzviewer`; push the same commits to `LorenzoDrake/holzviewer-source`.
2. Wait for GitHub Pages: `gh api repos/btpikprojects/holzviewer/pages/builds/latest --jq '.status'` until `built`.
3. The admin opens `https://btpikprojects.github.io/holzviewer/?admin=1`, unlocks the library, pastes the token once, enters the admin passphrase once, and clicks **Save encrypted token**. The real token and passphrase never enter a file, a tool call or the chat again.
4. Verify the save commit: `gh api repos/btpikprojects/holzviewer/contents/library/admin-token.json --jq '.content' | base64 -d` must contain only `version/kdf/iterations/salt/iv/data`, with no `github_pat_` and no passphrase.
5. Run the first real import and confirm the card appears after Pages rebuilds.
