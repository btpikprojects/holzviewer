# Facade Positions, Universal Elevation Handles, and Roof Width

## Intent

Remove the 49-sheet roof limit without touching saved projects, let every facade
row/detail move up and down with handles (including Torblechkappe), and expose
world and local numeric coordinates for the selected facade row.

## Findings

- The 49-sheet limit is the manual roof width clamp `50 m`
  (`setFacadeRoofGeometry`, and the eave start clamp). 50 / 1.035 = 49 sheets.
  Saved payloads have no maximum width.
- Torblechkappe is `kind:'blende'` with `strip`/`cap`; the Blende handle set
  deliberately excludes it, so it has no handles.
- World-origin/basis data already exists on every facade row
  (`origin`, `axisX`, `axisY`, `axisZ`); no new persisted coordinate fields are
  needed.

## Goals

- Raise the editable roof limit to 500 m (about 483 sheets), with no payload or
  saved-project migration. Existing rows stay exactly as saved.
- Add a universal up/down handle pair for every selected facade row/detail:
  wall, roof, base, Blende, BSH, Torblechkappe, Torblende, Detail, corner, etc.
  It moves the whole row vertically in world Y.
- Add a coordinates section to every facade row:
  - world X/Y/Z in metres (absolute model/world position);
  - local X/Y/Z in millimetres along that row's own `axisX`/`axisY`/`axisZ`,
    relative to the model bounds centre;
  - edits move the whole row and are one history action.
- Add a bottom action panel for the selected facade row with three modes:
  - `Переместить` — only the universal up/down arrows;
  - `Длина/ширина` — the existing type-specific resize handles, plus numeric
    length/width fields;
  - `Подрез` — the repeatable cut session for the selected row.
  Only one mode's arrows are visible, so the new arrows never overlap the old
  handles.
- Cuts become available on every facade row (wall, roof, base, Blende, cap,
  detail, corner), not only manual rows. `cutPlanes` is accepted on every
  payload row branch; saved rows without it are unchanged.
- The facade panel shows the clipped sheet length rather than the pre-cut
  dimension. The visible extent is computed from the sheet geometry after all
  clipping planes, along the sheet's own length axis (local Y for walls and
  roofs, local X for base/Blende/cap). Removing cuts rebuilds the row and
  restores the original length.
- Numeric edits and handles must preserve the saved project unless the user
  applies an edit.

## Non-goals

- Moving imported model elements (OSB, RT, walls, concrete).
- Independent per-sheet movement.
- Changing row rotation or length from the coordinate fields.
- Changing the payload schema for saved rows.

## Decisions

- Roof edit limit: 500 m for width and slope length; the eave-start drag clamp
  uses the same constant.
- One universal `facadeElevationHandleGroup` rather than duplicating a Y pair
  inside every type-specific handle group. Two green arrows at the row bbox
  centre; both drag vertically.
- The elevation drag projects the pointer onto a vertical plane through the row
  centre; fallback is screen-Y delta at the current camera scale.
- A generic `replaceFacadeAnyRow` chooses `buildFacadeRoof`, `buildFacadeBase`,
  `buildFacadeCap`, `buildFacadeBlende`, or `buildFacadeRow` exactly like
  `rebuildFacadeRows`.
- Vertical movement shifts `origin`, `bottomProfile`, `bottomY`, and
  `curbBottomY` where present, so wall/base rows keep their seated shape.
- World fields use metres with 3 decimals. Local fields use millimetres along
  the row axes, with the model bounds centre as reference. Changing either set
  moves the row by the resulting world delta.
- Numeric length/width edits clamp to 500 m, recompute the sheet count for
  non-stretched rows, and are one history action like coordinate edits.
- The mode defaults to `Длина/ширина`, so saved projects behave exactly as
  before until the user explicitly picks `Переместить` or `Подрез`.
- The row header keeps its Cut shortcut only for manual wall/roof rows to avoid
  changing the header layout; every other row cuts from the bottom panel or its
  expanded settings.
- Coordinates apply only when a facade sheet/row is selected. Torblechkappe and
  every other facade row share the same panel.

## Approaches

1. **Universal elevation pair + per-row coordinate section + generic builder
   dispatch (chosen).** One code path covers all row types, including future
   elements. It trades a slightly larger generic helper for no duplicated drag
   logic.
2. **Add up/down arrows inside every existing handle group.** Matches current
   visuals but duplicates projection/drag code per type; Torblechkappe and
   details would still need special cases. Rejected.
3. **Numeric fields only.** Solves positions but not the requested arrows.
   Rejected.

## Testing

- Roof width 60 m builds >49 sheets, survives payload round-trip, and the saved
  width is unchanged.
- Torblechkappe row selected -> universal elevation handles visible; dragging
  either changes `origin.y` and all cap sheets move.
- A wall top cut reduces the `L = ...` value in the facade panel; a roof slope
  cut reduces the roof sheet length; removing cuts restores the original `L`.
- A wall row elevation drag shifts `origin.y` and `bottomProfile.y` together.
- Coordinates: world fields move a roof/base row to exact X/Y/Z; local fields
  move along `axisX`/`axisY`/`axisZ` by millimetres; history undo restores.
- Saved-project compatibility: loading a row with width >50 and old origins
  produces the same params; no implicit edits.
