import { test, expect } from '@playwright/test';
import {
  loadGableFixture,
  placeFacadeRowOnGable,
  placeGableFacadeRow,
  placeGableRoofRow,
} from './helpers/facade-ui.js';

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
  test.setTimeout(60000);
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

    const origin = new d.THREE.Vector3().fromArray(params.origin);
    const axisX = new d.THREE.Vector3().fromArray(params.axisX);

    const cutY = (sheet, t) => {
      const x = origin.x + axisX.x * t;
      const z = origin.z + axisX.z * t;
      const planes = sheet.mesh.material.clippingPlanes || [];
      const values = planes.map((plane) => (
        -(plane.constant + plane.normal.x * x + plane.normal.z * z) / plane.normal.y
      ));
      return values.length ? Math.min(...values) : null;
    };

    const planeIntersection = (p1, p2) => {
      const a1 = p1.normal.x * axisX.x + p1.normal.z * axisX.z;
      const b1 = p1.normal.y;
      const c1 = p1.normal.x * origin.x + p1.normal.z * origin.z + p1.constant;
      const a2 = p2.normal.x * axisX.x + p2.normal.z * axisX.z;
      const b2 = p2.normal.y;
      const c2 = p2.normal.x * origin.x + p2.normal.z * origin.z + p2.constant;
      const determinant = a1 * b2 - a2 * b1;
      if (Math.abs(determinant) < 1e-9) return null;
      const t = (c2 * b1 - c1 * b2) / determinant;
      const y = -(a1 * t + c1) / b1;
      return { t, y };
    };

    const topPlanes = (sheet) => (sheet.mesh.material.clippingPlanes || [])
      .filter((plane) => Math.abs(plane.normal.y) > 0.5);
    const peakPlanes = topPlanes(peak);
    const peakApex = peakPlanes.length === 2
      ? planeIntersection(peakPlanes[0], peakPlanes[1])
      : null;
    const peakIndex = sheets.indexOf(peak);
    const leftSheet = sheets
      .slice(0, peakIndex)
      .reverse()
      .find((sheet) => topPlanes(sheet).length === 1);
    const rightSheet = sheets
      .slice(peakIndex + 1)
      .find((sheet) => topPlanes(sheet).length === 1);
    const nominalApex = leftSheet && rightSheet
      ? planeIntersection(topPlanes(leftSheet)[0], topPlanes(rightSheet)[0])
      : null;

    const seamDiffs = [];
    for (let index = 1; index < sheets.length; index += 1) {
      const previous = sheets[index - 1];
      const next = sheets[index];
      const overlapStart = Math.max(previous.leftOffset, next.leftOffset);
      const overlapEnd = Math.min(
        previous.leftOffset + previous.visibleWidth,
        next.leftOffset + next.visibleWidth,
      );
      if (overlapEnd - overlapStart < 1e-4) continue;
      const t = (overlapStart + overlapEnd) / 2;
      const previousY = cutY(previous, t);
      const nextY = cutY(next, t);
      if (previousY !== null && nextY !== null) {
        seamDiffs.push(Math.abs(previousY - nextY));
      }
    }

    const wallBounds = new d.THREE.Box3().setFromObject(d.state.facadeWallTargets[0].object);

    return {
      sheets: sheets.length,
      axisZ: params.axisZ,
      origin: params.origin,
      wallMaxX: wallBounds.max.x,
      length: params.length,
      heightSpread: Math.max(...heights) - Math.min(...heights),
      first: { left: first.topLeft, right: first.topRight },
      last: { left: last.topLeft, right: last.topRight },
      peakClipPlanes: peak.mesh.material.clippingPlanes?.length || 0,
      peakMeshHeight: peakBox.max.y - peakBox.min.y,
      peakApex,
      nominalApex,
      peakTop: peak.visibleTop,
      maxSeamDiff: seamDiffs.length ? Math.max(...seamDiffs) : null,
    };
  });

  expect(result.sheets).toBeGreaterThan(4);
  expect(Math.abs(result.axisZ[0])).toBeGreaterThan(0.9);
  expect(result.length).toBeGreaterThan(9);
  const wallGap = Math.abs(result.origin[0] - result.wallMaxX);
  expect(wallGap).toBeGreaterThan(0.002);
  expect(wallGap).toBeLessThan(0.008);
  expect(result.heightSpread).toBeGreaterThan(0.5);
  expect(Math.abs(result.first.right - result.first.left)).toBeGreaterThan(0.2);
  expect(Math.abs(result.last.right - result.last.left)).toBeGreaterThan(0.2);
  expect(Math.min(result.first.left, result.first.right)).toBeLessThan(3.25);
  expect(Math.min(result.last.left, result.last.right)).toBeLessThan(3.25);
  expect(result.peakClipPlanes).toBe(2);
  expect(result.peakMeshHeight).toBeGreaterThan(90);
  expect(result.peakApex).not.toBeNull();
  expect(result.nominalApex).not.toBeNull();
  expect(result.peakApex.t).toBeCloseTo(result.nominalApex.t, 3);
  expect(result.peakApex.y).toBeCloseTo(result.nominalApex.y, 3);
  expect(result.peakTop).toBeCloseTo(result.peakApex.y, 3);
  expect(result.maxSeamDiff).not.toBeNull();
  expect(result.maxSeamDiff).toBeLessThan(0.002);
});

test('roof sheet builds a gable roof from the two width edges', async ({ page }) => {
  test.setTimeout(120000);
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

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const roofCard = page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' });
  await expect(roofCard).toHaveCount(1);
  await expect(roofCard.locator('img')).toHaveCount(1, { timeout: 20000 });
  await roofCard.click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeRoofMode === true, null, { timeout: 15000 });
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true, null, { timeout: 15000 });

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const bounds = new d.THREE.Box3().setFromObject(d.modelHolder);
    const center = bounds.getCenter(new d.THREE.Vector3());
    d.camera.position.set(bounds.max.x + 20, center.y + 5, center.z);
    d.controls.target.copy(center);
    d.camera.lookAt(center);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    const a = project(-4.5, 3.6, 3.5);
    const b = project(4.5, 3.6, 3.5);
    d.handleFacadeClick(a.x, a.y);
    d.handleFacadeClick(b.x, b.y);
  });
  await page.waitForTimeout(1000);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    const bounds = new d.THREE.Box3().setFromObject(row.group);
    return {
      rows: d.state.facadeRows.length,
      kind: params.kind,
      gable: params.gable,
      width: params.width,
      length: params.length,
      axisZ: params.axisZ,
      origin: params.origin,
      sheets: d.state.facadeSheets.length,
      sheetLengths: d.state.facadeSheets.map((sheet) => sheet.length),
      min: bounds.min.toArray(),
      max: bounds.max.toArray(),
    };
  });

  expect(result.rows).toBe(1);
  expect(result.kind).toBe('roof');
  expect(result.gable).toBe(true);
  // Snapping aligns the near-edge clicks to the roof corners.
  expect(result.width).toBeGreaterThan(9);
  expect(result.width).toBeLessThan(11);
  expect(result.length).toBeGreaterThan(4);
  expect(result.length).toBeLessThan(5);
  expect(result.axisZ[1]).toBeGreaterThan(0);
  expect(result.origin[2]).toBeGreaterThan(3.9);
  expect(result.sheets).toBeGreaterThan(3);
  expect(result.sheetLengths.every((value) => Math.abs(value - result.length) < 0.01)).toBe(true);
  expect(result.max[1]).toBeGreaterThan(4.9);
  expect(result.min[1]).toBeGreaterThan(3.0);
});

test('roof sheet faces outward on the rear gable slope', async ({ page }) => {
  test.setTimeout(120000);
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

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeRoofMode === true, null, { timeout: 15000 });
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true, null, { timeout: 15000 });

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const bounds = new d.THREE.Box3().setFromObject(d.modelHolder);
    const center = bounds.getCenter(new d.THREE.Vector3());
    d.camera.position.set(center.x, center.y + 5, bounds.min.z - 20);
    d.controls.target.copy(center);
    d.camera.lookAt(center);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    const a = project(-4.5, 3.6, -3.5);
    const b = project(4.5, 3.6, -3.5);
    d.handleFacadeClick(a.x, a.y);
    d.handleFacadeClick(b.x, b.y);
  });
  await page.waitForTimeout(1000);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    const bounds = new d.THREE.Box3().setFromObject(row.group);
    return {
      rows: d.state.facadeRows.length,
      kind: params.kind,
      width: params.width,
      length: params.length,
      axisZ: params.axisZ,
      origin: params.origin,
      sheets: d.state.facadeSheets.length,
      sheetLengths: d.state.facadeSheets.map((sheet) => sheet.length),
      min: bounds.min.toArray(),
      max: bounds.max.toArray(),
    };
  });

  expect(result.rows).toBe(1);
  expect(result.kind).toBe('roof');
  expect(result.width).toBeGreaterThan(8.5);
  expect(result.width).toBeLessThan(9.5);
  expect(result.length).toBeGreaterThan(4);
  expect(result.length).toBeLessThan(5);
  expect(result.axisZ[1]).toBeGreaterThan(0.8);
  expect(result.axisZ[2]).toBeLessThan(-0.2);
  expect(result.origin[2]).toBeLessThan(-3.9);
  expect(result.sheets).toBeGreaterThan(3);
  expect(result.sheetLengths.every((value) => Math.abs(value - result.length) < 0.01)).toBe(true);
  expect(result.max[1]).toBeGreaterThan(4.9);
});

test('roof sheet stops at the rear wall for a single-slope roof', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles(['tests/fixtures/single-slope/single.obj']);
  await expect(page.locator('body')).toHaveClass(/has-model/);

  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  const roofCard = page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' });
  await roofCard.click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeRoofMode === true, null, { timeout: 15000 });
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true, null, { timeout: 15000 });

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const bounds = new d.THREE.Box3().setFromObject(d.modelHolder);
    const center = bounds.getCenter(new d.THREE.Vector3());
    d.camera.position.set(bounds.max.x + 20, center.y + 5, center.z);
    d.controls.target.copy(center);
    d.camera.lookAt(center);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    const a = project(-3.5, 3.2, 4);
    const b = project(3.5, 3.2, 4);
    d.handleFacadeClick(a.x, a.y);
    d.handleFacadeClick(b.x, b.y);
  });
  await page.waitForTimeout(1000);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    return {
      rows: d.state.facadeRows.length,
      kind: params.kind,
      gable: params.gable,
      width: params.width,
      length: params.length,
      axisY: params.axisY,
      origin: params.origin,
      sheets: d.state.facadeSheets.length,
      sheetLengths: d.state.facadeSheets.map((sheet) => sheet.length),
    };
  });

  expect(result.rows).toBe(1);
  expect(result.kind).toBe('roof');
  expect(result.gable).toBe(false);
  // Snapping aligns the near-edge clicks to the roof corners.
  expect(result.width).toBeGreaterThan(7.5);
  expect(result.width).toBeLessThan(8.5);
  expect(result.length).toBeGreaterThan(9.5);
  expect(result.length).toBeLessThan(10.6);
  expect(result.axisY[1]).toBeGreaterThan(0.1);
  expect(result.origin[2]).toBeGreaterThan(4.9);
  expect(result.sheets).toBeGreaterThan(3);
  expect(result.sheetLengths.every((value) => Math.abs(value - result.length) < 0.01)).toBe(true);
});

test('roof sheet follows the purlin plane on a single-slope garage row', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/purlin-roof/single.obj',
    'tests/fixtures/purlin-roof/single.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);

  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeRoofMode === true, null, { timeout: 15000 });
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true, null, { timeout: 15000 });

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(14, 10, 18);
    d.controls.target.set(0, 4.5, 7);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    const a = project(-3, 4.51, 7);
    const b = project(3, 4.51, 7);
    d.handleFacadeClick(a.x, a.y);
    d.handleFacadeClick(b.x, b.y);
  });
  await page.waitForTimeout(1000);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    return {
      rows: d.state.facadeRows.length,
      kind: params.kind,
      width: params.width,
      length: params.length,
      axisY: params.axisY,
      origin: params.origin,
      sheets: d.state.facadeSheets.length,
      sheetLengths: d.state.facadeSheets.map((sheet) => sheet.length),
    };
  });

  expect(result.rows).toBe(1);
  expect(result.kind).toBe('roof');
  expect(result.width).toBeGreaterThan(5.7);
  expect(result.width).toBeLessThan(6.3);
  expect(result.length).toBeGreaterThan(5.9);
  expect(result.length).toBeLessThan(6.6);
  expect(result.axisY[1]).toBeGreaterThan(0.17);
  expect(result.axisY[1]).toBeLessThan(0.22);
  expect(result.axisY[2]).toBeGreaterThan(0.8);
  expect(result.origin[2]).toBeGreaterThan(3.7);
  expect(result.origin[2]).toBeLessThan(4.2);
  expect(result.origin[1]).toBeGreaterThan(3.7);
  expect(result.origin[1]).toBeLessThan(4.0);
  expect(result.sheets).toBeGreaterThan(3);
  expect(result.sheetLengths.every((value) => Math.abs(value - result.length) < 0.01)).toBe(true);
});

test('roof sheet stops at the ridge on a purlin gable', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/purlin-roof/gable.obj',
    'tests/fixtures/purlin-roof/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);

  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeRoofMode === true, null, { timeout: 15000 });
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true, null, { timeout: 15000 });

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(14, 10, 14);
    d.controls.target.set(0, 4.5, 4);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    const a = project(-3, 4.51, 3);
    const b = project(3, 4.51, 3);
    d.handleFacadeClick(a.x, a.y);
    d.handleFacadeClick(b.x, b.y);
  });
  await page.waitForTimeout(1000);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    return {
      rows: d.state.facadeRows.length,
      kind: params.kind,
      gable: params.gable,
      width: params.width,
      length: params.length,
      axisY: params.axisY,
      origin: params.origin,
      sheets: d.state.facadeSheets.length,
      sheetLengths: d.state.facadeSheets.map((sheet) => sheet.length),
    };
  });

  expect(result.rows).toBe(1);
  expect(result.kind).toBe('roof');
  expect(result.gable).toBe(true);
  expect(result.width).toBeGreaterThan(5.7);
  expect(result.width).toBeLessThan(6.3);
  expect(result.length).toBeGreaterThan(5.9);
  expect(result.length).toBeLessThan(6.6);
  expect(result.axisY[1]).toBeGreaterThan(0.17);
  expect(result.axisY[1]).toBeLessThan(0.22);
  expect(result.axisY[2]).toBeGreaterThan(0.8);
  expect(result.origin[2]).toBeGreaterThan(-0.2);
  expect(result.origin[2]).toBeLessThan(0.2);
  expect(result.sheets).toBeGreaterThan(3);
  expect(result.sheetLengths.every((value) => Math.abs(value - result.length) < 0.01)).toBe(true);
});

test('one gable slope keeps the same sheet length from every purlin row', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/purlin-roof/gable.obj',
    'tests/fixtures/purlin-roof/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);

  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeRoofMode === true, null, { timeout: 15000 });
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true, null, { timeout: 15000 });

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.up.set(0, 0, -1);
    d.camera.position.set(0, 25, 0.01);
    d.controls.target.set(0, 4.5, 0);
    d.camera.lookAt(d.controls.target);
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    const place = (z, y) => {
      const a = project(-3, y, z);
      const b = project(3, y, z);
      d.handleFacadeClick(a.x, a.y);
      d.handleFacadeClick(b.x, b.y);
    };

    // Near the eave, mid-slope and next to the ridge on the same gable slope.
    place(1, 4.1);
    place(3, 4.5);
    place(5, 4.9);
  });
  await page.waitForTimeout(500);

  const rows = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return d.state.facadeRows.map((row) => {
      const origin = new d.THREE.Vector3(...row.params.origin);
      const top = origin.clone()
        .addScaledVector(new d.THREE.Vector3(...row.params.axisY), row.params.length);
      return {
        width: row.params.width,
        length: row.params.length,
        gable: row.params.gable,
        originZ: origin.z,
        originY: origin.y,
        topZ: top.z,
      };
    });
  });

  expect(rows).toHaveLength(3);
  for (const row of rows) {
    expect(row.gable).toBe(true);
    expect(row.width).toBeCloseTo(6, 1);
    expect(row.length).toBeCloseTo(rows[0].length, 2);
    expect(row.originZ).toBeCloseTo(rows[0].originZ, 2);
    expect(row.originY).toBeCloseTo(rows[0].originY, 2);
    expect(row.topZ).toBeCloseTo(rows[0].topZ, 2);
  }
});

test('roof sheet takes the width from points on different slope positions', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/purlin-roof/single.obj',
    'tests/fixtures/purlin-roof/single.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);

  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeRoofMode === true, null, { timeout: 15000 });
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true, null, { timeout: 15000 });

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(0, 40, 10);
    d.controls.target.set(0, 5, 0);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    const a = project(-4, 4.51, 7);
    const b = project(4, 4.01, 4);
    d.handleFacadeClick(a.x, a.y);
    d.handleFacadeClick(b.x, b.y);
  });
  await page.waitForTimeout(500);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    return {
      rows: d.state.facadeRows.length,
      sheets: d.state.facadeSheets.length,
      sheetLengths: d.state.facadeSheets.map((sheet) => sheet.length),
      width: row?.params?.width || 0,
      length: row?.params?.length || 0,
      axisY: row?.params?.axisY || [0, 0, 0],
      origin: row?.params?.origin || [0, 0, 0],
      toast: globalThis.document.querySelector('#toastText')?.textContent || '',
    };
  });

  expect(result.rows).toBe(1);
  expect(result.width).toBeGreaterThan(7.5);
  expect(result.width).toBeLessThan(8.5);
  expect(result.length).toBeGreaterThan(5.9);
  expect(result.length).toBeLessThan(6.6);
  expect(result.axisY[1]).toBeGreaterThan(0.15);
  expect(result.origin[2]).toBeGreaterThan(3.5);
  expect(result.origin[2]).toBeLessThan(4.3);
  expect(result.sheets).toBeGreaterThan(3);
  expect(result.sheetLengths.every((value) => Math.abs(value - result.length) < 0.01)).toBe(true);
});

test('facade snapshot restores rows and captures a thumbnail', async ({ page }) => {
  test.setTimeout(120000);
  await placeGableFacadeRow(page);

  const before = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    const state = {
      rows: d.state.facadeRows.length,
      sheets: d.state.facadeSheets.length,
      cameraAspect: d.camera.aspect,
      cameraPosition: d.camera.position.toArray(),
      target: d.controls.target.toArray(),
      stageVisible: d.stageGroup.visible,
      gridVisible: d.gridHelper ? d.gridHelper.visible : null,
    };
    d.clearFacadeRows();
    return { snapshot, state };
  });

  expect(before.state.rows).toBe(1);
  expect(before.state.sheets).toBeGreaterThan(4);

  const after = await page.evaluate(async (snapshot) => {
    const d = globalThis.__holzDebug;
    const restored = await d.restoreFacadeProject(snapshot);
    const blob = await d.captureFacadeThumbnail({ projectName: 'Test' });
    return {
      restored,
      rows: d.state.facadeRows.length,
      sheets: d.state.facadeSheets.length,
      blobType: blob.type,
      blobSize: blob.size,
      cameraAspect: d.camera.aspect,
      cameraPosition: d.camera.position.toArray(),
      target: d.controls.target.toArray(),
      stageVisible: d.stageGroup.visible,
      gridVisible: d.gridHelper ? d.gridHelper.visible : null,
    };
  }, before.snapshot);

  expect(after.restored.rows).toBe(1);
  expect(after.restored.sheets).toBe(before.state.sheets);
  expect(after.restored.skipped).toBe(0);
  expect(after.rows).toBe(1);
  expect(after.sheets).toBe(before.state.sheets);
  expect(after.blobType).toBe('image/jpeg');
  expect(after.blobSize).toBeGreaterThan(1000);
  expect(after.cameraAspect).toBeCloseTo(before.state.cameraAspect, 5);
  for (let axis = 0; axis < 3; axis += 1) {
    expect(after.cameraPosition[axis]).toBeCloseTo(before.state.cameraPosition[axis], 5);
    expect(after.target[axis]).toBeCloseTo(before.state.target[axis], 5);
  }
  expect(after.stageVisible).toBe(before.state.stageVisible);
  expect(after.gridVisible).toBe(before.state.gridVisible);

  const partial = await page.evaluate(async (snapshot) => {
    const d = globalThis.__holzDebug;
    const bad = { ...snapshot.rows[0], elementId: 'missing-element' };
    return d.restoreFacadeProject({ ...snapshot, rows: [snapshot.rows[0], bad] });
  }, before.snapshot);
  expect(partial.rows).toBe(1);
  expect(partial.skipped).toBe(1);
  expect(partial.sheets).toBe(before.state.sheets);
});


test('restoring a facade with skip keeps the gap', async ({ page }) => {
  test.setTimeout(120000);
  await placeGableFacadeRow(page);

  const before = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    snapshot.rows[0].skip = [1];
    return {
      sheets: d.state.facadeSheets.length,
      snapshot,
    };
  });

  const after = await page.evaluate(async (snapshot) => {
    const d = globalThis.__holzDebug;
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    return {
      sheets: d.state.facadeSheets.length,
      skip: d.state.facadeRows[0]?.params?.skip || [],
      indexes: d.state.facadeSheets.map((sheet) => sheet.index),
    };
  }, before.snapshot);

  expect(after.sheets).toBe(before.sheets - 1);
  expect(after.skip).toEqual([1]);
  expect(after.indexes).not.toContain(1);
});

test('restoring a roof with skip keeps the gap', async ({ page }) => {
  test.setTimeout(120000);
  await placeGableRoofRow(page);

  const before = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    snapshot.rows[0].skip = [0];
    return { sheets: d.state.facadeSheets.length, snapshot };
  });

  const after = await page.evaluate(async (snapshot) => {
    const d = globalThis.__holzDebug;
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    return {
      sheets: d.state.facadeSheets.length,
      skip: d.state.facadeRows[0]?.params?.skip || [],
      indexes: d.state.facadeSheets.map((sheet) => sheet.index),
    };
  }, before.snapshot);

  expect(after.sheets).toBe(before.sheets - 1);
  expect(after.skip).toEqual([0]);
  expect(after.indexes).not.toContain(0);
});

test('the clicked purlin row does not change the roof sheet span', async ({ page }) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean(globalThis.__holzDebug));

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const single = [
      { t: -4.35, y: 4.97 },
      { t: -3.0, y: 5.05 },
      { t: -1.0, y: 5.16 },
      { t: 1.0, y: 5.27 },
      { t: 2.85, y: 5.37 },
      { t: 3.2, y: 5.39 },
      { t: 3.55, y: 5.4 },
    ];
    const gable = [
      ...single,
      { t: 3.9, y: 5.34 },
      { t: 4.3, y: 5.23 },
      { t: 5.0, y: 5.08 },
    ];
    const span = (profile, t) => d.facadeRoofProfileSpan(profile, t, 1);
    return {
      singleEave: span(single, -2),
      singleCrest: span(single, 3.2),
      gableEave: span(gable, -2),
      gableRidge: span(gable, 3.4),
    };
  });

  for (const pair of [
    [result.singleEave, result.singleCrest],
    [result.gableEave, result.gableRidge],
  ]) {
    expect(pair[0]).not.toBeNull();
    expect(pair[1]).not.toBeNull();
    expect(pair[0].tLow).toBeCloseTo(pair[1].tLow, 3);
    expect(pair[0].tHigh).toBeCloseTo(pair[1].tHigh, 3);
    expect(pair[0].line.slope).toBeCloseTo(pair[1].line.slope, 3);
  }
  expect(result.singleEave.gable).toBe(false);
  expect(result.singleCrest.gable).toBe(false);
  expect(result.gableEave.gable).toBe(true);
  expect(result.gableRidge.gable).toBe(true);
  expect(result.gableEave.tHigh).toBeGreaterThan(3.3);
  expect(result.gableEave.tHigh).toBeLessThan(3.9);
});

test('a flat single-slope crest is not treated as a gable ridge', async ({ page }) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean(globalThis.__holzDebug));
  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const single = [
      { t: -4.35, y: 4.97 },
      { t: -3.0, y: 5.05 },
      { t: -1.0, y: 5.16 },
      { t: 1.0, y: 5.27 },
      { t: 2.85, y: 5.37 },
      { t: 3.2, y: 5.39 },
      { t: 3.55, y: 5.4 },
    ];
    const gable = [
      ...single,
      { t: 3.9, y: 5.34 },
      { t: 4.3, y: 5.23 },
      { t: 5.0, y: 5.08 },
    ];
    return {
      single: d.facadeRoofRidgeCapCenter(single, 3.55),
      gable: d.facadeRoofRidgeCapCenter(gable, 3.75),
    };
  });

  expect(result.single).toBeNull();
  expect(result.gable).toBeGreaterThan(2.8);
  expect(result.gable).toBeLessThan(3.8);
});

test('wall offset dialog is named for the curb', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('daeStudioLang', 'ru'));
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/curb-step/step.obj',
    'tests/fixtures/curb-step/step.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await expect(page.locator('#facadeOffsetTitle')).toHaveText('Отступ от бордюра');
});

test('base profile repeats with a 210 mm overlap and sits on the curb', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/curb-step/step.obj',
    'tests/fixtures/curb-step/step.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);

  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Sockelprofil Giebelwand Standard' }).first().click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true, null, { timeout: 15000 });

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const wall = d.state.facadeWallTargets.find((element) => /wand|wall/i.test(element.group?.label || ''))
      || d.state.facadeWallTargets[0];
    const bounds = new d.THREE.Box3().setFromObject(wall.object);
    const centerX = (bounds.min.x + bounds.max.x) / 2;
    d.camera.position.set(centerX, 2.5, bounds.max.z + 15);
    d.controls.target.set(centerX, 2.5, bounds.max.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      a: project(bounds.min.x + 0.3, 2.5, bounds.max.z),
      b: project(bounds.max.x - 0.3, 2.5, bounds.max.z),
      wallZ: bounds.max.z,
    };
  });

  await page.mouse.click(screen.a.x, screen.a.y);
  await page.waitForTimeout(250);
  await page.mouse.click(screen.b.x, screen.b.y);
  await page.waitForTimeout(1000);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const result = await page.evaluate((wallZ) => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const runEnd = new d.THREE.Vector3().fromArray(row.params.origin)
      .addScaledVector(new d.THREE.Vector3().fromArray(row.params.axisX), row.params.length);
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => {
        const sheet = child.userData.facadeSheet;
        const box = new d.THREE.Box3().setFromObject(child);
        return {
          left: Math.round(sheet.leftOffset * 1000) / 1000,
          length: Math.round(sheet.length * 1000) / 1000,
          bottomY: Math.round(sheet.bottomY * 1000) / 1000,
          minZ: Math.round(box.min.z * 1000) / 1000,
          maxZ: Math.round(box.max.z * 1000) / 1000,
          minX: Math.round(box.min.x * 1000) / 1000,
          maxX: Math.round(box.max.x * 1000) / 1000,
          minY: Math.round(box.min.y * 1000) / 1000,
        };
      })
      .sort((a, b) => a.left - b.left);
    return {
      kind: row.params.kind,
      elementId: row.params.elementId,
      pieceLength: row.params.width,
      overlap: row.params.overlap,
      seatOffset: row.params.seatOffset,
      color: row.params.color,
      runEndX: Math.round(runEnd.x * 1000) / 1000,
      pieces,
      wallZ: Math.round(wallZ * 1000) / 1000,
    };
  }, screen.wallZ);

  expect(result.kind).toBe('base');
  expect(result.elementId).toBe('sockelprofil-giebelwand-standard');
  expect(result.pieceLength).toBeCloseTo(4.5, 2);
  expect(result.overlap).toBeCloseTo(0.21, 2);
  expect(result.pieces).toHaveLength(4);

  expect(result.pieces[0].left).toBeCloseTo(0, 2);
  expect(result.pieces[0].length).toBeCloseTo(4.5, 2);
  expect(result.pieces[1].left).toBeCloseTo(4.29, 2);
  expect(result.pieces[1].length).toBeCloseTo(0.51, 2);
  expect(result.pieces[0].left + result.pieces[0].length - result.pieces[1].left).toBeCloseTo(0.21, 2);
  expect(result.pieces[2].left).toBeCloseTo(4.8, 2);
  expect(result.pieces[2].length).toBeCloseTo(4.5, 2);

  expect(result.pieces[0].bottomY).toBeCloseTo(0.466, 2);
  expect(result.pieces[2].bottomY).toBeCloseTo(0.966, 2);
  expect(result.pieces[0].minY).toBeCloseTo(0.466, 2);
  expect(result.pieces[2].minY).toBeCloseTo(0.966, 2);
  expect(result.seatOffset).toBeCloseTo(-0.034, 3);
  expect(result.color).toBe('#383e42');
  expect(result.pieces[1].maxX).toBeCloseTo(0.1, 2);
  expect(result.pieces[3].maxX).toBeCloseTo(result.runEndX, 2);

  expect(Math.abs(result.pieces[0].minZ - result.wallZ)).toBeLessThan(0.01);
  expect(result.pieces[0].maxZ).toBeGreaterThan(result.wallZ + 0.05);
});

test('base profile can be placed from curb points', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/curb-step/step.obj',
    'tests/fixtures/curb-step/step.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Sockelprofil Giebelwand Standard' }).first().click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeMode === true
      && globalThis.__holzDebug?.state?.facadeBaseMode === true,
    null,
    { timeout: 15000 },
  );

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const wall = d.state.facadeWallTargets.find((element) => /wand|wall/i.test(element.group?.label || ''))
      || d.state.facadeWallTargets[0];
    const bounds = new d.THREE.Box3().setFromObject(wall.object);
    const centerX = (bounds.min.x + bounds.max.x) / 2;
    d.camera.position.set(centerX, 2.5, bounds.max.z + 15);
    d.controls.target.set(centerX, 2.5, bounds.max.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      low: project(-4.2, 0.5, -0.1),
      high: project(4.2, 1.0, -0.1),
      edge: project(-4.9, 0.5, -0.1),
      wallZ: bounds.max.z,
    };
  });

  await page.mouse.move(screen.edge.x, screen.edge.y);
  await page.waitForTimeout(250);
  const cursor = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      visible: d.rulerCursor.visible,
      color: d.rulerCursor.material.color.getHexString(),
    };
  });
  expect(cursor.visible).toBe(true);
  expect(['a5f3ff', 'ffd166']).toContain(cursor.color);

  await page.mouse.click(screen.low.x, screen.low.y);
  await page.waitForTimeout(250);
  await page.mouse.click(screen.high.x, screen.high.y);
  await page.waitForTimeout(1200);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const result = await page.evaluate((wallZ) => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const round = (value) => Math.round(value * 1000) / 1000;
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => {
        const sheet = child.userData.facadeSheet;
        const box = new d.THREE.Box3().setFromObject(child);
        return {
          left: round(sheet.leftOffset),
          bottomY: round(sheet.bottomY),
          minZ: round(box.min.z),
        };
      })
      .sort((a, b) => a.left - b.left);
    return {
      kind: row.params.kind,
      length: round(row.params.length),
      pieces,
      wallZ: round(wallZ),
    };
  }, screen.wallZ);

  expect(result.kind).toBe('base');
  expect(result.length).toBeGreaterThan(7.5);
  expect(result.length).toBeLessThan(9.0);
  expect(result.pieces.length).toBeGreaterThanOrEqual(2);
  expect(result.pieces.some((piece) => Math.abs(piece.bottomY - 0.466) < 0.02)).toBe(true);
  expect(result.pieces.some((piece) => Math.abs(piece.bottomY - 0.966) < 0.02)).toBe(true);
  expect(Math.abs(result.pieces[0].minZ - result.wallZ)).toBeLessThan(0.01);
});

test('rear wall base profile places with the base mode', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/curb-step/step.obj',
    'tests/fixtures/curb-step/step.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'Sockelprofil Rückwand Standard' });
  await expect(card).toHaveCount(1);
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeMode === true
      && globalThis.__holzDebug?.state?.facadeBaseMode === true,
    null,
    { timeout: 15000 },
  );

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const wall = d.state.facadeWallTargets.find((element) => /wand|wall/i.test(element.group?.label || ''))
      || d.state.facadeWallTargets[0];
    const bounds = new d.THREE.Box3().setFromObject(wall.object);
    const centerX = (bounds.min.x + bounds.max.x) / 2;
    d.camera.position.set(centerX, 2.5, bounds.max.z + 15);
    d.controls.target.set(centerX, 2.5, bounds.max.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      a: project(bounds.min.x + 0.3, 2.5, bounds.max.z),
      b: project(bounds.max.x - 0.3, 2.5, bounds.max.z),
      wallZ: bounds.max.z,
    };
  });
  await page.mouse.click(screen.a.x, screen.a.y);
  await page.waitForTimeout(250);
  await page.mouse.click(screen.b.x, screen.b.y);
  await page.waitForTimeout(1200);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const result = await page.evaluate((wallZ) => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const round = (value) => Math.round(value * 1000) / 1000;
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => {
        const sheet = child.userData.facadeSheet;
        const box = new d.THREE.Box3().setFromObject(child);
        return {
          left: round(sheet.leftOffset),
          bottomY: round(sheet.bottomY),
          minZ: round(box.min.z),
        };
      })
      .sort((a, b) => a.left - b.left);
    return {
      kind: row.params.kind,
      elementId: row.params.elementId,
      height: row.params.height,
      color: row.params.color,
      seatOffset: row.params.seatOffset,
      length: round(row.params.length),
      pieces,
      wallZ: round(wallZ),
    };
  }, screen.wallZ);

  expect(result.kind).toBe('base');
  expect(result.elementId).toBe('sockelprofil-rueckwand-standard');
  expect(result.height).toBeCloseTo(0.2753, 3);
  expect(result.color).toBe('#383e42');
  expect(result.seatOffset).toBeCloseTo(-0.034, 3);
  expect(result.length).toBeCloseTo(9.4, 1);
  expect(result.pieces.length).toBeGreaterThanOrEqual(2);
  expect(result.pieces[0].bottomY).toBeCloseTo(0.466, 2);
  expect(result.pieces[result.pieces.length - 1].bottomY).toBeCloseTo(0.966, 2);
  expect(Math.abs(result.pieces[0].minZ - result.wallZ)).toBeLessThan(0.01);
});

test('BSH4 covers the picked timber', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'BSH4' });
  await expect(card).toHaveCount(1);
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeMode === true
      && globalThis.__holzDebug?.state?.facadeBlendeMode === true,
    null,
    { timeout: 15000 },
  );

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const board = d.state.facadeBlendeTargets[0];
    const bounds = new d.THREE.Box3().setFromObject(board.object);
    const centerX = (bounds.min.x + bounds.max.x) / 2;
    const centerY = (bounds.min.y + bounds.max.y) / 2;
    const frontZ = bounds.max.z;
    d.camera.position.set(centerX, centerY, frontZ + 10);
    d.controls.target.set(centerX, centerY, frontZ);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    const wall = project(centerX, bounds.min.y - 1, frontZ - 0.2);
    return {
      wallHit: Boolean(d.pickFacadeBlendePoint(wall.x, wall.y)),
      a: project(bounds.min.x + 1, centerY, frontZ),
      b: project(bounds.max.x - 1, centerY, frontZ),
    };
  });

  // Any timber is a valid target now, including the wall panel.
  expect(screen.wallHit).toBe(true);

  await page.mouse.click(screen.a.x, screen.a.y);
  await page.waitForTimeout(250);
  await page.mouse.click(screen.b.x, screen.b.y);
  await page.waitForTimeout(1000);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => {
        const sheet = child.userData.facadeSheet;
        const box = new d.THREE.Box3().setFromObject(child);
        return {
          left: Math.round(sheet.leftOffset * 1000) / 1000,
          visibleWidth: Math.round(sheet.visibleWidth * 1000) / 1000,
          minY: Math.round(box.min.y * 1000) / 1000,
          maxY: Math.round(box.max.y * 1000) / 1000,
          minZ: Math.round(box.min.z * 1000) / 1000,
          clipPlanes: child.material.clippingPlanes?.length || 0,
        };
      })
      .sort((a, b) => a.left - b.left);
    const board = d.state.facadeBlendeTargets[0];
    const frontZ = new d.THREE.Box3().setFromObject(board.object).max.z;
    return {
      rows: d.state.facadeRows.length,
      kind: params.kind,
      elementId: params.elementId,
      width: params.width,
      height: params.height,
      rowHeight: params.rowHeight,
      effectiveWidth: params.effectiveWidth,
      length: params.length,
      color: params.color,
      originZ: params.origin[2],
      frontZ,
      sheets: d.state.facadeSheets.length,
      pieces,
    };
  });

  expect(result.rows).toBe(1);
  expect(result.kind).toBe('blende');
  expect(result.elementId).toBe('bsh4');
  expect(result.width).toBeCloseTo(1.1293, 2);
  expect(result.height).toBeCloseTo(1, 2);
  expect(result.rowHeight).toBeCloseTo(0.44, 2);
  expect(result.effectiveWidth).toBeCloseTo(1.0804, 2);
  expect(result.length).toBeCloseTo(7, 1);
  expect(result.color).toBe('#383e42');
  expect(result.originZ).toBeCloseTo(result.frontZ, 3);
  expect(result.sheets).toBe(7);
  expect(result.pieces).toHaveLength(7);

  for (const piece of result.pieces) {
    expect(piece.minY).toBeCloseTo(3.2, 2);
    expect(piece.maxY).toBeCloseTo(3.64, 2);
    expect(piece.minZ).toBeCloseTo(result.frontZ, 3);
  }
  expect(result.pieces[0].left).toBeCloseTo(0, 2);
  expect(result.pieces[0].visibleWidth).toBeCloseTo(1.1293, 2);
  expect(result.pieces[0].clipPlanes).toBe(0);
  expect(result.pieces[6].left).toBeCloseTo(6.482, 2);
  expect(result.pieces[6].visibleWidth).toBeCloseTo(result.length - result.pieces[6].left, 2);
  expect(result.pieces[6].visibleWidth).toBeLessThan(0.6);
  expect(result.pieces[6].clipPlanes).toBe(1);

  const restored = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    return {
      rows: d.state.facadeRows.length,
      sheets: d.state.facadeSheets.length,
      kind: d.state.facadeRows[0]?.params?.kind,
      rowHeight: d.state.facadeRows[0]?.params?.rowHeight,
    };
  });
  expect(restored.rows).toBe(1);
  expect(restored.sheets).toBe(7);
  expect(restored.kind).toBe('blende');
  expect(restored.rowHeight).toBeCloseTo(0.44, 2);
});

test('BSH1 covers the bottom of the Blende with a 120 mm overlap', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'BSH1' });
  await expect(card).toHaveCount(1);
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeMode === true
      && globalThis.__holzDebug?.state?.facadeBlendeMode === true,
    null,
    { timeout: 15000 },
  );

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const board = d.state.facadeBlendeTargets[0];
    const bounds = new d.THREE.Box3().setFromObject(board.object);
    const centerX = (bounds.min.x + bounds.max.x) / 2;
    const centerY = (bounds.min.y + bounds.max.y) / 2;
    const frontZ = bounds.max.z;
    d.camera.position.set(centerX, centerY, frontZ + 10);
    d.controls.target.set(centerX, centerY, frontZ);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      a: project(bounds.min.x + 1.2, centerY, frontZ),
      b: project(bounds.max.x - 1.2, centerY, frontZ),
    };
  });

  await page.mouse.click(screen.a.x, screen.a.y);
  await page.waitForTimeout(250);
  await page.mouse.click(screen.b.x, screen.b.y);
  await page.waitForTimeout(1000);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => {
        const sheet = child.userData.facadeSheet;
        const box = new d.THREE.Box3().setFromObject(child);
        return {
          left: Math.round(sheet.leftOffset * 1000) / 1000,
          visibleWidth: Math.round(sheet.visibleWidth * 1000) / 1000,
          minY: Math.round(box.min.y * 1000) / 1000,
          maxY: Math.round(box.max.y * 1000) / 1000,
          minZ: Math.round(box.min.z * 1000) / 1000,
          clipPlanes: child.material.clippingPlanes?.length || 0,
        };
      })
      .sort((a, b) => a.left - b.left);
    const board = d.state.facadeBlendeTargets[0];
    const frontZ = new d.THREE.Box3().setFromObject(board.object).max.z;
    return {
      kind: params.kind,
      elementId: params.elementId,
      strip: params.strip === true,
      width: params.width,
      height: params.height,
      rowHeight: params.rowHeight,
      effectiveWidth: params.effectiveWidth,
      count: params.count,
      length: params.length,
      bottomY: params.bottomY,
      offset: params.offset,
      originZ: params.origin[2],
      frontZ,
      color: params.color,
      sheets: d.state.facadeSheets.length,
      handles: d.state.facadeBlendeHandleRow,
      handleGroupVisible: d.facadeBlendeHandleGroup.visible,
      labels: [...globalThis.document.querySelectorAll('.facade-setting-label')].map((el) => el.textContent),
      pieces,
    };
  });

  expect(result.kind).toBe('blende');
  expect(result.elementId).toBe('bsh1');
  expect(result.strip).toBe(true);
  expect(result.width).toBeCloseTo(3.55, 2);
  expect(result.height).toBeCloseTo(0.1219, 3);
  expect(result.rowHeight).toBeCloseTo(0.1219, 3);
  expect(result.effectiveWidth).toBeCloseTo(3.43, 2);
  expect(result.count).toBe(2);
  expect(result.length).toBeCloseTo(6.6, 1);
  expect(result.bottomY).toBeCloseTo(3.18, 2);
  expect(result.offset).toBeCloseTo(-0.02, 3);
  expect(result.originZ).toBeCloseTo(result.frontZ, 3);
  expect(result.color).toBe('#383e42');
  expect(result.sheets).toBe(2);
  expect(result.handles).toBeNull();
  expect(result.handleGroupVisible).toBe(false);
  expect(result.labels).toContain('Offset from the Blende bottom');
  expect(result.pieces).toHaveLength(2);
  expect(result.pieces[0].left).toBeCloseTo(0, 2);
  expect(result.pieces[0].visibleWidth).toBeCloseTo(3.55, 2);
  expect(result.pieces[0].clipPlanes).toBe(0);
  expect(result.pieces[1].left).toBeCloseTo(3.43, 2);
  expect(result.pieces[1].visibleWidth).toBeCloseTo(result.length - result.pieces[1].left, 2);
  expect(result.pieces[1].visibleWidth).toBeLessThan(3.55);
  expect(result.pieces[1].clipPlanes).toBe(1);
  for (const piece of result.pieces) {
    expect(piece.minY).toBeCloseTo(3.18, 2);
    expect(piece.maxY).toBeCloseTo(3.3019, 3);
    expect(piece.minZ).toBeCloseTo(result.frontZ, 3);
  }

  await page.locator('.facade-elements-group-head').first().click();
  await page.waitForTimeout(200);
  const offsetInput = page.locator('.facade-setting-row input[type="number"]').first();
  await expect(offsetInput).toHaveValue('-20');
  await offsetInput.fill('100');
  await offsetInput.press('Enter');
  await page.waitForTimeout(500);
  const moved = await page.evaluate(() => {
    const params = globalThis.__holzDebug.state.facadeRows[0].params;
    return { bottomY: params.bottomY, rowHeight: params.rowHeight, offset: params.offset };
  });
  expect(moved.offset).toBeCloseTo(0.1, 3);
  expect(moved.bottomY).toBeCloseTo(3.3, 2);
  expect(moved.rowHeight).toBeCloseTo(0.1219, 3);

  const restored = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    const params = d.state.facadeRows[0]?.params || {};
    return {
      rows: d.state.facadeRows.length,
      sheets: d.state.facadeSheets.length,
      strip: params.strip === true,
      offset: params.offset,
      bottomY: params.bottomY,
      rowHeight: params.rowHeight,
    };
  });
  expect(restored.rows).toBe(1);
  expect(restored.sheets).toBe(2);
  expect(restored.strip).toBe(true);
  expect(restored.offset).toBeCloseTo(0.1, 3);
  expect(restored.bottomY).toBeCloseTo(3.3, 2);
  expect(restored.rowHeight).toBeCloseTo(0.1219, 3);
});

test('BSH4 row height handles snap to wood edges', async ({ page }) => {
  test.setTimeout(60000);
  await placeBlendeRowForHeight(page);
  const first = await blendeHeightPoints(page);

  expect(first.handlesVisible).toBe(true);
  expect(first.rowHeight).toBeCloseTo(0.44, 2);

  await page.mouse.move(first.top.x, first.top.y);
  await page.waitForTimeout(300);
  const hover = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const handle = d.facadeBlendeHandleGroup.children[0];
    return {
      side: d.state.facadeBlendeHoverSide,
      scale: handle?.scale.x || 0,
    };
  });
  expect(hover.side).toBe('top');
  expect(hover.scale).toBeGreaterThan(1.05);

  await page.mouse.down();
  await page.mouse.move(first.topTarget.x, first.topTarget.y, { steps: 12 });
  await page.waitForTimeout(150);
  const dragging = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const handle = d.facadeBlendeHandleGroup.children[0];
    return {
      side: d.state.facadeBlendeDrag?.side || null,
      scale: handle?.scale.x || 0,
    };
  });
  expect(dragging.side).toBe('top');
  expect(dragging.scale).toBeGreaterThan(1.15);
  const cursor = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      visible: d.rulerCursor.visible,
      color: d.rulerCursor.material.color.getHexString(),
    };
  });
  expect(cursor.visible).toBe(true);
  expect(['a5f3ff', 'ffd166']).toContain(cursor.color);
  await page.mouse.up();
  await page.waitForTimeout(400);

  const afterTop = await page.evaluate(() => {
    const params = globalThis.__holzDebug.state.facadeRows[0].params;
    return { bottomY: params.bottomY, rowHeight: params.rowHeight };
  });
  expect(afterTop.bottomY).toBeCloseTo(3.2, 2);
  expect(afterTop.bottomY + afterTop.rowHeight).toBeCloseTo(4, 2);
  expect(afterTop.rowHeight).toBeCloseTo(0.8, 2);

  const second = await blendeHeightPoints(page);
  await page.mouse.move(second.bottom.x, second.bottom.y);
  await page.mouse.down();
  await page.mouse.move(second.bottomTarget.x, second.bottomTarget.y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(400);

  const afterBottom = await page.evaluate(() => {
    const params = globalThis.__holzDebug.state.facadeRows[0].params;
    return { bottomY: params.bottomY, rowHeight: params.rowHeight };
  });
  expect(afterBottom.bottomY).toBeCloseTo(0, 2);
  expect(afterBottom.bottomY + afterBottom.rowHeight).toBeCloseTo(4, 2);
  expect(afterBottom.rowHeight).toBeCloseTo(4, 2);

  await page.keyboard.press('Control+z');
  await page.waitForTimeout(400);
  const undoBottom = await page.evaluate(() => {
    const params = globalThis.__holzDebug.state.facadeRows[0].params;
    return { bottomY: params.bottomY, rowHeight: params.rowHeight };
  });
  expect(undoBottom.bottomY).toBeCloseTo(3.2, 2);
  expect(undoBottom.rowHeight).toBeCloseTo(0.8, 2);

  await page.keyboard.press('Control+z');
  await page.waitForTimeout(400);
  const undoTop = await page.evaluate(() => {
    const params = globalThis.__holzDebug.state.facadeRows[0].params;
    return { bottomY: params.bottomY, rowHeight: params.rowHeight };
  });
  expect(undoTop.bottomY).toBeCloseTo(3.2, 2);
  expect(undoTop.rowHeight).toBeCloseTo(0.44, 2);
});

test('BSH4 row has an adjustable offset from the Blende bottom', async ({ page }) => {
  test.setTimeout(60000);
  await placeBlendeRowForHeight(page);
  const before = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const params = d.state.facadeRows[0].params;
    return {
      handles: d.state.facadeBlendeHandleRow,
      rowHeight: params.rowHeight,
      bottomY: params.bottomY,
      offset: params.offset,
    };
  });
  expect(before.handles).toBe(0);
  expect(before.rowHeight).toBeCloseTo(0.44, 2);
  expect(before.bottomY).toBeCloseTo(3.2, 2);
  expect(before.offset).toBe(0);

  await page.locator('.facade-elements-group-head').first().click();
  await page.waitForTimeout(200);
  const labels = await page.evaluate(() => (
    [...globalThis.document.querySelectorAll('.facade-setting-label')].map((el) => el.textContent)
  ));
  expect(labels).toContain('Offset from the Blende bottom');

  const offsetInput = page.locator('.facade-setting-row input[type="number"]').first();
  await expect(offsetInput).toHaveValue('0');
  await offsetInput.fill('100');
  await offsetInput.press('Enter');
  await page.waitForTimeout(500);

  const moved = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => {
        const box = new d.THREE.Box3().setFromObject(child);
        return { minY: box.min.y, maxY: box.max.y };
      });
    return {
      bottomY: params.bottomY,
      rowHeight: params.rowHeight,
      offset: params.offset,
      handles: d.state.facadeBlendeHandleRow,
      minY: Math.min(...pieces.map((piece) => piece.minY)),
      maxY: Math.max(...pieces.map((piece) => piece.maxY)),
    };
  });
  expect(moved.offset).toBeCloseTo(0.1, 3);
  expect(moved.bottomY).toBeCloseTo(3.3, 2);
  expect(moved.rowHeight).toBeCloseTo(0.44, 2);
  expect(moved.minY).toBeCloseTo(3.3, 2);
  expect(moved.maxY).toBeCloseTo(3.74, 2);
  expect(moved.handles).toBe(0);

  const restored = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    const params = d.state.facadeRows[0]?.params || {};
    return {
      rows: d.state.facadeRows.length,
      bottomY: params.bottomY,
      rowHeight: params.rowHeight,
      offset: params.offset,
    };
  });
  expect(restored.rows).toBe(1);
  expect(restored.offset).toBeCloseTo(0.1, 3);
  expect(restored.bottomY).toBeCloseTo(3.3, 2);
  expect(restored.rowHeight).toBeCloseTo(0.44, 2);
});

test('BSH4 row width handles drag and snap to wood edges', async ({ page }) => {
  test.setTimeout(60000);
  await placeBlendeRowForHeight(page);
  if (await page.locator('#facadeElementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseFacadeElements').click();
  }
  const first = await blendeWidthPoints(page);

  expect(first.handlesVisible).toBe(true);
  expect(first.length).toBeCloseTo(7, 1);

  await page.mouse.move(first.start.x, first.start.y);
  await page.waitForTimeout(300);
  const hoverStart = await page.evaluate(() => globalThis.__holzDebug.state.facadeBlendeHoverSide);
  expect(hoverStart).toBe('start');
  await page.mouse.move(first.end.x, first.end.y);
  await page.waitForTimeout(300);
  const hoverEnd = await page.evaluate(() => globalThis.__holzDebug.state.facadeBlendeHoverSide);
  expect(hoverEnd).toBe('end');

  await page.mouse.move(first.start.x, first.start.y);
  await page.mouse.down();
  await page.mouse.move(first.leftTarget.x, first.leftTarget.y, { steps: 12 });
  await page.waitForTimeout(150);
  const dragging = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      side: d.state.facadeBlendeDrag?.side || null,
      cursorVisible: d.rulerCursor.visible,
      cursorColor: d.rulerCursor.material.color.getHexString(),
    };
  });
  expect(dragging.side).toBe('start');
  expect(dragging.cursorVisible).toBe(true);
  expect(['a5f3ff', 'ffd166']).toContain(dragging.cursorColor);
  await page.mouse.up();
  await page.waitForTimeout(400);

  const afterStart = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const panels = row.group.children.filter(
      (child) => child.userData.facadeSheet && !child.userData.facadeProxy,
    );
    return {
      originX: row.params.origin[0],
      length: row.params.length,
      count: row.params.count,
      panels: panels.length,
      sheets: d.state.facadeSheets.length,
      adjustHidden: globalThis.document.getElementById('facadeBaseAdjust').hidden,
      delta: Number(globalThis.document.getElementById('facadeBaseAdjustDelta').value),
      deltaLabel: globalThis.document.getElementById('facadeBaseAdjustDeltaLabel').textContent,
      metaLabel: globalThis.document.getElementById('facadeBaseAdjustLengthLabel').textContent,
      meta: Number(globalThis.document.getElementById('facadeBaseAdjustLength').textContent),
    };
  });
  const endX = first.origin[0] + first.length;
  const expectedStartLength = endX - first.boardMinX;
  const expectedStartCount = Math.max(1,
    Math.ceil((expectedStartLength - first.panelWidth) / first.effectiveWidth) + 1);
  expect(afterStart.originX).toBeCloseTo(first.boardMinX, 2);
  expect(afterStart.length).toBeCloseTo(expectedStartLength, 2);
  expect(afterStart.count).toBe(expectedStartCount);
  expect(afterStart.panels).toBe(expectedStartCount);
  expect(afterStart.sheets).toBe(expectedStartCount);
  expect(afterStart.adjustHidden).toBe(false);
  expect(afterStart.delta).toBeCloseTo((afterStart.length - first.length) * 1000, 0);
  expect(afterStart.deltaLabel).toBe('Width');
  expect(afterStart.metaLabel).toBe('Row width');
  expect(afterStart.meta).toBe(Math.round(afterStart.length * 1000));

  const second = await blendeWidthPoints(page);
  await page.mouse.move(second.end.x, second.end.y);
  await page.mouse.down();
  await page.mouse.move(second.rightTarget.x, second.rightTarget.y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(400);

  const afterEnd = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    return {
      originX: row.params.origin[0],
      length: row.params.length,
      count: row.params.count,
      sheets: d.state.facadeSheets.length,
      adjustHidden: globalThis.document.getElementById('facadeBaseAdjust').hidden,
      delta: Number(globalThis.document.getElementById('facadeBaseAdjustDelta').value),
    };
  });
  const expectedEndLength = first.boardMaxX - first.boardMinX;
  const expectedEndCount = Math.max(1,
    Math.ceil((expectedEndLength - first.panelWidth) / first.effectiveWidth) + 1);
  expect(afterEnd.originX).toBeCloseTo(first.boardMinX, 2);
  expect(afterEnd.length).toBeCloseTo(expectedEndLength, 2);
  expect(afterEnd.count).toBe(expectedEndCount);
  expect(afterEnd.sheets).toBe(expectedEndCount);
  expect(afterEnd.adjustHidden).toBe(false);
  expect(afterEnd.delta).toBeCloseTo((afterEnd.length - afterStart.length) * 1000, 0);

  await page.keyboard.press('Control+z');
  await page.waitForTimeout(400);
  const undoEnd = await page.evaluate(() => {
    const params = globalThis.__holzDebug.state.facadeRows[0].params;
    return { originX: params.origin[0], length: params.length };
  });
  expect(undoEnd.originX).toBeCloseTo(first.boardMinX, 2);
  expect(undoEnd.length).toBeCloseTo(expectedStartLength, 2);

  await page.keyboard.press('Control+z');
  await page.waitForTimeout(400);
  const undoStart = await page.evaluate(() => {
    const params = globalThis.__holzDebug.state.facadeRows[0].params;
    return { originX: params.origin[0], length: params.length, count: params.count };
  });
  expect(undoStart.originX).toBeCloseTo(first.origin[0], 2);
  expect(undoStart.length).toBeCloseTo(first.length, 2);
  expect(undoStart.count).toBe(first.count);
});

test('BSH4 row width change panel edits the row width', async ({ page }) => {
  test.setTimeout(60000);
  await placeBlendeRowForHeight(page);
  if (await page.locator('#facadeElementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseFacadeElements').click();
  }
  const first = await blendeWidthPoints(page);

  await page.mouse.move(first.start.x, first.start.y);
  await page.mouse.down();
  await page.mouse.move(first.leftTarget.x, first.leftTarget.y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(400);

  const deltaInput = page.locator('#facadeBaseAdjustDelta');
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await deltaInput.fill('1500');
  await page.waitForTimeout(300);
  const adjusted = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const panels = row.group.children.filter(
      (child) => child.userData.facadeSheet && !child.userData.facadeProxy,
    );
    return {
      originX: row.params.origin[0],
      length: row.params.length,
      count: row.params.count,
      panels: panels.length,
      sheets: d.state.facadeSheets.length,
      meta: Number(globalThis.document.getElementById('facadeBaseAdjustLength').textContent),
    };
  });
  const expectedLength = first.length + 1.5;
  const expectedCount = Math.max(1,
    Math.ceil((expectedLength - first.panelWidth) / first.effectiveWidth) + 1);
  expect(adjusted.length).toBeCloseTo(expectedLength, 2);
  expect(adjusted.originX).toBeCloseTo(first.origin[0] - 1.5, 2);
  expect(adjusted.originX + adjusted.length).toBeCloseTo(first.origin[0] + first.length, 2);
  expect(adjusted.count).toBe(expectedCount);
  expect(adjusted.panels).toBe(expectedCount);
  expect(adjusted.sheets).toBe(expectedCount);
  expect(adjusted.meta).toBe(Math.round(expectedLength * 1000));

  await deltaInput.press('Enter');
  await page.waitForTimeout(300);
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();
});

test('BSH3 caps any board top with a 100 mm overlap', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'BSH3' });
  await expect(card).toHaveCount(1);
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeMode === true
      && globalThis.__holzDebug?.state?.facadeCapMode === true,
    null,
    { timeout: 15000 },
  );

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const board = d.state.facadeBlendeTargets[0];
    const bounds = new d.THREE.Box3().setFromObject(board.object);
    const centerX = (bounds.min.x + bounds.max.x) / 2;
    const centerZ = (bounds.min.z + bounds.max.z) / 2;
    const topY = bounds.max.y;
    d.camera.position.set(centerX, topY + 4, bounds.max.z + 12);
    d.controls.target.set(centerX, topY - 0.1, centerZ);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      a: project(bounds.min.x + 1.2, topY, centerZ),
      b: project(bounds.max.x - 1.2, topY, centerZ),
      corner: project(bounds.min.x + 0.05, topY, bounds.max.z - 0.05),
      topY,
      centerZ,
      frontZ: bounds.max.z,
    };
  });

  await page.mouse.move(screen.corner.x, screen.corner.y);
  await page.waitForTimeout(250);
  const cursor = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      visible: d.rulerCursor.visible,
      color: d.rulerCursor.material.color.getHexString(),
    };
  });
  expect(cursor.visible).toBe(true);
  expect(['a5f3ff', 'ffd166']).toContain(cursor.color);

  await page.mouse.click(screen.a.x, screen.a.y);
  await page.waitForTimeout(250);
  await page.mouse.click(screen.b.x, screen.b.y);
  await page.waitForTimeout(1000);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => {
        const sheet = child.userData.facadeSheet;
        const box = new d.THREE.Box3().setFromObject(child);
        return {
          left: Math.round(sheet.leftOffset * 1000) / 1000,
          visibleWidth: Math.round(sheet.visibleWidth * 1000) / 1000,
          minY: Math.round(box.min.y * 1000) / 1000,
          maxY: Math.round(box.max.y * 1000) / 1000,
          minZ: Math.round(box.min.z * 1000) / 1000,
          maxZ: Math.round(box.max.z * 1000) / 1000,
          clipPlanes: child.material.clippingPlanes?.length || 0,
        };
      })
      .sort((a, b) => a.left - b.left);
    return {
      kind: params.kind,
      elementId: params.elementId,
      cap: params.cap === true,
      strip: params.strip === true,
      width: params.width,
      height: params.height,
      rowHeight: params.rowHeight,
      effectiveWidth: params.effectiveWidth,
      count: params.count,
      length: params.length,
      bottomY: params.bottomY,
      origin: params.origin,
      axisZ: params.axisZ,
      color: params.color,
      sheets: d.state.facadeSheets.length,
      handles: d.state.facadeBlendeHandleRow,
      handleGroupVisible: d.facadeBlendeHandleGroup.visible,
      labels: [...globalThis.document.querySelectorAll('.facade-setting-label')].map((el) => el.textContent),
      pieces,
    };
  });

  expect(result.kind).toBe('blende');
  expect(result.elementId).toBe('bsh3');
  expect(result.cap).toBe(true);
  expect(result.strip).toBe(true);
  expect(result.width).toBeCloseTo(3.55, 2);
  expect(result.height).toBeCloseTo(0.13, 2);
  expect(result.rowHeight).toBeCloseTo(0.13, 2);
  expect(result.effectiveWidth).toBeCloseTo(3.45, 2);
  expect(result.count).toBe(2);
  expect(result.length).toBeCloseTo(6.6, 1);
  expect(result.color).toBe('#383e42');
  expect(result.sheets).toBe(2);
  expect(result.handles).toBeNull();
  expect(result.handleGroupVisible).toBe(false);
  expect(result.axisZ[2]).toBeGreaterThan(0.98);
  expect(result.origin[1]).toBeCloseTo(screen.topY + 0.001, 3);
  expect(result.origin[2]).toBeCloseTo(screen.frontZ + 0.001, 3);
  expect(result.bottomY).toBeCloseTo(screen.topY - 0.129, 3);
  expect(result.labels).not.toContain('Offset from the Blende bottom');
  expect(result.pieces).toHaveLength(2);
  expect(result.pieces[0].left).toBeCloseTo(0, 2);
  expect(result.pieces[0].visibleWidth).toBeCloseTo(3.55, 2);
  expect(result.pieces[0].clipPlanes).toBe(0);
  expect(result.pieces[1].left).toBeCloseTo(3.45, 2);
  expect(result.pieces[1].visibleWidth).toBeCloseTo(result.length - result.pieces[1].left, 2);
  expect(result.pieces[1].clipPlanes).toBe(1);
  for (const piece of result.pieces) {
    expect(piece.minY).toBeCloseTo(screen.topY - 0.129, 3);
    expect(piece.maxY).toBeCloseTo(screen.topY + 0.001, 3);
    expect(piece.minZ).toBeCloseTo(screen.frontZ - 0.119, 3);
    expect(piece.maxZ).toBeCloseTo(screen.frontZ + 0.021, 3);
  }

  const restored = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    const params = d.state.facadeRows[0]?.params || {};
    return {
      rows: d.state.facadeRows.length,
      sheets: d.state.facadeSheets.length,
      cap: params.cap === true,
      elementId: params.elementId,
      rowHeight: params.rowHeight,
      originY: params.origin?.[1],
    };
  });
  expect(restored.rows).toBe(1);
  expect(restored.sheets).toBe(2);
  expect(restored.cap).toBe(true);
  expect(restored.elementId).toBe('bsh3');
  expect(restored.rowHeight).toBeCloseTo(0.13, 2);
  expect(restored.originY).toBeCloseTo(screen.topY + 0.001, 3);
});

test('Einlaufblech caps boards with a 200 mm overlap', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'Einlaufblech' });
  await expect(card).toHaveCount(1);
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeCapMode === true,
    null,
    { timeout: 15000 },
  );

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const box = new d.THREE.Box3(
      new d.THREE.Vector3(0, 0, 0),
      new d.THREE.Vector3(0.12, 0.44, 10),
    );
    const hit = (z) => ({
      point: new d.THREE.Vector3(0.06, 0.44, z),
      normal: new d.THREE.Vector3(0, 1, 0),
      element: null,
      kind: 'surface',
      boardBox: box.clone(),
      topY: 0.44,
      longAxis: new d.THREE.Vector3(0, 0, 1),
    });
    d.createFacadeCapRow(hit(1), hit(9));
    const row = d.state.facadeRows[0];
    const params = row.params;
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => ({
        left: Math.round(child.userData.facadeSheet.leftOffset * 1000) / 1000,
        visibleWidth: Math.round(child.userData.facadeSheet.visibleWidth * 1000) / 1000,
      }));
    const origin = new d.THREE.Vector3().fromArray(params.origin);
    const axisZ = new d.THREE.Vector3().fromArray(params.axisZ);
    let front = -Infinity;
    for (const x of [0, 0.12]) {
      for (const z of [0, 10]) {
        front = Math.max(front, x * axisZ.x + z * axisZ.z);
      }
    }
    return {
      elementId: params.elementId,
      cap: params.cap === true,
      width: params.width,
      effectiveWidth: params.effectiveWidth,
      rowHeight: params.rowHeight,
      length: params.length,
      count: params.count,
      originY: params.origin[1],
      originAlongZ: origin.dot(axisZ),
      front,
      bottomY: params.bottomY,
      pieces,
    };
  });

  expect(result.elementId).toBe('einlaufblech');
  expect(result.cap).toBe(true);
  expect(result.width).toBeCloseTo(3.65, 2);
  expect(result.effectiveWidth).toBeCloseTo(3.45, 2);
  expect(result.rowHeight).toBeCloseTo(0.059, 2);
  expect(result.length).toBeCloseTo(8, 1);
  expect(result.count).toBe(3);
  expect(result.originY).toBeCloseTo(0.4435, 3);
  expect(result.originAlongZ).toBeCloseTo(result.front + 0.001 - 0.12, 3);
  expect(result.bottomY).toBeCloseTo(0.3845, 2);
  expect(result.pieces.map((piece) => piece.left)).toEqual([0, 3.45, 6.9]);
  expect(result.pieces[0].visibleWidth).toBeCloseTo(3.65, 2);
  expect(result.pieces[2].visibleWidth).toBeCloseTo(1.1, 2);
});

test('Obere Metallkappe auto-places a centered full-length row with a 100 mm overlap', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'Obere Metallkappe' });
  await expect(card).toHaveCount(1);
  await expect(card.locator('.facade-manual-wall-btn')).toHaveCount(1);
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeCapMode === true
      && globalThis.__holzDebug?.state?.facadeElement?.id === 'obere-metallkappe',
    null,
    { timeout: 15000 },
  );

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enableDamping = false;
    d.controls.enabled = false;
    d.state.tween = null;
    d.state.customOrbit = null;
    d.state.zoomTargetDistance = null;
    const board = d.state.facadeBlendeTargets[0];
    const bounds = new d.THREE.Box3().setFromObject(board.object);
    const centerX = (bounds.min.x + bounds.max.x) / 2;
    const centerZ = (bounds.min.z + bounds.max.z) / 2;
    const topY = bounds.max.y;
    d.camera.position.set(centerX, topY + 5, bounds.max.z + 10);
    d.controls.target.set(centerX, topY - 0.05, centerZ);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const point = new d.THREE.Vector3(centerX, topY, centerZ).project(d.camera);
    const x = rect.left + (point.x * 0.5 + 0.5) * rect.width;
    const y = rect.top + (-point.y * 0.5 + 0.5) * rect.height;
    d.handleFacadeClick(x, y);
    return {
      x,
      y,
      bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
      centerZ,
      topY,
    };
  });

  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => {
        const sheet = child.userData.facadeSheet;
        const box = new d.THREE.Box3().setFromObject(child);
        return {
          left: Math.round(sheet.leftOffset * 1000) / 1000,
          visibleWidth: Math.round(sheet.visibleWidth * 1000) / 1000,
          minY: box.min.y,
          maxY: box.max.y,
          minZ: box.min.z,
          maxZ: box.max.z,
          clipPlanes: child.material.clippingPlanes?.length || 0,
        };
      })
      .sort((a, b) => a.left - b.left);
    const sheetCount = d.state.facadeSheets.length;
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    return {
      params,
      pieces,
      sheetCount,
      restoredRows: d.state.facadeRows.length,
      restoredSheets: d.state.facadeSheets.length,
      restoredParams: d.state.facadeRows[0]?.params || null,
      capMode: d.state.facadeCapMode,
    };
  });

  expect(result.params.kind).toBe('blende');
  expect(result.params.elementId).toBe('obere-metallkappe');
  expect(result.params.cap).toBe(true);
  expect(result.params.strip).toBe(true);
  expect(result.params.centeredTopCap).toBe(true);
  expect(result.params.autoTopCap).toBe(true);
  expect(result.params.width).toBeCloseTo(3.7, 3);
  expect(result.params.height).toBeCloseTo(0.1, 3);
  expect(result.params.rowHeight).toBeCloseTo(0.1, 3);
  expect(result.params.effectiveWidth).toBeCloseTo(3.6, 3);
  expect(result.params.count).toBe(3);
  expect(result.params.length).toBeCloseTo(9, 2);
  expect(result.params.color).toBe('#383e42');
  expect(result.params.axisX[1]).toBeCloseTo(0, 6);
  expect(Math.abs(result.params.axisX[0])).toBeGreaterThan(0.999);
  expect(result.params.axisY[0]).toBeCloseTo(0, 6);
  expect(result.params.axisY[1]).toBeCloseTo(1, 6);
  expect(result.params.axisY[2]).toBeCloseTo(0, 6);
  expect(result.params.axisZ[1]).toBeCloseTo(0, 6);
  expect(result.params.axisZ[2]).toBeGreaterThan(0.999);
  expect(result.params.origin[0]).toBeCloseTo(screen.bounds.min[0], 3);
  expect(result.params.origin[1]).toBeCloseTo(screen.topY + 0.001, 3);
  expect(result.params.origin[2]).toBeCloseTo(screen.centerZ, 3);
  expect(result.params.bottomY).toBeCloseTo(screen.topY + 0.001 - 0.1, 3);
  expect(result.sheetCount).toBe(3);
  expect(result.pieces.map((piece) => piece.left)).toEqual([0, 3.6, 7.2]);
  expect(result.pieces.map((piece) => piece.visibleWidth)).toEqual([3.7, 3.7, 1.8]);
  for (const piece of result.pieces) {
    expect(piece.minY).toBeCloseTo(screen.topY + 0.001 - 0.1, 3);
    expect(piece.maxY).toBeCloseTo(screen.topY + 0.001, 3);
    expect(piece.minZ).toBeCloseTo(screen.centerZ - 0.07, 3);
    expect(piece.maxZ).toBeCloseTo(screen.centerZ + 0.07, 3);
  }
  expect(result.pieces[0].clipPlanes).toBe(0);
  expect(result.pieces[1].clipPlanes).toBe(0);
  expect(result.pieces[2].clipPlanes).toBe(1);
  expect(result.restoredRows).toBe(1);
  expect(result.restoredSheets).toBe(3);
  expect(result.restoredParams?.elementId).toBe('obere-metallkappe');
  expect(result.restoredParams?.length).toBeCloseTo(9, 2);
  expect(result.restoredParams?.origin[2]).toBeCloseTo(screen.centerZ, 3);
  expect(result.capMode).toBe(true);
});

test('Obere Metallkappe manual mode places a row between two snapped points', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'Obere Metallkappe' });
  await card.locator('.facade-manual-wall-btn').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeTopCapManualMode === true
      && globalThis.__holzDebug?.state?.facadeElement?.id === 'obere-metallkappe',
    null,
    { timeout: 15000 },
  );
  expect(await page.evaluate(() => globalThis.__holzDebug.state.facadeCapMode)).toBe(false);

  // Freeze the camera for deterministic projections; the animation loop calls
  // controls.update() and would otherwise damp any leftover orbit delta.
  await page.evaluate(() => {
    globalThis.__setupTopCapCamera = () => {
      const d = globalThis.__holzDebug;
      d.state.autoRotate = false;
      d.controls.autoRotate = false;
      d.controls.enableDamping = false;
      d.controls.enabled = false;
      d.state.tween = null;
      d.state.customOrbit = null;
      d.state.zoomTargetDistance = null;
      const board = d.state.facadeBlendeTargets[0];
      const bounds = new d.THREE.Box3().setFromObject(board.object);
      const centerX = (bounds.min.x + bounds.max.x) / 2;
      const centerZ = (bounds.min.z + bounds.max.z) / 2;
      const topY = bounds.max.y;
      d.camera.position.set(centerX, topY + 5, bounds.max.z + 10);
      d.controls.target.set(centerX, topY - 0.05, centerZ);
      d.camera.lookAt(d.controls.target);
      d.controls.update();
      d.camera.updateMatrixWorld(true);
      d.renderer.render(d.scene, d.camera);
      const rect = d.renderer.domElement.getBoundingClientRect();
      const project = (x, y, z) => {
        const point = new d.THREE.Vector3(x, y, z).project(d.camera);
        return {
          x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
          y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
        };
      };
      return { bounds, centerX, centerZ, topY, project };
    };
  });
  const geometry = await page.evaluate(() => {
    const { bounds, centerX, centerZ, topY, project } = globalThis.__setupTopCapCamera();
    return {
      bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
      centerZ,
      topY,
      vertex: project(bounds.min.x, topY, bounds.min.z),
      center: project(centerX, topY, centerZ),
    };
  });
  const screen = { ...geometry };

  const firstPick = await page.evaluate(({ vertex, center }) => {
    const d = globalThis.__holzDebug;
    const { bounds, centerZ, topY, project } = globalThis.__setupTopCapCamera();
    const length = Math.hypot(center.x - vertex.x, center.y - vertex.y) || 1;
    const nearVertex = {
      x: vertex.x + (center.x - vertex.x) / length * 5,
      y: vertex.y + (center.y - vertex.y) / length * 5,
    };
    d.handleFacadeClick(nearVertex.x, nearVertex.y);
    const edgeX = bounds.min.x + 6.2;
    const edgePoint = project(edgeX, topY, bounds.min.z);
    const edgeCenter = project(edgeX, topY, centerZ);
    const edgeLength = Math.hypot(edgeCenter.x - edgePoint.x, edgeCenter.y - edgePoint.y) || 1;
    const nearEdge = {
      x: edgePoint.x + (edgeCenter.x - edgePoint.x) / edgeLength * 4,
      y: edgePoint.y + (edgeCenter.y - edgePoint.y) / edgeLength * 4,
    };
    return {
      nearVertex,
      nearEdge,
      kind: d.state.facadeTopCapManual?.startHit?.kind || null,
      point: d.state.facadeTopCapManual?.startHit?.point?.toArray?.() || null,
      marker: Boolean(d.state.facadeMarker),
      hudVisible: !globalThis.document.querySelector('#facadeHud')?.hidden,
      topY,
      edgeX,
    };
  }, geometry);
  expect(firstPick.kind).toBe('vertex');
  expect(firstPick.point[0]).toBeCloseTo(screen.bounds.min[0], 3);
  expect(firstPick.point[1]).toBeCloseTo(screen.topY, 3);
  expect(firstPick.marker).toBe(true);
  expect(firstPick.hudVisible).toBe(true);
  const secondScreen = { x: firstPick.nearEdge.x, y: firstPick.nearEdge.y };

  const secondPick = await page.evaluate((nearEdge) => {
    const d = globalThis.__holzDebug;
    globalThis.__setupTopCapCamera();
    const hit = d.pickFacadeCapPoint(nearEdge.x, nearEdge.y);
    d.updateFacadeManualTopCapPointer(nearEdge.x, nearEdge.y, hit);
    return {
      preview: Boolean(d.getFacadeManualTopCapPreview()),
      hit: hit ? { kind: hit.kind, point: hit.point.toArray() } : null,
    };
  }, secondScreen);
  expect(secondPick.preview).toBe(true);
  expect(secondPick.hit?.kind).toBe('edge');
  expect(secondPick.hit?.point[0]).toBeCloseTo(firstPick.edgeX, 2);

  await page.evaluate((nearEdge) => {
    const d = globalThis.__holzDebug;
    globalThis.__setupTopCapCamera();
    d.handleFacadeClick(nearEdge.x, nearEdge.y);
  }, secondScreen);
  await page.waitForTimeout(300);
  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => {
        const sheet = child.userData.facadeSheet;
        const box = new d.THREE.Box3().setFromObject(child);
        return {
          left: Math.round(sheet.leftOffset * 1000) / 1000,
          visibleWidth: Math.round(sheet.visibleWidth * 1000) / 1000,
          minZ: box.min.z,
          maxZ: box.max.z,
        };
      })
      .sort((a, b) => a.left - b.left);
    return {
      params,
      pieces,
      manualMode: d.state.facadeTopCapManualMode,
      facadeMode: d.state.facadeMode,
      preview: Boolean(d.getFacadeManualTopCapPreview()),
      marker: Boolean(d.state.facadeMarker),
      history: d.state.historyUndo.length,
      hudHidden: globalThis.document.querySelector('#facadeHud')?.getAttribute('aria-hidden'),
    };
  });
  expect(result.params.kind).toBe('blende');
  expect(result.params.elementId).toBe('obere-metallkappe');
  expect(result.params.cap).toBe(true);
  expect(result.params.centeredTopCap).toBe(true);
  expect(result.params.autoTopCap).toBeUndefined();
  expect(result.params.length).toBeCloseTo(6.2, 2);
  expect(result.params.count).toBe(2);
  expect(result.params.effectiveWidth).toBeCloseTo(3.6, 3);
  expect(result.params.width).toBeCloseTo(3.7, 3);
  expect(result.params.height).toBeCloseTo(0.1, 3);
  expect(result.params.color).toBe('#383e42');
  expect(result.params.origin[0]).toBeCloseTo(screen.bounds.min[0], 2);
  expect(result.params.origin[1]).toBeCloseTo(screen.topY + 0.001, 3);
  // Centered across the timber: the origin sits on the board centre projected
  // onto axisZ (a slightly tilted axisZ shifts world Z by a few millimetres).
  expect(Math.abs(result.params.origin[2] - screen.centerZ)).toBeLessThan(0.02);
  expect(result.params.axisX[1]).toBeCloseTo(0, 6);
  expect(Math.abs(result.params.axisX[0])).toBeGreaterThan(0.999);
  expect(result.params.axisZ[2]).toBeGreaterThan(0.999);
  expect(result.pieces.map((piece) => piece.left)).toEqual([0, 3.6]);
  expect(result.pieces[0].visibleWidth).toBeCloseTo(3.7, 2);
  expect(result.pieces[1].visibleWidth).toBeCloseTo(2.6, 2);
  for (const piece of result.pieces) {
    expect(piece.minZ).toBeCloseTo(screen.centerZ - 0.07, 3);
    expect(piece.maxZ).toBeCloseTo(screen.centerZ + 0.07, 3);
  }
  expect(result.manualMode).toBe(false);
  expect(result.facadeMode).toBe(false);
  expect(result.preview).toBe(false);
  expect(result.marker).toBe(false);
  expect(result.history).toBe(1);
  expect(result.hudHidden).toBe('true');

  // Esc cancels a partial manual placement without adding a row.
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  const cardAgain = page.locator('.facade-card').filter({ hasText: 'Obere Metallkappe' });
  await cardAgain.locator('.facade-manual-wall-btn').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeTopCapManualMode === true,
    null,
    { timeout: 15000 },
  );
  await page.evaluate((nearVertex) => {
    globalThis.__setupTopCapCamera();
    globalThis.__holzDebug.handleFacadeClick(nearVertex.x, nearVertex.y);
  }, firstPick.nearVertex);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.facadeTopCapManualStage === 'second',
    null,
    { timeout: 5000 },
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => ({
    rows: globalThis.__holzDebug.state.facadeRows.length,
    manual: globalThis.__holzDebug.state.facadeTopCapManualMode,
    facade: globalThis.__holzDebug.state.facadeMode,
    preview: Boolean(globalThis.__holzDebug.getFacadeManualTopCapPreview()),
  }))).toEqual({ rows: 1, manual: false, facade: false, preview: false });
});

test('Obere Metallkappe follows a timber rotated in plan instead of world axes', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  await page.locator('.facade-card').filter({ hasText: 'Obere Metallkappe' }).click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeCapMode === true
      && globalThis.__holzDebug?.state?.facadeElement?.id === 'obere-metallkappe',
    null,
    { timeout: 15000 },
  );

  const info = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const board = d.state.facadeBlendeTargets[0];
    const before = new d.THREE.Box3().setFromObject(board.object).getSize(new d.THREE.Vector3());
    const boardLength = Math.max(before.x, before.z);
    // Rotate the timber around its own centre so it stays in place and in front
    // of the wall instead of swinging behind it.
    const centerBefore = new d.THREE.Box3().setFromObject(board.object).getCenter(new d.THREE.Vector3());
    board.object.rotation.y = Math.PI / 6; // 30 degrees in plan
    board.object.updateWorldMatrix(true, true);
    const centerAfter = new d.THREE.Box3().setFromObject(board.object).getCenter(new d.THREE.Vector3());
    board.object.position.add(centerBefore.clone().sub(centerAfter));
    board.object.updateWorldMatrix(true, true);
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enableDamping = false;
    d.controls.enabled = false;
    d.state.tween = null;
    d.state.customOrbit = null;
    d.state.zoomTargetDistance = null;
    const bounds = new d.THREE.Box3().setFromObject(board.object);
    const center = bounds.getCenter(new d.THREE.Vector3());
    d.camera.position.set(center.x + 2, bounds.max.y + 6, center.z + 14);
    d.controls.target.set(center.x, center.y, center.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const worldAxis = new d.THREE.Vector3(1, 0, 0)
      .applyQuaternion(board.object.getWorldQuaternion(new d.THREE.Quaternion()));
    worldAxis.y = 0;
    worldAxis.normalize();
    // Click on the top face, a bit towards the front side so the wall cannot
    // own the ray.
    const clickPoint = new d.THREE.Vector3(center.x, bounds.max.y, center.z)
      .addScaledVector(worldAxis.clone().cross(new d.THREE.Vector3(0, 1, 0)), 0.03);
    const top = clickPoint.project(d.camera);
    return {
      click: {
        x: rect.left + (top.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-top.y * 0.5 + 0.5) * rect.height,
      },
      boardAxis: worldAxis.toArray(),
      boardLength,
      center: center.toArray(),
    };
  });
  expect(Math.abs(info.boardAxis[0])).toBeCloseTo(Math.cos(Math.PI / 6), 3);
  expect(Math.abs(info.boardAxis[2])).toBeCloseTo(Math.sin(Math.PI / 6), 3);

  await page.evaluate(({ x, y }) => globalThis.__holzDebug.handleFacadeClick(x, y), info.click);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const params = d.state.facadeRows[0].params;
    return {
      axisX: params.axisX,
      axisY: params.axisY,
      axisZ: params.axisZ,
      length: params.length,
      count: params.count,
      origin: params.origin,
      topCap: params.centeredTopCap === true && params.autoTopCap === true,
    };
  });
  const dot = Math.abs(
    result.axisX[0] * info.boardAxis[0] + result.axisX[2] * info.boardAxis[2],
  );
  expect(dot).toBeCloseTo(1, 3);
  expect(Math.abs(result.axisX[0])).toBeCloseTo(Math.cos(Math.PI / 6), 2);
  expect(Math.abs(result.axisX[2])).toBeCloseTo(Math.sin(Math.PI / 6), 2);
  // The exact length along the board; an AABB projection at 30 degrees would be ~7.85.
  expect(result.length).toBeCloseTo(info.boardLength, 2);
  expect(result.length).toBeGreaterThan(info.boardLength - 0.05);
  expect(result.count).toBe(3);
  expect(result.topCap).toBe(true);
  // Right-handed basis and the cap centered across the timber.
  expect(result.axisY[1]).toBeCloseTo(1, 6);
  const across = result.origin[0] * result.axisZ[0] + result.origin[2] * result.axisZ[2];
  const centerAcross = info.center[0] * result.axisZ[0] + info.center[2] * result.axisZ[2];
  expect(Math.abs(across - centerAcross)).toBeLessThan(0.01);
  const cross = [
    result.axisX[1] * result.axisY[2] - result.axisX[2] * result.axisY[1],
    result.axisX[2] * result.axisY[0] - result.axisX[0] * result.axisY[2],
    result.axisX[0] * result.axisY[1] - result.axisX[1] * result.axisY[0],
  ];
  const handedness = cross[0] * result.axisZ[0] + cross[1] * result.axisZ[1] + cross[2] * result.axisZ[2];
  expect(handedness).toBeCloseTo(1, 6);
});

test('Obere Metallkappe row resizes by handles and by length/width fields', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await page.locator('.facade-card').filter({ hasText: 'Obere Metallkappe' }).click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeCapMode === true,
    null,
    { timeout: 15000 },
  );

  const place = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enableDamping = false;
    d.controls.enabled = false;
    d.state.tween = null;
    d.state.customOrbit = null;
    d.state.zoomTargetDistance = null;
    const board = d.state.facadeBlendeTargets[0];
    const bounds = new d.THREE.Box3().setFromObject(board.object);
    const center = bounds.getCenter(new d.THREE.Vector3());
    d.camera.position.set(center.x + 2, bounds.max.y + 5, center.z + 12);
    d.controls.target.set(center.x, center.y, center.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const point = new d.THREE.Vector3(center.x, bounds.max.y, center.z).project(d.camera);
    const x = rect.left + (point.x * 0.5 + 0.5) * rect.width;
    const y = rect.top + (-point.y * 0.5 + 0.5) * rect.height;
    d.handleFacadeClick(x, y);
    return { rows: d.state.facadeRows.length };
  });
  expect(place.rows).toBe(1);

  const selection = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    const row = d.state.facadeRows[0];
    const sideHandle = (side) => {
      const handle = d.facadeBlendeHandleGroup.children
        .find((child) => child.userData.facadeBlendeHandle?.side === side);
      if (!handle) return null;
      const rect = d.renderer.domElement.getBoundingClientRect();
      const point = handle.position.clone().project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      handleRow: d.state.facadeBlendeHandleRow,
      groupVisible: d.facadeBlendeHandleGroup.visible,
      editMode: d.state.facadeEditMode,
      length: row.params.length,
      width: row.params.width,
      rowHeight: row.params.rowHeight,
      originY: row.params.origin[1],
      bottomY: row.params.bottomY,
      start: sideHandle('start'),
      end: sideHandle('end'),
      bottom: sideHandle('bottom'),
    };
  });
  expect(selection.handleRow).toBe(0);
  expect(selection.groupVisible).toBe(true);
  expect(selection.editMode).toBe('resize');
  expect(selection.originY).toBeCloseTo(selection.bottomY + selection.rowHeight, 6);
  expect(selection.end).not.toBeNull();
  expect(selection.bottom).not.toBeNull();

  // Length: drag the end handle towards the board end.
  await page.mouse.move(selection.end.x, selection.end.y);
  await page.mouse.down();
  await page.mouse.move(selection.end.x - 200, selection.end.y, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const afterLength = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    return {
      length: row.params.length,
      count: row.params.count,
      panelOpen: !globalThis.document.querySelector('#facadeBaseAdjust')?.hidden,
      panelLabel: globalThis.document.querySelector('#facadeBaseAdjustDeltaLabel')?.textContent,
      panelValue: globalThis.document.querySelector('#facadeBaseAdjustDelta')?.value,
      history: d.state.historyUndo.length,
    };
  });
  expect(afterLength.length).toBeLessThan(selection.length - 0.2);
  expect(afterLength.count).toBeLessThan(3);
  expect(afterLength.panelOpen).toBe(true);
  expect(afterLength.history).toBeGreaterThanOrEqual(1);
  await page.locator('#btnFacadeBaseAdjustClose').click();
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();

  // Offset: the single handle slides the cap away from the face along its
  // normal; the profile height stays.
  const bottom = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const handle = d.facadeBlendeHandleGroup.children
      .find((child) => child.userData.facadeBlendeHandle?.side === 'bottom');
    const rect = d.renderer.domElement.getBoundingClientRect();
    const point = handle.position.clone().project(d.camera);
    return {
      x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      originY: d.state.facadeRows[0].params.origin[1],
      rowHeight: d.state.facadeRows[0].params.rowHeight,
      offset: d.state.facadeRows[0].params.offset || 0,
    };
  });
  await page.mouse.move(bottom.x, bottom.y);
  await page.mouse.down();
  await page.mouse.move(bottom.x, bottom.y + 40, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const afterHeight = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    return {
      rowHeight: row.params.rowHeight,
      originY: row.params.origin[1],
      offset: row.params.offset || 0,
      bottomY: row.params.bottomY,
      panelOpen: !globalThis.document.querySelector('#facadeBaseAdjust')?.hidden,
      panelLabel: globalThis.document.querySelector('#facadeBaseAdjustDeltaLabel')?.textContent,
    };
  });
  expect(afterHeight.offset).toBeLessThan(bottom.offset - 0.05);
  expect(afterHeight.originY).toBeLessThan(bottom.originY - 0.05);
  expect(afterHeight.rowHeight).toBeCloseTo(bottom.rowHeight, 6);
  expect(afterHeight.panelOpen).toBe(true);
  await page.locator('#btnFacadeBaseAdjustClose').click();
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();

  // Numeric length/width fields update the pitch, count and physical width.
  const fields = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.setFacadeRowSize(0, { length: 5, width: 2 });
    const row = d.state.facadeRows[0];
    const firstSheet = row.group.children
      .find((child) => child.userData.facadeSheet && !child.userData.facadeProxy);
    firstSheet.geometry.computeBoundingBox();
    return {
      length: row.params.length,
      width: row.params.width,
      effectiveWidth: row.params.effectiveWidth,
      count: row.params.count,
      geometryWidth: firstSheet.geometry.boundingBox.max.x - firstSheet.geometry.boundingBox.min.x,
    };
  });
  expect(fields.length).toBe(5);
  expect(fields.width).toBe(2);
  expect(fields.effectiveWidth).toBeCloseTo(1.9, 6);
  expect(fields.count).toBe(3);
  // The sheet mesh itself shrinks with the width field (2 / 3.7 of the base).
  expect(fields.geometryWidth).toBeCloseTo(2, 2);

  await page.keyboard.press('Control+z');
  await page.waitForTimeout(400);
  const undone = await page.evaluate(() => {
    const row = globalThis.__holzDebug.state.facadeRows[0];
    return { width: row.params.width, effectiveWidth: row.params.effectiveWidth };
  });
  expect(undone.width).toBeCloseTo(3.7, 3);
  expect(undone.effectiveWidth).toBeCloseTo(3.6, 3);
});

async function setupFacadeRowForSelection(page) {
  await page.addInitScript(() => {
    try { localStorage.setItem('daeStudioLang', 'ru'); } catch {}
  });
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/gable/gable.obj',
    'tests/fixtures/gable/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);
  return page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) d.facadeGroup.remove(d.facadeGroup.children[0]);
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enableDamping = false;
    d.controls.enabled = false;
    d.state.tween = null;
    d.state.customOrbit = null;
    d.state.zoomTargetDistance = null;
    d.camera.position.set(2, 3.2, 12);
    d.controls.target.set(2, 2.2, 0);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const sheet = d.state.facadeSheets[1];
    const world = sheet.origin.clone()
      .addScaledVector(sheet.axisX, sheet.leftOffset + sheet.visibleWidth / 2);
    world.y = sheet.bottomY + 1.5;
    world.addScaledVector(new d.THREE.Vector3().fromArray(d.state.facadeRows[0].params.axisZ), 0.03);
    const view = world.clone().project(d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      sheets: d.state.facadeSheets.length,
    };
  });
}

test('3D facade selection picks the whole row first and one sheet on the second click', async ({ page }) => {
  test.setTimeout(120000);
  const screen = await setupFacadeRowForSelection(page);
  expect(screen.sheets).toBe(4);

  const first = await page.evaluate(({ x, y }) => {
    const d = globalThis.__holzDebug;
    d.handleFacadeClick(x, y, { altKey: true });
    return {
      rowSelection: d.state.facadeRowSelection,
      rowIndex: d.state.facadeSelected?.rowIndex,
      outline: d.facadeSelectionGroup.children.length,
      editRow: d.state.facadeEditRow,
    };
  }, screen);
  expect(first.rowSelection).toBe(true);
  expect(first.rowIndex).toBe(0);
  expect(first.outline).toBe(4);
  expect(first.editRow).toBe(0);

  const second = await page.evaluate(({ x, y }) => {
    const d = globalThis.__holzDebug;
    d.handleFacadeClick(x, y, { altKey: true });
    return {
      rowSelection: d.state.facadeRowSelection,
      rowIndex: d.state.facadeSelected?.rowIndex,
      sheetIndex: d.state.facadeSelected?.index,
      outline: d.facadeSelectionGroup.children.length,
    };
  }, screen);
  expect(second.rowSelection).toBe(false);
  expect(second.rowIndex).toBe(0);
  expect(second.sheetIndex).toBe(1);
  expect(second.outline).toBe(1);

  // Another sheet of the same row while a single sheet is selected selects
  // the row again; the next click narrows to the clicked sheet.
  const third = await page.evaluate(({ x, y }) => {
    const d = globalThis.__holzDebug;
    const sheet = d.state.facadeSheets[2];
    const world = sheet.origin.clone()
      .addScaledVector(sheet.axisX, sheet.leftOffset + sheet.visibleWidth / 2);
    world.y = sheet.bottomY + 1.5;
    world.addScaledVector(new d.THREE.Vector3().fromArray(d.state.facadeRows[0].params.axisZ), 0.03);
    const view = world.clone().project(d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const click = () => d.handleFacadeClick(
      rect.left + (view.x * 0.5 + 0.5) * rect.width,
      rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      { altKey: true },
    );
    click();
    const rowAgain = {
      rowSelection: d.state.facadeRowSelection,
      outline: d.facadeSelectionGroup.children.length,
    };
    click();
    return {
      rowAgain,
      sheet: {
        rowSelection: d.state.facadeRowSelection,
        sheetIndex: d.state.facadeSelected?.index,
        outline: d.facadeSelectionGroup.children.length,
      },
    };
  }, screen);
  expect(third.rowAgain.rowSelection).toBe(true);
  expect(third.rowAgain.outline).toBe(4);
  expect(third.sheet.rowSelection).toBe(false);
  expect(third.sheet.sheetIndex).toBe(2);
  expect(third.sheet.outline).toBe(1);

  // The facade list row head selects every element of the row again.
  const listed = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const findHead = () => [...globalThis.document.querySelectorAll('.facade-elements-group-head')]
      .find((node) => node.dataset.rowIndex === '0');
    findHead().click();
    const items = [...globalThis.document.querySelectorAll('.facade-sheet-item')]
      .filter((node) => node.dataset.rowIndex === '0');
    return {
      rowSelection: d.state.facadeRowSelection,
      outline: d.facadeSelectionGroup.children.length,
      selectedItems: items.filter((node) => node.classList.contains('is-selected')).length,
      totalItems: items.length,
      headSelected: findHead()?.classList.contains('is-selected') === true,
    };
  });
  expect(listed.rowSelection).toBe(true);
  expect(listed.outline).toBe(4);
  expect(listed.selectedItems).toBe(listed.totalItems);
  expect(listed.headSelected).toBe(true);

  // Outside facade mode a plain click follows the same row-first rule.
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeMode)).toBe(false);
  const normal = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.tween = null;
    d.clearFacadeSelection();
    const sheet = d.state.facadeSheets[1];
    const world = sheet.origin.clone()
      .addScaledVector(sheet.axisX, sheet.leftOffset + sheet.visibleWidth / 2);
    world.y = sheet.bottomY + 1.5;
    world.addScaledVector(new d.THREE.Vector3().fromArray(d.state.facadeRows[0].params.axisZ), 0.03);
    const view = world.clone().project(d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
    };
  });
  await page.mouse.click(normal.x, normal.y);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRowSelection)).toBe(true);
  expect(await page.evaluate(() => globalThis.__holzDebug.facadeSelectionGroup.children.length)).toBe(4);
  await page.mouse.click(normal.x, normal.y);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRowSelection)).toBe(false);
  expect(await page.evaluate(() => globalThis.__holzDebug.facadeSelectionGroup.children.length)).toBe(1);
});

test('clipped facade sheets do not block picking', async ({ page }) => {
  test.setTimeout(120000);
  await setupFacadeRowForSelection(page);
  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const box = new d.THREE.Box3().setFromObject(row.group);
    // Keep only the bottom 0.3 m of the row; everything above is cut away.
    d.applyFacadeWallCut(0, {
      normal: new d.THREE.Vector3(0, -1, 0),
      point: new d.THREE.Vector3(0, box.min.y + 0.3, 0),
    });
    // The render loop refreshes world matrices every frame; the test does it
    // explicitly so the rebuilt row can be raycast right away.
    d.facadeGroup.updateMatrixWorld(true);
    const sheet = d.state.facadeSheets[1];
    const cutPlanes = sheet.mesh.material.clippingPlanes?.length || 0;
    const pickAt = (y) => {
      const world = sheet.origin.clone()
        .addScaledVector(sheet.axisX, sheet.leftOffset + sheet.visibleWidth / 2);
      world.y = y;
      world.addScaledVector(new d.THREE.Vector3().fromArray(d.state.facadeRows[0].params.axisZ), 0.03);
      const view = world.clone().project(d.camera);
      const rect = d.renderer.domElement.getBoundingClientRect();
      const hit = d.pickFacadeSheetAt(
        rect.left + (view.x * 0.5 + 0.5) * rect.width,
        rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      );
      return hit ? { rowIndex: hit.rowIndex, index: hit.index } : null;
    };
    return {
      cutPlanes,
      kept: pickAt(box.min.y + 0.12),
      cutAway: pickAt(box.min.y + 1.5),
    };
  });
  expect(result.cutPlanes).toBeGreaterThan(0);
  expect(result.kept).toEqual({ rowIndex: 0, index: 1 });
  expect(result.cutAway).toBeNull();
});

test('facade context menu opens on right click and runs row actions', async ({ page }) => {
  test.setTimeout(150000);
  const screen = await setupFacadeRowForSelection(page);

  const rightClick = (point) => page.evaluate(({ x, y }) => {
    const d = globalThis.__holzDebug;
    d.renderer.domElement.dispatchEvent(new globalThis.MouseEvent('contextmenu', {
      clientX: x,
      clientY: y,
      bubbles: true,
      cancelable: true,
    }));
    const menu = globalThis.document.querySelector('#facadeContextMenu');
    return {
      hidden: menu.hidden,
      title: globalThis.document.querySelector('#facadeContextTitle')?.textContent,
      items: [...menu.querySelectorAll('[data-facade-action]')]
        .map((node) => node.dataset.facadeAction),
      labels: [...menu.querySelectorAll('[data-facade-action] span:not(.facade-context-dot)')]
        .map((node) => node.textContent),
      left: menu.style.left,
      top: menu.style.top,
    };
  }, point);

  const opened = await rightClick(screen);
  expect(opened.hidden).toBe(false);
  expect(opened.title).toBe('Wandtrapezblech');
  expect(opened.items).toEqual(['color', 'move', 'resize', 'cut', 'delete']);
  expect(opened.labels).toEqual(['Изменить цвет', 'Переместить', 'Длина/Ширина', 'Подрез', 'Удалить']);
  expect(opened.left).not.toBe('');
  expect(opened.top).not.toBe('');

  // Escape closes the menu only.
  await page.keyboard.press('Escape');
  await expect(page.locator('#facadeContextMenu')).toBeHidden();
  expect(await page.evaluate(() => globalThis.__holzDebug.state.facadeMode)).toBe(true);

  // Cut starts the classic cut session on the row.
  await rightClick(screen);
  await page.locator('#facadeContextMenu [data-facade-action="cut"]').click();
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeCutMode)).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeCutMode)).toBe(false);

  // Color opens the RAL picker for the row.
  await rightClick(screen);
  await page.locator('#facadeContextMenu [data-facade-action="color"]').click();
  await expect(page.locator('#facadeColorOverlay')).toBeVisible();
  await page.locator('#btnFacadeColorClose').click();
  await expect(page.locator('#facadeColorOverlay')).toBeHidden();

  // Resize and move switch the edit mode of the row.
  await rightClick(screen);
  await page.locator('#facadeContextMenu [data-facade-action="resize"]').click();
  expect(await page.evaluate(() => globalThis.__holzDebug.state.facadeEditMode)).toBe('resize');
  await rightClick(screen);
  await page.locator('#facadeContextMenu [data-facade-action="move"]').click();
  expect(await page.evaluate(() => globalThis.__holzDebug.state.facadeEditMode)).toBe('move');

  // Right click in the list opens the same menu.
  const listed = await page.evaluate(() => {
    const item = globalThis.document.querySelector('.facade-sheet-item[data-row-index="0"]');
    item.dispatchEvent(new globalThis.MouseEvent('contextmenu', {
      clientX: 320,
      clientY: 260,
      bubbles: true,
      cancelable: true,
    }));
    const menu = globalThis.document.querySelector('#facadeContextMenu');
    return { hidden: menu.hidden, title: globalThis.document.querySelector('#facadeContextTitle')?.textContent };
  });
  expect(listed.hidden).toBe(false);
  expect(listed.title).toBe('Wandtrapezblech');

  // Delete removes the row and undo restores it.
  await page.locator('#facadeContextMenu [data-facade-action="delete"]').click();
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(0);
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  // A gate row routes the color action to the Gates material.
  const gates = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.push({
      group: new d.THREE.Group(),
      params: {
        elementId: 'gates',
        kind: 'blende',
        origin: [0, 0, 0],
        axisX: [1, 0, 0],
        axisY: [0, 1, 0],
        axisZ: [0, 0, 1],
        width: 2.9,
        height: 3.4,
      },
    });
    const rowIndex = d.state.facadeRows.length - 1;
    d.openFacadeContextMenu(320, 320, rowIndex);
    globalThis.document.querySelector('#facadeContextMenu [data-facade-action="color"]').click();
    return {
      materialId: d.state.facadeColorGate?.materialId,
      rowIndex: d.state.facadeColorGate?.rowIndex,
      overlay: !globalThis.document.querySelector('#facadeColorOverlay')?.hidden,
    };
  });
  expect(gates.materialId).toBe('Gates');
  expect(gates.rowIndex).toBe(1);
  expect(gates.overlay).toBe(true);
  await page.locator('#btnFacadeColorClose').click();
  await expect(page.locator('#facadeColorOverlay')).toBeHidden();

  // RMB pans the scene; a drag must not open the menu, a still right click must.
  const projectSheet = () => page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.tween = null;
    const sheet = d.state.facadeSheets[1];
    const world = sheet.origin.clone()
      .addScaledVector(sheet.axisX, sheet.leftOffset + sheet.visibleWidth / 2);
    world.y = sheet.bottomY + 1.5;
    world.addScaledVector(new d.THREE.Vector3().fromArray(d.state.facadeRows[0].params.axisZ), 0.03);
    const view = world.clone().project(d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const x = rect.left + (view.x * 0.5 + 0.5) * rect.width;
    const y = rect.top + (-view.y * 0.5 + 0.5) * rect.height;
    return { x, y, sheetThere: Boolean(d.pickFacadeSheetAt(x, y)) };
  });
  const dragPoint = await projectSheet();
  expect(dragPoint.sheetThere).toBe(true);
  await page.mouse.move(dragPoint.x, dragPoint.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(dragPoint.x + 80, dragPoint.y, { steps: 4 });
  await page.mouse.up({ button: 'right' });
  await expect(page.locator('#facadeContextMenu')).toBeHidden();
  const clickPoint = await projectSheet();
  expect(clickPoint.sheetThere).toBe(true);
  await page.mouse.click(clickPoint.x, clickPoint.y, { button: 'right' });
  await expect(page.locator('#facadeContextMenu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#facadeContextMenu')).toBeHidden();
});

test('Einlaufblech and BSH3 cap any timber and follow the clicked side with a flip', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/purlin-roof/gable.obj',
    'tests/fixtures/purlin-roof/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'BSH3' }).click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeCapMode === true,
    null,
    { timeout: 15000 },
  );
  await expect(page.locator('#btnFacadeCapFlip')).toBeVisible();
  await expect(page.locator('#btnFacadeCapFlip')).toHaveAttribute('aria-pressed', 'false');

  const probe = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enableDamping = false;
    d.controls.enabled = false;
    d.state.tween = null;
    d.state.customOrbit = null;
    d.state.zoomTargetDistance = null;
    const beam = d.state.elements.find((element) => /^StabA0$/.test(element.name))
      || d.state.elements.find((element) => !d.state.facadeConcreteTargets?.includes(element));
    const box = new d.THREE.Box3().setFromObject(beam.object);
    const center = box.getCenter(new d.THREE.Vector3());
    const savedCamera = {
      position: d.camera.position.clone(),
      quaternion: d.camera.quaternion.clone(),
      target: d.controls.target.clone(),
    };
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const front = project(new d.THREE.Vector3(center.x, center.y, box.max.z - 0.001));
    const frontB = project(new d.THREE.Vector3(center.x + 2, center.y, box.max.z - 0.001));
    const read = (screen) => {
      const hit = d.pickFacadeCapPoint(screen.x, screen.y);
      return hit ? {
        element: hit.element?.name || null,
        side: hit.sideDirection?.toArray().map((value) => +value.toFixed(3)) || null,
        long: hit.longAxis?.toArray().map((value) => +value.toFixed(3)) || null,
        topY: +hit.topY.toFixed(3),
      } : null;
    };
    const frontRead = read(front);
    // The back face is only visible from behind, so move the camera there.
    d.camera.position.set(center.x, center.y, box.min.z - 10);
    d.controls.target.set(center.x, center.y, box.min.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    const back = project(new d.THREE.Vector3(center.x, center.y, box.min.z + 0.001));
    const backRead = read(back);
    // Restore the original camera so later placements use the same view.
    d.camera.position.copy(savedCamera.position);
    d.camera.quaternion.copy(savedCamera.quaternion);
    d.controls.target.copy(savedCamera.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    return {
      beamName: beam.name,
      beamSize: box.getSize(new d.THREE.Vector3()).toArray().map((value) => +value.toFixed(2)),
      front: frontRead,
      back: backRead,
      frontScreen: front,
      frontBScreen: frontB,
    };
  });
  expect(probe.front).not.toBeNull();
  expect(probe.front.element).toBe(probe.beamName);
  expect(probe.front.long[0]).toBeCloseTo(1, 3);
  expect(probe.front.long[2]).toBeCloseTo(0, 3);
  // Clicking the front face aims the profile forward, the back face backward.
  expect(probe.front.side[2]).toBeGreaterThan(0.9);
  expect(probe.back.side[2]).toBeLessThan(-0.9);

  const placed = await page.evaluate(({ a, b }) => {
    const d = globalThis.__holzDebug;
    const start = d.pickFacadeCapPoint(a.x, a.y);
    const end = d.pickFacadeCapPoint(b.x, b.y);
    d.createFacadeCapRow(start, end);
    const row = d.state.facadeRows[0];
    if (!row) return null;
    const sheet = row.group.children.find((child) => child.userData.facadeSheet);
    const before = sheet.quaternion.clone();
    // Select the sheet so the row settings (with the flip button) render.
    d.selectFacadeSheet(sheet);
    const flip = globalThis.document.querySelector('.facade-flip-btn');
    flip?.click();
    const flippedRow = d.state.facadeRows[0];
    const flippedSheet = flippedRow.group.children.find((child) => child.userData.facadeSheet);
    return {
      axisZ: row.params.axisZ,
      axisX: row.params.axisX,
      length: row.params.length,
      elementId: row.params.elementId,
      flipCapBefore: row.params.flipCap === true,
      flipButton: Boolean(flip),
      flipCapAfter: flippedRow.params.flipCap === true,
      quaternionTurn: before.angleTo(flippedSheet.quaternion),
    };
  }, { a: probe.frontScreen, b: probe.frontBScreen });
  expect(placed).not.toBeNull();
  expect(placed.elementId).toBe('bsh3');
  expect(placed.length).toBeCloseTo(2, 1);
  expect(placed.axisZ[2]).toBeGreaterThan(0.9);
  expect(placed.flipCapBefore).toBe(false);
  expect(placed.flipButton).toBe(true);
  expect(placed.flipCapAfter).toBe(true);
  expect(placed.quaternionTurn).toBeCloseTo(Math.PI, 2);

  // The HUD flip button reverses the direction for the next placement.
  await page.locator('#btnFacadeCapFlip').click();
  await expect(page.locator('#btnFacadeCapFlip')).toHaveAttribute('aria-pressed', 'true');
  const flipped = await page.evaluate(({ a, b }) => {
    const d = globalThis.__holzDebug;
    const start = d.pickFacadeCapPoint(a.x, a.y);
    const end = d.pickFacadeCapPoint(b.x, b.y);
    d.createFacadeCapRow(start, end);
    const rows = d.state.facadeRows;
    const row = rows[rows.length - 1];
    return row ? { axisZ: row.params.axisZ, flipCap: row.params.flipCap === true } : null;
  }, { a: probe.frontScreen, b: probe.frontBScreen });
  expect(flipped).not.toBeNull();
  expect(flipped.flipCap).toBe(true);
  expect(flipped.axisZ[2]).toBeLessThan(-0.9);
});

test('opening a project with a facade keeps the loading screen until the metal is loaded', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean(globalThis.__holzDebug));
  if (await page.evaluate(() => globalThis.document.body.classList.contains('library-open'))) {
    await page.locator('#btnLibraryClose').click();
  }
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const wallParams = {
      elementId: 'wandtrapezblech', origin: [0, 1, 0], axisX: [1, 0, 0], axisY: [0, 1, 0], axisZ: [0, 0, 1],
      width: 1.0839, height: 1, effectiveWidth: 1.035, count: 2, length: 2.1, bottomY: 1, offset: 0,
      color: '#c7d0da', manualWall: true, manualHeight: 2, bottomProfile: [{ t: 0, y: 1 }, { t: 2.1, y: 1 }],
    };
    const wallGroup = d.buildFacadeRow(wallParams);
    d.state.facadeRows.push({ group: wallGroup, params: wallParams });
    // A cap row whose element geometry is not loaded yet, so the restore has a
    // real network step to show.
    d.state.facadeRows.push({
      group: new d.THREE.Group(),
      params: {
        elementId: 'bsh3', kind: 'blende', origin: [0, 2, 0], axisX: [1, 0, 0], axisY: [0, 1, 0], axisZ: [0, 0, 1],
        width: 3.55, height: 0.13, rowHeight: 0.13, effectiveWidth: 3.45, count: 1, length: 3.55,
        bottomY: 2, offset: 0, color: '#383e42', strip: true, cap: true,
      },
    });
    d.refreshFacadeSheets(false);
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    d.exitFacadeMode?.();

    const text = async (url) => (await fetch(url)).text();
    const objFile = new File([await text('/tests/fixtures/blende/blende.obj')], 'blende.obj');
    const mtlFile = new File([await text('/tests/fixtures/blende/blende.mtl')], 'blende.mtl');

    const loader = globalThis.document.querySelector('#loader');
    const samples = [];
    const timer = setInterval(() => {
      samples.push({
        show: loader.classList.contains('show'),
        status: globalThis.document.querySelector('#loaderStatus')?.textContent || '',
      });
    }, 5);
    await d.loadFiles([objFile, mtlFile], { facade: snapshot });
    clearInterval(timer);
    return {
      samples,
      rows: d.state.facadeRows.length,
      sheets: d.state.facadeSheets.length,
      loaderHidden: !loader.classList.contains('show'),
      loaderAria: loader.getAttribute('aria-hidden'),
      bodyLoading: globalThis.document.body.classList.contains('loading'),
    };
  });

  const metalShown = result.samples.some((sample) => sample.show && /metall|metal/i.test(sample.status));
  expect(metalShown).toBe(true);
  expect(result.rows).toBe(2);
  expect(result.sheets).toBeGreaterThanOrEqual(3);
  expect(result.loaderHidden).toBe(true);
  expect(result.loaderAria).toBe('true');
  expect(result.bodyLoading).toBe(false);
});

test('BSH4 and BSH1 can be placed on any timber, not only a Blende', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'BSH4' }).first().click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeBlendeMode === true,
    null,
    { timeout: 15000 },
  );

  // The wall panel is not Blende-shaped, but it is timber and can host rows.
  const probe = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enableDamping = false;
    d.controls.enabled = false;
    d.state.tween = null;
    d.state.customOrbit = null;
    d.state.zoomTargetDistance = null;
    const wall = d.state.elements.find((element) => /wand|wall/i.test(element.group?.label || ''))
      || d.state.elements.find((element) => !d.state.facadeConcreteTargets?.includes(element));
    const box = new d.THREE.Box3().setFromObject(wall.object);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const a = project(new d.THREE.Vector3(box.min.x + 1.5, box.min.y + 1, box.max.z - 0.001));
    const b = project(new d.THREE.Vector3(box.min.x + 3.5, box.min.y + 1, box.max.z - 0.001));
    const hit = d.pickFacadeBlendePoint(a.x, a.y);
    const end = d.pickFacadeBlendePoint(b.x, b.y);
    d.createFacadeBlendeRow(hit, hit ? end : null);
    const row = d.state.facadeRows[0];
    return {
      wallName: wall.name,
      hit: hit ? { element: hit.element?.name || null, normal: hit.normal.toArray().map((v) => +v.toFixed(3)) } : null,
      end: end ? { element: end.element?.name || null } : null,
      isBlendeShaped: hit ? d.state.facadeBlendeTargets.includes(hit.element) : null,
      row: row ? {
        elementId: row.params.elementId,
        axisX: row.params.axisX,
        length: row.params.length,
        rowHeight: row.params.rowHeight,
      } : null,
    };
  });
  expect(probe.hit?.element).toBe(probe.wallName);
  expect(probe.end?.element).toBe(probe.wallName);
  expect(probe.isBlendeShaped).toBe(false);
  expect(probe.hit?.normal[2]).toBeGreaterThan(0.9);
  expect(probe.row?.elementId).toBe('bsh4');
  expect(probe.row?.axisX[0]).toBeCloseTo(1, 3);
  expect(probe.row?.length).toBeCloseTo(2, 1);
  expect(probe.row?.rowHeight).toBeGreaterThan(1);

  // The strip element BSH1 uses the same generalized picker.
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.clearFacadeRows();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'BSH1' }).first().click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeBlendeMode === true
      && globalThis.__holzDebug?.state?.facadeElement?.id === 'bsh1',
    null,
    { timeout: 15000 },
  );
  const strip = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const wall = d.state.elements.find((element) => /wand|wall/i.test(element.group?.label || ''));
    const box = new d.THREE.Box3().setFromObject(wall.object);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const view = new d.THREE.Vector3(box.min.x + 2, box.min.y + 1, box.max.z - 0.001).project(d.camera);
    const x = rect.left + (view.x * 0.5 + 0.5) * rect.width;
    const y = rect.top + (-view.y * 0.5 + 0.5) * rect.height;
    const hit = d.pickFacadeBlendePoint(x, y);
    return hit ? { element: hit.element?.name || null } : null;
  });
  expect(strip?.element).toBe('Wall');
});

test('Pulthaube covers the roof-wall joint and Firsthaube centers on the ridge', async ({ page }) => {
  test.setTimeout(180000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  for (const name of ['Wandtrapezblech', 'Trapezblech Dach', 'Pulthaube', 'Firsthaube', 'Ortganghaube A', 'Ortganghaube B']) {
    await page.locator('#btnFacade').click();
    await page.waitForTimeout(500);
    await page.locator('.facade-card').filter({ hasText: name }).first().click();
    await page.waitForTimeout(300);
    if (await page.locator('#facadeOffsetApply').isVisible()) {
      await page.locator('#facadeOffsetApply').click();
      await page.waitForTimeout(300);
    }
    await page.keyboard.press('Escape');
  }

  const joint = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const wallParams = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 6,
      length: 6,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 6, y: 1 }],
    };
    const roofParams = {
      kind: 'roof',
      elementId: 'trapezblech',
      origin: [-2, 4, 0],
      axisX: [1, 0, 0],
      axisY: [0, Math.cos(Math.PI / 6), -Math.sin(Math.PI / 6)],
      axisZ: [0, Math.sin(Math.PI / 6), Math.cos(Math.PI / 6)],
      width: 4,
      length: 2.5,
      sheetWidth: 1.0836,
      sheetHeight: 1,
      effectiveWidth: 1.035,
      offset: 0,
      bottomY: 4,
      gable: false,
      manualRoof: true,
      manualOffset: 0,
      color: '#c7d0da',
    };
    const wallGroup = d.buildFacadeRow(wallParams);
    const roofGroup = d.buildFacadeRoof(roofParams);
    // A gable end wall facing along the ridge gives the sloped joint that the
    // Ortganghaube runs along.
    const wall2Params = {
      ...wallParams,
      origin: [0, 1, 0],
      axisX: [0, 0, -1],
      axisY: [0, 1, 0],
      axisZ: [1, 0, 0],
      bottomProfile: [{ t: 0, y: 1 }, { t: 6, y: 1 }],
    };
    const wall2Group = d.buildFacadeRow(wall2Params);
    // A second wall under the high edge of the same roof: Pulthaube must land
    // on the selected wall plane instead of the roof's low edge.
    const highWallParams = {
      ...wallParams,
      origin: [0, 1, -1.4],
      manualHeight: 6,
    };
    const highWallGroup = d.buildFacadeRow(highWallParams);
    // Two gable end walls at the left and right roof edges for Ortganghaube.
    const leftWallParams = {
      ...wallParams,
      origin: [-2, 1, 0],
      axisX: [0, 0, -1],
      axisZ: [-1, 0, 0],
      manualHeight: 6,
    };
    const rightWallParams = {
      ...wallParams,
      origin: [2, 1, 0],
      axisX: [0, 0, -1],
      axisZ: [1, 0, 0],
      manualHeight: 6,
    };
    const leftWallGroup = d.buildFacadeRow(leftWallParams);
    const rightWallGroup = d.buildFacadeRow(rightWallParams);
    d.state.facadeRows.push({ group: wallGroup, params: wallParams });
    d.state.facadeRows.push({ group: roofGroup, params: roofParams });
    d.state.facadeRows.push({ group: wall2Group, params: wall2Params });
    d.state.facadeRows.push({ group: highWallGroup, params: highWallParams });
    d.state.facadeRows.push({ group: leftWallGroup, params: leftWallParams });
    d.state.facadeRows.push({ group: rightWallGroup, params: rightWallParams });
    d.refreshFacadeSheets(false);
    const wallSheet = d.state.facadeSheets.find((s) => s.row?.params?.elementId === 'wandtrapezblech');
    const wall2Sheet = d.state.facadeSheets.find((s) => s.row?.params === wall2Params);
    const highWallSheet = d.state.facadeSheets.find((s) => s.row?.params === highWallParams);
    const leftWallSheet = d.state.facadeSheets.find((s) => s.row?.params === leftWallParams);
    const rightWallSheet = d.state.facadeSheets.find((s) => s.row?.params === rightWallParams);
    const roofSheet = d.state.facadeSheets.find((s) => s.row?.params?.elementId === 'trapezblech');
    const element = d.state.facadeElements.find((e) => e.id === 'pulthaube');
    const roofInfo = d.facadeSheetTrimSheetInfo(roofSheet);
    const wallInfo = d.facadeSheetTrimSheetInfo(wallSheet);
    const wall2Info = d.facadeSheetTrimSheetInfo(wall2Sheet);
    const highWallInfo = d.facadeSheetTrimSheetInfo(highWallSheet);
    const leftWallInfo = d.facadeSheetTrimSheetInfo(leftWallSheet);
    const rightWallInfo = d.facadeSheetTrimSheetInfo(rightWallSheet);
    const rowsBefore = d.state.facadeRows.length;
    d.createFacadeSheetTrimJointRow(roofInfo, wallInfo, element);
    const row = d.state.facadeRows[rowsBefore];
    const ortgangElement = d.state.facadeElements.find((e) => e.id === 'ortganghaube-a');
    const ortgangBElement = d.state.facadeElements.find((e) => e.id === 'ortganghaube-b');
    const ortgangPlaced = d.createFacadeSheetTrimJointRow(roofInfo, wall2Info, ortgangElement);
    const ortgang = d.state.facadeRows[rowsBefore + 1];
    const highRowBefore = d.state.facadeRows.length;
    d.createFacadeSheetTrimJointRow(roofInfo, highWallInfo, element);
    const highRow = d.state.facadeRows[highRowBefore];
    const highOrigin = highRow ? new d.THREE.Vector3().fromArray(highRow.params.origin) : null;
    const highAxisY = highRow ? new d.THREE.Vector3().fromArray(highRow.params.axisY) : null;
    const highPreLift = highOrigin && highAxisY
      ? highOrigin.clone().addScaledVector(highAxisY, -0.005)
      : null;
    const ortgangSides = {};
    for (const [key, info, ortgangEl] of [
      ['aLeft', leftWallInfo, ortgangElement],
      ['aRight', rightWallInfo, ortgangElement],
      ['bLeft', leftWallInfo, ortgangBElement],
      ['bRight', rightWallInfo, ortgangBElement],
    ]) {
      const beforeSide = d.state.facadeRows.length;
      const placedSide = d.createFacadeSheetTrimJointRow(roofInfo, info, ortgangEl);
      const sideRow = d.state.facadeRows[beforeSide];
      ortgangSides[key] = sideRow ? {
        placed: placedSide,
        origin: sideRow.params.origin,
        axisX: sideRow.params.axisX,
        axisY: sideRow.params.axisY,
        axisZ: sideRow.params.axisZ,
        length: sideRow.params.length,
        wallPlaneDistance: new d.THREE.Vector3().fromArray(sideRow.params.origin)
          .dot(info.axisZ) - info.maxZ,
      } : { placed: placedSide };
    }
    const roofPlane = new d.THREE.Plane().setFromNormalAndCoplanarPoint(
      roofInfo.axisZ.clone(),
      roofInfo.axisZ.clone().multiplyScalar(roofInfo.maxZ),
    );
    return {
      roofAxes: { axisX: roofParams.axisX, axisY: roofParams.axisY, axisZ: roofParams.axisZ },
      wallAxes: { axisX: wallParams.axisX, axisY: wallParams.axisY, axisZ: wallParams.axisZ },
      wallSpan: wallInfo.maxX - wallInfo.minX,
      row: row ? {
        elementId: row.params.elementId,
        axisX: row.params.axisX,
        axisY: row.params.axisY,
        axisZ: row.params.axisZ,
        length: row.params.length,
        count: row.params.count,
        effectiveWidth: row.params.effectiveWidth,
        origin: row.params.origin,
        planeDistance: roofPlane.distanceToPoint(
          new d.THREE.Vector3().fromArray(row.params.origin),
        ),
      } : null,
      highWall: highRow ? {
        elementId: highRow.params.elementId,
        origin: highRow.params.origin,
        axisX: highRow.params.axisX,
        axisY: highRow.params.axisY,
        axisZ: highRow.params.axisZ,
        length: highRow.params.length,
        count: highRow.params.count,
        roofPlaneDistance: highPreLift
          ? highPreLift.dot(roofInfo.axisZ) - roofInfo.maxZ
          : null,
        wallPlaneDistance: highPreLift
          ? highPreLift.dot(highWallInfo.axisZ) - highWallInfo.maxZ
          : null,
      } : null,
      ortgangSides,
      ortgang: ortgang ? {
        elementId: ortgang.params.elementId,
        axisX: ortgang.params.axisX,
        axisY: ortgang.params.axisY,
        axisZ: ortgang.params.axisZ,
        origin: ortgang.params.origin,
      } : null,
      ortgangPlaced,
      ortgangLoaded: Boolean(d.state.facadeGeometries?.['ortganghaube-a']),
      ortgangRows: d.state.facadeRows.length,
    };
  });

  expect(joint.row).not.toBeNull();
  expect(joint.row.elementId).toBe('pulthaube');
  // The top face follows the roof pitch.
  expect(joint.row.axisY[0]).toBeCloseTo(joint.roofAxes.axisZ[0], 5);
  expect(joint.row.axisY[1]).toBeCloseTo(joint.roofAxes.axisZ[1], 5);
  expect(joint.row.axisY[2]).toBeCloseTo(joint.roofAxes.axisZ[2], 5);
  expect(Math.abs(joint.row.planeDistance)).toBeLessThan(0.01);
  // Run along the wall, spanning the whole width.
  expect(Math.abs(joint.row.axisX[0])).toBeCloseTo(1, 3);
  expect(joint.row.length).toBeCloseTo(joint.wallSpan, 2);
  expect(joint.row.effectiveWidth).toBeCloseTo(4.35, 5);
  expect(joint.row.count).toBe(2);
  // Ortgang lies on the wall: its contact plane is the wall front and its top
  // edge turns upwards towards the roof.
  expect(joint.ortgangPlaced, `loaded=${joint.ortgangLoaded} rows=${joint.ortgangRows}`).toBeGreaterThan(0);
  expect(joint.ortgang).not.toBeNull();
  expect(joint.ortgang.elementId).toBe('ortganghaube-a');
  expect(Math.abs(joint.ortgang.axisZ[0])).toBeCloseTo(1, 3);
  expect(joint.ortgang.axisY[1]).toBeGreaterThanOrEqual(0);
  // The selected high wall decides the joint: Pulthaube lands on that wall
  // plane, not on the low roof edge near the front wall.
  expect(joint.highWall).not.toBeNull();
  expect(joint.highWall.elementId).toBe('pulthaube');
  expect(joint.highWall.origin[2]).toBeLessThan(-1.0);
  expect(Math.abs(joint.highWall.roofPlaneDistance)).toBeLessThan(0.005);
  expect(Math.abs(joint.highWall.wallPlaneDistance)).toBeLessThan(0.005);
  expect(joint.highWall.length).toBeCloseTo(joint.wallSpan, 2);
  expect(joint.highWall.count).toBe(2);
  // Its wide flange (local -Z) points into the roof (down-slope here).
  const highWallSlopeDot = joint.highWall.axisZ
    .reduce((sum, value, index) => sum + value * joint.roofAxes.axisY[index], 0);
  expect(highWallSlopeDot).toBeGreaterThan(0.95);
  // Ortganghaube points its top side into the roof on both gable sides, with
  // mirrored profiles A and B.
  for (const [key, side] of Object.entries(joint.ortgangSides)) {
    expect(side.placed, key).toBeGreaterThan(0);
    expect(Math.abs(side.wallPlaneDistance), key).toBeLessThan(0.005);
    const isB = key.startsWith('b');
    const toward = key.endsWith('Left') ? 1 : -1;
    const flangeAlongX = isB ? side.axisZ[0] : -side.axisZ[0];
    expect(flangeAlongX * toward, key).toBeGreaterThan(0.95);
    const slopeDot = side.axisX
      .reduce((sum, value, index) => sum + value * joint.roofAxes.axisY[index], 0);
    expect(Math.abs(slopeDot), key).toBeCloseTo(1, 3);
    const sideSign = key.endsWith('Left') ? -1 : 1;
    expect(side.origin[0] * sideSign, key).toBeGreaterThan(1.5);
  }

  const ridge = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const element = d.state.facadeElements.find((e) => e.id === 'firsthaube');
    const make = (normalY, normalZ) => {
      const axisZ = new d.THREE.Vector3(0, normalY, normalZ).normalize();
      const axisX = new d.THREE.Vector3(1, 0, 0);
      const axisY = new d.THREE.Vector3().crossVectors(axisZ, axisX).normalize();
      return {
        elementId: 'trapezblech',
        axisX,
        axisY,
        axisZ,
        minX: -5,
        maxX: 5,
        minY: 0,
        maxY: 4,
        maxZ: 0.5,
        centerAlongX: 0,
      };
    };
    const upwardNormals = (row) => {
      const sheet = row.group.children.find(
        (child) => child.userData.facadeSheet && !child.userData.facadeProxy,
      );
      if (!sheet) return [];
      sheet.updateWorldMatrix(true, false);
      const position = sheet.geometry.attributes.position;
      const index = sheet.geometry.index;
      const count = index ? index.count : position.count;
      const a = new d.THREE.Vector3();
      const b = new d.THREE.Vector3();
      const c = new d.THREE.Vector3();
      const ab = new d.THREE.Vector3();
      const ac = new d.THREE.Vector3();
      const normal = new d.THREE.Vector3();
      const result = [];
      for (let i = 0; i + 2 < count; i += 3) {
        const ia = index ? index.getX(i) : i;
        const ib = index ? index.getX(i + 1) : i + 1;
        const ic = index ? index.getX(i + 2) : i + 2;
        a.fromBufferAttribute(position, ia).applyMatrix4(sheet.matrixWorld);
        b.fromBufferAttribute(position, ib).applyMatrix4(sheet.matrixWorld);
        c.fromBufferAttribute(position, ic).applyMatrix4(sheet.matrixWorld);
        ab.subVectors(b, a);
        ac.subVectors(c, a);
        normal.crossVectors(ab, ac);
        if (normal.lengthSq() < 1e-12) continue;
        normal.normalize();
        if (normal.y > 0.2) result.push(normal.toArray());
      }
      return result;
    };
    const before = d.state.facadeRows.length;
    d.createFacadeSheetTrimRidgeRow(
      make(Math.cos(0.5), Math.sin(0.5)),
      make(Math.cos(0.5), -Math.sin(0.5)),
      element,
    );
    const row = d.state.facadeRows[before];
    const beforeAsymmetric = d.state.facadeRows.length;
    d.createFacadeSheetTrimRidgeRow(
      make(Math.cos(0.5), Math.sin(0.5)),
      make(Math.cos(0.35), -Math.sin(0.35)),
      element,
    );
    const asymmetric = d.state.facadeRows[beforeAsymmetric];
    return row ? {
      elementId: row.params.elementId,
      axisX: row.params.axisX,
      axisY: row.params.axisY,
      length: row.params.length,
      origin: row.params.origin,
      count: row.params.count,
      faceNormals: upwardNormals(row),
      asymmetricNormals: asymmetric ? upwardNormals(asymmetric) : [],
    } : null;
  });
  expect(ridge).not.toBeNull();
  expect(ridge.elementId).toBe('firsthaube');
  expect(Math.abs(ridge.axisX[0])).toBeCloseTo(1, 3);
  expect(ridge.axisX[1]).toBeCloseTo(0, 6);
  expect(ridge.axisY[1]).toBeCloseTo(1, 3);
  expect(ridge.length).toBeCloseTo(10, 1);
  expect(ridge.count).toBe(3);
  // Centered on the ridge (x = 0 is the middle of the -5..5 spans) and lifted
  // 2 mm above the roof planes.
  expect(ridge.origin[0]).toBeCloseTo(5, 1);
  expect(ridge.origin[1]).toBeCloseTo(0.5 / Math.cos(0.5) + 0.002, 3);
  // Both wings follow the roof pitches instead of standing nearly vertical.
  expect(ridge.faceNormals.length).toBeGreaterThan(0);
  for (const normal of ridge.faceNormals) {
    const dotA = normal[1] * Math.cos(0.5) + normal[2] * Math.sin(0.5);
    const dotB = normal[1] * Math.cos(0.5) - normal[2] * Math.sin(0.5);
    expect(Math.max(dotA, dotB)).toBeGreaterThan(0.999);
  }
  expect(ridge.faceNormals.some((normal) => normal[2] > 0.1)).toBe(true);
  expect(ridge.faceNormals.some((normal) => normal[2] < -0.1)).toBe(true);
  // Different pitches map to their own side: left wing to the left slope,
  // right wing to the right slope, without stretching.
  expect(ridge.asymmetricNormals.length).toBeGreaterThan(0);
  let slopeAHits = 0;
  let slopeBHits = 0;
  for (const normal of ridge.asymmetricNormals) {
    const dotA = normal[1] * Math.cos(0.5) + normal[2] * Math.sin(0.5);
    const dotB = normal[1] * Math.cos(0.35) - normal[2] * Math.sin(0.35);
    expect(Math.max(dotA, dotB)).toBeGreaterThan(0.999);
    if (dotA > 0.999) slopeAHits += 1;
    if (dotB > 0.999) slopeBHits += 1;
  }
  expect(slopeAHits).toBeGreaterThan(0);
  expect(slopeBHits).toBeGreaterThan(0);
});

test('BSH1, BSH3 and Einlaufblech rows can be extended by length handles', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  for (const name of ['BSH3', 'Einlaufblech', 'BSH1']) {
    await page.locator('#btnFacade').click();
    await page.waitForTimeout(500);
    await page.locator('.facade-card').filter({ hasText: name }).first().click();
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
  }

  const initial = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const make = (elementId, cap, index) => {
      const info = d.state.facadeGeometries[elementId];
      const params = {
        kind: 'blende',
        elementId,
        origin: [0, 2 + index, 0.2 + index * 0.3],
        axisX: [1, 0, 0],
        axisY: [0, 1, 0],
        axisZ: [0, 0, 1],
        width: info.base.width,
        height: info.base.height,
        rowHeight: info.base.height,
        effectiveWidth: Math.max(0.1, info.base.width - 0.1),
        count: 2,
        length: info.base.width + 0.9,
        bottomY: 2 + index - info.base.height,
        offset: 0,
        color: '#383e42',
        strip: true,
      };
      if (cap) params.cap = true;
      const group = cap ? d.buildFacadeCap(params) : d.buildFacadeBlende(params);
      d.state.facadeRows.push({ group, params });
    };
    make('bsh3', true, 0);
    make('einlaufblech', true, 1);
    make('bsh1', false, 2);
    d.refreshFacadeSheets(false);
    const result = [];
    d.state.facadeRows.forEach((row, index) => {
      const sheet = d.state.facadeSheets.find((item) => item.rowIndex === index);
      d.selectFacadeSheet(sheet);
      result.push({
        elementId: row.params.elementId,
        handleRow: d.state.facadeBlendeHandleRow,
        visible: d.facadeBlendeHandleGroup.visible,
      });
    });
    return result;
  });
  expect(initial.map((entry) => entry.handleRow)).toEqual([0, 1, 2]);
  expect(initial.every((entry) => entry.visible)).toBe(true);

  // Drag the end handle of the BSH3 cap row: length changes, top stays.
  const before = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const sheet = d.state.facadeSheets.find((item) => item.rowIndex === 0);
    d.selectFacadeSheet(sheet);
    const row = d.state.facadeRows[0];
    const handle = d.facadeBlendeHandleGroup.children
      .find((child) => child.userData.facadeBlendeHandle?.side === 'end');
    const rect = d.renderer.domElement.getBoundingClientRect();
    const point = handle.position.clone().project(d.camera);
    return {
      x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      length: row.params.length,
      originY: row.params.origin[1],
      rowHeight: row.params.rowHeight,
    };
  });
  await page.mouse.move(before.x, before.y);
  await page.mouse.down();
  await page.mouse.move(before.x - 80, before.y, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    return {
      length: row.params.length,
      originY: row.params.origin[1],
      panelOpen: !globalThis.document.querySelector('#facadeBaseAdjust')?.hidden,
    };
  });
  expect(after.length).toBeLessThan(before.length - 0.2);
  expect(after.originY).toBeCloseTo(before.originY, 6);
  expect(after.panelOpen).toBe(true);
});

test('Metal Coping places from two points with no overlap', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  const card = page.locator('.facade-card').filter({ hasText: 'Metal Coping' });
  await expect(card).toHaveCount(1);
  await card.locator('.facade-manual-wall-btn').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeTopCapManualMode === true
      && globalThis.__holzDebug?.state?.facadeElement?.id === 'metal-coping',
    null,
    { timeout: 15000 },
  );
  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const info = d.state.facadeGeometries['metal-coping'];
    const board = d.state.facadeBlendeTargets[0];
    const box = new d.THREE.Box3().setFromObject(board.object);
    const top = box.max.y;
    const start = new d.THREE.Vector3(box.min.x, top, box.max.z);
    const end = new d.THREE.Vector3(box.min.x + 7.5, top, box.max.z);
    const startHit = { point: start, topY: top, boardBox: box.clone() };
    const endHit = { point: end, topY: top, boardBox: box.clone() };
    const frame = d.facadeTopCapManualFrame(startHit, endHit);
    const params = frame
      ? d.createFacadeManualTopCapRow(startHit, endHit)
      : 0;
    const row = d.state.facadeRows[0];
    const geometryWidth = info.base.width;
    return {
      geometryWidth,
      placed: params,
      row: row ? {
        elementId: row.params.elementId,
        width: row.params.width,
        effectiveWidth: row.params.effectiveWidth,
        length: row.params.length,
        count: row.params.count,
      } : null,
    };
  });
  expect(result.geometryWidth).toBeCloseTo(4, 2);
  expect(result.placed).toBeGreaterThan(0);
  expect(result.row.elementId).toBe('metal-coping');
  expect(result.row.width).toBeCloseTo(4, 2);
  expect(result.row.effectiveWidth).toBeCloseTo(4, 2);
  expect(result.row.length).toBeCloseTo(7.5, 1);
  expect(result.row.count).toBe(2);

  // On a vertical face the run can stand vertical too: the mounting normal is
  // horizontal and the profile follows the two points up the face.
  const vertical = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const start = new d.THREE.Vector3(0.06, 1.0, 0.04);
    const end = new d.THREE.Vector3(0.06, 2.4, 0.04);
    const hit = (point) => ({
      point,
      normal: new d.THREE.Vector3(0, 0, 1),
      element: null,
      kind: 'surface',
      boardBox: new d.THREE.Box3(
        new d.THREE.Vector3(0, 0, 0),
        new d.THREE.Vector3(0.06, 3, 0.04),
      ),
    });
    const frame = d.facadeTopCapManualFrame(hit(start), hit(end));
    return frame ? {
      axisX: frame.axisX.toArray(),
      axisY: frame.axisY.toArray(),
      axisZ: frame.axisZ.toArray(),
      length: frame.length,
      origin: frame.origin.toArray(),
    } : null;
  });
  expect(vertical).not.toBeNull();
  expect(vertical.axisY[2]).toBeCloseTo(1, 6);
  expect(vertical.axisX[1]).toBeCloseTo(1, 6);
  expect(vertical.axisZ[0]).toBeCloseTo(1, 6);
  expect(vertical.length).toBeCloseTo(1.4, 3);
  expect(vertical.origin[1]).toBeCloseTo(1.0, 3);
});

test('Detail 4 runs along the side of a 60x40 post', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  // The library overlay may animate in right after an import; DOM clicks keep
  // the setup independent of that overlay swallowing pointer events.
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
    globalThis.document.querySelector('#btnFacade')?.click();
  });
  await page.waitForTimeout(1500);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'Detail 4' });
  await expect(card).toHaveCount(1);
  await expect(card.locator('.facade-auto-btn')).toHaveCount(1);
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeDetail4Mode === true,
    null,
    { timeout: 15000 },
  );

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    // Pin the camera so the inward fallback (model center == post center) is
    // deterministic: looking from +Z makes the overhang point to -Z.
    d.camera.position.set(0, 1.5, 5);
    d.controls.target.set(0, 1.5, 0);
    d.camera.lookAt(d.controls.target);
    d.camera.updateMatrixWorld(true);
    const box = new d.THREE.Box3(
      new d.THREE.Vector3(0, 0, 0),
      new d.THREE.Vector3(0.06, 3, 0.04),
    );
    const hit = (normal) => ({
      point: new d.THREE.Vector3(0.06, 1.5, 0.02),
      normal,
      element: null,
      kind: 'surface',
      boardBox: box.clone(),
    });
    d.createFacadeDetail4Row(hit(new d.THREE.Vector3(1, 0, 0)));
    const row = d.state.facadeRows[0];
    const params = row.params;
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy);
    const first = pieces[0];
    first.geometry.computeBoundingBox();
    const geometry = first.geometry.boundingBox;
    first.updateWorldMatrix(true, false);
    const world = new d.THREE.Box3().setFromObject(first);
    const worldSize = world.getSize(new d.THREE.Vector3());
    const type = [...globalThis.document.querySelectorAll('.facade-type-group')]
      .find((el) => el.querySelector('.facade-type-group-name')?.textContent.trim() === 'Detail 4');
    const groups = type ? [...type.querySelectorAll('.facade-elements-group')].map((el) => ({
      name: el.querySelector('.facade-elements-group-name')?.textContent.trim(),
      length: el.querySelector('.facade-sheet-length')?.textContent.trim(),
      count: el.querySelector('.facade-elements-group-count')?.textContent.trim(),
    })) : [];
    return {
      elementId: params.elementId,
      detailKey: params.detailKey,
      detailLabel: params.detailLabel,
      length: params.length,
      height: params.height,
      stretch: params.stretch === true,
      pieces: pieces.length,
      geometry: {
        x: geometry.max.x - geometry.min.x,
        y: geometry.max.y - geometry.min.y,
        z: geometry.max.z - geometry.min.z,
      },
      world: {
        x: worldSize.x,
        y: worldSize.y,
        z: worldSize.z,
        min: [world.min.x, world.min.y, world.min.z],
        max: [world.max.x, world.max.y, world.max.z],
      },
      origin: params.origin,
      typeName: type?.querySelector('.facade-type-group-name')?.textContent.trim() || null,
      groups,
    };
  });

  expect(result.elementId).toBe('detail4');
  expect(result.detailKey).toBe('detail4');
  expect(result.detailLabel).toBe('Detail 4');
  expect(result.length).toBeCloseTo(3.01, 2);
  expect(result.height).toBeCloseTo(0.061, 2);
  expect(result.stretch).toBe(true);
  expect(result.pieces).toBe(1);
  expect(result.geometry.x).toBeCloseTo(3.01, 2);
  expect(result.geometry.y).toBeCloseTo(0.061, 2);
  expect(result.geometry.z).toBeCloseTo(0.03, 2);
  // The piece must stand vertically on the post, not lie along the ground.
  expect(result.world.y).toBeCloseTo(3.01, 2);
  expect(result.world.x).toBeCloseTo(0.03, 2);
  expect(result.world.z).toBeCloseTo(0.061, 2);
  expect(result.world.min[0]).toBeCloseTo(0.031, 3);
  expect(result.world.max[0]).toBeCloseTo(0.061, 3);
  expect(result.world.min[1]).toBeCloseTo(-0.01, 2);
  expect(result.world.max[1]).toBeCloseTo(3, 2);
  expect(result.world.min[2]).toBeCloseTo(-0.0005, 3);
  expect(result.world.max[2]).toBeCloseTo(0.0605, 3);
  expect(result.origin[1]).toBeCloseTo(-0.01, 2);
  expect(result.typeName).toBe('Detail 4');
  expect(result.groups).toHaveLength(1);
  expect(result.groups[0].name).toBe('Detail 4');
  expect(result.groups[0].length).toContain('3,01');
  expect(result.groups[0].count).toBe('1');

  const sideCounts = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const box = new d.THREE.Box3(
      new d.THREE.Vector3(0, 0, 0),
      new d.THREE.Vector3(0.06, 3, 0.04),
    );
    const hit = (normal) => ({
      point: new d.THREE.Vector3(0.06, 1.5, 0.02),
      normal,
      element: null,
      kind: 'surface',
      boardBox: box.clone(),
    });
    d.createFacadeDetail4Row(hit(new d.THREE.Vector3(1, 0, 0)));
    const sameSide = d.state.facadeRows.length;
    d.createFacadeDetail4Row(hit(new d.THREE.Vector3(-1, 0, 0)));
    const row = d.state.facadeRows[d.state.facadeRows.length - 1];
    const piece = row.group.children
      .find((child) => child.userData.facadeSheet && !child.userData.facadeProxy);
    const world = new d.THREE.Box3().setFromObject(piece);
    return {
      sameSide,
      bothSides: d.state.facadeRows.length,
      axisY: row.params.axisY,
      minZ: world.min.z,
      maxZ: world.max.z,
    };
  });
  expect(sideCounts.sameSide).toBe(1);
  expect(sideCounts.bothSides).toBe(2);
  // The opposite side must mirror: the long overhang stays on the same
  // outward side instead of flipping with the face normal.
  expect(sideCounts.axisY[2]).toBeCloseTo(1, 3);
  expect(sideCounts.minZ).toBeCloseTo(-0.0005, 3);
  expect(sideCounts.maxZ).toBeCloseTo(0.0605, 3);
});

test('Detail 4 places on a clicked 60x40 post side', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/post.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await page.locator('.facade-card').filter({ hasText: 'Detail 4' }).click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeDetail4Mode === true,
    null,
    { timeout: 15000 },
  );
  await page.waitForTimeout(800);

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const targets = d.state.facadeDetail4Targets || [];
    if (!targets.length) return { targets: 0 };
    const box = new d.THREE.Box3().setFromObject(targets[0].object);
    const center = box.getCenter(new d.THREE.Vector3());
    const frontZ = box.max.z;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(center.x, center.y, frontZ + 5);
    d.controls.target.set(center.x, center.y, frontZ);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const point = new d.THREE.Vector3(center.x, center.y, frontZ).project(d.camera);
    return {
      targets: targets.length,
      x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
    };
  });
  expect(screen.targets).toBe(1);

  await page.mouse.click(screen.x, screen.y);
  await page.waitForTimeout(1000);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const params = d.state.facadeRows[0].params;
    const type = [...globalThis.document.querySelectorAll('.facade-type-group')]
      .find((el) => el.querySelector('.facade-type-group-name')?.textContent.trim() === 'Detail 4');
    return {
      elementId: params.elementId,
      detailKey: params.detailKey,
      detailLabel: params.detailLabel,
      length: params.length,
      height: params.height,
      originY: params.origin[1],
      axisZ: params.axisZ,
      typeName: type?.querySelector('.facade-type-group-name')?.textContent.trim() || null,
    };
  });
  expect(result.elementId).toBe('detail4');
  expect(result.detailKey).toBe('detail4');
  expect(result.detailLabel).toBe('Detail 4');
  expect(result.length).toBeCloseTo(3.01, 2);
  expect(result.height).toBeCloseTo(0.061, 2);
  expect(result.originY).toBeCloseTo(3, 2);
  expect(result.axisZ[2]).toBeGreaterThan(0.9);
  expect(result.typeName).toBe('Detail 4');

  // The same side must not be placed twice.
  await page.mouse.click(screen.x, screen.y);
  await page.waitForTimeout(700);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);
});

test('Detail 4 auto places on every 60x40 post', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/posts.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);

  const card = page.locator('.facade-card').filter({ hasText: 'Detail 4' });
  await expect(card).toHaveCount(1);
  const auto = card.locator('.facade-auto-btn');
  await expect(auto).toHaveCount(1);

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(0, 1.5, 5);
    d.controls.target.set(0, 1.5, 0);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
  });
  await auto.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeRows.length === 2,
    null,
    { timeout: 30000 },
  );

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const modelCenter = new d.THREE.Box3()
      .setFromObject(d.modelHolder)
      .getCenter(new d.THREE.Vector3());
    return d.state.facadeRows.map((row) => {
      const origin = new d.THREE.Vector3().fromArray(row.params.origin);
      const axisZ = new d.THREE.Vector3().fromArray(row.params.axisZ);
      const inward = modelCenter.clone().sub(origin);
      inward.y = 0;
      return {
        elementId: row.params.elementId,
        axisY: row.params.axisY,
        axisZ: row.params.axisZ,
        length: row.params.length,
        inwardDot: axisZ.dot(inward),
      };
    });
  });
  expect(result).toHaveLength(2);
  for (const row of result) {
    expect(row.elementId).toBe('detail4');
    expect(row.length).toBeCloseTo(3.01, 2);
    // Auto must mount on the inner face of each post.
    expect(row.inwardDot).toBeGreaterThan(0);
  }
  const normals = result.map((row) => Math.round(row.axisZ[0])).sort();
  expect(normals).toEqual([-1, 1]);
  expect(result[0].axisY[2]).toBeCloseTo(1, 3);
  expect(result[1].axisY[2]).toBeCloseTo(1, 3);

  // A second auto run must not duplicate the two posts.
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(800);
  const autoAgain = page.locator('.facade-card')
    .filter({ hasText: 'Detail 4' })
    .locator('.facade-auto-btn');
  await autoAgain.click();
  await page.waitForTimeout(1200);
  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length),
  ).toBe(2);

  // Old sessions can contain hundreds of duplicated Detail 4 rows. Saving
  // must keep one row per post instead of failing the 500-row limit.
  const saved = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const first = d.state.facadeRows.find((row) => row.params?.elementId === 'detail4');
    for (let index = 0; index < 600; index += 1) {
      d.state.facadeRows.push({ group: first.group, params: first.params });
    }
    const payload = d.createFacadeSnapshot();
    return {
      detail: payload.rows.filter((row) => row.elementId === 'detail4').length,
      total: payload.rows.length,
    };
  });
  expect(saved.detail).toBe(2);
  expect(saved.total).toBeLessThan(500);
});

test('Detail 4 auto follows the nearest facade row normal', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/posts.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(0, 1.5, 5);
    d.controls.target.set(0, 1.5, 0);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);

    const details = () => d.state.facadeRows
      .filter((row) => row.params?.elementId === 'detail4')
      .map((row) => ({
        axisY: row.params.axisY,
        axisZ: row.params.axisZ,
        swapLegs: row.params.swapLegs === true,
      }));

    await d.autoPlaceDetail4();
    const first = details();

    // A saved gable row whose outward normal points to -Z. The second auto
    // run must rebuild the old rows and follow that normal.
    d.state.facadeRows.push({
      group: new d.THREE.Group(),
      params: {
        elementId: 'trapezblech',
        kind: 'wall',
        origin: [0, 3, 0],
        axisX: [1, 0, 0],
        axisY: [0, 1, 0],
        axisZ: [0, 0, -1],
        length: 2,
      },
    });
    await d.autoPlaceDetail4();
    return { first, second: details() };
  });
  expect(result.first).toHaveLength(2);
  for (const row of result.first) {
    expect(row.axisY[2]).toBeCloseTo(1, 3);
    expect(row.swapLegs).toBe(false);
  }
  expect(result.second).toHaveLength(2);
  for (const row of result.second) {
    // The overhang must follow the existing row's outward normal, not the
    // global model center or the camera, even for already placed rows.
    expect(row.axisY[2]).toBeCloseTo(-1, 3);
    expect(row.swapLegs).toBe(false);
  }
});

test('Detail 4 auto flips the overhang on a single-pitch high side', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/posts.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    // Only the eave row exists. The posts are 8 m up-slope from it, i.e. on
    // the high side of a single-pitch roof. The eave normal points to -Z.
    d.state.facadeRows.push({
      group: new d.THREE.Group(),
      params: {
        elementId: 'trapezblech',
        kind: 'roof',
        origin: [0, 3, -8],
        axisX: [1, 0, 0],
        axisY: [0, 0.054, 0.999],
        axisZ: [0, 0.999, -0.054],
        length: 2,
      },
    });
    await d.autoPlaceDetail4();
    return d.state.facadeRows
      .filter((row) => row.params?.elementId === 'detail4')
      .map((row) => {
        const mesh = row.group.children
          .find((child) => child.userData.facadeSheet && !child.userData.facadeProxy);
        const geometry = mesh?.geometry;
        const bounds = geometry?.boundingBox;
        const position = geometry?.attributes?.position;
        const maxY = bounds?.max.y ?? 0.061;
        const shortBottom = bounds
          ? bounds.min.z + (bounds.max.z - bounds.min.z) * (2 / 3)
          : 0.02;
        let extended = false;
        let longAtBase = false;
        let longShortened = false;
        if (position) {
          for (let vertex = 0; vertex < position.count; vertex += 1) {
            const y = position.getY(vertex);
            const z = position.getZ(vertex);
            if (y < 0.005 && z < 0.001) extended = true;
            if (y > maxY - 0.005) {
              if (z < 0.001) longAtBase = true;
              if (Math.abs(z - shortBottom) < 0.001) longShortened = true;
            }
          }
        }
        return {
          axisY: row.params.axisY,
          axisZ: row.params.axisZ,
          swapLegs: row.params.swapLegs === true,
          extended,
          longAtBase,
          longShortened,
        };
      });
  });
  expect(result).toHaveLength(2);
  for (const row of result) {
    // The high-side overhang must point away from the roof, opposite the
    // eave normal, not into the carport.
    expect(row.axisY[2]).toBeCloseTo(1, 3);
    // The legs swap in place: the short edge becomes long and the long edge
    // becomes short, without moving the web or the profile.
    expect(row.swapLegs).toBe(true);
    expect(row.extended).toBe(true);
    expect(row.longAtBase).toBe(false);
    expect(row.longShortened).toBe(true);
  }
});

test('focus buttons center the camera on scene and facade elements', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/posts.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.waitForTimeout(500);

  if (!(await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open')))) {
    await page.locator('#btnElements').click();
  }
  const groupHead = page.locator('.element-group-head').first();
  const groupCaret = groupHead.locator('.group-caret');
  if ((await groupCaret.getAttribute('aria-expanded')) !== 'true') {
    await groupHead.click();
    await page.waitForTimeout(300);
  }
  const elementCenter = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return new d.THREE.Box3()
      .setFromObject(d.state.elements[0].object)
      .getCenter(new d.THREE.Vector3())
      .toArray();
  });
  await page.locator('.item-focus').first().click();
  await page.waitForTimeout(900);
  const sceneTarget = await page.evaluate(() => globalThis.__holzDebug.controls.target.toArray());
  expect(Math.hypot(...sceneTarget.map((value, index) => value - elementCenter[index])))
    .toBeLessThan(0.05);

  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card')
    .filter({ hasText: 'Detail 4' })
    .locator('.facade-auto-btn')
    .click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeRows.length === 2,
    null,
    { timeout: 30000 },
  );
  await page.waitForTimeout(500);

  const facadeCenter = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return new d.THREE.Box3()
      .setFromObject(d.state.facadeRows[0].group)
      .getCenter(new d.THREE.Vector3())
      .toArray();
  });
  const facadeGroupHead = page.locator('.facade-elements-group-head').first();
  if ((await facadeGroupHead.getAttribute('aria-expanded')) !== 'true') {
    await facadeGroupHead.click();
    await page.waitForTimeout(300);
  }
  await page.locator('.facade-sheet-focus').first().click();
  await page.waitForTimeout(900);
  const facadeTarget = await page.evaluate(() => globalThis.__holzDebug.controls.target.toArray());
  expect(Math.hypot(...facadeTarget.map((value, index) => value - facadeCenter[index])))
    .toBeLessThan(0.05);
});

test('Torblechkappe sits behind a vertical Blende on the concrete', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'Torblechkappe' });
  await expect(card).toHaveCount(1);
  await expect(card.locator('.facade-auto-btn')).toHaveCount(1);
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeTorblechMode === true,
    null,
    { timeout: 15000 },
  );

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const board = (d.state.facadeDetailTargets || []).find((element) => {
      const box = new d.THREE.Box3().setFromObject(element.object);
      const size = box.getSize(new d.THREE.Vector3());
      return Math.abs(size.x - 0.55) < 0.03
        && Math.abs(size.z - 0.08) < 0.03
        && size.y > 2.5;
    });
    if (!board) return { error: 'no board' };
    const box = new d.THREE.Box3().setFromObject(board.object);
    const center = box.getCenter(new d.THREE.Vector3());
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(center.x, center.y, box.max.z + 5);
    d.controls.target.set(center.x, center.y, box.max.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const point = new d.THREE.Vector3(center.x, center.y, box.max.z).project(d.camera);
    return {
      x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      box: {
        min: [box.min.x, box.min.y, box.min.z],
        max: [box.max.x, box.max.y, box.max.z],
      },
      groundY: d.state.groundY,
    };
  });
  expect(screen.error).toBeUndefined();

  await page.mouse.click(screen.x, screen.y);
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeRows.length === 1,
    null,
    { timeout: 15000 },
  );

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const box = new d.THREE.Box3().setFromObject(row.group);
    return {
      elementId: row.params.elementId,
      length: row.params.length,
      height: row.params.height,
      color: row.params.color,
      axisZ: row.params.axisZ,
      origin: row.params.origin,
      world: {
        min: [box.min.x, box.min.y, box.min.z],
        max: [box.max.x, box.max.y, box.max.z],
      },
    };
  });
  expect(result.elementId).toBe('torblechkappe');
  expect(result.length).toBeCloseTo(0.55, 2);
  expect(result.height).toBeCloseTo(0.38, 2);
  expect(result.color.toLowerCase()).toBe('#a5a5a5');
  expect(result.axisZ[2]).toBeCloseTo(-1, 2);
  expect(result.origin[1]).toBeCloseTo(screen.groundY + 0.001, 3);
  expect(result.world.min[1]).toBeCloseTo(screen.groundY + 0.001, 3);
  expect(result.world.max[1]).toBeCloseTo(screen.groundY + 0.381, 2);
  expect(result.world.min[2]).toBeCloseTo(screen.box.min[2] - 0.011, 3);
  expect(result.world.max[2]).toBeCloseTo(screen.box.min[2] + 0.001, 3);
  expect(result.world.min[0]).toBeCloseTo(screen.box.min[0], 2);
  expect(result.world.max[0]).toBeCloseTo(screen.box.max[0], 2);
});

test('Torblechkappe concrete targets include upper-floor slab labels', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);

  const info = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const addSlab = (name, label, topY, sizeX = 4, sizeZ = 2) => {
      const mesh = new d.THREE.Mesh(
        new d.THREE.BoxGeometry(sizeX, 0.2, sizeZ),
        new d.THREE.MeshStandardMaterial({ color: 0x9a9a9a }),
      );
      mesh.position.set(0.275, topY - 0.1, -0.9);
      mesh.updateWorldMatrix(true, true);
      d.modelHolder.add(mesh);
      const element = { object: mesh, name, group: { label } };
      d.state.elements.push(element);
      return element;
    };
    const german = addSlab('Betonplatte EG', 'Betonplatte', 0.2);
    const lithuanian = addSlab('HlzSys 1/0', 'SS Grindys - PAMATAS OG (1 A) PS13', 1.2);
    const wood = addSlab('Holzriegel', 'Holz', 1.3, 0.55, 2);
    d.prepareFacadeTargets();
    d.prepareFacadeTargets();
    return {
      germanConcrete: d.state.facadeConcreteTargets.includes(german),
      lithuanianConcrete: d.state.facadeConcreteTargets.includes(lithuanian),
      woodConcrete: d.state.facadeConcreteTargets.includes(wood),
      germanTorblech: d.state.facadeTorblechConcreteTargets.includes(german),
      lithuanianTorblech: d.state.facadeTorblechConcreteTargets.includes(lithuanian),
      woodTorblech: d.state.facadeTorblechConcreteTargets.includes(wood),
      torblechCount: d.state.facadeTorblechConcreteTargets.length,
      torblechUnique: new Set(d.state.facadeTorblechConcreteTargets).size,
    };
  });

  expect(info.germanConcrete).toBe(true);
  expect(info.lithuanianConcrete).toBe(false);
  expect(info.woodConcrete).toBe(false);
  expect(info.germanTorblech).toBe(true);
  expect(info.lithuanianTorblech).toBe(true);
  expect(info.woodTorblech).toBe(false);
  expect(info.torblechCount).toBe(info.torblechUnique);
});

test('Torblechkappe stands on the nearest concrete below the board', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  const card = page.locator('.facade-card').filter({ hasText: 'Torblechkappe' });
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeTorblechMode === true,
    null,
    { timeout: 15000 },
  );

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const addSlab = (name, label, topY, sizeX = 4, sizeZ = 2) => {
      const mesh = new d.THREE.Mesh(
        new d.THREE.BoxGeometry(sizeX, 0.2, sizeZ),
        new d.THREE.MeshStandardMaterial({ color: 0x9a9a9a }),
      );
      mesh.position.set(0.275, topY - 0.1, -0.9);
      mesh.updateWorldMatrix(true, true);
      d.modelHolder.add(mesh);
      const element = { object: mesh, name, group: { label } };
      d.state.elements.push(element);
      return element;
    };
    addSlab('Betonplatte EG', 'Betonplatte', 0.2);
    const upper = addSlab('HlzSys 1/0', 'SS Grindys - PAMATAS OG (1 A) PS13', 1.2);
    addSlab('Holzriegel', 'Holz', 1.4, 0.55, 2);
    d.prepareFacadeTargets();

    const board = (d.state.facadeDetailTargets || []).find((element) => {
      const box = new d.THREE.Box3().setFromObject(element.object);
      const size = box.getSize(new d.THREE.Vector3());
      return Math.abs(size.x - 0.55) < 0.03
        && Math.abs(size.z - 0.08) < 0.03
        && size.y > 2.5;
    });
    if (!board) return { error: 'no board' };
    const box = new d.THREE.Box3().setFromObject(board.object);
    const center = box.getCenter(new d.THREE.Vector3());
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(center.x, center.y, box.max.z + 5);
    d.controls.target.set(center.x, center.y, box.max.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const point = new d.THREE.Vector3(center.x, center.y, box.max.z).project(d.camera);
    return {
      x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      belowUpper: d.findFacadeTorblechConcreteY(
        new d.THREE.Vector3(center.x, 0.9, center.z),
      ),
      upperInConcrete: d.state.facadeConcreteTargets.includes(upper),
      upperInTorblech: d.state.facadeTorblechConcreteTargets.includes(upper),
      boardCenterY: center.y,
    };
  });
  expect(screen.error).toBeUndefined();
  expect(screen.upperInConcrete).toBe(false);
  expect(screen.upperInTorblech).toBe(true);
  expect(screen.boardCenterY).toBeCloseTo(1.5, 2);
  expect(screen.belowUpper).toBeCloseTo(0.2, 3);

  await page.mouse.click(screen.x, screen.y);
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeRows.length === 1,
    null,
    { timeout: 15000 },
  );

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    return {
      elementId: row.params.elementId,
      bottomY: row.params.bottomY,
      originY: row.params.origin[1],
      height: row.params.height,
    };
  });
  expect(result.elementId).toBe('torblechkappe');
  expect(result.bottomY).toBeCloseTo(1.201, 3);
  expect(result.originY).toBeCloseTo(1.201, 3);
  expect(result.height).toBeCloseTo(0.38, 2);
});

test('facade sheet picking ignores a sheet hidden behind model wood', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  // Let the automatic focus flight finish so it cannot move the camera away
  // from the point the test looks at.
  await page.waitForTimeout(1600);

  const info = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const sheetMesh = new d.THREE.Mesh(
      new d.THREE.BoxGeometry(2, 2, 0.02),
      new d.THREE.MeshStandardMaterial({ color: 0xc7d0da }),
    );
    sheetMesh.position.set(3, 1.5, 0);
    const row = { group: new d.THREE.Group(), params: { elementId: 'wandtrapezblech' } };
    row.group.add(sheetMesh);
    d.facadeGroup.add(row.group);
    d.state.facadeRows.push(row);
    const sheet = { mesh: sheetMesh, row, rowIndex: 0 };
    sheetMesh.userData.facadeSheet = sheet;

    const woodMesh = new d.THREE.Mesh(
      new d.THREE.BoxGeometry(1, 1, 0.3),
      new d.THREE.MeshStandardMaterial({ color: 0xb08968 }),
    );
    woodMesh.position.set(3, 1.5, 0.5);
    woodMesh.updateWorldMatrix(true, true);
    d.modelHolder.add(woodMesh);
    const wood = { object: woodMesh, name: 'Holztest', row: globalThis.document.createElement('div') };
    d.state.elements.push(wood);
    d.state.unbatchedElements.push(wood);
    d.state.elementByObject.set(woodMesh, wood);
    d.state.panelOpen = false;
    d.state.panelTouched = true;

    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.state.tween = null;
    d.camera.position.set(3, 1.5, 5.65);
    d.controls.target.set(3, 1.5, 0.65);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const point = new d.THREE.Vector3(3, 1.5, 0.65).project(d.camera);
    const px = {
      x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
    };
    const behindWood = d.pickFacadeSheetAt(px.x, px.y)?.rowIndex ?? null;
    woodMesh.visible = false;
    const withoutWood = d.pickFacadeSheetAt(px.x, px.y)?.rowIndex ?? null;
    woodMesh.visible = true;
    return { behindWood, withoutWood, px, facadeMode: d.state.facadeMode };
  });
  expect(info.facadeMode).toBe(false);
  expect(info.behindWood).toBeNull();
  expect(info.withoutWood).toBe(0);

  await page.mouse.click(info.px.x, info.px.y);
  await page.waitForTimeout(300);
  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      selected: d.state.selectedElements.map((element) => element.name),
      facadeSelected: Boolean(d.state.facadeSelected),
    };
  });
  expect(result.selected).toEqual(['Holztest']);
  expect(result.facadeSelected).toBe(false);
});

test('Torblende Senkrecht wraps the outside of a vertical Blende', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'Torblende Senkrecht' });
  await expect(card).toHaveCount(1);
  await expect(card.locator('.facade-auto-btn')).toHaveCount(1);
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeTorblendeMode === true,
    null,
    { timeout: 15000 },
  );

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const board = (d.state.facadeDetailTargets || []).find((element) => {
      const box = new d.THREE.Box3().setFromObject(element.object);
      const size = box.getSize(new d.THREE.Vector3());
      return Math.abs(size.x - 0.55) < 0.03
        && Math.abs(size.z - 0.08) < 0.03
        && size.y > 2.5;
    });
    if (!board) return { error: 'no board' };
    const box = new d.THREE.Box3().setFromObject(board.object);
    const center = box.getCenter(new d.THREE.Vector3());
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(center.x, center.y, box.max.z + 5);
    d.controls.target.set(center.x, center.y, box.max.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const point = new d.THREE.Vector3(center.x, center.y, box.max.z).project(d.camera);
    return {
      x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      box: {
        min: [box.min.x, box.min.y, box.min.z],
        max: [box.max.x, box.max.y, box.max.z],
      },
    };
  });
  expect(screen.error).toBeUndefined();

  await page.mouse.click(screen.x, screen.y);
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeRows.length === 1,
    null,
    { timeout: 15000 },
  );

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const box = new d.THREE.Box3().setFromObject(row.group);
    return {
      elementId: row.params.elementId,
      length: row.params.length,
      rowHeight: row.params.rowHeight,
      color: row.params.color,
      world: {
        min: [box.min.x, box.min.y, box.min.z],
        max: [box.max.x, box.max.y, box.max.z],
      },
    };
  });
  expect(result.elementId).toBe('torblende-senkrecht');
  expect(result.length).toBeCloseTo(0.555, 3);
  expect(result.rowHeight).toBeCloseTo(3.01, 2);
  expect(result.color.toLowerCase()).toBe('#383e42');
  expect(result.world.min[0]).toBeCloseTo(screen.box.min[0] - 0.0025, 3);
  expect(result.world.max[0]).toBeCloseTo(screen.box.max[0] + 0.0025, 3);
  expect(result.world.min[1]).toBeCloseTo(screen.box.min[1] - 0.01, 3);
  expect(result.world.max[1]).toBeCloseTo(screen.box.max[1], 2);
  expect(result.world.min[2]).toBeCloseTo(screen.box.min[2] + 0.002, 3);
  expect(result.world.max[2]).toBeCloseTo(screen.box.max[2] + 0.002, 3);
});

test('Torblechkappe AUTO covers vertical Blenden and rebuilds on every run', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/three-boards.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'Torblechkappe' });
  const auto = card.locator('.facade-auto-btn');
  await expect(auto).toHaveCount(1);

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const box = new d.THREE.Box3().setFromObject(d.modelHolder);
    const center = box.getCenter(new d.THREE.Vector3());
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(center.x, center.y, box.max.z + 5);
    d.controls.target.set(center.x, center.y, box.max.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
  });

  await auto.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeRows?.length === 3,
    null,
    { timeout: 20000 },
  );

  const first = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const boards = (d.state.facadeDetailTargets || [])
      .map((element) => {
        const box = new d.THREE.Box3().setFromObject(element.object);
        const size = box.getSize(new d.THREE.Vector3());
        return { box, size };
      })
      .filter(({ size }) => Math.abs(size.x - 0.55) < 0.03
        && Math.abs(size.z - 0.08) < 0.03
        && size.y > 2.5)
      .map(({ box }) => ({ min: box.min.toArray(), max: box.max.toArray() }));
    const rows = d.state.facadeRows.map((row) => {
      const box = new d.THREE.Box3().setFromObject(row.group);
      return {
        elementId: row.params.elementId,
        length: row.params.length,
        height: row.params.height,
        origin: row.params.origin,
        world: { min: box.min.toArray(), max: box.max.toArray() },
      };
    });
    return { boards, rows, groundY: d.state.groundY };
  });
  expect(first.boards).toHaveLength(3);
  expect(first.rows).toHaveLength(3);
  expect(first.rows.every((row) => row.elementId === 'torblechkappe')).toBe(true);
  for (const row of first.rows) {
    expect(row.length).toBeCloseTo(0.55, 2);
    expect(row.height).toBeCloseTo(0.38, 2);
    expect(row.origin[1]).toBeCloseTo(first.groundY + 0.001, 3);
    expect(row.world.min[1]).toBeCloseTo(first.groundY + 0.001, 3);
    expect(row.world.max[1]).toBeCloseTo(first.groundY + 0.381, 2);
    expect(row.world.max[2] - row.world.min[2]).toBeCloseTo(0.012, 3);
    const board = first.boards.find((candidate) => (
      Math.abs(candidate.min[0] - row.world.min[0]) < 0.01
      && Math.abs(candidate.max[0] - row.world.max[0]) < 0.01
    ));
    expect(board).toBeTruthy();
    expect(row.world.max[2]).toBeCloseTo(board.min[2] + 0.001, 3);
  }

  // A second AUTO is a full recompute: it must replace the rows, not add more.
  await page.evaluate(() => globalThis.__holzDebug.autoPlaceTorblechkappe());
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeRows?.length === 3,
    null,
    { timeout: 20000 },
  );
  const second = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      total: d.state.facadeRows.length,
      torblech: d.state.facadeRows
        .filter((row) => row.params?.elementId === 'torblechkappe').length,
    };
  });
  expect(second).toEqual({ total: 3, torblech: 3 });
});

test('facade elements apply their configured metal roughness', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  const card = page.locator('.facade-card').filter({ hasText: 'Torblende Senkrecht' });
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeTorblendeMode === true,
    null,
    { timeout: 15000 },
  );
  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const element = (d.state.facadeElements || [])
      .find((item) => item.id === 'torblende-senkrecht');
    const material = d.state.facadeGeometries?.['torblende-senkrecht']?.material;
    return {
      configured: element?.roughness ?? null,
      roughness: material?.roughness ?? null,
      metalness: material?.metalness ?? null,
      envMapIntensity: material?.envMapIntensity ?? null,
    };
  });
  expect(typeof result.configured).toBe('number');
  expect(result.roughness).toBeCloseTo(result.configured, 5);
  expect(result.metalness).toBeCloseTo(0.65, 5);
  expect(result.envMapIntensity).toBeCloseTo(2.2, 5);
});

test('facade materials bias depth so far sheets do not z-fight with wood', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const materialInfo = (material) => (material ? {
      polygonOffset: material.polygonOffset,
      factor: material.polygonOffsetFactor,
      units: material.polygonOffsetUnits,
    } : null);

    const group = d.buildFacadeRow({
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 2,
      length: 2.2,
      bottomY: 1,
      offset: 0.07,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 2,
    });
    const sheetMaterials = [];
    group.children.forEach((child) => {
      if (child.userData?.facadeSheet && !child.userData.facadeProxy) {
        sheetMaterials.push(materialInfo(child.material));
      }
    });

    let woodMaterial = null;
    d.modelHolder.traverse((child) => {
      if (!woodMaterial && child.isMesh && child.material && !Array.isArray(child.material)) {
        woodMaterial = child.material;
      }
    });

    return {
      base: materialInfo(d.state.facadeGeometries?.['wandtrapezblech']?.material),
      row: materialInfo(group.userData.rowMaterial),
      sheetMaterials,
      wood: materialInfo(woodMaterial),
    };
  });

  expect(result.base?.polygonOffset).toBe(true);
  expect(result.base?.factor).toBeLessThan(0);
  expect(result.base?.units).toBeLessThanOrEqual(-2);
  expect(result.row?.polygonOffset).toBe(true);
  expect(result.row?.factor).toBeLessThan(0);
  expect(result.row?.units).toBeLessThanOrEqual(-2);
  expect(result.sheetMaterials.length).toBeGreaterThan(0);
  for (const material of result.sheetMaterials) {
    expect(material?.polygonOffset).toBe(true);
    expect(material?.factor).toBeLessThan(0);
    expect(material?.units).toBeLessThanOrEqual(-2);
  }
  expect(result.wood?.polygonOffset).toBe(false);
});

test('facade rows get distinct depth biases so adjacent sheets stop z-fighting', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const makeParams = (y) => ({
      elementId: 'wandtrapezblech',
      origin: [0, y, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 2,
      length: 2.2,
      bottomY: y,
      offset: 0.07,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 2,
    });
    const first = d.buildFacadeRow(makeParams(1));
    const second = d.buildFacadeRow(makeParams(2));
    d.state.facadeRows.push(
      { group: first, params: makeParams(1) },
      { group: second, params: makeParams(2) },
    );
    d.refreshFacadeSheets(false);
    const unitsOf = (group) => {
      const seen = new Set();
      group.traverse((child) => {
        const materials = Array.isArray(child.material)
          ? child.material
          : (child.material ? [child.material] : []);
        for (const material of materials) {
          if (material?.polygonOffset) seen.add(material.polygonOffsetUnits);
        }
      });
      return [...seen];
    };
    return { first: unitsOf(first), second: unitsOf(second) };
  });
  expect(result.first).toEqual([-2]);
  expect(result.second).toEqual([-4]);
});

test('facade metal loads the HDR environment and honors the roughness slider', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  const card = page.locator('.facade-card').filter({ hasText: 'Torblende Senkrecht' });
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeTorblendeMode === true,
    null,
    { timeout: 15000 },
  );
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );
  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const input = globalThis.document.querySelector('#facadeRoughness');
    input.value = '0.42';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const material = d.state.facadeGeometries?.['torblende-senkrecht']?.material;
    return {
      environment: Boolean(d.scene.environment),
      environmentIntensity: d.scene.environmentIntensity,
      state: d.state.facadeRoughness,
      material: material?.roughness ?? null,
      output: globalThis.document.querySelector('#facadeRoughnessValue')?.textContent,
      stored: localStorage.getItem('daeFacadeRoughness'),
    };
  });
  expect(result.environment).toBe(true);
  expect(result.environmentIntensity).toBeCloseTo(1, 2);
  expect(result.state).toBeCloseTo(0.42, 2);
  expect(result.material).toBeCloseTo(0.42, 2);
  expect(result.output).toBe('0.42');
  expect(result.stored).toBe('0.42');
});

test('Profil Außenecke wraps a 90° corner up to the sheet top', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'Profil Außenecke' });
  await expect(card).toHaveCount(1);
  await expect(card.locator('.facade-auto-btn')).toHaveCount(1);
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeOuterCornerMode === true,
    null,
    { timeout: 15000 },
  );

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const up = new d.THREE.Vector3(0, 1, 0);
    const makeWall = (normal, tangent, box, top) => {
      const group = new d.THREE.Group();
      const mesh = new d.THREE.Mesh(
        new d.THREE.BufferGeometry(),
        new d.THREE.MeshBasicMaterial(),
      );
      mesh.userData.facadeSheet = {
        leftOffset: 0,
        visibleWidth: 3,
        topLeft: top,
        topRight: top,
        bottomY: 0,
      };
      group.add(mesh);
      return {
        row: { group, params: {} },
        normal,
        tangent,
        origin: new d.THREE.Vector3(0, 0, 0),
        length: 3,
        box,
        front: 0,
        center: box.getCenter(new d.THREE.Vector3()),
      };
    };
    const wallA = makeWall(
      new d.THREE.Vector3(0, 0, -1),
      new d.THREE.Vector3(1, 0, 0),
      new d.THREE.Box3(
        new d.THREE.Vector3(0, 0, 0),
        new d.THREE.Vector3(3, 3, 0),
      ),
      3,
    );
    const wallB = makeWall(
      new d.THREE.Vector3(1, 0, 0),
      up.clone().cross(new d.THREE.Vector3(1, 0, 0)),
      new d.THREE.Box3(
        new d.THREE.Vector3(0, 0, 0),
        new d.THREE.Vector3(0, 3, 3),
      ),
      3,
    );
    d.createFacadeOuterCornerRow(wallA, wallB);
    const row = d.state.facadeRows[d.state.facadeRows.length - 1];
    const box = new d.THREE.Box3().setFromObject(row.group);
    return {
      elementId: row.params.elementId,
      color: row.params.color,
      materialColor: `#${row.group.userData.rowMaterial.color.getHexString()}`,
      axisX: row.params.axisX,
      axisZ: row.params.axisZ,
      rowHeight: row.params.rowHeight,
      origin: row.params.origin,
      world: { min: box.min.toArray(), max: box.max.toArray() },
    };
  });
  expect(result.elementId).toBe('profil-aussenecke');
  expect(result.color).toBe('#383e42');
  expect(result.materialColor).toBe('#383e42');
  expect(result.axisX[2]).toBeCloseTo(1, 3);
  expect(result.axisZ[0]).toBeCloseTo(-1, 3);
  expect(result.rowHeight).toBeCloseTo(3, 3);
  expect(result.origin[1]).toBeCloseTo(0, 3);
  expect(result.world.min[1]).toBeCloseTo(0, 3);
  expect(result.world.max[1]).toBeCloseTo(3, 3);
  expect(result.world.min[0]).toBeCloseTo(-0.0014, 2);
  expect(result.world.max[0]).toBeCloseTo(0.1311, 2);
  expect(result.world.min[2]).toBeCloseTo(-0.0036, 2);
  expect(result.world.max[2]).toBeCloseTo(0.0989, 2);
});

test('Profil Außenecke bends a profile to any corner angle and keeps it on restore', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Profil Außenecke' }).click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeOuterCornerMode === true,
    null,
    { timeout: 15000 },
  );

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const up = new THREE.Vector3(0, 1, 0);
    const makeWall = (normal, away, top) => {
      const tangent = up.clone().cross(normal).normalize();
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(
        new THREE.BufferGeometry(),
        new THREE.MeshBasicMaterial(),
      );
      mesh.userData.facadeSheet = {
        leftOffset: 0,
        visibleWidth: 3,
        topLeft: top,
        topRight: top,
        bottomY: 0,
      };
      group.add(mesh);
      const center = away.clone().multiplyScalar(1.5);
      center.y = top / 2;
      return {
        row: { group, params: {} },
        normal: normal.clone(),
        tangent,
        origin: new THREE.Vector3(0, 0, 0),
        length: 3,
        box: new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(3, top, 3)),
        front: 0,
        center,
      };
    };
    const awayA = new THREE.Vector3(1, 0, 0);
    const phi = (2 * Math.PI) / 3;
    const awayB = new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi));
    const normalA = new THREE.Vector3(0, 0, -1);
    const normalB = up.clone().cross(awayB).normalize();
    const wallA = makeWall(normalA, awayA, 3);
    const wallB = makeWall(normalB, awayB, 3);

    d.createFacadeOuterCornerRow(wallA, wallB);
    const row = d.state.facadeRows[d.state.facadeRows.length - 1];

    const align = (targetRow) => {
      const mesh = targetRow.group.children.find((child) => child.isMesh && child.userData?.facadeSheet);
      if (!mesh) return null;
      mesh.updateWorldMatrix(true, false);
      const cornerWorld = new THREE.Vector3().fromArray(targetRow.params.origin)
        .addScaledVector(new THREE.Vector3().fromArray(targetRow.params.axisX), 0.0025)
        .addScaledVector(new THREE.Vector3().fromArray(targetRow.params.axisZ), 0.13);
      const position = mesh.geometry.attributes.position;
      const world = new THREE.Vector3();
      let maxA = -Infinity;
      let maxB = -Infinity;
      let wingAPerp = 0;
      let wingBPerp = 0;
      for (let index = 0; index < position.count; index += 1) {
        world.fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld).sub(cornerWorld);
        const projA = world.dot(awayA);
        const projB = world.dot(awayB);
        maxA = Math.max(maxA, projA);
        maxB = Math.max(maxB, projB);
        if (projA > 0.08) wingAPerp = Math.max(wingAPerp, Math.abs(world.dot(normalA)));
        if (projB > 0.06) wingBPerp = Math.max(wingBPerp, Math.abs(world.dot(normalB)));
      }
      return { maxA, maxB, wingAPerp, wingBPerp };
    };

    const before = row ? {
      elementId: row.params.elementId,
      axisX: row.params.axisX,
      axisZ: row.params.axisZ,
      cornerBendAngle: row.params.cornerBendAngle,
      rowHeight: row.params.rowHeight,
      align: align(row),
    } : null;
    if (!row) return { before: null, after: null };
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    const restored = d.state.facadeRows[d.state.facadeRows.length - 1];
    const after = restored ? {
      elementId: restored.params.elementId,
      cornerBendAngle: restored.params.cornerBendAngle,
      rowHeight: restored.params.rowHeight,
      align: align(restored),
    } : null;
    return { awayB: awayB.toArray(), before, after, snapshotRow: snapshot.rows[0] };
  });

  expect(result.before).not.toBeNull();
  expect(result.before.elementId).toBe('profil-aussenecke');
  expect(result.before.axisX[0]).toBeCloseTo(result.awayB[0], 3);
  expect(result.before.axisX[2]).toBeCloseTo(result.awayB[2], 3);
  expect(result.before.cornerBendAngle).toBeCloseTo(Math.PI / 6, 3);
  expect(result.before.rowHeight).toBeCloseTo(3, 3);
  expect(result.before.align.maxA).toBeGreaterThan(0.125);
  expect(result.before.align.maxA).toBeLessThan(0.14);
  expect(result.before.align.maxB).toBeGreaterThan(0.098);
  expect(result.before.align.wingAPerp).toBeLessThan(0.01);
  expect(result.before.align.wingBPerp).toBeLessThan(0.01);
  expect(result.snapshotRow.cornerBendAngle).toBeCloseTo(Math.PI / 6, 3);
  expect(result.after).not.toBeNull();
  expect(result.after.elementId).toBe('profil-aussenecke');
  expect(result.after.cornerBendAngle).toBeCloseTo(Math.PI / 6, 3);
  expect(result.after.rowHeight).toBeCloseTo(3, 3);
  expect(result.after.align.maxA).toBeGreaterThan(0.125);
  expect(result.after.align.maxB).toBeGreaterThan(0.098);
  expect(result.after.align.wingAPerp).toBeLessThan(0.01);
  expect(result.after.align.wingBPerp).toBeLessThan(0.01);
});

test('Profil Außenecke measures the outer plane of a rotated wall sheet', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const angle = Math.PI / 6;
    const normal = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)).normalize();
    const axisX = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle)).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const origin = new THREE.Vector3(0, 0, 0);
    const geometry = new THREE.BoxGeometry(3, 3, 0.04);
    geometry.translate(1.5, 1.5, 0.02);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(axisX, up, normal));
    mesh.position.copy(origin);
    mesh.updateWorldMatrix(true, true);
    const sheet = {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3,
      topRight: 3,
      bottomY: 0,
      rowIndex: 0,
      mesh,
    };
    mesh.userData.facadeSheet = sheet;
    const group = new THREE.Group();
    group.add(mesh);
    const params = {
      elementId: 'wandtrapezblech',
      origin: origin.toArray(),
      axisX: axisX.toArray(),
      axisY: up.toArray(),
      axisZ: normal.toArray(),
      length: 3,
      width: 1,
      height: 3,
      bottomY: 0,
    };
    d.state.facadeRows.push({ group, params });
    const wall = d.captureFacadeCornerWall(sheet);
    return {
      front: wall?.front ?? null,
      expected: origin.dot(normal) + 0.04,
      normalAgrees: wall ? wall.normal.distanceTo(normal) < 1e-3 : false,
    };
  });

  expect(result.normalAgrees).toBe(true);
  expect(result.front).toBeCloseTo(result.expected, 3);
});

test('Profil Außenecke picks metal sheets instead of wood near a corner', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Profil Außenecke' }).click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeOuterCornerMode === true,
    null,
    { timeout: 15000 },
  );

  const setup = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) d.facadeGroup.remove(d.facadeGroup.children[0]);

    const makeSheetRow = (params, mesh, sheetData) => {
      const group = new THREE.Group();
      group.add(mesh);
      sheetData.mesh = mesh;
      mesh.userData.facadeSheet = sheetData;
      d.facadeGroup.add(group);
      const rowIndex = d.state.facadeRows.length;
      sheetData.rowIndex = rowIndex;
      d.state.facadeRows.push({ group, params });
    };

    const wallMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3, 3, 0.05),
      new THREE.MeshBasicMaterial({ color: 0x9ab }),
    );
    wallMesh.position.set(1.5, 1.5, 0);
    makeSheetRow({
      elementId: 'wandtrapezblech',
      origin: [0, 0, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      length: 3,
      width: 1,
      height: 3,
      bottomY: 0,
    }, wallMesh, {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3,
      topRight: 3,
      bottomY: 0,
    });

    const bshMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 3, 3),
      new THREE.MeshBasicMaterial({ color: 0x456 }),
    );
    bshMesh.position.set(0, 1.5, 1.5);
    makeSheetRow({
      kind: 'blende',
      elementId: 'bsh4',
      origin: [0, 0, 0],
      axisX: [0, 0, 1],
      axisY: [0, 1, 0],
      axisZ: [1, 0, 0],
      width: 1.1293,
      height: 1,
      rowHeight: 3,
      effectiveWidth: 1.0804,
      count: 1,
      length: 3,
      bottomY: 0,
      color: '#383e42',
    }, bshMesh, {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3,
      topRight: 3,
      bottomY: 0,
    });

    d.refreshFacadeSheets(false);

    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(6, 2.6, 6);
    d.controls.target.set(0.8, 1.5, 0.8);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);

    const forward = new THREE.Vector3();
    d.camera.getWorldDirection(forward);
    const blocker = new THREE.Mesh(
      new THREE.BoxGeometry(20, 20, 0.05),
      new THREE.MeshBasicMaterial({ color: 0x8b6b4a }),
    );
    blocker.position.copy(d.camera.position).addScaledVector(forward, 1);
    blocker.quaternion.copy(d.camera.quaternion);
    blocker.updateWorldMatrix(true, true);
    d.modelHolder.add(blocker);
    const blockerElement = {
      object: blocker,
      name: 'Holz',
      group: { label: 'Holz' },
      row: globalThis.document.createElement('div'),
    };
    d.state.unbatchedElements.push(blockerElement);
    d.state.elements.push(blockerElement);

    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const p = point.clone().project(d.camera);
      return {
        x: rect.left + (p.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-p.y * 0.5 + 0.5) * rect.height,
      };
    };
    const screenA = project(new THREE.Vector3(1.2, 1.5, 0.03));
    const screenB = project(new THREE.Vector3(0.03, 1.5, 1.2));
    const occludedPick = d.pickFacadeSheetAt(
      screenA.x,
      screenA.y,
      (sheet) => Boolean(d.captureFacadeCornerWall(sheet)),
    );
    return { screenA, screenB, occludedPick: occludedPick?.rowIndex ?? null };
  });

  expect(setup.occludedPick).toBeNull();

  await page.mouse.click(setup.screenA.x, setup.screenA.y);
  await page.waitForTimeout(350);
  const first = await page.evaluate(() => ({
    cornerStart: globalThis.__holzDebug.state.facadeCornerStart?.row?.params?.elementId || null,
  }));
  expect(first.cornerStart).toBe('wandtrapezblech');

  await page.mouse.click(setup.screenB.x, setup.screenB.y);
  await page.waitForTimeout(500);
  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const corner = d.state.facadeRows.find((row) => row.params?.elementId === 'profil-aussenecke');
    return {
      elementId: corner?.params?.elementId || null,
      rowHeight: corner?.params?.rowHeight ?? null,
    };
  });
  expect(result.elementId).toBe('profil-aussenecke');
  expect(result.rowHeight).toBeCloseTo(3, 2);
});

test('Profil Außenecke accepts a BSH4 row as a corner side', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  const card = page.locator('.facade-card').filter({ hasText: 'Profil Außenecke' });
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeOuterCornerMode === true,
    null,
    { timeout: 15000 },
  );

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const makeRow = (params, sheet, size, center) => {
      const group = new d.THREE.Group();
      const mesh = new d.THREE.Mesh(
        new d.THREE.BoxGeometry(size[0], size[1], size[2]),
        new d.THREE.MeshBasicMaterial(),
      );
      mesh.position.set(center[0], center[1], center[2]);
      mesh.userData.facadeSheet = sheet;
      group.add(mesh);
      d.state.facadeRows.push({ group, params });
      sheet.rowIndex = d.state.facadeRows.length - 1;
      return { group, mesh };
    };

    const bsh4 = makeRow({
      kind: 'blende',
      elementId: 'bsh4',
      origin: [0, 3.2, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, -1],
      width: 1.1293,
      height: 1,
      rowHeight: 0.44,
      effectiveWidth: 1.0804,
      count: 3,
      length: 3,
      bottomY: 3.2,
      color: '#383e42',
    }, {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3.64,
      topRight: 3.64,
      bottomY: 3.2,
    }, [3, 0.44, 0.01], [1.5, 3.42, 0]);
    makeRow({
      kind: 'blende',
      elementId: 'bsh1',
      origin: [0, 3.2, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, -1],
      width: 3.55,
      height: 0.1219,
      rowHeight: 0.1219,
      effectiveWidth: 3.43,
      count: 1,
      length: 3,
      bottomY: 3.2,
      strip: true,
      color: '#383e42',
    }, {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3.32,
      topRight: 3.32,
      bottomY: 3.2,
    }, [3, 0.1219, 0.01], [1.5, 3.26, 0]);

    const bsh4Sheet = bsh4.mesh.userData.facadeSheet;
    const bsh1Sheet = d.state.facadeRows[d.state.facadeRows.length - 1]
      .group.children[0].userData.facadeSheet;
    const bsh4Wall = d.captureFacadeCornerWall(bsh4Sheet);
    const bsh1Wall = d.captureFacadeCornerWall(bsh1Sheet);
    if (!bsh4Wall) return { bsh4Accepted: false, bsh1Accepted: Boolean(bsh1Wall) };

    const sideGroup = new d.THREE.Group();
    const sideMesh = new d.THREE.Mesh(
      new d.THREE.BufferGeometry(),
      new d.THREE.MeshBasicMaterial(),
    );
    sideMesh.userData.facadeSheet = {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3.6,
      topRight: 3.6,
      bottomY: 0,
    };
    sideGroup.add(sideMesh);
    const sideWall = {
      row: { group: sideGroup, params: {} },
      normal: new d.THREE.Vector3(1, 0, 0),
      tangent: new d.THREE.Vector3(0, 0, -1),
      origin: new d.THREE.Vector3(0, 0, 0),
      length: 3,
      box: new d.THREE.Box3(
        new d.THREE.Vector3(0, 0, 0),
        new d.THREE.Vector3(0, 3.6, 3),
      ),
      front: 0,
      center: new d.THREE.Vector3(0, 1.8, 1.5),
    };

    d.createFacadeOuterCornerRow(bsh4Wall, sideWall);
    const describe = (row) => {
      const box = new d.THREE.Box3().setFromObject(row.group);
      return {
        elementId: row.params.elementId,
        rowHeight: row.params.rowHeight,
        bottomY: row.params.bottomY,
        worldMinY: box.min.y,
        worldMaxY: box.max.y,
      };
    };
    const first = describe(d.state.facadeRows[d.state.facadeRows.length - 1]);
    d.createFacadeOuterCornerRow(sideWall, bsh4Wall);
    const second = describe(d.state.facadeRows[d.state.facadeRows.length - 1]);
    return {
      bsh4Accepted: true,
      bsh1Accepted: Boolean(bsh1Wall),
      first,
      second,
    };
  });

  expect(result.bsh4Accepted).toBe(true);
  expect(result.bsh1Accepted).toBe(false);
  for (const row of [result.first, result.second]) {
    expect(row.elementId).toBe('profil-aussenecke');
    expect(row.rowHeight).toBeCloseTo(3.64, 2);
    expect(row.bottomY).toBeCloseTo(0, 2);
    expect(row.worldMinY).toBeCloseTo(0, 2);
    expect(row.worldMaxY).toBeCloseTo(3.64, 2);
  }
});

test('Profil Außenecke pick skips a detail sheet in front of the wall', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const makeRow = (params, z) => {
      const group = new d.THREE.Group();
      const mesh = new d.THREE.Mesh(
        new d.THREE.BoxGeometry(2, 3, 0.02),
        new d.THREE.MeshBasicMaterial(),
      );
      mesh.position.set(0, 1.5, z);
      mesh.userData.facadeSheet = {
        leftOffset: 0,
        visibleWidth: 2,
        topLeft: 3,
        topRight: 3,
        bottomY: 0,
      };
      group.add(mesh);
      d.facadeGroup.add(group);
      d.state.facadeRows.push({ group, params });
    };

    makeRow({
      kind: 'blende',
      elementId: 'detail1-blende',
      detail: true,
      origin: [0, 0, 1],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      length: 2,
      width: 1,
      height: 3,
      bottomY: 0,
    }, 1);

    makeRow({
      elementId: 'wandtrapezblech',
      origin: [0, 0, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      length: 2,
      width: 1,
      height: 3,
      bottomY: 0,
    }, 0);

    d.refreshFacadeSheets(true);
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(0, 1.5, 8);
    d.controls.target.set(0, 1.5, 0);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const point = new d.THREE.Vector3(0, 1.5, 1).project(d.camera);
    const clientX = rect.left + (point.x * 0.5 + 0.5) * rect.width;
    const clientY = rect.top + (-point.y * 0.5 + 0.5) * rect.height;
    const plain = d.pickFacadeSheetAt(clientX, clientY);
    const accepted = d.pickFacadeSheetAt(
      clientX,
      clientY,
      (sheet) => Boolean(d.captureFacadeCornerWall(sheet)),
    );
    return {
      plain: plain ? d.state.facadeRows[plain.rowIndex]?.params?.elementId : null,
      accepted: accepted ? d.state.facadeRows[accepted.rowIndex]?.params?.elementId : null,
    };
  });

  expect(result.plain).toBe('detail1-blende');
  expect(result.accepted).toBe('wandtrapezblech');
});

test('Profil Außenecke accepts a BSH3 row as a corner side', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Profil Außenecke' }).click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeOuterCornerMode === true,
    null,
    { timeout: 15000 },
  );

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const makeRow = (params, sheet, size, center) => {
      const group = new d.THREE.Group();
      const mesh = new d.THREE.Mesh(
        new d.THREE.BoxGeometry(size[0], size[1], size[2]),
        new d.THREE.MeshBasicMaterial(),
      );
      mesh.position.set(center[0], center[1], center[2]);
      mesh.userData.facadeSheet = sheet;
      group.add(mesh);
      d.state.facadeRows.push({ group, params });
      sheet.rowIndex = d.state.facadeRows.length - 1;
      return { group, mesh };
    };

    const wall = makeRow({
      elementId: 'wandtrapezblech',
      origin: [0, 0, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, -1],
      length: 3,
      width: 1,
      height: 1,
      bottomY: 0,
    }, {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3.6,
      topRight: 3.6,
      bottomY: 0,
    }, [3, 3.6, 0.01], [1.5, 1.8, 0]);

    const bsh3 = makeRow({
      kind: 'blende',
      elementId: 'bsh3',
      origin: [0, 3.2, 0],
      axisX: [0, 0, 1],
      axisY: [0, 1, 0],
      axisZ: [1, 0, 0],
      width: 3.55,
      height: 0.13,
      rowHeight: 0.13,
      length: 3,
      bottomY: 3.2,
      color: '#383e42',
    }, {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3.33,
      topRight: 3.33,
      bottomY: 3.2,
    }, [0.01, 0.13, 3], [0, 3.265, 1.5]);

    const wallCap = d.captureFacadeCornerWall(wall.mesh.userData.facadeSheet);
    const bsh3Cap = d.captureFacadeCornerWall(bsh3.mesh.userData.facadeSheet);
    if (!wallCap || !bsh3Cap) return { wall: Boolean(wallCap), bsh3: Boolean(bsh3Cap) };

    d.createFacadeOuterCornerRow(wallCap, bsh3Cap);
    const row = d.state.facadeRows[d.state.facadeRows.length - 1];
    const box = new d.THREE.Box3().setFromObject(row.group);
    return {
      wall: true,
      bsh3: true,
      elementId: row.params.elementId,
      rowHeight: row.params.rowHeight,
      worldMinY: box.min.y,
      worldMaxY: box.max.y,
    };
  });

  expect(result.wall).toBe(true);
  expect(result.bsh3).toBe(true);
  expect(result.elementId).toBe('profil-aussenecke');
  expect(result.rowHeight).toBeCloseTo(3.6, 2);
  expect(result.worldMinY).toBeCloseTo(0, 2);
  expect(result.worldMaxY).toBeCloseTo(3.6, 2);
});

test('Profil Außenecke AUTO places a wall/BSH3 corner once', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await expect(page.locator('.facade-card')).toHaveCount(22);

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const makeRow = (params, sheet, size, center) => {
      const group = new d.THREE.Group();
      const mesh = new d.THREE.Mesh(
        new d.THREE.BoxGeometry(size[0], size[1], size[2]),
        new d.THREE.MeshBasicMaterial(),
      );
      mesh.position.set(center[0], center[1], center[2]);
      mesh.userData.facadeSheet = sheet;
      group.add(mesh);
      d.state.facadeRows.push({ group, params });
      sheet.rowIndex = d.state.facadeRows.length - 1;
    };

    makeRow({
      elementId: 'wandtrapezblech',
      origin: [0, 0, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, -1],
      length: 3,
      width: 1,
      height: 1,
      bottomY: 0,
    }, {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3.6,
      topRight: 3.6,
      bottomY: 0,
    }, [3, 3.6, 0.01], [1.5, 1.8, 0]);

    makeRow({
      kind: 'blende',
      elementId: 'bsh3',
      origin: [0, 3.2, 0],
      axisX: [0, 0, 1],
      axisY: [0, 1, 0],
      axisZ: [1, 0, 0],
      width: 3.55,
      height: 0.13,
      rowHeight: 0.13,
      length: 3,
      bottomY: 3.2,
      color: '#383e42',
    }, {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3.33,
      topRight: 3.33,
      bottomY: 3.2,
    }, [0.01, 0.13, 3], [0, 3.265, 1.5]);

    d.refreshFacadeSheets(true);
  });

  const card = page.locator('.facade-card').filter({ hasText: 'Profil Außenecke' });
  const auto = card.locator('.facade-auto-btn');
  await expect(auto).toHaveCount(1);
  await auto.click();
  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.facadeRows
      .filter((row) => row.params?.elementId === 'profil-aussenecke').length),
    { timeout: 15000 },
  ).toBe(1);

  const row = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const corner = d.state.facadeRows
      .find((item) => item.params?.elementId === 'profil-aussenecke');
    const box = new d.THREE.Box3().setFromObject(corner.group);
    return {
      rowHeight: corner.params.rowHeight,
      worldMinY: box.min.y,
      worldMaxY: box.max.y,
    };
  });
  expect(row.rowHeight).toBeCloseTo(3.6, 2);
  expect(row.worldMinY).toBeCloseTo(0, 2);
  expect(row.worldMaxY).toBeCloseTo(3.6, 2);

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(900);
  await page.locator('.facade-card').filter({ hasText: 'Profil Außenecke' })
    .locator('.facade-auto-btn').click();
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.facadeRows
    .filter((item) => item.params?.elementId === 'profil-aussenecke').length)).toBe(1);
});

test('Profil Außenecke AUTO places a wall/BSH4 corner once', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await expect(page.locator('.facade-card')).toHaveCount(22);

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const makeRow = (params, sheet, size, center) => {
      const group = new d.THREE.Group();
      const mesh = new d.THREE.Mesh(
        new d.THREE.BoxGeometry(size[0], size[1], size[2]),
        new d.THREE.MeshBasicMaterial(),
      );
      mesh.position.set(center[0], center[1], center[2]);
      mesh.userData.facadeSheet = sheet;
      group.add(mesh);
      d.state.facadeRows.push({ group, params });
      sheet.rowIndex = d.state.facadeRows.length - 1;
    };

    makeRow({
      elementId: 'wandtrapezblech',
      origin: [0, 0, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, -1],
      length: 3,
      width: 1,
      height: 1,
      bottomY: 0,
    }, {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3.6,
      topRight: 3.6,
      bottomY: 0,
    }, [3, 3.6, 0.01], [1.5, 1.8, 0]);

    makeRow({
      kind: 'blende',
      elementId: 'bsh4',
      origin: [0, 3.2, 0],
      axisX: [0, 0, 1],
      axisY: [0, 1, 0],
      axisZ: [1, 0, 0],
      width: 1.1293,
      height: 0.44,
      rowHeight: 0.44,
      length: 3,
      bottomY: 3.2,
      color: '#383e42',
    }, {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3.64,
      topRight: 3.64,
      bottomY: 3.2,
    }, [0.01, 0.44, 3], [0, 3.42, 1.5]);

    d.refreshFacadeSheets(true);
  });

  const card = page.locator('.facade-card').filter({ hasText: 'Profil Außenecke' });
  const auto = card.locator('.facade-auto-btn');
  await expect(auto).toHaveCount(1);
  await auto.click();
  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.facadeRows
      .filter((row) => row.params?.elementId === 'profil-aussenecke').length),
    { timeout: 15000 },
  ).toBe(1);

  const row = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const corner = d.state.facadeRows
      .find((item) => item.params?.elementId === 'profil-aussenecke');
    const box = new d.THREE.Box3().setFromObject(corner.group);
    return {
      rowHeight: corner.params.rowHeight,
      worldMinY: box.min.y,
      worldMaxY: box.max.y,
    };
  });
  expect(row.rowHeight).toBeCloseTo(3.64, 2);
  expect(row.worldMinY).toBeCloseTo(0, 2);
  expect(row.worldMaxY).toBeCloseTo(3.64, 2);

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(900);
  await page.locator('.facade-card').filter({ hasText: 'Profil Außenecke' })
    .locator('.facade-auto-btn').click();
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.facadeRows
    .filter((item) => item.params?.elementId === 'profil-aussenecke').length)).toBe(1);
});

test('Torblende Senkrecht AUTO covers every vertical Blende and rebuilds', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/three-boards.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'Torblende Senkrecht' });
  const auto = card.locator('.facade-auto-btn');
  await expect(auto).toHaveCount(1);

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const box = new d.THREE.Box3().setFromObject(d.modelHolder);
    const center = box.getCenter(new d.THREE.Vector3());
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(center.x, center.y, box.max.z + 5);
    d.controls.target.set(center.x, center.y, box.max.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
  });

  await auto.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeRows?.length === 3,
    null,
    { timeout: 20000 },
  );

  const first = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const boards = (d.state.facadeDetailTargets || [])
      .map((element) => {
        const box = new d.THREE.Box3().setFromObject(element.object);
        const size = box.getSize(new d.THREE.Vector3());
        return { box, size };
      })
      .filter(({ size }) => Math.abs(size.x - 0.55) < 0.03
        && Math.abs(size.z - 0.08) < 0.03
        && size.y > 2.5)
      .map(({ box }) => ({ min: box.min.toArray(), max: box.max.toArray() }));
    const rows = d.state.facadeRows.map((row) => {
      const box = new d.THREE.Box3().setFromObject(row.group);
      return {
        elementId: row.params.elementId,
        length: row.params.length,
        rowHeight: row.params.rowHeight,
        color: row.params.color,
        world: { min: box.min.toArray(), max: box.max.toArray() },
      };
    });
    return { boards, rows };
  });
  expect(first.boards).toHaveLength(3);
  expect(first.rows).toHaveLength(3);
  for (const row of first.rows) {
    expect(row.elementId).toBe('torblende-senkrecht');
    expect(row.length).toBeCloseTo(0.555, 3);
    expect(row.rowHeight).toBeCloseTo(3.01, 2);
    expect(row.color.toLowerCase()).toBe('#383e42');
    const board = first.boards.find((candidate) => (
      Math.abs(candidate.min[0] - row.world.min[0] - 0.0025) < 0.01
      && Math.abs(candidate.max[0] - row.world.max[0] + 0.0025) < 0.01
    ));
    expect(board).toBeTruthy();
    expect(row.world.min[1]).toBeCloseTo(board.min[1] - 0.01, 3);
    expect(row.world.max[1]).toBeCloseTo(board.max[1], 2);
    expect(row.world.min[2]).toBeCloseTo(board.min[2] + 0.002, 3);
    expect(row.world.max[2]).toBeCloseTo(board.max[2] + 0.002, 3);
  }

  // A second AUTO is a full recompute: it must replace the rows, not add more.
  await page.evaluate(() => globalThis.__holzDebug.autoPlaceTorblende());
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeRows?.length === 3,
    null,
    { timeout: 20000 },
  );
  const second = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      total: d.state.facadeRows.length,
      covers: d.state.facadeRows
        .filter((row) => row.params?.elementId === 'torblende-senkrecht').length,
    };
  });
  expect(second).toEqual({ total: 3, covers: 3 });
});

test('Torblende and Torblechkappe auto mirror the single-pitch high side', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await expect(page.locator('.facade-card')).toHaveCount(22);

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    // Shift the model centre far behind the board so the old centre fallback
    // would choose the inside of the high-side wall.
    const dummy = new d.THREE.Mesh(
      new d.THREE.BoxGeometry(1, 1, 1),
      new d.THREE.MeshBasicMaterial(),
    );
    dummy.position.set(0, 0, 20);
    dummy.visible = false;
    d.modelHolder.add(dummy);
    // Only the low eave row exists. The roof rises toward +Z, so +Z is the
    // outside of the high-side wall 8 m up-slope.
    d.state.facadeRows.push({
      group: new d.THREE.Group(),
      params: {
        elementId: 'trapezblech',
        kind: 'roof',
        origin: [0, 3, -8],
        axisX: [1, 0, 0],
        axisY: [0, 0.054, 0.999],
        axisZ: [0, 0.999, -0.054],
        length: 8,
      },
    });
    const bounds = new d.THREE.Box3().setFromObject(d.modelHolder);
    const center = bounds.getCenter(new d.THREE.Vector3());
    const elements = d.state.facadeElements || [];
    await d.autoPlaceTorblende(
      elements.find((item) => item.detailMode === 'torblende-senkrecht'),
    );
    await d.autoPlaceTorblechkappe(
      elements.find((item) => item.detailMode === 'torblechkappe'),
    );
    const board = (d.state.facadeDetailTargets || []).find((element) => {
      const box = new d.THREE.Box3().setFromObject(element.object);
      const size = box.getSize(new d.THREE.Vector3());
      return Math.abs(size.x - 0.55) < 0.03
        && Math.abs(size.z - 0.08) < 0.03
        && size.y > 2.5;
    });
    const boardBox = board ? new d.THREE.Box3().setFromObject(board.object) : null;
    const rows = d.state.facadeRows
      .filter((row) => row.params?.elementId === 'torblende-senkrecht'
        || row.params?.elementId === 'torblechkappe')
      .map((row) => {
        const box = new d.THREE.Box3().setFromObject(row.group);
        return {
          elementId: row.params.elementId,
          axisZ: row.params.axisZ,
          world: { min: box.min.toArray(), max: box.max.toArray() },
        };
      });
    return {
      modelCenterZ: center.z,
      board: boardBox
        ? { min: boardBox.min.toArray(), max: boardBox.max.toArray() }
        : null,
      rows,
    };
  });
  expect(result.board).not.toBeNull();
  expect(result.modelCenterZ).toBeGreaterThan(5);
  const cover = result.rows.find((row) => row.elementId === 'torblende-senkrecht');
  const cap = result.rows.find((row) => row.elementId === 'torblechkappe');
  expect(cover).toBeTruthy();
  expect(cap).toBeTruthy();
  expect(cover.axisZ[2]).toBeCloseTo(1, 3);
  expect(cover.world.min[2]).toBeCloseTo(result.board.min[2] + 0.002, 3);
  expect(cover.world.max[2]).toBeCloseTo(result.board.max[2] + 0.002, 3);
  expect(cap.axisZ[2]).toBeCloseTo(-1, 3);
  expect(cap.world.min[2]).toBeCloseTo(result.board.min[2] - 0.011, 3);
  expect(cap.world.max[2]).toBeCloseTo(result.board.min[2] + 0.001, 3);
});

test('BSH3 automatically caps the garage front side', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await page.locator('.facade-card').filter({ hasText: 'BSH3' }).first().click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeCapMode === true,
    null,
    { timeout: 15000 },
  );

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    // Existing wall rows define the garage front (+X). A board along Z must
    // receive its cap on that +X side, not on the camera side.
    const fakeGroup = new d.THREE.Group();
    d.state.facadeRows.push({
      group: fakeGroup,
      params: {
        origin: [0, 0, 0],
        axisX: [0, 0, 1],
        axisY: [0, 1, 0],
        axisZ: [1, 0, 0],
        width: 1,
        length: 10,
        bottomY: 0,
        color: '#c7d0da',
        offset: 0,
      },
    });
    const box = new d.THREE.Box3(
      new d.THREE.Vector3(0, 0, 0),
      new d.THREE.Vector3(0.12, 0.44, 4),
    );
    const hit = (z) => ({
      point: new d.THREE.Vector3(0.06, 0.44, z),
      normal: new d.THREE.Vector3(0, 1, 0),
      element: null,
      kind: 'surface',
      boardBox: box.clone(),
      topY: 0.44,
      longAxis: new d.THREE.Vector3(0, 0, 1),
    });
    d.createFacadeCapRow(hit(0.4), hit(3.6));
    const row = d.state.facadeRows[d.state.facadeRows.length - 1];
    const params = row.params;
    const piece = row.group.children.find((child) => child.userData.facadeSheet);
    const pieceBox = piece ? new d.THREE.Box3().setFromObject(piece) : null;
    const info = d.state.facadeGeometries?.bsh3 || null;
    return {
      front: d.facadeFrontNormal()?.toArray() || null,
      rows: d.state.facadeRows.length,
      elementId: params.elementId,
      cap: params.cap === true,
      axisZ: params.axisZ,
      origin: params.origin,
      bottomY: params.bottomY,
      anchorTop: info?.base?.anchorTop || false,
      geometryZ: info?.geometry?.boundingBox
        ? [info.geometry.boundingBox.min.z, info.geometry.boundingBox.max.z]
        : null,
      pieceMinX: pieceBox ? pieceBox.min.x : null,
      pieceMaxX: pieceBox ? pieceBox.max.x : null,
    };
  });

  expect(result.front[0]).toBeCloseTo(1, 2);
  expect(result.elementId).toBe('bsh3');
  expect(result.cap).toBe(true);
  expect(result.axisZ[0]).toBeCloseTo(1, 2);
  expect(result.axisZ[2]).toBeCloseTo(0, 2);
  expect(result.origin[0]).toBeCloseTo(0.121, 3);
  expect(result.origin[1]).toBeCloseTo(0.441, 3);
  expect(result.bottomY).toBeCloseTo(0.311, 3);
  expect(result.pieceMinX).toBeCloseTo(0.001, 3);
  expect(result.pieceMaxX).toBeCloseTo(0.141, 3);
});

test('facade groups hide whole element types, rows and individual sheets', async ({ page }) => {
  test.setTimeout(60000);
  await placeBlendeRowForHeight(page);

  await expect(page.locator('.facade-type-group')).toHaveCount(1);
  await expect(page.locator('.facade-elements-group')).toHaveCount(1);
  await expect(page.locator('.facade-type-group-name')).toHaveText('BSH4');

  await page.locator('.facade-elements-group-head').click();
  await expect(page.locator('.facade-sheet-row')).toHaveCount(7);

  await page.locator('.facade-sheet-row .facade-sheet-eye').first().click();
  const hiddenSheet = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const mesh = row.group.children.find((child) => (
      child.userData.facadeSheet?.index === 0 && !child.userData.facadeProxy
    ));
    return {
      hiddenSheets: row.params.hiddenSheets || [],
      meshVisible: mesh?.visible,
      hiddenRows: globalThis.document.querySelectorAll('.facade-sheet-row.is-hidden').length,
    };
  });
  expect(hiddenSheet.hiddenSheets).toEqual([0]);
  expect(hiddenSheet.meshVisible).toBe(false);
  expect(hiddenSheet.hiddenRows).toBe(1);

  await page.locator('.facade-elements-group-head .facade-row-eye').click();
  const hiddenRow = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    return {
      hidden: row.params.hidden === true,
      groupVisible: row.group.visible,
      typeHidden: globalThis.document.querySelectorAll('.facade-type-group.is-hidden').length,
    };
  });
  expect(hiddenRow.hidden).toBe(true);
  expect(hiddenRow.groupVisible).toBe(false);
  expect(hiddenRow.typeHidden).toBe(1);

  await page.locator('.facade-type-group-head .facade-type-eye').click();
  const shownType = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const mesh = row.group.children.find((child) => (
      child.userData.facadeSheet?.index === 0 && !child.userData.facadeProxy
    ));
    return {
      hidden: row.params.hidden === true,
      groupVisible: row.group.visible,
      sheetVisible: mesh?.visible,
    };
  });
  expect(shownType.hidden).toBe(false);
  expect(shownType.groupVisible).toBe(true);
  expect(shownType.sheetVisible).toBe(false);

  await page.locator('.facade-type-group-head .facade-type-eye').click();
  const hiddenType = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const snapshot = d.createFacadeSnapshot();
    return {
      hidden: row.params.hidden === true,
      groupVisible: row.group.visible,
      snapshotHidden: snapshot.rows[0].hidden === true,
      snapshotSheets: snapshot.rows[0].hiddenSheets || [],
    };
  });
  expect(hiddenType.hidden).toBe(true);
  expect(hiddenType.groupVisible).toBe(false);
  expect(hiddenType.snapshotHidden).toBe(true);
  expect(hiddenType.snapshotSheets).toEqual([0]);

  const restored = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    const row = d.state.facadeRows[0];
    const mesh = row.group.children.find((child) => (
      child.userData.facadeSheet?.index === 0 && !child.userData.facadeProxy
    ));
    return {
      hidden: row.params.hidden === true,
      hiddenSheets: row.params.hiddenSheets || [],
      groupVisible: row.group.visible,
      meshVisible: mesh?.visible,
    };
  });
  expect(restored.hidden).toBe(true);
  expect(restored.hiddenSheets).toEqual([0]);
  expect(restored.groupVisible).toBe(false);
  expect(restored.meshVisible).toBe(false);
});

test('BSH2 fits under the Blende with a 100 mm overlap', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'BSH2' });
  await expect(card).toHaveCount(1);
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeMode === true
      && globalThis.__holzDebug?.state?.facadeUnderMode === true,
    null,
    { timeout: 15000 },
  );

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const board = d.state.facadeBlendeTargets[0];
    const bounds = new d.THREE.Box3().setFromObject(board.object);
    const centerX = (bounds.min.x + bounds.max.x) / 2;
    const centerY = (bounds.min.y + bounds.max.y) / 2;
    const frontZ = bounds.max.z;
    d.camera.position.set(centerX, centerY, frontZ + 10);
    d.controls.target.set(centerX, centerY, frontZ);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      a: project(bounds.min.x + 1.2, bounds.min.y + 0.02, frontZ),
      b: project(bounds.max.x - 1.2, bounds.min.y + 0.02, frontZ),
      bottomY: bounds.min.y,
      backZ: bounds.min.z,
      frontZ,
    };
  });

  await page.mouse.click(screen.a.x, screen.a.y);
  await page.waitForTimeout(250);
  await page.mouse.click(screen.b.x, screen.b.y);
  await page.waitForTimeout(1000);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => {
        const sheet = child.userData.facadeSheet;
        const box = new d.THREE.Box3().setFromObject(child);
        return {
          left: Math.round(sheet.leftOffset * 1000) / 1000,
          visibleWidth: Math.round(sheet.visibleWidth * 1000) / 1000,
          minY: Math.round(box.min.y * 1000) / 1000,
          maxY: Math.round(box.max.y * 1000) / 1000,
          minZ: Math.round(box.min.z * 1000) / 1000,
          maxZ: Math.round(box.max.z * 1000) / 1000,
          clipPlanes: child.material.clippingPlanes?.length || 0,
        };
      })
      .sort((a, b) => a.left - b.left);
    return {
      kind: params.kind,
      elementId: params.elementId,
      cap: params.cap === true,
      strip: params.strip === true,
      width: params.width,
      height: params.height,
      rowHeight: params.rowHeight,
      effectiveWidth: params.effectiveWidth,
      count: params.count,
      length: params.length,
      bottomY: params.bottomY,
      offset: params.offset,
      under: params.under === true,
      origin: params.origin,
      axisZ: params.axisZ,
      color: params.color,
      sheets: d.state.facadeSheets.length,
      handles: d.state.facadeBlendeHandleRow,
      pieces,
    };
  });

  expect(result.kind).toBe('blende');
  expect(result.elementId).toBe('bsh2');
  expect(result.cap).toBe(true);
  expect(result.strip).toBe(true);
  expect(result.width).toBeCloseTo(3.55, 2);
  expect(result.height).toBeCloseTo(0.0191, 3);
  expect(result.rowHeight).toBeCloseTo(0.0191, 3);
  expect(result.effectiveWidth).toBeCloseTo(3.45, 2);
  expect(result.count).toBe(2);
  expect(result.length).toBeCloseTo(6.6, 1);
  expect(result.color).toBe('#383e42');
  expect(result.sheets).toBe(2);
  expect(result.handles).toBeNull();
  expect(result.axisZ[2]).toBeGreaterThan(0.98);
  expect(result.offset).toBeCloseTo(-0.022, 3);
  expect(result.under).toBe(true);
  expect(result.origin[1]).toBeCloseTo(screen.bottomY - 0.022, 3);
  expect(result.origin[2]).toBeCloseTo(screen.backZ + 0.009, 3);
  expect(result.bottomY).toBeCloseTo(screen.bottomY - 0.022 - 0.0191, 3);
  expect(result.pieces).toHaveLength(2);
  expect(result.pieces[0].left).toBeCloseTo(0, 2);
  expect(result.pieces[0].visibleWidth).toBeCloseTo(3.55, 2);
  expect(result.pieces[0].clipPlanes).toBe(0);
  expect(result.pieces[1].left).toBeCloseTo(3.45, 2);
  expect(result.pieces[1].visibleWidth).toBeCloseTo(result.length - result.pieces[1].left, 2);
  expect(result.pieces[1].clipPlanes).toBe(1);
  for (const piece of result.pieces) {
    expect(piece.minY).toBeCloseTo(screen.bottomY - 0.022 - 0.0191, 3);
    expect(piece.maxY).toBeCloseTo(screen.bottomY - 0.022, 3);
    expect(piece.minZ).toBeCloseTo(screen.backZ + 0.009, 3);
    expect(piece.maxZ).toBeCloseTo(screen.backZ + 0.1508, 3);
  }

  await page.locator('.facade-elements-group-head').last().click();
  await page.waitForTimeout(200);
  const lengths = await page.locator('.facade-sheet-length').allTextContents();
  expect(lengths).toHaveLength(2);
  expect(lengths[0]).toContain('3,55');
  expect(lengths[1]).toContain('3,1');
  const offsetInput = page.locator('.facade-setting-row input[type="number"]').last();
  await expect(offsetInput).toHaveValue('-22');
  const labels = await page.evaluate(() => (
    [...globalThis.document.querySelectorAll('.facade-setting-label')].map((el) => el.textContent)
  ));
  expect(labels).toContain('Offset from the board bottom');

  const restored = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    const params = d.state.facadeRows[0]?.params || {};
    return {
      rows: d.state.facadeRows.length,
      sheets: d.state.facadeSheets.length,
      cap: params.cap === true,
      elementId: params.elementId,
      rowHeight: params.rowHeight,
      offset: params.offset,
      under: params.under === true,
      originY: params.origin?.[1],
      originZ: params.origin?.[2],
    };
  });
  expect(restored.rows).toBe(1);
  expect(restored.sheets).toBe(2);
  expect(restored.cap).toBe(true);
  expect(restored.elementId).toBe('bsh2');
  expect(restored.rowHeight).toBeCloseTo(0.0191, 3);
  expect(restored.offset).toBeCloseTo(-0.022, 3);
  expect(restored.under).toBe(true);
  expect(restored.originY).toBeCloseTo(screen.bottomY - 0.022, 3);
  expect(restored.originZ).toBeCloseTo(screen.backZ + 0.009, 3);
});

test('Detail 1 wraps a vertical board and spans a face', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const frameCard = page.locator('.facade-card').filter({ hasText: 'Detail 1 — Blende' });
  await expect(frameCard).toHaveCount(1);
  await frameCard.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeMode === true
      && globalThis.__holzDebug?.state?.facadeDetailFrameMode === true,
    null,
    { timeout: 15000 },
  );

  const frameScreen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const board = d.state.facadeDetailTargets[0];
    const bounds = new d.THREE.Box3().setFromObject(board.object);
    const centerX = (bounds.min.x + bounds.max.x) / 2;
    const centerY = (bounds.min.y + bounds.max.y) / 2;
    const frontZ = bounds.max.z;
    d.camera.position.set(centerX, centerY, frontZ + 10);
    d.controls.target.set(centerX, centerY, frontZ);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const point = new d.THREE.Vector3(centerX, centerY, frontZ).project(d.camera);
    return {
      x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      bounds: {
        min: [bounds.min.x, bounds.min.y, bounds.min.z],
        max: [bounds.max.x, bounds.max.y, bounds.max.z],
      },
    };
  });

  await page.mouse.click(frameScreen.x, frameScreen.y);
  await page.waitForTimeout(1200);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(3);

  const frameResult = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const round = (value) => Math.round(value * 1000) / 1000;
    return d.state.facadeRows.map((row) => {
      const params = row.params;
      const pieces = row.group.children
        .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
        .map((child) => {
          const box = new d.THREE.Box3().setFromObject(child);
          return {
            left: round(child.userData.facadeSheet.leftOffset),
            visibleWidth: round(child.userData.facadeSheet.visibleWidth),
            min: [round(box.min.x), round(box.min.y), round(box.min.z)],
            max: [round(box.max.x), round(box.max.y), round(box.max.z)],
            clipPlanes: child.material.clippingPlanes?.length || 0,
          };
        });
      return {
        elementId: params.elementId,
        origin: params.origin.map(round),
        axisX: params.axisX.map(round),
        axisY: params.axisY.map(round),
        axisZ: params.axisZ.map(round),
        length: round(params.length),
        count: params.count,
        width: params.width,
        height: round(params.height),
        rowHeight: round(params.rowHeight),
        pieces,
      };
    });
  });

  expect(frameResult).toHaveLength(3);
  const [top, left, right] = frameResult;
  const expectAxis = (actual, expected) => {
    expect(actual).toHaveLength(3);
    actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index], 5));
  };
  const minX = frameScreen.bounds.min[0];
  const maxX = frameScreen.bounds.max[0];
  const maxZ = frameScreen.bounds.max[2];
  expect(top.elementId).toBe('detail1-blende');
  expect(top.origin[0]).toBeCloseTo(minX, 3);
  expect(top.origin[1]).toBeCloseTo(2.929, 3);
  expect(top.origin[2]).toBeCloseTo(maxZ, 3);
  expectAxis(top.axisX, [1, 0, 0]);
  expectAxis(top.axisY, [0, 1, 0]);
  expectAxis(top.axisZ, [0, 0, 1]);
  expect(top.length).toBeCloseTo(0.55, 3);
  expect(top.count).toBe(1);
  expect(top.pieces).toHaveLength(1);
  expect(top.pieces[0].visibleWidth).toBeCloseTo(0.55, 3);
  expect(top.pieces[0].clipPlanes).toBe(0);
  const topRunEnd = top.origin[0]
    + (top.pieces[0].left + top.pieces[0].visibleWidth) * top.axisX[0];
  expect(topRunEnd).toBeCloseTo(maxX, 3);
  expect(top.pieces[0].min[1]).toBeCloseTo(2.929, 3);
  expect(top.pieces[0].max[1]).toBeCloseTo(3, 3);
  expect(top.pieces[0].min[2]).toBeCloseTo(maxZ, 3);
  expect(top.pieces[0].max[2]).toBeCloseTo(maxZ + 0.007, 2);

  expect(left.elementId).toBe('detail1-blende');
  expect(left.origin[0]).toBeCloseTo(minX, 3);
  expect(left.origin[1]).toBeCloseTo(-0.01, 3);
  expect(left.origin[2]).toBeCloseTo(maxZ - 0.009, 3);
  expectAxis(left.axisX, [0, 1, 0]);
  expectAxis(left.axisY, [0, 0, -1]);
  expectAxis(left.axisZ, [-1, 0, 0]);
  expect(left.length).toBeCloseTo(3.01, 3);
  expect(left.count).toBe(1);
  expect(left.pieces).toHaveLength(1);
  const leftLast = left.pieces[left.pieces.length - 1];
  const leftRunEnd = left.origin[1] + (leftLast.left + leftLast.visibleWidth) * left.axisX[1];
  expect(leftRunEnd).toBeCloseTo(3, 3);
  expect(leftLast.visibleWidth).toBeCloseTo(3.01, 3);
  expect(leftLast.clipPlanes).toBe(0);

  expect(right.elementId).toBe('detail1-blende');
  expect(right.origin[0]).toBeCloseTo(maxX, 3);
  expect(right.origin[1]).toBeCloseTo(3, 3);
  expect(right.origin[2]).toBeCloseTo(maxZ - 0.009, 3);
  expectAxis(right.axisX, [0, -1, 0]);
  expectAxis(right.axisY, [0, 0, -1]);
  expectAxis(right.axisZ, [1, 0, 0]);
  expect(right.length).toBeCloseTo(3.01, 3);
  expect(right.count).toBe(1);
  const rightLast = right.pieces[right.pieces.length - 1];
  const rightRunEnd = right.origin[1] + (rightLast.left + rightLast.visibleWidth) * right.axisX[1];
  expect(rightRunEnd).toBeCloseTo(-0.01, 3);
  expect(rightLast.visibleWidth).toBeCloseTo(3.01, 3);
  expect(rightLast.clipPlanes).toBe(0);

  // A second click on the same board must not add another Detail 1 frame.
  await page.mouse.click(frameScreen.x, frameScreen.y);
  await page.waitForTimeout(600);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(3);

  const frameRestored = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    return {
      rows: d.state.facadeRows.length,
      sheets: d.state.facadeSheets.length,
      elements: d.state.facadeRows.map((row) => row.params.elementId),
    };
  });
  expect(frameRestored.rows).toBe(3);
  expect(frameRestored.sheets).toBe(3);
  expect(frameRestored.elements.filter((id) => id === 'detail1-blende')).toHaveLength(3);
  await page.evaluate(() => globalThis.__holzDebug.clearFacadeRows());

  });

test('Detail 1 spans between two vertical Blendes on the horizontal underside', async ({ page }) => {
  test.setTimeout(90000);
  const expectAxis = (actual, expected) => {
    expect(actual).toHaveLength(3);
    actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index], 5));
  };
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/three-boards.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await page.locator('.facade-card').filter({ hasText: 'Detail 1 — Протяжка' }).click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeDetailRunMode === true,
    null,
    { timeout: 15000 },
  );
  await page.waitForTimeout(800);

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const round = (value) => Math.round(value * 1000) / 1000;
    const boards = [];
    for (const element of d.state.facadeDetailTargets || []) {
      const box = new d.THREE.Box3().setFromObject(element.object);
      if (box.isEmpty()) continue;
      const size = box.getSize(new d.THREE.Vector3());
      if (Math.abs(size.x - 0.55) > 0.03 || Math.abs(size.z - 0.08) > 0.03) continue;
      if (size.y < 2.5) continue;
      boards.push({ element, box });
    }
    boards.sort((a, b) => a.box.min.x - b.box.min.x);
    const left = boards[0];
    const middle = boards[1];
    const centerY = (left.box.min.y + left.box.max.y) / 2;
    const frontZ = left.box.max.z;
    const centerX = (left.box.min.x + middle.box.max.x) / 2;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(centerX, centerY, frontZ + 10);
    d.controls.target.set(centerX, centerY, frontZ);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      a: project(left.box.max.x, centerY, frontZ),
      b: project(middle.box.min.x, centerY, frontZ),
      leftMaxX: round(left.box.max.x),
      middleMinX: round(middle.box.min.x),
      frontZ: round(frontZ),
      topY: round(left.box.max.y),
    };
  });

  await page.mouse.click(screen.a.x, screen.a.y);
  await page.waitForTimeout(300);
  await page.mouse.click(screen.b.x, screen.b.y);
  await page.waitForTimeout(1200);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const span = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const round = (value) => Math.round(value * 1000) / 1000;
    const row = d.state.facadeRows[0];
    const params = row.params;
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => ({
        visibleWidth: round(child.userData.facadeSheet.visibleWidth),
        clipPlanes: child.material.clippingPlanes?.length || 0,
      }));
    return {
      elementId: params.elementId,
      origin: params.origin.map(round),
      axisX: params.axisX.map(round),
      axisY: params.axisY.map(round),
      axisZ: params.axisZ.map(round),
      length: round(params.length),
      pieces,
    };
  });

  const expectedLength = screen.middleMinX - screen.leftMaxX;
  expect(span.elementId).toBe('detail1-span');
  expect(span.origin[0]).toBeCloseTo(screen.middleMinX, 3);
  expect(span.origin[1]).toBeCloseTo(screen.topY, 3);
  expect(span.origin[2]).toBeCloseTo(screen.frontZ - 0.049, 3);
  expectAxis(span.axisX, [-1, 0, 0]);
  expectAxis(span.axisY, [0, 0, -1]);
  expectAxis(span.axisZ, [0, -1, 0]);
  expect(span.length).toBeCloseTo(expectedLength, 3);
  expect(span.pieces).toHaveLength(1);
  expect(span.pieces[0].visibleWidth).toBeCloseTo(expectedLength, 3);
  expect(span.pieces[0].clipPlanes).toBe(0);

  // Repeating the same two-board span must not add a second row.
  await page.mouse.click(screen.a.x, screen.a.y);
  await page.waitForTimeout(300);
  await page.mouse.click(screen.b.x, screen.b.y);
  await page.waitForTimeout(600);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);
});

test('Detail 1 fills every gap between the outer vertical Blendes', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/three-boards.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await page.locator('.facade-card').filter({ hasText: 'Detail 1 — Протяжка' }).click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeDetailRunMode === true,
    null,
    { timeout: 15000 },
  );
  await page.waitForTimeout(800);

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const round = (value) => Math.round(value * 1000) / 1000;
    const boards = [];
    for (const element of d.state.facadeDetailTargets || []) {
      const box = new d.THREE.Box3().setFromObject(element.object);
      if (box.isEmpty()) continue;
      const size = box.getSize(new d.THREE.Vector3());
      if (Math.abs(size.x - 0.55) > 0.03 || Math.abs(size.z - 0.08) > 0.03) continue;
      if (size.y < 2.5) continue;
      boards.push({ element, box });
    }
    boards.sort((a, b) => a.box.min.x - b.box.min.x);
    const left = boards[0];
    const middle = boards[1];
    const right = boards[2];
    const centerY = (left.box.min.y + left.box.max.y) / 2;
    const frontZ = left.box.max.z;
    const centerX = (left.box.min.x + right.box.max.x) / 2;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(centerX, centerY, frontZ + 10);
    d.controls.target.set(centerX, centerY, frontZ);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      leftCenter: project((left.box.min.x + left.box.max.x) / 2, centerY, frontZ),
      rightCenter: project((right.box.min.x + right.box.max.x) / 2, centerY, frontZ),
      firstGap: round(middle.box.min.x - left.box.max.x),
      secondGap: round(right.box.min.x - middle.box.max.x),
      middleMinX: round(middle.box.min.x),
      rightMinX: round(right.box.min.x),
      topY: round(left.box.max.y),
      frontZ: round(frontZ),
    };
  });

  await page.mouse.click(screen.leftCenter.x, screen.leftCenter.y);
  await page.waitForTimeout(300);
  await page.mouse.click(screen.rightCenter.x, screen.rightCenter.y);
  await page.waitForTimeout(1200);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(2);

  const spans = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const round = (value) => Math.round(value * 1000) / 1000;
    return d.state.facadeRows.map((row) => ({
      elementId: row.params.elementId,
      origin: row.params.origin.map(round),
      axisX: row.params.axisX.map((value) => round(value) || 0),
      length: round(row.params.length),
      pieces: row.group.children
        .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
        .length,
    })).sort((a, b) => a.origin[0] - b.origin[0]);
  });

  expect(spans).toHaveLength(2);
  expect(spans[0].elementId).toBe('detail1-span');
  expect(spans[0].origin[0]).toBeCloseTo(screen.middleMinX, 3);
  expect(spans[0].origin[1]).toBeCloseTo(screen.topY, 3);
  expect(spans[0].axisX).toEqual([-1, 0, 0]);
  expect(spans[0].length).toBeCloseTo(screen.firstGap, 3);
  expect(spans[0].pieces).toBe(1);
  expect(spans[1].origin[0]).toBeCloseTo(screen.rightMinX, 3);
  expect(spans[1].length).toBeCloseTo(screen.secondGap, 3);
  expect(spans[1].pieces).toBe(1);

  // Repeating the same outer boards must not add duplicate spans.
  await page.mouse.click(screen.leftCenter.x, screen.leftCenter.y);
  await page.waitForTimeout(300);
  await page.mouse.click(screen.rightCenter.x, screen.rightCenter.y);
  await page.waitForTimeout(600);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(2);

  // The outermost boards may be picked in either order.
  await page.evaluate(() => globalThis.__holzDebug.clearFacadeRows());
  await page.mouse.click(screen.rightCenter.x, screen.rightCenter.y);
  await page.waitForTimeout(300);
  await page.mouse.click(screen.leftCenter.x, screen.leftCenter.y);
  await page.waitForTimeout(1200);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(2);
});

test('Detail 1 auto places frames on every Blende and spans every opening', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/three-boards.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  const layout = await page.evaluate(() => {
    const card = [...globalThis.document.querySelectorAll('.facade-card')]
      .find((node) => node.textContent.includes('Detail 1 — Протяжка'));
    const preview = card.querySelector('.facade-card-preview').getBoundingClientRect();
    const auto = card.querySelector('.facade-auto-btn').getBoundingClientRect();
    return {
      previewBottom: preview.bottom,
      autoTop: auto.top,
      autoHeight: auto.height,
      autoWidth: auto.width,
    };
  });
  expect(layout.autoTop).toBeGreaterThanOrEqual(layout.previewBottom - 1);
  expect(layout.autoHeight).toBeLessThan(24);
  expect(layout.autoWidth).toBeLessThan(70);

  const spanCard = page.locator('.facade-card').filter({ hasText: 'Detail 1 — Протяжка' });
  await spanCard.locator('.facade-auto-btn').click();
  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length),
    { timeout: 15000 },
  ).toBe(9);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const round = (value) => Math.round(value * 1000) / 1000;
    const rows = d.state.facadeRows.map((row) => ({
      elementId: row.params.elementId,
      detail: row.params.detail === true,
      stretch: row.params.stretch === true,
      length: round(row.params.length || 0),
      sheets: row.group.children
        .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
        .length,
    }));
    const type = [...globalThis.document.querySelectorAll('.facade-type-group')]
      .find((el) => el.querySelector('.facade-type-group-name')?.textContent.trim() === 'Detail 1');
    const groups = type ? [...type.querySelectorAll('.facade-elements-group')].map((el) => ({
      name: el.querySelector('.facade-elements-group-name')?.textContent.trim(),
      length: el.querySelector('.facade-sheet-length')?.textContent.trim(),
      count: el.querySelector('.facade-elements-group-count')?.textContent.trim(),
      items: [...el.querySelectorAll('.facade-sheet-item .facade-sheet-length')]
        .map((node) => node.textContent.trim()),
    })) : [];
    return {
      rows,
      detailGeometry: {
        frame: d.state.facadeGeometries?.['detail1-blende']?.base?.height || 0,
        span: d.state.facadeGeometries?.['detail1-span']?.base?.height || 0,
      },
      typeName: type?.querySelector('.facade-type-group-name')?.textContent.trim() || null,
      typeCount: type?.querySelector('.facade-type-group-count')?.textContent.trim() || null,
      groups,
    };
  });

  const frames = result.rows.filter((row) => row.elementId === 'detail1-blende');
  const spans = result.rows.filter((row) => row.elementId === 'detail1-span');
  expect(frames).toHaveLength(7);
  expect(spans).toHaveLength(2);
  expect(result.detailGeometry.frame).toBeCloseTo(0.071, 2);
  expect(result.detailGeometry.span).toBeCloseTo(0.071, 2);
  expect(result.rows.every((row) => row.detail)).toBe(true);
  expect(frames.every((row) => row.sheets >= 1)).toBe(true);
  expect(spans.every((row) => row.stretch === true)).toBe(true);
  expect(spans.every((row) => Math.abs(row.length - 0.275) < 0.002)).toBe(true);

  expect(result.typeName).toBe('Detail 1');
  expect(result.typeCount).toBe('9');
  expect(result.groups).toHaveLength(3);
  const groups = [...result.groups].sort((a, b) => Number(a.count) - Number(b.count));
  expect(groups.map((group) => group.name)).toEqual(['Detail 1', 'Detail 1', 'Detail 1']);
  expect(groups.map((group) => group.count)).toEqual(['2', '3', '4']);
  expect(groups[0].length).toContain('0,275');
  expect(groups[1].length).toContain('0,55');
  expect(groups[2].length).toContain('3,01');
  expect(groups[0].items).toHaveLength(2);
  expect(groups[0].items.every((item) => item.includes('0,275'))).toBe(true);

  // Selecting a Detail 1 in 3D must expand its length group and reveal it.
  const selected = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const sheet = d.state.facadeSheets.find((item) => item.row?.params?.detail === true);
    d.selectFacadeSheet(sheet);
    const node = globalThis.document.querySelector('.facade-sheet-item.is-selected');
    const group = node?.closest('.facade-elements-group');
    const type = node?.closest('.facade-type-group');
    return {
      found: Boolean(node),
      groupCollapsed: group?.classList.contains('collapsed') ?? null,
      typeCollapsed: type?.classList.contains('collapsed') ?? null,
    };
  });
  expect(selected.found).toBe(true);
  expect(selected.groupCollapsed).toBe(false);
  expect(selected.typeCollapsed).toBe(false);

  // A second auto pass must not duplicate anything.
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1000);
  await page.locator('.facade-card').filter({ hasText: 'Detail 1 — Протяжка' })
    .locator('.facade-auto-btn').click();
  await page.waitForTimeout(1000);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length))
    .toBe(9);
});

async function placeDetailRunForOpenBoards(page, fixture) {
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles(fixture);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await page.locator('.facade-card').filter({ hasText: 'Detail 1 — Протяжка' }).click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeDetailRunMode === true,
    null,
    { timeout: 15000 },
  );
  await page.waitForTimeout(800);

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const boards = [];
    for (const element of d.state.facadeDetailTargets || []) {
      const box = new d.THREE.Box3().setFromObject(element.object);
      if (box.isEmpty()) continue;
      const size = box.getSize(new d.THREE.Vector3());
      if (size.y < 2.5) continue;
      if (size.x < 0.3 || size.z > 0.12) continue;
      boards.push({ element, box });
    }
    boards.sort((a, b) => a.box.min.x - b.box.min.x);
    const left = boards[0];
    const right = boards[boards.length - 1];
    const centerY = (left.box.min.y + left.box.max.y) / 2;
    const frontZ = left.box.max.z;
    const centerX = (left.box.min.x + right.box.max.x) / 2;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(centerX, centerY, frontZ + 10);
    d.controls.target.set(centerX, centerY, frontZ);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      left: project(left.box.max.x, centerY, frontZ),
      right: project(right.box.min.x, centerY, frontZ),
    };
  });

  await page.mouse.click(screen.left.x, screen.left.y);
  await page.waitForTimeout(300);
  await page.mouse.click(screen.right.x, screen.right.y);
  await page.waitForTimeout(1200);

  return page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const round = (value) => Math.round(value * 1000) / 1000;
    return d.state.facadeRows.map((row) => {
      const pieces = row.group.children.filter(
        (child) => child.userData.facadeSheet && !child.userData.facadeProxy,
      );
      const first = pieces[0];
      let geometryWidth = 0;
      if (first?.geometry) {
        first.geometry.computeBoundingBox();
        const box = first.geometry.boundingBox;
        geometryWidth = box.max.x - box.min.x;
      }
      return {
        elementId: row.params.elementId,
        origin: row.params.origin.map(round),
        length: round(row.params.length),
        stretch: row.params.stretch === true,
        pieces: pieces.length,
        visibleWidth: first?.userData.facadeSheet?.visibleWidth || 0,
        geometryWidth: round(geometryWidth),
      };
    });
  });
}

test('Detail 1 auto follows the nearest wall row side', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/three-boards.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);

  const frames = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    // The saved wall row defines the local outside as -Z, even though the
    // camera/model-center fallback would pick +Z.
    d.state.facadeRows.push({
      group: new d.THREE.Group(),
      params: {
        elementId: 'wandtrapezblech',
        kind: 'wall',
        origin: [0, 3, 0],
        axisX: [1, 0, 0],
        axisY: [0, 1, 0],
        axisZ: [0, 0, -1],
        length: 2,
      },
    });
    const span = (d.state.facadeElements || [])
      .find((item) => item.id === 'detail1-span');
    await d.autoPlaceDetail1(span);
    return d.state.facadeRows
      .filter((row) => row.params?.elementId === 'detail1-blende')
      .map((row) => row.params.axisZ);
  });
  const topFrames = frames.filter((axisZ) => Math.abs(axisZ[2]) > 0.9);
  expect(topFrames.length).toBeGreaterThan(0);
  for (const axisZ of topFrames) {
    expect(axisZ[2]).toBeCloseTo(-1, 2);
  }
});

test('Detail 1 stretches one piece across a wide opening', async ({ page }) => {
  test.setTimeout(90000);
  const rows = await placeDetailRunForOpenBoards(
    page,
    'tests/fixtures/detail/wide-gap.obj',
  );

  expect(rows).toHaveLength(1);
  expect(rows[0].elementId).toBe('detail1-span');
  expect(rows[0].length).toBeCloseTo(2.9, 2);
  expect(rows[0].stretch).toBe(true);
  expect(rows[0].pieces).toBe(1);
  expect(rows[0].visibleWidth).toBeCloseTo(2.9, 2);
  expect(rows[0].geometryWidth).toBeCloseTo(2.9, 2);
});

test('Detail 1 falls back to the board top without a horizontal Blende', async ({ page }) => {
  test.setTimeout(90000);
  const rows = await placeDetailRunForOpenBoards(
    page,
    'tests/fixtures/detail/no-horizontal.obj',
  );

  expect(rows).toHaveLength(1);
  expect(rows[0].length).toBeCloseTo(2.9, 2);
  expect(rows[0].origin[1]).toBeCloseTo(3.0, 2);
  expect(rows[0].pieces).toBe(1);
});

test('Detail 1 finds a low horizontal Blende above the boards', async ({ page }) => {
  test.setTimeout(90000);
  const rows = await placeDetailRunForOpenBoards(
    page,
    'tests/fixtures/detail/low-horizontal.obj',
  );

  expect(rows).toHaveLength(1);
  expect(rows[0].origin[1]).toBeCloseTo(3.1, 2);
  expect(rows[0].length).toBeCloseTo(2.9, 2);
  expect(rows[0].pieces).toBe(1);
});

test('Detail 1 allows the other side and a Blende frame on a shared board', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/three-boards.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await page.locator('.facade-card').filter({ hasText: 'Detail 1 — Протяжка' }).click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeDetailRunMode === true,
    null,
    { timeout: 15000 },
  );
  await page.waitForTimeout(800);

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const boards = [];
    for (const element of d.state.facadeDetailTargets || []) {
      const box = new d.THREE.Box3().setFromObject(element.object);
      if (box.isEmpty()) continue;
      const size = box.getSize(new d.THREE.Vector3());
      if (Math.abs(size.x - 0.55) > 0.03 || Math.abs(size.z - 0.08) > 0.03) continue;
      if (size.y < 2.5) continue;
      boards.push({ element, box });
    }
    boards.sort((a, b) => a.box.min.x - b.box.min.x);
    const [left, middle, right] = boards;
    const centerY = (left.box.min.y + left.box.max.y) / 2;
    const frontZ = left.box.max.z;
    const centerX = (left.box.min.x + right.box.max.x) / 2;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(centerX, centerY, frontZ + 10);
    d.controls.target.set(centerX, centerY, frontZ);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      leftMiddleA: project(left.box.max.x, centerY, frontZ),
      leftMiddleB: project(middle.box.min.x, centerY, frontZ),
      middleRightA: project(middle.box.max.x - 0.02, centerY, frontZ),
      middleRightB: project(right.box.min.x + 0.02, centerY, frontZ),
      middleCenter: project(
        (middle.box.min.x + middle.box.max.x) / 2,
        centerY,
        frontZ,
      ),
    };
  });

  await page.mouse.click(screen.leftMiddleA.x, screen.leftMiddleA.y);
  await page.waitForTimeout(300);
  await page.mouse.click(screen.leftMiddleB.x, screen.leftMiddleB.y);
  await page.waitForTimeout(900);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  // The same shared board gets a second span on its other side.
  await page.mouse.click(screen.middleRightA.x, screen.middleRightA.y);
  await page.waitForTimeout(300);
  await page.mouse.click(screen.middleRightB.x, screen.middleRightB.y);
  await page.waitForTimeout(900);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(2);

  // And the Blende frame mode is still available on that shared board.
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1000);
  await page.locator('.facade-card').filter({ hasText: 'Detail 1 — Blende' }).click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeDetailFrameMode === true,
    null,
    { timeout: 15000 },
  );
  await page.waitForTimeout(800);
  await page.mouse.click(screen.middleCenter.x, screen.middleCenter.y);
  await page.waitForTimeout(1200);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(5);

  // A second frame on the same board is still blocked.
  await page.mouse.click(screen.middleCenter.x, screen.middleCenter.y);
  await page.waitForTimeout(600);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(5);
});

test('Detail 1 skips the outer side on garage edge boards', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/three-boards.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  await page.locator('.facade-card').filter({ hasText: 'Detail 1 — Blende' }).click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeDetailFrameMode === true,
    null,
    { timeout: 15000 },
  );
  await page.waitForTimeout(800);

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const boards = [];
    for (const element of d.state.facadeDetailTargets || []) {
      const box = new d.THREE.Box3().setFromObject(element.object);
      if (box.isEmpty()) continue;
      const size = box.getSize(new d.THREE.Vector3());
      if (Math.abs(size.x - 0.55) > 0.03 || Math.abs(size.z - 0.08) > 0.03) continue;
      if (size.y < 2.5) continue;
      boards.push({ element, box });
    }
    boards.sort((a, b) => a.box.min.x - b.box.min.x);
    const bounds = new d.THREE.Box3();
    for (const board of boards) bounds.union(board.box);
    const center = bounds.getCenter(new d.THREE.Vector3());
    d.camera.position.set(center.x, center.y, bounds.max.z + 10);
    d.controls.target.set(center.x, center.y, bounds.max.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    return {
      count: boards.length,
      points: boards.map(({ box }) => {
        const boardCenter = box.getCenter(new d.THREE.Vector3());
        const point = new d.THREE.Vector3(boardCenter.x, boardCenter.y, box.max.z).project(d.camera);
        return {
          x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
          y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
        };
      }),
    };
  });
  expect(screen.count).toBe(3);

  const placeBoard = async (index) => {
    const before = await page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length);
    await page.mouse.click(screen.points[index].x, screen.points[index].y);
    await page.waitForTimeout(1000);
    return page.evaluate((start) => {
      const d = globalThis.__holzDebug;
      const round = (value) => Math.round(value * 1000) / 1000;
      return d.state.facadeRows.slice(start).map((row) => {
        const params = row.params;
        return {
          origin: params.origin.map(round),
          axisX: params.axisX.map(round),
          axisY: params.axisY.map(round),
          axisZ: params.axisZ.map(round),
          length: round(params.length),
        };
      });
    }, before);
  };

  const isTop = (row) => Math.abs(row.axisZ[0]) < 0.01
    && Math.abs(row.axisZ[1]) < 0.01
    && Math.abs(row.axisZ[2] - 1) < 0.01;
  const isLeft = (row) => Math.abs(row.axisZ[0] + 1) < 0.01;
  const isRight = (row) => Math.abs(row.axisZ[0] - 1) < 0.01;

  const leftRows = await placeBoard(0);
  expect(leftRows).toHaveLength(2);
  expect(leftRows.filter(isTop)).toHaveLength(1);
  expect(leftRows.filter(isRight)).toHaveLength(1);
  expect(leftRows.filter(isLeft)).toHaveLength(0);

  const leftDuplicate = await placeBoard(0);
  expect(leftDuplicate).toHaveLength(0);

  const middleRows = await placeBoard(1);
  expect(middleRows).toHaveLength(3);
  expect(middleRows.filter(isTop)).toHaveLength(1);
  expect(middleRows.filter(isLeft)).toHaveLength(1);
  expect(middleRows.filter(isRight)).toHaveLength(1);

  const rightRows = await placeBoard(2);
  expect(rightRows).toHaveLength(2);
  expect(rightRows.filter(isTop)).toHaveLength(1);
  expect(rightRows.filter(isLeft)).toHaveLength(1);
  expect(rightRows.filter(isRight)).toHaveLength(0);

  await page.evaluate(() => globalThis.__holzDebug.clearFacadeRows());
});

async function placeBlendeRowForHeight(page) {
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/blende/blende.obj',
    'tests/fixtures/blende/blende.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'BSH4' }).first().click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeMode === true
      && globalThis.__holzDebug?.state?.facadeBlendeMode === true,
    null,
    { timeout: 15000 },
  );

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enableDamping = false;
    d.controls.enabled = false;
    d.state.tween = null;
    d.state.customOrbit = null;
    d.state.zoomTargetDistance = null;
    const board = d.state.facadeBlendeTargets[0];
    const bounds = new d.THREE.Box3().setFromObject(board.object);
    const centerX = (bounds.min.x + bounds.max.x) / 2;
    const centerY = (bounds.min.y + bounds.max.y) / 2;
    const frontZ = bounds.max.z;
    d.camera.position.set(centerX, centerY, frontZ + 10);
    d.controls.target.set(centerX, centerY, frontZ);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      a: project(bounds.min.x + 1, centerY, frontZ),
      b: project(bounds.max.x - 1, centerY, frontZ),
    };
  });

  await page.mouse.click(screen.a.x, screen.a.y);
  await page.waitForTimeout(250);
  await page.mouse.click(screen.b.x, screen.b.y);
  await page.waitForTimeout(800);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);
}

async function blendeHeightPoints(page) {
  return page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const origin = new d.THREE.Vector3().fromArray(row.params.origin);
    const axisX = new d.THREE.Vector3().fromArray(row.params.axisX).normalize();
    const axisZ = new d.THREE.Vector3().fromArray(row.params.axisZ).normalize();
    const middle = origin.clone()
      .addScaledVector(axisX, row.params.length / 2)
      .addScaledVector(axisZ, 0.02);
    const top = middle.clone();
    top.y = row.params.bottomY + row.params.rowHeight + 0.12;
    const bottom = middle.clone();
    bottom.y = row.params.bottomY - 0.12;

    const wall = d.state.facadeWallTargets.find((element) => /wand|wall/i.test(element.group?.label || ''))
      || d.state.facadeWallTargets[0];
    const wallBox = new d.THREE.Box3().setFromObject(wall.object);
    const wallCenterX = (wallBox.min.x + wallBox.max.x) / 2;

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const p = point.clone().project(d.camera);
      return {
        x: rect.left + (p.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-p.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      top: project(top),
      bottom: project(bottom),
      topTarget: project(new d.THREE.Vector3(wallCenterX, wallBox.max.y - 1e-4, wallBox.max.z)),
      bottomTarget: project(new d.THREE.Vector3(wallCenterX, wallBox.min.y + 1e-4, wallBox.max.z)),
      rowHeight: row.params.rowHeight,
      bottomY: row.params.bottomY,
      handlesVisible: d.state.facadeBlendeHandleRow === 0 && d.facadeBlendeHandleGroup.visible,
    };
  });
}

async function blendeWidthPoints(page) {
  return page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    const origin = new d.THREE.Vector3().fromArray(params.origin);
    const axisX = new d.THREE.Vector3().fromArray(params.axisX).normalize();
    const axisZ = new d.THREE.Vector3().fromArray(params.axisZ).normalize();
    const board = d.state.facadeBlendeTargets[0];
    const boardBox = new d.THREE.Box3().setFromObject(board.object);
    const midY = params.bottomY + params.rowHeight / 2;
    const frontZ = boardBox.max.z;
    const start = origin.clone()
      .addScaledVector(axisX, -0.12)
      .addScaledVector(axisZ, 0.02);
    start.y = midY;
    const end = origin.clone()
      .addScaledVector(axisX, params.length + 0.12)
      .addScaledVector(axisZ, 0.02);
    end.y = midY;
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const p = point.clone().project(d.camera);
      return {
        x: rect.left + (p.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-p.y * 0.5 + 0.5) * rect.height,
      };
    };
    const panels = row.group.children.filter(
      (child) => child.userData.facadeSheet && !child.userData.facadeProxy,
    );
    return {
      start: project(start),
      end: project(end),
      leftTarget: project(new d.THREE.Vector3(boardBox.min.x + 0.03, midY, frontZ)),
      rightTarget: project(new d.THREE.Vector3(boardBox.max.x - 0.03, midY, frontZ)),
      boardMinX: boardBox.min.x,
      boardMaxX: boardBox.max.x,
      origin: params.origin,
      length: params.length,
      count: params.count,
      panelWidth: params.width,
      effectiveWidth: params.effectiveWidth,
      panels: panels.length,
      sheets: d.state.facadeSheets.length,
      handlesVisible: d.state.facadeBlendeHandleRow === 0 && d.facadeBlendeHandleGroup.visible,
    };
  });
}

async function placeBaseRowForDrag(page) {
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/curb-step/step.obj',
    'tests/fixtures/curb-step/step.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Sockelprofil Giebelwand Standard' }).first().click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeMode === true
      && globalThis.__holzDebug?.state?.facadeBaseMode === true,
    null,
    { timeout: 15000 },
  );
  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const wall = d.state.facadeWallTargets.find((element) => /wand|wall/i.test(element.group?.label || ''))
      || d.state.facadeWallTargets[0];
    const bounds = new d.THREE.Box3().setFromObject(wall.object);
    const centerX = (bounds.min.x + bounds.max.x) / 2;
    d.camera.position.set(centerX, 2.5, bounds.max.z + 15);
    d.controls.target.set(centerX, 2.5, bounds.max.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      a: project(bounds.min.x + 0.3, 2.5, bounds.max.z),
      b: project(bounds.max.x - 0.3, 2.5, bounds.max.z),
    };
  });
  await page.mouse.click(screen.a.x, screen.a.y);
  await page.waitForTimeout(250);
  await page.mouse.click(screen.b.x, screen.b.y);
  await page.waitForTimeout(1000);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);
  if (await page.locator('#facadeElementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseFacadeElements').click();
    await page.waitForTimeout(200);
  }
}

async function baseDragPoints(page, targetLength) {
  return page.evaluate((length) => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = true;
    const row = d.state.facadeRows[0];
    const origin = new d.THREE.Vector3().fromArray(row.params.origin);
    const axisX = new d.THREE.Vector3().fromArray(row.params.axisX).normalize();
    const axisZ = new d.THREE.Vector3().fromArray(row.params.axisZ).normalize();
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy);
    const last = pieces.reduce((best, child) => (
      !best || child.userData.facadeSheet.leftOffset > best.userData.facadeSheet.leftOffset
        ? child
        : best
    ), null);
    const sheet = last.userData.facadeSheet;
    const start = origin.clone()
      .addScaledVector(axisX, sheet.leftOffset + sheet.length + 0.12)
      .addScaledVector(axisZ, 0.02);
    start.y = sheet.bottomY + 0.07;
    const end = origin.clone()
      .addScaledVector(axisX, length)
      .addScaledVector(axisZ, 0.12);
    end.y = start.y;
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const p = point.clone().project(d.camera);
      return {
        x: rect.left + (p.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-p.y * 0.5 + 0.5) * rect.height,
      };
    };
    const azimuth = Math.atan2(
      d.camera.position.x - d.controls.target.x,
      d.camera.position.z - d.controls.target.z,
    );
    return {
      start: project(start),
      end: project(end),
      length: row.params.length,
      azimuth,
    };
  }, targetLength);
}

test('base profile can be extended by dragging', async ({ page }) => {
  test.setTimeout(60000);
  await placeBaseRowForDrag(page);
  const drag = await baseDragPoints(page, 10.6);
  await page.mouse.move(drag.start.x, drag.start.y);
  await page.waitForTimeout(300);
  const hover = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const handle = d.facadeBaseHandleGroup.children[1];
    return {
      side: d.state.facadeBaseHoverSide,
      scale: handle?.scale.x || 0,
    };
  });
  expect(hover.side).toBe('end');
  expect(hover.scale).toBeGreaterThan(1.05);

  await page.mouse.down();
  await page.mouse.move(drag.end.x, drag.end.y, { steps: 12 });
  await page.waitForTimeout(150);
  const dragging = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const handle = d.facadeBaseHandleGroup.children[1];
    return {
      side: d.state.facadeBaseDrag?.side || null,
      scale: handle?.scale.x || 0,
    };
  });
  expect(dragging.side).toBe('end');
  expect(dragging.scale).toBeGreaterThan(1.15);
  await page.mouse.up();
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      length: d.state.facadeRows[0].params.length,
      azimuth: Math.atan2(
        d.camera.position.x - d.controls.target.x,
        d.camera.position.z - d.controls.target.z,
      ),
    };
  });
  expect(after.length).toBeGreaterThan(drag.length + 0.9);
  expect(Math.abs(after.azimuth - drag.azimuth)).toBeLessThan(0.01);

  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await page.locator('#facadeBaseAdjustDelta').fill('1500');
  await page.locator('#facadeBaseAdjustDelta').press('Enter');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.length))
    .toBeCloseTo(drag.length + 1.5, 1);
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.length))
    .toBeCloseTo(drag.length, 1);
});

test('base profile extension can be cancelled', async ({ page }) => {
  test.setTimeout(60000);
  await placeBaseRowForDrag(page);
  const drag = await baseDragPoints(page, 10.6);
  await page.mouse.move(drag.start.x, drag.start.y);
  await page.mouse.down();
  await page.mouse.move(drag.end.x, drag.end.y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await page.locator('#facadeBaseAdjustDelta').fill('-20000');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.length))
    .toBeCloseTo(0.5, 1);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.length))
    .toBeCloseTo(drag.length, 1);
});

test('unchanged drag does not open change panel or add history', async ({ page }) => {
  test.setTimeout(90000);
  await placeBaseRowForDrag(page);
  const drag = await baseDragPoints(page, 10.6);
  const result = await page.evaluate((start) => {
    const d = globalThis.__holzDebug;
    const before = {
      length: d.state.facadeRows[0].params.length,
      history: d.state.historyUndo.length,
    };
    const started = d.startFacadeBaseDrag(start.x, start.y);
    if (started) d.finishFacadeBaseDrag();
    return {
      started,
      before,
      after: {
        length: d.state.facadeRows[0].params.length,
        history: d.state.historyUndo.length,
      },
    };
  }, drag.start);
  expect(result.started).toBe(true);
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();
  expect(result.after.length).toBeCloseTo(result.before.length, 2);
  expect(result.after.history).toBe(result.before.history);
});

test('base row handles work outside facade mode', async ({ page }) => {
  test.setTimeout(60000);
  await placeBaseRowForDrag(page);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeMode)).toBe(false);
  const drag = await baseDragPoints(page, 10.6);
  await page.mouse.move(drag.start.x, drag.start.y);
  await page.mouse.down();
  await page.mouse.move(drag.end.x, drag.end.y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.length);
  expect(after).toBeGreaterThan(drag.length + 0.9);
});

test('base profile can be extended from the start', async ({ page }) => {
  test.setTimeout(60000);
  await placeBaseRowForDrag(page);
  const drag = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.controls.enabled = true;
    const row = d.state.facadeRows[0];
    const origin = new d.THREE.Vector3().fromArray(row.params.origin);
    const axisX = new d.THREE.Vector3().fromArray(row.params.axisX).normalize();
    const axisZ = new d.THREE.Vector3().fromArray(row.params.axisZ).normalize();
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .sort((a, b) => a.userData.facadeSheet.leftOffset - b.userData.facadeSheet.leftOffset);
    const first = pieces[0].userData.facadeSheet;
    const start = origin.clone()
      .addScaledVector(axisX, -0.12)
      .addScaledVector(axisZ, 0.02);
    start.y = first.bottomY + 0.07;
    const end = start.clone().addScaledVector(axisX, -1.0);
    const rowEnd = origin.clone().addScaledVector(axisX, row.params.length);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const p = point.clone().project(d.camera);
      return {
        x: rect.left + (p.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-p.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      start: project(start),
      end: project(end),
      length: row.params.length,
      rowEnd: rowEnd.toArray(),
    };
  });
  await page.mouse.move(drag.start.x, drag.start.y);
  await page.mouse.down();
  await page.mouse.move(drag.end.x, drag.end.y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const origin = new d.THREE.Vector3().fromArray(row.params.origin);
    const axisX = new d.THREE.Vector3().fromArray(row.params.axisX).normalize();
    const end = origin.clone().addScaledVector(axisX, row.params.length);
    return { length: row.params.length, end: end.toArray() };
  });
  expect(after.length).toBeGreaterThan(drag.length + 0.8);
  expect(after.end[0]).toBeCloseTo(drag.rowEnd[0], 1);
  expect(after.end[2]).toBeCloseTo(drag.rowEnd[2], 1);
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await page.locator('#facadeBaseAdjustDelta').fill('1500');
  await expect.poll(() => page.evaluate(() => (
    globalThis.__holzDebug.state.facadeRows[0].params.length
  ))).toBeCloseTo(drag.length + 1.5, 1);
  const edited = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const origin = new d.THREE.Vector3().fromArray(row.params.origin);
    const axisX = new d.THREE.Vector3().fromArray(row.params.axisX).normalize();
    const end = origin.clone().addScaledVector(axisX, row.params.length);
    return { end: end.toArray() };
  });
  expect(edited.end[0]).toBeCloseTo(drag.rowEnd[0], 1);
  expect(edited.end[2]).toBeCloseTo(drag.rowEnd[2], 1);
  await page.keyboard.press('Enter');
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();
});

test('base row start snaps to the curb edge', async ({ page }) => {
  test.setTimeout(60000);
  await placeBaseRowForDrag(page);
  const drag = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.controls.enabled = true;
    const row = d.state.facadeRows[0];
    const origin = new d.THREE.Vector3().fromArray(row.params.origin);
    const axisX = new d.THREE.Vector3().fromArray(row.params.axisX).normalize();
    const axisZ = new d.THREE.Vector3().fromArray(row.params.axisZ).normalize();
    const pieces = row.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .sort((a, b) => a.userData.facadeSheet.leftOffset - b.userData.facadeSheet.leftOffset);
    const first = pieces[0].userData.facadeSheet;
    const start = origin.clone()
      .addScaledVector(axisX, -0.12)
      .addScaledVector(axisZ, 0.02);
    start.y = first.bottomY + 0.07;
    const rowEnd = origin.clone().addScaledVector(axisX, row.params.length);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const p = point.clone().project(d.camera);
      return {
        x: rect.left + (p.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-p.y * 0.5 + 0.5) * rect.height,
      };
    };
    const edge = project(new d.THREE.Vector3(-5.0, 0.5, -0.1));
    return {
      start: project(start),
      end: { x: edge.x + 10, y: edge.y },
      length: row.params.length,
      rowEnd: rowEnd.toArray(),
    };
  });
  await page.mouse.move(drag.start.x, drag.start.y);
  await page.mouse.down();
  await page.mouse.move(drag.end.x, drag.end.y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const origin = new d.THREE.Vector3().fromArray(row.params.origin);
    const axisX = new d.THREE.Vector3().fromArray(row.params.axisX).normalize();
    const end = origin.clone().addScaledVector(axisX, row.params.length);
    return { origin: origin.toArray(), length: row.params.length, end: end.toArray() };
  });
  expect(after.origin[0]).toBeCloseTo(-5.0, 1);
  expect(after.length).toBeGreaterThan(drag.length + 0.2);
  expect(after.end[0]).toBeCloseTo(drag.rowEnd[0], 1);
});

test('base row end snaps to a curb step', async ({ page }) => {
  test.setTimeout(60000);
  await placeBaseRowForDrag(page);
  const drag = await baseDragPoints(page, 4.9);
  await page.mouse.move(drag.start.x, drag.start.y);
  await page.mouse.down();
  await page.mouse.move(drag.end.x, drag.end.y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const length = await page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.length);
  expect(length).toBeCloseTo(4.799, 1);
  expect(length).toBeLessThan(5);
});

test('wall sheet bottom follows a stepped curb', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/curb-step/step.obj',
    'tests/fixtures/curb-step/step.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);

  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const wall = d.state.facadeWallTargets.find((element) => /wand|wall/i.test(element.group?.label || ''))
      || d.state.facadeWallTargets[0];
    const bounds = new d.THREE.Box3().setFromObject(wall.object);
    const centerX = (bounds.min.x + bounds.max.x) / 2;
    d.camera.position.set(centerX, 2.5, bounds.max.z + 15);
    d.controls.target.set(centerX, 2.5, bounds.max.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      a: project(bounds.min.x + 0.3, 2.5, bounds.max.z),
      b: project(bounds.max.x - 0.3, 2.5, bounds.max.z),
    };
  });

  await page.mouse.click(screen.a.x, screen.a.y);
  await page.waitForTimeout(250);
  await page.mouse.click(screen.b.x, screen.b.y);
  await page.waitForTimeout(1000);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    return {
      profile: row.params.bottomProfile || null,
      bottomY: row.params.bottomY,
      sheets: d.state.facadeSheets.map((sheet) => ({
        bottomY: Math.round(sheet.bottomY * 1000) / 1000,
        leftOffset: Math.round(sheet.leftOffset * 1000) / 1000,
        width: Math.round(sheet.visibleWidth * 1000) / 1000,
      })),
    };
  });

  expect(result.profile).not.toBeNull();
  expect(result.profile.length).toBeGreaterThan(1);
  const profileHeights = result.profile.map((point) => point.y);
  expect(profileHeights.some((value) => Math.abs(value - 0.57) < 0.03)).toBe(true);
  expect(profileHeights.some((value) => Math.abs(value - 1.07) < 0.03)).toBe(true);
  expect(result.bottomY).toBeCloseTo(0.57, 2);

  const sheetBottoms = result.sheets.map((sheet) => sheet.bottomY);
  expect(sheetBottoms.some((value) => Math.abs(value - 0.57) < 0.03)).toBe(true);
  expect(sheetBottoms.some((value) => Math.abs(value - 1.07) < 0.03)).toBe(true);

  let stepT = null;
  let maxJump = 0;
  for (let index = 1; index < result.profile.length; index += 1) {
    const jump = Math.abs(result.profile[index].y - result.profile[index - 1].y);
    if (jump > maxJump) {
      maxJump = jump;
      stepT = result.profile[index - 1].t;
    }
  }
  expect(stepT).not.toBeNull();
  expect(maxJump).toBeGreaterThan(0.1);

  const boundaries = result.sheets.flatMap((sheet) => [
    sheet.leftOffset,
    sheet.leftOffset + sheet.width,
  ]);
  expect(boundaries.some((value) => Math.abs(value - stepT) < 0.02)).toBe(true);
  expect(boundaries.some((value) => Math.abs(value - 4.8) < 0.02)).toBe(true);

  const profileLast = result.profile[result.profile.length - 1];
  expect(profileLast.y).toBeGreaterThan(0.9);
  expect(profileLast.y).toBeLessThan(1.2);
});

test('restoring an old facade lifts wall and corner bottoms to the curb', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/curb-step/step.obj',
    'tests/fixtures/curb-step/step.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);

  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const wallTarget = d.state.facadeWallTargets[0];
    const wallBounds = new d.THREE.Box3().setFromObject(wallTarget.object);
    const probeZ = wallBounds.max.z + 0.3;
    const sampleY = wallBounds.max.y + 1;
    const lowYs = [];
    for (let index = 0; index <= 64; index += 1) {
      const x = wallBounds.min.x + (wallBounds.max.x - wallBounds.min.x) * (index / 64);
      const y = d.findFacadeConcreteY(new d.THREE.Vector3(x, sampleY, probeZ));
      lowYs.push({ x, y });
    }
    const low = lowYs.filter((sample) => Math.abs(sample.y - 0.5) < 0.03);
    if (low.length < 4) throw new Error('low curb span was not found');
    const minX = low[0].x;
    const maxX = low[low.length - 1].x;
    const startX = minX + Math.min(0.3, (maxX - minX) * 0.1);
    const length = Math.min(2.5, Math.max(0.5, maxX - startX - 0.2));
    const lowY = low[0].y;
    const bottom = lowY + 0.01;
    const payload = {
      schema: 1,
      color: '#c7d0da',
      offset: 0.01,
      rows: [
        {
          elementId: 'wandtrapezblech',
          origin: [startX, 0.25, probeZ],
          axisX: [1, 0, 0],
          axisY: [0, 1, 0],
          axisZ: [0, 0, -1],
          width: 1.0839,
          length,
          bottomY: 0.25,
          color: '#c7d0da',
          offset: 0.01,
          count: 3,
          effectiveWidth: 1.035,
          height: 1,
          bottomProfile: [{ t: 0, y: 0.25 }, { t: length, y: 0.25 }],
        },
        {
          elementId: 'profil-aussenecke',
          kind: 'blende',
          origin: [startX - 0.1, 0.25, probeZ],
          axisX: [0, 0, 1],
          axisY: [0, 1, 0],
          axisZ: [-1, 0, 0],
          width: 0.1025,
          length: 0.1025,
          bottomY: 0.25,
          color: '#383e42',
          offset: 0,
          count: 1,
          effectiveWidth: 0.1025,
          rowHeight: 2.75,
          strip: true,
          cap: true,
          stretch: true,
        },
      ],
    };
    const restored = await d.restoreFacadeProject(payload);
    const wall = d.state.facadeRows.find((row) => row.params.elementId === 'wandtrapezblech')?.params;
    const corner = d.state.facadeRows
      .find((row) => row.params.elementId === 'profil-aussenecke')?.params;
    return {
      restored,
      lowY,
      bottom,
      wallBottom: wall?.bottomY,
      wallProfile: wall?.bottomProfile || [],
      cornerBottom: corner?.bottomY,
      cornerTop: (corner?.bottomY || 0) + (corner?.rowHeight || 0),
      rows: d.state.facadeRows.length,
    };
  });

  expect(result.restored.rows).toBe(2);
  expect(result.rows).toBe(2);
  expect(result.lowY).toBeCloseTo(0.5, 2);
  expect(result.wallBottom).toBeCloseTo(result.bottom, 2);
  expect(result.wallBottom).toBeCloseTo(0.51, 2);
  expect(result.wallProfile.length).toBeGreaterThan(1);
  for (const point of result.wallProfile) {
    expect(point.y).toBeCloseTo(result.bottom, 2);
  }
  expect(result.cornerBottom).toBeCloseTo(result.bottom, 2);
  expect(result.cornerTop).toBeCloseTo(3.0, 2);
});

test('restoring a saved facade keeps wall bottoms lowered to the concrete', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/curb-step/step.obj',
    'tests/fixtures/curb-step/step.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const wallTarget = d.state.facadeWallTargets[0];
    const wallBounds = new d.THREE.Box3().setFromObject(wallTarget.object);
    const probeZ = wallBounds.max.z + 0.3;
    const sampleY = wallBounds.max.y + 1;
    const lowYs = [];
    for (let index = 0; index <= 64; index += 1) {
      const x = wallBounds.min.x + (wallBounds.max.x - wallBounds.min.x) * (index / 64);
      const y = d.findFacadeConcreteY(new d.THREE.Vector3(x, sampleY, probeZ));
      lowYs.push({ x, y });
    }
    const low = lowYs.filter((sample) => Math.abs(sample.y - 0.5) < 0.03);
    if (low.length < 4) throw new Error('low curb span was not found');
    const minX = low[0].x;
    const maxX = low[low.length - 1].x;
    const startX = minX + Math.min(0.3, (maxX - minX) * 0.1);
    const length = Math.min(2.5, Math.max(0.5, maxX - startX - 0.2));
    const lowY = low[0].y;
    const initialBottom = lowY + 0.01;
    const initialPayload = {
      schema: 1,
      color: '#c7d0da',
      offset: 0.01,
      rows: [{
        elementId: 'wandtrapezblech',
        origin: [startX, initialBottom, probeZ],
        axisX: [1, 0, 0],
        axisY: [0, 1, 0],
        axisZ: [0, 0, -1],
        width: 1.0839,
        height: 1,
        effectiveWidth: 1.035,
        count: 3,
        length,
        bottomY: initialBottom,
        color: '#c7d0da',
        offset: 0.01,
        manualWall: true,
        manualHeight: 3,
        bottomProfile: [{ t: 0, y: initialBottom }, { t: length, y: initialBottom }],
      }],
    };
    await d.restoreFacadeProject(initialPayload);
    const row = d.state.facadeRows[0];
    const lowered = JSON.parse(JSON.stringify(row.params));
    lowered.bottomY = 0.25;
    lowered.origin[1] = 0.25;
    lowered.bottomProfile = [{ t: 0, y: 0.25 }, { t: length, y: 0.25 }];
    d.replaceFacadeAnyRow(0, lowered);
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    const wall = d.state.facadeRows.find((item) => item.params.elementId === 'wandtrapezblech')?.params;
    return {
      preserveBottoms: snapshot.preserveBottoms === true,
      length,
      restoredLength: wall?.length,
      wallBottom: wall?.bottomY,
      originY: wall?.origin?.[1],
      manualHeight: wall?.manualHeight,
      profile: wall?.bottomProfile || [],
    };
  });

  expect(result.preserveBottoms).toBe(true);
  expect(result.restoredLength).toBeCloseTo(result.length, 2);
  expect(result.wallBottom).toBeCloseTo(0.25, 3);
  expect(result.originY).toBeCloseTo(0.25, 3);
  expect(result.manualHeight).toBeCloseTo(3, 3);
  expect(result.profile).toHaveLength(2);
  for (const point of result.profile) {
    expect(point.y).toBeCloseTo(0.25, 3);
  }
});

test('Wandtrapezblech and Trapezblech Dach default to RAL 9006', async ({ page }) => {
  test.setTimeout(150000);
  await page.addInitScript(() => {
    localStorage.setItem('daeFacadeColor', '#383e42');
  });

  await placeGableFacadeRow(page);
  const wall = await page.evaluate(() => ({
    global: globalThis.__holzDebug.state.facadeColor,
    row: globalThis.__holzDebug.state.facadeRows[0].params.color,
  }));
  expect(wall.global).toBe('#383e42');
  expect(wall.row).toBe('#c7d0da');

  await placeGableRoofRow(page);
  const roof = await page.evaluate(() => ({
    global: globalThis.__holzDebug.state.facadeColor,
    row: globalThis.__holzDebug.state.facadeRows[0].params.color,
  }));
  expect(roof.global).toBe('#383e42');
  expect(roof.row).toBe('#c7d0da');
});

test('manual wall row follows two-point bottom and chosen height', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1.4 }],
    };
    const group = d.buildFacadeRow(params);
    const box = new d.THREE.Box3().setFromObject(group);
    const proxies = group.children.filter((child) => child.userData.facadeProxy);
    const proxyBox = new d.THREE.Box3();
    for (const proxy of proxies) proxyBox.union(new d.THREE.Box3().setFromObject(proxy));
    const sheets = group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => child.userData.facadeSheet);
    return {
      minY: box.min.y,
      proxyMinY: proxyBox.min.y,
      proxyMaxY: proxyBox.max.y,
      manualWall: params.manualWall,
      manualHeight: params.manualHeight,
      bottomProfile: params.bottomProfile,
      sheets: sheets.length,
      tops: sheets.map((sheet) => ({
        left: sheet.topLeft,
        right: sheet.topRight,
        visible: sheet.visibleTop,
        bottom: sheet.bottomY,
      })),
    };
  });

  expect(result.minY).toBeCloseTo(1, 2);
  expect(result.proxyMinY).toBeCloseTo(1, 2);
  expect(result.proxyMaxY).toBeCloseTo(4.4, 2);
  expect(result.manualWall).toBe(true);
  expect(result.manualHeight).toBe(3);
  expect(result.bottomProfile).toEqual([{ t: 0, y: 1 }, { t: 4, y: 1.4 }]);
  expect(result.sheets).toBeGreaterThan(0);
  const first = result.tops[0];
  const last = result.tops[result.tops.length - 1];
  expect(first.left).toBeCloseTo(4, 2);
  expect(first.visible).toBeCloseTo(4.1035, 2);
  expect(last.right).toBeCloseTo(4.4, 2);
  expect(last.visible).toBeCloseTo(4.4, 2);
});

test('manual wall mode places a row from two points and a height', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  const manualButton = page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' })
    .locator('.facade-manual-wall-btn');
  await expect(manualButton).toHaveCount(1);
  await manualButton.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeWallManualMode === true,
    null,
    { timeout: 15000 },
  );

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const wall = d.state.facadeWallTargets[0].object;
    const bounds = new d.THREE.Box3().setFromObject(wall);
    const center = bounds.getCenter(new d.THREE.Vector3());
    d.camera.position.set(bounds.max.x + 20, center.y, center.z);
    d.controls.target.set(bounds.max.x - 0.25, center.y, center.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (x, y, z) => {
      const point = new d.THREE.Vector3(x, y, z).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      a: project(bounds.max.x, 1.5, bounds.max.z - 0.4),
      b: project(bounds.max.x, 2.2, bounds.min.z + 0.4),
      minZ: bounds.min.z,
      maxZ: bounds.max.z,
    };
  });

  await page.evaluate((point) => {
    globalThis.__holzDebug.handleFacadeClick(point.x, point.y);
  }, screen.a);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.facadeWallManualStage === 'second',
  );
  await page.mouse.move(screen.b.x, screen.b.y);
  await page.waitForTimeout(200);
  const previewVisible = await page.evaluate(() => Boolean(
    globalThis.__holzDebug.getFacadeManualWallPreview(),
  ));
  expect(previewVisible).toBe(true);

  await page.evaluate((point) => {
    globalThis.__holzDebug.handleFacadeClick(point.x, point.y);
  }, screen.b);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.facadeWallManualStage === 'height',
  );
  await expect(page.locator('#facadeHeightPanel')).toBeVisible();
  await page.locator('#facadeHeightInput').fill('2500');
  await page.locator('#facadeHeightInput').dispatchEvent('input');
  await page.locator('#btnFacadeHeightApply').click();
  await page.waitForTimeout(700);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    return {
      rows: d.state.facadeRows.length,
      mode: d.state.facadeWallManualMode,
      manualWall: row?.params?.manualWall,
      manualHeight: row?.params?.manualHeight,
      length: row?.params?.length,
      bottomProfile: row?.params?.bottomProfile,
      preview: Boolean(d.getFacadeManualWallPreview()),
      panelHidden: globalThis.document.querySelector('#facadeHeightPanel')?.hidden,
      axisZ: row?.params?.axisZ,
    };
  });
  expect(result.rows).toBe(1);
  expect(result.mode).toBe(false);
  expect(result.manualWall).toBe(true);
  expect(result.manualHeight).toBeCloseTo(2.5, 2);
  expect(result.length).toBeGreaterThan(1);
  expect(result.bottomProfile?.[0]?.y).toBeCloseTo(1.5, 1);
  expect(result.bottomProfile?.[1]?.y).toBeCloseTo(2.2, 1);
  expect(result.preview).toBe(false);
  expect(result.panelHidden).toBe(true);
  expect(result.axisZ[0]).toBeGreaterThan(0.9);
});

test('manual wall handles extend the row and move it off the wall', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 20],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(2, 2, 30);
    d.controls.target.set(2, 2, 20);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const handle = (side) => d.facadeWallHandleGroup.children
      .find((child) => child.userData.facadeWallHandle?.side === side);

    const visible = d.facadeWallHandleGroup.visible;
    const handleCount = d.facadeWallHandleGroup.children.length;
    const startOrigin = d.state.facadeRows[0].params.origin.slice();
    const endScreen = project(handle('end').position);
    const endTarget = project(new d.THREE.Vector3(6.12, 2.5, 20.02));
    const startedEnd = d.startFacadeWallDrag(endScreen.x, endScreen.y);
    d.updateFacadeWallDrag(endTarget.x, endTarget.y, true);
    d.finishFacadeWallDrag();
    const afterLength = d.state.facadeRows[0].params.length;

    d.camera.position.set(15, 3, 20);
    d.controls.target.set(2, 3, 20);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const outwardScreen = project(handle('normal').position);
    const outwardTarget = project(new d.THREE.Vector3(3, 3, 25));
    const startedOutward = d.startFacadeWallDrag(outwardScreen.x, outwardScreen.y);
    d.updateFacadeWallDrag(outwardTarget.x, outwardTarget.y, true);
    d.finishFacadeWallDrag();
    const outwardOrigin = d.state.facadeRows[0].params.origin.slice();

    const inwardScreen = project(handle('normal').position);
    const inwardTarget = project(new d.THREE.Vector3(3, 3, 15));
    const startedInward = d.startFacadeWallDrag(inwardScreen.x, inwardScreen.y);
    d.updateFacadeWallDrag(inwardTarget.x, inwardTarget.y, true);
    d.finishFacadeWallDrag();
    const finalParams = d.state.facadeRows[0].params;

    d.camera.position.set(2, 2, 35);
    d.controls.target.set(2, 2, 25);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const midT = finalParams.length / 2;
    const mid = new d.THREE.Vector3().fromArray(finalParams.origin)
      .addScaledVector(new d.THREE.Vector3().fromArray(finalParams.axisX), midT);
    const bottomMid = d.state.facadeRows[0].params.bottomProfile[0].y;
    const topScreen = project(handle('top').position);
    const topTarget = project(new d.THREE.Vector3(mid.x, bottomMid + 4, mid.z));
    const startedTop = d.startFacadeWallDrag(topScreen.x, topScreen.y);
    d.updateFacadeWallDrag(topTarget.x, topTarget.y, true);
    d.finishFacadeWallDrag();
    const afterTop = d.state.facadeRows[0].params;
    const topAfterTop = afterTop.bottomProfile[0].y + afterTop.manualHeight;

    const bottomScreen = project(handle('bottom').position);
    const bottomTarget = project(new d.THREE.Vector3(mid.x, bottomMid - 2, mid.z));
    const startedBottom = d.startFacadeWallDrag(bottomScreen.x, bottomScreen.y);
    d.updateFacadeWallDrag(bottomTarget.x, bottomTarget.y, true);
    d.finishFacadeWallDrag();
    const afterBottom = d.state.facadeRows[0].params;
    const topAfterBottom = afterBottom.bottomProfile[0].y + afterBottom.manualHeight;

    return {
      visible,
      handleCount,
      startOrigin,
      outwardOrigin,
      inwardOrigin: finalParams.origin,
      startedEnd,
      startedOutward,
      startedInward,
      startedTop,
      startedBottom,
      afterLength,
      finalLength: finalParams.length,
      origin: finalParams.origin,
      bottomProfile: finalParams.bottomProfile,
      manualHeight: finalParams.manualHeight,
      afterTopHeight: afterTop.manualHeight,
      afterTopBottom: afterTop.bottomProfile[0].y,
      afterBottomHeight: afterBottom.manualHeight,
      afterBottomBottom: afterBottom.bottomProfile[0].y,
      topAfterTop,
      topAfterBottom,
    };
  });

  expect(result.visible).toBe(true);
  expect(result.handleCount).toBe(5);
  expect(result.startedEnd).toBe(true);
  expect(result.startedOutward).toBe(true);
  expect(result.startedInward).toBe(true);
  expect(result.startedTop).toBe(true);
  expect(result.startedBottom).toBe(true);
  expect(result.afterLength).toBeGreaterThan(4.5);
  expect(result.finalLength).toBeCloseTo(result.afterLength, 2);
  expect(result.outwardOrigin[2]).toBeGreaterThan(result.startOrigin[2] + 0.2);
  expect(result.inwardOrigin[2]).toBeLessThan(result.outwardOrigin[2] - 0.2);
  expect(result.origin[2]).toBeGreaterThan(0.2);
  expect(result.bottomProfile[0].y).toBeCloseTo(1, 1);
  expect(result.bottomProfile[result.bottomProfile.length - 1].y).toBeCloseTo(1, 1);
  expect(result.manualHeight).toBeCloseTo(3, 2);
  expect(result.afterTopHeight).toBeGreaterThan(3);
  expect(result.afterTopBottom).toBeCloseTo(result.bottomProfile[0].y, 1);
  expect(result.afterBottomHeight).toBeGreaterThan(result.afterTopHeight);
  expect(result.afterBottomBottom).toBeLessThan(result.afterTopBottom - 1);
  expect(result.topAfterBottom).toBeCloseTo(result.topAfterTop, 1);
});

test('rotated wall normal offset panel follows the rotated normal', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  const drag = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 20],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeAnyRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.applyFacadeWallCut(0, {
      normal: new THREE.Vector3(0, 1, 0),
      point: new THREE.Vector3(0, 2, 20),
    });
    d.state.facadeCutMode = false;
    d.setFacadeRowRotationEuler(0, { x: 0, y: 45, z: 0 });
    d.setFacadeEditMode('resize');
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const row = d.state.facadeRows[0];
    const frame = d.facadeRowFrame(row);
    const bounds = d.facadeRowVisibleBox(row);
    const centre = bounds.getCenter(new THREE.Vector3());
    d.camera.position.copy(centre).add(new THREE.Vector3(12, 3, 8));
    d.controls.target.copy(centre);
    d.camera.lookAt(centre);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.facadeWallHandleGroup.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const handle = d.facadeWallHandleGroup.children
      .find((child) => child.userData.facadeWallHandle?.side === 'normal');
    const start = project(handle.position);
    const target = project(frame.origin.clone().addScaledVector(frame.axisZ, 1));
    const started = d.startFacadeWallDrag(start.x, start.y);
    d.updateFacadeWallDrag(target.x, target.y, true);
    d.finishFacadeWallDrag();
    const afterRow = d.state.facadeRows[0];
    const afterFrame = d.facadeRowFrame(afterRow);
    return {
      started,
      beforeOrigin: frame.origin.toArray(),
      beforePivot: frame.pivot.toArray(),
      beforeCutPoint: afterRow.params.cutPlanes?.[0]?.point || null,
      dragOrigin: afterFrame.origin.toArray(),
      dragPivot: afterFrame.pivot.toArray(),
      dragCutPoint: afterRow.params.cutPlanes?.[0]?.point || null,
      axisZ: frame.axisZ.toArray(),
    };
  });

  expect(drag.started).toBe(true);
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await expect(page.locator('#facadeBaseAdjustDeltaLabel')).toHaveText('Offset');
  const initialValue = Number(await page.locator('#facadeBaseAdjustDelta').inputValue());
  expect(initialValue).toBeGreaterThan(500);
  const dragShift = drag.dragOrigin.map((value, index) => value - drag.beforeOrigin[index]);
  expect(Math.hypot(...dragShift)).toBeGreaterThan(0.5);

  await page.locator('#facadeBaseAdjustDelta').fill('2000');
  const edited = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const frame = d.facadeRowFrame(row);
    return {
      origin: frame.origin.toArray(),
      pivot: frame.pivot.toArray(),
      cutPoint: row.params.cutPlanes?.[0]?.point || null,
    };
  });
  const ratio = 2000 / initialValue;
  for (let index = 0; index < 3; index += 1) {
    expect(edited.origin[index] - drag.beforeOrigin[index])
      .toBeCloseTo(dragShift[index] * ratio, 2);
  }
  for (let index = 0; index < 3; index += 1) {
    expect(edited.pivot[index]).toBeCloseTo(drag.beforePivot[index], 4);
    if (drag.beforeCutPoint) {
      expect(edited.cutPoint[index]).toBeCloseTo(drag.beforeCutPoint[index], 4);
    }
  }
});

test('manual wall row cut plane clips every sheet and can be removed', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    const cutButton = globalThis.document.querySelector('.facade-cut-btn');

    const sheetMeshes = () => d.state.facadeRows[0].group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy);
    const baselinePlaneCounts = sheetMeshes()
      .map((sheet) => (sheet.material.clippingPlanes || []).length);

    const applyPlane = (normal, point) => d.applyFacadeWallCut(0, {
      normal: new d.THREE.Vector3(...normal),
      point: new d.THREE.Vector3(...point),
    });
    applyPlane([0, 1, 0], [0, 2, 0]);
    applyPlane([0, 0, 1], [0, 0, 0]);
    applyPlane([1, 0, 0], [3, 0, 0]);

    const afterCut = d.state.facadeRows[0];
    const cutPlanes = afterCut.params.cutPlanes || [];
    const planeCounts = afterCut.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((sheet) => (sheet.material.clippingPlanes || []).length);
    const cutMode = {
      active: d.state.facadeCutMode,
      stage: d.state.facadeCutStage,
      row: d.state.facadeCutRow,
    };

    d.removeFacadeWallCuts(0);
    const afterRemove = d.state.facadeRows[0];
    const removedCounts = afterRemove.group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((sheet) => (sheet.material.clippingPlanes || []).length);

    const legacyBaseParams = { ...params, origin: [0, 1, 40] };
    delete legacyBaseParams.cutPlanes;
    const legacyBaseGroup = d.buildFacadeRow(legacyBaseParams);
    const legacyBaseCounts = legacyBaseGroup.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((sheet) => (sheet.material.clippingPlanes || []).length);

    const legacyParams = {
      ...legacyBaseParams,
      origin: [0, 1, 20],
      cutPlane: { normal: [0, 0, 1], point: [0, 0, 0] },
    };
    const legacyGroup = d.buildFacadeRow(legacyParams);
    const legacyCounts = legacyGroup.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((sheet) => (sheet.material.clippingPlanes || []).length);

    return {
      cutButton: Boolean(cutButton),
      cutPlanes,
      cutMode,
      sheetCount: baselinePlaneCounts.length,
      baselinePlaneCounts,
      planeCounts,
      removedCut: afterRemove.params.cutPlanes || [],
      removedCounts,
      legacyBaseCounts,
      legacyCounts,
    };
  });

  expect(result.cutButton).toBe(true);
  expect(result.cutPlanes).toHaveLength(3);
  expect(result.cutPlanes[0].normal[1]).toBeCloseTo(1, 3);
  expect(result.cutPlanes[1].normal[2]).toBeCloseTo(1, 3);
  expect(result.cutPlanes[2].normal[0]).toBeCloseTo(1, 3);
  expect(result.cutMode.active).toBe(true);
  expect(result.cutMode.stage).toBe('plane');
  expect(result.cutMode.row).toBe(0);
  expect(result.sheetCount).toBeGreaterThan(1);
  expect(result.planeCounts).toEqual(
    result.baselinePlaneCounts.map((count) => count + 3),
  );
  expect(result.removedCut).toEqual([]);
  expect(result.removedCounts).toEqual(result.baselinePlaneCounts);
  expect(result.legacyCounts).toEqual(
    result.legacyBaseCounts.map((count) => count + 1),
  );
});

test('wall cut reduces the sheet length shown in the facade panel', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    const labelBefore = globalThis.document.querySelector('.facade-sheet-length')?.textContent || '';
    const lengthBefore = d.state.facadeSheets[0].length;
    d.applyFacadeWallCut(0, {
      normal: new d.THREE.Vector3(0, 1, 0),
      point: new d.THREE.Vector3(0, 2, 0),
    });
    const labelAfter = globalThis.document.querySelector('.facade-sheet-length')?.textContent || '';
    const lengthAfter = d.state.facadeSheets[0].length;
    d.removeFacadeWallCuts(0);
    const labelRestored = globalThis.document.querySelector('.facade-sheet-length')?.textContent || '';
    const lengthRestored = d.state.facadeSheets[0].length;
    return { labelBefore, labelAfter, labelRestored, lengthBefore, lengthAfter, lengthRestored };
  });

  const parse = (text) => Number(((text.match(/([\d,]+)/) || [])[1] || '').replace(',', '.'));
  expect(result.lengthAfter).toBeCloseTo(2, 2);
  expect(result.lengthRestored).toBeCloseTo(result.lengthBefore, 3);
  expect(parse(result.labelAfter)).toBeCloseTo(2, 2);
  expect(parse(result.labelBefore)).toBeCloseTo(3, 2);
  expect(result.labelRestored).toBe(result.labelBefore);
});

test('facade row rotation transforms the group around visible bounds', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).first().click();
  await page.waitForTimeout(600);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const roof = {
      kind: 'roof',
      elementId: 'trapezblech',
      origin: [0, 4, 0],
      axisX: [1, 0, 0],
      axisY: [0, 0.2, 0.98],
      axisZ: [0, -0.98, 0.2],
      width: 2.16,
      length: 5,
      sheetWidth: 1.08,
      sheetHeight: 1,
      effectiveWidth: 1.08,
      color: '#c7d0da',
      offset: 0,
      bottomY: 4,
      gable: false,
      manualRoof: true,
      manualOffset: 0,
    };
    const rotation = [0, 0, Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)];
    const plain = d.buildFacadeAnyRow({ ...roof });
    const rotatedParams = { ...roof, rotation };
    const rotated = d.buildFacadeAnyRow(rotatedParams);
    const frame = d.facadeRowFrame({ group: rotated, params: rotatedParams });
    const plainFrame = d.facadeRowFrame({ group: plain, params: roof });
    const plainBox = new d.THREE.Box3().setFromObject(plain);
    const wall = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [
        { t: 0, y: 1 },
        { t: 2, y: 1 },
        { t: 2, y: 2 },
        { t: 4, y: 2 },
      ],
      rotation: [0, 0, Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)],
    };
    const wallGroup = d.buildFacadeAnyRow(wall);
    const wallFrame = d.facadeRowFrame({ group: wallGroup, params: wall });
    const wallRawBox = new d.THREE.Box3().setFromObject(wallGroup);
    return {
      quaternion: rotated.quaternion.toArray(),
      expectedQuaternion: rotation,
      pivotDrift: frame.pivot.distanceTo(plainBox.getCenter(new d.THREE.Vector3())),
      noRotationOrigin: plainFrame.origin.toArray(),
      baseOrigin: roof.origin,
      wallPivotY: wallFrame.pivot.y,
      wallRawCenterY: wallRawBox.getCenter(new d.THREE.Vector3()).y,
    };
  });

  expect(result.quaternion[2]).toBeCloseTo(result.expectedQuaternion[2], 4);
  expect(result.quaternion[3]).toBeCloseTo(result.expectedQuaternion[3], 4);
  expect(result.pivotDrift).toBeLessThan(0.02);
  expect(result.noRotationOrigin).toEqual(result.baseOrigin);
  expect(result.wallPivotY).toBeGreaterThan(1);
  expect(result.wallPivotY).toBeLessThan(4.5);
  expect(result.wallRawCenterY).toBeGreaterThan(10);
});

test('rotate mode shows rings and dragging rotates the row with one undo', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 2,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeAnyRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('rotate');
    const visible = d.facadeRotationHandleGroup.visible;
    const handlesHidden = !d.facadeWallHandleGroup.visible
      && !d.facadeRoofHandleGroup.visible
      && !d.facadeBaseHandleGroup.visible
      && !d.facadeBlendeHandleGroup.visible
      && !d.facadeElevationHandleGroup.visible;

    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const bounds = d.facadeRowVisibleBox(d.state.facadeRows[0]);
    const centre = bounds.getCenter(new THREE.Vector3());
    d.camera.position.set(centre.x, centre.y, centre.z + 8);
    d.controls.target.copy(centre);
    d.camera.lookAt(centre);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.facadeRotationHandleGroup.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };

    const before = d.state.facadeRows[0].params.rotation || [0, 0, 0, 1];
    const frame = d.facadeRowFrame(d.state.facadeRows[0]);
    const ring = d.facadeRotationHandleGroup.children
      .find((child) => child.userData.facadeRotationAxis === 'z');
    const radius = ring.userData.facadeRotationRadius;
    const radiusBefore = radius;
    const ringCentre = ring.userData.facadeRotationCentre || frame.centre;
    const angle = Math.PI / 9;
    const startPoint = ringCentre.clone().addScaledVector(frame.axisX, radius);
    const movedPoint = ringCentre.clone()
      .addScaledVector(frame.axisX, Math.cos(angle) * radius)
      .addScaledVector(frame.axisY, Math.sin(angle) * radius);
    const startScreen = project(startPoint);
    const movedScreen = project(movedPoint);
    const picked = d.pickFacadeRotationRing(startScreen.x, startScreen.y);
    const started = d.startFacadeRotationDrag(startScreen.x, startScreen.y);
    d.updateFacadeRotationDrag(movedScreen.x, movedScreen.y, true);
    d.finishFacadeRotationDrag();
    const after = d.state.facadeRows[0].params.rotation;
    const radiusAfter = ring.userData.facadeRotationRadius;

    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    const restored = d.state.facadeRows[0].params.rotation;
    const restoredDiff = Math.max(...after.map((value, index) => (
      Math.abs(value - (restored?.[index] ?? 0))
    )));
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('resize');
    const ringsInResize = d.facadeRotationHandleGroup.visible;
    d.setFacadeEditMode('move');
    const ringsInMove = d.facadeRotationHandleGroup.visible;
    d.setFacadeEditMode('rotate');
    d.undoHistory();
    const undone = d.state.facadeRows[0].params.rotation || [0, 0, 0, 1];

    return {
      visible,
      handles: d.facadeRotationHandleGroup.children.length,
      handlesHidden,
      started,
      pickedAxis: picked?.axis || null,
      changed: JSON.stringify(after) !== JSON.stringify(before),
      radiusBefore,
      radiusAfter,
      restored: restoredDiff < 1e-6,
      ringsInResize,
      ringsInMove,
      undone: JSON.stringify(undone) === JSON.stringify(before),
      modeActive: globalThis.document.querySelector('#btnFacadeModeRotate')
        ?.getAttribute('aria-pressed') === 'true',
    };
  });

  expect(result.visible).toBe(true);
  expect(result.handles).toBe(3);
  expect(result.handlesHidden).toBe(true);
  expect(result.started).toBe(true);
  expect(result.pickedAxis).toBe('z');
  expect(result.changed).toBe(true);
  expect(result.radiusBefore).toBeCloseTo(0.32, 2);
  expect(Math.abs(result.radiusAfter - result.radiusBefore)).toBeLessThan(0.01);
  expect(result.restored).toBe(true);
  expect(result.ringsInResize).toBe(false);
  expect(result.ringsInMove).toBe(false);
  expect(result.undone).toBe(true);
  expect(result.modeActive).toBe(true);
});

test('rotation drag opens change panel and edits angle in one undo', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeAnyRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.applyFacadeWallCut(0, {
      normal: new THREE.Vector3(0, 1, 0),
      point: new THREE.Vector3(0, 2, 0),
    });
    d.state.facadeCutMode = false;
    d.setFacadeEditMode('rotate');
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
  });

  const dragRotation = (degrees) => page.evaluate((angleDeg) => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const row = d.state.facadeRows[0];
    const bounds = d.facadeRowVisibleBox(row);
    const centre = bounds.getCenter(new THREE.Vector3());
    d.camera.position.set(centre.x, centre.y, centre.z + 8);
    d.controls.target.copy(centre);
    d.camera.lookAt(centre);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.updateFacadeRotationHandles(0);
    d.facadeRotationHandleGroup.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const frame = d.facadeRowFrame(row);
    const ring = d.facadeRotationHandleGroup.children
      .find((child) => child.userData.facadeRotationAxis === 'z');
    const radius = ring.userData.facadeRotationRadius;
    const ringCentre = ring.userData.facadeRotationCentre || frame.centre;
    const angle = THREE.MathUtils.degToRad(angleDeg);
    const startPoint = ringCentre.clone().addScaledVector(frame.axisX, radius);
    const movedPoint = ringCentre.clone()
      .addScaledVector(frame.axisX, Math.cos(angle) * radius)
      .addScaledVector(frame.axisY, Math.sin(angle) * radius);
    const startScreen = project(startPoint);
    const movedScreen = project(movedPoint);
    const started = d.startFacadeRotationDrag(startScreen.x, startScreen.y);
    d.updateFacadeRotationDrag(movedScreen.x, movedScreen.y, true);
    d.finishFacadeRotationDrag();
    return { started };
  }, degrees);

  const readRotation = () => page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const params = d.state.facadeRows[0].params;
    return {
      rotation: params.rotation || null,
      normal: params.cutPlanes?.[0]?.normal || null,
      hasPivot: Array.isArray(params.rotationPivot),
      pivot: params.rotationPivot || null,
      quaternionArray: params.rotation || [0, 0, 0, 1],
      angleDeg: THREE.MathUtils.radToDeg(
        new THREE.Quaternion().fromArray(params.rotation || [0, 0, 0, 1])
          .angleTo(new THREE.Quaternion()),
      ),
    };
  });

  const firstDrag = await dragRotation(20);
  expect(firstDrag.started).toBe(true);
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await expect(page.locator('#facadeBaseAdjustDeltaLabel')).toHaveText('Rotation');
  await expect(page.locator('#facadeBaseAdjustUnit')).toHaveText('°');
  await expect(page.locator('#facadeBaseAdjustLengthLabel')).toHaveText('Axis');
  await expect(page.locator('#facadeBaseAdjustLength')).toHaveText('Z');
  const initialValue = Number(await page.locator('#facadeBaseAdjustDelta').inputValue());
  expect(initialValue).toBeCloseTo(20, 0);

  await page.locator('#facadeBaseAdjustDelta').fill('45');
  const edited = await readRotation();
  expect(edited.quaternionArray[0]).toBeCloseTo(0, 4);
  expect(edited.quaternionArray[1]).toBeCloseTo(0, 4);
  expect(edited.quaternionArray[2]).toBeCloseTo(Math.sin(Math.PI / 8), 4);
  expect(edited.quaternionArray[3]).toBeCloseTo(Math.cos(Math.PI / 8), 4);
  expect(edited.normal[0]).toBeCloseTo(-Math.sin(Math.PI / 4), 3);
  expect(edited.normal[1]).toBeCloseTo(Math.cos(Math.PI / 4), 3);
  expect(edited.normal[2]).toBeCloseTo(0, 3);
  expect(edited.hasPivot).toBe(true);

  await page.locator('#facadeBaseAdjustDelta').press('Enter');
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => (
    globalThis.__holzDebug.state.facadeRows[0].params.rotation || null
  ))).toBeNull();
  const undone = await readRotation();
  expect(undone.normal[0]).toBeCloseTo(0, 3);
  expect(undone.normal[1]).toBeCloseTo(1, 3);
  expect(undone.normal[2]).toBeCloseTo(0, 3);
  expect(undone.hasPivot).toBe(false);

  expect((await dragRotation(20)).started).toBe(true);
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await page.locator('#facadeBaseAdjustDelta').fill('45');
  await page.keyboard.press('Escape');
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();
  const escaped = await readRotation();
  expect(escaped.rotation).toBeNull();
  expect(escaped.normal[1]).toBeCloseTo(1, 3);
  expect(escaped.hasPivot).toBe(false);

  expect((await dragRotation(20)).started).toBe(true);
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await page.locator('#facadeBaseAdjustDelta').fill('30');
  await page.keyboard.press('Control+z');
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();
  const cancelled = await readRotation();
  expect(cancelled.rotation).toBeNull();
  expect(cancelled.normal[1]).toBeCloseTo(1, 3);
  expect(cancelled.hasPivot).toBe(false);
});

test('rotation fields apply X/Y/Z and reset', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).first().click();
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      kind: 'roof',
      elementId: 'trapezblech',
      origin: [0, 4, 0],
      axisX: [1, 0, 0],
      axisY: [0, 0.2, 0.98],
      axisZ: [0, -0.98, 0.2],
      width: 2.16,
      length: 5,
      sheetWidth: 1.08,
      sheetHeight: 1,
      effectiveWidth: 1.08,
      color: '#c7d0da',
      offset: 0,
      bottomY: 4,
      gable: false,
      manualRoof: true,
      manualOffset: 0,
    };
    const group = d.buildFacadeAnyRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('rotate');
    const details = globalThis.document.querySelector('.facade-coords');
    if (details) details.open = true;
    const inputs = [...globalThis.document.querySelectorAll('.facade-rotation-field input')];
    inputs[0].value = '30';
    inputs[0].dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    const rotation = d.state.facadeRows[0].params.rotation;
    const values = [...globalThis.document.querySelectorAll('.facade-rotation-field input')]
      .map((input) => input.value);
    const reset = globalThis.document.querySelector('.facade-rotation-reset');
    reset.click();
    const resetRotation = d.state.facadeRows[0].params.rotation;
    return { rotation, values, resetRotation };
  });

  expect(result.rotation[0]).toBeCloseTo(Math.sin(Math.PI / 12), 3);
  expect(result.rotation[3]).toBeCloseTo(Math.cos(Math.PI / 12), 3);
  expect(result.values).toEqual(['30', '0', '0']);
  expect(result.resetRotation).toEqual([0, 0, 0, 1]);
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();
});

test('detail group rotation and Torblechkappe cap rotation work', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const detailParams = (x) => ({
      kind: 'blende',
      elementId: 'detail1-blende',
      origin: [x, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 0.1,
      height: 0.1,
      rowHeight: 0.1,
      effectiveWidth: 0.1,
      count: 1,
      length: 2,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      strip: true,
      cap: true,
      detail: true,
      detailKey: 'detail1',
      detailLabel: 'Detail 1',
      stretch: true,
    });
    for (const x of [0, 3]) {
      const params = detailParams(x);
      const group = d.buildFacadeAnyRow(params);
      d.state.facadeRows.push({ group, params });
    }
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('rotate');
    const detailBlock = globalThis.document.querySelector('.facade-detail-rotation');
    const detailInputs = detailBlock
      ? [...detailBlock.querySelectorAll('.facade-rotation-field input')]
      : [];
    detailInputs[0].value = '30';
    detailInputs[0].dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    const detailRotations = d.state.facadeRows.map((row) => row.params.rotation);
    d.undoHistory();
    const detailUndone = d.state.facadeRows.map((row) => row.params.rotation || null);

    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const capParams = {
      kind: 'blende',
      elementId: 'torblechkappe',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 0.55,
      height: 0.2,
      rowHeight: 0.2,
      effectiveWidth: 0.55,
      count: 1,
      length: 2,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      strip: true,
      cap: true,
      stretch: true,
    };
    const capGroup = d.buildFacadeAnyRow(capParams);
    d.state.facadeRows.push({ group: capGroup, params: capParams });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('rotate');
    const capInputs = [...globalThis.document.querySelectorAll('.facade-rotation-field input')];
    capInputs[0].value = '20';
    capInputs[0].dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    const capRotation = d.state.facadeRows[0].params.rotation;
    return {
      detailInputCount: detailInputs.length,
      detailRotations,
      detailUndone,
      capInputCount: capInputs.length,
      capRotation,
      capRings: d.facadeRotationHandleGroup.visible,
    };
  });

  expect(result.detailInputCount).toBe(3);
  for (const rotation of result.detailRotations) {
    expect(rotation[0]).toBeCloseTo(Math.sin(Math.PI / 12), 3);
    expect(rotation[3]).toBeCloseTo(Math.cos(Math.PI / 12), 3);
  }
  expect(result.detailUndone).toEqual([null, null]);
  expect(result.capInputCount).toBe(3);
  expect(result.capRotation[0]).toBeCloseTo(Math.sin(Math.PI / 18), 3);
  expect(result.capRotation[3]).toBeCloseTo(Math.cos(Math.PI / 18), 3);
  expect(result.capRings).toBe(true);
});

test('rotated row coordinates and move follow the effective frame', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).first().click();
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      kind: 'roof',
      elementId: 'trapezblech',
      origin: [0, 4, 0],
      axisX: [1, 0, 0],
      axisY: [0, 0.2, 0.98],
      axisZ: [0, -0.98, 0.2],
      width: 2.16,
      length: 5,
      sheetWidth: 1.08,
      sheetHeight: 1,
      effectiveWidth: 1.08,
      color: '#c7d0da',
      offset: 0,
      bottomY: 4,
      gable: false,
      manualRoof: true,
      manualOffset: 0,
    };
    const group = d.buildFacadeAnyRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('rotate');
    d.setFacadeRowRotationEuler(0, { x: 0, y: 0, z: 90 });

    const frameBefore = d.facadeRowFrame(d.state.facadeRows[0]);
    const worldInputs = [...globalThis.document.querySelectorAll('.facade-coord-row')[0]
      .querySelectorAll('input')];
    const worldValues = worldInputs.map((input) => Number(input.value));
    const worldDiff = Math.max(
      Math.abs(worldValues[0] - frameBefore.origin.x),
      Math.abs(worldValues[1] - frameBefore.origin.y),
      Math.abs(worldValues[2] - frameBefore.origin.z),
    );

    const targetY = frameBefore.origin.y + 1;
    worldInputs[1].value = String(targetY);
    worldInputs[1].dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    const frameAfterWorld = d.facadeRowFrame(d.state.facadeRows[0]);
    const localInputs = [...globalThis.document.querySelectorAll('.facade-coord-row')[1]
      .querySelectorAll('input')].map((input) => Number(input.value));
    const expectedLocal = d.facadeRowLocalPosition(d.state.facadeRows[0]);
    const localDiff = Math.max(
      Math.abs(localInputs[0] - Math.round(expectedLocal.x * 1000)),
      Math.abs(localInputs[1] - Math.round(expectedLocal.y * 1000)),
      Math.abs(localInputs[2] - Math.round(expectedLocal.z * 1000)),
    );

    d.setFacadeEditMode('move');
    const row = d.state.facadeRows[0];
    const bounds = d.facadeRowVisibleBox(row);
    const centre = bounds.getCenter(new THREE.Vector3());
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(centre.x, centre.y, centre.z + 8);
    d.controls.target.copy(centre);
    d.camera.lookAt(centre);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.facadeElevationHandleGroup.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const upHandle = d.facadeElevationHandleGroup.children
      .find((child) => child.userData.facadeElevationHandle?.side === 'up');
    const arrowDir = new THREE.Vector3(0, 1, 0)
      .applyQuaternion(upHandle.quaternion)
      .toArray();
    const startScreen = project(upHandle.position);
    const targetScreen = project(upHandle.position.clone().add(new THREE.Vector3(0, 1, 0)));
    const started = d.startFacadeElevationDrag(startScreen.x, startScreen.y);
    d.updateFacadeElevationDrag(targetScreen.x, targetScreen.y, true);
    d.finishFacadeElevationDrag();
    const frameAfterMove = d.facadeRowFrame(d.state.facadeRows[0]);
    const moveDelta = frameAfterMove.origin.clone().sub(frameAfterWorld.origin).toArray();

    return {
      worldDiff,
      worldAfterDelta: frameAfterWorld.origin.clone().sub(frameBefore.origin).toArray(),
      localDiff,
      started,
      arrowDir,
      moveDelta,
    };
  });

  expect(result.worldDiff).toBeLessThan(0.002);
  expect(result.worldAfterDelta[1]).toBeCloseTo(1, 2);
  expect(result.worldAfterDelta[0]).toBeCloseTo(0, 2);
  expect(result.worldAfterDelta[2]).toBeCloseTo(0, 2);
  expect(result.localDiff).toBeLessThanOrEqual(1);
  expect(result.started).toBe(true);
  expect(result.arrowDir[1]).toBeCloseTo(1, 3);
  expect(result.moveDelta[1]).toBeCloseTo(1, 2);
  expect(result.moveDelta[0]).toBeCloseTo(0, 2);
  expect(result.moveDelta[2]).toBeCloseTo(0, 2);
});

test('rotated row handles stay aligned with the rotated frame', async ({ page }) => {
  test.setTimeout(180000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).first().click();
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const setupCamera = (row) => {
      const bounds = d.facadeRowVisibleBox(row);
      const centre = bounds.getCenter(new THREE.Vector3());
      d.state.autoRotate = false;
      d.controls.autoRotate = false;
      d.controls.enabled = false;
      d.camera.position.set(centre.x, centre.y, centre.z + 12);
      d.controls.target.copy(centre);
      d.camera.lookAt(centre);
      d.controls.update();
      d.camera.updateMatrixWorld(true);
      d.renderer.render(d.scene, d.camera);
      const rect = d.renderer.domElement.getBoundingClientRect();
      return (point) => {
        const view = point.clone().project(d.camera);
        return {
          x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
          y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
        };
      };
    };
    const clearRows = () => {
      d.state.facadeRows.length = 0;
      while (d.facadeGroup.children.length) {
        d.facadeGroup.remove(d.facadeGroup.children[0]);
      }
    };

    clearRows();
    const wallParams = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 2,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const wallGroup = d.buildFacadeAnyRow(wallParams);
    d.state.facadeRows.push({ group: wallGroup, params: wallParams });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('rotate');
    d.setFacadeRowRotationEuler(0, { x: 0, y: 0, z: 90 });
    d.setFacadeEditMode('resize');
    const wallRow = d.state.facadeRows[0];
    const wallRotationBefore = [...wallRow.params.rotation];
    const wallProject = setupCamera(wallRow);
    const wallFrame = d.facadeRowFrame(wallRow);
    const wallEndHandle = d.facadeWallHandleGroup.children
      .find((child) => child.userData.facadeWallHandle?.side === 'end');
    const wallStart = wallProject(wallEndHandle.position);
    const wallTarget = wallProject(
      wallEndHandle.position.clone().addScaledVector(wallFrame.axisX, 1),
    );
    const wallStarted = d.startFacadeWallDrag(wallStart.x, wallStart.y);
    d.updateFacadeWallDrag(wallTarget.x, wallTarget.y, true);
    const wallAfterFirst = d.state.facadeRows[0].params.length;
    d.updateFacadeWallDrag(wallTarget.x, wallTarget.y, true);
    const wallAfterSecond = d.state.facadeRows[0].params.length;
    d.finishFacadeWallDrag();
    const wallAfter = d.state.facadeRows[0];
    const wallRotation = wallAfter.params.rotation || [0, 0, 0, 1];
    const wallQuaternionDiff = Math.max(
      Math.abs(wallAfter.group.quaternion.x - wallRotation[0]),
      Math.abs(wallAfter.group.quaternion.y - wallRotation[1]),
      Math.abs(wallAfter.group.quaternion.z - wallRotation[2]),
      Math.abs(wallAfter.group.quaternion.w - wallRotation[3]),
    );
    const wallResult = {
      started: wallStarted,
      before: wallParams.length,
      after: wallAfter.params.length,
      afterFirst: wallAfterFirst,
      afterSecond: wallAfterSecond,
      hasPivot: Array.isArray(wallAfter.params.rotationPivot),
      rotationSame: JSON.stringify(wallAfter.params.rotation) === JSON.stringify(wallRotationBefore),
      quaternionDiff: wallQuaternionDiff,
    };

    clearRows();
    const roofParams = {
      kind: 'roof',
      elementId: 'trapezblech',
      origin: [0, 4, 0],
      axisX: [1, 0, 0],
      axisY: [0, 0.2, 0.98],
      axisZ: [0, -0.98, 0.2],
      width: 2.16,
      length: 5,
      sheetWidth: 1.08,
      sheetHeight: 1,
      effectiveWidth: 1.08,
      color: '#c7d0da',
      offset: 0,
      bottomY: 4,
      gable: false,
      manualRoof: true,
      manualOffset: 0,
    };
    const roofGroup = d.buildFacadeAnyRow(roofParams);
    d.state.facadeRows.push({ group: roofGroup, params: roofParams });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('rotate');
    d.setFacadeRowRotationEuler(0, { x: 0, y: 0, z: 30 });
    d.setFacadeEditMode('resize');
    const roofRow = d.state.facadeRows[0];
    const roofRotationBefore = [...roofRow.params.rotation];
    const roofProject = setupCamera(roofRow);
    const roofFrame = d.facadeRowFrame(roofRow);
    const roofEndHandle = d.facadeRoofHandleGroup.children
      .find((child) => child.userData.facadeRoofHandle?.side === 'end');
    const roofStart = roofProject(roofEndHandle.position);
    const roofTarget = roofProject(
      roofEndHandle.position.clone().addScaledVector(roofFrame.axisX, 0.5),
    );
    const roofStarted = d.startFacadeRoofDrag(roofStart.x, roofStart.y);
    d.updateFacadeRoofDrag(roofTarget.x, roofTarget.y, true);
    const roofAfterFirst = d.state.facadeRows[0].params.width;
    d.updateFacadeRoofDrag(roofTarget.x, roofTarget.y, true);
    const roofAfterSecond = d.state.facadeRows[0].params.width;
    d.finishFacadeRoofDrag();
    const roofAfter = d.state.facadeRows[0];
    const roofRotation = roofAfter.params.rotation || [0, 0, 0, 1];
    const roofQuaternionDiff = Math.max(
      Math.abs(roofAfter.group.quaternion.x - roofRotation[0]),
      Math.abs(roofAfter.group.quaternion.y - roofRotation[1]),
      Math.abs(roofAfter.group.quaternion.z - roofRotation[2]),
      Math.abs(roofAfter.group.quaternion.w - roofRotation[3]),
    );
    const roofResult = {
      started: roofStarted,
      before: roofParams.width,
      after: roofAfter.params.width,
      afterFirst: roofAfterFirst,
      afterSecond: roofAfterSecond,
      hasPivot: Array.isArray(roofAfter.params.rotationPivot),
      rotationSame: JSON.stringify(roofAfter.params.rotation) === JSON.stringify(roofRotationBefore),
      quaternionDiff: roofQuaternionDiff,
    };

    return { wallResult, roofResult };
  });

  expect(result.wallResult.started).toBe(true);
  expect(result.wallResult.after).toBeGreaterThan(result.wallResult.before + 0.6);
  expect(result.wallResult.after).toBeLessThan(result.wallResult.before + 1.4);
  expect(result.wallResult.rotationSame).toBe(true);
  expect(result.wallResult.quaternionDiff).toBeLessThan(1e-4);
  expect(result.wallResult.hasPivot).toBe(true);
  expect(Math.abs(result.wallResult.afterSecond - result.wallResult.afterFirst)).toBeLessThan(0.05);
  expect(result.roofResult.started).toBe(true);
  expect(result.roofResult.after).toBeGreaterThan(result.roofResult.before + 0.3);
  expect(result.roofResult.after).toBeLessThan(result.roofResult.before + 0.7);
  expect(result.roofResult.rotationSame).toBe(true);
  expect(result.roofResult.quaternionDiff).toBeLessThan(1e-4);
  expect(result.roofResult.hasPivot).toBe(true);
  expect(Math.abs(result.roofResult.afterSecond - result.roofResult.afterFirst)).toBeLessThan(0.05);
});

test('cut follows rotated row and keeps the panel length', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeAnyRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.applyFacadeWallCut(0, {
      normal: new THREE.Vector3(0, 1, 0),
      point: new THREE.Vector3(0, 2, 0),
    });
    const beforeRow = d.state.facadeRows[0];
    const pivot = d.facadeRowVisibleBox(beforeRow).getCenter(new THREE.Vector3());
    const oldPlane = { ...beforeRow.params.cutPlanes[0] };
    const lengthBefore = d.state.facadeSheets[0].length;

    const angle = 30;
    d.setFacadeRowRotationEuler(0, { x: angle, y: 0, z: 0 });
    const afterRow = d.state.facadeRows[0];
    const newPlane = afterRow.params.cutPlanes[0];
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(
      THREE.MathUtils.degToRad(angle), 0, 0, 'XYZ',
    ));
    const expectedNormal = new THREE.Vector3().fromArray(oldPlane.normal)
      .applyQuaternion(q)
      .normalize();
    const expectedPoint = pivot.clone().add(
      new THREE.Vector3().fromArray(oldPlane.point).sub(pivot).applyQuaternion(q),
    );
    const materialCutPlanes = [];
    afterRow.group.traverse((child) => {
      const planes = child.material?.clippingPlanes || [];
      for (const plane of planes) {
        if (plane.userCut) materialCutPlanes.push(plane);
      }
    });
    const materialNormalDiff = materialCutPlanes.length
      ? Math.min(...materialCutPlanes.map((plane) => (
        plane.normal.distanceTo(expectedNormal)
      )))
      : Infinity;
    const lengthAfter = d.state.facadeSheets[0].length;

    d.undoHistory();
    const undone = d.state.facadeRows[0].params;
    return {
      oldNormal: oldPlane.normal,
      newNormal: newPlane.normal,
      expectedNormal: expectedNormal.toArray(),
      pointDiff: new THREE.Vector3().fromArray(newPlane.point).distanceTo(expectedPoint),
      materialCutCount: materialCutPlanes.length,
      materialNormalDiff,
      lengthBefore,
      lengthAfter,
      undoneRotation: undone.rotation || null,
      undoneNormal: undone.cutPlanes?.[0]?.normal || null,
    };
  });

  expect(result.newNormal[0]).toBeCloseTo(result.expectedNormal[0], 3);
  expect(result.newNormal[1]).toBeCloseTo(result.expectedNormal[1], 3);
  expect(result.newNormal[2]).toBeCloseTo(result.expectedNormal[2], 3);
  expect(result.pointDiff).toBeLessThan(0.002);
  expect(result.materialCutCount).toBeGreaterThan(0);
  expect(result.materialNormalDiff).toBeLessThan(0.002);
  expect(result.lengthAfter).toBeCloseTo(result.lengthBefore, 2);
  expect(result.undoneRotation).toBeNull();
  expect(result.undoneNormal[1]).toBeCloseTo(1, 3);
  expect(result.undoneNormal[0]).toBeCloseTo(0, 3);
});

test('moving a cut rotated row translates its cut plane', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeAnyRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.applyFacadeWallCut(0, {
      normal: new THREE.Vector3(0, 1, 0),
      point: new THREE.Vector3(0, 2, 0),
    });
    d.setFacadeRowRotationEuler(0, { x: 30, y: 0, z: 0 });
    const row = d.state.facadeRows[0];
    const beforePoint = new THREE.Vector3().fromArray(row.params.cutPlanes[0].point);
    const beforeOrigin = d.facadeRowFrame(row).origin.clone();
    const delta = new THREE.Vector3(0.5, 0.25, 0.1);
    d.setFacadeRowWorldPosition(0, beforeOrigin.clone().add(delta));
    const afterRow = d.state.facadeRows[0];
    const afterPoint = new THREE.Vector3().fromArray(afterRow.params.cutPlanes[0].point);
    return {
      pointDelta: afterPoint.clone().sub(beforePoint).toArray(),
      expectedDelta: delta.toArray(),
      rotation: afterRow.params.rotation,
      hasPivot: Array.isArray(afterRow.params.rotationPivot),
    };
  });

  expect(result.pointDelta[0]).toBeCloseTo(result.expectedDelta[0], 3);
  expect(result.pointDelta[1]).toBeCloseTo(result.expectedDelta[1], 3);
  expect(result.pointDelta[2]).toBeCloseTo(result.expectedDelta[2], 3);
  expect(result.rotation).toHaveLength(4);
  expect(result.hasPivot).toBe(true);
});

test('move drag opens change panel and edits in one undo', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  const drag = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 2,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeAnyRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('move');
    const row = d.state.facadeRows[0];
    const beforeY = d.facadeRowFrame(row).origin.y;
    const bounds = d.facadeRowVisibleBox(row);
    const centre = bounds.getCenter(new THREE.Vector3());
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(centre.x, centre.y, centre.z + 12);
    d.controls.target.copy(centre);
    d.camera.lookAt(centre);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.facadeElevationHandleGroup.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const up = d.facadeElevationHandleGroup.children
      .find((child) => child.userData.facadeElevationHandle?.side === 'up');
    const start = project(up.position);
    const target = project(up.position.clone().add(new THREE.Vector3(0, 1, 0)));
    const started = d.startFacadeElevationDrag(start.x, start.y);
    d.updateFacadeElevationDrag(target.x, target.y, true);
    d.finishFacadeElevationDrag();
    const afterDragY = d.facadeRowFrame(d.state.facadeRows[0]).origin.y;
    return { started, beforeY, afterDragY };
  });

  expect(drag.started).toBe(true);
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await expect(page.locator('#facadeBaseAdjustDeltaLabel')).toHaveText('Move');
  const initialValue = Number(await page.locator('#facadeBaseAdjustDelta').inputValue());
  expect(initialValue).toBeCloseTo((drag.afterDragY - drag.beforeY) * 1000, 0);

  await page.locator('#facadeBaseAdjustDelta').fill('1500');
  const editedY = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return d.facadeRowFrame(d.state.facadeRows[0]).origin.y;
  });
  expect(editedY - drag.beforeY).toBeCloseTo(1.5, 2);
  await page.locator('#facadeBaseAdjustDelta').press('Enter');
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => (
    globalThis.__holzDebug.facadeRowFrame(globalThis.__holzDebug.state.facadeRows[0]).origin.y
  ))).toBeCloseTo(drag.beforeY, 2);

  const secondDrag = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.setFacadeEditMode('move');
    d.camera.updateMatrixWorld(true);
    d.facadeElevationHandleGroup.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const up = d.facadeElevationHandleGroup.children
      .find((child) => child.userData.facadeElevationHandle?.side === 'up');
    const start = project(up.position);
    const target = project(up.position.clone().add(new THREE.Vector3(0, 1, 0)));
    d.startFacadeElevationDrag(start.x, start.y);
    d.updateFacadeElevationDrag(target.x, target.y, true);
    d.finishFacadeElevationDrag();
    return d.facadeRowFrame(d.state.facadeRows[0]).origin.y;
  });
  expect(secondDrag - drag.beforeY).toBeCloseTo(1, 2);
  await page.locator('#facadeBaseAdjustDelta').fill('200');
  await page.keyboard.press('Escape');
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();
  await expect.poll(() => page.evaluate(() => (
    globalThis.__holzDebug.facadeRowFrame(globalThis.__holzDebug.state.facadeRows[0]).origin.y
  ))).toBeCloseTo(drag.beforeY, 2);
});

test('roof width drag opens change panel and edits width in one undo', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).first().click();
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  const drag = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      kind: 'roof',
      elementId: 'trapezblech',
      origin: [0, 4, 0],
      axisX: [1, 0, 0],
      axisY: [0, 0.2, 0.98],
      axisZ: [0, -0.98, 0.2],
      width: 2.16,
      length: 5,
      sheetWidth: 1.08,
      sheetHeight: 1,
      effectiveWidth: 1.08,
      color: '#c7d0da',
      offset: 0,
      bottomY: 4,
      gable: false,
      manualRoof: true,
      manualOffset: 0,
    };
    const group = d.buildFacadeAnyRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('resize');
    const row = d.state.facadeRows[0];
    const bounds = d.facadeRowVisibleBox(row);
    const centre = bounds.getCenter(new THREE.Vector3());
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(centre.x, centre.y, centre.z + 12);
    d.controls.target.copy(centre);
    d.camera.lookAt(centre);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const frame = d.facadeRowFrame(row);
    const handle = d.facadeRoofHandleGroup.children
      .find((child) => child.userData.facadeRoofHandle?.side === 'end');
    const start = project(handle.position);
    const target = project(handle.position.clone().addScaledVector(frame.axisX, 0.5));
    const started = d.startFacadeRoofDrag(start.x, start.y);
    d.updateFacadeRoofDrag(target.x, target.y, true);
    d.finishFacadeRoofDrag();
    return { started, before: params.width, after: d.state.facadeRows[0].params.width };
  });

  expect(drag.started).toBe(true);
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await expect(page.locator('#facadeBaseAdjustDeltaLabel')).toHaveText('Width');
  const initialValue = Number(await page.locator('#facadeBaseAdjustDelta').inputValue());
  expect(initialValue).toBeCloseTo((drag.after - drag.before) * 1000, 0);
  await page.locator('#facadeBaseAdjustDelta').fill('800');
  const editedWidth = await page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.width);
  expect(editedWidth).toBeCloseTo(drag.before + 0.8, 2);
  await page.locator('#facadeBaseAdjustDelta').press('Enter');
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.width))
    .toBeCloseTo(drag.before, 2);
});

test('wall length drag opens change panel and edits length in one undo', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  const drag = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeAnyRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('resize');
    const row = d.state.facadeRows[0];
    const bounds = d.facadeRowVisibleBox(row);
    const centre = bounds.getCenter(new THREE.Vector3());
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(centre.x, centre.y, centre.z + 12);
    d.controls.target.copy(centre);
    d.camera.lookAt(centre);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const frame = d.facadeRowFrame(row);
    const handle = d.facadeWallHandleGroup.children
      .find((child) => child.userData.facadeWallHandle?.side === 'end');
    const start = project(handle.position);
    const target = project(handle.position.clone().addScaledVector(frame.axisX, 1));
    const started = d.startFacadeWallDrag(start.x, start.y);
    d.updateFacadeWallDrag(target.x, target.y, true);
    d.finishFacadeWallDrag();
    return { started, before: params.length, after: d.state.facadeRows[0].params.length };
  });

  expect(drag.started).toBe(true);
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await expect(page.locator('#facadeBaseAdjustDeltaLabel')).toHaveText('Extension');
  const initialValue = Number(await page.locator('#facadeBaseAdjustDelta').inputValue());
  expect(initialValue).toBeCloseTo((drag.after - drag.before) * 1000, 0);
  await page.locator('#facadeBaseAdjustDelta').fill('1500');
  const editedLength = await page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.length);
  expect(editedLength).toBeCloseTo(drag.before + 1.5, 2);
  await page.locator('#facadeBaseAdjustDelta').press('Enter');
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.length))
    .toBeCloseTo(drag.before, 2);
});

test('wall height and roof eave change panels refine dimensions', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 2,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeAnyRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('resize');
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const bounds = d.facadeRowVisibleBox(d.state.facadeRows[0]);
    const centre = bounds.getCenter(new THREE.Vector3());
    d.camera.position.set(centre.x, centre.y, centre.z + 12);
    d.controls.target.copy(centre);
    d.camera.lookAt(centre);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
  });

  const wallDrag = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const row = d.state.facadeRows[0];
    d.setFacadeEditMode('resize');
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const frame = d.facadeRowFrame(row);
    const mid = frame.origin.clone()
      .addScaledVector(frame.axisX, Number(row.params.length) / 2);
    const handle = d.facadeWallHandleGroup.children
      .find((child) => child.userData.facadeWallHandle?.side === 'top');
    const start = project(handle.position);
    const target = project(new THREE.Vector3(mid.x, frame.origin.y + 4, mid.z));
    const beforeHeight = Number(row.params.manualHeight);
    const started = d.startFacadeWallDrag(start.x, start.y);
    d.updateFacadeWallDrag(target.x, target.y, true);
    d.finishFacadeWallDrag();
    return { started, beforeHeight, afterHeight: Number(d.state.facadeRows[0].params.manualHeight) };
  });

  expect(wallDrag.started).toBe(true);
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await expect(page.locator('#facadeBaseAdjustDeltaLabel')).toHaveText('Height');
  await page.locator('#facadeBaseAdjustDelta').fill('1500');
  await expect.poll(() => page.evaluate(() => (
    globalThis.__holzDebug.state.facadeRows[0].params.manualHeight
  ))).toBeCloseTo(wallDrag.beforeHeight + 1.5, 2);
  await page.keyboard.press('Enter');
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.clearFacadeRows();
    const params = {
      kind: 'roof',
      elementId: 'trapezblech',
      origin: [0, 4, 0],
      axisX: [1, 0, 0],
      axisY: [0, 0.2, 0.98],
      axisZ: [0, 0.98, -0.2],
      width: 4,
      length: 3,
      sheetWidth: 2.16,
      sheetHeight: 1,
      effectiveWidth: 2.16,
      color: '#c7d0da',
      offset: 0,
      bottomY: 4,
      gable: false,
      manualRoof: true,
      manualOffset: 0,
    };
    const group = d.buildFacadeRoof(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('resize');
    d.camera.position.set(0, 4, 12);
    d.controls.target.set(0, 4, 0);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
  });

  const roofDrag = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    d.setFacadeEditMode('resize');
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const frame = d.facadeRowFrame(row);
    const handle = d.facadeRoofHandleGroup.children
      .find((child) => child.userData.facadeRoofHandle?.side === 'eave');
    const start = project(handle.position);
    const target = project(frame.origin.clone().addScaledVector(frame.axisY, -1));
    const beforeLength = Number(row.params.length);
    const started = d.startFacadeRoofDrag(start.x, start.y);
    d.updateFacadeRoofDrag(target.x, target.y, true);
    d.finishFacadeRoofDrag();
    return { started, beforeLength, afterLength: Number(d.state.facadeRows[0].params.length) };
  });

  expect(roofDrag.started).toBe(true);
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await expect(page.locator('#facadeBaseAdjustDeltaLabel')).toHaveText('Extension');
  await page.locator('#facadeBaseAdjustDelta').fill('2000');
  await expect.poll(() => page.evaluate(() => (
    globalThis.__holzDebug.state.facadeRows[0].params.length
  ))).toBeCloseTo(roofDrag.beforeLength + 2, 2);
});

test('change panel commits on close and outside click', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeAnyRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('resize');
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    const bounds = d.facadeRowVisibleBox(d.state.facadeRows[0]);
    const centre = bounds.getCenter(new THREE.Vector3());
    d.camera.position.set(centre.x, centre.y, centre.z + 12);
    d.controls.target.copy(centre);
    d.camera.lookAt(centre);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
  });

  const dragEnd = () => page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    d.setFacadeEditMode('resize');
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const frame = d.facadeRowFrame(row);
    const handle = d.facadeWallHandleGroup.children
      .find((child) => child.userData.facadeWallHandle?.side === 'end');
    const start = project(handle.position);
    const target = project(handle.position.clone().addScaledVector(frame.axisX, 1));
    const beforeLength = row.params.length;
    const started = d.startFacadeWallDrag(start.x, start.y);
    d.updateFacadeWallDrag(target.x, target.y, true);
    d.finishFacadeWallDrag();
    return { started, beforeLength, afterLength: d.state.facadeRows[0].params.length };
  });

  const first = await dragEnd();
  expect(first.started).toBe(true);
  expect(first.afterLength).toBeGreaterThan(first.beforeLength + 0.5);
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await page.locator('#facadeBaseAdjustDelta').fill('1200');
  await page.locator('#btnFacadeBaseAdjustClose').click();
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.length))
    .toBeCloseTo(first.beforeLength + 1.2, 2);

  const second = await dragEnd();
  expect(second.started).toBe(true);
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await page.locator('#facadeBaseAdjustDelta').fill('1500');
  await page.mouse.click(12, 12);
  await expect(page.locator('#facadeBaseAdjust')).toBeHidden();
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.length))
    .toBeCloseTo(second.beforeLength + 1.5, 2);
});

test('manual wall cut action is visible and keeps cutting', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const setup = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.state.facadeExpandedRows.delete(0);
    d.refreshFacadeSheets(true);
    return {
      headerButton: Boolean(globalThis.document.querySelector('.facade-row-cut')),
      cutButton: Boolean(globalThis.document.querySelector('.facade-cut-btn')),
      collapsed: globalThis.document.querySelector('.facade-elements-group')?.classList.contains('collapsed'),
    };
  });

  expect(setup.headerButton).toBe(true);
  expect(setup.cutButton).toBe(true);
  expect(setup.collapsed).toBe(true);

  await page.locator('.facade-row-cut').click();
  const afterStart = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    globalThis.document.querySelector('#btnFacadeSheets')?.click();
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    return {
      cutMode: d.state.facadeCutMode,
      panelOpen: globalThis.document.querySelector('#facadeElementsPanel').classList.contains('open'),
      handlesVisible: d.facadeWallHandleGroup.visible,
    };
  });
  expect(afterStart.cutMode).toBe(true);
  expect(afterStart.panelOpen).toBe(false);
  expect(afterStart.handlesVisible).toBe(false);

  const afterCuts = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.applyFacadeWallCut(0, {
      normal: new d.THREE.Vector3(0, 1, 0),
      point: new d.THREE.Vector3(0, 2, 0),
    });
    d.applyFacadeWallCut(0, {
      normal: new d.THREE.Vector3(1, 0, 0),
      point: new d.THREE.Vector3(3, 0, 0),
    });
    return {
      cutCount: d.state.facadeRows[0].params.cutPlanes.length,
      countLabel: globalThis.document.querySelector('.facade-cut-btn .facade-color-name')?.textContent || '',
      clearButton: Boolean(globalThis.document.querySelector('.facade-cut-clear')),
      stage: d.state.facadeCutStage,
      cutMode: d.state.facadeCutMode,
      handlesVisible: d.facadeWallHandleGroup.visible,
    };
  });
  expect(afterCuts.cutCount).toBe(2);
  expect(afterCuts.countLabel).toBe('× 2');
  expect(afterCuts.clearButton).toBe(true);
  expect(afterCuts.stage).toBe('plane');
  expect(afterCuts.cutMode).toBe(true);
  expect(afterCuts.handlesVisible).toBe(false);

  const cleared = await page.evaluate(() => {
    globalThis.document.querySelector('.facade-cut-clear')?.click();
    return {
      cuts: globalThis.__holzDebug.state.facadeRows[0].params.cutPlanes,
      clearButton: Boolean(globalThis.document.querySelector('.facade-cut-clear')),
      handlesVisible: globalThis.__holzDebug.facadeWallHandleGroup.visible,
    };
  });
  expect(cleared.cuts).toBeUndefined();
  expect(cleared.clearButton).toBe(false);
  expect(cleared.handlesVisible).toBe(false);

  await page.evaluate(() => globalThis.__holzDebug.startFacadeWallCut(0));
  await page.keyboard.press('Escape');
  const restored = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      cutMode: d.state.facadeCutMode,
      facadeMode: d.state.facadeMode,
      panelOpen: globalThis.document.querySelector('#facadeElementsPanel').classList.contains('open'),
      handlesVisible: d.facadeWallHandleGroup.visible,
      handleRow: d.state.facadeWallHandleRow,
    };
  });
  expect(restored.cutMode).toBe(false);
  expect(restored.facadeMode).toBe(true);
  expect(restored.panelOpen).toBe(true);
  expect(restored.handlesVisible).toBe(true);
  expect(restored.handleRow).toBe(0);
});

test('manual wall cut preview shows the plane and the sheet line', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.startFacadeWallCut(0);

    let picked = null;
    let pickedScreen = null;
    const rect = d.renderer.domElement.getBoundingClientRect();
    outer:
    for (let gy = 0.15; gy <= 0.85; gy += 0.1) {
      for (let gx = 0.15; gx <= 0.85; gx += 0.1) {
        const x = rect.left + rect.width * gx;
        const y = rect.top + rect.height * gy;
        const hit = d.pickFacadeCutPlaneAt(x, y);
        if (hit) {
          picked = hit;
          pickedScreen = { x, y };
          break outer;
        }
      }
    }
    if (pickedScreen) d.updateFacadeWallCutCursor(pickedScreen.x, pickedScreen.y);
    const hoverPreview = d.scene.getObjectByName('Facade cut preview');
    const hoverVisible = hoverPreview?.visible === true;

    let hiddenPick = 'not-run';
    if (pickedScreen) {
      const visibilities = d.state.elements.map((element) => ({
        object: element.object,
        visible: element.object.visible,
      }));
      for (const entry of visibilities) entry.object.visible = false;
      hiddenPick = d.pickFacadeCutPlaneAt(pickedScreen.x, pickedScreen.y);
      for (const entry of visibilities) entry.object.visible = entry.visible;
    }

    const shown = d.showFacadeWallCutPreview(
      new d.THREE.Vector3(0, 3, 0),
      new d.THREE.Vector3(0, 1, 0),
    );
    const preview = d.scene.getObjectByName('Facade cut preview');
    const line = preview?.getObjectByName('Facade cut preview line');
    const plane = preview?.getObjectByName('Facade cut preview plane');
    const visible = preview?.visible;
    const lineCount = line?.geometry?.attributes?.position?.count || 0;
    const planeScale = plane?.scale?.x || 0;
    d.clearFacadeWallCutPreview();
    const hidden = preview?.visible === false;

    d.state.facadeRows[0].group.visible = false;
    const hiddenRowShown = d.showFacadeWallCutPreview(
      new d.THREE.Vector3(0, 3, 0),
      new d.THREE.Vector3(0, 1, 0),
    );
    const hiddenRowVisible = preview?.visible === true;
    d.state.facadeRows[0].group.visible = true;

    return {
      picked: Boolean(picked),
      hoverVisible,
      hiddenPick,
      shown,
      visible,
      lineCount,
      planeScale,
      hidden,
      hiddenRowShown,
      hiddenRowVisible,
    };
  });

  expect(result.picked).toBe(true);
  expect(result.hoverVisible).toBe(true);
  expect(result.hiddenPick).toBeNull();
  expect(result.shown).toBe(true);
  expect(result.visible).toBe(true);
  expect(result.lineCount).toBeGreaterThan(0);
  expect(result.planeScale).toBeGreaterThan(1);
  expect(result.hidden).toBe(true);
  expect(result.hiddenRowShown).toBe(false);
  expect(result.hiddenRowVisible).toBe(false);
});

test('manual wall cut planes survive snapshot restore', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeRow(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);

    d.applyFacadeWallCut(0, {
      normal: new d.THREE.Vector3(0, 1, 0),
      point: new d.THREE.Vector3(0, 2, 0),
    });
    d.applyFacadeWallCut(0, {
      normal: new d.THREE.Vector3(1, 0, 0),
      point: new d.THREE.Vector3(3, 0, 0),
    });

    const planeCount = () => d.state.facadeRows[0].group.children
      .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((sheet) => (sheet.material.clippingPlanes || []).length);
    const beforePlanes = planeCount();
    const snapshot = d.createFacadeSnapshot();
    const savedCuts = snapshot.rows[0].cutPlanes?.length || 0;
    d.clearFacadeRows();
    const restored = await d.restoreFacadeProject(snapshot);
    const restoredRow = d.state.facadeRows[0];
    const restoredCuts = restoredRow?.params?.cutPlanes?.length || 0;
    const restoredPlanes = planeCount();

    return {
      savedCuts,
      restoredCuts,
      restoredRows: restored.rows,
      beforePlanes,
      restoredPlanes,
    };
  });

  expect(result.savedCuts).toBe(2);
  expect(result.restoredCuts).toBe(2);
  expect(result.restoredRows).toBe(1);
  expect(result.restoredPlanes).toEqual(result.beforePlanes);
});

test('automatic roof ignores OSB occlusion and lower purlin sections', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean(globalThis.__holzDebug), null, { timeout: 30000 });

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const overlay = globalThis.document.getElementById('libraryOverlay');
    if (overlay?.getAttribute('aria-hidden') === 'false') {
      globalThis.document.getElementById('btnLibraryClose')?.click();
    }

    d.state.elements = [];
    d.state.elementByObject = new Map();
    d.state.batches = [];
    d.state.unbatchedElements = [];
    d.state.groundY = 0;

    const addBox = (x, y, z, sx, sy, sz, label, name) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(sx, sy, sz),
        new THREE.MeshBasicMaterial(),
      );
      mesh.position.set(x, y, z);
      d.scene.add(mesh);
      mesh.updateMatrixWorld(true);
      const element = { object: mesh, name, group: { label } };
      d.state.elements.push(element);
      d.state.elementByObject.set(mesh, element);
      return element;
    };

    for (let index = 0; index < 4; index += 1) {
      addBox(0, 5 + index * 0.4, index * 2, 8, 0.16, 0.1, 'Koppelpfetten WD2', `Main ${index}`);
    }
    for (let index = 0; index < 4; index += 1) {
      addBox(0, 2 + index * 0.2, 7 + index * 2, 8, 0.16, 0.1, 'Koppelpfetten WD2', `Low ${index}`);
    }
    const osb = addBox(0, 4, 5, 8, 3, 0.05, 'OSB', 'Board');

    d.prepareFacadeTargets();
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(0, 4, 15);
    d.controls.target.set(0, 4, 0);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const target = new THREE.Vector3(0, 5.08, 0);
    const view = target.clone().project(d.camera);
    const screen = {
      x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
    };

    const blocked = d.pickFacadeRoofPoint(screen.x, screen.y);
    osb.object.visible = false;
    const purlin = d.pickFacadeRoofPoint(screen.x, screen.y);
    osb.object.visible = true;

    const widthAxis = new THREE.Vector3(1, 0, 0);
    const beamA = new THREE.Vector3(-3, 5.5, 0);
    const beamB = new THREE.Vector3(3, 5.5, 0);
    const section = { y: 5.5, band: 1.8 };
    const banded = d.facadeRoofBeamProfile(beamA, beamB, widthAxis, 12, section) || [];
    const full = d.facadeRoofBeamProfile(beamA, beamB, widthAxis, 12, null) || [];

    return {
      targetCount: d.state.facadePurlinTargets.length,
      blocked: blocked === null,
      purlin: purlin?.element?.group?.label || null,
      bandedCount: banded.length,
      fullCount: full.length,
      bandedMin: banded.length ? Math.min(...banded.map((point) => point.y)) : null,
      fullMin: full.length ? Math.min(...full.map((point) => point.y)) : null,
    };
  });

  expect(result.targetCount).toBeGreaterThanOrEqual(4);
  expect(result.blocked).toBe(true);
  expect(result.purlin).toBe('Koppelpfetten WD2');
  expect(result.bandedCount).toBeGreaterThanOrEqual(3);
  expect(result.fullCount).toBeGreaterThan(result.bandedCount);
  expect(result.bandedMin).toBeGreaterThan(4.5);
  expect(result.fullMin).toBeLessThan(3);
});

test('manual roof placement uses two eave points and a slope point', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/purlin-roof/gable.obj',
    'tests/fixtures/purlin-roof/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  const card = page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).first();
  await card.locator('.facade-manual-wall-btn').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeRoofManualMode === true,
    null,
    { timeout: 15000 },
  );

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(0, 9, 10);
    d.controls.target.set(0, 4.5, 1.5);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const startHit = {
      point: new d.THREE.Vector3(-3, 4.51, 3),
      normal: new d.THREE.Vector3(0, 1, 0),
    };
    const endHit = {
      point: new d.THREE.Vector3(3, 4.51, 3),
      normal: new d.THREE.Vector3(0, 1, 0),
    };
    const eaveFrame = d.facadeManualRoofEaveFrame(startHit, endHit);
    const frame = d.facadeManualRoofFrame(eaveFrame, {
      point: new d.THREE.Vector3(0, 4.81, 1),
      normal: new d.THREE.Vector3(0, 1, 0),
    });
    d.state.facadeRoofManual = { startHit, endHit, eaveFrame, frame };
    d.confirmFacadeManualRoof();

    const row = d.state.facadeRows[d.state.facadeRows.length - 1];
    const params = row?.params || null;
    const axisX = params ? new d.THREE.Vector3().fromArray(params.axisX) : null;
    const axisY = params ? new d.THREE.Vector3().fromArray(params.axisY) : null;
    const axisZ = params ? new d.THREE.Vector3().fromArray(params.axisZ) : null;
    return {
      rows: d.state.facadeRows.length,
      manualRoof: params?.manualRoof === true,
      headerCut: Boolean(globalThis.document.querySelector('.facade-row-cut')),
      settingsCut: Boolean(globalThis.document.querySelector('.facade-cut-btn')),
      kind: params?.kind,
      width: params?.width,
      length: params?.length,
      origin: params?.origin,
      orthogonal: axisX && axisY && axisZ
        ? Math.abs(axisX.dot(axisY)) < 0.02
          && Math.abs(axisX.dot(axisZ)) < 0.02
          && Math.abs(axisY.dot(axisZ)) < 0.02
        : false,
      axisY: axisY?.toArray() || null,
      axisZ: axisZ?.toArray() || null,
    };
  });

  expect(result.rows).toBe(1);
  expect(result.manualRoof).toBe(true);
  expect(result.headerCut).toBe(true);
  expect(result.settingsCut).toBe(true);
  expect(result.kind).toBe('roof');
  expect(result.width).toBeGreaterThan(5.7);
  expect(result.width).toBeLessThan(6.3);
  expect(result.length).toBeGreaterThan(1.5);
  expect(result.orthogonal).toBe(true);
  expect(result.axisY[1]).toBeGreaterThan(0.1);
  expect(result.axisZ[1]).toBeGreaterThan(0);
  expect(result.origin[1]).toBeCloseTo(4.51, 2);
});

test('manual roof third point can be chosen in empty space', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  const card = page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).first();
  await card.locator('.facade-manual-wall-btn').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeRoofManualMode === true,
    null,
    { timeout: 15000 },
  );

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const startHit = { point: new THREE.Vector3(-3, 4.51, 3), normal: new THREE.Vector3(0, 1, 0) };
    const endHit = { point: new THREE.Vector3(3, 4.51, 3), normal: new THREE.Vector3(0, 1, 0) };
    const eaveFrame = d.facadeManualRoofEaveFrame(startHit, endHit);
    d.state.facadeRoofManual = { startHit, endHit, eaveFrame };
    d.state.facadeRoofManualStage = 'slope';
    const candidates = [
      [640, 20], [1200, 20], [20, 20], [640, 80], [100, 100], [1180, 100],
    ];
    let chosen = null;
    for (const [x, y] of candidates) {
      if (d.pickFacadeManualRoofPoint(x, y)) continue;
      const projected = d.projectFacadeManualRoofSlopePoint(eaveFrame, x, y);
      if (!projected || projected.point.y <= eaveFrame.eaveY + 0.1) continue;
      chosen = { x, y, point: projected.point.toArray() };
      break;
    }
    if (chosen) d.handleFacadeManualRoofClick(chosen.x, chosen.y);
    const row = d.state.facadeRows[d.state.facadeRows.length - 1];
    return {
      chosen: Boolean(chosen),
      chosenPoint: chosen?.point || null,
      rows: d.state.facadeRows.length,
      manualRoof: row?.params?.manualRoof === true,
      axisY: row?.params?.axisY || null,
    };
  });

  expect(result.chosen).toBe(true);
  expect(result.rows).toBe(1);
  expect(result.manualRoof).toBe(true);
  expect(result.axisY[1]).toBeGreaterThan(0);
});

test('manual roof third point may be below the eave', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  const card = page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).first();
  await card.locator('.facade-manual-wall-btn').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeRoofManualMode === true,
    null,
    { timeout: 15000 },
  );

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const startHit = { point: new THREE.Vector3(-3, 4.51, 3), normal: new THREE.Vector3(0, 1, 0) };
    const endHit = { point: new THREE.Vector3(3, 4.51, 3), normal: new THREE.Vector3(0, 1, 0) };
    const eaveFrame = d.facadeManualRoofEaveFrame(startHit, endHit);
    const frame = d.facadeManualRoofFrame(eaveFrame, {
      point: new THREE.Vector3(0, 3.5, 1),
      normal: new THREE.Vector3(0, 1, 0),
    });
    d.state.facadeRoofManual = { startHit, endHit, eaveFrame, frame };
    d.confirmFacadeManualRoof();
    const row = d.state.facadeRows[d.state.facadeRows.length - 1];
    return {
      frame: Boolean(frame),
      rows: d.state.facadeRows.length,
      axisY: row?.params?.axisY || null,
    };
  });

  expect(result.frame).toBe(true);
  expect(result.rows).toBe(1);
  expect(result.axisY[1]).toBeLessThan(-0.1);
});

test('Torblechkappe gets move handles, coordinates, size, and cuts', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Torblechkappe' }).first().click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeTorblechMode === true,
    null,
    { timeout: 15000 },
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const info = d.state.facadeGeometries?.torblechkappe;
    if (!info) return { error: 'no torblechkappe geometry' };
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const width = info.base?.width || d.state.facadeBase?.width || 0.55;
    const height = info.base?.height || d.state.facadeBase?.height || 0.38;
    const params = {
      kind: 'blende',
      elementId: 'torblechkappe',
      origin: [0, 2, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width,
      height,
      rowHeight: height,
      effectiveWidth: width,
      count: 1,
      length: 2,
      bottomY: 2,
      offset: 0,
      color: '#c7d0da',
      strip: true,
      cap: true,
      stretch: true,
    };
    const group = d.buildFacadeCap(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    const panel = globalThis.document.getElementById('facadeModePanel');
    const panelVisible = panel ? !panel.hidden : false;
    const resizeActive = globalThis.document.getElementById('btnFacadeModeResize')
      ?.getAttribute('aria-pressed') === 'true';
    const cutEnabled = globalThis.document.getElementById('btnFacadeModeCut')?.disabled === false;
    d.setFacadeEditMode('move');
    const elevationVisible = d.facadeElevationHandleGroup.visible;
    const beforeY = d.state.facadeRows[0].params.origin[1];

    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(0, 2, 8);
    d.controls.target.set(0, 2, 0);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.facadeElevationHandleGroup.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const upHandle = d.facadeElevationHandleGroup.children
      .find((child) => child.userData.facadeElevationHandle?.side === 'up');
    const screen = project(upHandle.position);
    const box = new THREE.Box3().setFromObject(d.state.facadeRows[0].group);
    const center = box.getCenter(new THREE.Vector3());
    const target = project(center.clone().setY(center.y + 1));
    const started = d.startFacadeElevationDrag(screen.x, screen.y);
    d.updateFacadeElevationDrag(target.x, target.y, true);
    d.finishFacadeElevationDrag();
    const afterDragY = d.state.facadeRows[0].params.origin[1];

    d.setFacadeEditMode('resize');
    const worldY = globalThis.document.querySelectorAll('.facade-coord-row')[0]
      ?.querySelectorAll('input')[1];
    worldY.value = String(afterDragY + 1);
    worldY.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    const afterWorldY = d.state.facadeRows[0].params.origin[1];

    const localY = globalThis.document.querySelectorAll('.facade-coord-row')[1]
      ?.querySelectorAll('input')[1];
    localY.value = String(Math.round((afterWorldY + 0.5) * 1000));
    localY.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    const afterLocalY = d.state.facadeRows[0].params.origin[1];

    const lengthInput = globalThis.document.querySelectorAll('.facade-coord-row')[2]
      ?.querySelectorAll('input')[0];
    lengthInput.value = '4';
    lengthInput.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    const afterLength = d.state.facadeRows[0].params.length;

    d.startFacadeWallCut(0);
    d.applyFacadeWallCut(0, {
      normal: new THREE.Vector3(0, 1, 0),
      point: new THREE.Vector3(0, 3, 0),
    });
    const cutRow = d.state.facadeRows[0];
    const cutPlanes = cutRow.group.children
      .filter((child) => child.userData.facadeSheet)
      .map((sheet) => (sheet.material.clippingPlanes || []).length);
    d.removeFacadeWallCuts(0);
    const removedCuts = d.state.facadeRows[0].params.cutPlanes || [];

    return {
      panelVisible,
      editRow: d.state.facadeEditRow,
      editMode: d.state.facadeEditMode,
      cutMode: d.state.facadeCutMode,
      rowCount: d.state.facadeRows.length,
      resizeActive,
      cutEnabled,
      elevationVisible,
      started,
      beforeY,
      afterDragY,
      afterWorldY,
      afterLocalY,
      afterLength,
      cutPlanes,
      removedCuts,
    };
  });

  expect(result.error).toBeUndefined();
  expect(result.panelVisible).toBe(true);
  expect(result.resizeActive).toBe(true);
  expect(result.cutEnabled).toBe(true);
  expect(result.elevationVisible).toBe(true);
  expect(result.started).toBe(true);
  expect(result.afterDragY).toBeGreaterThan(result.beforeY + 0.2);
  expect(result.afterWorldY).toBeGreaterThan(result.afterDragY + 0.5);
  expect(result.afterLocalY).toBeGreaterThan(result.afterWorldY + 0.2);
  expect(result.afterLength).toBe(4);
  expect(result.cutPlanes.length).toBeGreaterThan(0);
  expect(result.cutPlanes.every((count) => count > 0)).toBe(true);
  expect(result.removedCuts).toEqual([]);
});

test('manual roof can grow beyond 49 sheets and keeps the saved width', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).first().click();
  await page.waitForTimeout(600);

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      kind: 'roof',
      elementId: 'trapezblech',
      origin: [0, 4, 0],
      axisX: [1, 0, 0],
      axisY: [0, 0.2, 0.98],
      axisZ: [0, 0.98, -0.2],
      width: 8,
      length: 5,
      sheetWidth: 1.08,
      sheetHeight: 1,
      effectiveWidth: 1.035,
      color: '#c7d0da',
      offset: 0,
      bottomY: 4,
      gable: false,
      manualRoof: true,
      manualOffset: 0,
    };
    const group = d.buildFacadeRoof(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeRoofGeometry(0, { width: 60, length: 8 });
    const widened = d.state.facadeRows[0];
    const sheets = widened.group.children.filter((child) => child.userData.facadeSheet);
    const snapshot = d.createFacadeSnapshot();
    const savedWidth = snapshot.rows[0].width;
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    const restoredWidth = d.state.facadeRows[0].params.width;
    return {
      width: widened.params.width,
      sheetCount: sheets.length,
      savedWidth,
      restoredWidth,
    };
  });

  expect(result.width).toBe(60);
  expect(result.sheetCount).toBeGreaterThan(49);
  expect(result.savedWidth).toBe(60);
  expect(result.restoredWidth).toBe(60);
});

test('manual roof handles change width, length, and normal offset', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).first().click();
  await page.waitForTimeout(600);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      kind: 'roof',
      elementId: 'trapezblech',
      origin: [0, 4, 0],
      axisX: [1, 0, 0],
      axisY: [0, 0.2, 0.98],
      axisZ: [0, 0.98, -0.2],
      width: 4,
      length: 3,
      sheetWidth: 2.16,
      sheetHeight: 1,
      effectiveWidth: 2.16,
      color: '#c7d0da',
      offset: 0,
      bottomY: 4,
      gable: false,
      manualRoof: true,
      manualOffset: 0,
    };
    const group = d.buildFacadeRoof(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(0, 4, 12);
    d.controls.target.set(0, 4, 0);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.facadeRoofHandleGroup.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const handle = (side) => d.facadeRoofHandleGroup.children
      .find((child) => child.userData.facadeRoofHandle?.side === side);
    const started = [];
    const before = d.state.facadeRows[0].params;
    const endScreen = project(handle('end').position);
    const endTarget = project(new THREE.Vector3(6, 4, 0));
    started.push(d.startFacadeRoofDrag(endScreen.x, endScreen.y));
    d.updateFacadeRoofDrag(endTarget.x, endTarget.y, true);
    d.finishFacadeRoofDrag();
    const afterWidth = d.state.facadeRows[0].params;

    const mid = new THREE.Vector3().fromArray(afterWidth.origin)
      .addScaledVector(new THREE.Vector3().fromArray(afterWidth.axisX), afterWidth.width / 2);
    const ridgeTarget = mid.clone()
      .addScaledVector(new THREE.Vector3().fromArray(afterWidth.axisY), 4);
    const ridgeScreen = project(handle('ridge').position);
    const ridgeProjected = project(ridgeTarget);
    started.push(d.startFacadeRoofDrag(ridgeScreen.x, ridgeScreen.y));
    d.updateFacadeRoofDrag(ridgeProjected.x, ridgeProjected.y, true);
    d.finishFacadeRoofDrag();
    const afterLength = d.state.facadeRows[0].params;

    const mid2 = new THREE.Vector3().fromArray(afterLength.origin)
      .addScaledVector(new THREE.Vector3().fromArray(afterLength.axisX), afterLength.width / 2)
      .addScaledVector(new THREE.Vector3().fromArray(afterLength.axisY), afterLength.length / 2);
    const normalTarget = mid2.clone()
      .addScaledVector(new THREE.Vector3().fromArray(afterLength.axisZ), 0.2);
    const normalScreen = project(handle('normal').position);
    const normalProjected = project(normalTarget);
    started.push(d.startFacadeRoofDrag(normalScreen.x, normalScreen.y));
    d.updateFacadeRoofDrag(normalProjected.x, normalProjected.y, true);
    d.finishFacadeRoofDrag();
    const afterNormal = d.state.facadeRows[0].params;

    return {
      handleCount: d.facadeRoofHandleGroup.children.length,
      started,
      beforeWidth: before.width,
      afterWidth: afterWidth.width,
      beforeLength: afterWidth.length,
      afterLength: afterLength.length,
      afterOffset: afterNormal.manualOffset,
    };
  });

  expect(result.handleCount).toBe(5);
  expect(result.started).toEqual([true, true, true]);
  expect(result.afterWidth).toBeGreaterThan(result.beforeWidth + 1);
  expect(result.afterLength).toBeGreaterThan(result.beforeLength + 0.5);
  expect(result.afterOffset).toBeGreaterThan(0.05);
});

test('roof normal offset panel keeps drag offsets beyond two metres', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).first().click();
  await page.waitForTimeout(600);

  const drag = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      kind: 'roof',
      elementId: 'trapezblech',
      origin: [0, 4, 0],
      axisX: [1, 0, 0],
      axisY: [0, 0.2, 0.98],
      axisZ: [0, 0.98, -0.2],
      width: 4,
      length: 3,
      sheetWidth: 2.16,
      sheetHeight: 1,
      effectiveWidth: 2.16,
      color: '#c7d0da',
      offset: 0,
      bottomY: 4,
      gable: false,
      manualRoof: true,
      manualOffset: 0,
    };
    const group = d.buildFacadeRoof(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    d.setFacadeEditMode('resize');
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(0, 4, 12);
    d.controls.target.set(0, 4, 0);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.facadeRoofHandleGroup.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const frame = d.facadeRowFrame(d.state.facadeRows[0]);
    const handle = d.facadeRoofHandleGroup.children
      .find((child) => child.userData.facadeRoofHandle?.side === 'normal');
    const start = project(handle.position);
    const target = project(frame.origin.clone().addScaledVector(frame.axisZ, 4));
    const started = d.startFacadeRoofDrag(start.x, start.y);
    d.updateFacadeRoofDrag(target.x, target.y, true);
    d.updateFacadeRoofDrag(target.x, target.y, true);
    d.finishFacadeRoofDrag();
    const afterParams = d.state.facadeRows[0].params;
    return {
      started,
      beforeOrigin: frame.origin.toArray(),
      afterOrigin: d.facadeRowFrame(d.state.facadeRows[0]).origin.toArray(),
      axisZ: frame.axisZ.toArray(),
      afterManualOffset: afterParams.manualOffset,
    };
  });

  expect(drag.started).toBe(true);
  await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
  await expect(page.locator('#facadeBaseAdjustDeltaLabel')).toHaveText('Offset');
  const initialValue = Number(await page.locator('#facadeBaseAdjustDelta').inputValue());
  expect(initialValue).toBeGreaterThan(2000);

  await page.locator('#facadeBaseAdjustDelta').fill('2500');
  const edited = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const frame = d.facadeRowFrame(row);
    return {
      origin: frame.origin.toArray(),
      axisZ: frame.axisZ.toArray(),
      manualOffset: row.params.manualOffset,
    };
  });
  const axisLength = Math.hypot(...drag.axisZ);
  const unitAxis = drag.axisZ.map((value) => value / axisLength);
  const shift = edited.origin.map((value, index) => value - drag.beforeOrigin[index]);
  const shiftAlongNormal = shift.reduce(
    (sum, value, index) => sum + value * unitAxis[index],
    0,
  );
  expect(shiftAlongNormal).toBeCloseTo(2.5, 2);
  expect(edited.manualOffset).toBeCloseTo(2, 2);
});

test('manual roof cuts apply, preview, remove, and restore', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).first().click();
  await page.waitForTimeout(600);

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      kind: 'roof',
      elementId: 'trapezblech',
      origin: [0, 4, 0],
      axisX: [1, 0, 0],
      axisY: [0, 0.2, 0.98],
      axisZ: [0, -0.98, 0.2],
      width: 2.16,
      length: 5,
      sheetWidth: 1.08,
      sheetHeight: 1,
      effectiveWidth: 1.08,
      color: '#c7d0da',
      offset: 0,
      bottomY: 4,
      gable: false,
      manualRoof: true,
      manualOffset: 0,
    };
    const group = d.buildFacadeRoof(params);
    const row = { group, params };
    d.state.facadeRows.push(row);
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(d.state.facadeSheets[0]);
    const baselineLengths = d.state.facadeSheets.map((sheet) => sheet.length);
    d.startFacadeWallCut(0);
    const shown = d.showFacadeWallCutPreview(
      new THREE.Vector3(0, 4.5, 0),
      new THREE.Vector3(0, 1, 0),
    );
    const preview = d.scene.getObjectByName('Facade cut preview');
    const line = preview?.getObjectByName('Facade cut preview line');
    const lineCount = line?.geometry?.attributes?.position?.count || 0;

    d.applyFacadeWallCut(0, {
      normal: new THREE.Vector3(0, 1, 0),
      point: new THREE.Vector3(0, 4.5, 0),
    });
    d.applyFacadeWallCut(0, {
      normal: new THREE.Vector3(1, 0, 0),
      point: new THREE.Vector3(1, 0, 0),
    });
    const cutRow = d.state.facadeRows[0];
    const cutLengths = d.state.facadeSheets.map((sheet) => sheet.length);
    const sheetCounts = cutRow.group.children
      .filter((child) => child.userData.facadeSheet)
      .map((sheet) => (sheet.material.clippingPlanes || []).length);
    const cutCount = cutRow.params.cutPlanes?.length || 0;
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    const restored = await d.restoreFacadeProject(snapshot);
    const restoredRow = d.state.facadeRows[0];
    const restoredLengths = d.state.facadeSheets.map((sheet) => sheet.length);
    const restoredCounts = restoredRow.group.children
      .filter((child) => child.userData.facadeSheet)
      .map((sheet) => (sheet.material.clippingPlanes || []).length);

    d.removeFacadeWallCuts(0);
    const removedCount = d.state.facadeRows[0].params.cutPlanes?.length || 0;
    const removedLengths = d.state.facadeSheets.map((sheet) => sheet.length);
    return {
      shown,
      lineCount,
      cutCount,
      baselineLengths,
      cutLengths,
      sheetCounts,
      restoredRows: restored.rows,
      restoredCuts: restoredRow.params.cutPlanes?.length || 0,
      restoredLengths,
      restoredCounts,
      removedCount,
      removedLengths,
    };
  });

  expect(result.shown).toBe(true);
  expect(result.lineCount).toBeGreaterThan(0);
  expect(result.cutCount).toBe(2);
  for (const length of result.baselineLengths) expect(length).toBeCloseTo(5, 2);
  for (const length of result.cutLengths) expect(length).toBeCloseTo(2.5, 2);
  expect(result.sheetCounts).toEqual([2, 2]);
  expect(result.restoredRows).toBe(1);
  expect(result.restoredCuts).toBe(2);
  for (const length of result.restoredLengths) expect(length).toBeCloseTo(2.5, 2);
  expect(result.restoredCounts).toEqual([2, 2]);
  expect(result.removedCount).toBe(0);
  for (const length of result.removedLengths) expect(length).toBeCloseTo(5, 2);
});

test('manual roof builder applies cut planes to every roof sheet', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).first().click();
  await page.waitForTimeout(600);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) {
      d.facadeGroup.remove(d.facadeGroup.children[0]);
    }
    const params = {
      kind: 'roof',
      elementId: 'trapezblech',
      origin: [0, 4, 0],
      axisX: [1, 0, 0],
      axisY: [0, 0.2, 0.98],
      axisZ: [0, -0.98, 0.2],
      width: 2.16,
      length: 5,
      sheetWidth: 1.08,
      sheetHeight: 1,
      effectiveWidth: 1.08,
      color: '#c7d0da',
      offset: 0,
      bottomY: 4,
      gable: false,
      manualRoof: true,
      manualOffset: 0,
      cutPlanes: [
        { normal: [0, 1, 0], point: [0, 5, 0] },
        { normal: [1, 0, 0], point: [1, 0, 0] },
      ],
    };
    const group = d.buildFacadeRoof(params);
    d.state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    const sheets = group.children.filter((child) => child.userData.facadeSheet);
    return {
      sheets: sheets.length,
      counts: sheets.map((sheet) => (sheet.material.clippingPlanes || []).length),
      manualRoof: d.state.facadeRows[0].params.manualRoof,
    };
  });

  expect(result.manualRoof).toBe(true);
  expect(result.sheets).toBe(2);
  expect(result.counts).toEqual([2, 2]);
});

test('facade card color applies only to future rows of that element', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.push({
      group: new d.THREE.Group(),
      params: {
        elementId: 'wandtrapezblech',
        color: '#c7d0da',
        origin: [0, 0, 0],
        axisX: [1, 0, 0],
        axisY: [0, 1, 0],
        axisZ: [0, 0, 1],
        width: 1,
        height: 1,
        length: 1,
        bottomY: 0,
      },
    });
  });

  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  const cardCount = await page.locator('.facade-card').count();
  expect(cardCount).toBe(22);
  expect(await page.locator('.facade-card-color').count()).toBe(cardCount);

  const card = page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' });
  await card.locator('.facade-card-color').click();
  await expect(page.locator('#facadeColorOverlay')).toBeVisible();
  await page.locator('#facadeColorGrid .facade-color-swatch[data-color="#383e42"]').click();
  await expect(page.locator('#facadeColorOverlay')).toBeHidden();

  const afterColor = await page.evaluate(() => ({
    session: globalThis.__holzDebug.state.facadeElementColors?.wandtrapezblech || null,
    stored: localStorage.getItem('daeFacadeElementColors'),
    existing: globalThis.__holzDebug.state.facadeRows[0].params.color,
    mode: globalThis.__holzDebug.state.facadeMode,
  }));
  expect(afterColor.session).toBe('#383e42');
  expect(afterColor.stored).toBeNull();
  expect(afterColor.existing).toBe('#c7d0da');
  expect(afterColor.mode).toBe(false);

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows.length = 0;
    d.refreshFacadeSheets(false);
  });
  await page.locator('#btnFacadeClose').click();
  await placeFacadeRowOnGable(page);
  const newColor = await page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.color);
  expect(newColor).toBe('#383e42');
});

test('opening cut and two-plane cut work on Wandtrapezblech rows while the classic cut stays', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const state = d.state;
    state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) d.facadeGroup.remove(d.facadeGroup.children[0]);
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeRow(params);
    state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.selectFacadeSheet(state.facadeSheets[0]);
    d.state.facadeExpandedRows.add(0);
    d.refreshFacadeSheets(true);

    const coverage = (rowIndex, t, v) => {
      const row = state.facadeRows[rowIndex];
      row.group.updateMatrixWorld(true);
      const origin = new THREE.Vector3().fromArray(row.params.origin);
      const axisX = new THREE.Vector3().fromArray(row.params.axisX).normalize();
      const axisY = new THREE.Vector3().fromArray(row.params.axisY).normalize();
      const axisZ = new THREE.Vector3().fromArray(row.params.axisZ).normalize();
      const target = origin.clone().addScaledVector(axisX, t).addScaledVector(axisY, v);
      const ray = new THREE.Raycaster(target.clone().addScaledVector(axisZ, 2), axisZ.clone().negate());
      const meshes = row.group.children.filter((child) => (
        child.isMesh && child.userData.facadeSheet
      ));
      return ray.intersectObjects(meshes, false).length > 0;
    };

    const uiButtons = {
      classic: Boolean(globalThis.document.querySelector('.facade-cut-btn:not(.facade-opening-cut-btn):not(.facade-two-plane-cut-btn)')),
      opening: Boolean(globalThis.document.querySelector('.facade-opening-cut-btn')),
      twoPlane: Boolean(globalThis.document.querySelector('.facade-two-plane-cut-btn')),
      headerOpening: Boolean(globalThis.document.querySelector('.facade-row-opening-cut')),
      modeClassic: Boolean(globalThis.document.querySelector('#btnFacadeModeCut')),
      modeOpening: Boolean(globalThis.document.querySelector('#btnFacadeModeOpeningCut')),
      modeTwoPlane: Boolean(globalThis.document.querySelector('#btnFacadeModeTwoPlaneCut')),
    };

    const before = {
      center: coverage(0, 2, 1.6),
      outsideLeft: coverage(0, 0.5, 1.5),
      outsideTop: coverage(0, 2, 2.7),
      sheetClipCounts: group.children
        .filter((child) => child.isMesh && child.userData.facadeSheet && !child.userData.facadeProxy)
        .map((child) => (child.material.clippingPlanes || []).length),
    };

    // Opening preview
    d.startFacadeOpeningCut(0);
    const openingStart = {
      kind: state.facadeCutKind,
      stage: state.facadeCutStage,
      panelOpen: globalThis.document.querySelector('#facadeElementsPanel').classList.contains('open'),
    };
    d.updateFacadeOpeningCutPreview(state.facadeRows[0], [
      { x: 1.4, y: 1 },
      { x: 2.6, y: 1 },
    ], { x: 2.6, y: 2.2 });
    const preview = d.scene.getObjectByName('Facade opening cut preview');
    const previewVisible = preview?.visible === true;
    const previewLineCount = preview?.getObjectByName('Facade opening cut preview line')?.geometry?.attributes?.position?.count || 0;
    d.clearFacadeWallCutPreview();

    const openingApplied = d.applyFacadeOpeningCut(0, [
      [1.4, 1.0], [2.6, 1.0], [2.6, 2.2], [1.4, 2.2],
    ]);
    const afterOpening = {
      applied: openingApplied,
      openingCount: state.facadeRows[0].params.openingCuts?.length || 0,
      center: coverage(0, 2, 1.6),
      outsideLeft: coverage(0, 0.5, 1.5),
      outsideTop: coverage(0, 2, 2.7),
      cutPlanes: state.facadeRows[0].params.cutPlanes?.length || 0,
      kind: state.facadeCutKind,
      stage: state.facadeCutStage,
      points: state.facadeOpeningCutPoints.length,
    };

    // Classic cut still works and stays independent from the opening cut.
    d.startFacadeWallCut(0);
    d.applyFacadeWallCut(0, {
      normal: new THREE.Vector3(0, 1, 0),
      point: new THREE.Vector3(0, 2.5, 0),
    });
    const clipCountsAfterClassic = state.facadeRows[0].group.children
      .filter((child) => child.isMesh && child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => (child.material.clippingPlanes || []).length);
    const afterClassic = {
      cutPlanes: state.facadeRows[0].params.cutPlanes?.length || 0,
      openingCount: state.facadeRows[0].params.openingCuts?.length || 0,
      center: coverage(0, 2, 1.6),
      kind: state.facadeCutKind,
      stage: state.facadeCutStage,
      clipCountsAfterClassic,
    };

    // Two-plane cut appends both planes in one action.
    d.startFacadeTwoPlaneCut(0);
    const twoPlaneStart = {
      kind: state.facadeCutKind,
      stage: state.facadeCutStage,
    };
    d.updateFacadeTwoPlaneCutPreview(state.facadeRows[0], [
      { normal: new THREE.Vector3(1, 0, 0), point: new THREE.Vector3(1, 0, 0) },
      { normal: new THREE.Vector3(0, 1, 0), point: new THREE.Vector3(0, 2.8, 0) },
    ]);
    const twoPlanePreview = d.scene.getObjectByName('Facade two-plane cut preview');
    const twoPlanePreviewVisible = twoPlanePreview?.visible === true;
    const twoPlanePreviewLineCount = twoPlanePreview?.getObjectByName('Facade two-plane preview line 2')?.geometry?.attributes?.position?.count || 0;
    d.clearFacadeWallCutPreview();
    const twoPlaneApplied = d.applyFacadeTwoPlaneCut(
      0,
      { normal: new THREE.Vector3(1, 0, 0), point: new THREE.Vector3(1, 0, 0) },
      { normal: new THREE.Vector3(0, 1, 0), point: new THREE.Vector3(0, 2.8, 0) },
    );
    const afterTwoPlane = {
      applied: twoPlaneApplied,
      cutPlanes: state.facadeRows[0].params.cutPlanes?.length || 0,
      openingCount: state.facadeRows[0].params.openingCuts?.length || 0,
      kind: state.facadeCutKind,
      stage: state.facadeCutStage,
      center: coverage(0, 2, 1.6),
    };

    d.removeFacadeWallCuts(0);
    const afterRemoveClassic = {
      cutPlanes: state.facadeRows[0].params.cutPlanes?.length || 0,
      openingCount: state.facadeRows[0].params.openingCuts?.length || 0,
      center: coverage(0, 2, 1.6),
    };
    d.removeFacadeOpeningCuts(0);
    const afterRemoveOpenings = {
      openingCount: state.facadeRows[0].params.openingCuts?.length || 0,
      center: coverage(0, 2, 1.6),
      outsideLeft: coverage(0, 0.5, 1.5),
    };

    // Persistence of both cut kinds together.
    d.cancelFacadeWallCut();
    d.applyFacadeOpeningCut(0, [[1.4, 1.0], [2.6, 1.0], [2.6, 2.2], [1.4, 2.2]]);
    d.applyFacadeTwoPlaneCut(
      0,
      { normal: new THREE.Vector3(1, 0, 0), point: new THREE.Vector3(1, 0, 0) },
      { normal: new THREE.Vector3(0, 1, 0), point: new THREE.Vector3(0, 2.8, 0) },
    );
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    const restored = await d.restoreFacadeProject(snapshot);
    const restoredRow = state.facadeRows[0];
    const afterRestore = {
      rows: restored.rows,
      openingCount: restoredRow?.params?.openingCuts?.length || 0,
      cutPlanes: restoredRow?.params?.cutPlanes?.length || 0,
      center: restoredRow ? coverage(0, 2, 1.6) : null,
      outsideLeft: restoredRow ? coverage(0, 0.5, 1.5) : null,
    };

    // Click flow for four-point opening cut (fallback plane picking without model hit).
    d.cancelFacadeWallCut();
    d.removeFacadeOpeningCuts(0);
    const visibility = state.elements.map((element) => ({ element, visible: element.object.visible }));
    for (const item of visibility) item.element.object.visible = false;
    const rect = d.renderer.domElement.getBoundingClientRect();
    d.camera.position.set(2, 2.5, 8);
    d.camera.lookAt(2, 2.5, 0);
    d.camera.updateMatrixWorld();
    d.camera.updateProjectionMatrix();
    const screenOf = (t, v) => {
      const point = new THREE.Vector3(t, 1 + v, 0).project(d.camera);
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    };
    d.startFacadeOpeningCut(0);
    const clickTrace = [];
    for (const [t, v] of [[3.0, 0.4], [3.8, 0.4], [3.8, 1.2], [3.0, 1.2]]) {
      const screen = screenOf(t, v);
      d.handleFacadeWallCutClick(screen.x, screen.y);
      clickTrace.push({
        points: state.facadeOpeningCutPoints.length,
        openings: state.facadeRows[0].params.openingCuts?.length || 0,
      });
    }
    for (const item of visibility) item.element.object.visible = item.visible;
    const afterClickFlow = {
      trace: clickTrace,
      openingCount: state.facadeRows[0].params.openingCuts?.length || 0,
      kind: state.facadeCutKind,
      stage: state.facadeCutStage,
      holeCovered: coverage(0, 3.4, 0.8),
    };
    d.cancelFacadeWallCut();

    return {
      uiButtons,
      before,
      openingStart,
      previewVisible,
      previewLineCount,
      afterOpening,
      afterClassic,
      twoPlaneStart,
      twoPlanePreviewVisible,
      twoPlanePreviewLineCount,
      afterTwoPlane,
      afterRemoveClassic,
      afterRemoveOpenings,
      afterRestore,
      afterClickFlow,
    };
  });

  expect(result.uiButtons).toEqual({
    classic: true,
    opening: true,
    twoPlane: true,
    headerOpening: true,
    modeClassic: true,
    modeOpening: true,
    modeTwoPlane: true,
  });
  expect(result.before.center).toBe(true);
  expect(result.before.outsideLeft).toBe(true);
  expect(result.before.outsideTop).toBe(true);
  expect(result.openingStart).toEqual({ kind: 'opening', stage: 'points', panelOpen: false });
  expect(result.previewVisible).toBe(true);
  expect(result.previewLineCount).toBeGreaterThan(0);
  expect(result.afterOpening).toMatchObject({
    applied: true,
    openingCount: 1,
    center: false,
    outsideLeft: true,
    outsideTop: true,
    cutPlanes: 0,
    kind: 'opening',
    stage: 'points',
    points: 0,
  });
  expect(result.afterClassic.cutPlanes).toBe(1);
  expect(result.afterClassic.openingCount).toBe(1);
  expect(result.afterClassic.center).toBe(false);
  expect(result.afterClassic.kind).toBe('plane');
  expect(result.afterClassic.stage).toBe('plane');
  for (let index = 0; index < result.before.sheetClipCounts.length; index += 1) {
    expect(result.afterClassic.clipCountsAfterClassic[index]).toBe(result.before.sheetClipCounts[index] + 1);
  }
  expect(result.twoPlaneStart).toEqual({ kind: 'two-plane', stage: 'first-plane' });
  expect(result.twoPlanePreviewVisible).toBe(true);
  expect(result.twoPlanePreviewLineCount).toBeGreaterThan(0);
  expect(result.afterTwoPlane).toMatchObject({
    applied: true,
    cutPlanes: 3,
    openingCount: 1,
    kind: 'two-plane',
    stage: 'first-plane',
    center: false,
  });
  expect(result.afterRemoveClassic).toEqual({
    cutPlanes: 0,
    openingCount: 1,
    center: false,
  });
  expect(result.afterRemoveOpenings).toEqual({
    openingCount: 0,
    center: true,
    outsideLeft: true,
  });
  expect(result.afterRestore).toEqual({
    rows: 1,
    openingCount: 1,
    cutPlanes: 2,
    center: false,
    outsideLeft: true,
  });
  expect(result.afterClickFlow.trace).toEqual([
    { points: 1, openings: 0 },
    { points: 2, openings: 0 },
    { points: 3, openings: 0 },
    { points: 0, openings: 1 },
  ]);
  expect(result.afterClickFlow.openingCount).toBe(1);
  expect(result.afterClickFlow.kind).toBe('opening');
  expect(result.afterClickFlow.stage).toBe('points');
  expect(result.afterClickFlow.holeCovered).toBe(false);
});

test('opening cut and two-plane cut work on Trapezblech Dach rows', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Trapezblech Dach' }).first().click();
  await page.waitForTimeout(600);

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const state = d.state;
    state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) d.facadeGroup.remove(d.facadeGroup.children[0]);
    const params = {
      kind: 'roof',
      elementId: 'trapezblech',
      origin: [0, 4, 0],
      axisX: [1, 0, 0],
      axisY: [0, 0.2, 0.98],
      axisZ: [0, -0.98, 0.2],
      width: 2.16,
      length: 5,
      sheetWidth: 1.08,
      sheetHeight: 1,
      effectiveWidth: 1.08,
      color: '#c7d0da',
      offset: 0,
      bottomY: 4,
      gable: false,
      manualRoof: true,
      manualOffset: 0,
    };
    const group = d.buildFacadeRoof(params);
    const row = { group, params };
    state.facadeRows.push(row);
    d.refreshFacadeSheets(false);

    const coverage = (t, v) => {
      const currentRow = state.facadeRows[0];
      currentRow.group.updateMatrixWorld(true);
      const origin = new THREE.Vector3().fromArray(currentRow.params.origin);
      const axisX = new THREE.Vector3().fromArray(currentRow.params.axisX).normalize();
      const axisY = new THREE.Vector3().fromArray(currentRow.params.axisY).normalize();
      const axisZ = new THREE.Vector3().fromArray(currentRow.params.axisZ).normalize();
      const target = origin.clone().addScaledVector(axisX, t).addScaledVector(axisY, v);
      const ray = new THREE.Raycaster(target.clone().addScaledVector(axisZ, 2), axisZ.clone().negate());
      const meshes = currentRow.group.children.filter((child) => (
        child.isMesh && child.userData.facadeSheet
      ));
      return ray.intersectObjects(meshes, false).length > 0;
    };
    const sheetClipCounts = () => state.facadeRows[0].group.children
      .filter((child) => child.isMesh && child.userData.facadeSheet && !child.userData.facadeProxy)
      .map((child) => (child.material.clippingPlanes || []).length);

    const before = {
      center: coverage(0.8, 2.3),
      outside: coverage(0.15, 0.9),
      clipCounts: sheetClipCounts(),
    };
    const applied = d.applyFacadeOpeningCut(0, [
      [0.3, 1.5], [1.7, 1.5], [1.7, 3.1], [0.3, 3.1],
    ]);
    const afterOpening = {
      applied,
      openingCount: state.facadeRows[0].params.openingCuts?.length || 0,
      center: coverage(0.8, 2.3),
      outside: coverage(0.15, 0.9),
      clipCounts: sheetClipCounts(),
    };
    const twoApplied = d.applyFacadeTwoPlaneCut(
      0,
      { normal: new THREE.Vector3(1, 0, 0), point: new THREE.Vector3(1, 0, 0) },
      { normal: new THREE.Vector3(0, 1, 0), point: new THREE.Vector3(0, 4.5, 0) },
    );
    const afterTwoPlane = {
      applied: twoApplied,
      cutPlanes: state.facadeRows[0].params.cutPlanes?.length || 0,
      clipCounts: sheetClipCounts(),
      center: coverage(0.8, 2.3),
    };
    d.removeFacadeWallCuts(0);
    const afterRemovePlanes = {
      cutPlanes: state.facadeRows[0].params.cutPlanes?.length || 0,
      openingCount: state.facadeRows[0].params.openingCuts?.length || 0,
      center: coverage(0.8, 2.3),
      clipCounts: sheetClipCounts(),
    };
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    const restored = await d.restoreFacadeProject(snapshot);
    const restoredRow = state.facadeRows[0];
    const restoredCenter = restoredRow
      ? (() => {
        restoredRow.group.updateMatrixWorld(true);
        const origin = new THREE.Vector3().fromArray(restoredRow.params.origin);
        const axisX = new THREE.Vector3().fromArray(restoredRow.params.axisX).normalize();
        const axisY = new THREE.Vector3().fromArray(restoredRow.params.axisY).normalize();
        const axisZ = new THREE.Vector3().fromArray(restoredRow.params.axisZ).normalize();
        const target = origin.clone().addScaledVector(axisX, 0.8).addScaledVector(axisY, 2.3);
        const ray = new THREE.Raycaster(target.clone().addScaledVector(axisZ, 2), axisZ.clone().negate());
        const meshes = restoredRow.group.children.filter((child) => (
          child.isMesh && child.userData.facadeSheet && !child.userData.facadeProxy
        ));
        return ray.intersectObjects(meshes, false).length > 0;
      })()
      : null;
    return {
      before,
      afterOpening,
      afterTwoPlane,
      afterRemovePlanes,
      afterRestore: {
        rows: restored.rows,
        openingCount: restoredRow?.params?.openingCuts?.length || 0,
        cutPlanes: restoredRow?.params?.cutPlanes?.length || 0,
        center: restoredCenter,
      },
    };
  });

  expect(result.before.center).toBe(true);
  expect(result.before.outside).toBe(true);
  expect(result.before.clipCounts).toEqual([0, 0]);
  expect(result.afterOpening).toEqual({
    applied: true,
    openingCount: 1,
    center: false,
    outside: true,
    clipCounts: [0, 0],
  });
  expect(result.afterTwoPlane).toEqual({
    applied: true,
    cutPlanes: 2,
    clipCounts: [2, 2],
    center: false,
  });
  expect(result.afterRemovePlanes).toEqual({
    cutPlanes: 0,
    openingCount: 1,
    center: false,
    clipCounts: [0, 0],
  });
  expect(result.afterRestore).toEqual({
    rows: 1,
    openingCount: 1,
    cutPlanes: 0,
    center: false,
  });
});

test('two-plane cut picks two roof slopes and cuts a triangular gable top', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const state = d.state;
    state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) d.facadeGroup.remove(d.facadeGroup.children[0]);
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeRow(params);
    state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.camera.position.set(6, 7, 12);
    d.camera.lookAt(0, 3, 0);
    d.camera.updateMatrixWorld(true);
    d.camera.updateProjectionMatrix();

    const rect = d.renderer.domElement.getBoundingClientRect();
    const hits = [];
    for (let gy = 0.08; gy <= 0.92; gy += 0.05) {
      for (let gx = 0.08; gx <= 0.92; gx += 0.05) {
        const x = rect.left + rect.width * gx;
        const y = rect.top + rect.height * gy;
        const hit = d.pickFacadeCutPlaneAt(x, y);
        if (hit) hits.push({ x, y, point: hit.point, normal: hit.normal });
      }
    }
    const slopeHits = hits.filter((hit) => Math.abs(hit.normal.y) > 0.2);
    if (slopeHits.length < 2) return { hits: hits.length, slopeHits: slopeHits.length, created: false };

    d.startFacadeTwoPlaneCut(0);
    const first = slopeHits[0];
    d.handleFacadeWallCutClick(first.x, first.y);
    const afterFirst = {
      stage: state.facadeCutStage,
      locked: state.facadeTwoPlaneCutPlanes.length,
      previewVisible: d.scene.getObjectByName('Facade two-plane cut preview')?.visible === true,
    };
    const second = slopeHits.find((candidate) => (
      Math.abs(candidate.normal.dot(first.normal)) < 0.98
      && candidate.point.distanceTo(first.point) > 0.1
    ));
    if (!second) return { hits: hits.length, slopeHits: slopeHits.length, created: false, afterFirst };
    d.handleFacadeWallCutClick(second.x, second.y);
    const afterSecond = {
      stage: state.facadeCutStage,
      locked: state.facadeTwoPlaneCutPlanes.length,
      cuts: (state.facadeRows[0].params.cutPlanes || []).length,
      previewVisible: d.scene.getObjectByName('Facade two-plane cut preview')?.visible === true,
      kind: state.facadeCutKind,
      cutMode: state.facadeCutMode,
    };
    // The kept side is chosen against the row plane, even without a model hit.
    const keepWorld = new THREE.Vector3(2, 1.5, 0);
    const visibility = state.elements.map((element) => ({
      element,
      visible: element.object.visible,
    }));
    for (const item of visibility) item.element.object.visible = false;
    const view = keepWorld.clone().project(d.camera);
    const keepScreen = {
      x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
    };
    const keepInView = view.x >= -1 && view.x <= 1 && view.y >= -1 && view.y <= 1;
    d.handleFacadeWallCutClick(keepScreen.x, keepScreen.y);
    for (const item of visibility) item.element.object.visible = item.visible;
    const cuts = state.facadeRows[0].params.cutPlanes || [];
    const afterSide = {
      keepInView,
      stage: state.facadeCutStage,
      locked: state.facadeTwoPlaneCutPlanes.length,
      cuts: cuts.length,
      kind: state.facadeCutKind,
      cutMode: state.facadeCutMode,
      oriented: cuts.length === 2 && cuts.every((plane) => {
        const normal = new THREE.Vector3().fromArray(plane.normal);
        const point = new THREE.Vector3().fromArray(plane.point);
        return normal.dot(keepWorld.clone().sub(point)) > 0;
      }),
      downward: cuts.length === 2 && cuts.every((plane) => Number(plane.normal[1]) < -1e-4),
      nonParallel: cuts.length === 2 && Math.abs(
        new THREE.Vector3().fromArray(cuts[0].normal).dot(new THREE.Vector3().fromArray(cuts[1].normal)),
      ) < 0.9995,
    };

    const helper = d.facadeTwoPlaneGableCutPlanes(
      { normal: new THREE.Vector3(0, 1, 1), point: new THREE.Vector3(0, 4, 0) },
      { normal: new THREE.Vector3(0, 1, -1), point: new THREE.Vector3(0, 4, 0) },
    );
    const helperDownward = helper?.length === 2 && helper.every((plane) => plane.normal.y < 0);
    const parallelRejected = d.facadeTwoPlaneGableCutPlanes(
      { normal: new THREE.Vector3(0, 1, 1), point: new THREE.Vector3(0, 4, 0) },
      { normal: new THREE.Vector3(0, 1, 1), point: new THREE.Vector3(0, 5, 0) },
    ) === null;

    d.cancelFacadeWallCut();
    d.removeFacadeWallCuts(0);

    // Two slopes meeting at x=2, y=4 cut a triangular top on the 0..4 wall row.
    d.applyFacadeTwoPlaneCut(
      0,
      { normal: new THREE.Vector3(1, -1, 0), point: new THREE.Vector3(0, 2, 0) },
      { normal: new THREE.Vector3(-1, -1, 0), point: new THREE.Vector3(2, 4, 0) },
    );
    d.cancelFacadeWallCut();
    const clippedPoints = [];
    for (const child of state.facadeRows[0].group.children) {
      if (!child.isMesh || !child.userData.facadeSheet || child.userData.facadeProxy) continue;
      clippedPoints.push(...d.facadeClippedMeshPoints(child));
    }
    const maxYNear = (test) => {
      let max = -Infinity;
      for (const point of clippedPoints) {
        if (test(point.x, point.y)) max = Math.max(max, point.y);
      }
      return Number.isFinite(max) ? max : null;
    };
    const triangle = {
      edgeLeft: maxYNear((x) => x >= -0.1 && x <= 0.25),
      edgeRight: maxYNear((x) => x >= 3.75 && x <= 4.1),
      center: maxYNear((x) => Math.abs(x - 2) <= 0.55),
    };

    // Grazing view: the corrugated sheet face sits ~34 mm in front of the row
    // plane, so the kept side must be read from the visible sheet, not the plane.
    d.cancelFacadeWallCut();
    d.removeFacadeWallCuts(0);
    d.startFacadeTwoPlaneCut(0);
    d.controls.enabled = false;
    state.autoRotate = false;
    d.camera.position.set(20, 2.5, 1.0);
    d.camera.lookAt(2, 2.5, 0);
    d.camera.updateMatrixWorld(true);
    d.camera.updateProjectionMatrix();
    state.facadeTwoPlaneCutPlanes = [
      { normal: new THREE.Vector3(1, -1, 0), point: new THREE.Vector3(0, 2, 0) },
      { normal: new THREE.Vector3(-1, -1, 0), point: new THREE.Vector3(2, 4, 0) },
    ];
    state.facadeCutStage = 'side';
    const visiblePoint = new THREE.Vector3(0.8, 2.2, 0.034);
    const grazingView = visiblePoint.clone().project(d.camera);
    const grazingClick = {
      x: rect.left + (grazingView.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-grazingView.y * 0.5 + 0.5) * rect.height,
    };
    const grazingInView = grazingView.x >= -1 && grazingView.x <= 1
      && grazingView.y >= -1 && grazingView.y <= 1;
    d.handleFacadeWallCutClick(grazingClick.x, grazingClick.y);
    const grazingCuts = state.facadeRows[0].params.cutPlanes || [];
    const grazing = {
      inView: grazingInView,
      count: grazingCuts.length,
      downward: grazingCuts.length === 2
        && grazingCuts.every((plane) => Number(plane.normal[1]) < -1e-4),
    };
    d.cancelFacadeWallCut();
    return {
      hits: hits.length,
      slopeHits: slopeHits.length,
      created: cuts.length === 2,
      afterFirst,
      afterSecond,
      afterSide,
      helperDownward,
      parallelRejected,
      triangle,
      grazing,
    };
  });

  expect(result.hits).toBeGreaterThan(2);
  expect(result.slopeHits).toBeGreaterThan(1);
  expect(result.created).toBe(true);
  expect(result.afterFirst).toEqual({ stage: 'second-plane', locked: 1, previewVisible: true });
  expect(result.afterSecond).toEqual({
    stage: 'side',
    locked: 2,
    cuts: 0,
    previewVisible: true,
    kind: 'two-plane',
    cutMode: true,
  });
  expect(result.afterSide).toEqual({
    keepInView: true,
    stage: 'first-plane',
    locked: 0,
    cuts: 2,
    kind: 'two-plane',
    cutMode: true,
    oriented: true,
    downward: true,
    nonParallel: true,
  });
  expect(result.helperDownward).toBe(true);
  expect(result.parallelRejected).toBe(true);
  expect(result.triangle.edgeLeft).toBeLessThan(2.25);
  expect(result.triangle.edgeRight).toBeLessThan(2.25);
  expect(result.triangle.center).toBeGreaterThan(3.6);
  expect(result.triangle.center).toBeGreaterThan(result.triangle.edgeLeft + 1.5);
  expect(result.grazing).toEqual({ inView: true, count: 2, downward: true });
});

test('opening cut snaps to model vertices and edges with ruler indicators', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const state = d.state;
    state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) d.facadeGroup.remove(d.facadeGroup.children[0]);
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 1, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 1,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 3,
      bottomProfile: [{ t: 0, y: 1 }, { t: 4, y: 1 }],
    };
    const group = d.buildFacadeRow(params);
    state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.startFacadeOpeningCut(0);

    const rect = d.renderer.domElement.getBoundingClientRect();
    d.camera.updateMatrixWorld(true);
    d.camera.updateProjectionMatrix();
    const toScreen = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
        inView: view.x >= -1 && view.x <= 1 && view.y >= -1 && view.y <= 1 && view.z <= 1,
      };
    };

    let vertexProbe = null;
    let edgeProbe = null;
    for (const element of state.elements) {
      if (!element?.object) continue;
      element.object.updateWorldMatrix(true, true);
      element.object.traverse((mesh) => {
        if ((!vertexProbe || !edgeProbe) && mesh.isMesh && mesh.geometry?.attributes?.position) {
          const position = mesh.geometry.attributes.position;
          const index = mesh.geometry.index;
          const triangleCount = index ? index.count : position.count;
          const vertex = (slot) => new THREE.Vector3().fromBufferAttribute(
            position,
            index ? index.getX(slot) : slot,
          ).applyMatrix4(mesh.matrixWorld);
          for (let i = 0; i + 2 < triangleCount; i += 3) {
            const a = vertex(i);
            const b = vertex(i + 1);
            const c = vertex(i + 2);
            if (!vertexProbe) {
              for (const world of [a, b, c]) {
                const screen = toScreen(world);
                if (!screen.inView) continue;
                const hit = d.pickFacadeOpeningCutPointAt(screen.x, screen.y);
                if (hit?.kind === 'vertex' && hit.worldPoint.distanceTo(world) < 0.12) {
                  vertexProbe = { x: screen.x, y: screen.y, world };
                  break;
                }
              }
            }
            if (!edgeProbe) {
              for (const [p, q] of [[a, b], [b, c], [c, a]]) {
                const mid = p.clone().lerp(q, 0.5);
                if (vertexProbe && mid.distanceTo(vertexProbe.world) < 0.8) continue;
                const screen = toScreen(mid);
                if (!screen.inView) continue;
                const hit = d.pickFacadeOpeningCutPointAt(screen.x, screen.y);
                if (hit?.kind === 'edge' && hit.worldPoint.distanceTo(mid) < 0.12) {
                  edgeProbe = { x: screen.x, y: screen.y, world: hit.worldPoint };
                  break;
                }
              }
            }
          }
        }
      });
    }

    if (!vertexProbe || !edgeProbe) {
      d.cancelFacadeWallCut();
      return { vertexFound: Boolean(vertexProbe), edgeFound: Boolean(edgeProbe) };
    }

    d.updateFacadeWallCutCursor(vertexProbe.x, vertexProbe.y);
    const vertexCursor = {
      visible: d.rulerCursor.visible,
      color: d.rulerCursor.material?.color?.getHex?.() ?? null,
    };
    d.handleFacadeWallCutClick(vertexProbe.x, vertexProbe.y);
    const afterVertex = {
      points: state.facadeOpeningCutPoints.length,
      marker: Boolean(state.facadeMarker),
    };

    d.updateFacadeWallCutCursor(edgeProbe.x, edgeProbe.y);
    const edgeCursor = {
      visible: d.rulerCursor.visible,
      color: d.rulerCursor.material?.color?.getHex?.() ?? null,
    };
    d.handleFacadeWallCutClick(edgeProbe.x, edgeProbe.y);
    const afterEdge = {
      points: state.facadeOpeningCutPoints.length,
      marker: Boolean(state.facadeMarker),
      kind: state.facadeCutKind,
      stage: state.facadeCutStage,
    };
    d.cancelFacadeWallCut();
    return {
      vertexFound: true,
      edgeFound: true,
      vertexCursor,
      edgeCursor,
      afterVertex,
      afterEdge,
    };
  });

  expect(result.vertexFound).toBe(true);
  expect(result.edgeFound).toBe(true);
  expect(result.vertexCursor).toEqual({ visible: true, color: 0xa5f3ff });
  expect(result.edgeCursor).toEqual({ visible: true, color: 0xffd166 });
  expect(result.afterVertex).toEqual({ points: 1, marker: true });
  expect(result.afterEdge).toEqual({
    points: 2,
    marker: true,
    kind: 'opening',
    stage: 'points',
  });
});

test('two-plane cut above a gable roof removes the gable wedge and keeps the wall above', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Wandtrapezblech' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('#facadeOffsetApply').click();
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.facadeMode === true);

  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const state = d.state;
    state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) d.facadeGroup.remove(d.facadeGroup.children[0]);
    const params = {
      elementId: 'wandtrapezblech',
      origin: [0, 5, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.0839,
      height: 1,
      effectiveWidth: 1.035,
      count: 4,
      length: 4,
      bottomY: 5,
      offset: 0,
      color: '#c7d0da',
      manualWall: true,
      manualHeight: 4,
      bottomProfile: [{ t: 0, y: 5 }, { t: 4, y: 5 }],
    };
    const group = d.buildFacadeRow(params);
    state.facadeRows.push({ group, params });
    d.refreshFacadeSheets(false);
    d.controls.enabled = false;
    state.autoRotate = false;
    d.camera.position.set(2, 7, 12);
    d.camera.lookAt(2, 7, 0);
    d.camera.updateMatrixWorld(true);
    d.camera.updateProjectionMatrix();
    const rect = d.renderer.domElement.getBoundingClientRect();

    const coverage = (x, y) => {
      const row = state.facadeRows[0];
      row.group.updateMatrixWorld(true);
      const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 2), new THREE.Vector3(0, 0, -1));
      const meshes = row.group.children.filter((child) => (
        child.isMesh && child.userData.facadeSheet
      ));
      return ray.intersectObjects(meshes, false).length > 0;
    };
    const before = {
      centerLow: coverage(2, 5.5),
      centerHigh: coverage(2, 7),
      leftEdge: coverage(0.5, 5.5),
    };

    // Roof slopes: y <= 4 + x (left) and y <= 8 - x (right), apex (2, 6).
    d.startFacadeTwoPlaneCut(0);
    state.facadeTwoPlaneCutPlanes = [
      { normal: new THREE.Vector3(1, -1, 0), point: new THREE.Vector3(0, 4, 0) },
      { normal: new THREE.Vector3(-1, -1, 0), point: new THREE.Vector3(2, 6, 0) },
    ];
    state.facadeCutStage = 'side';
    const keepAbove = new THREE.Vector3(2, 7.5, 0.034);
    const view = keepAbove.clone().project(d.camera);
    const click = {
      x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
    };
    d.handleFacadeWallCutClick(click.x, click.y);
    const after = {
      cutPlanes: state.facadeRows[0].params.cutPlanes?.length || 0,
      cutWedges: state.facadeRows[0].params.cutWedges?.length || 0,
      centerLow: coverage(2, 5.5),
      centerMid: coverage(2, 5.3),
      centerHigh: coverage(2, 7),
      leftEdge: coverage(0.5, 5.5),
      leftTop: coverage(0.5, 8),
      rightEdge: coverage(3.5, 5.5),
      rightTop: coverage(3.5, 8),
      kind: state.facadeCutKind,
      stage: state.facadeCutStage,
      cutMode: state.facadeCutMode,
    };
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    const restored = await d.restoreFacadeProject(snapshot);
    const restoredRow = state.facadeRows[0];
    const restoredGroup = restoredRow?.group;
    let restoredCenterLow = null;
    if (restoredGroup) {
      restoredGroup.updateMatrixWorld(true);
      const ray = new THREE.Raycaster(new THREE.Vector3(2, 5.5, 2), new THREE.Vector3(0, 0, -1));
      const meshes = restoredGroup.children.filter((child) => (
        child.isMesh && child.userData.facadeSheet
      ));
      restoredCenterLow = ray.intersectObjects(meshes, false).length > 0;
    }
    const afterRestore = {
      rows: restored.rows,
      cutWedges: restoredRow?.params?.cutWedges?.length || 0,
      centerLow: restoredCenterLow,
      centerHigh: restoredGroup
        ? (() => {
          const ray = new THREE.Raycaster(new THREE.Vector3(2, 7, 2), new THREE.Vector3(0, 0, -1));
          const meshes = restoredGroup.children.filter((child) => (
            child.isMesh && child.userData.facadeSheet
          ));
          return ray.intersectObjects(meshes, false).length > 0;
        })()
        : null,
    };
    d.removeFacadeWallCuts(0);
    const removed = {
      cutWedges: state.facadeRows[0].params.cutWedges?.length || 0,
      cutPlanes: state.facadeRows[0].params.cutPlanes?.length || 0,
      centerLow: coverage(2, 5.5),
    };
    d.cancelFacadeWallCut();
    return { before, after, afterRestore, removed };
  });

  expect(result.before).toEqual({ centerLow: true, centerHigh: true, leftEdge: true });
  expect(result.after).toEqual({
    cutPlanes: 0,
    cutWedges: 1,
    centerLow: false,
    centerMid: false,
    centerHigh: true,
    leftEdge: true,
    leftTop: true,
    rightEdge: true,
    rightTop: true,
    kind: 'two-plane',
    stage: 'first-plane',
    cutMode: true,
  });
  expect(result.afterRestore).toEqual({
    rows: 1,
    cutWedges: 1,
    centerLow: false,
    centerHigh: true,
  });
  expect(result.removed).toEqual({ cutWedges: 0, cutPlanes: 0, centerLow: true });
});
