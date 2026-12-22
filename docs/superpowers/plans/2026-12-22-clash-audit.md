# Object Duplicates & Intersections Audit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add two right-rail tools that detect and highlight duplicate objects and intersecting objects in the loaded model, with a millimetre tolerance for intersections.

**Architecture:** Pure geometry module `src/core/clash-detection.js` handles duplicate grouping and triangle intersection/depth maths. New source part `src/app/94-clash-audit.js` collects visible element triangles from `state.elements`, caches them in a `WeakMap`, owns audit overlays/panel/events and calls the pure module. UI lives in `index.html` + `styles/audit.css` + i18n keys; state flags in `src/core/state.js`; toolbar/lifecycle hooks in existing app parts.

**Tech Stack:** Vanilla ES modules, three.js `LineSegments2`/`LineMaterial` (already bundled), node:test unit tests, Playwright E2E, PowerShell commands.

**Spec:** `docs/superpowers/specs/2026-12-22-clash-audit-design.md`

## Global Constraints

- Audit covers all visible objects in the Elements panel (`state.elements`), not only timber.
- Duplicate tolerance fixed at 1 mm (`0.001` m); intersection tolerance default 1 mm (`state.auditToleranceMm = 1`, range `0…500`, step `0.5`), filter `depth > tolerance` in metres; tolerance 0 skips depth filtering.
- Duplicate pairs are excluded from intersections.
- UI strings in RU/DE/EN (`src/ui/i18n.js`); labels/titles: `Дубликаты · D` / `Пересечения · I` (DE `Duplikate · D` / `Überschneidungen · I`, EN `Duplicates · D` / `Intersections · I`).
- Overlay colours: duplicates `#b46bff`, intersections `#ff3b30`.
- Do not modify anything under `library/`.
- Do not commit real library passwords or tokens.

## Review Focus

- Touching-only boxes (shared face/edge) produce zero intersection pairs; tolerance filters only shallow pairs and restores them when lowered.
- Duplicate elements highlighted in violet stay out of the red intersection list.
- Hide/show and model reload refresh or clear overlays/panel without duplicated rows or leaked overlay children.
- Hundreds of intersections keep the panel usable (list capped at 200 rows with a note) and rows focus the camera.
- Large model detection stays interactive and repeated toggles/tolerance edits do not stack overlays.

---

### Task 1: Pure geometry module + unit tests

**Files:**
- Create: `src/core/clash-detection.js`
- Test: `tests/unit/clash-detection.test.mjs`

**Interfaces:**
- `prepareTriangleSet(triangles: Float32Array) -> PreparedSet` (drops degenerate triangles; `min`, `max` number[3]; used by both detectors).
- `detectDuplicateGroups(sets: PreparedSet[], { tolerance = 0.001 } = {}) -> number[][]` (groups of indices, size ≥ 2).
- `detectIntersections(sets: PreparedSet[], { tolerance = 0.001, exclude = new Set() } = {}) -> Array<{ a, b, depth, segments: Float32Array, point: number[] | null }>` where `exclude` contains pair keys `a * sets.length + b` with `a < b`.
- `boxTriangles(cx, cy, cz, sx, sy, sz) -> Float32Array` test helper lives in the test file only.

- [ ] **Step 1: Write failing unit tests** for: identical boxes → one duplicate group; 0.5 mm shifted/rotated copy within 1 mm tolerance → duplicate; boxes 3 mm apart → no duplicate; crossing perpendicular boxes → one pair, `depth >= 0.01`, `segments.length > 0`, `point` near crossing; touching face-to-face boxes → no intersection; overlapping boxes with 1.5 mm penetration → reported at `tolerance: 0.001`, filtered at `tolerance: 0.002`; small box fully inside big box → reported through containment point; excluded duplicate pair key suppressed; tolerance `0` returns all strict crossings.
- [ ] **Step 2: Run `node --test tests/unit/clash-detection.test.mjs`** → fails (module missing).
- [ ] **Step 3: Implement `src/core/clash-detection.js`**:
  - AABB sweep for both detectors.
  - Duplicates: bbox match ≤ tolerance → deduped sorted world vertex lists compared component-wise ≤ tolerance → union-find groups.
  - Intersections: triangle AABB filter → strict non-coplanar triangle-triangle segment (intersection of plane-clipped intervals along `nA × nB`, positive length > 1e-6) → containment fallback (inside vertex via parity ray, distance to surface > tolerance) → depth sampling (inside-edge intervals via parity + point-triangle distance, inside vertices) → filter `depth > tolerance` unless tolerance ≤ 0.
- [ ] **Step 4: Run `node --test tests/unit/clash-detection.test.mjs` and `npm test`** → all pass.
- [ ] **Step 5: Commit** `feat: add triangle duplicate and intersection detection module`.

### Task 2: Rail buttons, audit panel, styles, i18n

**Files:**
- Modify: `index.html` (two `.tool` buttons after `#btnRuler`, `<aside class="audit-panel" id="auditPanel" hidden>` markup)
- Create: `styles/audit.css`; modify `styles/app.css` (`@import "./audit.css";`)
- Modify: `src/core/dom.js` (refs for buttons/panel/inputs/lists), `src/core/state.js` (`auditDuplicatesOn: false`, `auditIntersectionsOn: false`, `auditToleranceMm: 1`)
- Modify: `src/ui/i18n.js` (RU/DE/EN keys: rail tool labels/titles, panel title, sections, meta, empty, tolerance label/hint, note, toast found/none)

**Interfaces:**
- DOM ids: `#btnDuplicates`, `#btnIntersections`, `#auditPanel`, `#btnAuditClose`, `#auditDuplicatesSection`, `#auditDuplicatesCount`, `#auditDuplicatesMeta`, `#auditDuplicatesList`, `#auditIntersectionsSection`, `#auditIntersectionsCount`, `#auditIntersectionsMeta`, `#auditToleranceInput`, `#auditIntersectionsList`, `#auditIntersectionsNote`.
- `dom` keys mirror ids in camelCase (`btnDuplicates`, `auditPanel`, `auditToleranceInput`, …).

- [ ] **Step 1:** Add markup (icons: overlapping squares for duplicates, overlapping circles for intersections), styles (dark glass panel left under topbar, z-index below modals, scroll list, active/hover rows, responsive ≤720px), dom refs and state flags.
- [ ] **Step 2:** Add i18n strings; run `node --test tests/unit/site-brand.test.mjs` and ensure i18n keys exist in all three languages (`auditTitle`, `auditDuplicatesTitle`, `auditIntersectionsTitle`, `toolDuplicates`, `toolIntersections`, …).
- [ ] **Step 3: Commit** `feat: add clash audit rail buttons, panel markup and styles`.

### Task 3: App runtime — detection, overlays, panel, lifecycle

**Files:**
- Create: `src/app/94-clash-audit.js`
- Modify: `src/app/00-core-scene.js` (import pure module + create overlay groups/materials)
- Modify: `src/app/80-elements-panel.js` (`syncToolbar` active/aria-pressed, `commitModel` enable buttons, `clearModel` reset audit, `onResize` line material resolution)
- Modify: `src/app/40-elements-history.js` (`updateVisibilitySummary` schedules refresh)
- Modify: `src/app/85-ui-events.js` (`D`/`I` shortcuts, Escape closes panel)
- Modify: `src/app/20-layout-help.js` (`applyLanguage` labels + `applyClashAuditLanguage()`)
- Modify: `src/app/99-render-loop.js` (debug exports `toggleDuplicateAudit`, `toggleIntersectionAudit`, `setAuditToleranceMm`, `getClashAuditSnapshot`)

**Interfaces produced by `94-clash-audit.js`:**
- `toggleDuplicateAudit()`, `toggleIntersectionAudit()`, `setAuditToleranceMm(mm)`, `resetClashAudit()`, `scheduleClashAuditRefresh()`, `applyClashAuditLanguage()`, `updateClashAuditLineResolution()`, `getClashAuditSnapshot()`.
- Overlay groups `clashDuplicateOverlay`, `clashIntersectionLines`, `clashIntersectionPoints` added to `scene`.
- Snapshot shape: `{ duplicatesOn, intersectionsOn, toleranceMm, duplicateGroups: string[][], intersectionCount, intersectionPairs: [{ a, b, depthMm }], segmentCount }`.

- [ ] **Step 1:** Implement triangle collection (visible `state.elements`, mesh world matrices, skip degenerate) with `WeakMap` cache and pure detection calls.
- [ ] **Step 2:** Implement overlay builders/clearers: violet outline+tint per duplicate element; `LineSegments2` segments + `Points` centroid markers; `LineMaterial.resolution` update; render orders; no leaks on repeated build.
- [ ] **Step 3:** Implement panel rendering (rows, counts, truncation note, tolerance input change re-run, row click `focusObjects`, close clears both modes, empty messages, toast feedback).
- [ ] **Step 4:** Wire buttons, visibility refresh (debounced), model reset, `syncToolbar`, language switch, resize, keyboard shortcuts and debug exports.
- [ ] **Step 5:** Run `npm run build && npm run lint && npm test` → build/test pass; lint clean (also remove the duplicate `sidewalkBlockedBy` key in `99-render-loop.js`).
- [ ] **Step 6: Commit** `feat: add duplicate and intersection audit overlays and panel`.

### Task 4: E2E fixture + Playwright test

**Files:**
- Create: `tests/fixtures/clash/audit.obj`, `tests/fixtures/clash/audit.mtl`
- Create: `tests/clash-audit.spec.js`

Fixture object groups (`o` + `usemtl Wood`): `DupA`+`DupB` identical boxes at same place; `BeamA` (long X) + `BeamB` (vertical Z) crossing by 5 cm; `TouchA`+`TouchB` sharing a face; `Loose` separate box.

- [ ] **Step 1:** Write test: load fixture via `#fileInput`, wait `body.has-model`, click `#btnDuplicates` → `#auditPanel` visible, duplicates count `1`, meta objects `2`, row text `2 ×`, button has `active` + `aria-pressed=true`, debug snapshot reports one group; click again → panel hidden, overlay empty.
- [ ] **Step 2:** Click `#btnIntersections` → intersections count `1`, row contains `BeamA` and `BeamB` and depth in mm, `segmentCount > 0`, snapshot intersectionCount 1; set `#auditToleranceInput` to `100` and dispatch change → count `0`, overlay lines/points empty; set to `1` → count `1`; click row → camera target moves near crossing (assert `controls.target` within box bounds); click `#btnAuditClose` → both modes off and overlays cleared.
- [ ] **Step 3:** Hide `DupB` through the Elements panel eye (or `__holzDebug.state` visibility) → active refresh reports 0 duplicates; reload fixture → snapshot clean and no stale rows.
- [ ] **Step 4:** Run `npx playwright test tests/clash-audit.spec.js` → pass. Commit `test: cover duplicate and intersection audit tools`.

### Task 5: Real library verification, README, docs

**Files:**
- Modify: `README.md` (short "Audit" section describing buttons, tolerance, scope, shortcuts)
- Modify: `docs/superpowers/specs/2026-12-22-clash-audit-design.md` only if behavior differs during implementation.

- [ ] **Step 1:** Headless verification against decrypted real library model `Essen 22 +23 +24` (`LIBRARY_PASSWORD`): time detection from button click to overlay/panel ready (target < 5 s), assert duplicate pair `HlzSys 7/0 Brd:1` + `HlzSys 8/0 Brd:1` in RT 1-1, intersections > 0 at 1 mm, screenshot overlay for visual check, check no console errors.
- [ ] **Step 2:** Run `npm run build`, `npm run lint`, `npm test`, `npx playwright test tests/clash-audit.spec.js tests/smoke.spec.js`; confirm clean tree after build (`git checkout -- src/main.js styles/app.bundle.css vendor/three-bundle.js` only if build output matches HEAD + changes committed with generated files).
- [ ] **Step 3:** Commit docs/README (`docs: describe object duplicate and intersection audit`), push `main` to `origin` (direct push approved by user), report results.
