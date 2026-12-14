# Manual Wandtrapezblech — Single Offset Handle and Repeatable Cut Planes

## Intent

Simplify the manual wall row's wall-distance control to one handle, and replace
the single planar cut with a repeatable cut workflow: pick a model face, preview
the plane and the line where the sheets will be cut, choose the side that stays,
and add another cut immediately. Cuts can trim height (top/bottom) or width
(left/right, including a sloped side).

## Goals

- One normal-distance handle at the row midpoint. Dragging it moves the row
  toward or away from the wall along `axisZ`; no inward/outward pair.
- The Cut button always starts a new cut; applying one cut does not remove the
  ability to add another.
- Any number of cut planes accumulate on a manual row. Each plane clips every
  sheet in the row; the kept side is the positive side of its stored normal.
- Plane orientation is free. Horizontal/sloped model faces trim height;
  vertical/sloped side faces trim width, including side slopes.
- While choosing the plane, show a translucent plane preview and a line preview
  on the remaining sheets where the new plane intersects them.
- After a cut is applied, stay in cut mode for the same row so the next plane can
  be picked immediately. Esc returns to the row's normal editing state.
- Cut planes survive facade save/restore.

## Non-goals

- Boolean/CSG mesh cutting or cap generation.
- Four fixed direction buttons; planes are still picked from model faces.
- Cuts on non-manual rows.
- Changing the roof-derived Wandtrapezblech mode, Tor auto placement, or the
  existing manual height/bottom-line behavior.

## Approaches

1. **Extend the existing Three.js clipping-plane pipeline (chosen).** Store an
   array of planes, append all of them to every sheet material, and compute the
   preview line from triangle/plane intersections. Real-time, supports arbitrary
   angles, keeps history and persistence simple.
2. **Boolean mesh trimming.** Produces real cut edges but is expensive and
   fragile for corrugated sheets, and complicates undo and re-rendering.
3. **Shader fragment mask.** Fast visual clipping but weak preview/selection
   semantics and no real geometry edge. Rejected.

## Data

- `cutPlanes: [{ normal: [x,y,z], point: [x,y,z] }, ...]` on manual row params.
  The normal points to the kept side.
- Legacy `cutPlane: { normal, point }` remains readable and is treated as a
  one-element list. New saves write `cutPlanes` only.
- Payload validation normalizes every plane with the existing
  `normalizeCutPlane` rules and accepts an empty array. The UI has no cut limit.
- Applying a plane appends it unless an equivalent plane (same normal direction
  and coplanar point within tolerance) already exists.
- "Remove all cuts" deletes the whole list in one history action.

## Build and clipping

`facadeWallCutPlanes(params)` returns the normalized plane array. `buildFacadeRow`
pushes all of them into each sheet material's `clippingPlanes`, after the existing
end/bottom/top planes. Proxies use the same list so picking matches the visible
geometry.

## Preview

- `pickFacadeCutPlaneAt` continues to return `{ point, normal }` from a model
  face.
- On pointer move in cut stage `plane`, update a preview group:
  - a translucent quad centered on the hit point, oriented by the face normal,
    sized to the row's diagonal so it covers the sheets;
  - a bright `LineSegments` intersection of the pending plane with each visible
    sheet's triangles.
- Intersection segments are clipped by the sheet's existing clipping planes, so
  the preview only shows where material still exists after earlier cuts.
- Preview updates are throttled with the existing facade hover cadence. Clear
  the preview on pointer leave, Esc, starting a different row, and after the
  plane's side is chosen.

## Cut workflow

1. Cut button in the expanded manual row panel → cut stage `plane`.
2. Hover a model face: plane + line preview.
3. Click a face: lock the plane; stage `side`; keep the preview visible.
4. Click the model on the side that stays: store `normal = face normal *
   sign(distance to clicked point)` and append the plane.
5. Rebuild the row, stay in cut mode on the same row, reset to stage `plane`, and
   show the new cut count. Repeat from step 2.
6. Esc leaves cut mode and restores the row's handles and panel. A separate
   "Remove all cuts" action clears the list.

## UI

- Manual row header: a compact `Подрез` button is visible even when the row is
  collapsed. A newly placed manual row is expanded automatically.
- Expanded row settings: blue `Подрез` button always adds a cut. When cuts
  exist, show `× N` and a compact `Убрать все` action. No toggle-to-remove
  behavior.
- HUD: `Укажите плоскость подреза` in stage `plane`, `Кликните сторону, которая
  остаётся` in stage `side`. Meta hint mentions that top/bottom faces trim height
  and side faces trim width, and Esc finishes.
- README and the manual-mode design notes are updated to describe repeatable
  cuts.

## Testing

- Unit: legacy `cutPlane` migrates to one plane; `cutPlanes` round-trips; invalid
  planes are rejected; empty list is valid.
- E2E: apply a height cut and a width cut in one cut session; assert
  `cutPlanes.length === 2`, each sheet material receives both planes, and the
  preview line/plane are visible before applying.
- E2E: keep cutting after apply (stage returns to `plane`), remove all cuts, and
  confirm the sheets' clipping plane count returns to its pre-cut value.
- E2E: save/restore a row with two cut planes and verify both survive.
- Handle test: one normal handle, drag both directions.
- Existing non-manual cut/Tor/color behavior stays unchanged.

## Left to the builder

- Exact preview colors, opacity, line thickness, and quad padding.
- Whether to show a small normal arrow on the plane after the side is chosen.
- Final CSS for the count and the "Remove all" action.
