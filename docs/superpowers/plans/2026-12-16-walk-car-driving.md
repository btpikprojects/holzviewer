# Walk Mode First-Person Default + Executive Sedan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Walk mode always starts in first person, and a drivable CC BY 4.0 Executive Sedan spawns near the player with enter/exit, arcade driving, rotating wheels, cockpit/chase cameras and collision.

**Architecture:** A new `src/app/04-walk-car.js` source part (concatenated after `03-walk-controller.js` by `scripts/build-app.mjs`, sharing module scope) owns car loading, spawning, footprints, driving physics, wheel/steering animation and car cameras. The existing controller delegates to it from `enterWalkMode`, `exitWalkMode`, `updateWalk`, `updateWalkCamera` and `updateWalkCharacterTransform`; `85-ui-events.js` handles `E`; state lives in `src/core/state.js`; UI strings in `src/ui/i18n.js`.

**Tech Stack:** Three.js `GLTFLoader` (already bundled), vanilla ES modules, Playwright E2E, node:test unit tests, PowerShell build/test commands with the local PATH prefix.

**Spec:** `docs/superpowers/specs/2026-12-16-walk-car-driving-design.md`

## Global Constraints

- Car asset: `assets/vehicles/executive-sedan.glb` copied unmodified from `https://models.vinish.dev/realistic-cars/executive-sedan.glb` (3,810,216 bytes, 107,398 tris, embedded credit `"Executive Sedan" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0`).
- Car heading uses model +Z forward; `forward = (sin(carYaw), cos(carYaw))`; driver side is local +X; wheel radius 0.345 m; wheelbase 2.98 m.
- Scale of car: real metres (do not normalize height like the avatar).
- Keep all UI strings in RU/DE/EN (`src/ui/i18n.js`).
- Do not modify any file under `library/`.
- Walk first person is the default on every `enterWalkMode()`; `V` / `#btnWalkView` still toggles.
- Car error must not break walking: load failure sets `state.walkCarError = true` and leaves walk mode usable.

## Review Focus

- Pressing `E` while already holding movement keys or outside the car radius: must not teleport/enter from far away, and keys must not stick after enter/exit.
- Exiting next to a wall or with the driver side blocked: must try alternate sides and never place the player inside geometry.
- Driving into a wall/facade at speed: must stop or slide on one axis, never tunnel through; bounds must contain the car.
- Switching `V` on foot, in cockpit and in chase: crosshair/class/avatar visibility and camera math must stay consistent; mouse look must not corrupt cockpit heading.
- Loading the 3.8 MB car lazily/failing to load: walking, jumping and existing tests must work before/without the car.

---

### Task 1: Walk mode defaults to first person

**Files:**
- Modify: `src/core/state.js` (`walkThirdPerson: false`)
- Modify: `src/app/03-walk-controller.js` (`enterWalkMode` sets `state.walkThirdPerson = false` and `exitWalkMode` resets it to `false`)
- Modify: `index.html` (initial `#btnWalkView` text/aria to first-person default)
- Test: `tests/walk.spec.js`

**Interfaces:**
- Consumes: existing `state.walkThirdPerson`, `syncWalkViewUi()`, `toggleWalkPerspective()`.
- Produces: default `walkThirdPerson === false` after every `enterWalkMode()`; `body.walk-third-person` absent in first person; `#btnWalkView` shows `walkViewFirst` label.

- [ ] **Step 1: Update failing E2E expectations**

Rewrite the avatar/view test in `tests/walk.spec.js` so immediately after entering walk mode it expects:
`body` not to have class `walk-third-person`, `state.walkThirdPerson === false`, `walkCharacterGroup.visible === false`, crosshair opacity > 0.5, camera horizontal distance from player < 0.15 and eye height 1.4–1.9. Then press `v`, wait, assert third-person class, avatar visible, camera distance > 1.5, crosshair opacity < 0.05; click `#btnWalkView` to return first person. Add an extra step that toggles to third person, exits (`Escape`), re-enters (`f`) and asserts first person is active again.

- [ ] **Step 2: Run the test to confirm failure**

Run: `node node_modules/@playwright/test/cli.js test tests/walk.spec.js -g "renders an animated suited"`
Expected: FAIL because default is currently third person.

- [ ] **Step 3: Implement defaults and reset**

In `src/core/state.js` change `walkThirdPerson: true` to `false`. In `enterWalkMode()` and `exitWalkMode()` set `state.walkThirdPerson = false` before `syncWalkViewUi()`/camera updates. In `index.html` set `#btnWalkView` initial text to `Вид: 1-е лицо` and `aria-pressed="false"`.

- [ ] **Step 4: Run test to confirm pass**

Run: `node node_modules/@playwright/test/cli.js test tests/walk.spec.js`
Expected: all 6 existing tests pass (with the rewritten view expectations).

- [ ] **Step 5: Commit**

```bash
git add src/core/state.js src/app/03-walk-controller.js index.html tests/walk.spec.js
git commit -m "feat: default walk mode to first person"
```

---

### Task 2: Add Executive Sedan asset, credits and asset regression test

**Files:**
- Create: `assets/vehicles/executive-sedan.glb` (copy from `.superpowers/car-candidates/executive-sedan.glb`; source URL above)
- Create: `assets/vehicles/README.md`, `assets/vehicles/LICENSE.txt`
- Modify: `README.md` (one line in walk mode credits)
- Test: `tests/unit/car-asset.test.mjs`

**Interfaces:**
- Produces: GLB at `assets/vehicles/executive-sedan.glb` with root `Body` and child nodes `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`, `Steering_Wheel`; credit line `"Executive Sedan" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0`.

- [ ] **Step 1: Write the failing unit test**

Create `tests/unit/car-asset.test.mjs` reading the GLB JSON chunk. Assert:
- file exists, `asset.copyright` contains `Executive Sedan`, `vinish.dev`, `CC BY 4.0`;
- node names include `Body`, `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`, `Steering_Wheel`;
- front wheel translations have z > 0, rear z < 0; abs(x) ≈ 0.8; y ≈ 0.345;
- `Steering_Wheel` translation x ≈ 0.37 (driver side +X);
- README/LICENSE contain the CC BY 4.0 credit line.

- [ ] **Step 2: Run test to confirm failure**

Run: `node --test tests/unit/car-asset.test.mjs`
Expected: FAIL (asset missing).

- [ ] **Step 3: Add asset and docs**

Copy `.superpowers/car-candidates/executive-sedan.glb` to `assets/vehicles/executive-sedan.glb` (verify 3,810,216 bytes). Write `assets/vehicles/README.md` with source URL, size, triangle count and credit line; write `assets/vehicles/LICENSE.txt` with the CC BY 4.0 notice and credit. Update root `README.md` walk-mode paragraph to mention the car credit and reference `assets/vehicles/README.md`.

- [ ] **Step 4: Run test to confirm pass**

Run: `node --test tests/unit/car-asset.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add assets/vehicles README.md tests/unit/car-asset.test.mjs
git commit -m "feat: add Executive Sedan car asset and credits"
```

---

### Task 3: Car loading, spawn, proximity hint, E enter/exit and parked-car collision

**Files:**
- Create: `src/app/04-walk-car.js`
- Modify: `src/app/03-walk-controller.js` (constants, enter/exit, updateWalk on-foot blocking, avatar visibility)
- Modify: `src/app/85-ui-events.js` (walk-mode `KeyE`)
- Modify: `src/core/state.js` (car fields)
- Modify: `src/core/dom.js` (`walkCarHint`)
- Modify: `index.html` (`#walkCarHint` span in HUD copy)
- Modify: `styles/walk.css` (`.walk-car-hint`)
- Modify: `src/ui/i18n.js` (`walkCarEnter`, `walkCarExit` in RU/DE/EN; add `E` to `walkHelp` in RU/DE/EN)
- Modify: `src/app/99-render-loop.js` (debug exports)
- Test: `tests/walk.spec.js`

**Interfaces:**
- State fields added in `src/core/state.js`: `walkCarLoaded: false`, `walkCarError: false`, `walkCarOccupied: false`, `walkCarX: 0`, `walkCarZ: 0`, `walkCarYaw: 0`, `walkCarSpeed: 0`, `walkCarSteer: 0`, `walkCarWheelSpin: 0`, `walkCarNear: false`.
- `src/app/04-walk-car.js` declarations (module scope, hoisted):
  - `const WALK_CAR_URL = 'assets/vehicles/executive-sedan.glb'`, `WALK_CAR_WHEEL_RADIUS = 0.345`, `WALK_CAR_WHEELBASE = 2.98`, `WALK_CAR_RADIUS = 1.05`, `WALK_CAR_HEIGHT = 1.45`, `WALK_CAR_ENTER_DISTANCE = 3.4`, footprint offsets `[-1.55, 0, 1.55]`.
  - `let walkCarGroup = new THREE.Group()` added to `scene`, hidden by default; `let walkCarModel = null`, wheel refs.
  - `ensureWalkCar()` loads the GLB once with existing `GLTFLoader`, resolves the wheel/steering nodes, sets `state.walkCarLoaded/Error`, applies shadows.
  - `resetWalkCarForWalkMode()` picks a collision-free spawn near `state.walkPlayerX/Z` using candidate offsets with `walkCarCollidesAt(x, z, yaw)` (right/front candidates first), car facing toward the player (`carYaw = state.walkYaw`), sets car state, transform, speed/steer/spin 0, occupied false.
  - `walkCarCollidesAt(x, z, yaw)` checks three footprint circles (`walkCylinderCollides(cx, cz, state.groundY + 0.15, state.groundY + WALK_CAR_HEIGHT, WALK_CAR_RADIUS - WALK_COLLISION_SKIN)`) and bounds `state.walkBounds - 2.6`.
  - `walkCarFootprintOverlapsCircle(x, z, yaw, px, pz, radius)` for on-foot blocking.
  - `walkCarBlocksPlayer(x, z, feetY)` returns false if not loaded/occupied or vertical gap > 1.3; checks player radius `WALK_PLAYER_RADIUS - WALK_COLLISION_SKIN` against footprint.
  - `toggleWalkCar()`: when not occupied, enter only if within `WALK_CAR_ENTER_DISTANCE` of car center and loaded; sets occupied, clears player jump/velocity/keys, sets `walkYaw = carYaw + Math.PI`, `walkPitch = 0`, hides avatar, calls `syncWalkViewUi()`, `updateWalkCamera()`, `updateWalkCarUi()`. When occupied, exits: stop car, try free offsets local `(+1.55, 0), (-1.55, 0), (0, -3.5), (0, 3.5)` rotated by car yaw checking `!walkCollidesAt(x,z,groundY)`, set player position/facing (`carYaw + Math.PI`), feetY ground, grounded, sync UI/camera.
  - `updateWalkCarUi()` toggles `dom.walkCarHint.hidden` and text: occupied → `walkCarExit`; loaded & on foot within enter distance → `walkCarEnter`; otherwise hidden. Updates `state.walkCarNear`.
  - `updateWalkCar(dt)` in this task: when not occupied, decays speed/steer to 0; when occupied, does nothing yet except keep transform; updates car group position `(carX, groundY, carZ)`, rotation.y `carYaw`, visibility `state.walkMode && state.walkCarLoaded`.
- Controller integration:
  - `enterWalkMode()` resets `walkCarOccupied = false`, calls `ensureWalkCar()` and `resetWalkCarForWalkMode()` after colliders/bounds exist, and `updateWalkCarUi()`.
  - `exitWalkMode()` resets occupied/speed/steer, hides `walkCarGroup` and `#walkCarHint`, clears `state.walkKeys`.
  - `updateWalk(delta)` on foot uses `walkBlockedAt(x,z,feetY)` = `walkCollidesAt(...) || walkCarBlocksPlayer(...)` for target axes, step-up validity and `resolveWalkAxis` callbacks; calls `updateWalkCar(dt)` before camera/character transforms; while occupied returns after updating car/camera/transform/mixer (no player movement/gravity/jump).
  - `requestWalkJump()` returns false while occupied. `updateWalkCharacterTransform()` adds `&& !state.walkCarOccupied` to avatar visibility.
  - `85-ui-events.js`: in walk keydown, `KeyE` → preventDefault, if not repeat call `toggleWalkCar()`, return.
- Debug exports add `walkCarGroup, toggleWalkCar, updateWalkCar, ensureWalkCar, walkCarCollidesAt, walkCarBlocksPlayer`.

- [ ] **Step 1: Add state/DOM/i18n scaffolding and failing E2E test**

Add the car state fields, `walkCarHint` DOM element/CSS, RU/DE/EN strings `walkCarEnter: 'E — сесть в машину'` / `'E — einsteigen'` / `'E — enter car'`, `walkCarExit: 'E — выйти из машины'` / `'E — aussteigen'` / `'E — exit car'`, and update `walkHelp` strings to mention `E`. Add tests in `tests/walk.spec.js`:

`test('walk mode spawns the Executive Sedan and E enters/exits it', ...)`:
load gable fixture, enter walk mode, wait `state.walkCarLoaded === true`; assert `walkCarGroup.visible === true`, occupied false, car inside bounds and not colliding (`!__holzDebug.walkCarCollidesAt(carX, carZ, carYaw)`), car meshes > 0, distance car↔player < 10. Add `state.walkKeys.add('KeyW')` before approaching, move player 1.5 m beside car, press `e`; assert `walkCarOccupied === true`, HUD hint text equals `walkCarExit`, avatar hidden, car speed 0, `state.walkKeys.size === 0`. Press `e` again; assert occupied false, player position collision-free (`!walkCollidesAt`), hint updates. Pressing `e` from > 5 m away does nothing.
Exit-blocked case in the same test: place the car with its driver side (`local +X`) 0.2 m from the gable wall (`carYaw = 0`, center at `x = wallX - 1.25`, `z = 0`), occupy it, press `e`; assert the player is placed on a collision-free alternate side (`!walkCollidesAt` and `player.x < wallX - 1.25`), not inside the wall.

`test('walk mode keeps working when the car model fails to load', ...)`:
route `**/assets/vehicles/executive-sedan.glb` to 404, load gable fixture, enter walk mode, wait `state.walkCarError === true`; assert no page errors, walking with `w` moves the player, `Space` jumps and lands, pressing `e` leaves `walkCarOccupied === false`, and `walkCarGroup.visible === false`.

- [ ] **Step 2: Run tests to confirm failure**
Expected: FAIL (`walkCarLoaded` never becomes true).

- [ ] **Step 3: Implement Task 3 car module and integration**

Create `src/app/04-walk-car.js` and wire `enterWalkMode`, `exitWalkMode`, `updateWalk`, `85-ui-events.js`, `99-render-loop.js` as described. Use the car GLB node names `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`, `Steering_Wheel`; do not rescale the model (it is already in metres, bottom at y=0). Store wheel rest rotations with `rotation.reorder('YXZ')` and `baseY` for later tasks. `resetWalkCarForWalkMode()` candidate offsets in player-relative forward/right basis: `(3.0, 1.8)`, `(4.5, -0.8)`, `(3.2, -3.0)`, `(-3.2, 1.8)`, `(5.5, 1.0)`, `(-4.5, 0)`, `(0, -5.0)`, `(0, 5.0)` (first free wins; both `walkCollidesAt` with radius margin and bounds checked via `walkCarCollidesAt` using a temporary `state.walkCarYaw`).

- [ ] **Step 4: Run test to confirm pass**

Run: `node node_modules/@playwright/test/cli.js test tests/walk.spec.js`
Expected: new car test plus all existing tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/app/04-walk-car.js src/app/03-walk-controller.js src/app/85-ui-events.js src/core/state.js src/core/dom.js src/app/99-render-loop.js index.html styles/walk.css src/ui/i18n.js tests/walk.spec.js
git commit -m "feat: spawn Executive Sedan in walk mode with enter and exit"
```

---

### Task 4: Arcade driving, rotating wheels/steering wheel, collisions and cockpit/chase cameras

**Files:**
- Modify: `src/app/04-walk-car.js` (driving physics, wheel animation, camera helper)
- Modify: `src/app/03-walk-controller.js` (`updateWalkCamera` branch, `requestWalkJump` guard, `toggleWalkPerspective` while occupied if needed)
- Test: `tests/walk.spec.js`

**Interfaces:**
- Constants in `04-walk-car.js`: `WALK_CAR_MAX_FORWARD = 12`, `WALK_CAR_MAX_REVERSE = 4`, `WALK_CAR_ACCEL = 6`, `WALK_CAR_BRAKE = 11`, `WALK_CAR_REVERSE_ACCEL = 4.5`, `WALK_CAR_DRAG = 1.4`, `WALK_CAR_MAX_STEER = 0.55`, `WALK_CAR_STEER_RATE = 2.4`, `WALK_CAR_STEER_RETURN = 3.2`, `WALK_CAR_CHASE_DISTANCE = 6.5`, `WALK_CAR_CHASE_HEIGHT = 2.2`, `WALK_CAR_DRIVER_CAMERA = new THREE.Vector3(0.37, 1.08, -0.12)` (tune visually against the model interior; camera must not clip roof/seat).
- `updateWalkCar(dt)` when occupied reads `state.walkKeys`: `W/ArrowUp` accelerate (brake if reversing), `S/ArrowDown` brake when moving forward else reverse; drag decays speed when coasting; clamp speed ranges; steer target `(A/ArrowLeft ? 1 : 0) - (D/ArrowRight ? 1 : 0)` scaled by `WALK_CAR_MAX_STEER / (1 + Math.abs(speed) * 0.045)` with smooth steer rate/auto-return; heading change `deltaYaw = speed / WHEELBASE * Math.tan(steer) * dt`, `carYaw += deltaYaw`, `walkYaw += deltaYaw`; move along forward `(sin(carYaw), cos(carYaw)) * speed * dt`; try full move, else X-only, else Z-only with `walkCarCollidesAt` (blocked → speed = 0); bounds stop → speed = 0. While not occupied decay speed/steer to 0.
- Wheel visuals: `wheelSpin += speed * dt / WALK_CAR_WHEEL_RADIUS`; for wheels `['FL','FR','RL','RR']`, `wheel.rotation.set(sideSign * wheelSpin, baseY + (front ? steer : 0), 0, 'YXZ')` with right side sign `-1` and left `+1` (as documented by vinish.dev); `Steering_Wheel.quaternion = baseQuaternion * rotationZ(-steer * 4)`.
- `updateWalkCarCamera()`:
  - occupied && `!walkThirdPerson` (cockpit): transform `WALK_CAR_DRIVER_CAMERA` by car yaw and add `(carX, groundY, carZ)`; `camera.rotation.set(state.walkPitch, state.walkYaw, 0, 'YXZ')`.
  - occupied && `walkThirdPerson` (chase): target `(carX, groundY + 1.15, carZ)`, desired offset behind car `(-sin(carYaw), 0, -cos(carYaw)) * 6.5 + (0, 2.2, 0)`, use `walkCameraClearance(target, dirNormalized, distance)` for walls, clamp y ≥ groundY+0.5, `camera.lookAt(target)`.
  - `03-walk-controller.js` `updateWalkCamera()` returns `updateWalkCarCamera()` first when occupied; on foot unchanged.
- `toggleWalkCar()` entering sets `walkThirdPerson` unchanged (preserves perspective), exit unchanged. In `toggleWalkPerspective` no extra special case needed once `updateWalkCamera` branches; ensure `syncWalkViewUi()` still toggles crosshair/class.

- [ ] **Step 1: Add failing E2E driving test**

In `tests/walk.spec.js` add:
`test('drives the Executive Sedan with rotating wheels, steering and cockpit/chase views', ...)`:
load gable fixture, enter walk mode, wait car loaded; enter car (teleport player beside car + press `e`). Stepping helper calls `d.updateWalk(1/60)`.
- Cockpit: assert `walkThirdPerson === false`, camera distance to car center < 1.5, camera y near ground+1.08.
- Hold `w` and step 60 frames: assert `walkCarSpeed > 3`, car moved > 1.5 m, `walkCarWheelSpin > 1`, all four `Wheel_*` nodes rotation.x changed, `walkCarOccupied` true.
- Hold `w` + `a` and step 45 frames: assert `walkCarYaw` changed (left turn positive), front wheel (`Wheel_FL`) rotation.y differs from its base by > 0.05 rad and rear wheel (`Wheel_RL`) rotation.y unchanged, `Steering_Wheel` quaternion differs from initial.
- Press `v`: assert `walkThirdPerson === true`, body has `walk-third-person`, camera distance from car > 4; press `v` again returns cockpit. While in cockpit call `__holzDebug.walkLook(150, 0)` and step once: assert camera quaternion changed while `carYaw` did not (mouse look must not steer the car); reset look with `walkLook(-150, 0)`.
- Release keys. Set car near gable wall (`carX = wallX + 8`, `carZ = 0`, `carYaw = -Math.PI/2`, speed 0) and drive `w` for 120 frames: assert car center stays `> wallX + 0.9` and speed ends small/zero (no tunneling).
- Press `e`: assert occupied false, `walkCarSpeed === 0`, player collision-free; press `Space` after exit still jumps (existing behavior).
Return to first person and ensure keys released.

- [ ] **Step 2: Run test to confirm failure**

Run: `node node_modules/@playwright/test/cli.js test tests/walk.spec.js -g "drives the Executive Sedan"`
Expected: FAIL (car speed/wheels/camera not implemented).

- [ ] **Step 3: Implement driving, wheels, collision and camera**

Implement `updateWalkCar`, car transform/wheels/steering animation, camera branch and guards. Tune wheel sign/mirroring and the driver camera against rendered screenshots so wheels roll forward in the driving direction, front wheels visibly steer, steering wheel turns, cockpit view sits inside the car without clipping and shows the road/interior, and chase view frames the whole car.

- [ ] **Step 4: Run test to confirm pass**

Run: `node node_modules/@playwright/test/cli.js test tests/walk.spec.js`
Expected: all tests including the new driving test pass.

- [ ] **Step 5: Commit**

```bash
git add src/app/04-walk-car.js src/app/03-walk-controller.js tests/walk.spec.js
git commit -m "feat: drive the Executive Sedan in walk mode"
```

---

### Task 5: Local preview screenshots, docs, full verification

**Files:**
- Create: `docs/walk-car-check/*.jpg` (spawn/outside, cockpit, chase, steering close-up)
- Modify: `README.md` (walk mode controls/car mention), optionally `assets/characters/README.md` no change
- Test: all existing suites

**Interfaces:**
- Consumes: completed car feature; local server `http://127.0.0.1:8124/` (or start new local preview).
- Produces: review sheets + verified local preview; no deployment until user approves.

- [ ] **Step 1: Build and run full checks**

Run (PATH prefix included):
- `node scripts/build-app.mjs`
- `node --test tests/unit/*.test.mjs`
- `node node_modules/eslint/bin/eslint.js src tests scripts`
- `node node_modules/@playwright/test/cli.js test tests/walk.spec.js`
- `node node_modules/@playwright/test/cli.js test tests/smoke.spec.js tests/reload.spec.js tests/camera.spec.js`
Expected: all pass, ESLint 0 errors.

- [ ] **Step 2: Capture review screenshots in local app**

Using Playwright against local preview (gable fixture), capture: car parked near player (first-person), cockpit view, chase view while driving, wheel/steering close-up (car rotated so front wheels turned), collision/stop maybe. Compose labeled JPEGs under `docs/walk-car-check/` (excluding raw PNGs).

- [ ] **Step 3: Update README walk mode section**

Document default first-person view, `V`, `E` enter/exit, `W/S/A/D` driving, wheel/steering behavior, Executive Sedan CC BY 4.0 credit and `docs/walk-car-check/` sheets.

- [ ] **Step 4: Verify local preview server**

Rebuild, verify `http://127.0.0.1:8124/` serves new build hash plus `assets/vehicles/executive-sedan.glb` and docs images; open browser preview. Do not deploy.

- [ ] **Step 5: Local commit**

```bash
git add docs/walk-car-check README.md docs/superpowers/plans/2026-12-16-walk-car-driving.md docs/superpowers/specs/2026-12-16-walk-car-driving-design.md
git commit -m "docs: add walk car review sheets"
```
