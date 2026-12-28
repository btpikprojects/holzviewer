import { test, expect } from '@playwright/test';
import {
  ORIGIN,
  TEST_LIBRARY_SALT,
  TEST_PASSWORD,
  installLibraryRoutes,
  installSyntheticLibrary,
  unlockSyntheticLibrary,
} from './helpers/synthetic-library.js';
import { deriveKey, exportRawKey } from '../src/security/crypto.js';
import { encodeViewToken } from '../src/core/share-link.js';

const THUMB = 'data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27/%3E';

function makeProject(overrides = {}) {
  return {
    id: 'object-a',
    name: 'Объект Альфа',
    version: 'v1',
    thumbnail: THUMB,
    files: [
      { name: 'gable.obj', path: 'tests/fixtures/gable/gable.obj', iv: null, encoding: 'identity' },
      { name: 'gable.mtl', path: 'tests/fixtures/gable/gable.mtl', iv: null, encoding: 'identity' },
    ],
    ...overrides,
  };
}

async function useRussian(page) {
  await page.addInitScript(() => {
    try { localStorage.setItem('daeStudioLang', 'ru'); } catch {}
  });
}

test('a view-only link copied from a card opens without a password and blocks editing', async ({ page, context, browser }) => {
  test.setTimeout(180000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN });
  await useRussian(page);
  const library = await installSyntheticLibrary(page, [makeProject()]);
  await installLibraryRoutes(page, library);
  await unlockSyntheticLibrary(page);

  const card = page.locator('.project-card[data-project="object-a"]');
  await card.locator('.project-view-link').click();
  await expect(page.locator('#toast')).toContainText('Ссылка для просмотра скопирована');
  const viewUrl = await page.evaluate(() => navigator.clipboard.readText());
  expect(viewUrl).toMatch(/^http:\/\/127\.0\.0\.1:8123\/\?project=object-a#view=[A-Za-z0-9_-]{43}$/);
  await expect(page.locator('body')).not.toHaveClass(/has-model/);

  const viewer = await browser.newContext();
  await viewer.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN });
  const viewerPage = await viewer.newPage();
  await useRussian(viewerPage);
  const viewerGithub = await installLibraryRoutes(viewerPage, library);
  await viewerPage.goto(viewUrl);

  await expect(viewerPage.locator('body')).toHaveClass(/has-model/, { timeout: 60000 });
  await expect(viewerPage.locator('body')).toHaveClass(/view-only/);
  await expect(viewerPage.locator('#fileName')).toHaveText('Объект Альфа');
  await expect(viewerPage).toHaveURL(/[?&]project=object-a/);
  await expect(viewerPage).toHaveURL(/#view=[A-Za-z0-9_-]{43}/);
  await expect(viewerPage.locator('body')).not.toHaveClass(/library-open/);
  await expect(viewerPage.locator('#libraryLock')).toBeHidden();
  await expect(viewerPage.locator('#btnViewLink')).toBeVisible();

  for (const selector of [
    '#btnLibrary',
    '#btnFacade',
    '#btnSidewalk',
    '#btnCameras',
    '#btnCameraView',
    '#btnCameraCoverage',
    '.top-actions .open-btn',
    '#btnProjectLink',
    '#btnImportProject',
    '#btnLibraryTrash',
    '#btnLibraryLock',
  ]) {
    await expect(viewerPage.locator(selector)).toBeHidden();
  }

  // Read-only tools keep working: ruler and the Elements panel.
  await viewerPage.locator('#btnRuler').click();
  await expect(viewerPage.locator('body')).toHaveClass(/ruler-active/);
  await expect(viewerPage.locator('#rulerHud')).toHaveAttribute('aria-hidden', 'false');
  await viewerPage.locator('#btnRuler').click();
  await expect(viewerPage.locator('body')).not.toHaveClass(/ruler-active/);

  // The view-only tab copies the same view link again from the filebar.
  await viewerPage.locator('#btnViewLink').click();
  await expect(viewerPage.locator('#toast')).toContainText('Ссылка для просмотра скопирована');
  expect(await viewerPage.evaluate(() => navigator.clipboard.readText())).toBe(viewUrl);

  await viewerPage.locator('#btnElements').click();
  await expect(viewerPage.locator('#elementsPanel')).toHaveClass(/open/);
  await viewerPage.locator('#elementsList .element-group-head').first().click();
  await expect(viewerPage.locator('#elementsList .element-item').first()).toBeVisible();

  // Opening local files is blocked and the project stays loaded.
  await viewerPage.locator('#fileInput').setInputFiles([
    'tests/fixtures/clash/audit.obj',
    'tests/fixtures/clash/audit.mtl',
  ]);
  await expect(viewerPage.locator('#toast')).toContainText('В режиме просмотра');
  await expect(viewerPage.locator('#fileName')).toHaveText('Объект Альфа');
  expect(viewerGithub.tokenRequests).toBe(0);
  expect(viewerGithub.requests).toEqual([]);
  await viewer.close();
});

test('the filebar view-link button copies a view-only link for the open project', async ({ page, context }) => {
  test.setTimeout(120000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN });
  await useRussian(page);
  const library = await installSyntheticLibrary(page, [makeProject()]);
  await installLibraryRoutes(page, library);
  await unlockSyntheticLibrary(page);

  await page.locator('.project-card[data-project="object-a"] .project-name-text').click();
  await expect(page.locator('body')).toHaveClass(/has-model/, { timeout: 60000 });
  await expect(page.locator('#btnProjectLink')).toBeVisible();
  await expect(page.locator('#btnViewLink')).toBeVisible();

  await page.evaluate(() => navigator.clipboard.writeText('sentinel'));
  await page.locator('#btnViewLink').click();
  await expect(page.locator('#toast')).toContainText('Ссылка для просмотра скопирована');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^http:\/\/127\.0\.0\.1:8123\/\?project=object-a#view=[A-Za-z0-9_-]{43}$/);
});

test('a view-only link defaults to German when no language was chosen', async ({ page }) => {
  test.setTimeout(120000);
  const library = await installSyntheticLibrary(page, [makeProject()]);
  await installLibraryRoutes(page, library);
  const key = await deriveKey(TEST_PASSWORD, {
    salt: TEST_LIBRARY_SALT,
    iterations: 600000,
  });
  const token = encodeViewToken(await exportRawKey(key));

  await page.goto(`/?project=object-a#view=${token}`);
  await expect(page.locator('body')).toHaveClass(/has-model/, { timeout: 60000 });
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.locator('#btnViewLink')).toHaveAttribute('title', 'Betrachtungslink kopieren');

  await page.locator('#langCurrent').click();
  await page.locator('.lang-option[data-lang="ru"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('#btnViewLink')).toHaveAttribute('title', 'Скопировать ссылку для просмотра');
});

test('an invalid view token shows an error instead of opening the project', async ({ page }) => {
  test.setTimeout(120000);
  await useRussian(page);
  const library = await installSyntheticLibrary(page, [makeProject()]);
  await installLibraryRoutes(page, library);

  await page.goto(`/?project=object-a#view=${'A'.repeat(43)}`);
  await expect(page.locator('#libraryLock')).toBeVisible();
  await expect(page.locator('#libraryLockError')).toContainText('недействительна');
  await expect(page.locator('body')).not.toHaveClass(/has-model/);
  await expect(page.locator('body')).not.toHaveClass(/view-only/);
  await expect(page.locator('#btnLibrary')).toBeVisible();
  expect(page.url()).not.toContain('#view=');
});
