import { test, expect } from '@playwright/test';

test('baseline app boots and opens a local OBJ', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await expect(page.locator('#libraryOverlay')).toBeVisible();
  await page.locator('#btnLibraryClose').click();

  await page.locator('#fileInput').setInputFiles('library/elements/wandtrapezblech.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await expect(page.locator('#elementsCount')).toHaveText('1');

  expect(errors).toEqual([]);
});
