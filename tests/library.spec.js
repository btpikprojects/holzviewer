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

test('v3 facade rear eave uses the roof plane at the wall', async ({ page }) => {
  test.setTimeout(180000);
  await page.goto('/?debug');
  await page.locator('#libraryPassword').fill(password);
  await page.locator('#libraryUnlockButton').click();
  await expect(page.locator('.project-card')).toHaveCount(2, { timeout: 30000 });
  await page.locator('.project-card').first().click();
  await expect(page.locator('body')).toHaveClass(/has-model/, { timeout: 150000 });
  await page.waitForTimeout(2500);

  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.evaluate(() => {
    const debug = globalThis.__holzDebug;
    debug.state.autoRotate = false;
    debug.controls.autoRotate = false;
    debug.controls.enabled = false;
    const bounds = new debug.THREE.Box3().setFromObject(debug.modelHolder);
    const center = bounds.getCenter(new debug.THREE.Vector3());
    debug.camera.position.set(center.x, center.y + 1, bounds.max.z + 80);
    debug.controls.target.copy(center);
    debug.camera.lookAt(center);
    debug.controls.update();
    debug.renderer.render(debug.scene, debug.camera);
  });

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(2200);
  await page.locator('.facade-card').first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const pair = await page.evaluate(() => {
    const debug = globalThis.__holzDebug;
    const planes = new Map();
    for (let y = 80; y < 800; y += 12) {
      for (let x = 320; x < 1480; x += 12) {
        const hit = debug.pickFacadePoint(x, y);
        if (!hit || hit.normal.z < 0.9 || hit.point.z < 27) continue;
        const key = Math.round(hit.point.z * 10) / 10;
        if (!planes.has(key)) planes.set(key, []);
        planes.get(key).push({ x, y, px: hit.point.x });
      }
    }
    const best = [...planes.entries()].sort((a, b) => b[1].length - a[1].length)[0];
    if (!best || best[1].length < 4) return null;
    const list = best[1].sort((a, b) => a.px - b.px);
    return {
      plane: best[0],
      a: list[Math.floor(list.length * 0.05)],
      b: list[Math.floor(list.length * 0.95)],
    };
  });

  expect(pair).not.toBeNull();
  await page.mouse.click(pair.a.x, pair.a.y);
  await page.waitForTimeout(300);
  await page.mouse.click(pair.b.x, pair.b.y);
  await page.waitForTimeout(900);

  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);
  const result = await page.evaluate(() => {
    const debug = globalThis.__holzDebug;
    const tops = debug.state.facadeSheets.map((sheet) => sheet.visibleTop);
    return {
      count: tops.length,
      min: Math.min(...tops),
      max: Math.max(...tops),
    };
  });

  expect(result.count).toBeGreaterThan(20);
  expect(result.max - result.min).toBeLessThan(0.03);
  expect(result.max).toBeCloseTo(4.01, 1);
});
