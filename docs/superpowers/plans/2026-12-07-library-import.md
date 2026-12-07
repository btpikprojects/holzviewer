# Shared Library Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an admin-only browser import that encrypts a DAE/OBJ project, commits it to the GitHub library in one atomic commit, and makes it visible to every visitor after GitHub Pages rebuilds.

**Architecture:** The static site keeps the existing v3 library format. A hidden `?admin=1` UI accepts a fine-grained GitHub PAT (memory only), analyzes a selected folder, encrypts the main model and assets with the unlocked library key in a worker, then writes blobs, `catalog.bin` and `projects.json` through the GitHub Git Data API. The catalog is always re-read at the base commit before merging. The admin sees a “publishing” state; the card appears after Pages builds and the library reloads.

**Tech Stack:** Browser ES modules, Web Crypto AES-GCM, `CompressionStream`, module Web Worker, three.js loaders/renderer, GitHub REST/Git Data API, Node 22 unit tests, Playwright tests.

**Spec:** `docs/superpowers/specs/2026-12-07-library-import-design.md`

## Global Constraints

- Do not change the library password or re-encrypt existing projects.
- Never upload plaintext DAE, OBJ, MTL, textures or thumbnails.
- Token is memory-only: no `localStorage`, no `sessionStorage`, no URL, no logs, no commit.
- PAT scope: fine-grained, only `btpikprojects/holzviewer`, `Contents: Read and write`, `Metadata: Read`; `Pages: Read` optional.
- One commit per import; commit directly to `main`.
- Always fetch `library/projects.json` and `library/catalog.bin` at the base commit and merge that catalog, not `state.libraryCatalog`.
- Import only the selected main `.dae`/`.obj`; skip other model files with a warning.
- Import limits: max 500 files; max 95 MB per encrypted blob; warn at 300 MB total; refuse above 500 MB total.
- Catalog format v3; AAD strings exactly:
  - file: `${project.id}/${file.name}`
  - thumbnail: `${project.id}/thumbnail`
  - catalog: `library-catalog-v3`
- Paths: `library/p-<16 hex>/NNN.bin`, `library/p-<16 hex>/thumb.bin`.
- Only add the library card after the Pages build succeeds or after a manual library refresh; never open a 404 card.
- Add `https://api.github.com` to the CSP `connect-src`.
- Node 22, `npm test`, `npm run lint`, Playwright Edge/Chromium.

## Review Focus

- **Concurrent import:** a project committed after the page loaded but before this commit must survive. Covered by the retry/fresh-catalog test in Task 4.
- **Token/permission failure:** invalid, expired or read-only token must fail before any commit and must not leak the token. Covered by Task 3 and Task 8.
- **Oversized import:** a single blob over 95 MB or a total over 500 MB must be refused before upload. Covered by Task 1 and Task 8.
- **Multiple models / duplicate names:** the chosen model must be the one opened, and duplicate basenames must not silently collide. Covered by Task 1 and Task 7.
- **Pages not ready:** the new card must not appear/open before blobs exist. Covered by Task 8.

---

### Task 1: Import errors, file analysis and texture references

**Files:**
- Create: `src/library/import/import-errors.js`
- Create: `src/library/import/import-files.js`
- Test: `tests/unit/import-files.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `class LibraryImportError extends Error { constructor(code, message, details = {}) }`
  - `IMPORT_LIMITS = { maxFiles: 500, maxBlobBytes: 95 * 1024 * 1024, warnTotalBytes: 300 * 1024 * 1024, maxTotalBytes: 500 * 1024 * 1024 }`
  - `analyzeImportFiles(files, { mainModelName = null } = {})` returning `{ models, mainModel, skippedModels, assets, totalBytes, duplicateNames, warnings, errors, canImport, requiresConfirmation }`
  - `collectTextureReferences({ daeText = '', objText = '', mtlTexts = [] })` returning `string[]` of base filenames
  - `missingTextureNames(references, files)` returning `string[]`

- [ ] **Step 1: Write failing tests**

Create `tests/unit/import-files.test.mjs` with `node:test` and `node:assert/strict`. Cover:

```js
test('prefers DAE, picks the shallowest model and skips other models', () => {
  const files = [
    file('house.dae', 1200, 'house/house.dae'),
    file('detail.obj', 400, 'house/detail.obj'),
    file('wall.jpg', 200, 'house/textures/wall.jpg'),
  ];
  const result = analyzeImportFiles(files);
  assert.equal(result.mainModel.name, 'house.dae');
  assert.deepEqual(result.skippedModels.map((f) => f.name), ['detail.obj']);
  assert.equal(result.canImport, true);
});

test('honours an explicit main model and reports duplicate basenames', () => {
  const files = [
    file('a/model.dae', 100, 'a/model.dae'),
    file('b/model.dae', 100, 'b/model.dae'),
    file('model.dae', 10, 'model.dae'),
  ];
  const result = analyzeImportFiles(files, { mainModelName: 'b/model.dae' });
  assert.equal(result.mainModel.webkitRelativePath, 'b/model.dae');
  assert.ok(result.errors.some((e) => e.includes('model.dae')));
});

test('collects DAE/MTL texture references and finds missing ones', () => {
  const refs = collectTextureReferences({
    daeText: '<init_from>textures/wall.jpg</init_from><init_from>wood.png</init_from>',
    mtlTexts: ['map_Kd roof.jpg'],
  });
  assert.deepEqual(refs.sort(), ['roof.jpg', 'wall.jpg', 'wood.png']);
  const missing = missingTextureNames(refs, [file('wall.jpg', 1)]);
  assert.deepEqual(missing.sort(), ['roof.jpg', 'wood.png']);
});
```

Add cases for no model, more than 500 files, an image over 95 MB, total over 500 MB, and warning at 300 MB. Use a helper `file(name, size, relativePath = '')` returning `{ name, size, webkitRelativePath: relativePath }`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/unit/import-files.test.mjs`
Expected: FAIL because `src/library/import/import-files.js` does not exist.

- [ ] **Step 3: Implement the modules**

`import-errors.js` is a small class with `code`, `message`, `details`; set `this.name = 'LibraryImportError'`.

`import-files.js`:

- `fileBaseName(path)` splits on `/` and `\`.
- Sort models: DAE before OBJ; then `webkitRelativePath` depth ascending; then size descending; then name.
- `mainModelName` matches `file.name` or `file.webkitRelativePath`; otherwise error `MAIN_MODEL_NOT_FOUND`.
- `skippedModels` = all other model files.
- `assets` = non-model files.
- Duplicate check by `file.name.toLowerCase()` across all files; collect names and add an error.
- Text files (`.dae`, `.obj`, `.mtl`, `.xml`) may be larger than 95 MB raw because gzip can shrink them; add a warning, not an error. Images over 95 MB are errors.
- Total > `maxTotalBytes` is an error; > `warnTotalBytes` is a warning plus `requiresConfirmation: true`.
- More than `maxFiles` is an error.
- `collectTextureReferences`: DAE `<init_from>` values; MTL `map_*` lines; decode URI components; return unique base filenames.
- `missingTextureNames`: lower-case basename set from files, return references absent from it.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/unit/import-files.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/library/import/import-errors.js src/library/import/import-files.js tests/unit/import-files.test.mjs
git commit -m "feat: analyze library import folders"
```

---

### Task 2: Import encryption and catalog entries

**Files:**
- Create: `src/library/import/import-crypto.js`
- Test: `tests/unit/import-crypto.test.mjs`

**Interfaces:**
- Consumes: `encryptBytes`, `encryptJson`, `decryptJson`, `decryptBytes`, `textBytes`, `toBase64`, `randomBytes`, `deriveKey`, `verifyKey` from `src/security/crypto.js`; `LibraryImportError` from Task 1.
- Produces:
  - `createImportIdentity({ now = Date.now(), random = randomBytes } = {})` -> `{ projectId, projectDir, version }`
  - `isGzipTextFile(name)` -> boolean
  - `gzipForImport(bytes)` -> `Promise<{ bytes: Uint8Array, encoding: 'gzip'|'identity' }>`
  - `encryptImportFile(key, { projectId, projectDir, index, name, bytes, size })` -> `Promise<{ meta, data }>`
  - `encryptImportThumbnail(key, { projectId, projectDir, blob })` -> `Promise<{ meta, data }>`
  - `buildProjectEntry({ projectId, name, version, files, thumbnail })` -> catalog entry
  - `mergeCatalogProject(catalog, entry)` -> new catalog; throws `DUPLICATE_PROJECT` or `DUPLICATE_PATH`
  - `encryptCatalogForImport(key, catalog)` -> `Promise<{ iv, data }>`
  - `buildImportManifest(manifest, catalogIv)` -> new manifest object

- [ ] **Step 1: Write failing tests**

Cover:

```js
test('encrypted file round-trips with the project/file AAD and gzip metadata', async () => {
  const key = await deriveKey('test', { salt: toBase64(randomBytes(16)), iterations: 1000 });
  const project = createImportIdentity({ now: () => 1000 });
  const { meta, data } = await encryptImportFile(key, {
    projectId: project.projectId,
    projectDir: project.projectDir,
    index: 0,
    name: 'model.dae',
    bytes: textBytes('<dae/>'),
    size: 6,
  });
  assert.equal(meta.path, `library/${project.projectDir}/000.bin`);
  assert.equal(meta.encoding, 'gzip');
  const plain = await decryptBytes(key, meta.iv, data, `${project.projectId}/model.dae`);
  const text = await new Response(new Blob([plain]).stream()
    .pipeThrough(new DecompressionStream('gzip'))).text();
  assert.equal(text, '<dae/>');
});
```

Also assert:
- `buildProjectEntry` shape has `id`, `name`, `version`, `thumbnail.path`, `files[].name/path/iv/encoding/size`.
- `mergeCatalogProject` keeps existing projects and rejects duplicate `id` and duplicate `path`.
- `buildImportManifest` preserves `encryption` and updates `catalog.iv` only.
- `encryptCatalogForImport` decrypts with `library-catalog-v3`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/unit/import-crypto.test.mjs`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement**

- `gzipForImport` uses `new CompressionStream('gzip')`; if unavailable, return identity.
- `encryptImportFile` gzips `.dae/.obj/.mtl/.xml`, encrypts with `encryptBytes(key, bytes, `${projectId}/${name}`)`, sets `meta = { name, path: library/${projectDir}/${NNN}.bin, iv, encoding, size }`. Use `index` padded to 3 digits.
- Thumbnail: `blob.arrayBuffer()`, AAD `${projectId}/thumbnail`, path `library/${projectDir}/thumb.bin`.
- `buildProjectEntry` uses the given `files` metas and `thumbnail` meta.
- `mergeCatalogProject` clones `{ ...catalog, projects: [...catalog.projects, entry] }`; check IDs and paths.
- `encryptCatalogForImport` uses `encryptJson(key, catalog, 'library-catalog-v3')`.
- `buildImportManifest` deep-clones the manifest (structuredClone or JSON) and sets `catalog.iv`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/unit/import-crypto.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/library/import/import-crypto.js tests/unit/import-crypto.test.mjs
git commit -m "feat: encrypt imported library projects"
```

---

### Task 3: GitHub API client

**Files:**
- Create: `src/library/import/github-api.js`
- Test: `tests/unit/github-api.test.mjs`

**Interfaces:**
- Consumes: `toBase64`, `fromBase64` from `src/security/crypto.js`; `LibraryImportError`.
- Produces:
  - `GITHUB_OWNER = 'btpikprojects'`, `GITHUB_REPO = 'holzviewer'`
  - `createGitHubImportClient({ token, fetchImpl = fetch, owner = GITHUB_OWNER, repo = GITHUB_REPO, branch = 'main' })`
  - Client methods: `verify()`, `getBase()`, `getFile(path, ref)`, `createBlob(base64)`, `createTree(baseTree, entries)`, `createCommit({ message, tree, parents })`, `updateRef(sha)`, `getPagesBuild()`
  - `client.owner`, `client.repo`, `client.branch`

- [ ] **Step 1: Write failing tests**

Use a `fetchImpl` mock that records requests and returns `{ ok, status, json }`:

```js
test('verify rejects a token without push permission', async () => {
  const client = createGitHubImportClient({
    token: 'secret',
    fetchImpl: async () => json(200, { login: 'x', permissions: { push: false } }),
  });
  await assert.rejects(client.verify(), (error) => error.code === 'TOKEN_FORBIDDEN');
});
```

Assert:
- `Authorization: Bearer secret`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`.
- `getFile` decodes base64 contents.
- `createBlob` sends `{ content: base64, encoding: 'base64' }` and returns `sha`.
- `createTree` sends `base_tree` and `tree` entries with `mode: '100644'`, `type: 'blob'`.
- `createCommit` sends `message`, `tree`, `parents`.
- `updateRef` sends `{ sha, force: false }`; 409 maps to `REF_CONFLICT`.
- 401/403/404/429/5xx map to `TOKEN_INVALID`/`TOKEN_FORBIDDEN`/`REPO_NOT_FOUND`/`RATE_LIMIT`/`GITHUB_ERROR`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/unit/github-api.test.mjs`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement**

- `request(path, { method = 'GET', body } = {})` calls `fetchImpl('https://api.github.com' + path, ...)`, sets headers, parses JSON, maps status to `LibraryImportError`.
- `verify` GETs `/repos/{owner}/{repo}`, checks `permissions.push` (or `permissions.admin`/`maintain`).
- `getBase` GETs `/repos/{owner}/{repo}/git/ref/heads/{branch}`, then `/git/commits/{sha}`; returns `{ commitSha, treeSha }`.
- `getFile` GETs `/repos/{owner}/{repo}/contents/{path}?ref={ref}`; decodes `content`; throw `FILE_TOO_LARGE` if no content.
- `createBlob`, `createTree`, `createCommit`, `updateRef` as above.
- `getPagesBuild` GETs `/repos/{owner}/{repo}/pages/builds/latest`; 404 returns `null`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/unit/github-api.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/library/import/github-api.js tests/unit/github-api.test.mjs
git commit -m "feat: add GitHub library import client"
```

---

### Task 4: Import controller with fresh catalog and conflict retry

**Files:**
- Create: `src/library/import/import-controller.js`
- Test: `tests/unit/import-controller.test.mjs`

**Interfaces:**
- Consumes: Task 1 `LibraryImportError`, `analyzeImportFiles`; Task 2 crypto/catalog functions; Task 3 client shape; `decryptJson`, `verifyKey`, `textBytes`, `toBase64` from `src/security/crypto.js`.
- Produces:
  - `importProjectToLibrary({ analysis, projectName, key, api, encryptFile, thumbnailBlob, onProgress = () => {}, signal, now = Date.now, random = randomBytes })` -> `Promise<{ commitSha, commitUrl, project, catalog, manifest }>`
  - `onProgress({ phase, current, total, file? })`, phase one of `encrypt`, `upload`, `commit`.
  - `encryptFile({ projectId, projectDir, index, file })` -> `Promise<{ meta, base64 }>` (base64 is what `api.createBlob` expects)

- [ ] **Step 1: Write failing tests**

Use a fake API and a fake encryptor. The fake API stores `projects.json` and `catalog.bin` bytes, `ref`, and a `files` map; `createBlob` records base64; `createCommit` records the tree.

Cover:

```js
test('commits only the selected model and preserves existing projects', async () => {
  const result = await importProjectToLibrary({
    analysis: analyzeImportFiles([mainDae, texture]),
    projectName: 'Test house',
    key,
    api: fakeApi,
    encryptFile: fakeEncrypt,
    thumbnailBlob: new Blob([new Uint8Array([1])], { type: 'image/jpeg' }),
  });
  assert.equal(result.project.name, 'Test house');
  assert.equal(result.catalog.projects.length, 2); // existing + imported
  assert.ok(fakeApi.treePaths.includes('library/catalog.bin'));
  assert.ok(fakeApi.treePaths.includes('library/projects.json'));
  assert.ok(fakeApi.treePaths.some((p) => p.endsWith('/000.bin')));
});
```

Also test:
- The catalog is read from the base commit, not the passed-in in-memory catalog.
- A ref conflict (`updateRef` throws `REF_CONFLICT`) retries; the second base contains another project; both survive.
- A fresh manifest whose `check` does not verify with `key` throws `KEY_MISMATCH`.
- `signal.aborted` before/after encryption throws `AbortError`.
- Total encrypted size over 95 MB throws `FILE_TOO_LARGE` before `createBlob`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/unit/import-controller.test.mjs`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement**

Order of operations:

1. `api.getBase()`.
2. `api.getFile('library/projects.json', base.commitSha)` -> parse manifest; `verifyKey(key, manifest.encryption)`; if false throw `KEY_MISMATCH`.
3. `api.getFile('library/catalog.bin', base.commitSha)` -> `decryptJson(key, manifest.catalog.iv, bytes, 'library-catalog-v3')`.
4. `createImportIdentity`; encrypt main model + assets via `encryptFile`, progress; encrypt thumbnail.
5. `buildProjectEntry`, `mergeCatalogProject`, `encryptCatalogForImport`, `buildImportManifest`.
6. Upload: file blobs via `createBlob(base64)`, catalog blob via `createBlob(toBase64(data))`, `projects.json` blob via `createBlob(toBase64(textBytes(JSON.stringify(manifest, null, 2))))`; progress. Reject any blob > 95 MB before `createBlob`.
7. `createTree(base.treeSha, entries)`, `createCommit`, `updateRef`.
8. On `REF_CONFLICT`, repeat from step 1 (max 3). Keep the same `projectId`/`projectDir`/`version` from the first attempt; reuse file blob SHAs keyed by path; re-read the fresh catalog; re-merge; re-encrypt catalog/manifest; re-upload only catalog/manifest; rebuild tree/commit. If the project ID/path now collides, throw `DUPLICATE_PROJECT`/`DUPLICATE_PATH`.
9. Return `commitUrl = https://github.com/${api.owner}/${api.repo}/commit/${commitSha}`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/unit/import-controller.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/library/import/import-controller.js tests/unit/import-controller.test.mjs
git commit -m "feat: orchestrate atomic library import"
```

---

### Task 5: Worker encryption with main-thread fallback

**Files:**
- Create: `src/library/import/import-worker.js`
- Create: `src/library/import/import-worker-client.js`
- Test: `tests/unit/import-worker-client.test.mjs`

**Interfaces:**
- Consumes: Task 2 `encryptImportFile`; `toBase64`.
- Produces:
  - `createMainThreadEncryptor(key)` -> `async ({ projectId, projectDir, index, file }) => ({ meta, base64 })`
  - `createImportWorkerPool({ key, concurrency = 2, workerFactory = defaultWorkerFactory })` -> `{ encryptFile, terminate }`
  - Worker messages: `{ id, key, projectId, projectDir, index, file }`; responses `{ id, meta, base64 }` or `{ id, error: { code, message } }`.

- [ ] **Step 1: Write failing tests**

Test the main-thread encryptor with a Node `File` and a real key; assert the returned `meta.path` and that base64 decodes to encrypted bytes (not plaintext). Test the pool fallback when `workerFactory` throws: `encryptFile` still resolves via the main thread.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/unit/import-worker-client.test.mjs`
Expected: FAIL because the modules do not exist.

- [ ] **Step 3: Implement**

- `import-worker.js`: on message, `file.arrayBuffer()`, `encryptImportFile`, `toBase64`, post result; catch and post `{ id, error }`.
- `import-worker-client.js`: queue; spawn `concurrency` workers via `new Worker(new URL('./import-worker.js', import.meta.url), { type: 'module' })`; assign ids; resolve/reject; `terminate`.
- If `typeof Worker === 'undefined'` or spawning throws, use `createMainThreadEncryptor(key)`.
- Do not transfer the `CryptoKey` destructively; structured clone keeps it usable in the page.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/unit/import-worker-client.test.mjs`
Expected: PASS (fallback path).

- [ ] **Step 5: Commit**

```bash
git add src/library/import/import-worker.js src/library/import/import-worker-client.js tests/unit/import-worker-client.test.mjs
git commit -m "feat: encrypt library imports in a worker"
```

---

### Task 6: Thumbnail generation with placeholder fallback

**Files:**
- Create: `src/library/import/import-thumbnail.js`
- Test: `tests/import-thumbnail.spec.js` and manual check.

**Interfaces:**
- Consumes: `THREE`, `ColladaLoader`, `OBJLoader`, `MTLLoader`, `TGALoader`, `RoomEnvironment` from `src/core/three.js`.
- Produces:
  - `createPlaceholderThumbnail(projectName, { width = 640, height = 360 } = {})` -> `Promise<Blob>` (JPEG).
  - `createProjectThumbnail({ files, mainModel, projectName, timeoutMs = 20000 })` -> `Promise<Blob>`; tries a 3D render, falls back to the placeholder.

- [ ] **Step 1: Write the failing Playwright assertion**

Create `tests/import-thumbnail.spec.js` and add:

```js
test('creates a JPEG thumbnail for an import', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { createPlaceholderThumbnail } = await import('/src/library/import/import-thumbnail.js');
    const blob = await createPlaceholderThumbnail('Test');
    return { type: blob.type, size: blob.size };
  });
  expect(result.type).toBe('image/jpeg');
  expect(result.size).toBeGreaterThan(1000);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx playwright test tests/import-thumbnail.spec.js -g "JPEG thumbnail"`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement**

- Placeholder: canvas 640×360, dark gradient background, project name centered, subtle grid/accent; `canvas.toBlob('image/jpeg', 0.85)`.
- 3D: create `WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })`, 640×360; build a file map by basename, `LoadingManager.setURLModifier` to blob URLs; load the main model with `ColladaLoader` or `OBJLoader` + `MTLLoader`; add lights/`RoomEnvironment`; center/scale the object; camera at a 3/4 angle; render; `toBlob`.
- Race the 3D render against `timeoutMs`; on any error/timeout dispose and return the placeholder.
- Dispose geometries, materials, textures, renderer, blob URLs.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx playwright test tests/import-thumbnail.spec.js -g "JPEG thumbnail"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/library/import/import-thumbnail.js tests/import-thumbnail.spec.js
git commit -m "feat: generate library import thumbnails"
```

---

### Task 7: Admin mode, token, file picker and import preview

**Files:**
- Create: `src/library/import/import-ui.js`
- Modify: `src/library/library-ui.js` (import button and init)
- Modify: `styles/library.css` (modal, progress, list)
- Modify: `index.html` (CSP `connect-src ... https://api.github.com`)
- Test: `tests/import.spec.js`

**Interfaces:**
- Consumes: Task 1 `analyzeImportFiles`, `collectTextureReferences`, `missingTextureNames`; Task 3 client `verify`; Task 6 `createProjectThumbnail`.
- Produces:
  - `isLibraryAdminMode()` -> boolean (`?admin=1`)
  - `openImportDialog()` -> void
  - `initLibraryImport({ getKey, getManifest, onImported })` -> void
  - DOM ids: `#btnImportProject`, `#importDialog`, `#importToken`, `#importTokenCheck`, `#importFolder`, `#importFiles`, `#importModel`, `#importName`, `#importPreview`, `#importWarnings`, `#btnImportStart`.

- [ ] **Step 1: Write failing Playwright tests**

In `tests/import.spec.js`, skip when `process.env.LIBRARY_PASSWORD` is absent. Test:

- `/?admin=0` has no `#btnImportProject`; `/?admin=1` shows it after unlock.
- Token input is `type=password`, `autocomplete=off`; after reload it is empty.
- Selecting fixture files (`tests/fixtures/gable/gable.obj`, `gable.mtl`) fills the file list, picks `gable.obj` as the model, enables the name/start.
- Duplicate basenames show an error and disable start.
- A missing texture reference shows a warning.
- `createProjectThumbnail` produces an image preview.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx playwright test tests/import.spec.js -g "admin import"`
Expected: FAIL because the UI/module does not exist.

- [ ] **Step 3: Implement**

- Buffer admin button: `library-ui.js` calls `initLibraryImport` and shows `#btnImportProject` when `isLibraryAdminMode()` and `state.libraryUnlocked`.
- `import-ui.js` creates the modal dynamically (or uses `index.html` markup; dynamic avoids large HTML churn).
- Folder selection: `showDirectoryPicker` recursive read when available; fallback hidden `<input type="file" multiple webkitdirectory>`; a second `<input type="file" multiple>` for tests/individual files.
- Token check: `createGitHubImportClient({ token }).verify()`; show login/permissions; clear token on close/lock/unload.
- Run `analyzeImportFiles`; render file list, model select, warnings, total size; disable start on errors or missing confirmation.
- Read the main model/MTL text to compute `collectTextureReferences`/`missingTextureNames`; show warnings.
- Generate thumbnail via `createProjectThumbnail`; show preview `objectURL`; fallback placeholder.
- Add CSP `https://api.github.com` to `connect-src`.
- Add styles.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx playwright test tests/import.spec.js -g "admin import"`
Expected: PASS (skipped without `LIBRARY_PASSWORD`).

- [ ] **Step 5: Commit**

```bash
git add src/library/import/import-ui.js src/library/library-ui.js styles/library.css index.html tests/import.spec.js
git commit -m "feat: add admin library import UI"
```

---

### Task 8: Execute import, progress, Pages refresh

**Files:**
- Modify: `src/library/import/import-ui.js` (execute flow)
- Modify: `src/library/library-ui.js` (refresh library after import)
- Test: `tests/import.spec.js`

**Interfaces:**
- Consumes: Task 4 `importProjectToLibrary`; Task 5 `createImportWorkerPool`; Task 8 is the integration.
- Produces:
  - UI import button calls `importProjectToLibrary` with `api`, `encryptFile`, `thumbnailBlob`, `onProgress`.
  - `refreshLibraryFromServer()` in `library-ui.js`: fetch manifest, decrypt catalog with `state.libraryKey`, update state, `renderLibrary`.
  - Optional Pages poll: `api.getPagesBuild()` every 5 s up to 2 min; on `built`, refresh; otherwise show a manual “Обновить библиотеку” button.

- [ ] **Step 1: Write failing Playwright tests**

Mock `https://api.github.com/**` with `page.route`; use fixture files and a fake token. Test:

- Start import; progress reaches upload/commit; commit request contains `library/catalog.bin`, `library/projects.json`, project blob paths.
- Blob request bodies do not contain the fixture plaintext; decode base64 and assert it differs from the file text.
- After the mocked Pages build returns `built`, the library card appears and the project can be selected (mock blob fetch or assert the card).
- Before `built`, the new card is absent and the UI shows “publishing”.
- Token field is empty after reload; no `localStorage`/`sessionStorage` token key.
- Invalid token stops before any blob request.
- A file over the limit shows an error and sends no blob/commit.
- `page.route` for `library/projects.json`/`catalog.bin` can return the updated encrypted catalog; decrypting is tested via the UI/card.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx playwright test tests/import.spec.js -g "publishes"`
Expected: FAIL because execution is not wired.

- [ ] **Step 3: Implement**

- On start: validate token again; create `encryptFile` from `createImportWorkerPool({ key })`; call `importProjectToLibrary`.
- Progress UI: phase/current/total; cancel via `AbortController` until commit; after commit, disable cancel and warn.
- On success: show commit link, “publishing”; do not add the card.
- Poll Pages if `getPagesBuild` works (token may lack `Pages: Read`); on built, `refreshLibraryFromServer`; else show manual refresh button.
- On refresh: fetch fresh manifest/catalog, decrypt, update state, render; handle key mismatch by locking the library.
- Error mapping: token, limits, conflict, network; no token in messages.
- Dispose worker pool and object URLs on close.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx playwright test tests/import.spec.js -g "publishes"`
Expected: PASS (skipped without `LIBRARY_PASSWORD`).

- [ ] **Step 5: Commit**

```bash
git add src/library/import/import-ui.js src/library/library-ui.js tests/import.spec.js
git commit -m "feat: publish imported projects through GitHub"
```

---

### Task 9: Documentation, full verification and deployment

**Files:**
- Modify: `README.md` (admin import section)
- Modify: `docs/superpowers/specs/2026-12-07-library-import-design.md` only if implementation changed a decision.

- [ ] **Step 1: Document**

Add to README:

- `?admin=1` and the import flow.
- Fine-grained PAT scope: repository `btpikprojects/holzviewer`, `Contents: Read and write`, `Metadata: Read`, optional `Pages: Read`.
- Token is memory-only; revoke after use.
- Limits and the `main` model behavior.
- `Pages` delay and refresh.
- No password change; imported files are encrypted before upload.

- [ ] **Step 2: Run all checks**

```bash
npm test
npm run lint
npx playwright test tests/import-thumbnail.spec.js
npx playwright test tests/import.spec.js
npx playwright test
```

Expected: all pass; library-dependent tests skip without `LIBRARY_PASSWORD`.

- [ ] **Step 3: Build and smoke**

```bash
npm run build
npm run serve
```

Open `http://127.0.0.1:8123/?admin=1`; unlock the library; import a small fixture; verify:
- no plaintext in DevTools Network payloads;
- commit contains the expected paths;
- after Pages (or mocked built), the card appears and opens.

- [ ] **Step 4: Commit and deploy**

```bash
git add README.md
git commit -m "docs: document shared library import"
git push origin main
```

Wait for Pages, then repeat the manual import check on the live site in a private window.

- [ ] **Step 5: Final commit**

If step 4 produced no code changes, no extra commit. If the smoke check required a fix, commit it with a focused message.
