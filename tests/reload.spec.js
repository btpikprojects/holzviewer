import { test, expect } from '@playwright/test';

test('model reload does not leak batched textures', async ({ page }) => {
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();

  const readings = [];
  for (let index = 0; index < 4; index += 1) {
    await page.locator('#fileInput').setInputFiles('library/elements/wandtrapezblech.obj');
    await expect(page.locator('body')).toHaveClass(/has-model/);
    await page.waitForTimeout(1200);
    readings.push(await page.evaluate(() => globalThis.__holzDebug.renderer.info.memory.textures));
  }

  expect(readings[readings.length - 1]).toBe(readings[1]);
});
