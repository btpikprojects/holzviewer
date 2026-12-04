import { test, expect } from '@playwright/test';

test('baseline app boots and opens a local OBJ', async ({ page }) => {
  const errors = [];
  const external = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http://127.0.0.1:8123', 'http://localhost:8123'].includes(url.origin)) {
      external.push(request.url());
    }
  });

  await page.goto('/');
  await expect(page.locator('#libraryOverlay')).toBeVisible();
  await page.locator('#btnLibraryClose').click();

  await page.locator('#fileInput').setInputFiles('library/elements/wandtrapezblech.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await expect(page.locator('#elementsCount')).toHaveText('1');

  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});
