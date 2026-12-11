# Manual Wandtrapezblech Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a manual two-point Wandtrapezblech mode with height choice, live preview, post-placement length/normal handles, and a planar cut.

**Architecture:** Extend wall row params with `manualWall`, `manualHeight`, and `cutPlane`. Reuse the existing sheet builder, bottom profiles, clipping planes, handle arrows, snapping and history. Add a thin placement state machine and lightweight preview group; do not change the existing roof-derived wall mode.

**Tech Stack:** Three.js, vanilla DOM/JS, Playwright, node:test.

**Spec:** `docs/superpowers/specs/2026-12-11-manual-wall-mode-design.md`

## Global Constraints

- Existing Wandtrapezblech mode, all colors/card behavior and Tor behavior must not change.
- Manual rows only: `manualWall === true`.
- All new params must be JSON-serializable and survive save/restore.
- Points and handle drags use existing vertex/edge snapping helpers.
- One cut plane per row; new cut replaces the old one.
- Build with `npm run build:app`; tests use `tests/facade.spec.js` and `npm test`.

## Review Focus

- Two points with different Y heights must produce a sloped bottom and a parallel top.
- Height input below 0.2 m and above 20 m must clamp, not crash.
- Extending left past the original start must keep the original bottom line slope.
- Moving the row into the wall (negative standoff) must not corrupt the bottom or top.
- Cut side click exactly on the plane and cut plane without a face normal.

---

### Task 1: Manual wall geometry and payload

**Files:**
- Modify: `src/app/91-facade-mode.js` (`buildFacadeRow`)
- Modify: `src/library/facade-payload.js` (`normalizeRow`)
- Test: `tests/unit/facade-payload.test.mjs`
- Test: `tests/facade.spec.js`

**Interfaces:**
- Produces: `params.manualWall?: true`, `params.manualHeight?: number`, `params.cutPlane?: { normal:[number,number,number], point:[number,number,number] }`
- `buildFacadeRow(params)` returns a group whose world height equals `manualHeight` and whose bottom follows `bottomProfile`.

- [ ] **Step 1: Write failing payload test.** Add a wall row fixture with `manualWall:true`, `manualHeight:3.2`, `bottomProfile:[{t:0,y:1},{t:4,y:1.4}]`, `cutPlane:{normal:[0,0,1],point:[0,0,0]}`; assert `normalizeFacadePayload` keeps them and rejects a zero normal.
- [ ] **Step 2: Run it.** `node --test tests/unit/facade-payload.test.mjs` — must fail.
- [ ] **Step 3: Write failing builder test.** In `tests/facade.spec.js`, load the gable fixture, push a manual wall row via `d.buildFacadeRow` with a two-point bottom profile and `manualHeight`, and assert `Box3` height and bottom endpoints.
- [ ] **Step 4: Run it.** `npx playwright test tests/facade.spec.js -g "manual wall row"` — must fail.
- [ ] **Step 5: Implement.** In `buildFacadeRow`, after the bottom profile is resolved, if `params.manualWall && Number.isFinite(Number(params.manualHeight))`, build `manualProfile` from `facadeBottomAt(bottomProfile, 0, rowBottomY)` and `facadeBottomAt(bottomProfile, rowLength, rowBottomY)` plus the height, and set `purlinContext.profile = manualProfile`/`plane=null` directly. Skip the roof/purlin chain. In `facade-payload.js`, copy and validate the three new fields.
- [ ] **Step 6: Verify.** Run both tests; they pass. Commit `feat: add manual wall row geometry`.

### Task 2: Placement mode, preview and height choice

**Files:**
- Modify: `src/core/state.js`
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/app/85-ui-events.js` (pointer move/click routing)
- Modify: `src/app/99-render-loop.js` (preview animation)
- Modify: `index.html`, `src/core/dom.js`, `styles/facade.css`, `styles/help.css`, `src/ui/i18n.js`
- Test: `tests/facade.spec.js`

**Interfaces:**
- Produces: `startFacadeManualWallMode(element)`, `state.facadeWallManualMode`, `state.facadeWallManual`, `state.facadeWallManualStage` (`first|second|height`), `state.facadeWallManualHeight`.
- Produces: `updateFacadeManualWallPreview(point)`, `confirmFacadeManualWallHeight()`, `cancelFacadeManualWall()`.
- Card button class: `.facade-manual-wall-btn`.
- Height panel id: `#facadeHeightPanel`, input `#facadeHeightInput`.

- [ ] **Step 1: Write failing placement test.** Open the gable fixture, click the new card button, project two wall points and call `handleFacadeClick`, assert a preview group is visible after the first click, then project a height point and click; assert one new wall row with `manualWall`, `manualHeight`, two-point `bottomProfile`, and correct X/Z endpoints.
- [ ] **Step 2: Run it.** `npx playwright test tests/facade.spec.js -g "manual wall mode"` — fails because the button/state do not exist.
- [ ] **Step 3: Implement state + card button + mode start.** Add the button only on `element.id === 'wandtrapezblech'`; it stops propagation and calls the new start function. Starting sets the manual flag, `facadeMode=true`, stage `first`, clears the roof/other mode flags and calls `updateFacadeHud`.
- [ ] **Step 4: Implement point stages and preview.** First click stores `start`, marker, stage `second`. Pointer move builds a line + transparent strip + seam ticks in `facadeWallManualPreviewGroup` using provisional height. Second click stores `end`, computes `axisX`, horizontal normal from the first hit, `bottomProfile`, stage `height`, shows `#facadeHeightPanel` with the current mm.
- [ ] **Step 5: Implement height choice.** Pointer move uses `pickFacadePoint` to derive height when a snapped model point exists, otherwise projects the pointer ray onto the wall plane. Clamp 0.2–20 m. Update preview and input. Click/Enter commits `createFacadeRow`, records history, selects the new sheet, clears preview and panel, exits mode. Esc cancels.
- [ ] **Step 6: Verify + commit.** Run the test and the existing wall placement tests. Commit `feat: add manual wall placement with preview`.

### Task 3: Manual wall handles

**Files:**
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/app/99-render-loop.js`
- Modify: `src/app/85-ui-events.js`
- Modify: `src/core/state.js`
- Modify: `styles/facade.css` only if handle styles are needed
- Test: `tests/facade.spec.js`

**Interfaces:**
- Produces: `facadeWallHandleGroup`, `facadeWallHandles {start,end,outward,inward}`, `facadeWallHandleRow`, `facadeWallDrag`, `updateFacadeWallHandle(rowIndex)`, `pickFacadeWallHandle(clientX,clientY)`, `startFacadeWallDrag`, `updateFacadeWallDrag`, `finishFacadeWallDrag`, `cancelFacadeWallDrag`.
- Consumes: `createFacadeHandleArrow`, `pickFacadeBaseSnap`, `recordHistoryAction`, `cloneFacadeParams`, `buildFacadeRow`.

- [ ] **Step 1: Write failing handle test.** Create a manual wall row, select a sheet, assert four visible arrows; drag the end arrow to a projected snapped point and assert `length`/`origin`/`bottomProfile` changed; drag the outward arrow and assert only `origin` moved along `axisZ`.
- [ ] **Step 2: Run it.** `npx playwright test tests/facade.spec.js -g "manual wall handle"` — fails.
- [ ] **Step 3: Implement handle display/pick/animation.** Reuse `createFacadeHandleArrow`; position start/end at row ends and normal arrows at the midpoint. Set `state.facadeWallHandleRow` from `selectFacadeSheet` only for manual rows; hide others.
- [ ] **Step 4: Implement drag math.** Left/right: project snap onto `axisX`; new left endpoint moves origin, length changes, bottom line slope is preserved by extrapolating the old endpoint line; right changes length/endY. Normal: project snap onto `axisZ`, update origin only. Rebuild via `buildFacadeRow` (throttle 40 ms), update handles, record history on finish.
- [ ] **Step 5: Verify + commit.** Run handle test plus base/blende handle tests. Commit `feat: add manual wall row handles`.

### Task 4: Cut plane action

**Files:**
- Modify: `src/app/90-facade-rows.js` (`renderFacadeSheetPanel`, `buildFacadeRow` clipping)
- Modify: `src/app/91-facade-mode.js` (`handleFacadeClick`, cut state/functions)
- Modify: `src/app/85-ui-events.js`
- Modify: `src/core/state.js`, `index.html`/`dom.js` only if a HUD button is used
- Modify: `src/library/facade-payload.js`
- Test: `tests/unit/facade-payload.test.mjs`, `tests/facade.spec.js`

**Interfaces:**
- Produces: `startFacadeWallCut(rowIndex)`, `state.facadeCutMode`, `state.facadeCutStage` (`plane|side`), `state.facadeCutPlane`, `state.facadeCutRow`, `pickFacadeCutPlaneAt(clientX,clientY)`, `applyFacadeWallCut(rowIndex, plane)`, `removeFacadeWallCut(rowIndex)`.
- `cutPlane.normal` points at the kept side; Three.js clipping keeps the positive side.

- [ ] **Step 1: Write failing cut test.** Apply a cut plane to a manual row and assert the row params store it, every sheet material has one extra clipping plane, and restore keeps it. Also assert a cut side toggles the normal sign.
- [ ] **Step 2: Run it.** `npx playwright test tests/facade.spec.js -g "manual wall cut"` — fails.
- [ ] **Step 3: Add the Cut button.** In `renderFacadeSheetPanel`, for manual wall rows add `Подрез` (and `Убрать подрез` when present). Click starts cut mode for that row.
- [ ] **Step 4: Implement plane and side picking.** Raycast model elements for a face hit; store world normal/point. HUD: “Укажите плоскость подреза”, then “Кликните сторону, которая остаётся”. Second click computes `plane.distanceToPoint(hit.point)` and orients the normal to the clicked side. Esc cancels.
- [ ] **Step 5: Render/persist.** Append the cut plane to every sheet material and proxy clipping list; ensure selection outline inherits it. Save/restore `cutPlane`; `Убрать подрез` deletes it and rebuilds.
- [ ] **Step 6: Verify + commit.** Run cut tests, payload tests, full facade suite. Commit `feat: add manual wall cut plane`.

### Task 5: Final verification and documentation

- [ ] Update README facade behavior.
- [ ] Run `npm run build:app`, `npm run lint`, `npm test`, full `npx playwright test tests/facade.spec.js`.
- [ ] Commit and deploy; live smoke on the real project with a manual wall row and one cut, then remove test row without saving.
