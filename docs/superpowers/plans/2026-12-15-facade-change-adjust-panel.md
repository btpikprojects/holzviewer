# Facade Change Adjust Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the existing base-row adjust popup into a shared change panel for Move, Length/width, and Rotate drags, and reduce the rotation rings to one fifth of their current radius.

**Architecture:** Keep the existing `#facadeBaseAdjust` DOM and classes, replace the base-specific state/functions with generic `facadeChangeAdjust` state. Finish handlers record the existing one-step history entry, then open the panel with a per-action `apply(value)` closure that builds params from the pre-drag snapshot. Live edits replace the row without adding history; cancel restores the snapshot and removes the pending history entry. Add pure adjusted-params helpers for every resize handle and rotation-ring drag.

**Tech Stack:** Three.js, vanilla ES modules, Playwright, Node test runner, ESLint, custom build script.

**Spec:** `docs/superpowers/specs/2026-12-15-facade-change-adjust-panel-design.md`

## Global Constraints

- Panel appears after handle drags only; numeric fields in the coordinates/rotation blocks do not open it.
- Panel edits are computed from the state before the drag; drag + panel edits are one Undo action.
- Enter, Close, or click outside commits; Esc restores before-drag state and removes the pending history entry; Ctrl+Z while open cancels.
- Existing `#facadeBaseAdjust` DOM ids and base-row behavior remain compatible.
- Rotation rings use `clamp(max(baseSize) * 0.08, 0.08, 0.7)`; line-loop thickness stays screen-constant.
- No payload/schema changes and no migration of saved projects.
- Existing full facade suite must stay green except the known baseline `BSH4 row height handles snap to wood edges`.

## Review Focus

- Cancel/Esc/undo after panel edits must not leave a phantom history entry or partially edited row.
- Resize panel apply must produce the same anchor/fixed-edge behavior as the original drag for both start and end handles, including stepped manual-wall profiles.
- Rotation panel edits must rotate stored cuts with the row and preserve/remove `rotationPivot` consistently.
- Base-row existing popup tests must keep passing with the generalized implementation.
- A second action started while the panel is open must commit the first action first (real pointer flow).

---

### Task 1: Generic Change Panel and Move Drag

**Files:**
- Modify: `src/core/state.js`
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/app/85-ui-events.js`
- Modify: `src/app/40-elements-history.js`
- Modify: `src/ui/i18n.js`
- Modify: `index.html`
- Modify: `styles/help.css`
- Test: `tests/facade.spec.js`

**Interfaces:**
- Replace `state.facadeBaseAdjust` with `state.facadeChangeAdjust`.
- Produces:
  - `openFacadeChangeAdjust({ rowIndex, beforeParams, value, apply, titleKey, labelKey, unitKey, metaLabelKey, metaUnitKey, metaValue, historyEntry, step })`
  - `applyFacadeChangeAdjustDelta(value)`
  - `commitFacadeChangeAdjust()`
  - `cancelFacadeChangeAdjust()`
  - `closeFacadeChangeAdjustUi()`
  - `recordFacadeDragHistory(rowIndex, beforeParams, finalParams) -> historyEntry | null`, using `replaceFacadeAnyRow`.
  - `removeFacadeHistoryEntry(entry)`.
- Existing DOM refs `dom.facadeBaseAdjust*` remain; content is dynamic.

- [ ] **Step 1: Write the failing Move-panel test**

Build a synthetic row, select it, enter `move` mode, and drag the green up handle +1 m (reuse the projection pattern in `rotated row coordinates and move follow the effective frame`).

```js
test('move drag opens change panel and edits in one undo', async ({ page }) => {
  // build/select row, setFacadeEditMode('move'), project up handle, drag +1m, finishFacadeElevationDrag()
  const panelVisible = await page.locator('#facadeBaseAdjust').isVisible();
  const label = await page.locator('#facadeBaseAdjustDeltaLabel').textContent();
  const value = Number(await page.locator('#facadeBaseAdjustDelta').inputValue());
  const afterDrag = await page.evaluate(() => /* effective origin y */);
  await page.locator('#facadeBaseAdjustDelta').fill('1500');
  const afterEdit = await page.evaluate(() => /* effective origin y */);
  await page.locator('#facadeBaseAdjustDelta').press('Enter');
  await page.keyboard.press('Control+z');
  const afterUndo = await page.evaluate(() => /* effective origin y */);
  expect(panelVisible).toBe(true);
  expect(label).toBe('Перемещение');
  expect(value).toBeCloseTo(1000, 0);
  expect(afterEdit - afterDrag).toBeCloseTo(0.5, 2);
  expect(afterUndo).toBeCloseTo(afterDrag - 1, 2);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "move drag opens change panel" --reporter=list`
Expected: FAIL because no panel opens after Move.

- [ ] **Step 3: Implement the generic panel and migrate base**

- Add generic state/UI functions; format values (mm rounded, degrees up to 2 decimals), dynamic title/label/unit/footer, input step, focus/select.
- Keep history entry created at drag finish: `recordFacadeDragHistory` restores `beforeParams`, records the final params through `replaceFacadeAnyRow`, and returns the new `state.historyUndo` entry.
- Live `apply` calls `adjust.apply(value)` and updates the footer; commit with final equal to before removes the entry; cancel replaces `beforeParams` and removes the entry.
- Update global pointerdown capture, input listeners, Escape/Ctrl+Z handling, `chooseFacadeElement`, `exitFacadeMode`, `clearFacadeRows`, and `undoHistory` to the generic state/functions.
- Update panel CSS to the glass style; keep ids/classes.
- Migrate `finishFacadeBaseDrag` / old base adjust functions to the generic panel with the same base behavior and ids.
- Add i18n keys in ru/de/en: generic title `Изменение ряда`, Move label `Перемещение`, meta `Позиция Y`, unit `°`; keep old base keys where reused.

- [ ] **Step 4: Run the Move test and existing base-adjust tests**

Run:
```bash
npx playwright test tests/facade.spec.js -g "move drag opens change panel|base profile can be extended by dragging|base profile extension can be cancelled|base profile can be extended from the start|rotated row coordinates and move" --reporter=list
```
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/core/state.js src/app/91-facade-mode.js src/app/85-ui-events.js src/app/40-elements-history.js src/ui/i18n.js index.html styles/help.css tests/facade.spec.js src/main.js
git commit -m "feat: add generic facade change adjust panel"
```

---

### Task 2: Resize Drag Change Panels

**Files:**
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/ui/i18n.js`
- Test: `tests/facade.spec.js`

**Interfaces:**
- Produces pure helpers returning cloned params from `beforeParams`:
  - `facadeWallAdjustedParams(beforeParams, side, deltaMeters)`
  - `facadeRoofAdjustedParams(beforeParams, side, deltaMeters)`
  - `facadeBlendeAdjustedParams(beforeParams, side, deltaMeters)`
  - `facadeBaseAdjustedParams(beforeParams, side, deltaMeters)`
- Each preserves `rotation`/`rotationPivot`, keeps the same fixed-edge behavior as the corresponding drag setter, and translates stored cuts by origin delta via `facadeTranslateParamsCuts`.
- Finish handlers record history via `recordFacadeDragHistory` and open the generic panel with initial delta in mm and a `metaValue` footer.

- [ ] **Step 1: Write the failing resize-panel tests**

Add two e2e tests:

```js
test('roof width drag opens change panel and edits width in one undo', async ({ page }) => {
  // build roof row, resize mode, drag end width handle +0.5m, finishFacadeRoofDrag()
  // panel visible; label 'Ширина'; input ~500; fill '800' => width before+0.8
  // Enter; Ctrl+Z => width before drag
});

test('wall length drag opens change panel and edits length in one undo', async ({ page }) => {
  // build manual wall row, resize mode, drag end length handle +1m, finishFacadeWallDrag()
  // panel visible; label 'Удлинение'; input ~1000; fill '1500' => length before+1.5
  // Enter; Ctrl+Z => length before drag
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx playwright test tests/facade.spec.js -g "roof width drag opens change panel|wall length drag opens change panel" --reporter=list`
Expected: FAIL because resize drags do not open the panel.

- [ ] **Step 3: Implement resize adjusted helpers and hook finishes**

- Implement the four pure adjusted-params helpers with the same clamps and anchoring rules used by the existing drag updates:
  - wall: start/end length + profile slope, top/bottom manual height + profile shift, normal offset via origin shift;
  - roof: start/end width, eave/ridge length, normal offset + `manualOffset`;
  - Blende/cap: top/bottom `rowHeight`/`bottomY` with top or bottom fixed;
  - base: start/end length with rebuilt/trimmed bottom profile.
- Add labels/footers in ru/de/en: `Удлинение`, `Ширина`, `Высота`, `Отступ`; footers `Длина ряда`, `Ширина ряда`, `Высота ряда`.
- Hook `finishFacadeWallDrag`, `finishFacadeRoofDrag`, `finishFacadeBlendeDrag`, `finishFacadeBaseDrag` to record history and open the panel using these helpers.
- Keep offset handles sharing the same panel with their scalar offset delta.

- [ ] **Step 4: Run the new tests and existing handle/adjust tests**

Run:
```bash
npx playwright test tests/facade.spec.js -g "roof width drag opens change panel|wall length drag opens change panel|manual wall handles extend|manual roof handles|base row handles work outside|base profile can be extended by dragging" --reporter=list
```
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/app/91-facade-mode.js src/ui/i18n.js tests/facade.spec.js src/main.js index.html
git commit -m "feat: add resize change panel for facade rows"
```

---

### Task 3: Rotation Drag Change Panel

**Files:**
- Modify: `src/app/92-facade-rotation.js`
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/ui/i18n.js`
- Test: `tests/facade.spec.js`

**Interfaces:**
- Hook `finishFacadeRotationDrag` to record history and open the panel with:
  - initial value = `radToDeg(drag.totalAngle)` degrees;
  - label `Поворот`, unit `°`, footer `Ось` = `X`/`Y`/`Z`;
  - apply(valueDeg): compose `Qdelta * Qbefore` around the captured `drag.axisWorld` and pivot, rotate stored cuts by `Qdelta`, set/remove `rotationPivot` consistently, and `replaceFacadeAnyRow`.
- Reuse `recordFacadeDragHistory`, `removeFacadeHistoryEntry`, generic panel.

- [ ] **Step 1: Write the failing rotation-panel test**

```js
test('rotation drag opens change panel and edits angle in one undo', async ({ page }) => {
  // build cut wall row, select, rotate mode, camera front, drag Z ring by 20deg, finishFacadeRotationDrag()
  // panel visible; label 'Поворот'; input ~20; footer axis Z
  // fill '45'; rotation quaternion equals Z 45deg; stored cut normal rotated accordingly
  // Enter; Ctrl+Z => rotation and cut restore to before drag
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "rotation drag opens change panel" --reporter=list`
Expected: FAIL because rotation drag does not open the panel.

- [ ] **Step 3: Implement rotation panel apply**

- Replace `finishFacadeRotationDrag` history block with `recordFacadeDragHistory` + `openFacadeChangeAdjust`.
- Ensure apply with 0 or compensating angle removes `rotationPivot` if the resulting quaternion is identity, otherwise keeps the captured pivot.
- Add i18n labels `Поворот`, `Ось`.
- Keep existing ring/rotation tests working (snapshot/clear/restore/undo paths).

- [ ] **Step 4: Run the new test and existing rotation/cut tests**

Run:
```bash
npx playwright test tests/facade.spec.js -g "rotation drag opens change panel|rotate mode shows rings|cut follows rotated row|rotated row handles" --reporter=list
```
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/app/92-facade-rotation.js src/app/91-facade-mode.js src/ui/i18n.js tests/facade.spec.js src/main.js index.html
git commit -m "feat: add rotation change panel for facade rows"
```

---

### Task 4: Five-Times Smaller Rotation Rings

**Files:**
- Modify: `src/app/92-facade-rotation.js`
- Test: `tests/facade.spec.js`

**Interfaces:**
- Change radius in `updateFacadeRotationHandles` to `THREE.MathUtils.clamp(Math.max(size.x, size.y, size.z) * 0.08, 0.08, 0.7)`.

- [ ] **Step 1: Add the failing radius assertion**

In `rotate mode shows rings and dragging rotates the row with one undo`, assert for the 4 m wall fixture:
```js
expect(result.radiusBefore).toBeCloseTo(0.32, 2);
```
Keep the existing stability assertion `radiusAfter ≈ radiusBefore`.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "rotate mode shows rings" --reporter=list`
Expected: FAIL because the radius is about 1.6 instead of 0.32.

- [ ] **Step 3: Implement the smaller radius**

Update the radius formula; keep line-loop geometry and hover scaling.

- [ ] **Step 4: Run the ring test**

Run: `npx playwright test tests/facade.spec.js -g "rotate mode shows rings" --reporter=list`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/92-facade-rotation.js tests/facade.spec.js src/main.js index.html
git commit -m "feat: shrink facade rotation rings five times"
```

---

### Task 5: Documentation and Full Regression

**Files:**
- Modify: `README.md`
- Modify: `docs/superpowers/specs/2026-12-15-facade-change-adjust-panel-design.md`
- Test: `tests/facade.spec.js`

- [ ] **Step 1: Document the panel**

Add a short README paragraph: after Move/Length-width/Rotate handle drags the change panel appears with the changed delta in mm/degrees, edits replace the drag from its pre-drag state, Enter/outside commits one Undo, Esc/Ctrl+Z cancels, and numeric fields do not open it. Note the rotation rings are five times smaller.

- [ ] **Step 2: Run full verification**

Run:
```bash
npm run build:app
npm test
npm run lint
npx playwright test tests/facade.spec.js --reporter=list
```
Expected: build succeeds, unit tests pass, lint 0 errors, all facade tests pass except the known `BSH4 row height handles snap to wood edges` baseline (unrelated flakes that pass in isolation may be rerun).

- [ ] **Step 3: Commit**

```bash
git add README.md docs/superpowers/specs/2026-12-15-facade-change-adjust-panel-design.md src/main.js index.html
git commit -m "docs: document the facade change adjust panel"
```
