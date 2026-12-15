import { test, expect } from '@playwright/test';
import { loadGableFixture, placeFacadeRowOnGable } from './helpers/facade-ui.js';

async function openPlacedFacade(page) {
  await page.goto('/?debug');
  await loadGableFixture(page);
  await placeFacadeRowOnGable(page);
  await expect(page.locator('#facadeElementsPanel')).toHaveClass(/open/);
  await page.waitForTimeout(350);
}

test('facade panel resize handle stays outside the scroll area and does not block scrolling', async ({ page }) => {
  test.setTimeout(120000);
  await openPlacedFacade(page);
  await page.locator('.facade-elements-group-head').first().click();
  await page.waitForTimeout(250);

  const metrics = await page.evaluate(() => {
    const panel = globalThis.document.querySelector('#facadeElementsPanel');
    const handle = globalThis.document.querySelector('#facadeElementsPanelResize');
    const body = globalThis.document.querySelector('#facadeGroups');
    const panelRect = panel.getBoundingClientRect();
    const handleRect = handle.getBoundingClientRect();
    const bodyRect = body.getBoundingClientRect();
    const pointX = bodyRect.right - 3;
    const pointY = bodyRect.top + bodyRect.height / 2;
    const atPoint = globalThis.document.elementFromPoint(pointX, pointY);
    return {
      panelRight: panelRect.right,
      handleLeft: handleRect.left,
      handleWidth: handleRect.width,
      bodyRight: bodyRect.right,
      scrollHeight: body.scrollHeight,
      clientHeight: body.clientHeight,
      atPointId: atPoint?.id || '',
      atPointClass: atPoint?.className || '',
      wheelX: bodyRect.right - 3,
      wheelY: bodyRect.top + Math.min(bodyRect.height / 2, 120),
    };
  });

  expect(metrics.handleLeft).toBeGreaterThanOrEqual(metrics.panelRight - 0.5);
  expect(metrics.handleWidth).toBeGreaterThan(0);
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
  expect(metrics.atPointId).not.toBe('facadeElementsPanelResize');
  expect(String(metrics.atPointClass)).not.toContain('panel-resize-handle');

  await page.evaluate(() => {
    globalThis.document.querySelector('#facadeGroups').scrollTop = 0;
  });
  await page.mouse.move(metrics.wheelX, metrics.wheelY);
  await page.mouse.wheel(0, 240);
  await page.waitForTimeout(200);
  const scrollTop = await page.evaluate(
    () => globalThis.document.querySelector('#facadeGroups').scrollTop,
  );
  expect(scrollTop).toBeGreaterThan(0);
});

test('clicking a facade subgroup selects its element and centers the camera', async ({ page }) => {
  test.setTimeout(120000);
  await openPlacedFacade(page);

  const before = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.tween = null;
    return {
      target: d.controls.target.toArray(),
      camera: d.camera.position.toArray(),
      selected: Boolean(d.state.facadeSelected),
    };
  });
  expect(before.selected).toBe(false);

  await page.locator('.facade-elements-group-name').first().click();
  await page.waitForFunction(
    () => Boolean(globalThis.__holzDebug.state.facadeSelected),
    null,
    { timeout: 15000 },
  );
  await page.waitForTimeout(1100);

  const after = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const box = new d.THREE.Box3().setFromObject(row.group);
    const center = box.getCenter(new d.THREE.Vector3());
    return {
      selectedRow: d.state.facadeSelected?.rowIndex ?? null,
      selectedIndex: d.state.facadeSelected?.index ?? null,
      targetDistance: d.controls.target.distanceTo(center),
      camera: d.camera.position.toArray(),
      expanded: row ? d.state.facadeExpandedRows.has(0) : false,
    };
  });
  expect(after.selectedRow).toBe(0);
  expect(after.selectedIndex).toBe(0);
  expect(after.expanded).toBe(true);
  expect(after.targetDistance).toBeLessThan(0.75);
  const moved = Math.hypot(
    after.camera[0] - before.camera[0],
    after.camera[1] - before.camera[1],
    after.camera[2] - before.camera[2],
  );
  expect(moved).toBeGreaterThan(0.25);
});

test('collapse all button collapses facade type groups and all subgroups', async ({ page }) => {
  test.setTimeout(120000);
  await openPlacedFacade(page);
  if (await page.locator('.facade-elements-group').first().evaluate((el) => el.classList.contains('collapsed'))) {
    await page.locator('.facade-elements-group-head').first().click();
  }
  const collapseAll = page.locator('#btnCollapseAllFacadeGroups');
  await expect(collapseAll).toBeVisible();
  await expect(collapseAll).toBeEnabled();

  await collapseAll.click();
  await page.waitForTimeout(200);
  const collapsed = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const typeGroups = [...globalThis.document.querySelectorAll('.facade-type-group')];
    const rowGroups = [...globalThis.document.querySelectorAll('.facade-elements-group')];
    return {
      typeCount: typeGroups.length,
      collapsedTypes: typeGroups.filter((el) => el.classList.contains('collapsed')).length,
      rowCount: rowGroups.length,
      collapsedRows: rowGroups.filter((el) => el.classList.contains('collapsed')).length,
      expandedRows: d.state.facadeExpandedRows.size,
      typeKeysCollapsed: d.state.facadeRows.every((row) => d.state.facadeCollapsedTypes.has(
        row.params?.detail ? (row.params.detailKey || 'detail1') : (row.params?.elementId || row.params?.kind || 'wall'),
      )),
      buttonDisabled: globalThis.document.querySelector('#btnCollapseAllFacadeGroups').disabled,
    };
  });
  expect(collapsed.typeCount).toBeGreaterThan(0);
  expect(collapsed.collapsedTypes).toBe(collapsed.typeCount);
  expect(collapsed.rowCount).toBeGreaterThan(0);
  expect(collapsed.collapsedRows).toBe(collapsed.rowCount);
  expect(collapsed.expandedRows).toBe(0);
  expect(collapsed.typeKeysCollapsed).toBe(true);
  expect(collapsed.buttonDisabled).toBe(true);

  await page.locator('.facade-type-group-head').first().click();
  await page.waitForTimeout(150);
  await expect(collapseAll).toBeEnabled();
  await expect(page.locator('.facade-type-group').first()).not.toHaveClass(/collapsed/);
});
