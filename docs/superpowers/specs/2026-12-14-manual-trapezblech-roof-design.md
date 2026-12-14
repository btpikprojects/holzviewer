# Trapezblech Dach — Reliable Plane and Manual Roof Mode

## Intent

Make the automatic Trapezblech Dach placement choose the correct roof section at the
Baunatal OSB end, and add a manual roof mode with an explicit plane, width/length/normal
handles, and the same repeatable cut workflow as manual Wandtrapezblech.

## What the Baunatal model shows

- OSB is a separate group of 5,966 vertical boards. It is not in the roof/purlin
  pick targets.
- The roof has long main purlins at `y ≈ 4.5–5.7` and short lower purlins at
  `x ≈ -33`, `z ≈ 20–28`, `y ≈ 3.0–3.6`.
- Clicking a visible OSB board currently falls through to `Dachverband`, `Wand`,
  or the lower short purlins behind it. The resulting plane/angle is not the
  visible roof surface.
- Long purlin clicks produce a correct slope (`≈0.06–0.07`); mixed/lower clicks
  can select the wrong roof section.

## Goals

- Automatic roof placement:
  - when purlin targets exist, only accept a click on a purlin (not OSB, wall,
    roof bracing, or another non-purlin target);
  - fit the roof profile from the purlin section around the clicked points, so
    the lower annex purlins cannot mix with the main roof;
  - keep the existing fallback for models without purlins.
- Manual roof placement:
  - two snapped clicks along the eave define the width;
  - a third snapped click up the slope defines the roof plane and length;
  - live preview while choosing the second/third point;
  - one manual row is one planar roof; a gable is two rows.
- Selected manual roof rows show:
  - width handles at both eave ends;
  - length handles at the eave and ridge/upper edge;
  - one normal-offset handle at the middle, toward/away from the wood;
  - the Cut action, count, and "remove all cuts".
- Repeatable cut planes with plane + intersection-line preview, exactly like
  manual Wandtrapezblech.
- Manual roof rows and their cut planes survive save/restore.

## Non-goals

- Automatic gable/two-slope creation in one manual row.
- Boolean/CSG cuts.
- Changes to roof-derived Wandtrapezblech, Tor auto placement, card colors, or
  base profiles.
- Moving the existing automatic roof card behavior to a different card.

## Approaches

1. **Purlin-only automatic picking + section-local profile (chosen).**
   Reject non-purlin hits when purlins exist; fit purlin samples in a vertical
   band around the clicked purlin row. Manual mode bypasses automatic detection.
   Simple, predictable, keeps the current geometry generator.
2. **Add all OSB top faces to the pick targets.** Helps only where OSB is a
   sloped roof surface. Baunatal's OSB is vertical wall sheathing, so this does
   not fix the fall-through by itself. Rejected as the primary fix.
3. **Manual mode only.** Reliable for the user but leaves the automatic card
   misleading at OSB ends. Rejected as the only fix.

## Automatic roof fix

- `pickFacadeRoofPoint` with purlin targets:
  - depth-test against the first visible model hit (`elementPickTargets()`),
    not a purlin-only ray; this is the only way to stop an OSB panel in front
    of a purlin from being clicked through;
  - accept the hit only when it resolves to a purlin; if the first visible hit
    is OSB, wall, bracing, or another non-purlin, return `null` and show the
    "click a purlin" hint;
  - if the model has fewer than four effective purlin targets, keep the
    existing non-purlin fallback.
- `facadeRoofBeamProfile` and `facadeRoofGlobalProfile`:
  - derive a section height from the clicked purlin hit;
  - accept samples within a ±1.8 m vertical band of that section (validated
    against Baunatal);
  - if fewer than three samples remain, fail with the existing
    `facadeRoofPurlinFailed` hint instead of retrying the unbanded profile or
    producing a lower-annex row.
- `facadeRoofProfileSpan` may still climb beyond the band along the same
  continuous purlin line; the band only selects the section, it does not clip
  the ridge/gable span.
- Add a regression fixture with one main purlin plane, one lower short purlin
  row, and an OSB panel in front of the end; assert the automatic roof uses
  the main plane after clicking purlins, and refuses a click occluded by OSB.

## Manual roof data

`kind: 'roof'`, `manualRoof: true`:

- `origin`: eave-left corner, on the roof plane;
- `axisX`: unit width direction along the eave;
- `axisY`: unit up-slope direction;
- `axisZ`: unit outward roof normal;
- `width`, `length`, `sheetWidth`, `sheetHeight`, `effectiveWidth`, `color`,
  `gable: false`;
- `manualOffset`: signed normal offset from the picked wood surface;
- `cutPlanes: [{ normal, point }]`, same kept-side convention as walls.

`buildFacadeRoof` uses these values directly, scales the base sheet along
`axisY` by `length / sheetHeight`, and appends all `cutPlanes` to each sheet
material and proxy.

## Manual placement flow

1. Manual button on the Trapezblech Dach card.
2. Stage `eave-first`: click the first eave point.
3. Stage `eave-second`: click the second eave point; width axis and a
   translucent eave/plane preview follow the cursor.
4. Stage `slope`: click a point up the slope (ridge purlin, OSB surface, or
   another snapped model point).
   - Flatten the eave to the average Y of the two eave clicks, then build an
     orthonormal basis with `axisX` along the eave, `axisY` up-slope, and
     `axisZ` outward.
   - Project the third point onto the vertical plane perpendicular to the eave
     line, so the ridge stays parallel to the eave.
   - Require a positive slope length and an upward direction; otherwise keep
     the stage and show a hint.
5. Build the row with a default normal offset of 0 and select it; the width,
   length, and offset handles take over.
6. Placement ends after the third click, consistent with manual walls. Press
   the manual button again for the second slope of a gable. Esc cancels the
   current stage; a placed row remains editable.

## Handles

New `facadeRoofHandleGroup`, only for `manualRoof` rows:

- `start` / `end`: along `axisX` at the eave, adjust width and keep the opposite
  eave end fixed;
- `eave` / `ridge`: along `axisY`, adjust length; moving the eave shifts the
  origin and keeps the ridge fixed, moving the ridge changes length only;
- `normal`: at the center along `axisZ`, changes `manualOffset` toward/away
  from the wood.

All drags rebuild through a `replaceFacadeRoofRow` helper, record history, and
keep the row selected. Handles are hidden during cut mode and restored on Esc.

## Cuts

Generalize the existing manual-wall cut engine to "manual rows" (wall or roof):

- `facadeManualRowCutPlanes`, `applyFacadeWallCut`/generic apply, remove-all,
  preview plane + intersection line, count, remove-all UI, continuous cut mode,
  Esc restore.
- Header and expanded-row Cut actions appear for `manualRoof` rows too.
- Preview triangle intersection already works on roof meshes (scaled base
  geometry) because it uses world-space mesh triangles and material clipping
  planes.
- Payload roof branch accepts `manualRoof`, `manualOffset`, and `cutPlanes`;
  legacy roof rows without these fields are unchanged.

## UI

- Trapezblech Dach card gets the same `РУЧНОЙ РЯД` secondary button as
  Wandtrapezblech.
- HUD stages: eave start, eave end, slope length/plane.
- Row header and settings cut button for manual roof rows, with the same
  `× N`, `Убрать все`, and continuous session behavior.
- README and the manual-wall design notes get a roof section.

## Testing

- Unit: payload keeps `manualRoof`, `manualOffset`, and multiple `cutPlanes`;
  legacy roof rows still validate; manual roof cut planes are rejected on
  non-manual rows or left intact according to the chosen validation rule.
- E2E automatic: multi-level purlin fixture with an OSB end; roof placed by
  clicking the main purlin at the end has the main slope, not the lower
  annex slope; clicking only OSB returns no roof and a hint.
- E2E manual: two eave clicks + third slope click creates the expected axes,
  width, length; width/length/normal drags update the row; Esc cancels.
- E2E cuts: apply top/bottom and left/right planes to a manual roof, all
  sheets receive them, preview line visible, remove-all clears, save/restore
  keeps the planes.
- Existing facade suite: no regressions in automatic roofs, manual walls,
  Tor, base, or card colors. The known BSH4/BSH3 baseline failures and the
  base-drag flake remain external.

## Left to the builder

- Exact vertical band for purlin section selection, validated on Baunatal.
- Preview colors/sizes and the exact slope-stage hint wording.
- Whether a manual roof row should default its offset to 0 or the facade
  wall standoff (the proposal is 0, since the plane is already on the wood).
