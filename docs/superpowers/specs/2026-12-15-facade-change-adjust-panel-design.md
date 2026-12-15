# Facade Change Adjust Panel and Smaller Rotation Rings

## Intent

After a facade handle drag (Move, Length/width, or Rotate), show one floating
"change" panel where the user can refine the amount just applied: move further
up/down, lengthen/change the edited dimension, or rotate further around the same
local axis. Also make the three rotation rings five times smaller.

## Goals

- Generalize the existing base-row adjust panel into one shared change panel.
- Show the panel after a drag only when the drag actually changed the row.
- Display and edit the delta in practical units:
  - Move: `Перемещение`, mm, positive = up, measured in world Y.
  - Resize: the dimension changed by the drag (`Длина`, `Ширина`, `Высота`,
    or `Отступ`), mm; positive = larger dimension/offset.
  - Rotate: `Поворот`, degrees, around the same local axis as the drag.
- The panel edits are computed from the row state **before the drag**, so the
  initial value equals the drag result and changing it replaces the drag with
  the edited value (not an extra stacked change).
- History: the drag plus panel edits form one Undo action. Enter, Close, or a
  click outside commits; Esc restores the state before the drag and removes the
  pending history entry. Ctrl+Z while the panel is open also cancels it.
- Keep the existing base-row panel behavior and DOM ids
  (`#facadeBaseAdjust`, `#facadeBaseAdjustDelta`) so existing workflows/tests
  keep working.
- Numeric fields in the coordinates/rotation blocks remain direct editors and
  do not open this panel.
- Rotation ring radius becomes one fifth of the current value; line-loop
  thickness stays constant.

## Non-Goals

- Numeric-field edits opening the change panel.
- Editing more than the parameter changed by the drag.
- Per-sheet adjustments.
- Changing history behavior outside facade row drags.

## Finding

The app already has `openFacadeBaseAdjust`: after dragging a base length handle
it opens a bottom-centre panel with a millimetre delta, live updates, Enter /
outside-click commit, and Esc cancel. Other drags (`wall`, `roof`, `Blende`,
`elevation`, `rotation`) record history immediately and show no refinement
window.

## Approach

Keep the existing panel element and CSS classes, but rename the runtime
mechanism to a generic `facadeChangeAdjust` state:

```
{
  rowIndex,
  beforeParams,
  value,
  apply(value),          // builds row params from beforeParams, replaces row
  historyEntry,          // the undo entry recorded by finish, if any
  metaLabelKey, metaUnitKey,
  metaValue(row),        // current dimension/axis shown in the footer
}
```

Drag finish handlers record the existing one-step history action as today,
then call `openFacadeChangeAdjust(...)` with a per-action `apply` closure when a
real change exists. Live input edits call `apply(value)` without adding history;
the recorded entry still has the pre-drag state, so one Undo reverts the whole
drag+edit. Cancel restores `beforeParams` and removes that history entry.
Commit keeps the entry; if the edited value returns the row to `beforeParams`,
the entry is removed. The global undo handler cancels an open panel first.

### Action descriptors

- Elevation/Move: delta from base origin Y difference; apply shifts
  `beforeParams` by `(0, mm/1000, 0)`; footer shows current effective Y in mm.
- Rotation ring: axis/pivot/quaternion captured at drag start; initial value
  is the drag's total angle; apply composes `Qdelta * Qbefore`, rotates stored
  cuts around the pivot, and sets/removes `rotationPivot` for identity; footer
  shows the axis (X/Y/Z).
- Manual wall length (start/end): length delta; end keeps start fixed, start
  keeps end fixed, preserving bottom-profile slope.
- Manual wall height (top/bottom): manual-height delta; bottom keeps top fixed
  and shifts the bottom profile.
- Manual wall normal offset: offset delta along base axis Z.
- Roof width (start/end): width delta; start moves origin along X, end fixes
  start.
- Roof length (eave/ridge): length delta; eave moves origin along slope,
  ridge fixes eave.
- Roof normal offset: offset delta along normal and `manualOffset`.
- Blende/cap height (top/bottom): height delta; bottom moves bottomY, top fixes
  bottom.
- Base length (start/end): existing base adjust behavior, end keeps start,
  start keeps end and rebuilds the bottom profile.
- All apply closures preserve the row's rotation/pivot. Helpers that move the
  row origin translate stored cuts by the row rotation of that origin delta;
  normal-offset helpers leave world cuts in place to match their drag setters.

## UI

- Keep `#facadeBaseAdjust` markup; set title to `Изменение ряда` (or an
  action-specific label), dynamic field label/unit, and footer current-value
  label/value.
- Update the panel background/blur to the same glass style as the mode panel
  while keeping the accent border/input highlight.
- Input step 1; live `input` events; Enter/Close/outside pointerdown commit;
  Esc cancels; Ctrl+Z cancels while open.
- If a new drag/action starts while a change panel is open, the global
  pointerdown capture commits the old panel first.

## Rotation ring size

In `updateFacadeRotationHandles`, change the radius formula from
`clamp(max(size) * 0.4, 0.4, 3.5)` to one fifth:
`clamp(max(size) * 0.08, 0.08, 0.7)`. Keep line-loop rings so thickness stays
screen-constant. Update the ring test to assert the reduced radius and
stability across rotation.

## Testing

- Existing base adjust tests continue to pass with one Undo and Esc cancel.
- Move drag opens the panel with the drag delta in mm; editing moves the row
  relative to the pre-drag position; Enter commits one Undo; Esc restores.
- Resize drag (roof width/length and wall length/height) opens the panel with
  the changed dimension; editing updates the row; Undo returns to pre-drag.
- Rotation ring drag opens the panel in degrees; editing changes the rotation
  around the same axis and follows cuts; Undo restores; Esc restores.
- A zero/unchanged drag does not open the panel and adds no history.
- Panel is visible after drag, not after numeric field edits.
- Ring radius is about one fifth of the previous formula and stable while
  rotating.
- Full facade suite remains green except the known BSH4 baseline.
