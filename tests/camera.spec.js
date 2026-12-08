import { expect, test } from '@playwright/test';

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
