import { expect } from '@playwright/test';

export async function loadGableFixture(page) {
  const overlay = page.locator('#libraryOverlay');
  if (await overlay.evaluate((element) => !element.hidden)) {
    await page.locator('#btnLibraryClose').click();
  }
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/gable/gable.obj',
    'tests/fixtures/gable/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);

  if (await page.locator('#elementsPanel').evaluate((element) => element.classList.contains('open'))) {
    await page.locator('#btnCloseElements').click();
  }
}

export async function placeFacadeRowOnGable(page) {
  if (await page.locator('#elementsPanel').evaluate((element) => element.classList.contains('open'))) {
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
}

export async function placeGableFacadeRow(page) {
  await page.goto('/?debug');
  await loadGableFixture(page);
  await placeFacadeRowOnGable(page);
}

export async function collectGableFacadeSnapshot(page) {
  await placeGableFacadeRow(page);
  return page.evaluate(() => globalThis.__holzDebug.createFacadeSnapshot());
}
