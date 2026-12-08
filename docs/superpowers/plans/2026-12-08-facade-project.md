# Facade Project in the Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Do not dispatch subagents; this work is explicitly inline.

**Goal:** Save the current facade as a separate library project that references an existing base project instead of copying its model files, then restore that facade automatically when the project is opened.

**Architecture:** A facade project is a catalog entry with `baseProjectId`, a `facade` payload (rows, color, offset), `files: []`, and its own thumbnail. Opening it loads the base project's files through the existing encrypted file loader and then rebuilds the saved rows/roofs. Saving creates or updates only `catalog.bin`, `projects.json`, and the encrypted thumbnail in one GitHub commit.

**Tech Stack:** Vanilla ES modules, Three.js, Web Crypto (AES-GCM/PBKDF2), GitHub Contents/Git API, `node:test`, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-08-facade-project-design.md`

## Global Constraints

- A facade project must never contain model files: `files: []`.
- `baseProjectId` must reference a normal project with a non-empty `files` array and no `baseProjectId` of its own.
- Saving is available only when the currently open model came from the library. Local models get a hint to import first.
- Re-saving an open facade project updates the same project id; it never creates a second card.
- The facade restores immediately after the model finishes loading, without entering facade mode.
- The catalog stays at `version: 3` and AAD `library-catalog-v3`; new fields are optional.
- The thumbnail is a new 800×500 JPEG of the current scene in the standard fit view, with the facade visible.
- The GitHub token must never appear in the DOM, storage, URL, commit, console, or test output.
- Keep `btpikprojects/holzviewer` and `LorenzoDrake/holzviewer-source` in sync and verify GitHub Pages before any live claim.
- Keep the existing Russian UI working and add German/English translations for every new visible string.
- All work is inline in this session; no subagents.

## Review Focus

These are the failure modes most likely to bite a real user. Each has a test in the task that owns the code.

1. A facade project whose base project is missing or is itself a facade project must show a clear library error, not a blank model or a broken card.
2. A saved facade with an unknown `elementId` or corrupted numeric params must skip the bad row with a warning and keep the rest of the scene usable.
3. Clicking save on a local model must make no GitHub request and must explain that the project must be opened from the library.
4. Re-saving an open facade project must keep the same project id and base id, even after the name is edited.
5. Capturing the thumbnail must restore the camera, target, renderer size, and helper visibility, so the view does not jump or slow down.

---

### Task 1: Facade Payload Validation

**Files:**
- Create: `src/library/facade-payload.js`
- Test: `tests/unit/facade-payload.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `FACADE_SCHEMA = 1`
  - `MAX_FACADE_ROWS = 200`
  - `MAX_FACADE_BYTES = 300_000`
  - `createFacadePayload({ rows, color, offset }) -> { schema, color, offset, rows }`
  - `normalizeFacadePayload(value) -> { schema, color, offset, rows }`, throws `FacadePayloadError`
  - `FacadePayloadError` with `code` in `FACADE_EMPTY`, `FACADE_TOO_MANY_ROWS`, `FACADE_INVALID`, `FACADE_TOO_LARGE`, `FACADE_UNSUPPORTED`

- [ ] **Step 1: Write the failing tests**

Create `tests/unit/facade-payload.test.mjs` with a wall row and a roof row:

```js
const wall = {
  elementId: 'wandtrapezblech',
  origin: [0, 0.07, 0],
  axisX: [1, 0, 0],
  axisY: [0, 1, 0],
  axisZ: [0, 0, 1],
  width: 1.0839,
  height: 1,
  effectiveWidth: 1.035,
  count: 4,
  length: 4.2,
  bottomY: 0.07,
  color: '#c7d0da',
  offset: 0.07,
};
const roof = {
  kind: 'roof',
  elementId: 'trapezblech',
  origin: [0, 4.2, 0],
  axisX: [1, 0, 0],
  axisY: [0, 0.07, 1],
  axisZ: [0, -1, 0.07],
  width: 4.2,
  length: 8.4,
  bottomY: 4.2,
  sheetWidth: 1.0836,
  sheetHeight: 1,
  effectiveWidth: 1.035,
  gable: true,
};
```

Test assertions:

- `createFacadePayload({ rows: [wall, roof], color: '#ffffff', offset: 0.08 })`
  returns `schema === 1`, the given color/offset, `rows.length === 2`, and the roof row keeps `kind: 'roof'`.
- An unknown extra property on a row is dropped.
- Mutating the input row after `createFacadePayload` does not change the returned row.
- An invalid color falls back to `#c7d0da`; an offset of `99` clamps to `2`; a negative offset clamps to `0`.
- `normalizeFacadePayload({ schema: 1, rows: [] })` rejects with `FACADE_EMPTY`.
- `normalizeFacadePayload` with 201 rows rejects with `FACADE_TOO_MANY_ROWS`.
- A row with `origin: [0, NaN, 0]` rejects with `FACADE_INVALID`.
- A row without `elementId` rejects with `FACADE_INVALID`.
- A wall row without `bottomY`, `count`, or `effectiveWidth` rejects with `FACADE_INVALID`.
- A roof row without `sheetWidth`, `sheetHeight`, `effectiveWidth`, or `gable` rejects with `FACADE_INVALID`.
- 200 rows with a 2000-character `elementId` rejects with `FACADE_TOO_LARGE`.
- `normalizeFacadePayload({ schema: 2, rows: [wall] })` rejects with `FACADE_UNSUPPORTED`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/unit/facade-payload.test.mjs`
Expected: FAIL because `src/library/facade-payload.js` does not exist.

- [ ] **Step 3: Implement the payload module**

Create `src/library/facade-payload.js`.

Rules:
- `createFacadePayload` and `normalizeFacadePayload` share one sanitizer.
- The sanitizer whitelists the known fields: common `elementId`, `origin`, `axisX`, `axisY`, `axisZ`, `width`, `length`, `color`, `bottomY`, `offset`; wall `height`, `effectiveWidth`, `count`; roof `kind` (only `'roof'`), `sheetWidth`, `sheetHeight`, `effectiveWidth`, `gable`.
- Every numeric field must be finite; every 3-vector must contain exactly three finite numbers.
- Required common fields: `elementId`, `origin`, `axisX`, `axisY`, `axisZ`, `width`, `length`, `bottomY`.
- Required wall fields: `count` (integer 1–200) and `effectiveWidth`.
- Required roof fields: `sheetWidth`, `sheetHeight`, `effectiveWidth`, and `gable` (boolean).
- `width` and `length` must be `>= 0.05`; `effectiveWidth` and sheet sizes must be `> 0`.
- `color` must match `/^#[0-9a-f]{6}$/i`, otherwise use `#c7d0da`.
- `offset` is clamped to `[0, 2]`; default `0.07`.
- Serialize the normalized payload with `JSON.stringify` and reject if its UTF-8 byte length exceeds `MAX_FACADE_BYTES`.
- `schema` must be `1`; a missing schema is treated as `1`; any other value throws `FACADE_UNSUPPORTED`.
- Deep-clone values so the returned payload does not share row objects with the caller.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/unit/facade-payload.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/library/facade-payload.js tests/unit/facade-payload.test.mjs
git commit -m "feat: validate facade project payloads"
```

---

### Task 2: Save Facade Project Controller

**Files:**
- Create: `src/library/save-facade-project.js`
- Test: `tests/unit/save-facade-project.test.mjs`

**Interfaces:**
- Consumes: `createFacadePayload`, `normalizeFacadePayload`, `FacadePayloadError` from Task 1; `readManifest`, `readCatalog` from `src/library/import/import-controller.js`; `createImportIdentity` from `src/library/import/import-crypto.js`; `LibraryImportError`.
- Produces: `saveFacadeProject({ projectId = null, baseProjectId, name, facade, key, api, thumbnailBlob, now = Date.now, random = randomBytes }) -> Promise<{ commitSha, commitUrl, project, catalog, manifest, created }>`.

- [ ] **Step 1: Write the failing tests**

Create `tests/unit/save-facade-project.test.mjs` using the same encrypted-catalog fixture pattern as `tests/unit/rename-project.test.mjs`.

Seed a base project:

```js
const baseProject = {
  id: 'base-1',
  name: 'Gable base',
  version: 'v1',
  thumbnail: { path: 'library/p-base/thumb.bin', iv: 'thumb-iv' },
  files: [{ name: 'gable.obj', path: 'library/p-base/000.bin', iv: 'file-iv', encoding: 'identity', size: 10 }],
};
const facade = {
  schema: 1,
  color: '#c7d0da',
  offset: 0.07,
  rows: [{ elementId: 'wandtrapezblech', origin: [0, 0, 0], axisX: [1, 0, 0], axisY: [0, 1, 0], axisZ: [0, 0, 1], width: 1.0839, height: 1, effectiveWidth: 1.035, count: 4, length: 4.2, bottomY: 0.07 }],
};
const thumbnailBlob = new Blob([new Uint8Array([1, 2, 3])]);
```

Assertions:

- Create returns `created === true`; the catalog has two projects; the facade entry has `baseProjectId: 'base-1'`, `files: []`, the same `facade.rows`, a thumbnail, and a new `version`.
- The committed tree contains exactly `library/catalog.bin`, `library/projects.json`, and one `library/p-*/thumb.bin`; it contains no base model file path.
- Decrypting the committed catalog with the new manifest IV returns the same two projects.
- Update with the existing facade id:
  - catalog still has two projects;
  - the facade keeps its `id`, `baseProjectId`, and thumbnail path;
  - `version` changes;
  - the manifest catalog IV changes;
  - the tree again contains three entries.
- Errors:
  - missing base project -> `BASE_NOT_FOUND`;
  - base project itself has `baseProjectId` -> `BASE_INVALID`;
  - unknown `projectId` -> `PROJECT_NOT_FOUND`;
  - empty facade rows -> `FACADE_EMPTY`;
  - blank name -> `NAME_REQUIRED`;
  - 81-character name -> `NAME_TOO_LONG`.
- A ref conflict on the first attempt retries from a fresh base and commits the same facade project on attempt 2.
- No model file is ever uploaded: the test API must not receive a blob whose path ends in `000.bin`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/unit/save-facade-project.test.mjs`
Expected: FAIL because `src/library/save-facade-project.js` does not exist.

- [ ] **Step 3: Implement the controller**

Create `src/library/save-facade-project.js` with this shape:

```js
export async function saveFacadeProject({
  projectId = null,
  baseProjectId,
  name,
  facade,
  key,
  api,
  thumbnailBlob,
  now = Date.now,
  random = randomBytes,
}) {
  // validate name, key, api, baseProjectId, and normalize facade
  // loop up to 3 attempts: read manifest/catalog, verify key, validate base,
  // build/update entry, encrypt thumbnail and catalog, create blobs/tree/commit,
  // update ref, retry on REF_CONFLICT
  // return { commitSha, commitUrl, project, catalog, manifest, created }
}
```

Implementation details:

- Normalize the facade with `normalizeFacadePayload`; convert `FacadePayloadError` to `LibraryImportError` with the same code.
- On create, use `createImportIdentity({ now, random })`; the new project id and thumbnail directory come from it.
- On update, read the existing entry, require `entry.baseProjectId === baseProjectId`, keep its id and thumbnail path, and replace name, `version`, `facade`, and thumbnail IV. Force `files: []`.
- Encrypt the thumbnail with AAD `${projectId}/thumbnail` using `encryptBytes`; for update keep the existing path, for create use `library/${projectDir}/thumb.bin`.
- Build the next manifest by cloning the current manifest and replacing only `catalog.iv`.
- Pending commit entries are always the encrypted thumbnail, `library/catalog.bin`, and `library/projects.json`.
- `version` is `String(Number(now()))`.
- Return the commit URL in the same format as the import controller.
- Do not read or upload any base model file.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/unit/save-facade-project.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/library/save-facade-project.js tests/unit/save-facade-project.test.mjs
git commit -m "feat: save facade projects by reference"
```

---

### Task 3: App Snapshot, Restore, and Thumbnail

**Files:**
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/app/90-facade-rows.js`
- Modify: `src/core/state.js`
- Modify: `src/app/99-render-loop.js`
- Modify: `tests/facade.spec.js`

**Interfaces:**
- Consumes: `createFacadePayload`, `normalizeFacadePayload` from Task 1.
- Produces:
  - `createFacadeSnapshot() -> payload | null`
  - `restoreFacadeProject(facade) -> Promise<{ rows: number, sheets: number, skipped: number }>`
  - `captureFacadeThumbnail({ projectName = '' } = {}) -> Promise<Blob>`
  - `rebuildFacadeRows(paramsList, { openPanel = true } = {})`
  - `app.createFacadeSnapshot`, `app.restoreFacadeProject`, `app.captureFacadeThumbnail`
  - debug exports: `createFacadeSnapshot`, `restoreFacadeProject`, `captureFacadeThumbnail`, `clearFacadeRows`, `rebuildFacadeRows`.

- [ ] **Step 1: Write the failing Playwright test**

Add a helper `placeGableFacadeRow(page)` to `tests/facade.spec.js` that performs the existing gable setup: load `tests/fixtures/gable/gable.obj` and `.mtl`, set the side camera, enter facade mode, choose the first facade card, apply the offset, click the two wall points, and wait until `state.facadeRows.length === 1`.

Then add:

```js
test('facade snapshot restores rows and captures a thumbnail', async ({ page }) => {
  test.setTimeout(120000);
  await placeGableFacadeRow(page);

  const before = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    const state = {
      rows: d.state.facadeRows.length,
      sheets: d.state.facadeSheets.length,
      cameraAspect: d.camera.aspect,
      cameraPosition: d.camera.position.toArray(),
      target: d.controls.target.toArray(),
    };
    d.clearFacadeRows();
    return { snapshot, state };
  });

  expect(before.state.rows).toBe(1);
  expect(before.state.sheets).toBeGreaterThan(4);

  const after = await page.evaluate(async (snapshot) => {
    const d = globalThis.__holzDebug;
    const restored = await d.restoreFacadeProject(snapshot);
    const blob = await d.captureFacadeThumbnail({ projectName: 'Test' });
    return {
      restored,
      rows: d.state.facadeRows.length,
      sheets: d.state.facadeSheets.length,
      blobType: blob.type,
      blobSize: blob.size,
      cameraAspect: d.camera.aspect,
      cameraPosition: d.camera.position.toArray(),
      target: d.controls.target.toArray(),
    };
  }, before.snapshot);

  expect(after.restored.rows).toBe(1);
  expect(after.restored.sheets).toBe(before.state.sheets);
  expect(after.rows).toBe(1);
  expect(after.sheets).toBe(before.state.sheets);
  expect(after.blobType).toBe('image/jpeg');
  expect(after.blobSize).toBeGreaterThan(1000);
  expect(after.cameraAspect).toBeCloseTo(before.state.cameraAspect, 5);
  for (let axis = 0; axis < 3; axis += 1) {
    expect(after.cameraPosition[axis]).toBeCloseTo(before.state.cameraPosition[axis], 5);
    expect(after.target[axis]).toBeCloseTo(before.state.target[axis], 5);
  }
});
```

Add a second assertion inside the same test or a separate test: take a valid snapshot, append a row with `elementId: 'missing-element'`, call `restoreFacadeProject`, and expect `skipped === 1` while the valid row still restores.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade.spec.js -g "facade snapshot restores"`
Expected: FAIL because `createFacadeSnapshot`, `clearFacadeRows`, `restoreFacadeProject`, and `captureFacadeThumbnail` are not exported.

- [ ] **Step 3: Implement the snapshot and restore**

In `src/app/91-facade-mode.js`:

- Add `createFacadeSnapshot()`:
  - return `null` when `state.facadeRows.length === 0`;
  - call `createFacadePayload({ rows: state.facadeRows.map((row) => row.params), color: state.facadeColor, offset: state.facadeOffset })`.
- Add `restoreFacadeProject(facade)`:
  - normalize with `normalizeFacadePayload`; on error show `t('facadeRestoreFailed')` and return `{ rows: 0, sheets: 0, skipped: 0 }`;
  - `await loadFacadeElements()`;
  - for each unique `elementId`, find it in `state.facadeElements`; if found `await ensureFacadeElement(element)`; if not found, add its rows to `skipped` and continue;
  - set `state.facadeColor` and `state.facadeOffset` from the payload;
  - call `rebuildFacadeRows(validRows, { openPanel: false })`;
  - count `state.facadeSheets`, show `t('facadeRestored', { n: sheets })` when sheets > 0, and `t('facadeRestorePartial')` when skipped > 0;
  - return `{ rows: validRows.length, sheets, skipped }`.
- In `src/app/90-facade-rows.js`, change `rebuildFacadeRows(paramsList)` to `rebuildFacadeRows(paramsList, { openPanel = true } = {})` and pass `openPanel` to `refreshFacadeSheets(openPanel)`.
- Add `state.facadeRestoring` only if needed to prevent re-entrant restore; default `false`.

- [ ] **Step 4: Implement the thumbnail capture**

In `src/app/91-facade-mode.js`:

- Add `captureFacadeThumbnail({ projectName = '' } = {})` returning a JPEG Blob at 800×500.
- Save and restore: `camera.aspect`, `camera.position`, `camera.quaternion`, `controls.target`, renderer size, and the visibility of `stageGroup`, `gridHelper`, `decoGroup`, `hoverHighlightGroup`, `facadeSelectionGroup`, `facadeMarker`, and `facadeHud` if it is a scene object.
- Set `camera.aspect = 800 / 500`, update the projection, compute the standard fit with `computeFit()`, set the camera position/target, and render.
- Copy the renderer canvas into a 2D canvas with the same background gradient, glow, and vignette used by `downloadPreview`; export JPEG at quality `0.85`.
- Restore all saved state and call `onResize()` after the capture.
- Throw on failure; the caller falls back to `createPlaceholderThumbnail`.

- [ ] **Step 5: Export the new app/debug methods**

In `src/app/99-render-loop.js`:
- add `createFacadeSnapshot`, `restoreFacadeProject`, `captureFacadeThumbnail`, `clearFacadeRows`, `rebuildFacadeRows` to `window.__holzDebug`;
- add `createFacadeSnapshot`, `restoreFacadeProject`, `captureFacadeThumbnail` to the `app` object.

- [ ] **Step 6: Run the test to verify it passes**

Run: `npm run build:app`
Then: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade.spec.js`
Expected: the new test and all existing facade tests pass.

- [ ] **Step 7: Commit**

```bash
git add src/app/91-facade-mode.js src/app/90-facade-rows.js src/core/state.js src/app/99-render-loop.js tests/facade.spec.js
git commit -m "feat: snapshot, restore and capture facade projects"
```

---

### Task 4: Open Facade Projects Over Their Base Model

**Files:**
- Modify: `src/core/state.js`
- Modify: `src/app/80-elements-panel.js`
- Modify: `src/library/library-ui.js`
- Modify: `src/ui/i18n.js`
- Create: `tests/helpers/synthetic-library.js`
- Modify: `tests/import.spec.js`
- Create: `tests/facade-project.spec.js`

**Interfaces:**
- Consumes: `restoreFacadeProject` from Task 3; `loadProjectFiles` from `src/library/project-loader.js`.
- Produces:
  - `state.libraryProject: object | null` — the catalog entry currently open, or `null` for a local model.
  - `handleFiles(rawFiles, context = {})` where `context` is `{ libraryProject, facade }`.
  - `app.loadFiles(files, context)` works with the second argument.
  - `renderLibrary` shows the badge `t('facadeBadge')` for entries with `baseProjectId`.

- [ ] **Step 1: Extract the synthetic-library test helpers**

Move these from `tests/import.spec.js` into `tests/helpers/synthetic-library.js` and export them:

- constants `TEST_PASSWORD`, `TEST_LIBRARY_SALT`, `TEST_TOKEN`, `ORIGIN`;
- `waitForLibrary(page)`;
- `installSyntheticLibrary(page, projects = [])`;
- `installLibraryRoutes(page, library)`;
- `unlockSyntheticLibrary(page, path = '/')` — the optional path lets the facade tests open `/?debug`.

Update `tests/import.spec.js` to import them and delete the local copies. Do not change behavior.

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/import.spec.js`
Expected: same pass/skip counts as before this task.

- [ ] **Step 2: Write the failing load test**

Create `tests/facade-project.spec.js`.

Add a helper `collectGableFacadeSnapshot(page)` that loads the gable fixture locally, places one facade row using the same UI steps as `placeGableFacadeRow`, and returns `createFacadeSnapshot()`.

Then add:

```js
test('opens a facade project by loading the base model and restoring the facade', async ({ page }) => {
  test.setTimeout(180000);
  const snapshot = await collectGableFacadeSnapshot(page);

  const baseProject = {
    id: 'base-1',
    name: 'Gable base',
    version: 'v1',
    thumbnail: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',
    files: [
      { name: 'gable.obj', path: 'tests/fixtures/gable/gable.obj', iv: null, encoding: 'identity' },
      { name: 'gable.mtl', path: 'tests/fixtures/gable/gable.mtl', iv: null, encoding: 'identity' },
    ],
  };
  const facadeProject = {
    id: 'facade-1',
    name: 'Gable — facade',
    version: 'v2',
    baseProjectId: 'base-1',
    facade: snapshot,
    thumbnail: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',
    files: [],
  };

  const library = await installSyntheticLibrary(page, [baseProject, facadeProject]);
  await page.route(`${ORIGIN}/library/projects.json`, (route) => route.fulfill({
    status: 200,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify(library.manifest),
  }));
  await page.route(`${ORIGIN}/library/catalog.bin`, (route) => route.fulfill({
    status: 200,
    headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' },
    body: Buffer.from(library.catalogBase64, 'base64'),
  }));

  await unlockSyntheticLibrary(page, '/?debug');
  await page.locator('.project-card', { hasText: 'Gable — facade' }).click();

  await expect(page.locator('body')).toHaveClass(/has-model/, { timeout: 60000 });
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);
  const expectedBadge = await page.evaluate(async () => {
    const { t } = await import('/src/ui/i18n.js');
    return t('facadeBadge');
  });
  const result = await page.evaluate(() => ({
    rows: globalThis.__holzDebug.state.facadeRows.length,
    sheets: globalThis.__holzDebug.state.facadeSheets.length,
    projectId: globalThis.__holzDebug.state.libraryProject?.id || null,
    badge: document.querySelector('.project-card[data-project="facade-1"] .project-badge')?.textContent || '',
  }));
  expect(result.rows).toBe(1);
  expect(result.sheets).toBeGreaterThan(0);
  expect(result.projectId).toBe('facade-1');
  expect(result.badge).toBe(expectedBadge);
});
```

Add a second test: a facade entry with `baseProjectId: 'missing'` shows the base-missing toast and does not open a model.

Add a third test: a facade entry whose `baseProjectId` points at another facade entry (or at a base entry with `files: []`) shows the base-invalid toast and does not open a model.

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade-project.spec.js`
Expected: FAIL because the loader attempts to load the facade entry itself (no files) and because `state.libraryProject` does not exist.

- [ ] **Step 4: Make the model loaders report success**

In `src/app/80-elements-panel.js`:
- `loadObjModel` and `loadDaeModel` return `true` after `commitModel` and `false` in their catch blocks.
- `loadModel` returns that boolean.
- `handleFiles(rawFiles, context = {})`:
  - keep the existing file filtering and model selection;
  - after `const ok = await loadModel(models[0], files);` return early if `!ok`;
  - on success set `state.libraryProject = context.libraryProject || null`;
  - if `context.facade` exists, `await restoreFacadeProject(context.facade)` inside a try/catch that shows `t('facadeRestoreFailed')`;
  - when a new local model is loaded without context, `state.libraryProject` becomes `null`.
- Leave the "merge extra files into the current model" branch unchanged; it has no library context.

- [ ] **Step 5: Resolve the base project when opening a card**

In `src/library/library-ui.js` `loadLibraryProject`:

```js
const baseProject = project.baseProjectId
  ? state.libraryProjects.find((entry) => entry.id === project.baseProjectId)
  : project;
if (!baseProject) {
  toast(t('libraryBaseMissing'), 'warn', 6000);
  return;
}
if (!Array.isArray(baseProject.files) || !baseProject.files.length || baseProject.baseProjectId) {
  toast(t('libraryBaseInvalid'), 'warn', 6000);
  return;
}
const files = await loadProjectFiles(state.libraryKey, baseProject, card, statusLabel);
setLibraryOpen(false);
await app.loadFiles(files, { libraryProject: project, facade: project.facade || null });
```

- For a normal project, pass `facade: null`, so no restore happens.

- [ ] **Step 6: Add the card badge and state field**

- Add `libraryProject: null` to `src/core/state.js`.
- In `renderLibrary`, set `badge.textContent = project.baseProjectId ? t('facadeBadge') : '3D';` and add a `facade` class to the badge.
- In `styles/library.css`, style `.project-badge.facade` with a blue border/text so it is visibly different.
- Add i18n keys in all three languages: `facadeBadge`, `libraryBaseMissing`, `libraryBaseInvalid`, `facadeRestored`, `facadeRestorePartial`, `facadeRestoreFailed`.

- [ ] **Step 7: Run the tests to verify they pass**

Run: `npm run build:app`
Then: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade-project.spec.js tests/import.spec.js`
Expected: the new load tests pass; the existing import tests keep their pass/skip counts.

- [ ] **Step 8: Commit**

```bash
git add src/core/state.js src/app/80-elements-panel.js src/library/library-ui.js src/ui/i18n.js styles/library.css tests/helpers/synthetic-library.js tests/import.spec.js tests/facade-project.spec.js
git commit -m "feat: open facade projects over their base model"
```

---

### Task 5: Save UI, Dialog, and Card Update

**Files:**
- Modify: `index.html`
- Modify: `src/core/dom.js`
- Modify: `src/ui/i18n.js`
- Modify: `styles/facade.css`
- Create: `src/library/facade-save-ui.js`
- Modify: `src/library/library-ui.js`
- Modify: `tests/facade-project.spec.js`

**Interfaces:**
- Consumes: `saveFacadeProject` from Task 2; `createFacadeSnapshot` and `captureFacadeThumbnail` from Task 3; `state.libraryProject` from Task 4; `ensureImportToken`, `createGitHubImportClient`, `createPlaceholderThumbnail`.
- Produces:
  - `initFacadeSave({ app, getKey, onSaved })`
  - `openFacadeSaveDialog()`
  - `closeFacadeSaveDialog()`
  - `onSaved({ result, thumbnailBlob })` callback in `library-ui.js`.

- [ ] **Step 1: Write the failing save tests**

Extend `tests/facade-project.spec.js` with a `createAdminTokenFixture()` helper:

```js
const key = await deriveKey(TEST_PASSWORD, { salt: TEST_LIBRARY_SALT, iterations: 600000 });
const { record } = await createAdminTokenRecord({
  token: TEST_TOKEN,
  passphrase: 'facade-save-passphrase',
  libraryKey: key,
});
return record;
```

Then add:

Tests must not assume the browser language. Read the expected strings through the app's own `t()`:

```js
async function tr(page, key, vars) {
  return page.evaluate(async ({ key, vars }) => {
    const { t } = await import('/src/ui/i18n.js');
    return t(key, vars);
  }, { key, vars });
}
```

**Test A — create a facade project from a base project.**

1. Collect a gable facade snapshot.
2. Seed the synthetic library with only `baseProject` (gable fixture file paths and a data-URL thumbnail).
3. Install `installLibraryRoutes`; set `github.adminTokenRecord` to the record from above.
4. Unlock the library with `unlockSyntheticLibrary(page, '/?debug')`, open the base card, wait for `has-model`.
5. Place one facade row on the already loaded model (reuse the camera/clicks part of the snapshot helper, not the file input).
6. Click `#btnFacadeSave`.
7. Expect `#facadeSaveOverlay` visible, `#facadeSaveTitle` equals `tr(page, 'facadeSaveCreateTitle')`, `#facadeSaveName` equals `tr(page, 'facadeSaveDefaultName', { name: 'Gable base' })`, and `#btnFacadeSaveSubmit` equals `tr(page, 'facadeSaveCreateAction')`.
8. Fill name `Gable facade`, click `#btnFacadeSaveSubmit`.
9. Expect the toast text to equal `tr(page, 'facadeSaveCreated')`, and the library grid to contain `Gable facade` with badge `tr(page, 'facadeBadge')`.
10. Decrypt `github`'s latest catalog in Node and assert:
    - two projects;
    - the facade project has `baseProjectId === 'base-1'`, `files.length === 0`, `facade.rows.length === 1`;
    - the tree contains `library/catalog.bin`, `library/projects.json`, one `library/p-*/thumb.bin`, and no `000.bin`.
11. Open the library again with `#btnLibrary`, click the `Gable facade` card, wait for `has-model`, and assert `state.libraryProject.id` is the new facade id and `state.facadeRows.length === 1`.

**Test B — re-saving updates the same project.**

1. Continue from Test A in a new test with the same setup, or perform two saves in one test.
2. After the first save, click `#btnFacadeSave` again.
3. Expect `#facadeSaveTitle` equals `tr(page, 'facadeSaveUpdateTitle')` and `#btnFacadeSaveSubmit` equals `tr(page, 'facadeSaveUpdateAction')`.
4. Submit without changing the name.
5. Assert the catalog still has two projects and the facade id is unchanged; the manifest catalog IV changed; the tree still has three entries.

**Test C — local model refuses to save.**

1. Load the gable fixture through `#fileInput` (no library context).
2. Place one facade row.
3. Click `#btnFacadeSave`.
4. Expect the toast text to equal `tr(page, 'facadeSaveLocalOnly')` and `#facadeSaveOverlay` hidden.
5. Assert no GitHub blob/tree/commit request was made (no GitHub routes installed; the request count is zero).

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade-project.spec.js`
Expected: FAIL because `#btnFacadeSave` and `#facadeSaveOverlay` do not exist.

- [ ] **Step 3: Add the save button and dialog markup**

In `index.html`:

- Inside `#facadeElementsPanel`, after the header and before `#facadeGroups`, add:

```html
<div class="facade-save-row">
  <button class="facade-save-action" id="btnFacadeSave" type="button">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/>
      <path d="M17 21v-8H7v8M7 3v5h8"/>
    </svg>
    <span id="btnFacadeSaveLabel">Сохранить фасад</span>
  </button>
</div>
```

- Add the dialog after the facade color overlay:

```html
<section class="facade-offset-overlay" id="facadeSaveOverlay" hidden aria-hidden="true">
  <form class="facade-offset-window facade-save-window" id="facadeSaveForm" autocomplete="off">
    <p class="library-eyebrow">DAE Studio · Library</p>
    <h3 id="facadeSaveTitle">Новый проект с фасадом</h3>
    <p id="facadeSaveSubtitle">Модель не копируется.</p>
    <label class="facade-save-label" id="facadeSaveNameLabel" for="facadeSaveName">Название проекта</label>
    <input class="facade-save-input" id="facadeSaveName" type="text" maxlength="80" spellcheck="false" />
    <p class="facade-save-error" id="facadeSaveError" hidden></p>
    <div class="facade-offset-actions">
      <button class="facade-offset-cancel" id="btnFacadeSaveCancel" type="button">Отмена</button>
      <button class="facade-offset-apply" id="btnFacadeSaveSubmit" type="submit">Сохранить</button>
    </div>
  </form>
</section>
```

- Add a close button in the dialog header or reuse the cancel button; keep Escape working via the form.

- [ ] **Step 4: Add DOM references and styling**

In `src/core/dom.js` add references for:
`facadeSaveOverlay`, `facadeSaveForm`, `facadeSaveTitle`, `facadeSaveSubtitle`, `facadeSaveName`, `facadeSaveNameLabel`, `facadeSaveError`, `btnFacadeSave`, `btnFacadeSaveLabel`, `btnFacadeSaveCancel`, `btnFacadeSaveSubmit`.

In `styles/facade.css` add:
- `.facade-save-row` (padding, border-bottom);
- `.facade-save-action` (full-width button, icon + label, accent border);
- `.facade-save-window` (width min(460px, 100%));
- `.facade-save-label` (top margin, muted mono label);
- `.facade-save-input` (full width, same border/background/focus as `.facade-offset-input`);
- `.facade-save-error` (red text, margin);
- disabled states for the submit button.

- [ ] **Step 5: Add i18n strings**

Add keys in all three language blocks of `src/ui/i18n.js`:

- `facadeSaveButton`
- `facadeSaveCreateTitle`
- `facadeSaveUpdateTitle`
- `facadeSaveSubtitle` with `{base}`
- `facadeSaveNameLabel`
- `facadeSaveCreateAction`
- `facadeSaveUpdateAction`
- `facadeSaveDefaultName` with `{name}`
- `facadeSaveCreated`
- `facadeSaveUpdated`
- `facadeSaveLocalOnly`
- `facadeSaveEmpty`
- `facadeSaveLocked`
- `facadeSaveFailed` with `{message}`
- `facadeSaveBadge` if not already covered by `facadeBadge`.

Also update `applyLanguage` in `src/app/20-layout-help.js` to set the static save button label, dialog name label, and cancel label.

- [ ] **Step 6: Implement the save UI module**

Create `src/library/facade-save-ui.js`:

```js
export function initFacadeSave({ app, getKey, onSaved }) { ... }
export function openFacadeSaveDialog() { ... }
export function closeFacadeSaveDialog() { ... }
```

Behavior:

- `openFacadeSaveDialog` validates in this order:
  1. `state.hasModel` and `state.facadeRows.length > 0`;
  2. `state.libraryProject` exists (otherwise `facadeSaveLocalOnly`);
  3. `getKey()` returns a key (otherwise `facadeSaveLocked`).
- Compute `updating = Boolean(state.libraryProject.baseProjectId)`;
  `baseId = state.libraryProject.baseProjectId || state.libraryProject.id`;
  `baseName = state.libraryProjects.find((entry) => entry.id === baseId)?.name || state.libraryProject.name`.
- Set title/subtitle/action from the update/create keys; default name is the current name when updating, or `t('facadeSaveDefaultName', { name: baseName })` when creating.
- On submit:
  - trim the name and reject empty/over-80;
  - `const facade = app.createFacadeSnapshot()`; reject `null`;
  - `const thumbnailBlob = await app.captureFacadeThumbnail({ projectName: name }).catch(() => createPlaceholderThumbnail(name));`
  - `const token = await ensureImportToken(); const api = createGitHubImportClient({ token });`
  - call `saveFacadeProject({ projectId: updating ? state.libraryProject.id : null, baseProjectId: baseId, name, facade, key, api, thumbnailBlob })`;
  - call `onSaved({ result, thumbnailBlob })`;
  - close the dialog and toast `facadeSaveCreated` or `facadeSaveUpdated`;
  - on error show `t('facadeSaveFailed', { message: error.message })` inside the dialog and keep it open.
- Bind click, submit, cancel, overlay click, and Escape handlers once in `initFacadeSave`.

- [ ] **Step 7: Wire the save UI into the library**

In `src/library/library-ui.js`:

- Import `initFacadeSave`.
- Add a module-level `const freshThumbs = new Map();`.
- In `renderLibrary`, before the normal thumbnail branches:
  ```js
  const fresh = freshThumbs.get(project.id);
  if (fresh) {
    const url = URL.createObjectURL(fresh);
    state.libraryThumbUrls.push(url);
    image.src = url;
  } else if (typeof project.thumbnail === 'string') { ... }
  ```
- Call `initFacadeSave` in `initLibrary`:
  ```js
  initFacadeSave({
    app,
    getKey: () => state.libraryKey,
    onSaved: ({ result, thumbnailBlob }) => {
      state.libraryCatalog = result.catalog;
      state.libraryProjects = result.catalog.projects;
      state.libraryProject = result.project;
      freshThumbs.set(result.project.id, thumbnailBlob);
      renderLibrary(state.libraryProjects);
    },
  });
  ```
- After a create, `state.libraryProject` becomes the new facade project, so the next save updates it.
- In `commitRename`, after a successful rename, if `state.libraryProject?.id === project.id`, update `state.libraryProject.name` from the returned catalog so a later save dialog is not prefilled with the old name.

- [ ] **Step 8: Run the tests to verify they pass**

Run: `npm run build:app`
Then: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade-project.spec.js`
Expected: the create, update, and local-refusal tests pass.

- [ ] **Step 9: Commit**

```bash
git add index.html src/core/dom.js src/ui/i18n.js src/app/20-layout-help.js styles/facade.css src/library/facade-save-ui.js src/library/library-ui.js tests/facade-project.spec.js
git commit -m "feat: save facade projects from the facade panel"
```

---

### Task 6: Full Verification, Generated Bundle, and Deployment

**Files:**
- Modify: `src/main.js` (generated)
- Modify: `index.html` (generated version query)
- Modify: `.superpowers/sdd/admin-token-storage/progress.md`

**Interfaces:**
- Consumes: all previous tasks.
- Produces: a deployed, verified feature in both repositories.

- [ ] **Step 1: Build the generated app bundle**

Run: `npm run build:app`
Expected: `src/main.js built from 13 source parts (v=...)`; `index.html` references the new version.

- [ ] **Step 2: Run the unit tests**

Run: `npm test`
Expected: all unit tests pass, including the new `facade-payload` and `save-facade-project` tests.

- [ ] **Step 3: Run lint**

Run: `npm run lint`
Expected: 0 errors (existing warnings are acceptable).

- [ ] **Step 4: Run the full Playwright suite**

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs"`
Expected: all tests pass; the pre-existing six skips may remain.

- [ ] **Step 5: Review the diff and commit the generated bundle**

Run: `git status --short` and `git diff --stat`.
Confirm `src/main.js` and `index.html` only contain generated changes and that no token or password appears in the diff.

```bash
git add src/main.js index.html .superpowers/sdd/admin-token-storage/progress.md
git commit -m "chore: build the facade project bundle"
```

- [ ] **Step 6: Push both repositories**

Push the branch to `btpikprojects/holzviewer` and `LorenzoDrake/holzviewer-source` using the same temporary push helper as the previous deployment, or the cached credential for the source repository. Never print, write, or persist the token.

Verify:

```bash
git ls-remote origin refs/heads/main
git ls-remote https://github.com/LorenzoDrake/holzviewer-source.git refs/heads/main
```

Expected: both SHAs are the new commit.

If no push-capable token is available, stop and ask the user to provide the push method instead of guessing.

- [ ] **Step 7: Verify GitHub Pages**

Run:

```bash
gh api repos/btpikprojects/holzviewer/pages/builds/latest --jq '[.status,.commit] | @tsv'
```

Expected: `built` and the new commit SHA.

- [ ] **Step 8: Live smoke check**

Open `https://btpikprojects.github.io/holzviewer/?debug` in the Playwright Edge config and assert:

- no page errors;
- `__holzDebug` exists;
- the loaded `src/main.js` version matches the build;
- opening the library still shows the existing cards;
- opening a normal project loads it without facade rows;
- if the library password and auto-loaded token are available, open a base project, place a facade, save it, reload the page, open the facade card, and verify the rows restore and the camera stays responsive. If those credentials are not available, ask the user to perform this final live save check.

- [ ] **Step 9: Update the implementation ledger and stop the dev server**

Append to `.superpowers/sdd/admin-token-storage/progress.md`:

- the feature commit and build version;
- the catalog schema decision (`baseProjectId`, `facade`, `files: []`);
- the test counts;
- the deployment SHAs and Pages build status;
- any live check limitation.

Stop any dev server on port 8123.

---

## Self-Review Notes

- Spec coverage: data model -> Tasks 1–2; save controller -> Task 2; snapshot/restore/thumbnail -> Task 3; base resolution and auto-restore -> Task 4; save dialog/card update -> Task 5; verification/deployment -> Task 6.
- Review Focus tests: base missing/invalid -> Task 4; unknown element/corrupt payload -> Tasks 1 and 3; local save refusal -> Task 5; update same id -> Tasks 2 and 5; camera/renderer restore -> Task 3.
- Interface names are consistent across tasks: `createFacadePayload`, `normalizeFacadePayload`, `saveFacadeProject`, `createFacadeSnapshot`, `restoreFacadeProject`, `captureFacadeThumbnail`, `initFacadeSave`, `state.libraryProject`.
- No task duplicates model files into a facade project or changes the catalog version/AAD.
