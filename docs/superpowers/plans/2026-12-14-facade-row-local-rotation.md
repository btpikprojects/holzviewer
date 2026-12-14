# Facade Row Local-Axis Rotation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a generic local X/Y/Z rotation mode with 3D rings and numeric fields to every current and future facade row, persisted without migrating old projects.

**Architecture:** Rows keep their existing base `origin`/axes and gain an optional unit quaternion `rotation`. A new `92-facade-rotation.js` module computes clipping-aware visible bounds, the effective row frame, ring picking/dragging, and rotation history. All builders keep building in the base frame; the shared `buildFacadeAnyRow` applies the rotation to the finished group and rotates internal (non-user) clipping planes. Frame consumers use effective-frame/base-ray helpers so handles, coordinates, and cuts stay consistent.

**Tech Stack:** Three.js, vanilla ES modules, Playwright, Node test runner, ESLint, custom build script (`npm run build:app`).

**Spec:** `docs/superpowers/specs/2026-12-14-facade-row-local-rotation-design.md`

## Global Constraints

- No payload schema version change and no migration of saved projects.
- Rows without `rotation` must load and behave exactly as before.
- Rotation applies to every current row type and any future builder routed through `buildFacadeAnyRow`.
- One history action per ring drag or numeric apply.
- Rotation mode hides all existing handles; Move/Resize/Cut hide the rings. No overlapping arrows.
- Move mode remains a world-Y translation, including for rotated rows.
- All user-facing text in ru/de/en, matching the existing UI tone.
- Tests must not save over the user’s live library project.

## Review Focus

- A manual wall row whose geometry is a tall blank sheet clipped to a short stepped row: the pivot and rings must use clipped visible bounds, not raw `Box3`.
- A rotated row with user cuts: cuts must rotate with the row and must not be rotated twice.
- Detail length groups: fields must rotate every row in the group in one undo step.
- Move/Resize after rotation, especially manual wall bottom profiles: interaction must convert to base space and not drift.
- Old payloads/rows without `rotation`: identical params, no rings, no coordinate changes.

---

### Task 1: Optional Rotation in the Facade Payload

**Files:**
- Modify: `src/library/facade-payload.js`
- Test: `tests/unit/facade-payload.test.mjs`

**Interfaces:**
- Consumes: existing `normalizeRow`, `normalizeVector`, `invalid`.
- Produces: `normalizeRotation(value, label) -> number[] | null`; every normalized row may carry `rotation: [qx,qy,qz,qw]`.

- [ ] **Step 1: Write the failing tests**

Add tests by extending the existing BSH1 strip fixture in
`creates a BSH1 strip payload with a bottom offset` (tests/unit/facade-payload.test.mjs:321):

```js
test('round-trips and normalizes an optional row rotation', () => {
  const payload = createFacadePayload({
    rows: [{ /* the same BSH1 strip row */ rotation: [0, 0, 0, 2] }],
  });
  assert.deepEqual(payload.rows[0].rotation, [0, 0, 0, 1]);
});

test('omits rotation when an old row has none', () => {
  const payload = createFacadePayload({
    rows: [{ /* the same BSH1 strip row, no rotation */ }],
  });
  assert.equal('rotation' in payload.rows[0], false);
});

test('rejects malformed row rotations', () => {
  assert.throws(() => createFacadePayload({
    rows: [{ /* BSH1 strip row */ rotation: [0, 0, 1] }],
  }), /rotation/);
  assert.throws(() => createFacadePayload({
    rows: [{ /* BSH1 strip row */ rotation: [0, 0, 0, Number.NaN] }],
  }), /rotation/);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test`
Expected: FAIL with missing `rotation` behavior.

- [ ] **Step 3: Implement normalization**

Add `normalizeRotation` next to `normalizeCutPlanes`; attach it to the common `row` object before the kind branches return. Validate four finite numbers and a non-zero length; normalize to unit length. Do not add it when missing.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: all unit tests pass, including the existing 140.

- [ ] **Step 5: Commit**

```bash
git add src/library/facade-payload.js tests/unit/facade-payload.test.mjs
git commit -m "feat: persist optional facade row rotation"
```

---

### Task 2: Rotation Math, Visible Pivot, and Central Transform

**Files:**
- Create: `src/app/92-facade-rotation.js`
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/app/90-facade-rows.js`
- Modify: `src/app/99-render-loop.js`
- Test: `tests/facade.spec.js`

**Interfaces:**
- Consumes: `THREE`, `state`, `facadePointerRay`, `replaceFacadeAnyRow`, `cloneFacadeParams`, `recordHistoryAction`, `t`, `facadeWallCutPlanes`.
- Produces:
  - `facadeRowRotationQuaternion(row) -> THREE.Quaternion`
  - `facadeRowVisibleBox(row) -> THREE.Box3`
  - `facadeRowFrame(row) -> { pivot, quaternion, origin, axisX, axisY, axisZ, centre }`
  - `facadeRowBasePoint(row, worldPoint) -> THREE.Vector3`
  - `facadeRowBaseRay(row, clientX, clientY) -> { origin, direction } | null`
  - `facadeRowTransformPoint(row, point) -> THREE.Vector3`
  - `facadeRowTransformDirection(row, direction) -> THREE.Vector3`
  - `facadeRowRotatePlane(plane, pivot, quaternion) -> THREE.Plane`
  - `applyFacadeRowRotation(group, params)` internal to the builder pipeline.
  - `facadeWallCutPlanes` marks every returned plane with `userCut = true`.
  - Debug exports: `buildFacadeAnyRow`, `facadeRowFrame`, `facadeRowVisibleBox`, `facadeRotationHandleGroup`, `startFacadeRotationDrag`, `updateFacadeRotationDrag`, `finishFacadeRotationDrag`, `pickFacadeRotationRing`, `setFacadeRowRotationEuler`, `facadeRotationEulerDegrees`, `undoHistory`.

- [ ] **Step 1: Write the failing e2e test**

Add tests that build a synthetic roof row twice (plain and 45° around Z),
and a manual wall row with a short stepped visible row over a much taller
clipped blank sheet.

```js
test('facade row rotation transforms the group around visible bounds', async ({ page }) => {
  // load fixture + enter facade mode, then:
  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = { /* synthetic roof params from the manual roof cut tests */ };
    const plain = d.buildFacadeAnyRow({ ...row });
    const rotatedParams = {
      ...row,
      rotation: [0, 0, Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)],
    };
    const rotated = d.buildFacadeAnyRow(rotatedParams);
    const frame = d.facadeRowFrame({ group: rotated, params: rotatedParams });
    const plainBox = new d.THREE.Box3().setFromObject(plain);
    const plainFrame = d.facadeRowFrame({ group: plain, params: row });
    const wallParams = { /* manual wall params from the cut test, height 3 */ };
    const wallGroup = d.buildFacadeAnyRow(wallParams);
    const wallFrame = d.facadeRowFrame({ group: wallGroup, params: wallParams });
    const wallRawBox = new d.THREE.Box3().setFromObject(wallGroup);
    return {
      quaternion: rotated.quaternion.toArray(),
      pivotDrift: frame.pivot.distanceTo(plainBox.getCenter(new d.THREE.Vector3())),
      noRotationOrigin: plainFrame.origin.toArray(),
      noRotationAxisX: plainFrame.axisX.toArray(),
      baseOrigin: plainFrame.origin.toArray(),
      wallPivotY: wallFrame.pivot.y,
      wallRawCenterY: wallRawBox.getCenter(new d.THREE.Vector3()).y,
    };
  });
  expect(result.quaternion[2]).toBeCloseTo(Math.sin(Math.PI / 8), 4);
  expect(result.pivotDrift).toBeLessThan(0.02);
  expect(result.noRotationOrigin).toEqual(result.baseOrigin);
  expect(result.wallPivotY).toBeGreaterThan(1);
  expect(result.wallPivotY).toBeLessThan(4.5);
  expect(result.wallRawCenterY).toBeGreaterThan(10);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "rotation transforms the group" --reporter=list`
Expected: FAIL because `facadeRowFrame` / rotation handling do not exist.

- [ ] **Step 3: Implement the rotation module and wire the builder**

- Create `92-facade-rotation.js` with the helpers above.
- Extract the triangle-clipping routine used by `facadeSheetVisibleLength` in `90-facade-rows.js` into a shared `facadeClippedMeshPoints(mesh)` helper (in 92), and make the sheet-length helper call it. `facadeRowVisibleBox(row)` unions clipped points for non-hidden, non-proxy sheets; fall back to raw group bounds.
- In `91-facade-mode.js`, after any builder returns a group, call the central rotation finish: compute visible pivot, apply `group.quaternion`/`group.position`, rotate internal clipping planes (skip planes with `userCut`), clone shared materials before changing plane arrays, and store `group.userData.facadeRowPivot = pivot`.
- Mark user planes in `facadeWallCutPlanes`.
- Export the new debug helpers in `99-render-loop.js`.

- [ ] **Step 4: Run the new test and the cut-length tests**

Run: `npx playwright test tests/facade.spec.js -g "rotation transforms the group|wall cut reduces|manual roof cuts apply" --reporter=list`
Expected: all pass; existing cut lengths remain unchanged.

- [ ] **Step 5: Commit**

```bash
git add src/app/92-facade-rotation.js src/app/91-facade-mode.js src/app/90-facade-rows.js src/app/99-render-loop.js tests/facade.spec.js
git commit -m "feat: add generic facade row rotation transform"
```

---

### Task 3: Rotation Mode, 3D Rings, and Ring Drag

**Files:**
- Modify: `src/app/92-facade-rotation.js`
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/app/90-facade-rows.js`
- Modify: `src/app/85-ui-events.js`
- Modify: `src/core/state.js`
- Modify: `src/core/dom.js`
- Modify: `src/app/00-core-scene.js`
- Modify: `index.html`
- Modify: `src/ui/i18n.js`
- Modify: `styles/help.css`
- Test: `tests/facade.spec.js`

**Interfaces:**
- Produces:
  - `facadeRotationHandleGroup`
  - `setFacadeEditMode('rotate')`
  - `updateFacadeRotationHandles(rowIndex)`
  - `pickFacadeRotationRing(clientX, clientY) -> { axis: 'x'|'y'|'z', distance } | null`
  - Each ring mesh carries `userData.facadeRotationAxis = 'x' | 'y' | 'z'`.
  - `startFacadeRotationDrag`, `updateFacadeRotationDrag`, `finishFacadeRotationDrag`, `cancelFacadeRotationDrag`
  - `rotateFacadeRowByDelta(rowIndex, axis, angle, beforeParams)`
  - `facadeRotationEulerDegrees(row) -> { x, y, z }`
  - `setFacadeRowRotationEuler(rowIndex, eulerDegrees)` (used by Task 4)
  - State: `facadeRotationRow`, `facadeRotationHoverAxis`, `facadeRotationDrag`.

- [ ] **Step 1: Write the failing e2e ring test**

Build a roof row, select it, and reuse the camera/projection block from
`Torblechkappe gets move handles, coordinates, size, and cuts`
(tests/facade.spec.js around line 6874) to project a point on the X ring.

```js
test('rotate mode shows rings and dragging rotates the row with one undo', async ({ page }) => {
  // build + select synthetic roof row, set camera front, then:
  const result = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    d.setFacadeEditMode('rotate');
    const before = d.state.facadeRows[0].params.rotation || [0, 0, 0, 1];
    const ring = d.facadeRotationHandleGroup.children.find((child) => child.userData.facadeRotationAxis === 'x');
    const startScreen = /* project ring.position + ringRadius along the ring */;
    const movedScreen = /* same projection rotated 20 degrees in the ring plane */;
    const picked = d.pickFacadeRotationRing(startScreen.x, startScreen.y);
    const started = d.startFacadeRotationDrag(startScreen.x, startScreen.y);
    d.updateFacadeRotationDrag(movedScreen.x, movedScreen.y, true);
    d.finishFacadeRotationDrag();
    const after = d.state.facadeRows[0].params.rotation;
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    const restored = d.state.facadeRows[0].params.rotation;
    d.setFacadeEditMode('resize');
    const ringsInResize = d.facadeRotationHandleGroup.visible;
    d.setFacadeEditMode('move');
    const ringsInMove = d.facadeRotationHandleGroup.visible;
    d.setFacadeEditMode('rotate');
    d.undoHistory();
    const undone = d.state.facadeRows[0].params.rotation || [0, 0, 0, 1];
    return {
      visible: d.facadeRotationHandleGroup.visible,
      handles: d.facadeRotationHandleGroup.children.length,
      started,
      pickedAxis: picked?.axis || null,
      changed: JSON.stringify(after) !== JSON.stringify(before),
      restored: JSON.stringify(restored) === JSON.stringify(after),
      ringsInResize,
      ringsInMove,
      undone: JSON.stringify(undone) === JSON.stringify(before),
      modeActive: document.querySelector('#btnFacadeModeRotate')
        ?.getAttribute('aria-pressed') === 'true',
    };
  });
  expect(result.visible).toBe(true);
  expect(result.handles).toBe(3);
  expect(result.started).toBe(true);
  expect(result.pickedAxis).toBe('x');
  expect(result.changed).toBe(true);
  expect(result.restored).toBe(true);
  expect(result.ringsInResize).toBe(false);
  expect(result.ringsInMove).toBe(false);
  expect(result.undone).toBe(true);
  expect(result.modeActive).toBe(true);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "rotate mode shows rings" --reporter=list`
Expected: FAIL because the mode/rings do not exist.

- [ ] **Step 3: Implement rings, mode, and drag**

- Add `facadeRotationHandleGroup` to the scene and state fields.
- Create three torus rings centered on `facadeRowFrame(row).pivot`, oriented to effective X/Y/Z, radius from visible bounds. Use depth-test-disabled materials and high render order.
- Add pickup by projected ring samples, hover/drag animation, ring drag with incremental quaternion deltas, history restore/commit, and Escape/pointercancel handling.
- Add the fourth bottom-panel button, aria-pressed state, four-button CSS, labels in ru/de/en.
- `updateFacadeEditHandles` hides wall/roof/base/blende/elevation handles in rotate mode and hides rings in other modes.
- `setFacadeRowRotationEuler` sets a quaternion from intrinsic XYZ degrees, rotates stored `cutPlanes` by the delta around the current pivot, and applies one history action.

- [ ] **Step 4: Run the ring test and the existing handle tests**

Run: `npx playwright test tests/facade.spec.js -g "rotate mode shows rings|manual wall handles extend|base row handles work outside|Torblechkappe gets move" --reporter=list`
Expected: all pass. Also assert in this test that `facadeWallHandleGroup`,
`facadeRoofHandleGroup`, `facadeBaseHandleGroup`, `facadeBlendeHandleGroup`,
and `facadeElevationHandleGroup` are hidden while rotate mode is active.

- [ ] **Step 5: Commit**

```bash
git add src/app/92-facade-rotation.js src/app/91-facade-mode.js src/app/90-facade-rows.js src/app/85-ui-events.js src/core/state.js src/core/dom.js src/app/00-core-scene.js index.html src/ui/i18n.js styles/help.css tests/facade.spec.js
git commit -m "feat: add facade rotation mode and 3D rings"
```

---

### Task 4: X/Y/Z Rotation Fields for the Selected Row

**Files:**
- Modify: `src/app/90-facade-rows.js`
- Modify: `src/app/92-facade-rotation.js`
- Modify: `src/ui/i18n.js`
- Modify: `styles/help.css`
- Test: `tests/facade.spec.js`

**Interfaces:**
- Consumes: `facadeRotationEulerDegrees`, `setFacadeRowRotationEuler`.
- Produces: `createFacadeRotationSettings(row, rowIndex)` returning an element; fields render only when `state.facadeEditMode === 'rotate' && state.facadeEditRow === rowIndex`.

- [ ] **Step 1: Write the failing field test**

```js
test('rotation fields apply X/Y/Z and reset', async ({ page }) => {
  // build + select synthetic roof row, set rotate mode, expand its coordinates
  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const inputs = [...document.querySelectorAll('.facade-rotation-field input')];
    inputs[0].value = '30';
    inputs[0].dispatchEvent(new Event('change', { bubbles: true }));
    let rotation = d.state.facadeRows[0].params.rotation;
    const values = [...document.querySelectorAll('.facade-rotation-field input')]
      .map((input) => input.value);
    const reset = document.querySelector('.facade-rotation-reset');
    reset.click();
    const resetRotation = d.state.facadeRows[0].params.rotation;
    return { rotation, values, resetRotation };
  });
  expect(result.rotation[0]).toBeCloseTo(Math.sin(Math.PI / 12), 3);
  expect(result.rotation[3]).toBeCloseTo(Math.cos(Math.PI / 12), 3);
  expect(result.values).toEqual(['30', '0', '0']);
  expect(result.resetRotation).toEqual([0, 0, 0, 1]);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "rotation fields apply" --reporter=list`
Expected: FAIL because no fields exist.

- [ ] **Step 3: Implement fields**

- Add a `Поворот, °` block to the selected row’s coordinates settings when rotate mode is active: X/Y/Z number inputs (step 1) and a reset button.
- Apply all three angles on change/Enter using `setFacadeRowRotationEuler`; refresh the panel after ring drags so values update.
- Add ru/de/en labels and styling consistent with the glass coordinate fields.

- [ ] **Step 4: Run the field test and the ring test**

Run: `npx playwright test tests/facade.spec.js -g "rotation fields apply|rotate mode shows rings" --reporter=list`
Expected: both pass.

- [ ] **Step 5: Commit**

```bash
git add src/app/90-facade-rows.js src/app/92-facade-rotation.js src/ui/i18n.js styles/help.css tests/facade.spec.js
git commit -m "feat: add facade rotation fields"
```

---

### Task 5: Detail Group Rotation Block

**Files:**
- Modify: `src/app/90-facade-rows.js`
- Modify: `src/app/92-facade-rotation.js`
- Modify: `src/ui/i18n.js`
- Test: `tests/facade.spec.js`

**Interfaces:**
- Produces: `setFacadeDetailGroupRotation(entries, eulerDegrees)` in 92; applies the same quaternion to every row in a detail length group as one history action.
- Detail group settings render `createFacadeRotationSettings` for the group’s first row when rotate mode is active.

- [ ] **Step 1: Write the failing detail test**

Build two detail1 rows with the same length (same group), select the group,
set rotate mode, set X=30, assert both rows rotate and one undo restores both.
Also rotate a Torblechkappe (cap) row through the same rotation settings and
assert its `rotation` quaternion changes and rings show in rotate mode, so the
cap/Blende row type is covered alongside roof, wall, and detail rows.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "detail group rotation" --reporter=list`
Expected: FAIL because no detail rotation block exists.

- [ ] **Step 3: Implement the group block**

- Add a rotation settings block to the detail group body when rotate mode is active.
- `setFacadeDetailGroupRotation` snapshots all entries, applies the quaternion, rotates each row’s cuts around its own pivot, rebuilds, and records one history action.
- Reuse the existing labels/reset styling.

- [ ] **Step 4: Run the detail test and Task 4 fields test**

Run: `npx playwright test tests/facade.spec.js -g "detail group rotation|rotation fields apply" --reporter=list`
Expected: both pass.

- [ ] **Step 5: Commit**

```bash
git add src/app/90-facade-rows.js src/app/92-facade-rotation.js src/ui/i18n.js tests/facade.spec.js
git commit -m "feat: rotate detail groups"
```

---

### Task 6: Coordinates and Move After Rotation

**Files:**
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/app/92-facade-rotation.js`
- Test: `tests/facade.spec.js`

**Interfaces:**
- Modify: `facadeRowLocalPosition`, `setFacadeRowWorldPosition`, `setFacadeRowLocalPosition` to use `facadeRowFrame` and base conversion.
- Move mode: the green pair stays vertical and translates the base origin by world Y.

- [ ] **Step 1: Write the failing coordinate/move test**

Rotate a roof row 90° around Z; assert world/local coordinate fields use the
effective origin; set the world Y field and verify the base origin changed by
`Q^-1 * (0, deltaY, 0)`; set Move mode and drag the green pair; assert the
effective centre moved by the same delta on world Y and by zero on X/Z. Also
assert the green arrows remain vertical (`quaternion` still points along Y).

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "rotated row coordinates" --reporter=list`
Expected: FAIL because coordinates still use base axes.

- [ ] **Step 3: Implement effective coordinates**

- Use effective frame for world/local fields.
- Editing world/local converts the target to a base origin delta (`p_base = pivot + Q^-1 * (p_effective - pivot)`).
- Keep elevation arrows vertical and translate base origin in world Y; verify `shiftFacadeRowParams` behavior for rotated rows.

- [ ] **Step 4: Run the new test and the existing coordinate/move tests**

Run: `npx playwright test tests/facade.spec.js -g "rotated row coordinates|Torblechkappe gets move|BSH1 covers the bottom" --reporter=list`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/app/91-facade-mode.js src/app/92-facade-rotation.js tests/facade.spec.js
git commit -m "fix: keep facade coordinates and move consistent after rotation"
```

---

### Task 7: Existing Handles on Rotated Rows

**Files:**
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/app/92-facade-rotation.js`
- Test: `tests/facade.spec.js`

**Interfaces:**
- Produces:
  - `applyFacadeRowRotationToObject(row, object)` for handle display.
  - `facadeRowBaseRay(row, clientX, clientY)` and `facadeRowBasePoint(row, point)` used by drag math.
- Modify: wall/roof/base/Blende handle updaters to transform handle positions/quaternions; drag functions use the base ray and convert snapped world points to base space.

- [ ] **Step 1: Write the failing handle-after-rotation test**

Rotate a manual wall row 90° around Z, switch to Resize, drag its length handle, assert the base length changes and the effective row remains anchored at the rotated wall; rotate a roof row and drag its width handle; assert width changes without flipping the row.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "rotated row handles" --reporter=list`
Expected: FAIL because handles operate in base world.

- [ ] **Step 3: Implement base-space handle interaction**

- After each specialized updater positions its arrows, apply the row rotation to the arrow position/quaternion (except elevation arrows, which stay world-vertical).
- In drag functions, replace `facadePointerRay` with `facadeRowBaseRay` for the active row; convert snap points with `facadeRowBasePoint`.
- Keep existing setters and history unchanged.

- [ ] **Step 4: Run the new test and all handle tests**

Run: `npx playwright test tests/facade.spec.js -g "rotated row handles|manual wall handles extend|manual roof handles|base row handles work outside|BSH4 row has an adjustable" --reporter=list`
Expected: all pass (the known BSH4 snap baseline may still fail only in the full suite).

- [ ] **Step 5: Commit**

```bash
git add src/app/91-facade-mode.js src/app/92-facade-rotation.js tests/facade.spec.js
git commit -m "fix: keep facade handles usable on rotated rows"
```

---

### Task 8: Cuts Follow Rotation

**Files:**
- Modify: `src/app/92-facade-rotation.js`
- Modify: `src/app/91-facade-mode.js`
- Test: `tests/facade.spec.js`

**Interfaces:**
- Rotation setters and detail-group rotation must rotate stored `cutPlanes` by the quaternion delta around the current pivot before rebuilding.
- Internal clip planes are rotated during build; `userCut` planes are skipped.
- The facade panel length helper must remain correct after rotation.

- [ ] **Step 1: Write the failing cut-rotation test**

Build a wall row with a horizontal cut, rotate 30° around X, assert the stored cut plane normal/point rotated by the same quaternion, the material still clips the visible sheet, and the panel `L` remains equal to the pre-rotation cut length.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "cut follows rotated row" --reporter=list`
Expected: FAIL because cuts stay world-fixed.

- [ ] **Step 3: Implement cut rotation**

- In `setFacadeRowRotationEuler` and ring drag, transform stored cut planes by `Qnew * Qold^-1` around the pivot.
- Ensure the builder skips `userCut` planes during internal-plane rotation.
- Rebuild the selected outline after rotation.

- [ ] **Step 4: Run the cut tests and the panel length tests**

Run: `npx playwright test tests/facade.spec.js -g "cut follows rotated row|wall cut reduces|manual roof cuts apply|manual wall row cut plane" --reporter=list`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/app/92-facade-rotation.js src/app/91-facade-mode.js tests/facade.spec.js
git commit -m "fix: rotate facade cuts with their row"
```

---

### Task 9: Future-Element Contract and Final Regression

**Files:**
- Modify: `README.md`
- Modify: `docs/superpowers/specs/2026-12-14-facade-row-local-rotation-design.md`
- Modify: `src/app/92-facade-rotation.js` only if final fixes are needed.
- Test: `tests/facade.spec.js`

**Interfaces:**
- Documents the builder contract: build in base frame, use `buildFacadeAnyRow`, mark non-rotating clip planes, use effective frame helpers, accept optional `rotation` in payload.

- [ ] **Step 1: Add the README contract**

Add a short section: every facade row supports local X/Y/Z rotation through the generic transform; new builders must follow the base-frame rule; old projects load unchanged.

- [ ] **Step 2: Run the full verification**

Run:
```bash
npm run build:app
npm test
npm run lint
npx playwright test tests/facade.spec.js --reporter=list
```
Expected: build succeeds, unit tests pass, lint has 0 errors, and all facade tests pass except the known `BSH4 row height handles snap to wood edges` baseline (and any unrelated flake that passes in isolation).

- [ ] **Step 3: Commit**

```bash
git add README.md docs/superpowers/specs/2026-12-14-facade-row-local-rotation-design.md src/app/92-facade-rotation.js tests/facade.spec.js
git commit -m "docs: document the facade rotation contract"
```
