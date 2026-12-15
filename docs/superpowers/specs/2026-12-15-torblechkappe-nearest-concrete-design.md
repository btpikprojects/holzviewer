# Torblechkappe Nearest Concrete Design

## Intent

`Torblechkappe` must stand on the nearest concrete surface under its vertical
Blende board, including upper floors. In the two-storey Essen project the
current concrete list contains only low horizontal elements near the ground,
so nearly every cap lands at the ground-floor concrete level even for boards
on the second floor.

## Goals

- Find the nearest concrete surface below the board/click point.
- Recognize concrete structural layers beyond English/German names, including
  the Lithuanian `SS Grindys` / `Pamatas` layers used by Essen.
- Keep the change scoped to `Torblechkappe`: base rows, wall bottoms, curb
  profiles, other facade tools, and saved projects must not change.
- Keep existing single-storey behavior and tests working; if no concrete is
  found, fall back to the existing lookup/ground level.

## Non-Goals

- Detecting unnamed concrete purely from geometry across all model elements.
- Changing the global `state.facadeConcreteTargets` list.
- Migrating saved projects or changing stored facade rows unless the user runs
  Torblechkappe auto/placement again.

## Approaches Considered

1. **Dedicated concrete search for Torblechkappe (chosen).**  
   Build a separate candidate list for Torblechkappe from existing concrete
   targets plus elements whose names/labels match expanded concrete/floor terms
   (including `grind`, `pamat`, `decke`, `boden`, `slab`, etc.). Add a helper
   that raycasts down from the board point against that list and picks the
   highest/nearest concrete hit below the point. Keeps all other facade tools
   untouched. Tradeoff: unnamed concrete layers still rely on the existing
   fallback.
2. **Geometry-only horizontal surface search.**  
   More general for unnamed models, but hits wooden beams/floors/OSB and can
   place caps on the wrong material.
3. **Broaden the global concrete target list.**  
   Makes upper slabs visible to all facade tools, but can change base-row and
   wall placement and creates wider regression risk.

## Behavior

- `prepareFacadeTargets` computes `state.facadeTorblechConcreteTargets` as the
  union of existing `state.facadeConcreteTargets` and elements matching the
  expanded concrete-layer pattern.
- A Torblechkappe-specific lookup raycasts down from just above the board
  center/click point and returns the nearest concrete surface at or below that
  point. Radial/light probing and the model-top fallback remain, but hits above
  the reference point are ignored for the fallback path.
- If no candidate hit exists, use the existing `findFacadeConcreteY` result
  (which ends at `state.groundY`), preserving current behavior.
- `facadeTorblechParams` uses this lookup for both manual placement and AUTO.

## Testing

- Synthetic two-level concrete test: a board high above two labeled concrete
  slabs must place its cap on the upper slab; a lower board uses the lower
  slab.
- A nearer non-concrete wood surface above the concrete must not be selected.
- Existing Torblechkappe manual, AUTO, single-pitch, rotation, and geometry
  tests stay green.
- Unit/lint/build checks pass.
