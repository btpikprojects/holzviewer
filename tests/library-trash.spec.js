import { test, expect } from '@playwright/test';
import {
  TEST_LIBRARY_SALT,
  TEST_PASSWORD,
  TEST_TOKEN,
  installLibraryRoutes,
  installSyntheticLibrary,
  unlockSyntheticLibrary,
} from './helpers/synthetic-library.js';
import { createAdminTokenRecord } from '../src/library/import/admin-token.js';
import { deriveKey } from '../src/security/crypto.js';

const THUMB = 'data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27/%3E';
const DAY = 24 * 60 * 60 * 1000;

async function adminTokenRecord() {
  const key = await deriveKey(TEST_PASSWORD, {
    salt: TEST_LIBRARY_SALT,
    iterations: 600000,
  });
  const { record } = await createAdminTokenRecord({
    token: TEST_TOKEN,
    passphrase: 'trash-test-passphrase',
    libraryKey: key,
  });
  return record;
}

async function useRussian(page) {
  await page.addInitScript(() => {
    try { localStorage.setItem('daeStudioLang', 'ru'); } catch {}
  });
}

function makeBase(id, name) {
  return {
    id,
    name,
    version: 'v1',
    thumbnail: THUMB,
    files: [
      { name: 'model.dae', path: `library/p-${id}/000.bin`, iv: 'iv-0', encoding: 'identity', size: 12 },
      { name: 'texture.jpg', path: `library/p-${id}/001.bin`, iv: 'iv-1', encoding: 'identity', size: 8 },
    ],
  };
}

function makeFacade(id, name, baseProjectId) {
  return {
    id,
    name,
    version: 'v1',
    baseProjectId,
    facade: { rows: [] },
    files: [],
    thumbnail: { path: `library/p-${id}/thumb.bin`, iv: 'thumb-iv' },
  };
}

test('projects move to trash, restore and purge permanently with their files', async ({ page }) => {
  test.setTimeout(180000);
  await useRussian(page);
  const library = await installSyntheticLibrary(page, [
    makeBase('object-a', 'Объект Альфа'),
    makeFacade('facade-a', 'Объект Альфа — фасад', 'object-a'),
    makeBase('object-b', 'Объект Бета'),
  ]);
  const github = await installLibraryRoutes(page, library);
  github.adminTokenRecord = await adminTokenRecord();
  github.blobPaths.set('library/p-object-a/000.bin', 'blob-existing-0');
  github.blobs.set('blob-existing-0', 'AAAA');
  await unlockSyntheticLibrary(page);

  const activeCards = page.locator('.project-card');
  await expect(activeCards).toHaveCount(3);

  // Deleting a base project warns that its facade project goes with it.
  await page.locator('.project-card[data-project="object-a"] .project-delete').click();
  await expect(page.locator('#libraryConfirmOverlay')).toBeVisible();
  await expect(page.locator('#libraryConfirmText')).toContainText('Объект Альфа');
  await expect(page.locator('#libraryConfirmText')).toContainText('(1)');
  await page.locator('#libraryConfirmOk').click();
  await expect(page.locator('#toast')).toContainText('перемещён в корзину');
  await expect(page.locator('#libraryConfirmOverlay')).toBeHidden();
  await expect(activeCards).toHaveCount(1);
  await expect(page.locator('.project-card[data-project="object-b"]')).toBeVisible();
  await expect(page.locator('#btnLibraryTrash')).toContainText('Корзина · 2');
  expect(github.deletedPaths).toEqual([]);

  // Trash view: the facade cannot be restored until its base returns.
  await page.locator('#btnLibraryTrash').click();
  const trashCards = page.locator('.trash-card');
  await expect(trashCards).toHaveCount(2);
  await expect(page.locator('.trash-card[data-project="object-a"]')).toContainText('Осталось: 30 дн.');
  const trashedFacade = page.locator('.trash-card[data-project="facade-a"]');
  await expect(trashedFacade.locator('.trash-restore')).toBeDisabled();
  await expect(trashedFacade.locator('.trash-restore')).toHaveAttribute('title', 'Сначала восстановите базовый проект');

  await page.locator('.trash-card[data-project="object-a"] .trash-restore').click();
  await expect(page.locator('#toast')).toContainText('восстановлен');
  await expect(trashCards).toHaveCount(1);
  await expect(page.locator('#btnLibraryTrash')).toContainText('Корзина · 1');
  await expect(trashedFacade.locator('.trash-restore')).toBeEnabled();
  await trashedFacade.locator('.trash-restore').click();
  await expect(page.locator('#toast')).toContainText('восстановлен');
  await expect(trashCards).toHaveCount(0);
  await expect(page.locator('#libraryEmptyTitle')).toHaveText('Корзина пуста');
  await expect(page.locator('#btnLibraryTrash')).toHaveText('Корзина');

  await page.locator('#btnLibraryTrash').click();
  await expect(activeCards).toHaveCount(3);

  // Delete again and purge forever: base and its facade are removed with files.
  await page.locator('.project-card[data-project="object-a"] .project-delete').click();
  await page.locator('#libraryConfirmOk').click();
  await expect(activeCards).toHaveCount(1);
  await page.locator('#btnLibraryTrash').click();
  await expect(trashCards).toHaveCount(2);
  await page.locator('.trash-card[data-project="object-a"] .trash-purge').click();
  await expect(page.locator('#libraryConfirmOverlay')).toBeVisible();
  await expect(page.locator('#libraryConfirmText')).toContainText('Объект Альфа');
  await expect(page.locator('#libraryConfirmText')).toContainText('без возможности восстановления');
  await page.locator('#libraryConfirmOk').click();
  await expect(page.locator('#toast')).toContainText('удалён навсегда');
  await expect(page.locator('#libraryConfirmOverlay')).toBeHidden();
  await expect(trashCards).toHaveCount(0);
  await expect(page.locator('#libraryEmptyTitle')).toHaveText('Корзина пуста');
  await expect(page.locator('#btnLibraryTrash')).toHaveText('Корзина');

  expect(github.deletedPaths.slice().sort()).toEqual([
    'library/p-facade-a/thumb.bin',
    'library/p-object-a/000.bin',
    'library/p-object-a/001.bin',
  ]);
  expect(github.blobPaths.has('library/p-object-a/000.bin')).toBe(false);
  expect(github.deletedPaths.some((path) => path.includes('object-b'))).toBe(false);
});

test('trashing updates the grid immediately and shows a busy indicator while saving', async ({ page }) => {
  test.setTimeout(120000);
  await useRussian(page);
  const library = await installSyntheticLibrary(page, [
    makeBase('object-a', 'Объект Альфа'),
    makeBase('object-b', 'Объект Бета'),
  ]);
  const github = await installLibraryRoutes(page, library);
  github.adminTokenRecord = await adminTokenRecord();
  await unlockSyntheticLibrary(page);
  await expect(page.locator('.project-card')).toHaveCount(2);

  github.apiDelayMs = 500;
  await page.locator('.project-card[data-project="object-a"] .project-delete').click();
  await expect(page.locator('#libraryConfirmOverlay')).toBeVisible();
  await page.locator('#libraryConfirmOk').click();

  // The confirmation closes and the card moves before the delayed GitHub
  // commit (several hundred ms per request) can finish.
  await expect(page.locator('#libraryConfirmOverlay')).toBeHidden({ timeout: 1000 });
  await expect(page.locator('.project-card')).toHaveCount(1, { timeout: 1000 });
  await expect(page.locator('.project-card[data-project="object-b"]')).toBeVisible();
  await expect(page.locator('#libraryBusy')).toBeVisible({ timeout: 1000 });
  await expect(page.locator('#libraryBusyText')).toHaveText('Перемещение…');

  await expect(page.locator('#toast')).toContainText('перемещён в корзину', { timeout: 20000 });
  await expect(page.locator('#libraryBusy')).toBeHidden();
  await expect(page.locator('#btnLibraryTrash')).toContainText('Корзина · 1');

  await page.locator('#btnLibraryTrash').click();
  await expect(page.locator('.trash-card')).toHaveCount(1);
  await expect(page.locator('.trash-card[data-project="object-a"]')).toBeVisible();
});

test('expired trash entries are purged automatically when the library unlocks', async ({ page }) => {
  test.setTimeout(120000);
  await useRussian(page);
  const now = Date.now();
  const library = await installSyntheticLibrary(page, [
    makeBase('active', 'Активный'),
  ], {
    trash: [
      { ...makeBase('old', 'Старый'), deletedAt: now - 31 * DAY },
      { ...makeFacade('old-facade', 'Старый — фасад', 'old'), deletedAt: now - 5 * DAY },
      { ...makeBase('recent', 'Недавний'), deletedAt: now - 5 * DAY },
    ],
  });
  const github = await installLibraryRoutes(page, library);
  github.adminTokenRecord = await adminTokenRecord();
  await unlockSyntheticLibrary(page);

  await expect(page.locator('#toast')).toContainText('Из корзины удалено проектов: 2', { timeout: 20000 });
  await expect(page.locator('#btnLibraryTrash')).toContainText('Корзина · 1');
  await expect(page.locator('.project-card')).toHaveCount(1);
  await expect(page.locator('.project-card')).toContainText('Активный');
  expect(github.deletedPaths.slice().sort()).toEqual([
    'library/p-old-facade/thumb.bin',
    'library/p-old/000.bin',
    'library/p-old/001.bin',
  ]);

  await page.locator('#btnLibraryTrash').click();
  await expect(page.locator('.trash-card')).toHaveCount(1);
  await expect(page.locator('.trash-card')).toContainText('Недавний');
  const text = await page.locator('.trash-card .trash-meta').textContent();
  expect(text).toContain('Осталось: 2');
});

test('a direct link to a trashed project explains that it is in the trash', async ({ page }) => {
  test.setTimeout(120000);
  await useRussian(page);
  const library = await installSyntheticLibrary(page, [
    makeBase('active', 'Активный'),
  ], {
    trash: [{ ...makeBase('trashed', 'В корзине'), deletedAt: Date.now() - DAY }],
  });
  await installLibraryRoutes(page, library);

  await page.goto('/?project=trashed');
  await expect(page.locator('#libraryLock')).toBeVisible();
  await page.locator('#libraryPassword').fill(TEST_PASSWORD);
  await page.locator('#libraryUnlockButton').click();

  await expect(page.locator('#toast')).toContainText('Проект находится в корзине');
  await expect(page.locator('#libraryGrid')).toBeVisible();
  await expect(page.locator('.project-card')).toHaveCount(1);
  await expect(page.locator('body')).not.toHaveClass(/has-model/);
});
