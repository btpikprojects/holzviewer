import { test, expect } from '@playwright/test';
import {
  ORIGIN,
  TEST_PASSWORD,
  installLibraryRoutes,
  installSyntheticLibrary,
  unlockSyntheticLibrary,
  waitForLibrary,
} from './helpers/synthetic-library.js';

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

test('cards copy direct links and the project name replaces the file name', async ({ page, context }) => {
  test.setTimeout(120000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN });
  await useRussian(page);
  const project = makeProject();
  const library = await installSyntheticLibrary(page, [project]);
  await installLibraryRoutes(page, library);
  await unlockSyntheticLibrary(page);

  const card = page.locator('.project-card[data-project="object-a"]');
  await expect(card).toContainText('Объект Альфа');
  await card.locator('.project-link').click();
  await expect(page.locator('#toast')).toContainText('Ссылка скопирована');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(`${ORIGIN}/?project=object-a`);
  await expect(page.locator('body')).not.toHaveClass(/has-model/);

  await card.locator('.project-name-text').click();
  await expect(page.locator('body')).toHaveClass(/has-model/, { timeout: 60000 });
  await expect(page.locator('#fileName')).toHaveText('Объект Альфа');
  await expect(page).toHaveTitle('Объект Альфа - ParkPlan Studio');
  await expect(page).toHaveURL(/[?&]project=object-a/);
  await expect(page.locator('#btnProjectLink')).toBeVisible();

  await page.evaluate(() => navigator.clipboard.writeText('sentinel'));
  await page.locator('#btnProjectLink').click();
  await expect(page.locator('#toast')).toContainText('Ссылка скопирована');
  expect(await page.evaluate(() => navigator.clipboard.readText()))
    .toBe(`${ORIGIN}/?project=object-a`);

  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/clash/audit.obj',
    'tests/fixtures/clash/audit.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await expect(page.locator('#fileName')).toHaveText('audit.obj');
  expect(page.url()).not.toContain('project=');
  await expect(page.locator('#btnProjectLink')).toBeHidden();
});

test('a direct link opens the lock screen and then loads the project automatically', async ({ page }) => {
  test.setTimeout(120000);
  await useRussian(page);
  const library = await installSyntheticLibrary(page, [makeProject()]);
  await installLibraryRoutes(page, library);

  await page.goto('/?project=object-a');
  await expect(page.locator('#libraryLock')).toBeVisible();
  await expect(page.locator('#libraryGrid')).toBeHidden();
  await page.locator('#libraryPassword').fill(TEST_PASSWORD);
  await page.locator('#libraryUnlockButton').click();

  await expect(page.locator('body')).toHaveClass(/has-model/, { timeout: 60000 });
  await expect(page.locator('#fileName')).toHaveText('Объект Альфа');
  await expect(page.locator('body')).not.toHaveClass(/library-open/);
  await expect(page).toHaveURL(/[?&]project=object-a/);
});

test('a remembered key opens the direct link without the library', async ({ page }) => {
  test.setTimeout(120000);
  await useRussian(page);
  const library = await installSyntheticLibrary(page, [makeProject()]);
  await installLibraryRoutes(page, library);

  await page.goto('/');
  await waitForLibrary(page);
  await page.locator('#libraryPassword').fill(TEST_PASSWORD);
  await page.locator('#libraryRemember').check();
  await page.locator('#libraryUnlockButton').click();
  await expect(page.locator('#libraryGrid')).toBeVisible({ timeout: 30000 });

  await page.goto('/?project=object-a');
  await expect(page.locator('body')).toHaveClass(/has-model/, { timeout: 60000 });
  await expect(page.locator('#fileName')).toHaveText('Объект Альфа');
  await expect(page.locator('body')).not.toHaveClass(/library-open/);
  await expect(page.locator('#libraryLock')).toBeHidden();
  await expect(page.locator('#btnProjectLink')).toBeVisible();
});

test('a direct link to a missing project warns and keeps the library open', async ({ page }) => {
  test.setTimeout(120000);
  await useRussian(page);
  const library = await installSyntheticLibrary(page, [makeProject()]);
  await installLibraryRoutes(page, library);

  await page.goto('/?project=missing-id');
  await expect(page.locator('#libraryLock')).toBeVisible();
  await page.locator('#libraryPassword').fill(TEST_PASSWORD);
  await page.locator('#libraryUnlockButton').click();

  await expect(page.locator('#toast')).toContainText('Проект по ссылке не найден');
  await expect(page.locator('#libraryGrid')).toBeVisible();
  await expect(page.locator('.project-card')).toHaveCount(1);
  await expect(page.locator('body')).not.toHaveClass(/has-model/);
  expect(page.url()).not.toContain('project=');
});
