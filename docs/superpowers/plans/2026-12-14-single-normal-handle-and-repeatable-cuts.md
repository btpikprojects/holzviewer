# Single Normal Handle and Repeatable Cut Planes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Replace the manual row's inward/outward handle pair with one normal handle and make cuts repeatable, previewable, and obvious to start.

**Architecture:** Keep the existing Three.js clipping-plane pipeline and add an array of cut planes per manual row. The pending plane is previewed as a translucent quad plus triangle/plane intersection segments on the row's sheets. The Cut button stays in cut mode after each apply; Esc restores the row's handles and panel. A visible row-header Cut action and an auto-expanded new manual row make the action discoverable.

**Tech Stack:** Vanilla ES modules, Three.js `Plane`/`LineSegments`, Playwright, Node test runner.

**Spec:** `docs/superpowers/specs/2026-12-14-manual-wall-cut-planes-design.md`

## Global Constraints

- Cuts apply only to rows with `manualWall === true`.
- A cut's normal points to the side that remains.
- Legacy `cutPlane` must still load as a one-element cut list.
- No CSG/boolean geometry cuts and no changes to Tor auto placement, roof mode, or card colors.
- One cut action must affect every sheet in the row, including proxies.
- Keep the existing facade styling and Russian/German/English translations in sync.
- The full e2e suite has one pre-existing baseline failure: `BSH4 row height handles snap to wood edges`; do not use it as a regression signal.

## Review Focus

- Legacy projects with one `cutPlane` must render the same single cut.
- Applying a second cut must not drop the first plane or rebuild only part of the row.
- Preview lines must not linger after Esc, pointer leave, or a failed model pick.
- Esc after cutting must return to the row's handles/panel, not leave an empty facade mode.
- Repeated cuts must keep stage `plane` and the same row, so consecutive cuts need no extra panel clicks.
- New cuts must use the clicked side sign, including top/bottom and sloped left/right faces.

---

### Task 1: One normal-distance handle

**Files:**
- Modify: `src/app/91-facade-mode.js:1315-1510` (handle creation, positioning, pick, animation, drag routing)
- Test: `tests/facade.spec.js:5943` (`manual wall handles extend the row and move it off the wall`)

**Interfaces:**
- Produces: handle side `normal`; `updateFacadeWallDrag` treats `normal` as the wall-distance drag.
- Consumes: existing `facadeWallRowFrame`, `setFacadeWallGeometry({ normalOffset })`.

- [x] **Step 1: Update the handle test**

Replace the two-arrow assertions with:

```js
const normal = handle('normal');
const normalGapBefore = normal.position.clone();
const startOrigin = d.state.facadeRows[0].params.origin.slice();
const outwardTarget = project(new d.THREE.Vector3(3, 6, 5));
const startedOutward = d.startFacadeWallDrag(
  project(normal.position).x,
  project(normal.position).y,
);
d.updateFacadeWallDrag(outwardTarget.x, outwardTarget.y, true);
d.finishFacadeWallDrag();
const outwardOrigin = d.state.facadeRows[0].params.origin.slice();

const inwardTarget = project(new d.THREE.Vector3(3, 6, -5));
const startedInward = d.startFacadeWallDrag(
  project(handle('normal').position).x,
  project(handle('normal').position).y,
);
d.updateFacadeWallDrag(inwardTarget.x, inwardTarget.y, true);
d.finishFacadeWallDrag();
const inwardOrigin = d.state.facadeRows[0].params.origin.slice();
```

Assert `handleCount === 5`, `startedOutward` and `startedInward`, `outwardOrigin[2] > startOrigin[2]`, `inwardOrigin[2] < outwardOrigin[2]`, and that no `inward`/`outward` handles exist.

- [x] **Step 2: Run the test and verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "manual wall handles extend" --reporter=list`

Expected: FAIL because there are 6 handles and no `normal` side.

- [x] **Step 3: Implement the single handle**

In `ensureFacadeWallHandles` use keys `start`, `end`, `normal`, `top`, `bottom`. Position `normal` at `origin + axisX * midT + axisZ * 0.02`, `y = midY`, quaternion from up to `axisZ`. Update every side loop in `updateFacadeWallHandle`, `pickFacadeWallHandle`, and `updateFacadeWallHandleAnimation`. Change `updateFacadeWallDrag`'s `normalSide` check to `drag.side === 'normal'`.

- [x] **Step 4: Run the test and verify it passes**

Run the same command. Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add src/app/91-facade-mode.js tests/facade.spec.js
git commit -m "feat: use one normal handle for manual wall rows"
```

---

### Task 2: Persist a list of cut planes

**Files:**
- Modify: `src/library/facade-payload.js:174-210`
- Test: `tests/unit/facade-payload.test.mjs:223-252`

**Interfaces:**
- Produces: `row.cutPlanes: [{ normal:[x,y,z], point:[x,y,z] }]`; legacy input `cutPlane` becomes a one-element list; output no longer contains `cutPlane`.
- Consumes: existing `normalizeCutPlane`.

- [x] **Step 1: Write failing unit tests**

Add tests that assert:
- two planes in `cutPlanes` survive `createFacadePayload` unchanged and `row.cutPlane` is undefined;
- a legacy `cutPlane` produces `row.cutPlanes` with one plane;
- an invalid plane inside `cutPlanes` throws `FACADE_INVALID`;
- `cutPlanes: []` is accepted and omitted or empty.

Update the existing manual-wall test to send `cutPlanes` with two planes and assert both.

- [x] **Step 2: Run tests and verify they fail**

Run: `npm test -- tests/unit/facade-payload.test.mjs`

Expected: FAIL because `cutPlanes` is not normalized yet.

- [x] **Step 3: Implement normalization**

Add `normalizeCutPlanes(value, label)` using `normalizeCutPlane` per entry. In the wall-row branch, prefer `value.cutPlanes` when it is present; otherwise convert `value.cutPlane` to a one-element array. Store `row.cutPlanes` when non-empty. Do not write `row.cutPlane`.

- [x] **Step 4: Run tests and verify they pass**

Run: `npm test -- tests/unit/facade-payload.test.mjs`

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add src/library/facade-payload.js tests/unit/facade-payload.test.mjs
git commit -m "feat: persist multiple manual wall cut planes"
```

---

### Task 3: Apply cuts to the whole row and append planes

**Files:**
- Modify: `src/app/91-facade-mode.js:406-808` (`buildFacadeRow`), `:3328-3481` (cut helpers)
- Test: `tests/facade.spec.js:6091` (`manual wall row cut plane clips every sheet and can be removed`)

**Interfaces:**
- Produces: `facadeWallCutPlanes(params): THREE.Plane[]`; `applyFacadeWallCut(rowIndex, plane)` appends; `removeFacadeWallCuts(rowIndex)` clears all; `removeFacadeWallCut` remains an alias.
- Consumes: `facadeWallCutPlane` behavior and `replaceFacadeWallRow`.

- [x] **Step 1: Update the e2e test for multiple cuts**

Use a fresh manual row and apply three planes through `d.applyFacadeWallCut`:
- `{ normal: [0, 1, 0], point: [0, 2, 0] }` (height);
- `{ normal: [0, 0, 1], point: [0, 0, 0] }` (depth/legacy behavior);
- `{ normal: [1, 0, 0], point: [3, 0, 0] }` (width).

Assert `params.cutPlanes.length === 3`; every non-proxy sheet's material has at least three clipping planes; call `d.removeFacadeWallCuts(0)` and assert `cutPlanes` is empty and the sheet plane count drops. Also build a row with legacy `cutPlane` and assert one plane is applied.

- [x] **Step 2: Run the test and verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "manual wall row cut plane" --reporter=list`

Expected: FAIL because only one `cutPlane` is stored and applied.

- [x] **Step 3: Implement the plane list**

Replace `facadeWallCutPlane` with `facadeWallCutPlanes` returning all normalized planes from `cutPlanes` or the legacy `cutPlane`. In `buildFacadeRow`, push every cut plane into `clippingPlanes` and proxy materials. In `applyFacadeWallCut`, clone the current list, append the new normalized plane unless an equivalent plane exists, delete legacy `cutPlane`, rebuild the row, record history, clear pending state, keep `facadeCutMode` true and `facadeCutRow` set, reset stage to `plane`, and toast the new count. Implement `removeFacadeWallCuts` to clear the list in one history action; keep `removeFacadeWallCut` as an alias.

- [x] **Step 4: Run the test and verify it passes**

Run the same command. Expected: PASS, including all sheet materials.

- [x] **Step 5: Commit**

```bash
git add src/app/91-facade-mode.js tests/facade.spec.js
git commit -m "feat: accumulate cut planes across every sheet in a row"
```

---

### Task 4: Preview the cut plane and intersection line

**Files:**
- Modify: `src/app/91-facade-mode.js` (preview state/helpers, cursor routing)
- Modify: `src/app/85-ui-events.js:85-124` (pointermove/pointerleave)
- Modify: `src/app/99-render-loop.js` (debug exports for tests)
- Test: `tests/facade.spec.js` (new test near the cut test)

**Interfaces:**
- Produces: `showFacadeWallCutPreview(point: THREE.Vector3, normal: THREE.Vector3)`; `clearFacadeWallCutPreview()`; `updateFacadeWallCutCursor(clientX, clientY)`; `facadeCutPreviewGroup`.
- Consumes: `facadeWallCutPlanes`, `facadeWallRowFrame`, `state.facadeCutRow`, `state.facadeCutStage`.

- [x] **Step 1: Write the failing preview test**

Add a test that:
- builds the manual row, calls `d.startFacadeWallCut(0)`;
- calls `d.showFacadeWallCutPreview(new d.THREE.Vector3(0, 3, 0), new d.THREE.Vector3(0, 1, 0))`;
- asserts `d.facadeCutPreviewGroup.visible === true`, the plane mesh has a non-zero scale, and the line geometry has position entries;
- calls `d.clearFacadeWallCutPreview()` and asserts it is hidden.

- [x] **Step 2: Run the test and verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "cut preview" --reporter=list`

Expected: FAIL because the preview API does not exist.

- [x] **Step 3: Implement the preview**

Create a scene group with:
- a translucent `PlaneGeometry` and an outline, oriented from `(0,0,1)` to the plane normal and sized from the row diagonal;
- a `LineSegments` geometry. For each non-proxy sheet mesh, intersect its world-space triangles with the pending plane, then clip each segment against the mesh's existing `material.clippingPlanes`; append surviving segments.

Add `updateFacadeWallCutCursor`: stage `plane` picks a model face, shows the preview, and positions the ruler cursor; stage `side` keeps the locked preview and only updates the cursor. In `85-ui-events.js`, route `pointermove` through this helper while `state.facadeCutMode` is true and clear the preview on `pointerleave`. Clear it in `startFacadeWallCut`, `cancelFacadeWallCut`, `exitFacadeMode`, and after applying a cut.

- [x] **Step 4: Run the test and verify it passes**

Run the same command. Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add src/app/91-facade-mode.js src/app/85-ui-events.js src/app/99-render-loop.js tests/facade.spec.js
git commit -m "feat: preview cut planes and sheet intersection lines"
```

---

### Task 5: Make Cut obvious and keep cutting

**Files:**
- Modify: `src/app/90-facade-rows.js:2070-2234` (row header and settings)
- Modify: `src/app/91-facade-mode.js:3241-3294` (auto-expand on placement), `:3366-3481` (cut mode restore)
- Modify: `src/ui/i18n.js` (cut labels/meta in ru/de/en)
- Modify: `styles/help.css` (header cut action, count/clear styling)
- Test: `tests/facade.spec.js` (new discoverability test)

**Interfaces:**
- Produces: header button `.facade-row-cut` for manual rows; settings button `.facade-cut-btn` always starts a cut; clear action `.facade-cut-clear`; count text `× N`; `cancelFacadeWallCut` returns to the row via `selectFacadeSheet`.
- Consumes: `startFacadeWallCut`, `removeFacadeWallCuts`, `state.facadeExpandedRows`.

- [x] **Step 1: Write the failing UI test**

Place a manual row, then assert the row is expanded and a `.facade-cut-btn` is visible. Collapse and expand the row; assert the header `.facade-row-cut` exists. Apply a cut and assert the settings button shows `× 1` and `.facade-cut-clear` is visible. Click the header Cut action and assert `state.facadeCutMode === true`; press Escape and assert the row's handles/panel are restored.

- [x] **Step 2: Run the test and verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "cut action is visible" --reporter=list`

Expected: FAIL because the header action/count/clear don't exist.

- [x] **Step 3: Implement the UI and restore flow**

- After placing a manual row, add its index to `state.facadeExpandedRows` before `refreshFacadeSheets(true)`.
- Add a compact `Подрез` button to the manual row header (`event.stopPropagation`) that calls `startFacadeWallCut(rowIndex)`.
- Keep the settings button; always label it `Подрез` and show `× N`; append a `.facade-cut-clear` button when `N > 0`.
- Change `cancelFacadeWallCut` to clear cut state, select the row's first sheet (`selectFacadeSheet`) so handles/panel return, and not call `exitFacadeMode`.
- Update HUD meta to mention top/bottom height, left/right width, Esc finishes. Add `facadeWallCutRemoveAll` in all three languages; add a duplicate-cut message if needed.

- [x] **Step 4: Run the test and verify it passes**

Run the same command. Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add src/app/90-facade-rows.js src/app/91-facade-mode.js src/ui/i18n.js styles/help.css tests/facade.spec.js
git commit -m "feat: expose cut action on manual rows and keep cutting"
```

---

### Task 6: Save/restore, documentation, and final verification

**Files:**
- Modify: `README.md`
- Modify: `docs/superpowers/specs/2026-12-14-manual-wall-cut-planes-design.md` (mark implemented details if needed)
- Test: `tests/facade.spec.js` (snapshot restore test)
- Build: `src/main.js`, `index.html`

**Interfaces:**
- Consumes: `cutPlanes` payload from Task 2 and UI from Tasks 3-5.

- [x] **Step 1: Write the failing restore test**

Create a manual row, apply two cuts, capture the facade snapshot, clear the facade, restore it, and assert the restored row has both planes and every sheet's material has both clipping planes.

- [x] **Step 2: Run it and verify it fails**

Run: `npx playwright test tests/facade.spec.js -g "cut planes survive" --reporter=list`

Expected: FAIL until the payload path is complete.

- [x] **Step 3: Implement any remaining restore wiring and update docs**

Ensure snapshot serialization uses `cutPlanes`, then update README with the new one-handle/repeatable-cut workflow and the fact that the Cut action is on the row header and in the expanded settings.

- [x] **Step 4: Run build, lint, unit, targeted e2e, then the full suite**

```bash
npm run build:app
npm run lint
npm test
npx playwright test tests/facade.spec.js -g "manual wall|cut|base row handles" --reporter=list
npx playwright test tests/facade.spec.js --reporter=list
```

Expected: build hash updated, lint 0 errors, unit tests pass, targeted tests pass, full suite has only the known BSH4 baseline failure.

- [x] **Step 5: Commit and deploy**

```bash
git add README.md docs/superpowers/specs/2026-12-14-manual-wall-cut-planes-design.md src/main.js index.html
git commit -m "docs: describe repeatable manual wall cuts"
node .superpowers/build-deploy-payload.mjs
node .superpowers/deploy-via-api.mjs
```

Then live-smoke: open a manual row, use the header Cut action, preview a plane, apply two cuts, verify all sheets clip and the header count updates. Confirm the live build hash and that `origin/main` matches the local commit.
