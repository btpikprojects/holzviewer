# Torblechkappe Nearest Concrete Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Place every Torblechkappe on the nearest concrete surface below its Blende board, including upper floors, without changing any other facade tool or saved project.

**Architecture:** `prepareFacadeTargets` builds a separate `state.facadeTorblechConcreteTargets` list from the existing concrete targets plus elements whose name/group label matches an expanded concrete/floor pattern. A Torblechkappe-only lookup raycasts down against that list from the board click point or center, ignoring surfaces above the point, and falls back to the existing `findFacadeConcreteY` when nothing matches. `facadeTorblechParams` calls the new lookup for both manual placement and AUTO.

**Tech Stack:** Vanilla ES modules (`src/app/*.js` concatenated by `scripts/build-app.mjs`), three.js raycasting, Playwright browser tests, Node test runner, ESLint.

**Spec:** `docs/superpowers/specs/2026-12-15-torblechkappe-nearest-concrete-design.md`

## Global Constraints

- `state.facadeConcreteTargets` and every other global facade target list keep their current contents and behavior; base rows, wall bottoms, curb profiles, Detail/Torblende, and roof tools must not change.
- Saved projects are not migrated; stored facade rows change only when the user places or runs Torblechkappe AUTO again.
- When no candidate concrete is found, behavior must equal today's: `findFacadeConcreteY(point)` (ending at `state.groundY`).
- Node is available only after `$env:Path = "C:\Program Files\Common Files\Adobe\Creative Cloud Libraries\libs;$env:Path"` (Node `v22.23.5`); use `node`, never `npm`/`npx`.
- Build with `node scripts/build-app.mjs` after any `src/app` change and commit the regenerated `src/main.js` and `index.html` hash with it.
- Playwright needs a static server on port 8123 (`node node_modules/http-server/bin/http-server . -p 8123 -c-1`); run it in a background shell before browser tests.
- Playwright runs the UI in English: `Torblechkappe`, `Move`, etc.
- Known baseline failure allowed in the full facade suite: `BSH4 row height handles snap to wood edges`. Everything else must pass.

## Review Focus

- A board whose click point is far above the second-floor slab must use that slab, not the ground floor (Task 2 click test).
- A non-concrete surface (wood footplate) directly under the board and closer than the slab must be ignored (Task 2 click test).
- A concrete surface above the reference point must never be selected; a point below the upper slab resolves to the lower slab (Task 2 direct helper assertion).
- A Lithuanian floor label (`SS Grindys …`) must enter only the Torblech list, never the global concrete list (Task 1 test).
- A model with no concrete at all keeps the old ground-level fallback (existing test `Torblechkappe sits behind a vertical Blende on the concrete`, run green in Task 2).

---

### Task 1: Torblechkappe concrete candidate list

**Files:**
- Modify: `src/app/90-facade-rows.js:128-161` (`prepareFacadeTargets`)
- Test: `tests/facade.spec.js` (insert after the `Torblechkappe sits behind a vertical Blende on the concrete` test, which ends at line 2721)

**Interfaces:**
- Consumes: `state.elements`, `state.facadeConcreteTargets`, element shape `{ object, name, group: { label } }`.
- Produces: `state.facadeTorblechConcreteTargets: Element[]` — existing concrete targets plus expanded floor/slab matches, deduplicated and rebuilt on every `prepareFacadeTargets()` call.

- [ ] **Step 1: Write the failing test**

Add to `tests/facade.spec.js`:

```js
test('Torblechkappe concrete targets include upper-floor slab labels', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);

  const info = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const addSlab = (name, label, topY, sizeX = 4, sizeZ = 2) => {
      const mesh = new d.THREE.Mesh(
        new d.THREE.BoxGeometry(sizeX, 0.2, sizeZ),
        new d.THREE.MeshStandardMaterial({ color: 0x9a9a9a }),
      );
      mesh.position.set(0.275, topY - 0.1, -0.9);
      mesh.updateWorldMatrix(true, true);
      d.modelHolder.add(mesh);
      const element = { object: mesh, name, group: { label } };
      d.state.elements.push(element);
      return element;
    };
    const german = addSlab('Betonplatte EG', 'Betonplatte', 0.2);
    const lithuanian = addSlab('HlzSys 1/0', 'SS Grindys - PAMATAS OG (1 A) PS13', 1.2);
    const wood = addSlab('Holzriegel', 'Holz', 1.3, 0.55, 2);
    d.prepareFacadeTargets();
    d.prepareFacadeTargets();
    return {
      germanConcrete: d.state.facadeConcreteTargets.includes(german),
      lithuanianConcrete: d.state.facadeConcreteTargets.includes(lithuanian),
      woodConcrete: d.state.facadeConcreteTargets.includes(wood),
      germanTorblech: d.state.facadeTorblechConcreteTargets.includes(german),
      lithuanianTorblech: d.state.facadeTorblechConcreteTargets.includes(lithuanian),
      woodTorblech: d.state.facadeTorblechConcreteTargets.includes(wood),
      torblechCount: d.state.facadeTorblechConcreteTargets.length,
      torblechUnique: new Set(d.state.facadeTorblechConcreteTargets).size,
    };
  });

  expect(info.germanConcrete).toBe(true);
  expect(info.lithuanianConcrete).toBe(false);
  expect(info.woodConcrete).toBe(false);
  expect(info.germanTorblech).toBe(true);
  expect(info.lithuanianTorblech).toBe(true);
  expect(info.woodTorblech).toBe(false);
  expect(info.torblechCount).toBe(info.torblechUnique);
});
```

- [ ] **Step 2: Run the test and verify it fails**

Start the server in a background shell, then run:

```
.\node_modules\.bin\playwright.cmd test tests/facade.spec.js -g "Torblechkappe concrete targets include upper-floor slab labels"
```

Expected: FAIL — `d.state.facadeTorblechConcreteTargets` is undefined (TypeError reading `length`/`includes`).

- [ ] **Step 3: Implement the list in `prepareFacadeTargets`**

In `src/app/90-facade-rows.js`, next to the existing `concretePattern` in `prepareFacadeTargets`, add:

```js
const torblechConcretePattern = /beton|concrete|platte|plate|floor|decke|boden|slab|grind|pamat|estrich|fundament/i;
```

After the existing `if (!knownConcrete) { ... }` block and before the `if (!knownWalls)` block, add:

```js
const concreteSet = new Set(state.facadeConcreteTargets);
state.facadeTorblechConcreteTargets = state.elements.filter((element) =>
  concreteSet.has(element)
  || torblechConcretePattern.test(element.group?.label || '')
  || torblechConcretePattern.test(element.name));
```

Then add `...state.facadeTorblechConcreteTargets` to the `for (const element of [ ... ])` loop that calls `element.object?.updateWorldMatrix(true, true)`.

- [ ] **Step 4: Build and run the test again**

```
node scripts/build-app.mjs
.\node_modules\.bin\playwright.cmd test tests/facade.spec.js -g "Torblechkappe concrete targets include upper-floor slab labels"
```

Expected: PASS.

- [ ] **Step 5: Lint and commit**

```
node node_modules/eslint/bin/eslint.js src tests scripts
node --test tests/unit/*.test.mjs
git add src/app/90-facade-rows.js src/main.js index.html tests/facade.spec.js
git commit -m "feat: add Torblechkappe concrete candidate list"
```

Expected: ESLint 0 errors; unit tests pass.

---

### Task 2: Nearest concrete lookup and Torblechkappe placement

**Files:**
- Modify: `src/app/90-facade-rows.js` (insert after `findFacadeConcreteY`, line 786-788)
- Modify: `src/app/91-facade-mode.js:7413` (`facadeTorblechParams`)
- Modify: `src/app/99-render-loop.js:7` (debug export)
- Test: `tests/facade.spec.js` (insert after the Task 1 test)
- Modify: `README.md:83` (one sentence in the facade paragraph)

**Interfaces:**
- Consumes: `state.facadeTorblechConcreteTargets`, `facadeRaycast(origin, direction, elements)`, `facadeModelBounds()`, `findFacadeConcreteY(point)`.
- Produces: `facadeTorblechConcreteHitY(point: THREE.Vector3): number | null` and `findFacadeTorblechConcreteY(point: THREE.Vector3): number`, exported on `window.__holzDebug` as `findFacadeTorblechConcreteY`.

- [ ] **Step 1: Write the failing test**

Add to `tests/facade.spec.js`:

```js
test('Torblechkappe stands on the nearest concrete below the board', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnLibraryClose')?.click();
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1500);
  const card = page.locator('.facade-card').filter({ hasText: 'Torblechkappe' });
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeTorblechMode === true,
    null,
    { timeout: 15000 },
  );

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const addSlab = (name, label, topY, sizeX = 4, sizeZ = 2) => {
      const mesh = new d.THREE.Mesh(
        new d.THREE.BoxGeometry(sizeX, 0.2, sizeZ),
        new d.THREE.MeshStandardMaterial({ color: 0x9a9a9a }),
      );
      mesh.position.set(0.275, topY - 0.1, -0.9);
      mesh.updateWorldMatrix(true, true);
      d.modelHolder.add(mesh);
      const element = { object: mesh, name, group: { label } };
      d.state.elements.push(element);
      return element;
    };
    addSlab('Betonplatte EG', 'Betonplatte', 0.2);
    const upper = addSlab('HlzSys 1/0', 'SS Grindys - PAMATAS OG (1 A) PS13', 1.2);
    addSlab('Holzriegel', 'Holz', 1.4, 0.55, 2);
    d.prepareFacadeTargets();

    const board = (d.state.facadeDetailTargets || []).find((element) => {
      const box = new d.THREE.Box3().setFromObject(element.object);
      const size = box.getSize(new d.THREE.Vector3());
      return Math.abs(size.x - 0.55) < 0.03
        && Math.abs(size.z - 0.08) < 0.03
        && size.y > 2.5;
    });
    if (!board) return { error: 'no board' };
    const box = new d.THREE.Box3().setFromObject(board.object);
    const center = box.getCenter(new d.THREE.Vector3());
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.camera.position.set(center.x, center.y, box.max.z + 5);
    d.controls.target.set(center.x, center.y, box.max.z);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const point = new d.THREE.Vector3(center.x, center.y, box.max.z).project(d.camera);
    return {
      x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      belowUpper: d.findFacadeTorblechConcreteY(
        new d.THREE.Vector3(center.x, 0.9, center.z),
      ),
      upperInConcrete: d.state.facadeConcreteTargets.includes(upper),
      upperInTorblech: d.state.facadeTorblechConcreteTargets.includes(upper),
      boardCenterY: center.y,
    };
  });
  expect(screen.error).toBeUndefined();
  expect(screen.upperInConcrete).toBe(false);
  expect(screen.upperInTorblech).toBe(true);
  expect(screen.boardCenterY).toBeCloseTo(1.5, 2);
  expect(screen.belowUpper).toBeCloseTo(0.2, 3);

  await page.mouse.click(screen.x, screen.y);
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeRows.length === 1,
    null,
    { timeout: 15000 },
  );

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    return {
      elementId: row.params.elementId,
      bottomY: row.params.bottomY,
      originY: row.params.origin[1],
      height: row.params.height,
    };
  });
  expect(result.elementId).toBe('torblechkappe');
  expect(result.bottomY).toBeCloseTo(1.201, 3);
  expect(result.originY).toBeCloseTo(1.201, 3);
  expect(result.height).toBeCloseTo(0.38, 2);
});
```

- [ ] **Step 2: Run the test and verify it fails**

```
.\node_modules\.bin\playwright.cmd test tests/facade.spec.js -g "Torblechkappe stands on the nearest concrete below the board"
```

Expected: FAIL — `d.findFacadeTorblechConcreteY is not a function`.

- [ ] **Step 3: Implement the lookup**

In `src/app/90-facade-rows.js`, after `findFacadeConcreteY`, add:

```js
function facadeTorblechConcreteHitY(point) {
  const targets = state.facadeTorblechConcreteTargets || [];
  if (!targets.length) return null;

  const offsets = [[0, 0]];
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    offsets.push([dx * 0.1, dz * 0.1]);
  }

  const origin = new THREE.Vector3();
  for (const [dx, dz] of offsets) {
    origin.set(point.x + dx, point.y + 0.01, point.z + dz);
    const hits = facadeRaycast(origin, facadeDown, targets);
    if (hits.length) return hits[0].point.y;
  }

  // A gap or overhang may hide the concrete from the point itself. Keep the
  // highest concrete surface that still lies below the board point; a slab
  // above the reference point is never a valid floor.
  const bounds = facadeModelBounds();
  for (const [dx, dz] of offsets) {
    origin.set(point.x + dx, bounds.max.y + 1, point.z + dz);
    const fallback = facadeRaycast(origin, facadeDown, targets)
      .find((hit) => hit.point.y <= point.y + 0.01);
    if (fallback) return fallback.point.y;
  }

  return null;
}

function findFacadeTorblechConcreteY(point) {
  return facadeTorblechConcreteHitY(point) ?? findFacadeConcreteY(point);
}
```

- [ ] **Step 4: Wire it into `facadeTorblechParams`**

In `src/app/91-facade-mode.js`, replace line 7413:

```js
const concreteY = findFacadeConcreteY(point || box.getCenter(new THREE.Vector3()));
```

with:

```js
const concreteY = findFacadeTorblechConcreteY(point || box.getCenter(new THREE.Vector3()));
```

- [ ] **Step 5: Export the lookup for tests**

In `src/app/99-render-loop.js`, add `findFacadeTorblechConcreteY,` immediately after `findFacadeConcreteY,` in the `window.__holzDebug = { ... }` object.

- [ ] **Step 6: Build and run the test**

```
node scripts/build-app.mjs
.\node_modules\.bin\playwright.cmd test tests/facade.spec.js -g "Torblechkappe stands on the nearest concrete below the board"
```

Expected: PASS. If the click misses the board (timeout waiting for one row), assert `screen.error` first; do not change the placement code to make the click work.

- [ ] **Step 7: Run the existing Torblechkappe tests**

```
.\node_modules\.bin\playwright.cmd test tests/facade.spec.js -g "Torblechkappe|Torblende"
```

Expected: PASS, including `Torblechkappe sits behind a vertical Blende on the concrete` (no concrete in that fixture, so still `groundY + 0.001`), the AUTO tests, and both single-pitch mirroring tests.

- [ ] **Step 8: Document the behavior in `README.md`**

In the facade paragraph at line 83, extend the sentence that mentions Torblechkappe with:

> Torblechkappe searches the nearest concrete surface below its Blende board, so boards on upper floors land on that floor's slab; when no concrete layer is recognised it keeps the previous ground-level fallback.

- [ ] **Step 9: Run the full verification set**

```
node --test tests/unit/*.test.mjs
node node_modules/eslint/bin/eslint.js src tests scripts
.\node_modules\.bin\playwright.cmd test tests/facade.spec.js
```

Expected: unit tests all pass; ESLint 0 errors (existing warnings allowed); facade suite passes except the known baseline `BSH4 row height handles snap to wood edges`.

- [ ] **Step 10: Commit**

```
git add src/app/90-facade-rows.js src/app/91-facade-mode.js src/app/99-render-loop.js src/main.js index.html tests/facade.spec.js README.md
git commit -m "feat: place Torblechkappe on the nearest concrete surface"
```

---

### Task 3: Keep model wood selectable in front of facade sheets

**Files:**
- Modify: `src/app/91-facade-mode.js` (`pickFacadeSheetAt`)
- Test: `tests/facade.spec.js` (insert before `Torblende Senkrecht wraps the outside of a vertical Blende`)

**Interfaces:**
- Consumes: `elementPickTargets()` from `50-picking-hover.js`, `facadeRaycaster`, `facadeGroup`.
- Produces: `pickFacadeSheetAt` returns a sheet only when no model element lies closer to the camera than that sheet.

**Root cause:** `pickFacadeSheetAt` raycast only `facadeGroup`, so a sheet behind a visible wooden element still won the click and blocked `pickElementAt`.

- [ ] **Step 1: Write the failing test**

Add `facade sheet picking ignores a sheet hidden behind model wood`: load `tests/fixtures/detail/board.obj`, add a fake 2×2 sheet at `(3, 1.5, 0)`, add a wood box at `(3, 1.5, 0.5)`, position the camera at `(3, 1.5, 5.65)`, wait `1600 ms` so the automatic focus flight finishes, then assert `pickFacadeSheetAt` is `null` with the wood visible, `0` with the wood hidden, and that a click selects `Holztest` without selecting the sheet.

- [ ] **Step 2: Run the test and verify it fails**

Expected: FAIL — `behindWood` is `0` (the sheet behind the wood is picked).

- [ ] **Step 3: Skip sheets farther than the nearest model hit**

In `pickFacadeSheetAt`, after the facade raycast returns hits, compare the closest `elementPickTargets()` hit distance with each sheet hit and `continue` when `hit.distance > occluder + 0.001`.

- [ ] **Step 4: Build and run the test**

Expected: PASS (`behindWood` `null`, `withoutWood` `0`, click selects `Holztest`).

- [ ] **Step 5: Run the full verification set and commit**

```
node --test tests/unit/*.test.mjs
node node_modules/eslint/bin/eslint.js src tests scripts
node node_modules/@playwright/test/cli.js test tests/facade.spec.js
git add src/app/91-facade-mode.js src/main.js index.html tests/facade.spec.js
git commit -m "fix: keep model wood selectable in front of facade sheets"
```

