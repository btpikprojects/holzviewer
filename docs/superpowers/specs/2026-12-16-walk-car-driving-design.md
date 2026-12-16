# Walk mode: first-person default and Executive Sedan driving

## Intent

Make walk mode open in first person by default and add a drivable car to walk
mode: the player can walk up to the car, get in, drive around the model with
rotating wheels and a turning steering wheel, switch between cockpit and chase
views, and get out again. The feature is for the existing walk-mode viewer and
should stay lightweight and predictable.

## Goals

- Every entry into walk mode starts in first person (`walkThirdPerson = false`);
  `V` / the HUD view button still toggles first/third person.
- Ship the free CC BY 4.0 **Executive Sedan** by vinish.dev, downloaded from
  `https://models.vinish.dev/realistic-cars/executive-sedan.glb` (3,810,216
  bytes, embedded credit `"Executive Sedan" by vinish.dev
  (https://vinish.dev/free-3d-models/), CC BY 4.0`), copied unmodified to
  `assets/vehicles/executive-sedan.glb`; 107k triangles, separate
  `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`, `Steering_Wheel` nodes and
  full interior.
- Spawn the car in walk mode near the player on collision-free ground inside
  walk bounds; show it only in walk mode; reset to its spawn on walk-mode exit.
- Controls:
  - `E` near the car enters it; `E` inside stops the car and exits beside the
    driver door at the first collision-free spot.
  - Driving: `W` accelerate, `S` brake then reverse, `A`/`D` steer; speed
    capped around 12 m/s forward and 4 m/s reverse with rolling drag.
  - All four wheels roll with signed distance travelled (`speed * dt / 0.345`
    m wheel radius, including left/right mirroring from the model's resting
    wheel rotations); front wheels steer around local Y; `Steering_Wheel`
    turns around its column opposite/with the steering angle.
- Collision: the car is checked against the existing walk collision world
  with three footprint circles along its length (front/middle/rear, radius
  about 1.05 m, height to roof) and bounded by `walkBounds`. A blocked move
  slides on one axis when possible and loses speed. On foot, the parked or
  empty car also blocks the player; while occupied the player is hidden and
  jumping/player movement are suspended.
- Camera:
  - On foot first person stays at eye height at the player; third person stays
    the existing orbit/clearance camera.
  - In the car, first-person view is a cockpit camera from the driver's seat
    near `Steering_Wheel` (model +X is the driver side), looking along the car
    heading with mouse look offset carried as the car turns. Third-person view
    is a chase camera behind/above the car using the existing wall clearance
    helper, locked to the car heading (mouse look is suspended in chase view
    and remains available again in cockpit view). `V` toggles cockpit/chase
    while driving.
- Entering the car keeps the current perspective: first person enters the
  cockpit, third person enters the chase view. Exiting keeps the same
  perspective; the player is placed at the first free spot beside the car
  (driver side first), facing the car's forward direction, with the look yaw
  preserved so the view continues naturally from the car.
- HUD/help: add `E` enter/exit hint near the car/in the HUD in RU/DE/EN; update
  walk help strings in all three locales; initial view button markup says
  first person.

## Non-goals

- No traffic AI, multi-car, damage, engine sounds, gearbox, drifting or
  suspension physics.
- No car editing/persistence in library projects; the car is a walk-mode
  fixture.
- No changes to library save, facade editing or the Mixamo character pipeline.

## Constraints

- Keep changes in `src/app/03-walk-controller.js` (plus a new
  `src/app/04-walk-car.js` part concatenated by `build-app.mjs`), walk-mode
  key handling in `85-ui-events.js`, state fields in `src/core/state.js`, CSS,
  `index.html`, and RU/DE/EN strings in `src/ui/i18n.js`.
- Do not touch `library/` files or saved projects.
- Existing walk collision/facade tests, avatar/animation tests and library
  save tests must stay green.
- Show a local preview with screenshots before deploying.

## Approaches

1. **Arcade kinematic car on the flat walk ground (chosen).** Speed/steering
   scalar state updated in `updateWalk`, analytic wheel/steering rotation,
   three-circle collision queries against the existing `walkCollisionWorld`,
   cockpit + chase cameras. Lightweight, deterministic for Playwright stepping,
   no new dependencies, matches the existing walk controller.
2. **Rigid-body vehicle physics with a physics engine** (cannon-es/rapier,
   wheel colliders, suspension): more realistic but adds dependencies, heavy
   mesh collider generation, harder to test and overkill for an 80 m sidewalk.
3. **Static/scripted car prop:** simplest, but does not satisfy real driving
   with player control and rotating wheels.

For the vehicle model, Executive Sedan was chosen over the same pack's Sport
Sedan / Mid-Engine Supercar and Grab3D's CC0 Sports Car because it is a
realistic executive saloon matching the businessman avatar, has a full
interior for the cockpit view, and names its wheel/steering nodes directly.
Grab3D was rejected as stylized low-detail compared to the sedan.

## Implementation notes (builder's calls)

- Car GLB root faces +Z (front wheels at +Z, steering wheel at +X); car heading
  `carYaw` is the root `rotation.y`, forward vector `(sin yaw, cos yaw)`.
  Player view yaw conversion on entering car: `walkYaw = carYaw + PI`.
- Spawn selection tries collision-free candidate offsets around the initial
  player position outside the model (prefer right/side within the initial
  view), clamps to bounds and falls back to farther candidates.
- Car loading is lazy via `GLTFLoader` on first walk entry; while loading the
  player can walk/jump normally; errors leave walk mode working without the car
  (`state.walkCarError = true`).
- State fields under `state.walkCar*` (loaded/error/x/z/yaw/speed/steer/
  wheelSpin/occupied) for debug/tests; expose `walkCarGroup`, `toggleWalkCar`
  and car helpers in `__holzDebug`.
- New review sheets under `docs/walk-car-check/` (car spawn, cockpit, chase,
  wheels/steering close-up) and README/credits update with the required CC BY
  4.0 line: `"Executive Sedan" by vinish.dev
  (https://vinish.dev/free-3d-models/), CC BY 4.0`.
- Tests: update walk E2E for first-person default; add car E2E covering enter,
  drive forward/steer, wheel + steering wheel rotation, cockpit/chase toggle,
  collision stop against the gable wall, exit placement; unit test asserting
  the car GLB has the four wheel nodes, steering wheel node and copyright
  string.
