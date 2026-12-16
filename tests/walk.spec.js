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

test('walk mode renders an animated suited third-person character and V toggles the view', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await loadGableFixture(page);
  await enterWalkMode(page);

  await expect(page.locator('#btnWalkView')).toBeVisible();
  await expect(page.locator('body')).toHaveClass(/walk-third-person/);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.walkCharacterLoaded === true,
    null,
    { timeout: 20000 },
  );
  await page.waitForTimeout(250);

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

  // V switches to first person: the avatar is hidden and the camera is at eye height.
  await page.keyboard.press('v');
  await page.waitForTimeout(350);
  const firstPerson = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const group = d.walkCharacterGroup;
    const dx = d.camera.position.x - d.state.walkPlayerX;
    const dz = d.camera.position.z - d.state.walkPlayerZ;
    return {
      thirdClass: globalThis.document.body.classList.contains('walk-third-person'),
      avatarVisible: group.visible,
      cameraHorizontal: Math.hypot(dx, dz),
      cameraEye: d.camera.position.y - d.state.walkFeetY,
      animation: d.state.walkAnimation,
      buttonText: globalThis.document.querySelector('#btnWalkView').textContent,
      crosshairOpacity: Number(globalThis.getComputedStyle(globalThis.document.querySelector('#walkCrosshair')).opacity),
    };
  });
  expect(firstPerson.thirdClass).toBe(false);
  expect(firstPerson.avatarVisible).toBe(false);
  expect(firstPerson.cameraHorizontal).toBeLessThan(0.15);
  expect(firstPerson.cameraEye).toBeGreaterThan(1.4);
  expect(firstPerson.cameraEye).toBeLessThan(1.9);
  expect(firstPerson.animation).toBe('idle');
  expect(firstPerson.buttonText).not.toBe(thirdPerson.buttonText);
  expect(firstPerson.crosshairOpacity).toBeGreaterThan(0.5);

  // The HUD button switches back to third person (pointer lock keeps the cursor captured).
  await page.evaluate(() => globalThis.document.exitPointerLock?.());
  await page.waitForTimeout(150);
  await page.locator('#btnWalkView').click();
  await page.waitForTimeout(250);
  const backToThird = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      thirdClass: globalThis.document.body.classList.contains('walk-third-person'),
      avatarVisible: d.walkCharacterGroup.visible,
      buttonText: globalThis.document.querySelector('#btnWalkView').textContent,
    };
  });
  expect(backToThird.thirdClass).toBe(true);
  expect(backToThird.avatarVisible).toBe(true);
  expect(backToThird.buttonText).toBe(thirdPerson.buttonText);
  expect(errors).toEqual([]);
});
