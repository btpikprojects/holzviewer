# Object duplicates and intersections audit (`clash-audit`)

## Intent

Give the viewer two right-rail tools that check the loaded model itself:

- **Дубликаты** finds objects occupying the same place with the same shape
  (wood/OSB/other duplicated members, e.g. a copied post left on top of the
  original) and highlights them.
- **Пересечения** finds objects whose geometry penetrates another object and
  highlights the exact places where their surfaces cross. A minimum tolerance
  (default 1 mm, editable in millimetres) filters negligible overlaps.

The user asked to check **all objects in the Elements panel**, not only timber:
visible `state.elements` entries of every group kind participate.

## Goals

- Two buttons on the right vertical tool rail (`.rail`) after the ruler:
  `#btnDuplicates` (label `Дубликаты · D`) and `#btnIntersections`
  (`Пересечения · I`), with RU/DE/EN labels and titles, disabled until a model
  is loaded, active while their overlay is shown. Keyboard `D` / `I` toggle
  the same modes (ignored while typing or in modal overlays, consistent with
  existing shortcuts).
- **Duplicates**: two visible elements are a duplicate pair when their
  world-space bounding boxes differ by at most 1 mm on every side and their
  unique world vertex sets match within 1 mm. Pairs collapse into groups
  (union-find). Duplicate groups are excluded from the intersection report.
- **Intersections**: triangle-triangle narrow phase for AABB-overlapping
  visible element pairs. Surfaces that only touch/coincide are not reported.
  A pair is reported only when its penetration depth is greater than the
  configured tolerance (`state.auditToleranceMm`, default `1`, range
  `0…500`, step `0.5`). Penetration depth is the largest distance to the other
  element's surface among boundary samples of one element that lie inside the
  other (inside-edge interval midpoints and inside vertices), in metres.
  Fully contained elements (no surface crossing) are detected through their
  inside vertices. For tolerance 0 the depth filter is skipped.
  OSB-on-wood pairs are skipped: OSB elements (the `OSB` group, `Board…`
  names, names containing `OSB`, e.g. `Floor layer T1 OSB 22mm`) are not
  reported against wood elements (non-OSB, non-concrete, non-opening,
  non-service objects). OSB-on-OSB intersections stay; duplicates are not
  affected.
- **Duplicate overlay**: every element in a duplicate group gets a violet
  (`#b46bff`) outline visible through geometry plus a translucent violet tint,
  built from its meshes' world matrices (same approach as selection outline).
- **Intersection overlay**: bright red (`#ff3b30`) screen-space lines
  (`LineSegments2`) along every reported strict intersection segment, plus one
  red point marker at the centroid of each pair's segments; depth test off so
  places are visible through the wood. Touching pairs contribute no geometry.
- **Audit panel** (`#auditPanel`, fixed left under the topbar):
  - appears when either mode is on, closes both modes via its close button;
  - duplicates section: count badge (groups), meta `Групп: X · Объектов: Y`,
    list of groups (`N × name`, group label); row click focuses the camera on
    the group's elements with `focusObjects`;
  - intersections section: count badge (pairs), meta `Пар: N`, tolerance number
    input (`Погрешность, мм`), list sorted by depth descending showing the
    first 200 pairs (`A ↔ B`, group labels, `глубина X мм`); row click focuses
    both elements; note when the list is truncated (`Показаны первые 200 из N`);
  - empty result messages inside each section; toast after each detection run.
- Visibility and lifecycle:
  - hidden elements (eye off) are skipped; changing visibility while a mode is
    active schedules a debounced refresh of active results, overlays and panel;
  - loading another model resets both modes, overlays, panel and cached
    results; cached world triangles are keyed by element identity (`WeakMap`)
    and reused across runs; strict crossing pairs are computed once with their
    depths and the millimetre tolerance only re-filters that cached list;
  - language switching relabels rail buttons, panel headings, empty states,
    tolerance label and row formatting.

## Non-goals

- No persistence of audit results in saved facade projects or localStorage.
- No editing/fixing actions in the panel (only view highlight and camera
  focus).
- No cross-model checks: only the currently loaded model's elements.
- Facade rows, cameras, sidewalks, walk avatar/car are not part of the audit.

## Approaches

1. **Bounding boxes only** – fast but too coarse: real `HlzSys`/`Board` nodes
   can be rotated composites whose AABBs overlap by cubic metres without the
   shapes touching.
2. **Voxel/grid occupancy** – intuitive but resolution-bound and heavy in
   memory for 60–160 m models; highlights look blocky.
3. **Triangle geometry (chosen)** – duplicates by exact-ish vertex/bbox match;
   intersections by AABB sweep + strict triangle-triangle segment test +
   local penetration depth sampling. Scales to the six real library models
   (up to ~9.8k elements / ~255k triangles), produces exact highlight
   geometry and needs no external dependency.

## Architecture

- New pure ES module `src/core/clash-detection.js` (no DOM/three imports):
  - `prepareTriangleSet(triangles: Float32Array) -> PreparedSet` (drops
    degenerate triangles, stores per-triangle AABBs and element AABB);
  - `detectDuplicateGroups(sets, { tolerance }) -> number[][]`;
  - `detectIntersections(sets, { tolerance, exclude }) -> Pair[]` where
    `Pair = { a, b, depth, segments: Float32Array (x0,y0,z0,x1,y1,z1 per
    segment), point: [x,y,z] | null }`.
- New app source part `src/app/94-clash-audit.js` (concatenated between
  `92-facade-rotation.js` and `99-render-loop.js`): collects world triangles
  from visible elements, caches prepared sets in a `WeakMap`, owns the
  `clashAudit` runtime state, overlay groups/materials, detection runs,
  panel rendering and event wiring.
- `src/core/state.js`: `auditDuplicatesOn`, `auditIntersectionsOn`,
  `auditToleranceMm`.
- `src/core/dom.js`, `index.html`: rail buttons and audit panel markup.
- `src/app/80-elements-panel.js`: `syncToolbar` toggles active/aria-pressed for
  the two buttons; `commitModel` enables them; `clearModel` resets audit.
- `src/app/40-elements-history.js`: `updateVisibilitySummary` schedules an
  audit refresh when active; `src/app/85-ui-events.js`: `D`/`I` shortcuts and
  Escape closes the panel first when no other overlay consumed it; `onResize`
  updates the `LineMaterial` resolution.
- `src/app/20-layout-help.js` (`applyLanguage`): labels the two buttons and
  calls `applyClashAuditLanguage()`.
- `src/app/99-render-loop.js`: debug exports for E2E (`toggleDuplicateAudit`,
  `toggleIntersectionAudit`, `getClashAuditSnapshot`).
- `styles/audit.css` imported from `styles/app.css`; `src/ui/i18n.js` strings
  in RU/DE/EN; `README.md` section; `docs/superpowers/plans/2026-12-22-clash-audit.md`.

## Review focus

- Touching-only geometry (shared faces, edges, coplanar panels) must not be
  reported as an intersection; raising tolerance only removes shallower pairs
  and lowering it brings them back.
- Duplicate pairs must be excluded from the intersection list and their
  elements still highlighted by the duplicates tool.
- Hidden elements must disappear from results on refresh; reloading a model
  must clear overlays/panel/listeners state without leaking geometries or
  materials.
- Repeated toggles and repeated tolerance edits must not stack overlay
  objects or duplicate list rows; `LineMaterial.resolution` must follow resize.
- Large accessible model (Essen 22+23+24, 2442 elements) must finish detection
  interactively (target under a few seconds) without freezing the UI past one
  frame, and the panel must stay usable with hundreds of intersections.
