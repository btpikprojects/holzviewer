# Base profile manual extension — design

## Intent

The user places the `Sockelprofil Giebelwand Standard` on a garage gable curb. The
profile must sit on the curb with no visible gap, default to RAL 7016, and its
length must be adjustable after placement by dragging the row end in 3D. After
the drag a Blender-style floating panel shows the signed extension in millimetres
and the resulting length.

## Context

- Base rows already repeat in 4.5 m pieces with a 210 mm overlap and cut the last
  piece at the run end.
- The Buseck project has two wall rows on the gable at `x ≈ 72.515` and no base
  row. The target run is the side curb with top `1.61`, from its rear edge
  `z ≈ -8.82` to the front Blende plane `z ≈ -1.0`. Below `z ≈ -1` another curb
  continues at `0.61`.
- The profile's lowest point is the outer drip edge. The back plate and the main
  lip stay about 44 mm above a flat curb, producing the wedge-shaped gap in the
  screenshot. The user wants the row placed 34 mm lower than the current
  placement, which closes the gap visually.

## Amendment — curb points and arrows on the edge

The base picker now accepts points on the concrete curb as well as the wood.
When the clicks are on the curb, the row axis comes from the clicked points and
the back plane is found from the wall behind the curb (or from a wood click);
both points are projected onto that plane so the profile stays flush to the
wood. The builder then samples the curb below the wall line as before.

The two arrow handles sit on the row's end faces: the cone base touches the end
cut, the tip points outward, and the handle height is the profile level at that
end. This keeps them visually attached to the element instead of floating in
front of the lip.

Base points and arrow drags now snap to the real mesh vertices and edges of the
wood, curb and concrete (not just triangle diagonals). While placing, the same
ruler cursor shows on concrete: cyan for a vertex, yellow for an edge, grey for
a surface. While dragging an arrow, a nearby vertex/edge pulls the row end to
its position along the run and shows the same cursor; otherwise the drag
continues freely on the wall plane. This is the indicator and the magnetism the
user asked for.

When both clicks are on concrete, the wall search from the curb midpoint is
limited to 0.9 m and checks both directions along the normal, taking the nearest
wood wall. A rear-wall curb point therefore no longer projects across the
building onto the opposite (front) wall.

## Amendment — two-sided arrows, any-time access

The first version put one handle on the row end and kept the start fixed. The
user then asked for both ends to be adjustable at any time and for smaller
arrow handles, because the front end stopped at the post instead of the outer
beam and the rear end stopped short of the curb edge.

- Both ends now have a small orange arrow. Dragging an arrow moves that end;
  the opposite end stays fixed. The start drag moves the row origin and the
  length together; the end drag only changes the length.
- The arrows are visible whenever the base row is selected (placed or picked),
  including outside facade mode. A hit within 18 screen pixels starts the drag.
- Step snapping is non-blocking when dragging outward past a step. The front
  end can therefore pass the curb step and reach the outer beam; dragging back
  toward the step still snaps.
- No automatic beam/curb-edge detection is done; the two arrows are the manual
  way to reach the outer beam and the rear curb edge.


## Goals

- Drag either end of a selected base row along its wall plane. The opposite end
  stays fixed; the minimum length is 0.5 m.
- Rebuild the row live during the drag: 4.5 m pieces, 210 mm overlap, last piece
  cut, bottom profile resampled against the curb.
- Soft-snap the dragged end to the nearest curb level step within 12 cm. On
  Buseck this is the front curb edge at `z ≈ -1.0`, which is also the front
  Blende plane. No dependency on an explicit Blende object is required.
- After release show a compact floating panel (Blender-style) with:
  - signed extension in millimetres (`+` extends, `-` shortens);
  - the resulting row length;
  - live re-apply while the number changes.
  Enter or a click outside commits, Esc restores the pre-drag length.
- Record one history entry for the whole drag + panel edit.
- Apply a default seat offset of `-34 mm` from the sampled curb top to this
  element. Store it as `seatOffset` in the element manifest so other base
  elements can use a different value.
- Default the base row colour to the element colour (`#383e42`, RAL 7016). The
  per-row colour control remains available.

## Non-goals

- Automatically detecting the outer beam or curb edge. The two arrows are the
  manual way to reach them.
- Changing the saved library data, wall rows or roof rows.
- Flattening the profile's lip. The user explicitly chose the 34 mm lower
  placement instead.

## Approaches

1. **Drag handles + Blender popover (chosen).** Small orange arrows at both row
   ends; pointer drag along the wall plane; live rebuild; numeric panel after
   release. Direct manipulation plus exact numeric correction.
2. **Numeric field only.** Rejected because the user asked to drag in 3D.
3. **Click a new end point.** Rejected because it is not a drag and has no
   post-operation adjust panel.
4. **Flatten the lip.** Rejected by the user in favour of placing the row 34 mm
   lower.

## Behaviour details

### Handle and drag

- Both ends of the selected base row have a small orange arrow (a cone about
  50 mm wide and 140 mm long). The start arrow points outward along `-axisX`,
  the end arrow along `+axisX`. They are rendered above the profile and are
  visible whenever the base row is selected, including outside facade mode.
- On pointer down, a handle within 18 screen pixels starts the drag before the
  camera orbit and the normal facade click.
- The drag ray is intersected with the row's wall plane and projected on the
  row's `axisX`. Dragging an end moves that end; the opposite end stays fixed.
  The start drag moves the row origin and length together; the end drag changes
  only the length. The length is clamped to at least 0.5 m.
- The row is rebuilt live with a throttled update (about 15–20 Hz or after a
  2 mm change). Only the base row group is replaced; roof/wall rows are not
  rebuilt.
- Pointer move/up handlers in `85-ui-events.js` check the base-drag flag before
  starting orbit or handling a facade click.

### Bottom profile and snap

- The bottom profile is resampled from the moving row origin over the new
  length; a probe of about 0.5 m is used for end-step detection.
- If a curb step lies within 12 cm of the proposed end, the end snaps to the
  step's refined `t`, except when dragging outward past that step. This lets
  the front end pass the curb step and reach the outer beam. The segment split
  at the step remains vertical.
- The profile stored on the row is the curb profile (without the seat offset).
  The builder applies `seatOffset` to each segment's level.

### Seat offset and colour

- Element manifest: `"seatOffset": -0.034` on
  `sockelprofil-giebelwand-standard`.
- `buildFacadeBase` places each segment at `curb level + seatOffset`. The stored
  row `bottomY` is the minimum placed level, so saved rows rebuild identically.
- `createFacadeBase` uses `state.facadeElement?.color` for the row colour, which
  is RAL 7016 for this element. The material reads the row colour as today.
- The row panel keeps showing the element name and hides the offset field.

### Adjust panel

- New floating panel `#facadeBaseAdjust`, bottom centre above the facade HUD,
  compact dark Blender-like styling. Fields: signed extension (mm, editable) and resulting length (mm).
- Opening happens on pointer up after a drag. Editing the extension applies the
  new length live.
- Enter or a click outside commits. Esc restores the pre-drag parameters.
- Commit records one history action: restore the pre-drag row, then apply the
  final row inside `recordHistoryAction`.
- The panel closes when the row is deleted, the facade mode exits, or another
  facade element is selected.

## Edge cases

- Dragging past the sampled probe extends the profile on demand (resample a
  larger range).
- Extending across a curb level change splits the run; the pieces follow the new
  level.
- Shrinking below 0.5 m is clamped.
- Multiple base rows: only the selected row shows the handle.
- Saved base rows from before this change rebuild with the element's
  `seatOffset`; their stored colour is kept.

## Testing

- Update the existing base Playwright test for the 34 mm seat offset
  (`0.466 / 0.966` in the two-level fixture) and keep the flush/cut assertions.
- Add a Playwright test that places the fixture row, selects it, drags the end
  handle, asserts the length and piece count, asserts the adjust panel and
  signed delta, edits the delta, and checks Esc restores the previous length.
- Keep the payload unit tests.
- Capture a fixture close-up to confirm the profile lip visually meets the curb.

## Risks

- Pointer conflicts with OrbitControls: explicitly intercept the drag before the
  orbit press logic.
- Repeated profile sampling and mesh rebuilds: cache the probe profile and
  throttle.
- The 34 mm lower placement intersects the concrete curb by design; depth
  testing hides the lower part and closes the visible gap. This is the user's
  chosen result.
