import { test, expect } from '@playwright/test';
import {
  placeGableFacadeRow,
  placeGableRoofRow,
} from './helpers/facade-ui.js';

async function expandFirstRow(page) {
  await page.locator('.facade-elements-group-head').first().click();
  await expect(page.locator('.facade-sheet-row').first()).toBeVisible();
}

async function facadeState(page) {
  return page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      rows: d.state.facadeRows.length,
      sheets: d.state.facadeSheets.length,
      indexes: d.state.facadeSheets.map((sheet) => sheet.index),
      skip: d.state.facadeRows[0]?.params?.skip || [],
      positions: d.state.facadeSheets.map((sheet) => ({
        index: sheet.index,
        position: sheet.mesh.position.toArray(),
      })),
    };
  });
}

test('deletes one wall sheet and keeps the neighbors in place', async ({ page }) => {
  test.setTimeout(120000);
  await placeGableFacadeRow(page);
  await expandFirstRow(page);

  const before = await facadeState(page);
  expect(before.sheets).toBeGreaterThan(4);

  await page.locator('.facade-sheet-row').nth(1).locator('.facade-sheet-delete').click();
  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.facadeSheets.length),
  ).toBe(before.sheets - 1);

  const after = await facadeState(page);
  expect(after.skip).toContain(before.indexes[1]);
  expect(after.indexes).not.toContain(before.indexes[1]);

  const beforePositions = new Map(before.positions.map((item) => [item.index, item.position]));
  for (const item of after.positions) {
    const previous = beforePositions.get(item.index);
    expect(previous).toBeTruthy();
    for (let axis = 0; axis < 3; axis += 1) {
      expect(item.position[axis]).toBeCloseTo(previous[axis], 5);
    }
  }
});

test('undo restores a deleted wall sheet', async ({ page }) => {
  test.setTimeout(120000);
  await placeGableFacadeRow(page);
  await expandFirstRow(page);

  const before = await facadeState(page);
  await page.locator('.facade-sheet-row').nth(1).locator('.facade-sheet-delete').click();
  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.facadeSheets.length),
  ).toBe(before.sheets - 1);

  await page.locator('#toastAction').click();
  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.facadeSheets.length),
  ).toBe(before.sheets);

  const after = await facadeState(page);
  expect(after.skip).toEqual([]);
  expect(after.indexes).toEqual(before.indexes);
});

test('deletes a whole wall row and Ctrl+Z restores it', async ({ page }) => {
  test.setTimeout(120000);
  await placeGableFacadeRow(page);

  const before = await facadeState(page);
  await page.locator('.facade-group-delete').first().click();
  await expect.poll(
    () => page.evaluate(() => ({
      rows: globalThis.__holzDebug.state.facadeRows.length,
      sheets: globalThis.__holzDebug.state.facadeSheets.length,
    })),
  ).toEqual({ rows: 0, sheets: 0 });
  await expect(page.locator('#facadeElementsPanel')).not.toHaveClass(/open/);
  await expect(page.locator('#btnFacadePanelChip')).not.toHaveClass(/visible/);

  await page.keyboard.press('Control+z');
  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length),
  ).toBe(1);
  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.facadeSheets.length),
  ).toBe(before.sheets);
});

test('deleting the last visible sheet removes the row', async ({ page }) => {
  test.setTimeout(120000);
  await placeGableFacadeRow(page);
  await expandFirstRow(page);

  const before = await facadeState(page);
  for (let index = 0; index < before.sheets; index += 1) {
    await page.locator('.facade-sheet-row').first().locator('.facade-sheet-delete').click();
    await expect.poll(
      () => page.evaluate(() => globalThis.__holzDebug.state.facadeSheets.length),
    ).toBe(before.sheets - index - 1);
  }

  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length),
  ).toBe(0);
  await expect(page.locator('#facadeElementsPanel')).not.toHaveClass(/open/);
});

test('Delete removes the selected sheet but not while typing', async ({ page }) => {
  test.setTimeout(120000);
  await placeGableFacadeRow(page);
  await expandFirstRow(page);

  const before = await facadeState(page);
  await page.locator('.facade-sheet-item').first().click();
  await page.keyboard.press('Delete');
  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.facadeSheets.length),
  ).toBe(before.sheets - 1);

  const afterDelete = await facadeState(page);
  expect(afterDelete.skip.length).toBe(1);

  await page.locator('#btnElements').click();
  await page.locator('#elementsSearch').focus();
  await page.keyboard.press('Delete');
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.facadeSheets.length))
    .toBe(afterDelete.sheets);
});

test('deletes a roof sheet and keeps the roof gap', async ({ page }) => {
  test.setTimeout(120000);
  await placeGableRoofRow(page);
  await expandFirstRow(page);

  const before = await facadeState(page);
  expect(before.sheets).toBeGreaterThan(3);
  await page.locator('.facade-sheet-row').nth(1).locator('.facade-sheet-delete').click();
  await expect.poll(
    () => page.evaluate(() => globalThis.__holzDebug.state.facadeSheets.length),
  ).toBe(before.sheets - 1);

  const after = await facadeState(page);
  expect(after.skip).toContain(before.indexes[1]);
  expect(after.indexes).not.toContain(before.indexes[1]);
});
