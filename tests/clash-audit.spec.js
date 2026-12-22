import { test, expect } from '@playwright/test';

const FIXTURE = [
  'tests/fixtures/clash/audit.obj',
  'tests/fixtures/clash/audit.mtl',
];

async function openFixture(page) {
  await page.addInitScript(() => {
    try { localStorage.setItem('daeStudioLang', 'ru'); } catch {}
  });
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles(FIXTURE);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.waitForFunction(() => Boolean(globalThis.__holzDebug?.getClashAuditSnapshot));
}

function snapshot(page) {
  return page.evaluate(() => globalThis.__holzDebug.getClashAuditSnapshot());
}

test('duplicates tool highlights identical objects and toggles off', async ({ page }) => {
  await openFixture(page);
  const button = page.locator('#btnDuplicates');
  await expect(button).toBeEnabled();

  await button.click();
  await expect(page.locator('#auditPanel')).toBeVisible();
  await expect(page.locator('#auditDuplicatesSection')).toBeVisible();
  await expect(page.locator('#auditDuplicatesCount')).toHaveText('1');
  await expect(page.locator('#auditDuplicatesMeta')).toContainText('Групп: 1');
  await expect(page.locator('#auditDuplicatesMeta')).toContainText('Объектов: 2');
  await expect(page.locator('#auditDuplicatesList .audit-row')).toHaveCount(1);
  await expect(page.locator('#auditDuplicatesList .audit-row')).toContainText('DupA');
  await expect(page.locator('#auditDuplicatesList .audit-row')).toContainText('2 ×');
  await expect(button).toHaveClass(/active/);
  await expect(button).toHaveAttribute('aria-pressed', 'true');

  let state = await snapshot(page);
  expect(state.duplicatesOn).toBe(true);
  expect(state.duplicateGroupCount).toBe(1);
  expect(state.duplicateGroups).toEqual([['DupA', 'DupB']]);
  expect(state.overlay.duplicateOutlines).toBeGreaterThanOrEqual(2);
  expect(state.overlay.duplicateTints).toBeGreaterThanOrEqual(2);
  expect(state.overlay.duplicateVisible).toBe(true);
  expect(state.overlay.intersectionVisible).toBe(false);

  await button.click();
  await expect(page.locator('#auditPanel')).toBeHidden();
  await expect(button).not.toHaveClass(/active/);
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  state = await snapshot(page);
  expect(state.duplicatesOn).toBe(false);
  expect(state.overlay.duplicateOutlines).toBe(0);
  expect(state.overlay.duplicateTints).toBe(0);
  expect(state.overlay.duplicateVisible).toBe(false);
});

test('intersections tool finds crossing pair, tolerance filters it and row focuses camera', async ({ page }) => {
  await openFixture(page);
  await page.locator('#btnIntersections').click();
  await page.waitForFunction(() => {
    const s = globalThis.__holzDebug.getClashAuditSnapshot();
    return s.intersectionsOn && !s.busy;
  });
  await expect(page.locator('#auditIntersectionsCount')).toHaveText('2');
  await expect(page.locator('#auditIntersectionsMeta')).toContainText('Пар: 2');
  const rows = page.locator('#auditIntersectionsList .audit-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('BeamA');
  await expect(rows.nth(0)).toContainText('BeamB');
  await expect(rows.nth(1)).toContainText('Board 1');
  await expect(rows.nth(1)).toContainText('Board 2');
  // OSB <-> timber pairs (BeamC crossing Board 1/Board 2) are skipped.
  await expect(page.locator('#auditIntersectionsList')).not.toContainText('BeamC');

  let state = await snapshot(page);
  expect(state.intersectionsOn).toBe(true);
  expect(state.intersectionCount).toBe(2);
  expect(state.intersectionPairs.map((pair) => [pair.a, pair.b])).toEqual([
    ['BeamA', 'BeamB'],
    ['Board 1', 'Board 2'],
  ]);
  expect(state.intersectionPairs[0].depthMm).toBeGreaterThan(100);
  expect(state.intersectionPairs[0].segments).toBeGreaterThan(0);
  expect(state.segmentCount).toBeGreaterThan(0);
  expect(state.overlay.intersectionLines).toBe(1);
  expect(state.overlay.intersectionPoints).toBe(1);
  expect(state.overlay.intersectionVisible).toBe(true);

  const tolerance = page.locator('#auditToleranceInput');
  await expect(tolerance).toHaveValue('1');
  await tolerance.fill('300');
  await tolerance.dispatchEvent('change');
  await page.waitForFunction(() => globalThis.__holzDebug.getClashAuditSnapshot().intersectionCount === 0);
  await expect(page.locator('#auditIntersectionsEmpty')).toBeVisible();
  state = await snapshot(page);
  expect(state.overlay.intersectionLines).toBe(0);
  expect(state.overlay.intersectionPoints).toBe(0);
  expect(state.overlay.intersectionVisible).toBe(false);

  await tolerance.fill('1');
  await tolerance.dispatchEvent('change');
  await page.waitForFunction(() => globalThis.__holzDebug.getClashAuditSnapshot().intersectionCount === 2);
  state = await snapshot(page);
  expect(state.overlay.intersectionLines).toBe(1);

  const point = state.intersectionPairs[0].point;
  await page.locator('#auditIntersectionsList .audit-row').first().click();
  await page.waitForTimeout(900);
  const target = await page.evaluate(() => {
    const { x, y, z } = globalThis.__holzDebug.controls.target;
    return { x, y, z };
  });
  expect(Math.abs(target.x - point[0])).toBeLessThan(0.35);
  expect(Math.abs(target.y - 1.2)).toBeLessThan(0.7);
  expect(Math.abs(target.z - point[2])).toBeLessThan(0.3);
});

test('visibility refresh, escape close and model reload clear stale state', async ({ page }) => {
  await openFixture(page);
  await page.locator('#btnDuplicates').click();
  await page.waitForFunction(() => globalThis.__holzDebug.getClashAuditSnapshot().duplicateGroupCount === 1);
  await page.locator('#btnIntersections').click();
  await page.waitForFunction(() => {
    const s = globalThis.__holzDebug.getClashAuditSnapshot();
    return s.intersectionsOn && !s.busy && s.intersectionCount === 2;
  });

  // Hide DupB in the Elements panel: only one duplicate remains visible.
  if (!(await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open')))) {
    await page.locator('#btnElements').click();
  }
  const dupGroup = page.locator('#elementsList .element-group', { hasText: 'DupB' }).first();
  const dupCaret = dupGroup.locator('.group-caret').first();
  if ((await dupCaret.getAttribute('aria-expanded')) !== 'true') {
    await dupCaret.click();
  }
  const dupRow = dupGroup.locator('.element-item', { hasText: 'DupB' }).first();
  await dupRow.locator('.item-eye').click();
  await page.waitForFunction(() => globalThis.__holzDebug.getClashAuditSnapshot().duplicateGroupCount === 0);
  let state = await snapshot(page);
  expect(state.intersectionCount).toBe(2);
  expect(state.overlay.duplicateOutlines).toBe(0);
  await expect(page.locator('#auditDuplicatesEmpty')).toBeVisible();
  await dupRow.locator('.item-eye').click();
  await page.waitForFunction(() => globalThis.__holzDebug.getClashAuditSnapshot().duplicateGroupCount === 1);

  await page.locator('#btnCloseElements').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#auditPanel')).toBeHidden();
  state = await snapshot(page);
  expect(state.duplicatesOn).toBe(false);
  expect(state.intersectionsOn).toBe(false);
  expect(state.overlay.duplicateOutlines).toBe(0);
  expect(state.overlay.intersectionLines).toBe(0);

  // Reloading the model resets an active audit.
  await page.locator('#btnIntersections').click();
  await page.waitForFunction(() => {
    const s = globalThis.__holzDebug.getClashAuditSnapshot();
    return s.intersectionsOn && !s.busy && s.intersectionCount === 2;
  });
  await page.locator('#fileInput').setInputFiles(FIXTURE);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.waitForFunction(() => !globalThis.__holzDebug.state.loading);
  state = await snapshot(page);
  expect(state.intersectionsOn).toBe(false);
  expect(state.intersectionCount).toBe(0);
  expect(state.overlay.intersectionLines).toBe(0);
  await expect(page.locator('#auditPanel')).toBeHidden();
  await page.locator('#btnDuplicates').click();
  await page.waitForFunction(() => globalThis.__holzDebug.getClashAuditSnapshot().duplicateGroupCount === 1);
});
