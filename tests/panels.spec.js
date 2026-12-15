import { test, expect } from '@playwright/test';
import { placeGableFacadeRow } from './helpers/facade-ui.js';

test('element and facade panels are wider by default and show full coordinates', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();

  const elementWidth = await page.evaluate(() => (
    globalThis.document.querySelector('#elementsPanel').getBoundingClientRect().width
  ));
  expect(elementWidth).toBeGreaterThanOrEqual(360);

  await placeGableFacadeRow(page);
  await page.locator('.facade-elements-group-head').first().click();
  const info = await page.evaluate(() => {
    const doc = globalThis.document;
    const panel = doc.querySelector('#facadeElementsPanel');
    const details = doc.querySelector('.facade-coords');
    if (details) details.open = true;
    const panelRect = panel.getBoundingClientRect();
    const inputs = [...doc.querySelectorAll('.facade-coord-field input')].map((input) => {
      const rect = input.getBoundingClientRect();
      return {
        width: rect.width,
        left: rect.left,
        right: rect.right,
        visible: rect.width > 0 && rect.height > 0,
      };
    });
    return {
      panelWidth: panelRect.width,
      panelLeft: panelRect.left,
      panelRight: panelRect.right,
      inputs,
    };
  });

  expect(info.panelWidth).toBeGreaterThanOrEqual(400);
  expect(info.inputs.length).toBeGreaterThanOrEqual(8);
  for (const input of info.inputs) {
    expect(input.visible).toBe(true);
    expect(input.width).toBeGreaterThanOrEqual(60);
    expect(input.left).toBeGreaterThanOrEqual(info.panelLeft);
    expect(input.right).toBeLessThanOrEqual(info.panelRight);
  }
});

test('element and facade panel resize handles widen the panels and remember the width', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('library/elements/wandtrapezblech.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  if (!(await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open')))) {
    await page.locator('#btnElements').click();
    await page.waitForTimeout(450);
  }

  const elementsBefore = await page.locator('#elementsPanel').boundingBox();
  const elementsHandle = await page.locator('#elementsPanelResize').boundingBox();
  expect(elementsBefore).not.toBeNull();
  expect(elementsHandle).not.toBeNull();
  await page.mouse.move(elementsHandle.x + elementsHandle.width / 2, elementsHandle.y + 80);
  await page.mouse.down();
  await page.mouse.move(elementsHandle.x - 70, elementsHandle.y + 80, { steps: 8 });
  await page.mouse.up();
  const elementsAfter = await page.locator('#elementsPanel').boundingBox();
  expect(elementsAfter.width).toBeGreaterThan(elementsBefore.width + 40);
  const storedElements = await page.evaluate(() => Number(localStorage.getItem('daeElementsPanelWidth')));
  expect(storedElements).toBeCloseTo(elementsAfter.width, 0);

  await placeGableFacadeRow(page);
  await page.waitForTimeout(450);
  const facadeBefore = await page.locator('#facadeElementsPanel').boundingBox();
  const facadeHandle = await page.locator('#facadeElementsPanelResize').boundingBox();
  expect(facadeBefore).not.toBeNull();
  expect(facadeHandle).not.toBeNull();
  await page.mouse.move(facadeHandle.x + facadeHandle.width / 2, facadeHandle.y + 80);
  await page.mouse.down();
  await page.mouse.move(facadeHandle.x + facadeHandle.width + 80, facadeHandle.y + 80, { steps: 8 });
  await page.mouse.up();
  const facadeAfter = await page.locator('#facadeElementsPanel').boundingBox();
  expect(facadeAfter.width).toBeGreaterThan(facadeBefore.width + 50);
  const storedFacade = await page.evaluate(() => Number(localStorage.getItem('daeFacadePanelWidth')));
  expect(storedFacade).toBeCloseTo(facadeAfter.width, 0);

  await page.reload();
  await page.waitForFunction(() => Boolean(globalThis.__holzDebug));
  await page.locator('#btnLibraryClose').click();
  const restored = await page.evaluate(() => ({
    elements: globalThis.document.querySelector('#elementsPanel').getBoundingClientRect().width,
    facade: globalThis.document.querySelector('#facadeElementsPanel').getBoundingClientRect().width,
  }));
  expect(restored.elements).toBeCloseTo(elementsAfter.width, 0);
  expect(restored.facade).toBeCloseTo(facadeAfter.width, 0);
});
