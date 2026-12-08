import { test, expect } from '@playwright/test';
import {
  ORIGIN,
  installSyntheticLibrary,
  unlockSyntheticLibrary,
} from './helpers/synthetic-library.js';
import { collectGableFacadeSnapshot } from './helpers/facade-ui.js';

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

async function expectedLabel(page, key) {
  return page.evaluate(async (labelKey) => {
    const { t } = await import('/src/ui/i18n.js');
    return t(labelKey);
  }, key);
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
