# Hardening, Modularization and Library v3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split the single-file DAE Studio app into focused ES modules, remove the confirmed memory leak and avoidable idle work, and move the project library to an encrypted v3 catalog with no plaintext names, paths or thumbnails in HEAD.

**Architecture:** Native ES modules loaded from `index.html`; a small `app` context wires feature modules together. three.js/addons are bundled locally into `vendor/three-bundle.js`; styles are split by feature. The library gets an encrypted `catalog.bin`; public project directories and file basenames become opaque. Auto-rotate behavior is unchanged by explicit request.

**Tech Stack:** Browser ES modules, three.js 0.187.0, native WebCrypto, IndexedDB, Node scripts, esbuild, ESLint, Playwright, http-server.

**Spec:** `docs/superpowers/specs/2026-12-04-hardening-modules-design.md`

## Global Constraints

- Do not change auto-rotate behavior.
- Do not add new facade business features (row persistence/export/length editing) in this iteration.
- Same user flow: static SPA, no server-side auth, DAE/OBJ + textures, library, elements, hide/undo, ruler, walk, facade.
- Library v3: before unlock, no project names, file paths or thumbnails are visible.
- Use the same library password. Re-encrypt with new IVs; password rotation remains a separate task.
- No runtime requests to third-party domains.
- CSP: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'`.
- Library needs HTTPS or localhost; `file://` library remains unsupported and documented.
- Git history rewrite/force-push is not part of normal execution; it is a separate gated step.
- Every task ends with a working app and a commit.

## Review Focus

- **Locked library:** opening the app must show only the lock form; no thumbnails/names, no 404s for removed old paths.
- **Blob/TGA textures:** `connect-src` must allow blob loads; DAE/OBJ textures must still resolve through the asset manager.
- **Model reload:** after ten model reloads, `renderer.info.memory.textures` must not keep growing; BatchedMesh internal textures must be disposed.
- **Facade placement:** entering facade mode must keep the existing auto-rotate behavior; rows still follow purlin profile and offset/color editing still works.
- **Module boundaries:** no module may silently depend on globals; `index.html` must stay a shell. If a module needs another feature, it goes through `app`.
- **Migration:** a failed decrypt must retry from network once, then show the translated library error; it must not leave the user with an undecryptable cache.

---

## Phase 1: Baseline and build surface

### Task 1: Add test/tooling baseline

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `eslint.config.js`
- Create: `playwright.config.js`
- Create: `tests/smoke.spec.js`
- Create: `tests/fixtures/README.md`

**Interfaces:**
- Produces: `npm run lint`, `npm run test:e2e`, `npm run serve`.
- Produces: Playwright config with `webServer` on `http://127.0.0.1:8123`.

- [ ] **Step 1: Create the npm project and install tooling**

```bash
npm init -y
npm install --save-dev three@0.187.0 esbuild@0.25.0 @playwright/test@1.65.2 eslint@9 globals@16 http-server@14
npx playwright install chromium
```

Expected: `node_modules/` exists; `npx playwright --version` prints a version.

- [ ] **Step 2: Add scripts**

`package.json` scripts:

```json
{
  "scripts": {
    "build:vendor": "node scripts/build-vendor.mjs",
    "serve": "http-server . -p 8123 -c-1",
    "lint": "eslint src tests scripts",
    "test:e2e": "playwright test"
  }
}
```

`.gitignore` must include `node_modules/`, `test-results/`, `playwright-report/`, `.library-new-password.txt`.

- [ ] **Step 3: Write the failing/baseline smoke test**

`tests/smoke.spec.js`:

```js
import { test, expect } from '@playwright/test';

test('baseline app boots and opens a local OBJ', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#libraryOverlay')).toBeVisible();
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('library/elements/wandtrapezblech.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await expect(page.locator('#elementsCount')).toHaveText('1');
  expect(errors).toEqual([]);
});
```

`playwright.config.js` must start `npm run serve` and use `baseURL: 'http://127.0.0.1:8123'`.

- [ ] **Step 4: Run the baseline**

Run: `npm run test:e2e -- tests/smoke.spec.js`

Expected: 1 passed against the current monolithic `index.html`.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json .gitignore eslint.config.js playwright.config.js tests
git commit -m "test: add Playwright and tooling baseline"
```

### Task 2: Vendor three.js and fonts

**Files:**
- Create: `scripts/build-vendor.mjs`
- Create: `vendor/three-bundle.js` (generated, committed)
- Create: `scripts/fetch-fonts.mjs`
- Create: `styles/fonts/manrope-latin.woff2`, `styles/fonts/manrope-cyrillic.woff2`, `styles/fonts/jetbrains-mono-latin.woff2`, `styles/fonts/jetbrains-mono-cyrillic.woff2`
- Modify: `index.html` (only remove Google Fonts `<link>` tags for now)
- Test: `tests/smoke.spec.js`

**Interfaces:**
- Produces: `import * as THREE from '../core/three.js'` later; `core/three.js` re-exports the vendor bundle.
- Produces: local `@font-face` declarations in `styles/fonts.css` (used in Task 3).

- [ ] **Step 1: Create the vendor builder**

`scripts/build-vendor.mjs` must run esbuild with this stdin source:

```js
export * from 'three';
export { OrbitControls } from 'three/addons/controls/OrbitControls.js';
export { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
export { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
export { LineMaterial } from 'three/addons/lines/LineMaterial.js';
export { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
export { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
export { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
export { TGALoader } from 'three/addons/loaders/TGALoader.js';
export { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
```

Options: `bundle: true`, `format: 'esm'`, `platform: 'browser'`, `target: 'es2022'`, `outfile: 'vendor/three-bundle.js'`, `legalComments: 'inline'`.

- [ ] **Step 2: Build and record the bundle**

Run: `npm run build:vendor`

Expected: `vendor/three-bundle.js` exists and exports the addons.

- [ ] **Step 3: Download fonts**

`scripts/fetch-fonts.mjs` fetches the Google Fonts CSS for `Manrope` 400/500/600/700 and `JetBrains Mono` 400/500, downloads the woff2 URLs for latin and cyrillic, and writes them under `styles/fonts/`. If Google is unavailable during implementation, use local copies from the npm package `@fontsource/manrope` / `@fontsource/jetbrains-mono`; the committed result is the same.

- [ ] **Step 4: Add `styles/fonts.css`**

```css
@font-face { font-family: "Manrope"; src: url("./fonts/manrope-latin.woff2") format("woff2"); font-weight: 400 700; font-display: swap; unicode-range: U+0000-00FF; }
@font-face { font-family: "Manrope"; src: url("./fonts/manrope-cyrillic.woff2") format("woff2"); font-weight: 400 700; font-display: swap; unicode-range: U+0400-04FF; }
@font-face { font-family: "JetBrains Mono"; src: url("./fonts/jetbrains-mono-latin.woff2") format("woff2"); font-weight: 400 500; font-display: swap; unicode-range: U+0000-00FF; }
@font-face { font-family: "JetBrains Mono"; src: url("./fonts/jetbrains-mono-cyrillic.woff2") format("woff2"); font-weight: 400 500; font-display: swap; unicode-range: U+0400-04FF; }
```

- [ ] **Step 5: Run smoke test and commit**

Run: `npm run test:e2e -- tests/smoke.spec.js`

Expected: passes with no Google Fonts request (test will assert external requests later).

```bash
git add scripts vendor styles/fonts index.html
git commit -m "build: vendor three.js and self-host fonts"
```

---

## Phase 2: Mechanical module split (no behavior change)

### Task 3: Extract CSS and the module shell

**Files:**
- Create: `styles/base.css`, `styles/topbar.css`, `styles/empty.css`, `styles/tools.css`, `styles/filebar.css`, `styles/elements.css`, `styles/selection.css`, `styles/walk.css`, `styles/ruler.css`, `styles/library.css`, `styles/facade.css`, `styles/help.css`, `styles/overlays.css`, `styles/responsive.css`, `styles/app.css`
- Create: `src/main.js`
- Modify: `index.html`
- Test: `tests/smoke.spec.js`

**Interfaces:**
- `index.html` loads `styles/app.css` and `src/main.js`; no inline `<style>` or `<script type="module">`.
- `src/main.js` starts with imports from `./core/three.js` and uses the same code as today.

- [ ] **Step 1: Split CSS by the existing section comments**

Move each block in `index.html` from `/* ---------- ... ---------- */` to the matching file. Keep the original order in `styles/app.css` using `@import`:

```css
@import "./fonts.css";
@import "./base.css";
@import "./topbar.css";
@import "./empty.css";
@import "./tools.css";
@import "./filebar.css";
@import "./elements.css";
@import "./selection.css";
@import "./walk.css";
@import "./ruler.css";
@import "./library.css";
@import "./facade.css";
@import "./help.css";
@import "./overlays.css";
@import "./responsive.css";
```

- [ ] **Step 2: Move the inline module to `src/main.js**

Copy everything between `<script type="module">` and `</script>` into `src/main.js`. Change the imports:

```js
import * as THREE from './core/three.js';
import { OrbitControls } from './core/three.js';
// ... all addons from './core/three.js'
```

Create `src/core/three.js`:

```js
export * from '../../vendor/three-bundle.js';
```

- [ ] **Step 3: Replace the head links and script tag**

Remove Google Fonts `<link>` tags and the inline import map. Add:

```html
<link rel="stylesheet" href="styles/app.css">
<script type="module" src="src/main.js"></script>
```

Add the CSP meta and `<meta name="referrer" content="no-referrer">`.

- [ ] **Step 4: Run smoke test**

Run: `npm run test:e2e -- tests/smoke.spec.js`

Expected: passes; page loads no `fonts.googleapis.com` or `cdn.jsdelivr.net` requests.

- [ ] **Step 5: Commit**

```bash
git add index.html styles src
git commit -m "refactor: extract styles and module shell"
```

### Task 4: Extract core state, DOM, utilities and three wrapper

**Files:**
- Create: `src/core/state.js`, `src/core/dom.js`, `src/core/utils.js`
- Modify: `src/main.js`
- Test: `tests/smoke.spec.js`

**Interfaces:**
- `state.js` exports `state` (the current object) and `createState()`.
- `dom.js` exports `dom` (the current selector map).
- `utils.js` exports `$`, `$$`, `INTEGER`, `SUPPORTED_FILE`, `IMAGE_FILE`, `formatBytes`, `formatDimension`, `plural`, `baseName`, `formatTriangles`, `groupColor`, `countWord` placeholders only if they do not depend on `t`.
- `main.js` imports `{ state }`, `{ dom }`, `* as THREE` from core modules.

- [ ] **Step 1: Move the state object**

Cut the `const state = { ... }` block from `main.js` into `state.js`. Keep all keys and defaults identical. Import `THREE` from `./three.js` for `new THREE.Vector3(1,1,1)`.

- [ ] **Step 2: Move `dom`**

Cut the `const dom = { ... }` and `$`/`$$` definitions into `dom.js`/`utils.js`. Query elements at module evaluation time; `index.html` loads `main.js` at the end of `<body>`, so the DOM exists.

- [ ] **Step 3: Move pure utilities**

Move `formatBytes`, `formatDimension`, `plural`, `baseName`, `formatTriangles`, `groupColor`, `INTEGER`, `SUPPORTED_FILE`, `IMAGE_FILE`. Do not move functions that call `t`, `state` or `dom`.

- [ ] **Step 4: Run smoke and commit**

Run: `npm run test:e2e -- tests/smoke.spec.js`

Expected: passes.

```bash
git add src
git commit -m "refactor: extract core state, dom and utilities"
```

### Task 5: Extract toast, loader and i18n primitives

**Files:**
- Create: `src/ui/toast.js`, `src/ui/loader.js`, `src/ui/i18n.js`
- Create: `src/core/events.js` (tiny emitter with `on`, `emit`, `invalidate`)
- Modify: `src/main.js`
- Test: `tests/smoke.spec.js`

**Interfaces:**
- `toast.js` exports `toast(message, kind, duration, action)`, `hideToast()`, `clearToastAction()`.
- `loader.js` exports `showLoader(file)`, `hideLoader()`, `setLoaderStatus(text)`, `setRing(progress, indeterminate)`, `nextPaint()`.
- `i18n.js` exports `I18N`, `COUNT_WORDS`, `t(key, vars)`, `countWord(count, kind)`, `getLanguage()`, `setLanguage(lang)`, `initLanguage()`.
- `events.js` exports `events` and `invalidate(reason)`.

- [ ] **Step 1: Move toast and loader**

Cut the functions and their module-level variables (`toastTimer`) into modules importing `dom` from `core/dom.js`. Keep exact strings and behavior.

- [ ] **Step 2: Move I18N data and pure translation helpers**

Move the `I18N` object, `COUNT_WORDS`, `language` initialization, `t` and `countWord`. Keep `applyLanguage` in `main.js` for now; it has too many cross-feature calls.

- [ ] **Step 3: Add the event bus**

```js
export const events = new EventTarget();
export function invalidate(reason = 'change') {
  events.dispatchEvent(new CustomEvent('invalidate', { detail: reason }));
}
```

The render loop will listen later; for now nothing depends on it.

- [ ] **Step 4: Run smoke and commit**

Run: `npm run test:e2e -- tests/smoke.spec.js`

Expected: passes.

```bash
git add src
git commit -m "refactor: extract toast, loader and i18n primitives"
```

### Task 6: Extract viewer scene and camera

**Files:**
- Create: `src/viewer/scene.js`, `src/viewer/camera.js`
- Modify: `src/main.js`
- Test: `tests/smoke.spec.js`

**Interfaces:**
- `scene.js` exports `initScene(app)` and attaches:
  `app.scene = { renderer, scene, camera, controls, hemiLight, keyLight, fillLight, rimLight, modelHolder, modelSources, facadeGroup, facadeSelectionGroup, hoverHighlightGroup, selectionOutline, selectionTint, stageGroup, rulerGroup, decoGroup, walkGround, walkShadow, gridHelper, hoverFaceMaterial, hoverFaceOutlineMaterial, selectionEdgeMaterial, selectionTintMaterial }`.
- `camera.js` exports `initCamera(app)` and attaches:
  `app.camera = { computeFit, applyCameraLimits, clearZoomTracking, updateCameraClipPlanes, flyTo, resetView, onResize, applyCameraOrbitRotation, flushCustomOrbit, finalizeCustomOrbit, updateCustomOrbit }`.
- `app` is created in `main.js` before `initScene`.

- [ ] **Step 1: Create app shell in `main.js`**

```js
const app = { state, dom, THREE, events };
initScene(app);
initCamera(app);
```

- [ ] **Step 2: Move scene construction**

Move renderer, scene, camera, controls, lights, groups, PMREM environment, stage, deco, walk planes, ruler group and shared materials. Keep exact initialization order and values. The module imports `state`, `dom`, `THREE`.

- [ ] **Step 3: Move camera/fit/zoom/custom orbit/resize**

Move the corresponding functions. They read `app.scene` and `app.state`. `onResize` remains wired in `main.js`.

- [ ] **Step 4: Run smoke and commit**

Run: `npm run test:e2e -- tests/smoke.spec.js`

Expected: passes.

```bash
git add src
git commit -m "refactor: extract scene and camera modules"
```

### Task 7: Extract materials and model loading

**Files:**
- Create: `src/viewer/materials.js`, `src/viewer/model-loader.js`, `src/ui/upload.js`
- Modify: `src/main.js`
- Test: `tests/smoke.spec.js`

**Interfaces:**
- `materials.js` exports `initMaterials(app)` → `app.materials = { prepareMeshes, applyClay, applyMtlMaterials, upgradeMaterial, parsePbrOverrides, roughnessFromShininess, countStats }`.
- `model-loader.js` exports `initModelLoader(app)` → `app.model = { loadModel, loadObjModel, loadDaeModel, handleFiles, mergeFileSets, collectDroppedFiles, createAssetManager }`.
- `upload.js` exports `initUpload(app)`; wires `fileInput`, `folderInput`, drag/drop, and calls `app.model.handleFiles`.
- `commitModel` remains in `model-loader.js` and calls `app.elements.buildElementsPanel`, `app.batching.buildBatchedModel`, `app.camera.*`.

- [ ] **Step 1: Move material functions**

Cut `parsePbrOverrides` through `countStats` into `materials.js`. Keep `renderer.capabilities.getMaxAnisotropy()` via `app.scene.renderer`.

- [ ] **Step 2: Move asset manager and loaders**

Move `createAssetManager`, `loadObjModel`, `loadDaeModel`, `loadModel`, `commitModel`. Import `MISSING_TEXTURE` from a small shared module or keep it in `materials.js` and export it. Keep exact progress text and toast strings.

- [ ] **Step 3: Move upload/drop handlers**

Move `handleFiles`, `mergeFileSets`, `collectDroppedFiles`, `walkEntry`, `isSupportedFile` and event listeners for inputs/drop. Use `app.model.handleFiles`. `main.js` must initialize `elements` and `batching` before `model-loader`, because `commitModel` calls them; the final order is fixed in Task 13.

- [ ] **Step 4: Run smoke and commit**

Run: `npm run test:e2e -- tests/smoke.spec.js`

Expected: passes.

```bash
git add src
git commit -m "refactor: extract materials and model loading"
```

### Task 8: Extract elements, history and batching

**Files:**
- Create: `src/viewer/elements.js`, `src/viewer/batching.js`, `src/ui/elements-panel.js`
- Modify: `src/main.js`
- Test: `tests/smoke.spec.js`

**Interfaces:**
- `elements.js` exports `initElements(app)` → `app.elements = { buildElementsPanel, collectObjGroups, collectDaeGroups, setElementVisible, syncGroupState, updateElementRow, updatePanelMeta, updateVisibilitySummary, setGroupCollapsed, toggleGroup, showAllElements, captureHistoryState, historyStatesEqual, applyHistoryState, resetHistory, recordHistoryAction, undoHistory, redoHistory, onElementsListClick, applyElementSearch, revealElementInPanel, setPanelOpen, toggleElementsPanel }`.
- `batching.js` exports `initBatching(app)` → `app.batching = { buildBatchedModel, resetBatchedModel, isBatchableMesh, elementBatchMeshes }`.
- `ui/elements-panel.js` exports `initElementsPanel(app)` and owns the panel DOM events; it calls `app.elements.*`.

- [ ] **Step 1: Move element collection and panel building**

Cut `makeElementDescriptor`, `collectObjGroups`, `collectDaeGroups`, `daeTypeName`, `makeEyeControl`, `buildElementsPanel` and the history/visibility functions into `elements.js`. Keep exact DOM structure and strings.

- [ ] **Step 2: Move batching**

Cut `isBatchableMesh`, `elementBatchMeshes`, `batchLayoutKey`, `buildBatchedModel`, `resetBatchedModel` into `batching.js`. It uses `app.scene.modelHolder`, `app.scene.modelSources`.

- [ ] **Step 3: Wire panel events**

Move `onElementsListClick` and panel button/search events into `elements-panel.js`; `main.js` only calls `initElementsPanel(app)`.

- [ ] **Step 4: Run smoke and commit**

Run: `npm run test:e2e -- tests/smoke.spec.js`

Expected: passes; elements count still 1 for the sample OBJ.

```bash
git add src
git commit -m "refactor: extract elements, history and batching"
```

### Task 9: Extract selection, hover and beam badges

**Files:**
- Create: `src/viewer/selection.js`, `src/viewer/beam.js`, `src/ui/selection-bar.js`
- Modify: `src/main.js`
- Test: `tests/smoke.spec.js`

**Interfaces:**
- `selection.js` exports `initSelection(app)` → `app.selection = { pickElementAt, pickScenePointAt, highlightHitFace, clearHoverHighlight, clearSelectionOutline, buildSelectionOutline, isElementSelected, selectionLabel, updateSelectionBar, refreshSelectionUI, selectElement, selectGroup, clearSelection, setHideMode, hideElementsInViewport, hideElementInViewport }`.
- `beam.js` exports `initBeam(app)` → `app.beam = { collectElementVertices, analyzeElementBox, projectSectionHull, minimumAreaRectangle, alignSectionHull, sliceElementSection, measureAxis, computeBeamMetrics, formatBeamSize, formatBeamLength, createSectionSvg, rebuildBeamBadges, updateBeamBadges, clearBeamBadges }`.
- `selection-bar.js` exports `initSelectionBar(app)` and wires buttons.

- [ ] **Step 1: Move selection/picking/hover**

Cut `elementPickTargets`, `resolveBatchedHit`, hover and selection outline functions. Keep `clearSelection` and `selectElement` exact behavior; use `app.elements.refresh?` if needed.

- [ ] **Step 2: Move beam analysis and badges**

Cut the beam functions. Keep the 40-badge cap and 120k-triangle slice cap.

- [ ] **Step 3: Wire selection bar events**

Move `btnHideSelected`, `btnClearSelection` listeners into the UI module.

- [ ] **Step 4: Run smoke and commit**

Run: `npm run test:e2e -- tests/smoke.spec.js`

Expected: passes.

```bash
git add src
git commit -m "refactor: extract selection, hover and beam modules"
```

### Task 10: Extract ruler

**Files:**
- Create: `src/viewer/ruler/materials.js`, `src/viewer/ruler/picking.js`, `src/viewer/ruler/draw.js`, `src/viewer/ruler/ui.js`
- Modify: `src/main.js`
- Test: `tests/smoke.spec.js`

**Interfaces:**
- `materials.js` → `initRulerMaterials(app)` returns `{ rulerGroup, rulerLineMaterial, rulerDimMaterial, rulerPreviewMaterial, rulerGuideMaterial, rulerCursor, rulerVertexCursorMaterial, rulerEdgeCursorMaterial, rulerSurfaceCursorMaterial, rulerPointMaterial, rulerEdgeLine, ... }`.
- `picking.js` → `initRulerPicking(app)` → `app.rulerPicking = { pickRulerHitAt, snapRulerPointDetailed, snapRulerPoint, getRulerEdges, expandRulerEdge, findRulerEdge, findRulerBeamTop, makeRulerHeightResult, makeRulerAngleResult, closestPointsOnSegments, rulerLineIntersection }`.
- `draw.js` → `initRulerDraw(app)` → `app.rulerDraw = { drawRulerPendingEdge, clearRulerGraphics, drawRulerPending, drawRulerResult, updateRulerLabels }`.
- `ui.js` → `initRuler(app)` → `app.ruler = { toggleRulerMode, enterRulerMode, exitRulerMode, setRulerTool, setRulerUnit, resetRulerMeasurement, handleRulerClick, updateRulerUI, updateRulerCursor, updateRulerEdgePreview }` and wires HUD/events.

- [ ] **Step 1: Move ruler materials and textures**

Keep exact textures, line materials and resolution updates. Use `app.camera.camera`.

- [ ] **Step 2: Move picking and geometry helpers**

Keep the ruler edge WeakMap, 18/14 px snap thresholds and 34 px edge threshold.

- [ ] **Step 3: Move drawing and UI**

Move DOM label creation, HUD updates and pointer handlers. Keep Escape behavior.

- [ ] **Step 4: Run smoke and commit**

Run: `npm run test:e2e -- tests/smoke.spec.js`

Expected: passes.

```bash
git add src
git commit -m "refactor: extract ruler modules"
```

### Task 11: Extract walk mode

**Files:**
- Create: `src/viewer/walk.js`
- Modify: `src/main.js`
- Test: `tests/smoke.spec.js`

**Interfaces:**
- `walk.js` exports `initWalk(app)` → `app.walk = { enterWalkMode, exitWalkMode, updateWalk, walkLook }` and wires pointer-lock/keys through the UI shortcut module.

- [ ] **Step 1: Move walk functions and handlers**

Keep the saved camera/fog state, bounds and speed values unchanged.

- [ ] **Step 2: Run smoke and commit**

Run: `npm run test:e2e -- tests/smoke.spec.js`

Expected: passes.

```bash
git add src
git commit -m "refactor: extract walk mode"
```

### Task 12: Extract facade

**Files:**
- Create: `src/viewer/facade/profiles.js`, `src/viewer/facade/rows.js`, `src/viewer/facade/panel.js`, `src/viewer/facade/colors.js`, `src/viewer/facade/library.js`, `src/viewer/facade/mode.js`
- Modify: `src/main.js`
- Test: `tests/smoke.spec.js` plus a manual facade smoke on project-a.

**Interfaces:**
- `profiles.js` → `initFacadeProfiles(app)` → `app.facadeProfiles = { prepareFacadeTargets, computeFacadePurlinAxis, facadeRaycast, facadeElementForHit, pickFacadePoint, findFacadeConcreteY, collectFacadeTopSamples, buildFacadePurlinPlane, buildFacadeWallTopProfile, buildFacadePurlinProfile, facadeProfileEnvelope, fitFacadeProfileLine, sharpenFacadePurlinProfile, trimFacadeGableProfile, combineFacadeGableProfiles, adjustFacadeProfilePeak, facadePurlinProfileHeight, facadePurlinPlaneHeight, facadePurlinTopForT, facadePurlinTopAt, facadeTopAt }`.
- `rows.js` → `initFacadeRows(app)` → `app.facadeRows = { buildFacadeRow, rebuildFacadeRows, clearFacadeRows, refreshFacadeSheets }`.
- `panel.js` → `initFacadePanel(app)` → `app.facadePanel = { setFacadePanelOpen, renderFacadeSheetPanel, buildFacadeSheetOutline, clearFacadeSheetOutline, selectFacadeSheet, applyFacadeRowOffset }`.
- `colors.js` → `initFacadeColors(app)` → `app.facadeColors = { setFacadeColorOpen, applyFacadeColor, renderFacadeColorOptions, markFacadeColorOptions, facadeColorLabel, activeFacadeColor }`.
- `library.js` → `initFacadeLibrary(app)` → `app.facadeLibrary = { loadFacadeElements, renderFacadeElements, selectFacadeElement, openFacadeOffset, closeFacadeOffset, applyFacadeOffset, openFacadeLibrary, requestFacadePreview, renderFacadePreview }`.
- `mode.js` → `initFacadeMode(app)` → `app.facade = { enterFacadeMode, exitFacadeMode, handleFacadeClick, updateFacadeCursor, setFacadeOpen, updateFacadeHud, updateFacadeMarkerScale, setFacadeMarker, clearFacadeMarker }`.

- [ ] **Step 1: Move profiles and target preparation**

Keep all thresholds and name regexes exactly as they are; this is a mechanical move. Do not “improve” the math in this task.

- [ ] **Step 2: Move rows/panel/colors**

Keep row params shape, `FACADE_GROUP_LABEL`, disposal and history calls. Do not add new features.

- [ ] **Step 3: Move library preview and mode**

Keep the 3D preview renderer, offset dialog and Alt-click behavior.

- [ ] **Step 4: Run smoke and manual facade test**

Run: `npm run test:e2e -- tests/smoke.spec.js`

Then load project-a, place a row, change offset/color, undo. Expected: behavior matches current app.

- [ ] **Step 5: Commit**

```bash
git add src
git commit -m "refactor: extract facade modules"
```

### Task 13: Extract render loop and finish `main.js`

**Files:**
- Create: `src/viewer/render-loop.js`, `src/ui/help.js`, `src/ui/language.js`, `src/ui/shortcuts.js`, `src/ui/preview.js`
- Modify: `src/main.js`
- Test: `tests/smoke.spec.js`

**Interfaces:**
- `render-loop.js` exports `startRenderLoop(app)`; it owns `animate`, `lastFrameTime`, `elapsedTime`.
- `ui/help.js` exports `initHelp(app)`; `ui/language.js` exports `initLanguage(app)` and `applyLanguage`; `ui/shortcuts.js` exports `initShortcuts(app)`; `ui/preview.js` exports `downloadPreview`.
- `main.js` creates `const app = { state, dom, THREE, events };` and calls `init*` in dependency order: core → scene → camera → materials → batching → elements → selection → beam → ruler → walk → facade → model loader → upload → help → language → shortcuts → preview → render loop. There is no separate `app.js`.

- [ ] **Step 1: Move the remaining UI handlers**

Move help, language menu, global shortcuts, preview download. Keep exact shortcut conditions, including the existing modal guards.

- [ ] **Step 2: Move animate**

Keep frame order, `REDUCED_MOTION`, autoRotate, tween, customOrbit, zoom, clip planes, deco, selection pulse, marker/ruler labels/beam badges.

- [ ] **Step 3: Assert module size**

Run: `npx eslint src` and `Get-ChildItem src -Recurse -Filter *.js | ForEach-Object { "$($_.FullName): $((Get-Content $_).Count)" }`.

Expected: no module over ~800 lines; if one is, split it before committing.

- [ ] **Step 4: Run smoke and commit**

Run: `npm run test:e2e -- tests/smoke.spec.js`

Expected: passes; `index.html` has no inline app JS.

```bash
git add src index.html
git commit -m "refactor: finish module bootstrap and render loop"
```

---

## Phase 3: Performance and correctness

### Task 14: Dispose BatchedMesh resources and verify reload stability

**Files:**
- Modify: `src/viewer/batching.js`, `src/viewer/model-loader.js`
- Test: `tests/reload.spec.js`

**Interfaces:**
- `batching.js` exports `disposeBatches()`; `clearModel` calls it before disposing modelHolder children.

- [ ] **Step 1: Add a failing reload test**

`tests/reload.spec.js` loads the sample OBJ four times and asserts:

```js
const readings = [];
for (let i = 0; i < 4; i++) {
  await page.locator('#fileInput').setInputFiles('library/elements/wandtrapezblech.obj');
  await page.waitForTimeout(1500);
  readings.push(await page.evaluate(() => window.__holzDebug.renderer.info.memory.textures));
}
expect(readings[readings.length - 1]).toBe(readings[1]);
```

- [ ] **Step 2: Run it and confirm it fails with growing textures**

Run: `npx playwright test tests/reload.spec.js`

Expected: FAIL; textures increase by 2 per load.

- [ ] **Step 3: Call `batch.dispose()`**

In `clearModel`, before disposing each `BatchedMesh`:

```js
for (const batch of state.batches) batch.dispose();
state.batches = [];
```

Do not double-dispose geometry/material: `BatchedMesh.dispose()` already handles its geometry and internal textures; remove the batch from the model holder first.

- [ ] **Step 4: Run reload test and smoke**

Run: `npx playwright test tests/reload.spec.js tests/smoke.spec.js`

Expected: PASS; textures stable.

- [ ] **Step 5: Commit**

```bash
git add src tests
git commit -m "perf: dispose batched mesh resources on model clear"
```

### Task 15: Cache heavy view calculations and reduce idle work

**Files:**
- Modify: `src/viewer/selection.js`, `src/viewer/beam.js`, `src/viewer/ruler/*.js`, `src/viewer/facade/mode.js`, `src/viewer/render-loop.js`
- Test: `tests/smoke.spec.js`, `tests/reload.spec.js`

**Interfaces:**
- `selection.js` keeps a `WeakMap<mesh, {key, geometry}>` for coplanar highlights and reuses geometry when the plane key is unchanged.
- `beam.js` caches `EdgesGeometry` per mesh for selection outlines and disposes it on model clear.
- `render-loop.js` tracks `lastViewVersion` and only updates beam badges/ruler labels/marker scale/clip planes when the camera or viewport changed.

- [ ] **Step 1: Add a smoke assertion for hover cache**

Using `?debug`, hover the same facade/ruler face twice and assert the internal `coplanarCache` hit count increases by one (expose a counter only under `?debug`).

- [ ] **Step 2: Implement face-highlight cache**

Cache key: `${mesh.uuid}|${normal.x.toFixed(3)},${normal.y.toFixed(3)},${normal.z.toFixed(3)}|${planeOffset.toFixed(4)}`. Do not cache if the component hit the 3000-triangle cap.

- [ ] **Step 3: Gate per-frame DOM updates**

Use a `viewVersion` incremented by `controls.change`, `pointerup`, resize, selection change, ruler result change and facade marker change. Update badges/labels/marker only when `viewVersion` changed.

- [ ] **Step 4: Run tests and commit**

Run: `npx playwright test tests/smoke.spec.js tests/reload.spec.js`

Expected: PASS.

```bash
git add src
git commit -m "perf: cache heavy view calculations and gate idle updates"
```

---

## Phase 4: Library v3 and migration

### Task 16: Add crypto and IndexedDB modules with unit tests

**Files:**
- Create: `src/security/crypto.js`, `src/security/idb.js`
- Create: `tests/unit/crypto.test.mjs`
- Modify: `package.json` test script

**Interfaces:**
- `crypto.js`:
  `deriveKey(password, config) -> Promise<CryptoKey>`
  `verifyKey(key, config) -> Promise<boolean>`
  `encryptBytes(key, bytes, aad) -> Promise<{ iv: string, data: Uint8Array }>`
  `decryptBytes(key, iv, data, aad) -> Promise<Uint8Array>`
  `encryptJson(key, value, aad)`, `decryptJson(key, iv, data, aad)`
  `randomBytes(length)`, `toBase64(bytes)`, `fromBase64(text)`.
- `idb.js`:
  `openDb()`, `get(store, key)`, `put(store, key, value)`, `deleteKey(store, key)`, `clearStore(store)`.
  `openDb` rejects on failure but does not memoize rejected promise.

- [ ] **Step 1: Write the failing crypto unit test**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deriveKey, encryptJson, decryptJson } from '../../src/security/crypto.js';

test('catalog round-trips', async () => {
  const config = { salt: 'AAAA', iterations: 1000 };
  const key = await deriveKey('pw', config);
  const payload = { projects: [{ name: 'project-b' }] };
  const { iv, data } = await encryptJson(key, payload, 'library-catalog-v3');
  assert.deepEqual(await decryptJson(key, iv, data, 'library-catalog-v3'), payload);
});
```

- [ ] **Step 2: Run it; expect failure**

Run: `node --test tests/unit/crypto.test.mjs`

Expected: FAIL because `src/security/crypto.js` does not exist.

- [ ] **Step 3: Implement the modules**

Keep the existing PBKDF2 parameters and AES-GCM AAD conventions; only make them reusable and testable. Validate base64 decoding and IV length.

- [ ] **Step 4: Run tests and commit**

Run: `npm test`

Expected: PASS.

```bash
git add src/security tests/unit package.json
git commit -m "feat: add reusable library crypto and IndexedDB modules"
```

### Task 17: Add catalog v3, encrypted thumbnails and lock flow

**Files:**
- Create: `src/library/catalog.js`, `src/library/library-ui.js`, `src/library/project-loader.js`, `src/library/cache.js`
- Modify: `src/main.js`, `src/security/idb.js`, `src/ui/i18n.js`, `src/ui/language.js`
- Replace: `library/projects.json` (v3)
- Create: `library/catalog.bin`
- Modify: `library/*/thumb.jpg` → `thumb.jpg.bin` after migration (Task 19)
- Test: `tests/library-lock.spec.js`

**Interfaces:**
- `catalog.js`:
  `loadManifest() -> Promise<ManifestV3>`
  `unlockCatalog(password) -> Promise<{ key, catalog }>`
  `decryptThumbnail(project, thumb) -> Promise<Blob>`
  `lockLibrary(app)`.
- `library-ui.js`:
  `initLibrary(app)`, `openLibrary()`, `setLibraryOpen(open)`, `renderLibrary(projects)`, `showLibraryLock()`, `showLibraryContent()`, `setLibraryLockError(message)`, `setLibraryBusy(busy)`, `unlockLibrary(password, remember)`.
- `project-loader.js`:
  `loadLibraryProject(project, card)` and `decryptLibraryFile(project, meta, blob)`.
- `cache.js`:
  `cacheKey(project, file)`, `getCachedBlob`, `putCachedBlob`, `pruneCache`, `clearCache`.

- [ ] **Step 1: Write the failing lock test**

`tests/library-lock.spec.js` asserts that before unlock:
```js
await page.goto('/');
await expect(page.locator('#libraryLock')).toBeVisible();
await expect(page.locator('.project-card')).toHaveCount(0);
await expect(page.locator('img[src*="thumb"]')).toHaveCount(0);
```
After a test unlock with a fixture, assert cards appear and `projects.json` has no `name`/`thumbnail` fields.

- [ ] **Step 2: Implement v3 manifest/catalog loading**

`projects.json` contains only encryption params + catalog path/iv. Fetch `catalog.bin`, decrypt with AAD `library-catalog-v3`, set `state.libraryProjects`, render. Keep v2 fallback only for migration (if `version !== 3` and `data.projects` exists, use old path and show a migration warning).

- [ ] **Step 3: Implement encrypted thumbnails**

For each visible card, fetch `thumbnail.path`, decrypt with AAD `${project.id}/thumbnail`, create an object URL, set `img.src`, and revoke on lock. Use `loading="lazy"`; decrypt only when the card is near the viewport if there are more than 4 projects.

- [ ] **Step 4: Add Lock button**

Add a small button in the library header with `id="btnLibraryLock"` and `t('libraryLock')`; clicking it calls `lockLibrary(app)`, clears `state.libraryKey`, category, object URLs and remembered key. `applyLanguage` must update its label.

- [ ] **Step 5: Cache and version bump**

Bump `LIBRARY_DB_VERSION` to 2 and recreate the `files`/`keys` stores on upgrade, or call `clearStore('files')` once. Cache key uses `project.version|file.path|iv`. On decrypt failure, delete the cached blob, re-fetch once, then show `t('libraryError')`.

- [ ] **Step 6: Run lock test and smoke**

Run: `npx playwright test tests/library-lock.spec.js tests/smoke.spec.js`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src library tests
git commit -m "feat: encrypt library catalog and thumbnails, add lock flow"
```

### Task 18: Migration and rekey scripts

**Files:**
- Create: `scripts/lib/library-crypto.mjs`, `scripts/migrate-library.mjs`, `scripts/rekey-library.mjs`
- Create: `scripts/fixtures/library/` (test fixture)
- Create: `tests/unit/migrate.test.mjs`
- Modify: `library/projects.json`, `library/*` (via running migration)
- Modify: `.gitignore`

**Interfaces:**
- `migrate-library.mjs` reads `LIBRARY_OLD_PASSWORD`, `LIBRARY_NEW_PASSWORD`, `LIBRARY_ROOT` (default `library`), logs no secrets, writes a backup first and replaces the manifest last.
- `rekey-library.mjs` reads the v3 catalog, decrypts with old key, re-encrypts all files/catalog with new key.
- Both scripts use the same `crypto` primitives as the browser, but Node `webcrypto`.

- [ ] **Step 1: Write the failing migration fixture test**

Create a tiny v2 fixture with one project, one text file, one thumbnail. Run the migration to a temp dir with password `test-password`. Assert:
- `projects.json` has no `name`, `thumbnail`, `files` keys;
- `catalog.bin` decrypts to the original name;
- public temp dir has only opaque `p-*` and `*.bin` names;
- re-running migration is idempotent/refuses to overwrite without `--force`.

- [ ] **Step 2: Implement the migration**

Re-encrypt every `.bin` with new IVs and the same/new key, re-encrypt thumbnails, build catalog, write the manifest last after a backup, remove old `thumb.jpg` and old directories. Path mapping:
- project dir: `p-` + first 8 hex of SHA-256(project.id)
- file basename: `NNN.bin` in file order
- thumbnail: `thumb.jpg.bin`

- [ ] **Step 3: Run the fixture test**

Run: `node --test tests/unit/migrate.test.mjs`

Expected: PASS.

- [ ] **Step 4: Run migration on the real library**

```powershell
$env:LIBRARY_OLD_PASSWORD='<current-password>'
$env:LIBRARY_NEW_PASSWORD='<current-password>'
node scripts/migrate-library.mjs --force
```

Expected: v3 `library/projects.json`, `library/catalog.bin`, opaque dirs; no `thumb.jpg`; app unlocks with the same password and both projects load.

- [ ] **Step 5: Verify HEAD has no plaintext names**

Run:

```powershell
Select-String -Path library\projects.json -Pattern 'project-a|project-b|name|thumbnail|files'
Get-ChildItem library -Recurse | Where-Object { $_.Name -match 'project-a|project-b|thumb\.jpg$' }
```

Expected: no matches. Keep `library/elements/*` as-is (generic).

- [ ] **Step 6: Commit**

```bash
git add scripts library tests .gitignore
git commit -m "feat: migrate library to encrypted v3 catalog and opaque paths"
```

### Task 19: README, CSP verification, CI

**Files:**
- Create: `README.md`
- Create: `.github/workflows/ci.yml`
- Modify: `tests/smoke.spec.js`
- Modify: `eslint.config.js`

**Interfaces:**
- README documents: static serve, HTTPS/localhost requirement, library password handling, migration/rekey, history rewrite warning, no external requests, browser support.
- CI runs `npm ci`, `npm run lint`, `npm test`, `npm run test:e2e`.

- [ ] **Step 1: Add CSP/no-external-request assertions**

In the smoke test:
```js
const external = [];
page.on('request', (req) => {
  const url = new URL(req.url());
  if (url.origin !== 'http://127.0.0.1:8123') external.push(req.url());
});
// after load and model open
expect(external).toEqual([]);
```

Also assert no CSP console errors.

- [ ] **Step 2: Write README**

Include exact commands for local serve, test, vendor build, migration, rekey, and the note that `file://` cannot load the library. Include a security note that the current password was shared in chat and should be rotated.

- [ ] **Step 3: Add CI**

Use `actions/checkout@v4`, `actions/setup-node@v4` with Node 22, `npm ci`, `npx playwright install --with-deps chromium`, then lint/unit/e2e.

- [ ] **Step 4: Run all checks**

Run: `npm run lint && npm test && npm run test:e2e`

Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add README.md .github tests
git commit -m "docs: add setup, security notes and CI"
```

---

## Phase 5: Gated history cleanup

### Task 20: Remove old plaintext assets from git history (do not run without explicit approval)

**Files:**
- Create: `docs/security/history-rewrite.md`
- No code changes.

- [ ] **Step 1: Document the operation**

Document:
- create a backup bundle: `git bundle create ../holzviewer-backup.bundle --all`
- install `git-filter-repo`
- remove `library/*/thumb.jpg`, old `projects.json` history and any old `project-a`/`project-b` paths
- force-push only after the owner confirms
- invalidate all clones/forks; rotate the password anyway.

- [ ] **Step 2: Stop and wait for explicit approval**

Do not run `git filter-repo`, do not force-push. Report the exact commands and the destructive nature.

- [ ] **Step 3: Commit the runbook only**

```bash
git add docs/security/history-rewrite.md
git commit -m "docs: add gated history rewrite runbook"
```

---

## Self-review notes

- The plan keeps auto-rotate untouched as requested.
- Security v3 and module split are separated into phases so a broken refactor is caught before encryption changes.
- The same password is used; the design doc records that this does not rotate the compromised secret.
- The plan does not add facade persistence/export because the spec marks it a non-goal.
- `connect-src blob:` is included because TGA and texture loaders use blob URLs.
- History rewrite is explicitly gated and is not executed by the plan.
