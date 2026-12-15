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
  await page.waitForTimeout(1400);
  await page.keyboard.up('w');

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      x: d.state.walkPlayerX,
      z: d.state.walkPlayerZ,
      y: d.state.walkFeetY,
      grounded: d.state.walkGrounded,
      colliders: (d.state.walkColliders || []).map((collider) => ({
        kind: collider.kind,
        minX: collider.minX,
        maxX: collider.maxX,
        minY: collider.minY,
        maxY: collider.maxY,
        minZ: collider.minZ,
        maxZ: collider.maxZ,
      })),
    };
  });

  const wallLeft = wallX - 0.01;
  const wallRight = wallX + 0.01;
  expect(result.colliders.some((collider) => (
    collider.kind === 'model'
    && collider.minX >= wallLeft && collider.maxX <= wallRight
    && collider.maxY >= 4.9
  ))).toBe(true);

  // Player radius stops the body in front of the wall instead of passing through it.
  expect(result.x).toBeGreaterThan(wallX + 0.2);
  expect(result.x).toBeLessThan(wallX + 1.2);
  expect(result.z).toBeCloseTo(0, 1);
  expect(result.grounded).toBe(true);
});

test('hidden model elements and hidden facade sheets are ignored by walk collision', async ({ page }) => {
  test.setTimeout(60000);
  await loadGableFixture(page);
  const wallX = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const wall = d.state.elements.find((element) => {
      const box = new d.THREE.Box3().setFromObject(element.object);
      return box.max.y > 4 && box.max.x - box.min.x < 0.02;
    });
    const box = new d.THREE.Box3().setFromObject(wall.object);
    wall.object.visible = false;
    return box.max.x;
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

  await page.keyboard.down('w');
  await page.waitForTimeout(1300);
  await page.keyboard.up('w');

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      x: d.state.walkPlayerX,
      hasWallCollider: (d.state.walkColliders || []).some((collider) => (
        collider.kind === 'model'
        && collider.maxY >= 4.9
        && Math.abs(collider.maxX - collider.minX) < 0.02
      )),
    };
  });
  expect(result.hasWallCollider).toBe(false);
  expect(result.x).toBeLessThan(wallX - 0.3);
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
    const facadeColliders = d.state.walkColliders.filter((collider) => collider.kind === 'facade');
    const heights = facadeColliders.map((collider) => collider.maxY - collider.minY);
    const row = d.state.facadeRows[0];
    const mesh = row.group.children.find((child) => (
      child.userData.facadeSheet
      && !child.userData.facadeProxy
      && child.visible
    ));
    mesh.visible = false;
    d.buildWalkColliders();
    const afterHide = d.state.walkColliders.filter((collider) => collider.kind === 'facade').length;
    return {
      facadeCount: facadeColliders.length,
      minHeight: Math.min(...heights),
      maxHeight: Math.max(...heights),
      modelCount: d.state.walkColliders.filter((collider) => collider.kind === 'model').length,
      afterHide,
    };
  });

  expect(result.facadeCount).toBe(before.visibleCount);
  expect(result.modelCount).toBeGreaterThan(0);
  expect(result.minHeight).toBeGreaterThan(0.2);
  // Gable sheets are built from 100 m blanks and clipped; colliders must use the clipped bounds.
  expect(result.maxHeight).toBeLessThan(10);
  expect(result.afterHide).toBe(result.facadeCount - 1);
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
  await page.waitForFunction(
    (floor) => globalThis.__holzDebug.state.walkFeetY > floor + 0.25,
    ground,
    { timeout: 1500 },
  );

  const airborne = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      feetY: d.state.walkFeetY,
      grounded: d.state.walkGrounded,
      cameraY: d.camera.position.y,
    };
  });
  expect(airborne.feetY).toBeGreaterThan(ground + 0.25);
  expect(airborne.grounded).toBe(false);
  expect(airborne.cameraY).toBeGreaterThan(ground + 0.5);

  await page.waitForFunction(
    (floor) => {
      const s = globalThis.__holzDebug.state;
      return s.walkGrounded === true && Math.abs(s.walkFeetY - floor) < 0.02;
    },
    ground,
    { timeout: 2500 },
  );

  const landed = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      feetY: d.state.walkFeetY,
      velocityY: d.state.walkVelocityY,
      grounded: d.state.walkGrounded,
    };
  });
  expect(landed.feetY).toBeCloseTo(ground, 2);
  expect(landed.grounded).toBe(true);
  expect(landed.velocityY).toBe(0);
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
      buttonText: globalThis.document.querySelector('#btnWalkView').textContent,
      crosshairOpacity: Number(globalThis.getComputedStyle(globalThis.document.querySelector('#walkCrosshair')).opacity),
    };
  });

  expect(thirdPerson.thirdClass).toBe(true);
  expect(thirdPerson.avatarVisible).toBe(true);
  expect(thirdPerson.meshes).toBeGreaterThan(0);
  expect(thirdPerson.skinned).toBeGreaterThan(0);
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
