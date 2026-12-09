# Base Profile Manual Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the user drag the end of a placed `Sockelprofil Giebelwand Standard` row along the wall, adjust the resulting length in a Blender-style floating panel, seat the profile 34 mm lower on the curb, and default it to RAL 7016.

**Architecture:** Extend the existing base-row builder and facade pointer flow. A new orange end handle is raycast before OrbitControls; the drag projects the pointer ray onto the row's wall plane. Only the base row is rebuilt live. After release a small HTML panel edits the signed extension and commits one history entry. The element manifest carries the `-0.034` seat offset and the RAL 7016 colour.

**Tech Stack:** Vanilla ES modules bundled by `scripts/build-app.mjs`, Three.js, Playwright, Node test runner.

**Spec:** `docs/superpowers/specs/2026-12-08-base-profile-extension-design.md`

> **Amendment 2026-12-08:** Both ends use small orange arrows. Either end moves while the opposite stays fixed; the arrows remain available outside facade mode. Step snapping is non-blocking when dragging outward, so the front end can reach the outer beam and the start end can reach the rear curb edge. The base picker accepts points on the wood or the concrete curb; the arrows sit on the end faces. Points and arrow drags snap to real vertices/edges and show the ruler cursor on concrete too. Curb-only placements search both sides of the curb within 0.9 m and take the nearest wall, so rear rows stay at the rear.

## Global Constraints

- Base pieces stay 4.5 m with a 210 mm overlap; the last piece is cut at the run end.
- The row start is fixed; only the end moves. Minimum row length is 0.5 m.
- `seatOffset` is `-0.034` for this element; every segment level is shifted by it.
- The default row colour is `#383e42` (RAL 7016) from the element manifest.
- Dragging must not rotate the camera, select a sheet, or place a new row.
- Only the edited base row is rebuilt; wall and roof rows are untouched.
- One drag + numeric edit is one undo entry.
- Keep the source deployment target `btpikprojects/holzviewer`; do not touch the mirror repository.

## Review Focus

- Dragging near a curb step: the end snaps to the refined step and the pieces rebuild on the correct level.
- Dragging while the pointer started on the handle: no camera orbit, no facade click, no selection.
- Editing a negative delta: the row shortens but never below 0.5 m; Esc restores the pre-drag row.
- Undo after commit: one Ctrl+Z restores the pre-drag length, curb profile and piece layout.
- The 34 mm seat offset on a stepped curb: both levels shift by 34 mm and the start stays fixed.

---

### Task 1: Seat offset and RAL 7016 default

**Files:**
- Modify: `library/elements/elements.json`
- Modify: `src/app/91-facade-mode.js` (`ensureFacadeElement`, `createFacadeBase`, `buildFacadeBase`)
- Test: `tests/facade.spec.js` (base profile test)

**Interfaces:**
- Consumes: the existing `buildFacadeBase(params)` and `createFacadeBase(best)`.
- Produces: `info.base.seatOffset` from the element; base rows carry `params.seatOffset` and `params.color`; placed segment levels include the offset.

- [ ] **Step 1: Update the failing test expectations**

In the base profile test, expect the placed levels to be `0.466` and `0.966` (fixture curb `0.5`/`1.0` minus `0.034`), keep the flush/cut assertions, and add:

```js
expect(row.params.color).toBe('#383e42');
expect(row.params.seatOffset).toBeCloseTo(-0.034, 3);
```

- [ ] **Step 2: Run the base test to verify it fails**

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade.spec.js -g "base profile repeats"`
Expected: FAIL because the bottoms are still `0.5`/`1.0` and the color/offset are absent.

- [ ] **Step 3: Add the manifest property and use it**

Add `"seatOffset": -0.034` to the `sockelprofil-giebelwand-standard` entry in `library/elements/elements.json`.

In `ensureFacadeElement`, include `seatOffset: Number(target.seatOffset) || 0` in the returned `base` object.

In `createFacadeBase`, set `color: state.facadeElement?.color || state.facadeColor`, `seatOffset: Number(state.facadeElement?.seatOffset) || 0`, and make the stored `bottomY` `min(profile)+seatOffset`.

In `buildFacadeBase` read `seatOffset` from `params` or `info.base`, and use `baseY = levelAt(cursor) + seatOffset`; set the row `bottomY` to `min(raw profile)+seatOffset`. Keep the stored `bottomProfile` raw (curb tops).

- [ ] **Step 4: Run the base test to verify it passes**

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade.spec.js -g "base profile repeats"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add library/elements/elements.json src/app/91-facade-mode.js tests/facade.spec.js
git commit -m "feat: seat base profiles 34 mm lower and default to RAL 7016"
```

---

### Task 2: Base end handle and live drag**Files:**
- Modify: `src/core/state.js` (`facadeBaseDrag`, `facadeBaseHandleRow`)
- Modify: `src/app/00-core-scene.js` (new `facadeBaseHandleGroup`)
- Modify: `src/app/91-facade-mode.js` (handle creation, `setFacadeBaseLength`, drag functions)
- Modify: `src/app/85-ui-events.js` (pointerdown/move/up intercepts)
- Test: `tests/facade.spec.js` (new drag test)

**Interfaces:**
- Produces:
  - `replaceFacadeBaseRow(rowIndex, params) -> THREE.Group | null`
  - `setFacadeBaseLength(rowIndex, length, { profile = null } = {}) -> THREE.Group | null`
  - `updateFacadeBaseHandle(rowIndex = state.facadeBaseHandleRow) -> void`
  - `startFacadeBaseDrag(clientX, clientY) -> boolean`
  - `updateFacadeBaseDrag(clientX, clientY) -> void`
  - `finishFacadeBaseDrag() -> void`
  - `cancelFacadeBaseDrag(restore = true) -> void`
- `state.facadeBaseDrag`: `{ rowIndex, beforeParams, startLength, length, profile, pointerId } | null`.
- `state.facadeBaseHandleRow`: integer row index or `null`.
- `replaceFacadeBaseRow` disposes the old group and stores the new `{ group, params }` at the same index.
- `setFacadeBaseLength` samples/trims the profile and delegates to `replaceFacadeBaseRow`.

- [ ] **Step 1: Write the failing drag test**

Add a Playwright test after the base profile test. It places the same fixture row, then:

```js
const drag = await page.evaluate(() => {
  const d = globalThis.__holzDebug;
  const row = d.state.facadeRows[0];
  const origin = new d.THREE.Vector3().fromArray(row.params.origin);
  const axisX = new d.THREE.Vector3().fromArray(row.params.axisX);
  const axisZ = new d.THREE.Vector3().fromArray(row.params.axisZ);
  const start = origin.clone().addScaledVector(axisX, row.params.length)
    .addScaledVector(axisZ, 0.12);
  const pieces = row.group.children
    .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy);
  const lastPiece = pieces.reduce((best, child) => (
    !best || child.userData.facadeSheet.leftOffset > best.userData.facadeSheet.leftOffset
      ? child
      : best
  ), null);
  start.y = lastPiece.userData.facadeSheet.bottomY + 0.06;
  const end = start.clone().addScaledVector(axisX, 2);
  const project = (point) => {
    const p = point.clone().project(d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (p.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-p.y * 0.5 + 0.5) * rect.height,
    };
  };
  const azimuth = Math.atan2(
    d.camera.position.x - d.controls.target.x,
    d.camera.position.z - d.controls.target.z,
  );
  return { start: project(start), end: project(end), length: row.params.length, azimuth };
});
await page.mouse.move(drag.start.x, drag.start.y);
await page.mouse.down();
await page.mouse.move(drag.end.x, drag.end.y, { steps: 12 });
await page.mouse.up();
await page.waitForTimeout(400);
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
expect(after.length).toBeGreaterThan(drag.length + 1.5);
expect(Math.abs(after.azimuth - drag.azimuth)).toBeLessThan(0.01);
```

Add a second drag test for the snap: place the row, then drag the end **backwards** to a point around `t≈4.9`; assert the final length is the fixture step at `4.8` (±0.02) and the row has the expected two levels.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade.spec.js -g "base profile can be extended by dragging|base row end snaps to a curb step"`
Expected: FAIL because the handle and drag do not exist.

- [ ] **Step 3: Add the handle and drag logic**

In `00-core-scene.js` add:

```js
const facadeBaseHandleGroup = new THREE.Group();
facadeBaseHandleGroup.name = 'Facade base handle';
scene.add(facadeBaseHandleGroup);
```

In `91-facade-mode.js` create a sphere handle (radius ~0.1, emissive orange, `depthTest: false`, `renderOrder: 1005`) with `userData.facadeBaseHandle = { rowIndex }`. Show it for `state.facadeBaseHandleRow`, positioned at `origin + axisX*length + axisZ*0.12`; `y` is the last piece's `sheetData.bottomY + 0.06` (the placed level at the row end), so a stepped row puts the handle on the high side.

`replaceFacadeBaseRow` replaces only `state.facadeRows[rowIndex]`: remove and dispose the old group (extract the disposal from `clearFacadeRows`), build with `buildFacadeBase`, store `{ group, params }`, call `refreshFacadeSheets(false)` and `updateFacadeBaseHandle(rowIndex)`.

`setFacadeBaseLength` clones the row params with the new length, samples the curb profile with `buildFacadeBottomProfile(origin, axisX, length, 0)` unless a trimmed `profile` is supplied, and calls `replaceFacadeBaseRow`.

`startFacadeBaseDrag` raycasts `facadeBaseHandleGroup`; on a hit it stores the row index, `beforeParams` clone, start length and a probe profile covering `length + 5 m` (minimum 15 m), and returns true.

`updateFacadeBaseDrag` intersects the pointer ray with the row wall plane (`axisZ` normal through `origin`), projects on `axisX`, clamps to `[0.5, 200]`, snaps to the nearest curb step within 0.12 m, and calls `setFacadeBaseLength` when the length changes by more than 2 mm. Update the handle after each rebuild.

`finishFacadeBaseDrag` clears the drag state and updates the handle. Task 3 adds the panel opening here.

In `85-ui-events.js`:
- on canvas pointerdown, call `startFacadeBaseDrag` before creating `canvasPress`; on success `preventDefault()` and return;
- in the window pointermove, if `state.facadeBaseDrag`, call `updateFacadeBaseDrag` and return before the orbit code;
- in the window pointerup, if `state.facadeBaseDrag`, call `finishFacadeBaseDrag` and return before the facade click;
- add `pointercancel` to call `cancelFacadeBaseDrag`.

Set `state.facadeBaseHandleRow` to the new row index after a base placement, and to the row of a selected base sheet in `selectFacadeSheet`.

- [ ] **Step 4: Run the drag tests to verify they pass**

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade.spec.js -g "base profile can be extended by dragging|base row end snaps to a curb step"`
Expected: PASS; the camera azimuth is unchanged during the drag.

- [ ] **Step 5: Commit**

```bash
git add src/core/state.js src/app/00-core-scene.js src/app/91-facade-mode.js src/app/85-ui-events.js tests/facade.spec.js src/main.js index.html
git commit -m "feat: drag the base profile row end in 3D"
```

---

### Task 3: Blender-style extension panel

**Files:**
- Modify: `index.html` (panel markup before `</body>`)
- Modify: `src/core/dom.js` (panel references)
- Modify: `styles/*.css` (compact floating panel)
- Modify: `src/app/91-facade-mode.js` (panel open/apply/commit/cancel, outside click, Esc)
- Modify: `src/app/85-ui-events.js` (Esc/overlay guards)
- Test: `tests/facade.spec.js` (extend the drag test)

**Interfaces:**
- Produces:
  - `openFacadeBaseAdjust(rowIndex, beforeParams, startLength) -> void`
  - `applyFacadeBaseAdjustDelta(millimetres) -> void`
  - `commitFacadeBaseAdjust() -> void`
  - `cancelFacadeBaseAdjust() -> void`
- `state.facadeBaseAdjust`: `{ rowIndex, beforeParams, startLength, length } | null`.
- DOM ids: `facadeBaseAdjust`, `facadeBaseAdjustDelta`, `facadeBaseAdjustLength`.

- [ ] **Step 1: Extend the failing test**

After the drag, in the same test:

```js
await expect(page.locator('#facadeBaseAdjust')).toBeVisible();
await page.locator('#facadeBaseAdjustDelta').fill('1500');
await page.locator('#facadeBaseAdjustDelta').press('Enter');
const committed = await page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.length);
expect(committed).toBeCloseTo(drag.length + 1.5, 1);
await page.keyboard.press('Control+z');
const undone = await page.evaluate(() => globalThis.__holzDebug.state.facadeRows[0].params.length);
expect(undone).toBeCloseTo(drag.length, 1);
```

Add a second test or branch for Esc: open the panel by dragging again, fill a different delta, press Escape, and assert the pre-drag length. Also fill a negative delta that would go below 0.5 m and assert the result clamps at 0.5 m.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade.spec.js -g "base profile can be extended by dragging|base profile extension can be cancelled"`
Expected: FAIL because the panel fields do not exist.

- [ ] **Step 3: Add the panel and its behavior**

Add a compact fixed panel, bottom-left, with:
- title "Ряд цокольного профиля" and close button;
- number input `facadeBaseAdjustDelta` (mm, step 1);
- read-only resulting length `facadeBaseAdjustLength` (mm).

Wire:
- `finishFacadeBaseDrag` calls `openFacadeBaseAdjust(rowIndex, beforeParams, startLength)`.
- `input` on the delta calls `applyFacadeBaseAdjustDelta(value)`: parse mm, `newLength = startLength + mm/1000`, clamp `[0.5, 200]`, call `setFacadeBaseLength` with a profile resampled for the new length.
- `commitFacadeBaseAdjust`: read the final params, restore `beforeParams` with `replaceFacadeBaseRow`, then call `recordHistoryAction(t('historyFacade'), () => replaceFacadeBaseRow(rowIndex, finalParams))`; hide the panel.
- `cancelFacadeBaseAdjust`: restore `beforeParams` with `replaceFacadeBaseRow`, hide, clear state.
- Enter commits; Esc cancels; a window `pointerdown` outside the panel commits (but a handle drag start must not be blocked).
- Add the panel to the existing keyboard guard checks so Delete/Backspace do not act while its input is focused.

- [ ] **Step 4: Run the drag/panel tests to verify they pass**

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade.spec.js -g "base profile can be extended by dragging|base profile extension can be cancelled"`
Expected: PASS, including Ctrl+Z returning to the pre-drag length.

- [ ] **Step 5: Commit**

```bash
git add index.html src/core/dom.js styles src/app/91-facade-mode.js src/app/85-ui-events.js src/main.js tests/facade.spec.js
git commit -m "feat: add a Blender-style base row extension panel"
```

---

### Task 4: Verification and deployment

**Files:**
- Test: `tests/facade.spec.js`, `tests/unit/facade-payload.test.mjs`
- Modify: `.superpowers/sdd/admin-token-storage/progress.md` (local ledger)

- [ ] **Step 1: Run the full suites**

Run:
```bash
npm run build:app
npm test
npm run lint
npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs"
```
Expected: unit all pass, lint 0 errors, Playwright 73+ passed / 6 skipped.

- [ ] **Step 2: Visually verify the fixture close-up**

Run the existing `.superpowers/base-shots.mjs` (or adapt it) and inspect the curb contact. The profile should close the gap at `0.466 / 0.966` on the fixture.

- [ ] **Step 3: Commit, deploy via the repo admin token, wait for Pages**

Commit the feature, create the tree/commit through the app's stored `btpikprojects` token (the process used by `.superpowers/redeploy-via-api.mjs`), and wait until `pages/builds/latest` is `built` for the new commit.

- [ ] **Step 4: Live checks**

Run the fixture live base check and a Buseck check:
- fixture: placed levels `0.466/0.966`, 4 pieces, flush back, cut ends;
- Buseck: base row on the gable at `x≈72.515`, from `z≈-8.82` to `z≈-1.0`, top of the profile sitting 34 mm into the curb visually with no gap;
- camera/roof/curb live checks unchanged.

- [ ] **Step 5: Report and ask the user to Ctrl+F5**

State the new build hash, the live results, and that existing saved base rows can be re-placed/dragged by the user.
