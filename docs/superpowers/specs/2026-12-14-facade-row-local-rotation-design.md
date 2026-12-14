# Facade Row Local-Axis Rotation

## Intent

Every facade row, including every current element and every element added in
the future, must be rotatable around its own local X, Y, and Z axes. The user
selects a row, switches to a fourth bottom-panel mode, `Поворот`, and can rotate
it either with three 3D rings or with X/Y/Z degree fields inside the existing
`Координаты и размеры` section.

The rotation must be persisted with the saved project and must not change
existing projects until the user applies a rotation.

## Goals

- Add a `Поворот` mode next to `Переместить`, `Длина/ширина`, and `Подрез`.
- In rotation mode show only three 3D rings for local X, Y, and Z; hide the
  existing type-specific, elevation, and cut handles so nothing overlaps.
- Drag a ring to rotate the whole row around that local axis, or enter X/Y/Z
  angles in the expanded coordinates section and apply them.
- Rotation applies to the whole selected row, not to one sheet.
- Rotate around the row's geometric centre.
- One history action per ring drag or numeric apply; undo restores the row.
- Support all current row builders: wall, manual wall, roof, base, Blende,
  Torblechkappe, Torblende, details, corners, and any future builder.
- Works on already saved projects. Rows without rotation data behave exactly
  as before; no implicit migration.
- Cuts, hidden sheets, coordinates, picking, selection outline, and existing
  handles follow the rotated row.

## Non-goals

- Per-sheet rotation.
- Free-form translation or scaling gizmos.
- Rotating imported model elements (OSB, RT, walls, concrete).
- Changing the payload schema version.
- Recomputing or "straightening" old rows on load.

## Findings

- Facade builders already receive `origin`, `axisX`, `axisY`, `axisZ` and build
  geometry in world space. Some builders use world-space model data:
  - manual wall rows use a bottom profile stored as world Y values;
  - automatic walls use `facadeTopAt` and model bounds;
  - roof/base/Blende builders use the row axes directly.
- Baking rotation into `origin`/axes would be simple for roof-like rows but
  would break manual wall profiles and any future builder with world-space
  dependencies.
- Rotating individual meshes would desynchronize handles, coordinates, cuts,
  and picking from `row.params`.
- A row-level rigid transform is the only generic model that works for every
  current and future builder.
- Three.js clipping planes are world-space. Internal clip planes produced by a
  builder must rotate with the row; user cut planes are stored in effective
  world space and must not be rotated twice.
- `Box3.setFromObject(group)` ignores clipping. Wall rows can carry a much
  taller blank sheet than the visible row, and end sheets can be wider than
  their clipped visible part. The pivot and ring radius must come from a
  clipping-aware visible bounds helper, not the raw group box.
- Detail rows are rendered as length groups and do not have the normal
  per-row coordinates section. They need an equivalent rotation block on the
  detail group so "all elements" includes them.

## Approaches

1. **Generic row transform (chosen).** Build the row in its base frame, then
   apply an optional rotation quaternion around the row's base centre at the
   group level. Add a frame adapter for UI/coordinates/cuts and a base-space
   ray helper for editing. Works for every builder and future element;
   requires touching the shared frame consumers.
2. **Bake rotation into `origin` and axes.** Cheap for roof rows, but manual
   wall profiles and future world-dependent builders would be wrong. Rejected.
3. **Rotate meshes only.** Visual rotation without frame consistency; handles,
   coordinates, cuts, and picking would drift. Rejected.

## Data Model

Add an optional `rotation` field to every facade row payload:

```json
"rotation": [qx, qy, qz, qw]
```

- Unit quaternion, normalized on read.
- Missing or `null` means identity. Old saved projects are unchanged.
- The row also stores an optional `rotationPivot: [x, y, z]` when a rotation is
  first applied. It is the base-frame visible centre at that moment (excluding
  stored user cut planes). Keeping it fixed makes resize drags stable and stops
  a rebuilt row from re-centering under the pointer; Move mode translates the
  pivot with the row, and resetting rotation removes it. Rows without it fall
  back to the clipping-aware visible centre.
- The quaternion is relative to the row's base `origin`/axes. The base frame is
  never modified by rotation.
- `createFacadePayload` and snapshot/restore keep the field. Payload
  normalization accepts it on every row branch and rejects malformed values
  (not four finite numbers, zero length).

The runtime row group stores the current base pivot
(`group.userData.facadeRowPivot`) for the frame helpers. It is derived data and
is not serialized.

## Build Pipeline

`buildFacadeAnyRow` becomes the single place that applies rotation:

1. Dispatch to the existing builder exactly as today; the builder produces a
   group in the base frame.
2. Compute the row's visible bounds by clipping every non-hidden sheet's
   triangles against its material clipping planes and taking the union AABB.
   Use the stored `rotationPivot` when present, else that box's centre, as
   `pivot`; keep the base-frame size for the ring radius. If the clipped bounds
   are empty, fall back to the raw group bounds.
3. If the row has a non-identity rotation `Q`:
   - `group.quaternion = Q`.
   - `group.position = pivot - Q * pivot`.
   - This realizes `p' = pivot + Q * (p - pivot)` for every child.
   - Traverse all meshes. For each material's clipping planes:
     - user cut planes (marked `userCut`) stay untouched;
     - internal planes are transformed by `Q` around `pivot`;
     - clone a shared material before changing its plane list and preserve the
       existing `ownsFacadeMaterial` disposal ownership.
4. Store `row.pivot = pivot` on the runtime row.
5. If the selected sheet belongs to this row, rebuild its selection outline.
6. `rebuildFacadeRows` and `replaceFacadeAnyRow` both go through this path.

`facadeWallCutPlanes` marks every plane it creates with `userCut = true` so the
post-build traversal can distinguish stored user cuts from internal trims.

## Frame Adapter

A helper returns the effective frame for a row:

- `baseOrigin`, `baseAxisX/Y/Z` from `row.params`;
- `pivot` from `row.pivot`;
- `quaternion` from `row.params.rotation` (identity if absent);
- `origin = pivot + Q * (baseOrigin - pivot)`;
- `axisX/Y/Z = Q * base axes`;
- `centre = pivot`.

Rows without rotation return the base frame unchanged.

The following consumers use the effective frame or a base-space conversion:

- 3D handle placement: compute base positions as today, then rotate the handle
  position around `pivot` and prepend `Q` to its quaternion.
- Handle drags: convert the pointer ray and snapped points into base space with
  `p' = pivot + Q^-1 * (p - pivot)`. The existing drag math then edits the base
  params exactly as before; the build step re-applies the rotation. This keeps
  manual wall bottom profiles correct.
- Coordinates: world fields show the effective origin; local fields project the
  effective origin on the effective axes. Editing either translates the base
  row by `target - effective origin`, because the rotation pivot is derived
  from the base geometry and moves with the row (the test pins the effective
  origin to the requested world position).
- Elevation up/down: remains a **world-Y** translation, matching the existing
  Move mode. The green arrows stay vertical and only follow the row centre;
  the base origin is translated so the rotated row moves straight up/down.
- Picking and selection outline use the real scene transforms;
  `replaceFacadeAnyRow` re-matches and rebuilds the selected sheet outline
  across the rebuild.
- Sheet length display continues to use the base geometry; rotation does not
  change lengths.

## Rotation Interaction

### Mode

- `state.facadeEditMode` accepts `'rotate'`.
- The bottom panel gains a fourth button `Поворот`.
- In rotate mode:
  - existing base/Blende/wall/roof/elevation handles are hidden;
  - the rotation ring group is visible;
  - the rotation fields are present in the expanded coordinates section.
- In resize mode the existing handles return and rings are hidden.
- In move mode the green elevation pair is shown and rings are hidden.
- In cut mode all rotation handles and fields are hidden.

### 3D rings

- A new `facadeRotationHandleGroup` lives in the scene.
- Three rings, one per local axis, centred at the effective row centre.
- Rings are screen-thin line loops, so their thickness stays visually constant;
  their radius comes from the rotation-invariant base-frame visible size and
  does not pulse while the row turns. They use depth-test-disabled materials
  with high render order, matching the existing handles.
- Standard axis colours: X red, Y green, Z blue. Hover/drag brighten and scale
  the ring.
- Picking samples projected ring points and chooses the nearest ring within a
  screen-space threshold.
- Drag starts on pointer down, uses the ring plane through the centre, and
  applies incremental quaternion deltas around the effective axis. Updates are
  throttled like the other drags (about 40 ms). Pointer-up records one history
  action; Escape cancels and restores the before state.

### Numeric fields

- Add a `Поворот, °` block in `Координаты и размеры` when rotate mode is active
  and the row is the selected row. Other expanded rows keep their normal
  coordinates/size block.
- Detail length groups get an equivalent rotation block in their group
  settings; applying it rotates every row in that group by the same local
  Euler angles around each row's own centre, as one history action.
- Three fields X/Y/Z in degrees, step 1, plus a `Сбросить` action.
- Fields display the current quaternion as intrinsic XYZ Euler angles relative
  to the base frame.
- Changing a field or pressing Enter applies all three Euler angles at once and
  rebuilds the row. One history action.
- Ring drags refresh the displayed Euler values.
- The block includes a short note that rotation is around the row centre.

## Cuts

- Stored user cut planes remain in effective world space.
- When the rotation changes from `Qold` to `Qnew`, rotate every stored cut plane
  by `Qnew * Qold^-1` around the current pivot before rebuilding, so cuts stay
  attached to the row.
- Internal clip planes generated during the build are rotated by the current
  `Q` as described in the build pipeline.
- Applying a new cut to a rotated row stores the picked world plane as-is.
- Removing cuts keeps working; removed planes are deleted as today.

## History and State

New state:

- `facadeRotationDrag`
- `facadeRotationHoverAxis`
- rotation ring group/handles

History uses the existing pattern: capture `beforeParams`, preview updates
without history, restore `beforeParams`, then `recordHistoryAction` to apply the
final params. Numeric field applies use `commitFacadeRowParams`.

## UI and i18n

- New labels in ru/de/en:
  - mode `Поворот` / `Drehen` / `Rotate`;
  - rotation title, X/Y/Z labels, reset, hint, and mode tooltip.
- The four-button panel must keep the existing glass style, bottom alignment,
  and max-width behaviour.
- The mode title remains `Ряд N`.

## Future-Element Contract

Record this in README and keep it in this design:

- Every facade row builder must build in the row's base frame and must not bake
  the rotation into its own geometry.
- Rotation is applied once by `buildFacadeAnyRow` after any builder returns.
- Any builder-generated clipping plane that should not follow the row must be
  marked `userCut`; otherwise it is rotated with the row.
- Any UI that computes positions from `row.params.origin/axes` must use the
  effective frame helper or the base-space ray conversion.
- Any new row kind must accept the optional `rotation` payload field through
  the shared row normalization.

Following these rules gives every future facade element local-axis rotation,
saved-project persistence, rings, and numeric fields without per-element code.

## Testing

Unit:

- payload round-trip preserves a quaternion;
- missing rotation is accepted and produces no field;
- malformed rotation (wrong length, NaN, zero length) is rejected;
- old payload without rotation is unchanged.

E2E:

- rotate a roof trapezblech row through X/Y/Z fields; axes, origin, and geometry
  change; fields show the applied angles;
- drag each ring; row rotates, rings follow, one undo restores the before state;
- rotation survives snapshot and restore;
- rotation works on a Blende/cap row, a detail group (fields rotate every row
  in the group), and a manual wall row with a stepped bottom profile;
- the pivot and ring radius follow the clipped visible row, not the blank
  clipped-away geometry;
- existing Move/Resize handles still work after rotation, including two
  pointer updates at the same target (pivot must not drift), and the rebuilt
  group keeps its quaternion;
- Move mode still translates a rotated row along world Y;
- coordinates fields follow rotation and can move the row back;
- apply a cut, rotate the row, verify the cut plane rotates with it, the panel
  sheet length still matches the visible geometry, and moving the cut row
  translates the stored cut plane;
- ring radius does not change across a rotation;
- old saved project without rotation loads byte-for-byte equivalent params;
- rotation mode hides all other handles; resize/move hide rings.

## Risks

- Three.js clipping planes are world-space; the internal-plane rotation and
  user-cut distinction is the riskiest part and needs focused tests.
- Euler display near gimbal lock can jump; the implementation should clamp the
  middle angle when applying fields and document the limitation.
- Ring dragging on very large/small rows needs a stable screen-space radius.
- Base-space ray conversion for snapping must use the same pivot as the build
  transform; otherwise handles drift.
