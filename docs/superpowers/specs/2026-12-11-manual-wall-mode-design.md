# Manual Wandtrapezblech Mode — Design

## Intent

Add a second Wandtrapezblech placement mode: draw a wall row between two snapped
points at arbitrary heights, choose the row height, then edit the finished row
with length/normal handles and a single planar cut.

## Goals

- Two clicked points define the **bottom line** of the row; the chosen height is
  measured vertically upward and the top stays parallel to the bottom.
- Live line + translucent wall preview while choosing the second point.
- After the second point, live height preview; click or type millimetres to
  confirm.
- All placement and handle points snap to model vertices/edges.
- Selected manual rows show handles: extend/trim both ends and move toward/away
  from the wall.
- Selected manual rows expose a Cut action: pick a model plane, then pick the
  side that remains.
- New fields survive facade save/restore.

## Non-goals

- Changing the existing roof-derived Wandtrapezblech mode.
- Handles or cuts on non-manual wall rows.
- Multiple independent cuts per row (one active cut plane; a new cut replaces it).

## Decisions

- `manualWall: true`, `manualHeight` (m), `bottomProfile` (absolute Y at t=0 and
  t=length), `cutPlane: { normal:[x,y,z], point:[x,y,z] }` (normal points at the
  kept side).
- New mode starts from a secondary button on the Wandtrapezblech card. The card
  body keeps the existing mode.
- Manual rows use the same wall standoff as normal wall rows; the normal handle
  changes that distance.
- Cut clipping uses Three.js clipping planes; the kept side is the positive side
  of the stored normal.
- Manual height is session state until the row is placed; the row stores the
  final value. No new localStorage setting.
- Preview is a lightweight transparent strip + bottom/top lines + seam ticks,
  not a full sheet build.

## Data / geometry

Two points `p0`, `p1`; `axisX` is horizontal `p1 - p0`; `axisZ` is the horizontal
first-hit normal. `origin = p0 + axisZ * FACADE_WALL_STANDOFF`, `origin.y =
min(p0.y, p1.y)`. `bottomProfile` is `[{t:0,y:p0.y},{t:L,y:p1.y}]`.
`manualHeight = h`; top profile is `[{t:0,y:p0.y+h},{t:L,y:p1.y+h}]`.

`buildFacadeRow` bypasses roof/purlin top detection when `params.manualWall` is
true and `manualHeight` is finite; it uses the manual top profile in the existing
`purlinContext.profile` path. Bottom segments and clipping continue to use the
existing machinery.

## Handles

New `facadeWallHandleGroup` with left/right arrows along `axisX` at the row ends,
two separated arrows along `±axisZ` on the row, and top/bottom arrows for row
height. Only manual rows. Dragging projects the snapped model point onto the
relevant axis. Left/right edits recompute `origin`, `length`, `count`,
`bottomProfile`, and keep the original bottom line slope; normal edits move the
row along `axisZ` only. The top height arrow changes `manualHeight` upward; the
bottom arrow shifts the bottom line and adjusts `manualHeight` so the top edge
stays fixed.

## Cut

A Cut button appears in the selected manual row's panel. Clicking it enters a
two-stage canvas mode:
1. Click a model face → plane point + normal.
2. Click the side to keep → sign of the plane normal.

The row is rebuilt with the cut plane appended to every sheet's clipping planes.
A second click stage uses the hit's signed distance from the plane. The cut
plane is serialized with the row. A "Remove cut" action clears it.

## UI

- Card secondary button: `РУЧНОЙ РЯД` / `Manual row` / `Manuell`.
- HUD stages: start, end, height, cut plane, cut side.
- Compact height panel with a millimetre input, shown only during height choice.
- Existing panel styling for the Cut button.
