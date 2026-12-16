import { test, expect } from '@playwright/test';
import {
  ORIGIN,
  TEST_LIBRARY_SALT,
  TEST_PASSWORD,
  TEST_TOKEN,
  installLibraryRoutes,
  installSyntheticLibrary,
  unlockSyntheticLibrary,
} from './helpers/synthetic-library.js';
import {
  collectGableFacadeSnapshot,
  placeFacadeRowOnGable,
  placeGableFacadeRow,
} from './helpers/facade-ui.js';
import { createAdminTokenRecord } from '../src/library/import/admin-token.js';
import { decryptJson, deriveKey } from '../src/security/crypto.js';

const THUMB = 'data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27/%3E';

async function routeSyntheticManifest(page, library) {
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
}

function makeBaseProject(overrides = {}) {
  return {
    id: 'base-1',
    name: 'Gable base',
    version: 'v1',
    thumbnail: THUMB,
    files: [
      { name: 'gable.obj', path: 'tests/fixtures/gable/gable.obj', iv: null, encoding: 'identity' },
      { name: 'gable.mtl', path: 'tests/fixtures/gable/gable.mtl', iv: null, encoding: 'identity' },
    ],
    ...overrides,
  };
}

function makeFacadeProject(snapshot, overrides = {}) {
  return {
    id: 'facade-1',
    name: 'Gable — facade',
    version: 'v2',
    baseProjectId: 'base-1',
    facade: snapshot,
    thumbnail: THUMB,
    files: [],
    ...overrides,
  };
}

async function expectedLabel(page, key, vars = {}) {
  return page.evaluate(async ({ labelKey, labelVars }) => {
    const { t } = await import('/src/ui/i18n.js');
    return t(labelKey, labelVars);
  }, { labelKey: key, labelVars: vars });
}

async function adminTokenFixture() {
  const key = await deriveKey(TEST_PASSWORD, { salt: TEST_LIBRARY_SALT, iterations: 600000 });
  const { record } = await createAdminTokenRecord({
    token: TEST_TOKEN,
    passphrase: 'facade-save-passphrase',
    libraryKey: key,
  });
  return { key, record };
}

async function prepareFacadeSave(page, options = {}) {
  test.setTimeout(180000);
  const library = await installSyntheticLibrary(page, [makeBaseProject()]);
  const github = await installLibraryRoutes(page, library, options);
  const { key, record } = await adminTokenFixture();
  github.adminTokenRecord = record;

  await unlockSyntheticLibrary(page, '/?debug');
  await page.locator('.project-card[data-project="base-1"]').click();
  await expect(page.locator('body')).toHaveClass(/has-model/, { timeout: 60000 });
  await placeFacadeRowOnGable(page);

  return { library, github, key };
}

async function readCommittedCatalog(library, key) {
  assertManifest(library.manifest);
  return decryptJson(
    key,
    library.manifest.catalog.iv,
    Buffer.from(library.catalogBase64, 'base64'),
    'library-catalog-v3',
  );
}

function assertManifest(manifest) {
  if (!manifest?.catalog?.iv) throw new Error('The synthetic manifest has no catalog IV.');
}

async function openSaveDialog(page) {
  await page.locator('#btnFacadeSave').click();
  await expect(page.locator('#facadeSaveOverlay')).toBeVisible();
}

test('opens a facade project by loading the base model and restoring the facade', async ({ page }) => {
  test.setTimeout(180000);
  const snapshot = await collectGableFacadeSnapshot(page);
  const library = await installSyntheticLibrary(page, [
    makeBaseProject(),
    makeFacadeProject(snapshot),
  ]);
  await routeSyntheticManifest(page, library);

  await unlockSyntheticLibrary(page, '/?debug');
  await page.locator('.project-card[data-project="facade-1"]').click();

  await expect(page.locator('body')).toHaveClass(/has-model/, { timeout: 60000 });
  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length),
  ).toBe(1);

  const expectedBadge = await expectedLabel(page, 'facadeBadge');
  const result = await page.evaluate(() => ({
    rows: globalThis.__holzDebug.state.facadeRows.length,
    sheets: globalThis.__holzDebug.state.facadeSheets.length,
    projectId: globalThis.__holzDebug.state.libraryProject?.id || null,
    badge: globalThis.document.querySelector('.project-card[data-project="facade-1"] .project-badge')?.textContent || '',
  }));

  expect(result.rows).toBe(1);
  expect(result.sheets).toBeGreaterThan(0);
  expect(result.projectId).toBe('facade-1');
  expect(result.badge).toBe(expectedBadge);
});

test('refuses a facade project whose base project is missing', async ({ page }) => {
  test.setTimeout(120000);
  const snapshot = await collectGableFacadeSnapshot(page);
  const library = await installSyntheticLibrary(page, [
    makeBaseProject(),
    makeFacadeProject(snapshot, { baseProjectId: 'missing' }),
  ]);
  await routeSyntheticManifest(page, library);

  await unlockSyntheticLibrary(page, '/?debug');
  const expected = await expectedLabel(page, 'libraryBaseMissing');
  await page.locator('.project-card[data-project="facade-1"]').click();

  await expect.poll(
    () => page.locator('#toastText').textContent(),
    { timeout: 5000 },
  ).toBe(expected);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.hasModel)).toBe(false);
});

test('refuses a facade project whose base project has no files', async ({ page }) => {
  test.setTimeout(120000);
  const snapshot = await collectGableFacadeSnapshot(page);
  const library = await installSyntheticLibrary(page, [
    makeBaseProject({ files: [] }),
    makeFacadeProject(snapshot),
  ]);
  await routeSyntheticManifest(page, library);

  await unlockSyntheticLibrary(page, '/?debug');
  const expected = await expectedLabel(page, 'libraryBaseInvalid');
  await page.locator('.project-card[data-project="facade-1"]').click();

  await expect.poll(
    () => page.locator('#toastText').textContent(),
    { timeout: 5000 },
  ).toBe(expected);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.hasModel)).toBe(false);
});

test('creates a facade project from the base project', async ({ page }) => {
  const { library, github, key } = await prepareFacadeSave(page);

  const createTitle = await expectedLabel(page, 'facadeSaveCreateTitle');
  const createAction = await expectedLabel(page, 'facadeSaveCreateAction');
  const defaultName = await expectedLabel(page, 'facadeSaveDefaultName', { name: 'Gable base' });
  const createdToast = await expectedLabel(page, 'facadeSaveCreated');
  const badge = await expectedLabel(page, 'facadeBadge');

  await openSaveDialog(page);
  await expect(page.locator('#facadeSaveTitle')).toHaveText(createTitle);
  await expect(page.locator('#facadeSaveName')).toHaveValue(defaultName);
  await expect(page.locator('#btnFacadeSaveSubmit')).toHaveText(createAction);

  await page.locator('#facadeSaveName').fill('Gable facade');
  await page.locator('#btnFacadeSaveSubmit').click();

  await expect.poll(
    () => page.locator('#toastText').textContent(),
    { timeout: 30000 },
  ).toBe(createdToast);

  const catalog = await readCommittedCatalog(library, key);
  const facade = catalog.projects.find((project) => project.baseProjectId === 'base-1');
  expect(facade).toBeTruthy();
  expect(facade.name).toBe('Gable facade');
  expect(facade.files).toEqual([]);
  expect(facade.facade.rows.length).toBe(1);
  expect(catalog.projects.length).toBe(2);

  expect(github.treePaths).toContain('library/catalog.bin');
  expect(github.treePaths).toContain('library/projects.json');
  expect(github.treePaths.some((path) => /^library\/p-[0-9a-f]+\/thumb\.bin$/.test(path))).toBe(true);
  expect(github.treePaths.some((path) => path.endsWith('000.bin'))).toBe(false);

  await expect(
    page.locator(`.project-card[data-project="${facade.id}"] .project-badge`),
  ).toHaveText(badge);

  await page.locator('#btnLibrary').click();
  await expect(page.locator('#libraryGrid')).toBeVisible();
  await page.locator(`.project-card[data-project="${facade.id}"]`).click();
  await expect(page.locator('body')).toHaveClass(/has-model/, { timeout: 60000 });
  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.libraryProject?.id || null),
  ).toBe(facade.id);
  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length),
  ).toBe(1);
});

test('saves a facade project when the catalog exceeds the contents API inline limit', async ({ page }) => {
  const { library, github, key } = await prepareFacadeSave(page, { largeCatalog: true });
  const createdToast = await expectedLabel(page, 'facadeSaveCreated');

  await openSaveDialog(page);
  await page.locator('#facadeSaveName').fill('Large catalog facade');
  await page.locator('#btnFacadeSaveSubmit').click();
  await expect.poll(
    () => page.locator('#toastText').textContent(),
    { timeout: 30000 },
  ).toBe(createdToast);

  expect(github.requests.some((entry) => (
    entry.method === 'GET' && entry.path.endsWith('/git/blobs/catalog-blob-sha')
  ))).toBe(true);
  const catalog = await readCommittedCatalog(library, key);
  expect(catalog.projects.some((project) => (
    project.baseProjectId === 'base-1' && project.name === 'Large catalog facade'
  ))).toBe(true);
});

test('re-saving updates the same facade project', async ({ page }) => {
  const { library, github, key } = await prepareFacadeSave(page);

  const createdToast = await expectedLabel(page, 'facadeSaveCreated');
  const updatedToast = await expectedLabel(page, 'facadeSaveUpdated');
  const updateTitle = await expectedLabel(page, 'facadeSaveUpdateTitle');
  const updateAction = await expectedLabel(page, 'facadeSaveUpdateAction');

  await openSaveDialog(page);
  await page.locator('#facadeSaveName').fill('Gable facade');
  await page.locator('#btnFacadeSaveSubmit').click();
  await expect.poll(
    () => page.locator('#toastText').textContent(),
    { timeout: 30000 },
  ).toBe(createdToast);

  const firstCatalog = await readCommittedCatalog(library, key);
  const facade = firstCatalog.projects.find((project) => project.baseProjectId === 'base-1');
  const firstIv = library.manifest.catalog.iv;

  await openSaveDialog(page);
  await expect(page.locator('#facadeSaveTitle')).toHaveText(updateTitle);
  await expect(page.locator('#facadeSaveName')).toHaveValue('Gable facade');
  await expect(page.locator('#btnFacadeSaveSubmit')).toHaveText(updateAction);
  await page.locator('#btnFacadeSaveSubmit').click();
  await expect.poll(
    () => page.locator('#toastText').textContent(),
    { timeout: 30000 },
  ).toBe(updatedToast);

  const updatedCatalog = await readCommittedCatalog(library, key);
  const updated = updatedCatalog.projects.find((project) => project.baseProjectId === 'base-1');
  expect(updatedCatalog.projects.length).toBe(2);
  expect(updated.id).toBe(facade.id);
  expect(updated.name).toBe('Gable facade');
  expect(library.manifest.catalog.iv).not.toBe(firstIv);
  expect(github.treePaths.filter((path) => path === 'library/catalog.bin').length).toBe(2);
});

test('refuses to save a facade on a local model', async ({ page }) => {
  test.setTimeout(120000);
  await placeGableFacadeRow(page);

  const localOnly = await expectedLabel(page, 'facadeSaveLocalOnly');
  await page.locator('#btnFacadeSave').click();

  await expect.poll(
    () => page.locator('#toastText').textContent(),
    { timeout: 5000 },
  ).toBe(localOnly);
  await expect(page.locator('#facadeSaveOverlay')).toBeHidden();
  expect(await page.evaluate(() => globalThis.__holzDebug.state.libraryProject)).toBe(null);
});

test('shows a validation error for a corrupted facade payload', async ({ page }) => {
  const { github } = await prepareFacadeSave(page);

  await page.evaluate(() => {
    globalThis.__holzDebug.state.facadeRows[0].params.origin[1] = NaN;
  });
  await openSaveDialog(page);
  await page.locator('#btnFacadeSaveSubmit').click();

  await expect(page.locator('#facadeSaveError')).toBeVisible();
  await expect(page.locator('#facadeSaveOverlay')).toBeVisible();
  expect(github.count('POST', '/git/blobs')).toBe(0);
});

test('Delete does not remove a sheet while the save dialog is open', async ({ page }) => {
  await prepareFacadeSave(page);

  await page.locator('.facade-elements-group-head').first().click();
  await expect(page.locator('.facade-sheet-row').first()).toBeVisible();
  await page.locator('.facade-sheet-item').first().click();
  const before = await page.evaluate(() => globalThis.__holzDebug.state.facadeSheets.length);

  await page.locator('#btnFacadeSave').click();
  await expect(page.locator('#facadeSaveOverlay')).toBeVisible();
  await page.locator('#btnFacadeSaveSubmit').focus();
  await page.keyboard.press('Delete');
  await page.waitForTimeout(200);

  expect(await page.evaluate(() => globalThis.__holzDebug.state.facadeSheets.length)).toBe(before);
  await page.locator('#btnFacadeSaveCancel').click();
  await expect(page.locator('#facadeSaveOverlay')).toBeHidden();
});
