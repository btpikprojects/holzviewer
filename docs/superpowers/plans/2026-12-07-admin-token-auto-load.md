# Admin Token Auto-Load and Local Decryptor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the saved GitHub token work for every library user without a password, never show the plaintext on the site, and let the owner download only the admin-encrypted copy for decryption in a local program.

**Architecture:** `library/admin-token.json` version 2 stores two AES-GCM copies of the token: `data` under the admin passphrase (download/replace) and `auto` under the unlocked library key (imports). The site auto-decrypts `auto` into memory and never renders the plaintext. The admin passphrase unlocks only the ciphertext download; a local HTML tool decrypts that ciphertext with the same PBKDF2/AES-GCM parameters.

**Tech Stack:** Browser Web Crypto, existing library key, GitHub Git Data API client, Node `node:test`, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-07-admin-token-auto-load-design.md`

## Global Constraints

- The site never displays the plaintext token. `#importToken` is only for pasting a new token; it is cleared after save.
- The admin passphrase gates the ciphertext download and replacement, never the automatic import.
- No plaintext token or passphrase in the repo, commits, `localStorage`, `sessionStorage`, URL, logs, or IndexedDB. The only plaintext appears in the local decryptor page.
- Version 2 record: `{version:2, kdf:"PBKDF2-SHA256", iterations:600000, salt, iv, data, auto:{iv,data}}`; admin AAD `library-admin-token-v1`, auto AAD `library-admin-token-auto-v1`; salt 16 bytes, IVs 12 bytes.
- Version 1 records remain readable.
- Do not change the library password, library KDF, or existing project encryption.
- Keep `btpikprojects/holzviewer` and `LorenzoDrake/holzviewer-source` in sync.
- `npm test`, `npm run lint`, `npm run build:app` stay clean.

## Review Focus

- Auto-load works without the passphrase when the library key matches; the input stays empty.
- A wrong library key falls back to the passphrase, not to a wrong token.
- The download returns only the admin copy and never the plaintext; a wrong passphrase returns nothing.
- Saving writes both copies atomically in one commit and requires the library key.
- The local decryptor rejects a wrong password and never touches the network.

---

### Task 1: Version 2 record with two copies

**Files:**
- Modify: `src/library/import/admin-token.js`
- Test: `tests/unit/admin-token.test.mjs`

**Interfaces:**
- Produces: `AUTO_TOKEN_AAD = 'library-admin-token-auto-v1'`
- Changes: `createAdminTokenRecord({token, passphrase, libraryKey, iterations, random}) -> Promise<{record, key}>`; requires a library key with `encrypt` usage.
- Produces: `decryptAutoAdminToken(record, libraryKey) -> Promise<string>`
- Changes: `isAdminTokenRecord(value)` accepts version 1 (no `auto`) and version 2 (requires `auto` with a 12-byte IV and non-empty data); admin salt must decode to 16 bytes, admin IV to 12.
- `readAdminTokenRecord` and `decryptAdminTokenRecord` keep working for both versions.

- [ ] **Step 1: Write failing tests**

Add to `tests/unit/admin-token.test.mjs`:
- round-trip with a library key: both copies decrypt; JSON has no token/passphrase; `record.version === 2`, `record.auto` exists.
- wrong library key and wrong passphrase fail independently.
- v1 compatibility: take the v2 record, delete `auto`, set `version: 1`, and `readAdminTokenRecord` still returns the token.
- `isAdminTokenRecord` rejects a v2 record without `auto`, an auto IV of the wrong length, and a missing auto data.
- `createAdminTokenRecord` rejects a missing library key.

Use a synthetic library key: `deriveKey('library test password', {salt: toBase64(new Uint8Array(16)), iterations: 1000})`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/unit/admin-token.test.mjs`
Expected: FAIL — `decryptAutoAdminToken` is not exported, and v2 assertions fail.

- [ ] **Step 3: Implement**

In `admin-token.js`:
- Add `AUTO_TOKEN_AAD`.
- In `createAdminTokenRecord`, require `libraryKey` and encrypt the normalized token with `encryptJson(libraryKey, {token}, AUTO_TOKEN_AAD)`; add `auto: {iv, data}`.
- Add `decryptAutoAdminToken` that validates the record, decrypts `record.auto`, and returns the trimmed token.
- Extend `isAdminTokenRecord` with the version/auto rules and base64 length checks.
- Keep the admin copy format and AAD unchanged.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/unit/admin-token.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/library/import/admin-token.js tests/unit/admin-token.test.mjs
git commit -m "feat: store the token under the library key as well"
```

---

### Task 2: Auto-load with the library key

**Files:**
- Modify: `src/library/import/import-ui.js`
- Delete: `src/library/import/admin-token-store.js`, `tests/unit/admin-token-store.test.mjs`
- Test: `tests/import.spec.js`

**Interfaces:**
- `loadSavedToken()` uses `options.getKey()` and `decryptAutoAdminToken` for v2 records; v1 or a missing key falls back to the passphrase and the `#btnImportTokenLoad` button.
- Removes `savedToken`-to-input writes, the `#importRemember` checkbox, and all `admin-token-store` imports.
- `clearToken()` and `resetImportState()` no longer touch `remember`.

- [ ] **Step 1: Write failing tests**

In `tests/import.spec.js`:
- Make `installSyntheticLibrary` use a fixed salt `TEST_LIBRARY_SALT = 'AAAAAAAAAAAAAAAAAAAAAA=='`, so Node and the page derive the same key.
- Add `test('loads automatically with the library key and no passphrase')`: create a v2 record in Node with a key derived from `TEST_PASSWORD` + `TEST_LIBRARY_SALT`; route it; unlock the synthetic library; open Import; expect "Saved token loaded" and `#importToken` empty; click Check and expect the Authorization header to be the token.
- Add `test('falls back to the passphrase when the library key does not match')`: route a v2 record created with a different library key; open the dialog via the module API with no key; enter the passphrase; load; expect the token.
- Adapt the existing saved-token tests: remove the cached-admin-key tests; keep the v1 passphrase load, wrong passphrase, missing file, save, reload, unload, damaged, and slow-load tests.
- Update `openImportDialog` and helpers to not depend on `?admin=1` (Task 5), but keep `?admin=1` working.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/import.spec.js -g "loads automatically|falls back"`

- [ ] **Step 3: Implement**

In `import-ui.js`:
- Import `decryptAutoAdminToken`.
- `loadSavedToken`: after fetching, if `record.version === 2 && record.auto` and `options.getKey()`, decrypt the auto copy. On success set `savedToken`, hide the load button, show "Saved token loaded."; on failure clear `savedToken`, show "The token could not be decrypted with this library key. Enter the admin passphrase.", and show the load button. If no key or v1, use the passphrase flow.
- Remove the `remember` element, the checkbox builder, the handler, and the `admin-token-store` imports/calls.
- Delete `admin-token-store.js` and its unit test.

- [ ] **Step 4: Run the tests and the unit suite**

Run: `npx playwright test ... -g "saved token"` and `npm test`.
Expected: PASS; the removed cache tests are gone.

- [ ] **Step 5: Commit**

```bash
git add src/library/import/import-ui.js tests/import.spec.js
git rm src/library/import/admin-token-store.js tests/unit/admin-token-store.test.mjs
git commit -m "feat: auto-load the token with the library key"
```

---

### Task 3: Download only the encrypted admin copy

**Files:**
- Modify: `src/library/import/import-ui.js`
- Modify: `styles/library.css`
- Test: `tests/import.spec.js`

**Interfaces:**
- Adds `#btnImportTokenDownload`, `#importTokenCipher` (readonly textarea), `#btnImportTokenSaveCipher` (download).
- `downloadEncryptedToken()` verifies the passphrase with `readAdminTokenRecord`, then renders/downloads `{version, kdf, iterations, salt, iv, data}`; never the plaintext.
- Clears the cipher field on close/reset/save.

- [ ] **Step 1: Write failing tests**

- Add `test('downloads only the admin ciphertext after the passphrase')`: save a v2 record; click Download with `saved token test passphrase`; expect the cipher textarea to contain `version`/`salt`/`iv`/`data`, not `TEST_TOKEN`, not `auto`; parse it and `readAdminTokenRecord` in Node with the passphrase returns the token.
- Add `test('a wrong passphrase does not produce ciphertext')`: click Download with a wrong passphrase; expect an error and an empty/hidden cipher field.
- Assert the dialog never contains `TEST_TOKEN` before/after the download.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx playwright test ... -g "downloads only|wrong passphrase does not produce"`.

- [ ] **Step 3: Implement**

- Add the button and the hidden cipher block (textarea + download button) in `buildPassphraseRow`.
- `downloadEncryptedToken`: require `tokenRecord`; require the passphrase; `readAdminTokenRecord` to verify; build the admin-only JSON; set the textarea; show the block; clear the passphrase; status "Encrypted token ready. Download it and decrypt it with the local program."
- The file download uses a Blob and `admin-token-encrypted.json`; revoke the URL.
- Style the cipher block with the existing `.import-input`/`.import-meta` language; add a monospace textarea rule.

- [ ] **Step 4: Run the tests to verify they pass**

- [ ] **Step 5: Commit**

```bash
git add src/library/import/import-ui.js styles/library.css tests/import.spec.js
git commit -m "feat: download only the encrypted admin token"
```

---

### Task 4: Save both copies and unload memory

**Files:**
- Modify: `src/library/import/import-ui.js`
- Test: `tests/import.spec.js`

**Interfaces:**
- `saveAdminToken()` requires `options.getKey()`, calls `createAdminTokenRecord({token, passphrase, libraryKey})`, and clears the cipher block.
- Renames the button label to "Unload token"; the id `#btnImportTokenForget` stays for test stability.
- The message: "Token unloaded from this tab. The encrypted copy stays in the repository."

- [ ] **Step 1: Write failing tests**

- Update `saves only ciphertext...`: assert the committed record is v2, has `auto`, does not contain `TEST_TOKEN`/passphrase, and the auto copy decrypts in Node with the library key derived from `TEST_PASSWORD`/`TEST_LIBRARY_SALT`.
- Add `test('saving without the library key is refused')`: open the dialog with `getKey: () => null`, fill the token/passphrase, click Save; expect "Unlock the library", no commit.
- Update the unload test: after saving, click Unload; expect the memory cleared and the message; reopen and expect auto-load.
- Update the slow-load and damaged-record tests to unlock the synthetic library and pass the key.

- [ ] **Step 2: Run the tests to verify they fail**

- [ ] **Step 3: Implement**

- In `saveAdminToken`, get `libraryKey`; refuse without it; pass it to `createAdminTokenRecord`; clear `#importTokenCipher` and hide the download block; remove the save-cache calls.
- Update the unload handler/message; keep the id.

- [ ] **Step 4: Run the tests and the full suite**

- [ ] **Step 5: Commit**

```bash
git add src/library/import/import-ui.js tests/import.spec.js
git commit -m "feat: save the token for library users and unload it"
```

---

### Task 5: Import for every unlocked library user

**Files:**
- Modify: `src/library/library-ui.js`
- Modify: `src/library/import/import-ui.js`
- Test: `tests/import.spec.js`

**Interfaces:**
- Remove `isLibraryAdminMode` and every `?admin=1` check.
- `createImportButton` always creates the button; `syncImportButton` shows it when `state.libraryUnlocked`.
- `openImportDialog` no longer checks the URL.
- The dialog eyebrow becomes "DAE Studio · Import".

- [ ] **Step 1: Write failing tests**

- Replace `admin import is absent without the admin flag` with `import is available without the admin flag`: open `/`, set `state.libraryUnlocked = true`, call `syncImportButton`, expect `#btnImportProject` visible.
- Keep the locked-library test.
- Update the CSP test to use `/`.

- [ ] **Step 2: Run the tests to verify they fail**

- [ ] **Step 3: Implement** the gate removal and the eyebrow text.

- [ ] **Step 4: Run the tests and the full suite**

- [ ] **Step 5: Commit**

```bash
git add src/library/library-ui.js src/library/import/import-ui.js tests/import.spec.js
git commit -m "feat: show import to every unlocked library user"
```

---

### Task 6: Local decryptor program

**Files:**
- Create (outside the repo): `C:\Users\Mega Ilya\Desktop\holzviewer-token-decrypt.html`
- No repo commit.

**Behavior:**
- Single self-contained HTML file, no network, no storage, no logs.
- Inputs: the admin-copy JSON and the admin passphrase.
- Validates `version` 1/2, `kdf === 'PBKDF2-SHA256'`, positive `iterations`, salt 16 bytes, IV 12 bytes.
- Derives PBKDF2-SHA256 (600k from the JSON) → AES-GCM-256, AAD `library-admin-token-v1`, decrypts `data`, parses `{token}`, shows the token.
- Wrong password → "Неверный пароль или повреждённый файл"; no token.
- "Очистить" clears the inputs/output; the page never stores anything.

- [ ] **Step 1: Create the file and verify it with a synthetic record**

Use Playwright with `file:///C:/Users/Mega Ilya/Desktop/holzviewer-token-decrypt.html`:
- Create a v2 record in Node with a synthetic token/passphrase.
- Paste the admin JSON and the passphrase; click Decrypt; expect the token in the output and no network requests.
- Repeat with a wrong password; expect the error and no token.

- [ ] **Step 2: Verify with the real migrated record**

After Task 7, download the admin JSON and decrypt it in the local page; assert the output starts with `github_pat_` and has length 93 (never print it).

- [ ] **Step 3: No commit** (the file is local only).

---

### Task 7: Deploy, migrate the real record, verify

- [ ] **Step 1: Run the full verification**

`npm test`, `npm run lint`, `npm run build:app`, and the full Playwright suite with `.superpowers/sdd/library-import/playwright.edge.config.mjs`.

- [ ] **Step 2: Merge and deploy**

Rebase `feature/library-import` onto `main` (the real v1 token commit is there); fast-forward `main`; push to `btpikprojects/holzviewer`; push the private mirror; wait for Pages `built`.

- [ ] **Step 3: Migrate the real v1 record to v2**

One-off Node script (secrets via environment variables; no token/passphrase output):
1. Fetch `library/admin-token.json` (v1) and the library manifest.
2. `deriveKey(libraryPassword, manifest.encryption)`.
3. `readAdminTokenRecord(v1, adminPassphrase)`.
4. `createAdminTokenRecord({token, passphrase, libraryKey})`.
5. `commitFile('library/admin-token.json', ...)` with the token.
6. Print only `{version, hasAuto, plaintextPresent:false}`.

- [ ] **Step 4: Verify**

- Fetch the committed file: keys exactly `version,kdf,iterations,salt,iv,data,auto`; no `github_pat_`; auto decrypts with the library key; data decrypts with the passphrase; both yield the same 93-char token.
- Sync the mirror to the migration commit.
- Wait for Pages `built`; check the live file and the site.
- On the live site: unlock the library, open Import, confirm the token auto-loads without the passphrase, click Download with the passphrase, confirm only ciphertext appears; decrypt it in the local program.

- [ ] **Step 5: Ledger**

Record the migration commit, both decryptions, the live check, and the local-program check in `.superpowers/sdd/admin-token-storage/progress.md`.
