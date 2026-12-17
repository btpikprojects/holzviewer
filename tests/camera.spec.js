import { expect, test } from '@playwright/test';

test('zoom damping does not cancel auto-rotation', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/purlin-roof/gable.obj',
    'tests/fixtures/purlin-roof/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.waitForTimeout(400);

  const measure = () => page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = true;
    d.controls.autoRotate = true;
    d.state.tween = null;
    d.state.customOrbit = null;
    await new Promise((resolve) => setTimeout(resolve, 200));
    const azimuth = () => Math.atan2(
      d.camera.position.x - d.controls.target.x,
      d.camera.position.z - d.controls.target.z,
    );
    const start = azimuth();
    await new Promise((resolve) => setTimeout(resolve, 2000));
    return {
      delta: Math.abs(azimuth() - start),
      zoom: d.state.zoomTargetDistance,
    };
  });

  const plain = await measure();
  expect(plain.delta).toBeGreaterThan(0.1);

  await page.mouse.move(640, 360);
  await page.mouse.wheel(0, -240);
  const withZoom = await measure();

  // The zoom step must keep the camera on its orbit; it must not restore
  // the pre-rotation offsets every frame and freeze the auto-rotation.
  expect(withZoom.delta).toBeGreaterThan(plain.delta * 0.6);
  expect(withZoom.zoom).toBeNull();
});

test('the same orbit drag turns the view by the same angle regardless of frame rate', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/purlin-roof/gable.obj',
    'tests/fixtures/purlin-roof/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.tween = null;
    // Simulate a drag whose eased part did not finish before release.
    d.state.customOrbit = {
      pivot: new d.THREE.Vector3(0, 1.5, 0),
      pendingYaw: 0.35,
      pendingPitch: 0.1,
      active: true,
      lastX: 0,
      lastY: 0,
      targetDistance: d.camera.position.distanceTo(d.controls.target),
    };
    const before = d.camera.quaternion.clone();
    d.flushCustomOrbit();
    const after = d.camera.quaternion.clone();
    return {
      angle: before.angleTo(after),
      pendingYaw: d.state.customOrbit.pendingYaw,
      pendingPitch: d.state.customOrbit.pendingPitch,
    };
  });
  expect(result.pendingYaw).toBe(0);
  expect(result.pendingPitch).toBe(0);
  // The full requested rotation is applied, not just the eased part.
  expect(result.angle).toBeGreaterThan(0.3);
});

test('the orbit pivot stays within a stable radius of the focus distance', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/purlin-roof/gable.obj',
    'tests/fixtures/purlin-roof/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.tween = null;
    d.controls.enabled = false;
  });
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(700, 360, { steps: 3 });
  const info = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const orbit = d.state.customOrbit;
    return orbit ? {
      pivotDistance: orbit.pivot.distanceTo(d.camera.position),
      targetDistance: d.camera.position.distanceTo(d.controls.target),
    } : null;
  });
  await page.mouse.up();
  expect(info).not.toBeNull();
  expect(info.pivotDistance).toBeGreaterThanOrEqual(info.targetDistance * 0.5 - 1e-6);
  expect(info.pivotDistance).toBeLessThanOrEqual(info.targetDistance * 2 + 1e-6);
});

test('auto-rotation advances by frame time, not by frame count', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/purlin-roof/gable.obj',
    'tests/fixtures/purlin-roof/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);

  const deltas = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = true;
    d.controls.autoRotate = true;
    d.state.tween = null;
    d.state.customOrbit = null;

    const original = d.controls.update.bind(d.controls);
    const seen = [];
    d.controls.update = (delta) => {
      seen.push(delta);
      return original(delta);
    };

    await new Promise((resolve) => setTimeout(resolve, 400));
    return seen;
  });

  // OrbitControls multiplies autoRotateSpeed by deltaTime. Without the delta
  // it advances a fixed angle per frame, so the camera visibly slows down as
  // the facade adds draw calls and the frame rate drops.
  expect(deltas.length).toBeGreaterThan(2);
  expect(deltas.every((value) => Number.isFinite(value) && value > 0)).toBe(true);
});
