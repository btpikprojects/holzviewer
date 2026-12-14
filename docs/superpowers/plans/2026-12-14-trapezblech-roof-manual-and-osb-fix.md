# Trapezblech Dach — Automatic OSB Fix and Manual Roof Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Make automatic Trapezblech Dach ignore OSB/wall hits and stay in the clicked purlin section, then add a manual three-click roof mode with width/length/offset handles and repeatable cuts.

**Architecture:** Automatic picking depth-tests the first visible model hit and accepts only purlins; the purlin profile is restricted to a vertical band around the clicked row. Manual roof rows are ordinary `kind:'roof'` rows with `manualRoof`, explicit axes/width/length, and a new handle group. Cut planes are shared with manual wall rows through the existing clipping-plane engine.

**Tech Stack:** Vanilla ES modules, Three.js raycasting/Plane/LineSegments, Playwright, Node test runner.

**Spec:** `docs/superpowers/specs/2026-12-14-manual-trapezblech-roof-design.md`

## Global Constraints

- Automatic fallback stays only for models with fewer than four effective purlin targets.
- A click whose first visible hit is OSB, wall, bracing, or concrete must not create a roof.
- Manual roof = one planar row; a gable is two manual rows.
- Manual roof cuts follow the same kept-side convention as walls and persist as `cutPlanes`.
- Do not regress manual wall, roof-derived Wandtrapezblech, Tor, base profiles, or card colors.
- Known baseline failures remain: BSH4 and BSH3 fail on the base commit; base-drag is a borderline flake.

## Review Focus

- Purlin fit with a lower annex at the same x/z but different y.
- OSB in front of a purlin must occlude the click.
- Eave clicks at different heights must produce a level eave and an orthonormal basis.
- Third slope click below the eave must be rejected.
- Width/length handles must keep the opposite edge fixed.
- Manual roof cuts must hit every roof sheet and survive save/restore.

---

### Task 1: Occlusion-aware automatic roof picking and section-local profile

**Files:**
- Modify: `src/app/90-facade-rows.js` (`pickFacadeRoofPoint`)
- Modify: `src/app/91-facade-mode.js` (`facadeRoofBeamProfile`, `facadeRoofGlobalProfile`, `createFacadeRoofPurlinSolution`, roof click hint)
- Modify: `src/app/99-render-loop.js` (debug exports)
- Modify: `src/ui/i18n.js` (purlin hint)
- Test: `tests/facade.spec.js` (new synthetic multi-level roof test)

**Interfaces:**
- Produces: `pickFacadeRoofPoint` returns `null` when the first visible hit is not a purlin and purlin targets >= 4.
- Produces: `facadeRoofBeamProfile(pointA, pointB, widthAxis, halfRun = 12, section = null)` and `facadeRoofGlobalProfile(widthAxis, widthMin, widthMax, centerY, section = null)` where `section = { y, band }`.
- Consumes: `elementPickTargets`, `resolveBatchedHit`, `facadeElementForHit`.

- [x] **Step 1: Write the failing synthetic test**

In `tests/facade.spec.js`, load a blank debug page, set up a synthetic scene with:
- four main purlins along X at z 0/2/4/6 and y 5.0/5.4/5.8/6.2;
- four lower purlins at the same z but y 2.0/2.2/2.4/2.6, x offset 12;
- a vertical OSB panel in front of the main end.

Push element descriptors into `state.elements`, call `prepareFacadeTargets()`, and assert:
- `facadeRoofBeamProfile` with `{ y: 5.2, band: 1.8 }` returns only main-section samples (max y > 4.5);
- without the section it includes both levels;
- `pickFacadeRoofPoint` at a screen point whose first visible hit is OSB returns `null`;
- hiding the OSB and picking the main purlin returns a purlin hit;
- `createFacadeRoof` with main purlin hits produces a slope near 0.2, not the lower 0.1.

- [x] **Step 2: Run RED**

Run: `npx playwright test tests/facade.spec.js -g "roof ignores OSB|roof section" --reporter=list`

Expected: FAIL because the picker and profiles ignore visibility/section.

- [x] **Step 3: Implement**

- Export `prepareFacadeTargets`, `facadeRoofBeamProfile`, `facadeRoofGlobalProfile` for the test.
- `pickFacadeRoofPoint`: when `facadePurlinTargets.length >= 4`, depth-test `elementPickTargets()`; resolve the first hit; return only if its element is a purlin. Otherwise return `null`.
- Add `section` filtering to both profile helpers: `Math.abs(sample.y - section.y) > section.band` rejects.
- In `createFacadeRoofPurlinSolution`, derive `section.y` from the clicked purlin hit tops and use a band of 1.8. If fewer than three samples remain, return `null`; the existing purlin-failed toast appears.
- Add a HUD/toast hint: click a purlin, not OSB.

- [x] **Step 4: Run GREEN**

Run the same command. Expected: PASS.

- [x] **Step 5: Commit**

`feat: keep automatic roof placement in the clicked purlin section`

---

### Task 2: Manual roof data, builder, and payload

**Files:**
- Modify: `src/app/91-facade-mode.js` (`buildFacadeRoof`, `rebuildFacadeRows`, `facadeSaveRows`)
- Modify: `src/library/facade-payload.js` (roof branch)
- Test: `tests/unit/facade-payload.test.mjs`, `tests/facade.spec.js`

**Interfaces:**
- Produces: `manualRoof: true`, `manualOffset: number`, `cutPlanes` accepted on `kind:'roof'` rows.
- Produces: `buildFacadeRoof` appends all cut planes to every roof sheet material.
- Consumes: `facadeWallCutPlanes` (generic cut list helper).

- [x] **Step 1: Write failing payload/build tests**

Unit: a roof row with `manualRoof`, `manualOffset`, and two `cutPlanes` round-trips; invalid manual fields reject; legacy roof rows still pass.

E2E: build a manual roof row directly with axes and two cut planes, assert every roof sheet material has two clipping planes.

- [x] **Step 2: Run RED**

`node --test tests/unit/facade-payload.test.mjs`

- [x] **Step 3: Implement**

- In the roof payload branch, preserve `manualRoof`, `manualOffset` (finite signed), and `cutPlanes` via the existing helpers.
- In `buildFacadeRoof`, add `facadeWallCutPlanes(params)` to each sheet material (clone when planes exist).
- Ensure `facadeSaveRows`/snapshot uses the row params unchanged.

- [x] **Step 4: Run GREEN**

`node --test tests/unit/facade-payload.test.mjs` and the targeted e2e. Expected: PASS.

- [x] **Step 5: Commit**

`feat: support manual roof rows and roof cut planes`

---

### Task 3: Three-click manual roof placement

**Files:**
- Modify: `src/app/91-facade-mode.js` (manual roof state machine, frame, preview, confirm/cancel)
- Modify: `src/app/85-ui-events.js` (pointer routing/Enter/Esc)
- Modify: `src/app/90-facade-rows.js` (HUD, card manual button)
- Modify: `src/ui/i18n.js` (roof manual labels/hints ru/de/en)
- Modify: `styles/help.css` (reuse manual row button)
- Test: `tests/facade.spec.js`

**Interfaces:**
- Produces: `startFacadeManualRoofMode(element)`, `facadeManualRoofFrame(eaveStartHit, eaveEndHit, slopeHit)`, `handleFacadeManualRoofClick`, `confirmFacadeManualRoof`, `cancelFacadeManualRoof`.
- Consumes: `pickFacadeManualWallPoint`, `setFacadeMarker`, `replaceFacadeRoofRow` (Task 4).

- [x] **Step 1: Write failing placement test**

Use the purlin fixture. Click the Trapezblech Dach manual button, project two eave points at different Y, then a ridge point above. Assert:
- one `kind:'roof'`, `manualRoof:true` row;
- eave origin Y is the average of the two clicks and both eave corners share that Y;
- `axisX·axisY ≈ 0`, `axisZ·axisX ≈ 0`, `axisY.y > 0`;
- width matches the eave span and length matches the projected slope distance;
- a third click below the eave is rejected and no row is added.

- [x] **Step 2: Run RED**

`npx playwright test tests/facade.spec.js -g "manual roof placement" --reporter=list`

- [x] **Step 3: Implement**

- Add a `facadeRoofManualMode`, `facadeRoofManualStage` (`eave-first`/`eave-second`/`slope`), and `facadeRoofManual` state.
- Card button for `element.placement === 'roof'` (id `trapezblech`), title/hint.
- Eave stage: two snapped points; flatten eave to average Y.
- Slope stage: project third point perpendicular to eave; reject non-positive/upward slope; build frame with orthonormal axes and outward normal.
- Preview: translucent plane outline during eave-second/slope.
- Confirm: push a manual roof row, auto-expand, select the first sheet, exit placement.
- Esc cancels and clears preview.

- [x] **Step 4: Run GREEN**

Same command. Expected: PASS.

- [x] **Step 5: Commit**

`feat: add three-click manual Trapezblech roof placement`

---

### Task 4: Manual roof width/length/normal handles

**Files:**
- Modify: `src/app/91-facade-mode.js` (handle group, frame, update/pick/drag/replace/selection)
- Modify: `src/app/90-facade-rows.js` (row panel/handles hooks)
- Test: `tests/facade.spec.js`

**Interfaces:**
- Produces: `facadeRoofHandleGroup`, `updateFacadeRoofHandle(rowIndex)`, `startFacadeRoofDrag`, `updateFacadeRoofDrag`, `finishFacadeRoofDrag`, `replaceFacadeRoofRow(rowIndex, params)`.
- Consumes: manual roof params from Task 2.

- [x] **Step 1: Write failing handle test**

Build a manual roof row, select it, assert five handles (`start`, `end`, `eave`, `ridge`, `normal`). Drag:
- end along axisX -> width grows, start edge fixed;
- ridge along axisY -> length grows, eave fixed;
- eave along axisY -> eave moves and ridge stays fixed;
- normal along axisZ -> `manualOffset` changes and the whole row shifts.

- [x] **Step 2: Run RED**

`npx playwright test tests/facade.spec.js -g "manual roof handles" --reporter=list`

- [x] **Step 3: Implement**

- `facadeRoofRowFrame` from origin/axes/width/length.
- Handle positions and pick/animation loops.
- Drag projection and `setFacadeRoofGeometry` semantics.
- Hide during cut mode; restore via Esc.

- [x] **Step 4: Run GREEN**

Same command. Expected: PASS.

- [x] **Step 5: Commit**

`feat: add manual roof width, length, and offset handles`

---

### Task 5: Cuts for manual roof rows

**Files:**
- Modify: `src/app/91-facade-mode.js` (generic manual-row cut guard, replace helper, preview frame)
- Modify: `src/app/90-facade-rows.js` (cut UI for roof rows)
- Modify: `src/ui/i18n.js` (roof cut copy if needed)
- Test: `tests/facade.spec.js`

**Interfaces:**
- Consumes: `applyFacadeWallCut`, `removeFacadeWallCuts`, `startFacadeWallCut`; make them accept `manualRoof`.
- Produces: cut header/settings on manual roof rows; roof cut preview line; save/restore.

- [x] **Step 1: Write failing cut test**

Apply a height cut and a side cut to a manual roof row; assert `cutPlanes.length === 2`, every roof sheet material gets both planes, the preview line has points, the count is `× 2`, remove-all clears, and a snapshot restore keeps both planes.

- [x] **Step 2: Run RED**

`npx playwright test tests/facade.spec.js -g "manual roof cut" --reporter=list`

- [x] **Step 3: Implement**

- `isManualCutRow(row)` accepts `manualWall || manualRoof`.
- Use `replaceFacadeRoofRow` for roof rows in apply/remove.
- Generalize preview frame/size for roof rows.
- Add header/settings cut buttons and count/remove-all for manual roof.
- Keep cut mode continuous and Esc restore.

- [x] **Step 4: Run GREEN**

Same command. Expected: PASS.

- [x] **Step 5: Commit**

`feat: cut manual roof rows with repeatable planes`

---

### Task 6: Documentation, regression, deployment

**Files:**
- Modify: `README.md`, both design docs as needed
- Build: `src/main.js`, `index.html`
- Test: full `tests/facade.spec.js`

- [x] **Step 1: Update docs**

Describe automatic purlin-only placement, manual three-click roof, handles, and cuts.

- [x] **Step 2: Verify**

```bash
npm run build:app
npm run lint
npm test
npx playwright test tests/facade.spec.js -g "roof|manual roof|cut" --reporter=list
npx playwright test tests/facade.spec.js --reporter=list
```

Expected: feature tests green; full suite only the known baseline BSH4/BSH3 failures and the base-drag flake.

- [x] **Step 3: Deploy and live-smoke**

Build the deploy payload from the last live commit, deploy via API, wait for Pages, and live-smoke: automatic roof on a purlin at the OSB end, manual roof with three clicks, width/length/offset drags, two roof cuts.

- [x] **Step 4: Commit**

`docs: describe automatic and manual Trapezblech roof modes`
