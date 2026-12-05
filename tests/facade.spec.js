import { test, expect } from '@playwright/test';

test('facade cut profile is clamped to the measured row range', async ({ page }) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean(globalThis.__holzDebug));

  const result = await page.evaluate(() => {
    const debug = globalThis.__holzDebug;
    const profile = [
      { t: -1, y: 9 },
      { t: 2, y: 4 },
      { t: 8, y: 4.5 },
      { t: 11, y: 9 },
    ];
    const trimmed = debug.trimFacadeProfileToRange(profile, 10);
    return {
      beforeStart: debug.facadePurlinProfileHeight(profile, -2),
      beforeEnd: debug.facadePurlinProfileHeight(profile, 12),
      atStart: debug.facadePurlinProfileHeight(profile, 0),
      atEnd: debug.facadePurlinProfileHeight(profile, 10),
      trimmed,
    };
  });

  expect(result.beforeStart).toBe(9);
  expect(result.beforeEnd).toBe(9);
  expect(result.atStart).toBeCloseTo(7.333, 2);
  expect(result.atEnd).toBeCloseTo(7.5, 2);
  expect(result.trimmed[0].t).toBe(0);
  expect(result.trimmed[0].y).toBeCloseTo(3.833, 2);
  expect(result.trimmed[result.trimmed.length - 1].t).toBe(10);
  expect(result.trimmed[result.trimmed.length - 1].y).toBeCloseTo(4.667, 2);
  expect(Math.max(...result.trimmed.map((point) => point.y))).toBeCloseTo(4.667, 2);
});

test('facade follows a gable roof with generic material names', async ({ page }) => {
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/gable/gable.obj',
    'tests/fixtures/gable/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);

  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const bounds = new d.THREE.Box3().setFromObject(d.modelHolder);
    const center = bounds.getCenter(new d.THREE.Vector3());
    d.camera.position.set(bounds.max.x + 20, center.y, center.z);
    d.controls.target.set(bounds.max.x - 0.25, center.y, center.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.renderer.render(d.scene, d.camera);
  });

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await page.locator('.facade-card').first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const rect = d.renderer.domElement.getBoundingClientRect();
    const wall = d.state.facadeWallTargets[0].object;
    const bounds = new d.THREE.Box3().setFromObject(wall);
    const x = bounds.max.x;
    const y = 2;
    const project = (z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return { a: project(bounds.max.z - 0.2), b: project(bounds.min.z + 0.2) };
  });

  await page.mouse.click(screen.a.x, screen.a.y);
  await page.waitForTimeout(250);
  await page.mouse.click(screen.b.x, screen.b.y);
  await page.waitForTimeout(700);

  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);
  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const params = d.state.facadeRows[0].params;
    const sheets = d.state.facadeSheets;
    const heights = sheets.map((sheet) => sheet.visibleTop - sheet.bottomY);
    const first = sheets[0];
    const last = sheets[sheets.length - 1];
    const peak = sheets.reduce((best, sheet) => (
      sheet.visibleTop > best.visibleTop ? sheet : best
    ));
    const peakBox = new d.THREE.Box3().setFromObject(peak.mesh);
    return {
      sheets: sheets.length,
      axisZ: params.axisZ,
      length: params.length,
      heightSpread: Math.max(...heights) - Math.min(...heights),
      first: { left: first.topLeft, right: first.topRight },
      last: { left: last.topLeft, right: last.topRight },
      peakClipPlanes: peak.mesh.material.clippingPlanes?.length || 0,
      peakMeshHeight: peakBox.max.y - peakBox.min.y,
    };
  });

  expect(result.sheets).toBeGreaterThan(4);
  expect(Math.abs(result.axisZ[0])).toBeGreaterThan(0.9);
  expect(result.length).toBeGreaterThan(9);
  expect(result.heightSpread).toBeGreaterThan(0.5);
  expect(Math.abs(result.first.right - result.first.left)).toBeGreaterThan(0.2);
  expect(Math.abs(result.last.right - result.last.left)).toBeGreaterThan(0.2);
  expect(Math.min(result.first.left, result.first.right)).toBeLessThan(3.25);
  expect(Math.min(result.last.left, result.last.right)).toBeLessThan(3.25);
  expect(result.peakClipPlanes).toBe(2);
  expect(result.peakMeshHeight).toBeGreaterThan(90);
});
