import { test, expect } from '@playwright/test';

const password = process.env.LIBRARY_PASSWORD;

test.skip(!password, 'LIBRARY_PASSWORD is not set');

test('v3 library hides metadata until unlock and decrypts thumbnails', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#libraryLock')).toBeVisible();
  await expect(page.locator('.project-card')).toHaveCount(0);
  await expect(page.locator('img[src*="thumb"]')).toHaveCount(0);

  await page.locator('#libraryPassword').fill(password);
  await page.locator('#libraryUnlockButton').click();
  await expect(page.locator('#libraryGrid')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.project-card')).toHaveCount(2);
  await expect(page.locator('.project-card img').first()).toHaveJSProperty('complete', true);
  expect(await page.locator('.project-card img').first().evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);

  await page.locator('#btnLibraryLock').click();
  await expect(page.locator('#libraryLock')).toBeVisible();
  await expect(page.locator('.project-card')).toHaveCount(0);
  await expect(page.locator('#libraryPassword')).toHaveValue('');
  await expect(page.locator('#libraryRemember')).not.toBeChecked();
  await page.locator('#libraryUnlockButton').click();
  await expect(page.locator('#libraryGrid')).toBeHidden();
});

test('v3 library project loads the model', async ({ page }) => {
  test.setTimeout(180000);
  await page.goto('/');
  await page.locator('#libraryPassword').fill(password);
  await page.locator('#libraryUnlockButton').click();
  await expect(page.locator('.project-card')).toHaveCount(2, { timeout: 30000 });
  await page.locator('.project-card').first().click();
  await expect(page.locator('body')).toHaveClass(/has-model/, { timeout: 150000 });
  await expect(page.locator('#fileName')).toContainText('.dae');
});
