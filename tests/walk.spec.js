import { test, expect } from '@playwright/test';
import { placeFacadeRowOnGable } from './helpers/facade-ui.js';

async function loadGableFixture(page) {
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean(globalThis.__holzDebug));
  const overlay = page.locator('#libraryOverlay');
  if (await overlay.evaluate((element) => !element.hidden)) {
    await page.locator('#btnLibraryClose').click();
  }
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/gable/gable.obj',
    'tests/fixtures/gable/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.waitForTimeout(300);
}

async function enterWalkMode(page) {
  await page.keyboard.press('f');
  await expect(page.locator('body')).toHaveClass(/walk-mode/);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.walkCharacterLoaded === true,
    null,
    { timeout: 20000 },
  );
}

async function stepWalk(page, seconds) {
  const steps = Math.round(seconds * 60);
  await page.evaluate((count) => {
    const d = globalThis.__holzDebug;
    for (let i = 0; i < count; i += 1) d.updateWalk(1 / 60);
  }, steps);
}

async function placePlayerForJump(page) {
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.walkPlayerX = 7.5;
    d.state.walkPlayerZ = 7.5;
    d.state.walkFeetY = d.state.groundY;
    d.state.walkVelocityY = 0;
    d.state.walkGrounded = true;
  });
}

test('walk mode collides with visible model objects and keeps the player on the floor', async ({ page }) => {
  test.setTimeout(60000);
  await loadGableFixture(page);
  const wallX = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const wall = d.state.elements.find((element) => {
      const box = new d.THREE.Box3().setFromObject(element.object);
      return box.max.y > 4 && box.max.x - box.min.x < 0.02;
    });
    return new d.THREE.Box3().setFromObject(wall.object).max.x;
  });
  await enterWalkMode(page);

  await page.evaluate((targetWallX) => {
    const d = globalThis.__holzDebug;
    d.state.walkPlayerX = targetWallX + 2.25;
    d.state.walkPlayerZ = 0;
    d.state.walkFeetY = d.state.groundY;
    d.state.walkVelocityY = 0;
    d.state.walkGrounded = true;
    d.state.walkYaw = Math.PI / 2;
    d.state.walkPitch = 0;
  }, wallX);

  // Walk straight at the wall for long enough to cross it if there is no collision.
  await page.keyboard.down('w');
  await stepWalk(page, 1.4);
  await page.keyboard.up('w');

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      x: d.state.walkPlayerX,
      z: d.state.walkPlayerZ,
      y: d.state.walkFeetY,
      grounded: d.state.walkGrounded,
      info: d.state.walkCollisionInfo,
    };
  });

  expect(result.info.totalTriangles).toBeGreaterThan(0);
  expect(result.info.modelTriangles).toBeGreaterThan(0);

  // Player radius stops the body right at the wall surface instead of passing through or
  // stopping at a much larger invisible bound.
  expect(result.x).toBeGreaterThan(wallX + 0.15);
  expect(result.x).toBeLessThan(wallX + 0.45);
  expect(result.z).toBeCloseTo(0, 1);
  expect(result.grounded).toBe(true);
});

test('mesh collision allows walking through openings inside a single mesh', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean(globalThis.__holzDebug));
  const overlay = page.locator('#libraryOverlay');
  if (await overlay.evaluate((element) => !element.hidden)) {
    await page.locator('#btnLibraryClose').click();
  }
  await page.locator('#fileInput').setInputFiles('tests/fixtures/walk-arch/doorframe.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.waitForTimeout(300);
  await enterWalkMode(page);
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.walkCarX = 20;
    d.state.walkCarZ = 20;
    d.updateWalkCar(0);
  });

  const boundingBox = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const box = new d.THREE.Box3().setFromObject(d.state.elements[0].object);
    return { minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z };
  });
  expect(boundingBox.maxZ - boundingBox.minZ).toBeGreaterThan(3);
  expect(boundingBox.maxX - boundingBox.minX).toBeLessThan(0.5);

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.walkPlayerX = 3;
    d.state.walkPlayerZ = 0;
    d.state.walkFeetY = d.state.groundY;
    d.state.walkVelocityY = 0;
    d.state.walkGrounded = true;
    d.state.walkYaw = Math.PI / 2;
    d.state.walkPitch = 0;
  });
  await page.keyboard.down('w');
  await stepWalk(page, 1.7);
  await page.keyboard.up('w');
  const throughOpening = await page.evaluate(() => ({
    x: globalThis.__holzDebug.state.walkPlayerX,
    z: globalThis.__holzDebug.state.walkPlayerZ,
  }));
  // The doorway is empty space in the middle of the mesh; an AABB would block it.
  expect(throughOpening.x).toBeLessThan(-0.3);
  expect(throughOpening.z).toBeCloseTo(0, 1);

  // The solid side post of the same mesh still blocks the player.
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.walkPlayerX = 3;
    d.state.walkPlayerZ = 1.2;
    d.state.walkFeetY = d.state.groundY;
    d.state.walkVelocityY = 0;
    d.state.walkGrounded = true;
    d.state.walkYaw = Math.PI / 2;
  });
  await page.keyboard.down('w');
  await stepWalk(page, 1.5);
  await page.keyboard.up('w');
  const intoPost = await page.evaluate(() => globalThis.__holzDebug.state.walkPlayerX);
  expect(intoPost).toBeGreaterThan(0.2);
  expect(intoPost).toBeLessThan(1.4);
});

test('hidden model elements are ignored by walk collision', async ({ page }) => {
  test.setTimeout(60000);
  await loadGableFixture(page);
  const hidden = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const wall = d.state.elements.find((element) => {
      const box = new d.THREE.Box3().setFromObject(element.object);
      return box.max.y > 4 && box.max.x - box.min.x < 0.02;
    });
    const box = new d.THREE.Box3().setFromObject(wall.object);
    d.buildWalkColliders();
    const before = d.state.walkCollisionInfo.modelTriangles;
    wall.object.visible = false;
    d.buildWalkColliders();
    const after = d.state.walkCollisionInfo.modelTriangles;
    return { wallX: box.max.x, before, after };
  });
  expect(hidden.after).toBeLessThan(hidden.before);
  await enterWalkMode(page);

  await page.evaluate((targetWallX) => {
    const d = globalThis.__holzDebug;
    d.state.walkPlayerX = targetWallX + 2.25;
    d.state.walkPlayerZ = 0;
    d.state.walkFeetY = d.state.groundY;
    d.state.walkVelocityY = 0;
    d.state.walkGrounded = true;
    d.state.walkYaw = Math.PI / 2;
    d.state.walkPitch = 0;
  }, hidden.wallX);

  await page.keyboard.down('w');
  await stepWalk(page, 1.3);
  await page.keyboard.up('w');

  const x = await page.evaluate(() => globalThis.__holzDebug.state.walkPlayerX);
  expect(x).toBeLessThan(hidden.wallX - 0.3);
});

test('walk collision includes visible facade sheets and skips hidden sheets', async ({ page }) => {
  test.setTimeout(150000);
  await loadGableFixture(page);
  await placeFacadeRowOnGable(page);

  const before = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const visibleSheets = row.group.children.filter((child) => (
      child.userData.facadeSheet
      && !child.userData.facadeProxy
      && child.visible
    ));
    return { visibleCount: visibleSheets.length };
  });
  expect(before.visibleCount).toBeGreaterThan(0);

  await page.evaluate(() => globalThis.__holzDebug.enterWalkMode());
  await expect(page.locator('body')).toHaveClass(/walk-mode/);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const beforeInfo = { ...d.state.walkCollisionInfo };
    const row = d.state.facadeRows[0];
    const mesh = row.group.children.find((child) => (
      child.userData.facadeSheet
      && !child.userData.facadeProxy
      && child.visible
    ));
    mesh.visible = false;
    d.buildWalkColliders();
    const afterInfo = { ...d.state.walkCollisionInfo };
    return { beforeInfo, afterInfo };
  });

  expect(result.beforeInfo.modelTriangles).toBeGreaterThan(0);
  expect(result.beforeInfo.facadeTriangles).toBeGreaterThan(0);
  // Gable sheets are built from 100 m blanks and clipped; triangles must use the clipped shape.
  expect(result.beforeInfo.maxTriangleSpan).toBeLessThan(12);
  expect(result.afterInfo.facadeTriangles).toBeLessThan(result.beforeInfo.facadeTriangles);
});

test('Space jumps in walk mode and gravity lands the player back on the floor', async ({ page }) => {
  test.setTimeout(60000);
  await loadGableFixture(page);
  await enterWalkMode(page);

  const ground = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.walkPlayerX = 7.5;
    d.state.walkPlayerZ = 7.5;
    d.state.walkFeetY = d.state.groundY;
    d.state.walkVelocityY = 0;
    d.state.walkGrounded = true;
    return d.state.groundY;
  });

  await page.keyboard.press('Space');
  const jump = await page.evaluate((floor) => {
    const d = globalThis.__holzDebug;
    let maxFeet = -Infinity;
    let maxCamera = -Infinity;
    let airborne = false;
    let earlyAirborne = null;
    let midAnimation = null;
    for (let i = 0; i < 120; i += 1) {
      d.updateWalk(1 / 60);
      if (!d.state.walkGrounded) airborne = true;
      if (i === 10) {
        earlyAirborne = {
          feetY: d.state.walkFeetY,
          grounded: d.state.walkGrounded,
          cameraY: d.camera.position.y,
          animation: d.state.walkAnimation,
          jumping: d.state.walkJumping,
        };
      }
      if (i === 21) midAnimation = d.state.walkAnimation;
      maxFeet = Math.max(maxFeet, d.state.walkFeetY);
      maxCamera = Math.max(maxCamera, d.camera.position.y);
    }
    return {
      earlyAirborne,
      midAnimation,
      endAnimation: d.state.walkAnimation,
      endJumping: d.state.walkJumping,
      airborne,
      maxFeet,
      maxCamera,
      landed: {
        feetY: d.state.walkFeetY,
        velocityY: d.state.walkVelocityY,
        grounded: d.state.walkGrounded,
      },
    };
  }, ground);

  expect(jump.airborne).toBe(true);
  expect(jump.earlyAirborne.feetY).toBeGreaterThan(ground + 0.25);
  expect(jump.earlyAirborne.grounded).toBe(false);
  expect(jump.earlyAirborne.cameraY).toBeGreaterThan(ground + 0.5);
  expect(jump.earlyAirborne.animation).toBe('jump');
  expect(jump.earlyAirborne.jumping).toBe(true);
  expect(jump.midAnimation).toBe('jump');
  expect(jump.endAnimation).toBe('idle');
  expect(jump.endJumping).toBe(false);
  expect(jump.maxFeet).toBeGreaterThan(ground + 0.9);
  expect(jump.maxCamera).toBeGreaterThan(ground + 0.5);
  expect(jump.landed.feetY).toBeCloseTo(ground, 2);
  expect(jump.landed.grounded).toBe(true);
  expect(jump.landed.velocityY).toBe(0);
});

test('walk mode spawns the Porsche Taycan GTS and E enters/exits it', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await loadGableFixture(page);
  await enterWalkMode(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.walkCarLoaded === true,
    null,
    { timeout: 30000 },
  );
  await page.waitForTimeout(100);

  const spawned = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const s = d.state;
    const group = d.walkCarGroup;
    let meshes = 0;
    group.traverse((child) => {
      if (child.isMesh) meshes += 1;
    });
    return {
      visible: group.visible,
      occupied: s.walkCarOccupied,
      carX: s.walkCarX,
      carZ: s.walkCarZ,
      yaw: s.walkCarYaw,
      bounds: s.walkBounds,
      collides: d.walkCarCollidesAt(s.walkCarX, s.walkCarZ, s.walkCarYaw),
      meshes,
      distance: Math.hypot(s.walkCarX - s.walkPlayerX, s.walkCarZ - s.walkPlayerZ),
    };
  });
  expect(spawned.visible).toBe(true);
  expect(spawned.occupied).toBe(false);
  expect(spawned.collides).toBe(false);
  expect(spawned.meshes).toBeGreaterThan(0);
  expect(spawned.distance).toBeLessThan(10);
  expect(Math.abs(spawned.carX)).toBeLessThan(spawned.bounds);
  expect(Math.abs(spawned.carZ)).toBeLessThan(spawned.bounds);

  // Pressing E outside the interaction radius does nothing.
  await page.evaluate((car) => {
    const d = globalThis.__holzDebug;
    d.state.walkPlayerX = car.carX + 6;
    d.state.walkPlayerZ = car.carZ;
    d.state.walkFeetY = d.state.groundY;
  }, spawned);
  await page.keyboard.press('e');
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.walkCarOccupied)).toBe(false);

  const exitLabel = await page.evaluate(async () => {
    const { t } = await import('/src/ui/i18n.js');
    return t('walkCarExit');
  });
  const enterLabel = await page.evaluate(async () => {
    const { t } = await import('/src/ui/i18n.js');
    return t('walkCarEnter');
  });

  // Walking up to the car while holding a movement key: E clears the keys.
  await page.evaluate((car) => {
    const d = globalThis.__holzDebug;
    d.state.walkPlayerX = car.carX + 1.8;
    d.state.walkPlayerZ = car.carZ;
    d.state.walkFeetY = d.state.groundY;
    d.state.walkKeys.add('KeyW');
  }, spawned);
  await page.keyboard.press('e');
  await page.waitForFunction(() => globalThis.__holzDebug.state.walkCarOccupied === true);
  const entered = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const hint = globalThis.document.querySelector('#walkCarHint');
    return {
      hintText: hint.textContent,
      hintHidden: hint.hidden,
      avatarVisible: d.walkCharacterGroup.visible,
      speed: d.state.walkCarSpeed,
      keyCount: d.state.walkKeys.size,
    };
  });
  expect(entered.hintText).toBe(exitLabel);
  expect(entered.hintHidden).toBe(false);
  expect(entered.avatarVisible).toBe(false);
  expect(entered.speed).toBe(0);
  expect(entered.keyCount).toBe(0);

  await page.keyboard.press('e');
  await page.waitForFunction(() => globalThis.__holzDebug.state.walkCarOccupied === false);
  const exited = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const s = d.state;
    const hint = globalThis.document.querySelector('#walkCarHint');
    return {
      collides: d.walkCollidesAt(s.walkPlayerX, s.walkPlayerZ, s.walkFeetY),
      hintText: hint.textContent,
      hintHidden: hint.hidden,
      speed: s.walkCarSpeed,
    };
  });
  expect(exited.collides).toBe(false);
  expect(exited.speed).toBe(0);
  expect(exited.hintHidden).toBe(false);
  expect(exited.hintText).toBe(enterLabel);

  // Driver side blocked by the gable wall: exit must pick a free alternate side.
  const wallX = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const wall = d.state.elements.find((element) => {
      const box = new d.THREE.Box3().setFromObject(element.object);
      return box.max.y > 4 && box.max.x - box.min.x < 0.02;
    });
    return new d.THREE.Box3().setFromObject(wall.object).max.x;
  });
  await page.evaluate((targetWallX) => {
    const d = globalThis.__holzDebug;
    const s = d.state;
    s.walkCarX = targetWallX + 1.7;
    s.walkCarZ = 0;
    s.walkCarYaw = Math.PI;
    s.walkCarSpeed = 0;
    s.walkCarSteer = 0;
    s.walkCarOccupied = true;
    s.walkKeys.clear();
  }, wallX);
  await page.keyboard.press('e');
  await page.waitForFunction(() => globalThis.__holzDebug.state.walkCarOccupied === false);
  const blockedExit = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const s = d.state;
    return {
      playerX: s.walkPlayerX,
      playerZ: s.walkPlayerZ,
      collides: d.walkCollidesAt(s.walkPlayerX, s.walkPlayerZ, s.walkFeetY),
    };
  });
  expect(blockedExit.collides).toBe(false);
  expect(blockedExit.playerX).toBeGreaterThan(wallX + 1.7);
  expect(errors).toEqual([]);
});

test('walk character and car preload in the background after a model loads', async ({ page }) => {
  test.setTimeout(90000);
  const requests = [];
  page.on('request', (request) => {
    const url = request.url();
    if (/business-man\.glb|porsche-taycan-gts\.glb|mixamo-animations\.json/.test(url)) {
      requests.push(url.split('/').pop().split('?')[0]);
    }
  });
  // No ?debug: the preload is skipped on debug pages so the test suite stays
  // deterministic, exactly like the deployed site.
  await page.goto('/');
  const overlay = page.locator('#libraryOverlay');
  if (await overlay.isVisible()) await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/gable/gable.obj',
    'tests/fixtures/gable/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await expect.poll(
    () => requests.filter((name) => name === 'porsche-taycan-gts.glb').length,
    { timeout: 25000 },
  ).toBe(1);
  await expect.poll(
    () => requests.filter((name) => name === 'business-man.glb').length,
    { timeout: 25000 },
  ).toBe(1);
  expect(requests).toContain('mixamo-animations.json');
});

test('walk mode keeps working when the car model fails to load', async ({ page }) => {  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/assets/vehicles/porsche-taycan-gts.glb', (route) => route.fulfill({
    status: 404,
    body: 'missing',
  }));
  await loadGableFixture(page);
  await enterWalkMode(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.walkCarError === true,
    null,
    { timeout: 20000 },
  );
  const before = await page.evaluate(() => ({
    x: globalThis.__holzDebug.state.walkPlayerX,
    z: globalThis.__holzDebug.state.walkPlayerZ,
    visible: globalThis.__holzDebug.walkCarGroup.visible,
  }));
  expect(before.visible).toBe(false);
  await page.keyboard.down('w');
  await stepWalk(page, 0.5);
  await page.keyboard.up('w');
  const after = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      x: d.state.walkPlayerX,
      z: d.state.walkPlayerZ,
      occupied: d.state.walkCarOccupied,
    };
  });
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeGreaterThan(0.5);
  expect(after.occupied).toBe(false);
  await placePlayerForJump(page);
  await page.keyboard.press('Space');
  const jumped = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    let airborne = false;
    for (let i = 0; i < 100; i += 1) {
      d.updateWalk(1 / 60);
      if (!d.state.walkGrounded) airborne = true;
    }
    return { airborne, grounded: d.state.walkGrounded };
  });
  expect(jumped.airborne).toBe(true);
  expect(jumped.grounded).toBe(true);
  await page.keyboard.press('e');
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.walkCarOccupied)).toBe(false);
  expect(errors).toEqual([]);
});

test('walk mode defaults to first person, renders the animated suited character in third person and V toggles the view', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await loadGableFixture(page);
  await enterWalkMode(page);

  await expect(page.locator('#btnWalkView')).toBeVisible();
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.walkCharacterLoaded === true,
    null,
    { timeout: 20000 },
  );
  await page.waitForTimeout(250);

  const firstByDefault = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const group = d.walkCharacterGroup;
    const dx = d.camera.position.x - d.state.walkPlayerX;
    const dz = d.camera.position.z - d.state.walkPlayerZ;
    return {
      thirdPersonState: d.state.walkThirdPerson,
      thirdClass: globalThis.document.body.classList.contains('walk-third-person'),
      avatarVisible: group.visible,
      cameraHorizontal: Math.hypot(dx, dz),
      cameraEye: d.camera.position.y - d.state.walkFeetY,
      buttonText: globalThis.document.querySelector('#btnWalkView').textContent,
      crosshairOpacity: Number(globalThis.getComputedStyle(globalThis.document.querySelector('#walkCrosshair')).opacity),
    };
  });
  expect(firstByDefault.thirdPersonState).toBe(false);
  expect(firstByDefault.thirdClass).toBe(false);
  expect(firstByDefault.avatarVisible).toBe(false);
  expect(firstByDefault.cameraHorizontal).toBeLessThan(0.15);
  expect(firstByDefault.cameraEye).toBeGreaterThan(1.4);
  expect(firstByDefault.cameraEye).toBeLessThan(1.9);
  expect(firstByDefault.crosshairOpacity).toBeGreaterThan(0.5);

  // V switches to third person: the avatar becomes visible with the Mixamo clips.
  await page.keyboard.press('v');
  await page.waitForFunction(
    () => globalThis.document.body.classList.contains('walk-third-person')
      && Number(globalThis.getComputedStyle(globalThis.document.querySelector('#walkCrosshair')).opacity) < 0.05,
    null,
    { timeout: 2000 },
  );
  await page.waitForTimeout(100);
  const thirdPerson = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const group = d.walkCharacterGroup;
    const box = new d.THREE.Box3().setFromObject(group);
    const center = box.getCenter(new d.THREE.Vector3());
    const player = new d.THREE.Vector3(
      d.state.walkPlayerX,
      d.state.walkFeetY,
      d.state.walkPlayerZ,
    );
    let meshes = 0;
    let skinned = 0;
    group.traverse((child) => {
      if (!child.isMesh) return;
      meshes += 1;
      if (child.isSkinnedMesh) skinned += 1;
    });
    return {
      thirdClass: globalThis.document.body.classList.contains('walk-third-person'),
      avatarVisible: group.visible,
      meshes,
      skinned,
      height: box.max.y - box.min.y,
      feetOffset: box.min.y - player.y,
      horizontalOffset: Math.hypot(center.x - player.x, center.z - player.z),
      cameraDistance: Math.hypot(
        d.camera.position.x - player.x,
        d.camera.position.z - player.z,
      ),
      animation: d.state.walkAnimation,
      clipNames: (d.state.walkCharacterClipNames || []).map((name) => name.toLowerCase()),
      clipDurations: d.state.walkCharacterClipDurations || {},
      animationSource: d.state.walkCharacterAnimationSource || '',
      buttonText: globalThis.document.querySelector('#btnWalkView').textContent,
      crosshairOpacity: Number(globalThis.getComputedStyle(globalThis.document.querySelector('#walkCrosshair')).opacity),
    };
  });

  expect(thirdPerson.thirdClass).toBe(true);
  expect(thirdPerson.avatarVisible).toBe(true);
  expect(thirdPerson.meshes).toBeGreaterThan(0);
  expect(thirdPerson.skinned).toBeGreaterThan(0);
  expect(thirdPerson.clipNames).toEqual(['idle', 'walk', 'run', 'jump']);
  expect(thirdPerson.animationSource).toBe('mixamo');
  expect(thirdPerson.clipDurations.Idle).toBeGreaterThan(8);
  expect(thirdPerson.clipDurations.Walk).toBeGreaterThan(2.5);
  expect(thirdPerson.clipDurations.Run).toBeLessThan(0.8);
  expect(thirdPerson.clipDurations.Jump).toBeGreaterThan(2);
  expect(thirdPerson.height).toBeGreaterThan(1.65);
  expect(thirdPerson.height).toBeLessThan(1.95);
  expect(Math.abs(thirdPerson.feetOffset)).toBeLessThan(0.08);
  expect(thirdPerson.horizontalOffset).toBeLessThan(0.08);
  expect(thirdPerson.cameraDistance).toBeGreaterThan(1.5);
  expect(thirdPerson.animation).toBe('idle');
  expect(thirdPerson.buttonText).not.toBe(firstByDefault.buttonText);
  expect(thirdPerson.crosshairOpacity).toBeLessThan(0.05);

  // Movement switches the model to walk/run and keeps it centered on the player.
  await page.keyboard.down('w');
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.walkAnimation === 'walk',
    null,
    { timeout: 1500 },
  );
  await page.waitForTimeout(350);
  const walking = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const group = d.walkCharacterGroup;
    return {
      animation: d.state.walkAnimation,
      playerX: d.state.walkPlayerX,
      playerZ: d.state.walkPlayerZ,
      avatarX: group.position.x,
      avatarZ: group.position.z,
    };
  });
  expect(walking.animation).toBe('walk');
  expect(Math.hypot(walking.avatarX - walking.playerX, walking.avatarZ - walking.playerZ))
    .toBeLessThan(0.08);

  await page.keyboard.down('Shift');
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.walkAnimation === 'run',
    null,
    { timeout: 1500 },
  );
  await page.keyboard.up('Shift');
  await page.keyboard.up('w');

  // The HUD button switches back to first person (pointer lock keeps the cursor captured).
  await page.evaluate(() => globalThis.document.exitPointerLock?.());
  await page.waitForTimeout(150);
  await page.locator('#btnWalkView').click();
  await page.waitForFunction(
    () => !globalThis.document.body.classList.contains('walk-third-person')
      && Number(globalThis.getComputedStyle(globalThis.document.querySelector('#walkCrosshair')).opacity) > 0.5,
    null,
    { timeout: 2000 },
  );
  const backToFirst = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const dx = d.camera.position.x - d.state.walkPlayerX;
    const dz = d.camera.position.z - d.state.walkPlayerZ;
    return {
      thirdClass: globalThis.document.body.classList.contains('walk-third-person'),
      avatarVisible: d.walkCharacterGroup.visible,
      cameraHorizontal: Math.hypot(dx, dz),
      buttonText: globalThis.document.querySelector('#btnWalkView').textContent,
      crosshairOpacity: Number(globalThis.getComputedStyle(globalThis.document.querySelector('#walkCrosshair')).opacity),
    };
  });
  expect(backToFirst.thirdClass).toBe(false);
  expect(backToFirst.avatarVisible).toBe(false);
  expect(backToFirst.cameraHorizontal).toBeLessThan(0.15);
  expect(backToFirst.buttonText).toBe(firstByDefault.buttonText);
  expect(backToFirst.crosshairOpacity).toBeGreaterThan(0.5);

  // Re-entering walk mode resets the view to first person even after using third person.
  await page.keyboard.press('v');
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.walkThirdPerson)).toBe(true);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !globalThis.__holzDebug.state.walkMode);
  await page.keyboard.press('f');
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.walkMode
      && globalThis.__holzDebug.state.walkCharacterLoaded === true
      && !globalThis.document.body.classList.contains('walk-third-person')
      && Number(globalThis.getComputedStyle(globalThis.document.querySelector('#walkCrosshair')).opacity) > 0.5,
    null,
    { timeout: 20000 },
  );
  const reenteredFirst = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const dx = d.camera.position.x - d.state.walkPlayerX;
    const dz = d.camera.position.z - d.state.walkPlayerZ;
    return {
      thirdPersonState: d.state.walkThirdPerson,
      thirdClass: globalThis.document.body.classList.contains('walk-third-person'),
      avatarVisible: d.walkCharacterGroup.visible,
      cameraHorizontal: Math.hypot(dx, dz),
      crosshairOpacity: Number(globalThis.getComputedStyle(globalThis.document.querySelector('#walkCrosshair')).opacity),
      buttonText: globalThis.document.querySelector('#btnWalkView').textContent,
    };
  });
  expect(reenteredFirst.thirdPersonState).toBe(false);
  expect(reenteredFirst.thirdClass).toBe(false);
  expect(reenteredFirst.avatarVisible).toBe(false);
  expect(reenteredFirst.cameraHorizontal).toBeLessThan(0.15);
  expect(reenteredFirst.crosshairOpacity).toBeGreaterThan(0.5);
  expect(reenteredFirst.buttonText).toBe(firstByDefault.buttonText);
  expect(errors).toEqual([]);
});

test('drives the Porsche Taycan GTS with rotating wheels, steering and cockpit/chase views', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await loadGableFixture(page);
  const wallX = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const wall = d.state.elements.find((element) => {
      const box = new d.THREE.Box3().setFromObject(element.object);
      return box.max.y > 4 && box.max.x - box.min.x < 0.02;
    });
    return new d.THREE.Box3().setFromObject(wall.object).max.x;
  });
  await enterWalkMode(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.walkCarLoaded === true,
    null,
    { timeout: 30000 },
  );
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const s = d.state;
    s.walkPlayerX = s.walkCarX + 1.8;
    s.walkPlayerZ = s.walkCarZ;
    s.walkFeetY = s.groundY;
    s.walkGrounded = true;
    s.walkVelocityY = 0;
  });
  await page.keyboard.press('e');
  await page.waitForFunction(() => globalThis.__holzDebug.state.walkCarOccupied === true);
  await page.waitForTimeout(100);

  const snapshot = () => page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const s = d.state;
    const group = d.walkCarGroup;
    const wheels = {};
    for (const name of ['FL', 'FR', 'RL', 'RR']) {
      const node = group.getObjectByName(`Wheel_${name}`);
      wheels[name] = {
        x: node.rotation.x,
        y: node.rotation.y,
        z: node.rotation.z,
      };
    }
    const steerNode = group.getObjectByName('Steering_Wheel');
    return {
      third: s.walkThirdPerson,
      thirdClass: globalThis.document.body.classList.contains('walk-third-person'),
      carX: s.walkCarX,
      carZ: s.walkCarZ,
      yaw: s.walkCarYaw,
      speed: s.walkCarSpeed,
      steer: s.walkCarSteer,
      wheelSpin: s.walkCarWheelSpin,
      groundY: s.groundY,
      camX: d.camera.position.x,
      camY: d.camera.position.y,
      camZ: d.camera.position.z,
      camQuat: d.camera.quaternion.toArray(),
      wheels,
      steerQuat: steerNode.quaternion.toArray(),
      occupied: s.walkCarOccupied,
    };
  });

  const initial = await snapshot();
  expect(initial.occupied).toBe(true);
  expect(initial.third).toBe(false);
  expect(Math.hypot(initial.camX - initial.carX, initial.camZ - initial.carZ)).toBeLessThan(1.5);
  expect(Math.abs(initial.camY - (initial.groundY + 1.08))).toBeLessThan(0.25);

  // Drive forward: speed, travel, wheel spin and all four wheel rotations change.
  await page.keyboard.down('w');
  await stepWalk(page, 1.0);
  const driving = await snapshot();
  expect(driving.speed).toBeGreaterThan(3);
  expect(Math.hypot(driving.carX - initial.carX, driving.carZ - initial.carZ)).toBeGreaterThan(1.5);
  expect(driving.wheelSpin).toBeGreaterThan(1);
  for (const name of ['FL', 'FR', 'RL', 'RR']) {
    expect(Math.abs(driving.wheels[name].x - initial.wheels[name].x)).toBeGreaterThan(0.2);
  }

  // Steer left while driving: heading turns, front wheels steer, steering wheel turns.
  await page.keyboard.down('a');
  await stepWalk(page, 0.75);
  await page.keyboard.up('a');
  await page.keyboard.up('w');
  const steering = await snapshot();
  expect(steering.yaw).toBeGreaterThan(driving.yaw + 0.05);
  expect(steering.steer).toBeGreaterThan(0.05);
  expect(Math.abs(steering.wheels.FL.y - initial.wheels.FL.y)).toBeGreaterThan(0.05);
  expect(Math.abs(steering.wheels.FR.y - initial.wheels.FR.y)).toBeGreaterThan(0.05);
  expect(Math.abs(steering.wheels.RL.y - initial.wheels.RL.y)).toBeLessThan(1e-3);
  expect(Math.abs(steering.wheels.RR.y - initial.wheels.RR.y)).toBeLessThan(1e-3);
  const steerQuatDelta = steering.steerQuat.reduce(
    (sum, value, index) => sum + Math.abs(value - initial.steerQuat[index]),
    0,
  );
  expect(steerQuatDelta).toBeGreaterThan(0.05);

  // V switches between cockpit and chase while sitting in the car.
  await page.keyboard.press('v');
  await page.waitForFunction(() => globalThis.__holzDebug.state.walkThirdPerson === true);
  await page.waitForTimeout(150);
  const chase = await snapshot();
  expect(chase.third).toBe(true);
  expect(chase.thirdClass).toBe(true);
  expect(Math.hypot(chase.camX - chase.carX, chase.camZ - chase.carZ)).toBeGreaterThan(4);

  // Mouse look rotates the chase camera around the car without steering it.
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.walkCarSpeed = 0;
    d.state.walkKeys.clear();
    d.updateWalk(1 / 60);
  });
  const beforeChaseLook = await snapshot();
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.walkLook(260, 40);
    d.updateWalk(1 / 60);
  });
  const afterChaseLook = await snapshot();
  const chaseCamMove = Math.hypot(
    afterChaseLook.camX - beforeChaseLook.camX,
    afterChaseLook.camZ - beforeChaseLook.camZ,
  );
  expect(chaseCamMove).toBeGreaterThan(0.5);
  expect(Math.abs(afterChaseLook.camY - beforeChaseLook.camY)).toBeGreaterThan(0.1);
  expect(afterChaseLook.yaw).toBeCloseTo(beforeChaseLook.yaw, 6);
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.walkLook(-260, -40);
    d.updateWalk(1 / 60);
  });

  await page.keyboard.press('v');
  await page.waitForFunction(() => globalThis.__holzDebug.state.walkThirdPerson === false);
  await page.waitForTimeout(150);
  const cockpitAgain = await snapshot();
  expect(cockpitAgain.third).toBe(false);
  expect(Math.hypot(cockpitAgain.camX - cockpitAgain.carX, cockpitAgain.camZ - cockpitAgain.carZ)).toBeLessThan(1.5);

  // Mouse look changes the view without changing the car heading.
  const beforeLook = await snapshot();
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.walkLook(180, 0);
    d.updateWalk(1 / 60);
  });
  const afterLook = await snapshot();
  const camQuatDelta = afterLook.camQuat.reduce(
    (sum, value, index) => sum + Math.abs(value - beforeLook.camQuat[index]),
    0,
  );
  expect(camQuatDelta).toBeGreaterThan(0.02);
  expect(afterLook.yaw).toBeCloseTo(beforeLook.yaw, 6);
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.walkLook(-180, 0);
    d.updateWalk(1 / 60);
  });

  // Driving into the gable wall must stop without tunneling through it.
  await page.evaluate((targetWallX) => {
    const d = globalThis.__holzDebug;
    const s = d.state;
    s.walkCarX = targetWallX + 8;
    s.walkCarZ = 0;
    s.walkCarYaw = -Math.PI / 2;
    s.walkCarSpeed = 0;
    s.walkCarSteer = 0;
    s.walkKeys.clear();
    s.walkCarOccupied = true;
  }, wallX);
  await page.keyboard.down('w');
  await stepWalk(page, 2.0);
  await page.keyboard.up('w');
  const crashed = await snapshot();
  expect(crashed.carX).toBeGreaterThan(wallX + 0.9);
  expect(Math.abs(crashed.speed)).toBeLessThan(1);

  // Exit the car: occupied cleared, car stopped, player on free ground, jumping works again.
  await page.keyboard.press('e');
  await page.waitForFunction(() => globalThis.__holzDebug.state.walkCarOccupied === false);
  const exited = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const s = d.state;
    return {
      speed: s.walkCarSpeed,
      playerX: s.walkPlayerX,
      playerZ: s.walkPlayerZ,
      feetY: s.walkFeetY,
      collides: d.walkCollidesAt(s.walkPlayerX, s.walkPlayerZ, s.walkFeetY),
    };
  });
  expect(exited.speed).toBe(0);
  expect(exited.collides).toBe(false);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => globalThis.__holzDebug.state.walkJumping === true, null, { timeout: 1500 });
  expect(errors).toEqual([]);
});

test('parked Porsche Taycan GTS roof supports an airborne player and lets them walk off', async ({ page }) => {
  test.setTimeout(90000);
  await loadGableFixture(page);
  await enterWalkMode(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.walkCarLoaded === true,
    null,
    { timeout: 30000 },
  );
  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const s = d.state;
    s.walkCarX = 20;
    s.walkCarZ = 20;
    s.walkCarYaw = 0;
    s.walkCarOccupied = false;
    s.walkCarSpeed = 0;
    s.walkCarSteer = 0;
    d.updateWalkCar(0);
    s.walkPlayerX = 20;
    s.walkPlayerZ = 20;
    s.walkFeetY = s.groundY + 3;
    s.walkVelocityY = -1;
    s.walkGrounded = false;
    s.walkJumping = false;
    s.walkYaw = Math.PI / 2;
    s.walkPitch = 0;
    s.walkKeys.clear();
    let landed = null;
    for (let i = 0; i < 180; i += 1) {
      d.updateWalk(1 / 60);
      if (s.walkGrounded && landed === null) {
        landed = { feetY: s.walkFeetY, ground: s.groundY, frame: i };
      }
    }
    const roof = { feetY: s.walkFeetY, grounded: s.walkGrounded };
    s.walkKeys.add('KeyW');
    for (let i = 0; i < 72; i += 1) d.updateWalk(1 / 60);
    s.walkKeys.delete('KeyW');
    return {
      landed,
      roof,
      off: {
        x: s.walkPlayerX,
        z: s.walkPlayerZ,
        feetY: s.walkFeetY,
        grounded: s.walkGrounded,
        ground: s.groundY,
      },
    };
  });
  expect(result.landed).toBeTruthy();
  expect(result.landed.feetY - result.landed.ground).toBeGreaterThan(1.3);
  expect(result.landed.feetY - result.landed.ground).toBeLessThan(1.7);
  expect(result.roof.grounded).toBe(true);
  expect(result.off.x).toBeLessThan(18.8);
  expect(result.off.grounded).toBe(true);
  expect(Math.abs(result.off.feetY - result.off.ground)).toBeLessThan(0.08);
});

test('E enter and exit ignore auto-repeat of held movement keys', async ({ page }) => {
  test.setTimeout(90000);
  await loadGableFixture(page);
  await enterWalkMode(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.walkCarLoaded === true,
    null,
    { timeout: 30000 },
  );
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const s = d.state;
    s.walkPlayerX = s.walkCarX + 1.8;
    s.walkPlayerZ = s.walkCarZ;
    s.walkFeetY = s.groundY;
    s.walkGrounded = true;
    s.walkVelocityY = 0;
    s.walkKeys.clear();
  });
  await page.keyboard.press('e');
  await page.waitForFunction(() => globalThis.__holzDebug.state.walkCarOccupied === true);
  const afterEnter = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const s = d.state;
    for (const [code, key] of [['KeyW', 'w'], ['KeyA', 'a']]) {
      globalThis.dispatchEvent(new globalThis.KeyboardEvent('keydown', {
        code, key, repeat: true, bubbles: true, cancelable: true,
      }));
    }
    const keysAfterRepeat = s.walkKeys.size;
    for (let i = 0; i < 30; i += 1) d.updateWalk(1 / 60);
    return { keysAfterRepeat, keys: s.walkKeys.size, speed: s.walkCarSpeed };
  });
  expect(afterEnter.keysAfterRepeat).toBe(0);
  expect(afterEnter.keys).toBe(0);
  expect(afterEnter.speed).toBe(0);

  await page.keyboard.press('e');
  await page.waitForFunction(() => globalThis.__holzDebug.state.walkCarOccupied === false);
  const afterExit = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const s = d.state;
    const startX = s.walkPlayerX;
    const startZ = s.walkPlayerZ;
    for (const [code, key] of [['KeyW', 'w'], ['KeyA', 'a']]) {
      globalThis.dispatchEvent(new globalThis.KeyboardEvent('keydown', {
        code, key, repeat: true, bubbles: true, cancelable: true,
      }));
    }
    const keysAfterRepeat = s.walkKeys.size;
    for (let i = 0; i < 30; i += 1) d.updateWalk(1 / 60);
    return {
      keysAfterRepeat,
      keys: s.walkKeys.size,
      moved: Math.hypot(s.walkPlayerX - startX, s.walkPlayerZ - startZ),
    };
  });
  expect(afterExit.keysAfterRepeat).toBe(0);
  expect(afterExit.keys).toBe(0);
  expect(afterExit.moved).toBeLessThan(0.01);
});

test('walk mode climbs a stepped concrete ramp without jumping and the car drives up it', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean(globalThis.__holzDebug));
  const overlay = page.locator('#libraryOverlay');
  if (await overlay.evaluate((element) => !element.hidden)) {
    await page.locator('#btnLibraryClose').click();
  }
  await page.locator('#fileInput').setInputFiles('tests/fixtures/walk-ramp/ramp.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.waitForTimeout(400);
  await enterWalkMode(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.walkCarLoaded === true,
    null,
    { timeout: 30000 },
  );

  // Park the car away and walk straight up the staircase at 2.6 m/s without jumping.
  const walking = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const s = d.state;
    s.walkCarX = 20;
    s.walkCarZ = 20;
    s.walkCarY = s.groundY;
    if ('walkCarPitch' in s) s.walkCarPitch = 0;
    if ('walkCarRoll' in s) s.walkCarRoll = 0;
    d.updateWalkCar(0);
    s.walkPlayerX = -3.2;
    s.walkPlayerZ = 0;
    s.walkFeetY = s.groundY;
    s.walkVelocityY = 0;
    s.walkGrounded = true;
    s.walkJumping = false;
    s.walkYaw = -Math.PI / 2;
    s.walkPitch = 0;
    s.walkFacing = s.walkYaw;
    s.walkKeys.clear();
    s.walkKeys.add('KeyW');
    let leftGround = false;
    let maxY = s.walkFeetY;
    for (let i = 0; i < 190; i += 1) {
      d.updateWalk(1 / 60);
      if (!s.walkGrounded) leftGround = true;
      maxY = Math.max(maxY, s.walkFeetY);
    }
    s.walkKeys.delete('KeyW');
    return {
      x: s.walkPlayerX,
      z: s.walkPlayerZ,
      feetY: s.walkFeetY,
      groundY: s.groundY,
      leftGround,
      maxY,
    };
  });
  expect(walking.groundY).toBeLessThan(0.2);
  expect(walking.x).toBeGreaterThan(1.0);
  expect(walking.z).toBeGreaterThan(-0.8);
  expect(walking.z).toBeLessThan(0.8);
  expect(walking.feetY - walking.groundY).toBeGreaterThan(1.5);
  expect(walking.leftGround).toBe(false);

  // Drive the sedan from the ground up the same staircase onto the top platform.
  const driving = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const s = d.state;
    s.walkKeys.clear();
    s.walkPlayerX = -5.5;
    s.walkPlayerZ = -2.2;
    s.walkFeetY = s.groundY;
    s.walkGrounded = true;
    s.walkVelocityY = 0;
    s.walkCarX = -5.2;
    s.walkCarZ = 0;
    s.walkCarY = s.groundY;
    s.walkCarPitch = 0;
    s.walkCarRoll = 0;
    s.walkCarYaw = Math.PI / 2;
    s.walkCarSpeed = 0;
    s.walkCarSteer = 0;
    s.walkCarOccupied = true;
    d.updateWalkCar(0);
    let maxCarY = s.walkCarY;
    let maxPitch = 0;
    const samples = [];
    for (let i = 0; i < 360; i += 1) {
      s.walkKeys.clear();
      if (s.walkCarX < 1.4) s.walkKeys.add('KeyW');
      else if (s.walkCarSpeed > 0.1) s.walkKeys.add('KeyS');
      d.updateWalk(1 / 60);
      maxCarY = Math.max(maxCarY, s.walkCarY);
      maxPitch = Math.max(maxPitch, Math.abs(s.walkCarPitch || 0));
      if (i % 60 === 0) {
        samples.push({
          i,
          x: Number(s.walkCarX.toFixed(2)),
          y: Number(s.walkCarY.toFixed(2)),
          speed: Number(s.walkCarSpeed.toFixed(2)),
          pitch: Number((s.walkCarPitch || 0).toFixed(2)),
        });
      }
    }
    s.walkKeys.clear();
    return {
      x: s.walkCarX,
      z: s.walkCarZ,
      y: s.walkCarY,
      groundY: s.groundY,
      maxCarY,
      maxPitch,
      pitch: s.walkCarPitch || 0,
      roll: s.walkCarRoll || 0,
      speed: s.walkCarSpeed,
      occupied: s.walkCarOccupied,
      samples,
    };
  });
  expect(driving.occupied).toBe(true);
  expect(driving.maxCarY).toBeGreaterThan(driving.groundY + 1.2);
  expect(driving.y).toBeGreaterThan(driving.groundY + 1.5);
  expect(driving.y).toBeLessThan(driving.groundY + 2.1);
  expect(driving.x).toBeGreaterThan(0.9);
  expect(driving.x).toBeLessThan(6);
  expect(Math.abs(driving.z)).toBeLessThan(0.8);
  expect(driving.maxPitch).toBeGreaterThan(0.05);
  expect(Math.abs(driving.pitch)).toBeLessThan(0.25);
  expect(Math.abs(driving.roll)).toBeLessThan(0.2);
  expect(errors).toEqual([]);
});
