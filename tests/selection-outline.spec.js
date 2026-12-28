import { test, expect } from '@playwright/test';

test('selecting many elements uses merged selection overlays', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/purlin-roof/gable.obj',
    'tests/fixtures/purlin-roof/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.waitForFunction(() => globalThis.__holzDebug?.state?.elements?.length > 0);

  const result = await page.evaluate(() => {
    const debug = globalThis.__holzDebug;
    const doc = globalThis.document;
    const all = debug.state.elements.slice();
    debug.state.selectedElements = all;
    const start = performance.now();
    debug.refreshSelectionUI();
    const firstMs = performance.now() - start;
    const first = {
      outlines: debug.selectionOutline.children.length,
      tints: debug.selectionTint.children.length,
      outlineGeometry: debug.selectionOutline.children[0]?.geometry?.attributes?.position?.count || 0,
      tintGeometry: debug.selectionTint.children[0]?.geometry?.attributes?.position?.count || 0,
      visible: debug.selectionOutline.visible && debug.selectionTint.visible,
      rows: doc.querySelectorAll('.element-item.is-selected').length,
      groups: doc.querySelectorAll('.element-group.has-selected').length,
    };
    debug.state.selectedElements = [];
    debug.refreshSelectionUI();
    const cleared = {
      outlines: debug.selectionOutline.children.length,
      tints: debug.selectionTint.children.length,
      visible: debug.selectionOutline.visible || debug.selectionTint.visible,
      rows: doc.querySelectorAll('.element-item.is-selected').length,
    };
    debug.state.selectedElements = all;
    const secondStart = performance.now();
    debug.refreshSelectionUI();
    const secondMs = performance.now() - secondStart;
    return { count: all.length, firstMs, secondMs, first, cleared };
  });

  expect(result.count).toBeGreaterThan(10);
  expect(result.first.rows).toBe(result.count);
  expect(result.first.outlines).toBe(1);
  expect(result.first.tints).toBe(1);
  expect(result.first.outlineGeometry).toBeGreaterThan(0);
  expect(result.first.tintGeometry).toBeGreaterThan(0);
  expect(result.first.visible).toBe(true);
  expect(result.cleared).toEqual({ outlines: 0, tints: 0, visible: false, rows: 0 });
  expect(result.secondMs).toBeLessThan(1000);
});
