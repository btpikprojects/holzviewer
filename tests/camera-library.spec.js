import { test, expect } from '@playwright/test';

async function loadGableFixture(page) {
  await page.addInitScript(() => {
    try { localStorage.setItem('daeStudioLang', 'ru'); } catch {}
  });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean(globalThis.__holzDebug));
  const libraryOpen = await page.evaluate(() => globalThis.document.body.classList.contains('library-open'));
  if (libraryOpen) await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles([
    'tests/fixtures/gable/gable.obj',
    'tests/fixtures/gable/gable.mtl',
  ]);
  await expect(page.locator('body')).toHaveClass(/has-model/, { timeout: 30000 });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.state.tween = null;
    d.camera.position.set(12, 4.2, 1.5);
    d.controls.target.set(5, 2.2, 0);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    if (d.state.panelOpen) globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.waitForTimeout(150);
}

async function projectWorld(page, x, y, z) {
  return page.evaluate(([px, py, pz]) => {
    const d = globalThis.__holzDebug;
    d.camera.updateMatrixWorld(true);
    const v = new d.THREE.Vector3(px, py, pz).project(d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
    };
  }, [x, y, z]);
}

async function projectRecordCenter(page, recordId) {
  return page.evaluate((id) => {
    const d = globalThis.__holzDebug;
    const record = d.state.cameras.find((item) => item.id === id);
    record.group.updateMatrixWorld(true);
    const box = new d.THREE.Box3().setFromObject(record.group);
    const center = box.getCenter(new d.THREE.Vector3()).project(d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (center.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-center.y * 0.5 + 0.5) * rect.height,
    };
  }, recordId);
}

async function placeFromLibrary(page, itemId, point) {
  await page.locator('#btnCameras').click();
  await expect(page.locator('body')).toHaveClass(/camera-open/);
  await page.locator(`.camera-card[data-camera-item="${itemId}"]`).click();
  await expect(page.locator('body')).toHaveClass(/camera-placing/);
  await page.mouse.move(point.x, point.y);
  await page.waitForTimeout(80);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement?.valid === true)).toBe(true);
  await page.mouse.click(point.x, point.y);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement === null)).toBe(true);
}

test('camera library opens from the topbar and lists all six requested cells with previews', async ({ page }) => {
  await page.addInitScript(() => {
    try { localStorage.setItem('daeStudioLang', 'ru'); } catch {}
  });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean(globalThis.__holzDebug));
  if (await page.evaluate(() => globalThis.document.body.classList.contains('library-open'))) {
    await page.locator('#btnLibraryClose').click();
  }

  await expect(page.locator('#btnCameras')).toHaveClass(/library-btn/);
  await expect(page.locator('#btnCameraView')).toHaveClass(/library-btn/);
  await expect(page.locator('#btnCamerasLabel')).toHaveText('Камеры');
  await expect(page.locator('#btnCameraViewLabel')).toHaveText('Виды камер');

  await page.locator('#btnCameras').click();
  await expect(page.locator('body')).toHaveClass(/camera-open/);
  await expect(page.locator('#cameraOverlay')).toHaveAttribute('aria-hidden', 'false');
  await expect(page.locator('#cameraTitle')).toHaveText('Библиотека камер');
  await expect(page.locator('.camera-card')).toHaveCount(6);
  await expect(page.locator('#cameraLibraryCount')).toBeHidden();

  const productNames = (await page.locator('.camera-card-product').allTextContents()).join('\n');
  for (const name of [
    'Hikvision 8MP AcuSense Smart Hybrid Light Fixed Turret Netzwerkkamera DS-2CD2383G2LI2U(2.8mm)(O-STD)',
    'Hikvision DS-1273ZJ130-TRL – Wandarmhalterung für Hikvision-Kameras Produktnummer: DS1273ZJ-130-TRL',
    'Hikvision 8MP 180° Weitwinkel Panorama AcuSense Fixed Turret Netzwerkkamera Produktnummer: DS-2CD2383G2PLISU/SL(180°)(O-STD)',
    'Hikvision DS-1273ZJ140 – Wandarmhalterung für Dome-Kameras Produktnummer: DS1273ZJ-140',
    'Hikvision 12MP Fisheye-Kamera 1,29mm Produktnummer: DS-2CD63C5G1IVS(1.29mm)(O-STD)',
    'Hikvision 8MP MiniDome-Kamera 2,8mm Produktnummer: DS-2CD2586G2IS(2.8mm)(C)',
  ]) {
    expect(productNames).toContain(name);
  }
  await expect(page.locator('.camera-card-thumb img')).toHaveCount(6);
  const imagesLoaded = await page.evaluate(() => [...globalThis.document.querySelectorAll('.camera-card-thumb img')]
    .every((image) => image.complete && image.naturalWidth > 0));
  expect(imagesLoaded).toBe(true);

  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/camera-open/);
  await expect(page.locator('#cameraOverlay')).toHaveAttribute('aria-hidden', 'true');
});

test('placing a turret camera by scene click renders the realistic wide view with sensor-aspect panel', async ({ page }) => {
  await loadGableFixture(page);
  const wallPoint = await projectWorld(page, 5, 2.6, -1.2);
  await placeFromLibrary(page, 'turret-8mp', wallPoint);

  const placed = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const record = d.state.cameras[0];
    return {
      count: d.state.cameras.length,
      itemId: record?.itemId,
      kind: record?.kind,
      hasLens: Boolean(record?.lensNode),
      selected: d.state.cameraSelected === record?.id,
      placing: globalThis.document.body.classList.contains('camera-placing'),
    };
  });
  expect(placed).toEqual({ count: 1, itemId: 'turret-8mp', kind: 'camera', hasLens: true, selected: true, placing: false });
  await expect(page.locator('body')).toHaveClass(/camera-selected/);
  await expect(page.locator('#cameraSelectionLabel')).toContainText('Turret 8 Мп');
  await expect(page.locator('#btnCameraViewCount')).toHaveText('1');

  await page.locator('#btnCameraView').click();
  await expect(page.locator('body')).toHaveClass(/camera-view-open/);
  await expect(page.locator('.camera-tile')).toHaveCount(1);
  await expect(page.locator('.camera-feed-canvas')).toHaveAttribute('width', '1280');
  await expect(page.locator('.camera-feed-canvas')).toHaveAttribute('height', '720');
  await expect(page.locator('.camera-aim-btn')).toHaveCount(5);
  await expect(page.locator('.camera-osd-aim')).toContainText('PAN 0° · TILT 0°');
  await expect(page.locator('.camera-osd-proj')).toContainText('H 108° / V 59°');
  await expect.poll(() => page.evaluate(() => {
    const canvas = globalThis.document.querySelector('.camera-feed-canvas');
    if (!canvas) return false;
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let min = 255;
    let max = 0;
    for (let i = 0; i < data.length; i += 4) {
      const value = (data[i] + data[i + 1] + data[i + 2]) / 3;
      if (value < min) min = value;
      if (value > max) max = value;
    }
    return max - min > 30;
  }), null, { timeout: 10000 }).toBe(true);

  await page.locator('.camera-tile-focus').click();
  await expect(page.locator('#cameraFeeds')).toHaveClass(/has-focus/);
  await expect.poll(() => page.evaluate(() => [...globalThis.document.querySelectorAll('.camera-tile')]
    .filter((tile) => globalThis.getComputedStyle(tile).display !== 'none').length)).toBe(1);
  await page.locator('.camera-tile.is-focused .camera-tile-focus').click();
  await expect(page.locator('#cameraFeeds')).not.toHaveClass(/has-focus/);

  await page.locator('.camera-tile-delete').click();
  await expect(page.locator('.camera-tile')).toHaveCount(0);
  await expect(page.locator('#cameraViewEmpty')).toBeVisible();
  await expect(page.locator('#btnCameraViewCount')).toBeHidden();
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(0);
});

test('mounts hold attached cameras, panorama and fisheye render with their native projections, and placement keys work', async ({ page }) => {
  await loadGableFixture(page);
  await placeFromLibrary(page, 'mount-zj130', await projectWorld(page, 5, 3.6, 0.4));
  const mountId = await page.evaluate(() => globalThis.__holzDebug.state.cameras[0].id);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras[0]?.kind)).toBe('mount');

  const mountCenter = await projectRecordCenter(page, mountId);
  await page.locator('#btnCameras').click();
  await page.locator('.camera-card[data-camera-item="minidome-8mp"]').click();
  await expect(page.locator('body')).toHaveClass(/camera-placing/);
  await page.mouse.move(mountCenter.x, mountCenter.y);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement?.attached === true)).toBe(true);
  await page.mouse.click(mountCenter.x, mountCenter.y);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(2);
  const attachment = await page.evaluate(() => {
    const camera = globalThis.__holzDebug.state.cameras.find((item) => item.kind === 'camera');
    return { itemId: camera.itemId, attachedTo: camera.attachedTo };
  });
  expect(attachment).toEqual({ itemId: 'minidome-8mp', attachedTo: mountId });

  await placeFromLibrary(page, 'fisheye-12mp', await projectWorld(page, 5, 1.7, -1.7));
  await placeFromLibrary(page, 'panorama-180', await projectWorld(page, 5, 2.8, 1.3));
  expect(await page.evaluate(() => globalThis.__holzDebug.state.cameras.map((item) => item.itemId))).toEqual([
    'mount-zj130', 'minidome-8mp', 'fisheye-12mp', 'panorama-180',
  ]);

  // Q/E, arrows and mouse drag aim an adjustable camera; Esc cancels placement.
  await page.locator('#btnCameras').click();
  await page.locator('.camera-card[data-camera-item="turret-8mp"]').click();
  await page.mouse.move(400, 400);
  await page.keyboard.press('q');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement?.aimYaw)).toBeGreaterThan(0.2);
  const yawAfterQ = await page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement.aimYaw);
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement?.aimPitch)).toBeLessThan(-0.2);
  const pitchAfterUp = await page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement.aimPitch);
  await page.mouse.move(430, 410);
  await page.keyboard.down('Alt');
  await page.mouse.down();
  await page.mouse.move(520, 440, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement?.aimYaw)).not.toBe(yawAfterQ);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(4);
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/camera-placing/);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(4);
  expect(pitchAfterUp).toBeLessThan(-0.2);

  await page.locator('#btnCameraView').click();
  await expect(page.locator('.camera-tile')).toHaveCount(3);
  const feeds = await page.evaluate(() => [...globalThis.document.querySelectorAll('.camera-tile')].map((tile) => ({
    id: tile.dataset.cameraId,
    w: tile.querySelector('canvas').width,
    h: tile.querySelector('canvas').height,
    proj: tile.querySelector('.camera-osd-proj').textContent,
    aimButtons: tile.querySelectorAll('.camera-aim-btn').length,
    footer: tile.querySelector('.camera-tile-foot').textContent,
  })));
  expect(feeds.map((feed) => [feed.w, feed.h])).toEqual([[1280, 720], [960, 720], [1280, 568]]);
  expect(feeds.map((feed) => feed.aimButtons)).toEqual([5, 0, 5]);
  expect(feeds[0].proj).toContain('Перспектива');
  expect(feeds[1].proj).toContain('H 180° / V 180°');
  expect(feeds[1].footer).toContain('Фиксированный обзор');
  expect(feeds[2].proj).toContain('Панорама 180°');

  await expect.poll(() => page.evaluate(() => {
    const fisheye = globalThis.document.querySelectorAll('.camera-feed-canvas')[1];
    if (!fisheye) return false;
    const data = fisheye.getContext('2d').getImageData(0, 0, fisheye.width, fisheye.height).data;
    const corner = data[0] + data[1] + data[2];
    const centerIndex = ((fisheye.height >> 1) * fisheye.width + (fisheye.width >> 1)) * 4;
    const center = data[centerIndex] + data[centerIndex + 1] + data[centerIndex + 2];
    return corner === 0 && center > 60;
  }), null, { timeout: 10000 }).toBe(true);

  await page.locator('#cameraFeeds .camera-roll-btn').first().click();
  const rolled = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return d.state.cameras.filter((item) => item.kind === 'camera').map((item) => Math.abs(item.roll || 0));
  });
  expect(rolled[0]).toBeGreaterThan(0.1);
  expect(await page.evaluate(() => [...globalThis.document.querySelectorAll('.camera-tile')].every((tile) => tile.querySelectorAll('.camera-roll-btn').length >= 2))).toBe(true);

  await page.locator('#btnCameraViewClose').click();
  await expect(page.locator('body')).not.toHaveClass(/camera-view-open/);
});

async function placeDirect(page, itemId, position, lookDirection = [-1, 0, 0]) {
  return page.evaluate(({ itemId: id, position: pos, lookDirection: dir }) => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const z = new THREE.Vector3(...dir).normalize();
    const y = new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(y, z).normalize();
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    const record = d.placeCameraObject(id, { position: pos, quaternion });
    d.state.cameras[Math.max(0, d.state.cameras.length - 1)].attachedTo = null;
    return record.id;
  }, { itemId, position, lookDirection });
}

test('placement aim drag, undo and redo work on cameras', async ({ page }) => {
  await loadGableFixture(page);
  const wallPoint = await projectWorld(page, 5, 2.6, -1.2);
  await page.locator('#btnCameras').click();
  await page.locator('.camera-card[data-camera-item="turret-8mp"]').click();
  await expect(page.locator('body')).toHaveClass(/camera-placing/);
  await page.mouse.move(wallPoint.x, wallPoint.y);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement?.valid === true)).toBe(true);

  // Alt+LMB drag while placing turns the camera head instead of placing it.
  await page.mouse.move(wallPoint.x, wallPoint.y);
  await page.keyboard.down('Alt');
  await page.mouse.down();
  await page.mouse.move(wallPoint.x + 80, wallPoint.y + 30, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await expect.poll(() => page.evaluate(() => Math.abs(globalThis.__holzDebug.state.cameraPlacement?.aimYaw || 0))).toBeGreaterThan(0.3);
  const dragged = await page.evaluate(() => ({
    aimYaw: globalThis.__holzDebug.state.cameraPlacement.aimYaw,
    aimPitch: globalThis.__holzDebug.state.cameraPlacement.aimPitch,
    count: globalThis.__holzDebug.state.cameras.length,
  }));
  expect(dragged.count).toBe(0);
  expect(dragged.aimPitch).toBeGreaterThan(0.1);

  // Q/E and arrows also change the aim and stay in sync with the ghost lens.
  await page.keyboard.press('q');
  await page.keyboard.press('ArrowUp');
  const stepped = await page.evaluate(() => ({
    aimYaw: globalThis.__holzDebug.state.cameraPlacement.aimYaw,
    aimPitch: globalThis.__holzDebug.state.cameraPlacement.aimPitch,
  }));
  expect(stepped.aimYaw).toBeGreaterThan(dragged.aimYaw);
  expect(stepped.aimPitch).toBeLessThan(dragged.aimPitch);

  const commitPoint = await projectWorld(page, 5, 2.6, -1.2);
  await page.mouse.click(commitPoint.x, commitPoint.y);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(1);
  const placed = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const record = d.state.cameras[0];
    const worldQuat = record.lensNode.getWorldQuaternion(new d.THREE.Quaternion());
    const baseQuat = record.group.quaternion.clone();
    return {
      id: record.id,
      aimYaw: record.aimYaw,
      aimPitch: record.aimPitch,
      selected: d.state.cameraSelected === record.id,
      aimApplied: Math.abs(worldQuat.angleTo(baseQuat)) > 0.3,
      history: d.state.historyUndo.length,
    };
  });
  expect(placed.aimYaw).toBeCloseTo(stepped.aimYaw, 5);
  expect(placed.aimPitch).toBeCloseTo(stepped.aimPitch, 5);
  expect(placed.selected).toBe(true);
  expect(placed.aimApplied).toBe(true);
  expect(placed.history).toBe(1);

  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(0);
  await page.keyboard.press('Control+y');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(1);
  const redone = await page.evaluate(() => {
    const record = globalThis.__holzDebug.state.cameras[0];
    return { id: record.id, aimYaw: record.aimYaw, aimPitch: record.aimPitch };
  });
  expect(redone.id).toBe(placed.id);
  expect(redone.aimYaw).toBeCloseTo(placed.aimYaw, 5);
  expect(redone.aimPitch).toBeCloseTo(placed.aimPitch, 5);

  // Deleting the camera is undoable and redoable too.
  await expect(page.locator('body')).toHaveClass(/camera-selected/);
  await page.keyboard.press('Delete');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(0);
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(1);
  await page.keyboard.press('Control+Shift+z');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(0);
});

test('adjustable cameras rotate their live view by buttons and dragging, while fisheye stays fixed', async ({ page }) => {
  await loadGableFixture(page);
  const turretId = await placeDirect(page, 'turret-8mp', [12, 3.2, 1.4], [-1, 0, 0]);
  await placeDirect(page, 'fisheye-12mp', [11, 4.6, 0], [-1, 0, 0]);
  await page.evaluate(() => globalThis.__holzDebug.clearCameraSelection());
  await page.locator('#btnCameraView').click();
  await expect(page.locator('.camera-tile')).toHaveCount(2);
  const turretTile = page.locator(`.camera-tile[data-camera-id="${turretId}"]`);
  await expect(turretTile.locator('.camera-feed-screen')).toHaveClass(/is-adjustable/);
  await expect(turretTile.locator('.camera-aim-btn')).toHaveCount(5);
  const fisheyeTile = page.locator('.camera-tile').nth(1);
  await expect(fisheyeTile.locator('.camera-aim-btn')).toHaveCount(0);
  await expect(fisheyeTile.locator('.camera-feed-screen')).not.toHaveClass(/is-adjustable/);
  await expect(fisheyeTile.locator('.camera-tile-foot')).toContainText('Фиксированный обзор');

  const beforeDrag = await turretTile.locator('canvas').evaluate((canvas) => canvas.toDataURL());
  await turretTile.locator('[data-camera-action="aim-right"]').click();
  await expect.poll(() => page.evaluate((id) => {
    const record = globalThis.__holzDebug.state.cameras.find((item) => item.id === id);
    return record.aimYaw;
  }, turretId)).toBeLessThan(-0.2);
  await expect(turretTile.locator('.camera-osd-aim')).toContainText('PAN −15°');
  await expect.poll(async () => turretTile.locator('canvas').evaluate((canvas) => canvas.toDataURL())).not.toBe(beforeDrag);

  // Undo/redo inside the camera view window.
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate((id) => {
    const record = globalThis.__holzDebug.state.cameras.find((item) => item.id === id);
    return record.aimYaw;
  }, turretId)).toBe(0);
  await page.keyboard.press('Control+y');
  await expect.poll(() => page.evaluate((id) => {
    const record = globalThis.__holzDebug.state.cameras.find((item) => item.id === id);
    return record.aimYaw;
  }, turretId)).toBeLessThan(-0.2);

  // Dragging the picture pans and tilts the camera aim.
  const box = await turretTile.locator('.camera-feed-screen').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2 - 25, { steps: 5 });
  await page.mouse.up();
  const dragged = await page.evaluate((id) => {
    const record = globalThis.__holzDebug.state.cameras.find((item) => item.id === id);
    return { aimYaw: record.aimYaw, aimPitch: record.aimPitch };
  }, turretId);
  expect(dragged.aimYaw).toBeGreaterThan(-0.2);
  expect(dragged.aimPitch).toBeLessThan(-0.05);
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate((id) => {
    const record = globalThis.__holzDebug.state.cameras.find((item) => item.id === id);
    return record.aimPitch;
  }, turretId)).toBe(0);

  // Fisheye has a fixed view: dragging does nothing.
  const fisheyeBox = await fisheyeTile.locator('.camera-feed-screen').boundingBox();
  await page.mouse.move(fisheyeBox.x + fisheyeBox.width / 2, fisheyeBox.y + fisheyeBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(fisheyeBox.x + fisheyeBox.width / 2 + 40, fisheyeBox.y + fisheyeBox.height / 2 + 20, { steps: 4 });
  await page.mouse.up();
  const fisheyeAim = await page.evaluate((id) => {
    const record = globalThis.__holzDebug.state.cameras.find((item) => item.itemId === 'fisheye-12mp');
    return { aimYaw: record.aimYaw, aimPitch: record.aimPitch, id };
  }, turretId);
  expect(fisheyeAim.aimYaw).toBe(0);
  expect(fisheyeAim.aimPitch).toBe(0);
  await expect(fisheyeTile.locator('.camera-osd-aim')).toHaveCount(0);
});

test('coverage preview starts at each lens, follows aim and is clipped by obstacles', async ({ page }) => {
  await loadGableFixture(page);
  const turretId = await placeDirect(page, 'turret-8mp', [12, 3.2, 1.4], [-1, 0, 0]);
  const panoramaId = await placeDirect(page, 'panorama-180', [12, 3.4, -1.8], [-1, 0, 0]);
  const fisheyeId = await placeDirect(page, 'fisheye-12mp', [11, 4.8, 0], [-1, 0, 0]);
  await page.evaluate(() => globalThis.__holzDebug.clearCameraSelection());

  await page.locator('#btnCameraCoverage').click();
  await expect(page.locator('body')).toHaveClass(/camera-coverage-on/);
  await expect(page.locator('#cameraCoverageHud')).toBeVisible();
  await expect(page.locator('#cameraCoverageText')).toContainText('Радиус обзора:');
  await expect(page.locator('#cameraCoverageText')).toContainText('камер: 3');

  const report = await page.evaluate((ids) => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const radius = d.cameraCoverageRadius();
    const results = [];
    for (const id of ids) {
      const record = d.state.cameras.find((item) => item.id === id);
      const overlay = d.cameraCoverageGroup.children.find((item) => item.userData.cameraId === id);
      record.group.updateMatrixWorld(true);
      const lensPosition = record.lensNode.getWorldPosition(new THREE.Vector3());
      const lensQuaternion = record.lensNode.getWorldQuaternion(new THREE.Quaternion());
      const positionError = overlay ? overlay.position.distanceTo(lensPosition) : Infinity;
      const angleError = overlay ? overlay.quaternion.angleTo(lensQuaternion) : Infinity;
      const lineGeometry = overlay?.children.find((child) => child.isLineSegments)?.geometry;
      const fillGeometry = overlay?.children.find((child) => child.isMesh)?.geometry;
      const distances = (geometry) => {
        const position = geometry.attributes.position;
        const v = new THREE.Vector3();
        let min = Infinity;
        let max = -Infinity;
        for (let i = 0; i < position.count; i += 1) {
          v.fromBufferAttribute(position, i);
          const length = v.length();
          if (length < min) min = length;
          if (length > max) max = length;
        }
        return { min, max };
      };
      let axisTip = 0;
      if (lineGeometry) {
        const position = lineGeometry.attributes.position;
        const v = new THREE.Vector3();
        for (let i = 0; i < position.count; i += 1) {
          v.fromBufferAttribute(position, i);
          if (Math.abs(v.x) < 1e-4 && Math.abs(v.y) < 1e-4 && v.z > axisTip) axisTip = v.z;
        }
      }
      results.push({
        id,
        positionError,
        angleError,
        lineDistances: lineGeometry ? distances(lineGeometry) : null,
        fillDistances: fillGeometry ? distances(fillGeometry) : null,
        axisTip,
        radius,
      });
    }
    return {
      results,
      overlays: d.cameraCoverageGroup.children.length,
      groupVisible: d.cameraCoverageGroup.visible,
      hudHidden: globalThis.document.querySelector('#cameraCoverageHud').hidden,
    };
  }, [turretId, panoramaId, fisheyeId]);

  expect(report.overlays).toBe(3);
  expect(report.groupVisible).toBe(true);
  expect(report.hudHidden).toBe(false);
  for (const result of report.results) {
    expect(result.positionError).toBeLessThan(1e-4);
    expect(result.angleError).toBeLessThan(1e-4);
    expect(result.lineDistances).not.toBeNull();
    expect(result.lineDistances.min).toBeLessThan(1e-4);
    expect(result.lineDistances.max).toBeLessThanOrEqual(result.radius + 1e-3);
    expect(result.fillDistances.max).toBeLessThanOrEqual(result.radius + 1e-3);
    // The gable wall and ground cut the coverage well before the free radius.
    expect(result.fillDistances.min).toBeLessThan(result.radius * 0.95);
    expect(result.axisTip).toBeGreaterThan(0.5);
    expect(result.axisTip).toBeLessThan(result.radius * 0.9);
  }

  // Rotating the camera aim rebuilds clipped coverage and keeps its origin on the lens.
  const beforeAngle = await page.evaluate((id) => {
    const d = globalThis.__holzDebug;
    const record = d.state.cameras.find((item) => item.id === id);
    d.applyCameraAimLive(record, 0.5, -0.15);
    d.updateCameraCoverageOverlays();
    const overlay = d.cameraCoverageGroup.children.find((item) => item.userData.cameraId === id);
    record.group.updateMatrixWorld(true);
    const lensQuat = record.lensNode.getWorldQuaternion(new d.THREE.Quaternion());
    return overlay.quaternion.angleTo(lensQuat);
  }, turretId);
  expect(beforeAngle).toBeLessThan(1e-4);

  const clippedAxisTip = report.results.find((result) => result.id === turretId).axisTip;
  const axisClipping = await page.evaluate((id) => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const radius = d.cameraCoverageRadius();
    const record = d.state.cameras.find((item) => item.id === id);
    const readAxis = () => {
      const overlay = d.cameraCoverageGroup.children.find((item) => item.userData.cameraId === id);
      const geometry = overlay?.children.find((child) => child.isLineSegments)?.geometry;
      if (!geometry) return 0;
      const position = geometry.attributes.position;
      const v = new THREE.Vector3();
      let tip = 0;
      for (let i = 0; i < position.count; i += 1) {
        v.fromBufferAttribute(position, i);
        if (Math.abs(v.x) < 1e-4 && Math.abs(v.y) < 1e-4 && v.z > tip) tip = v.z;
      }
      return tip;
    };
    d.applyCameraAimLive(record, Math.PI, 0);
    d.updateCameraCoverageOverlays();
    const unobstructed = readAxis();
    return { unobstructed, radius };
  }, turretId);
  expect(clippedAxisTip).toBeLessThan(axisClipping.radius * 0.9);
  expect(axisClipping.unobstructed).toBeCloseTo(axisClipping.radius, 2);

  // Camera frames themselves never show the coverage overlay.
  await page.locator('#btnCameraView').click();
  await expect(page.locator('body')).toHaveClass(/camera-view-open/);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.cameraCoverageGroup.visible === true && globalThis.document.querySelectorAll('.camera-feed-canvas').length === 3)).toBe(true);
  const canvasBefore = await page.locator('.camera-feed-canvas').first().evaluate((canvas) => canvas.toDataURL());
  await page.locator('#btnCameraViewClose').click();
  await expect(page.locator('body')).not.toHaveClass(/camera-view-open/);
  expect(canvasBefore.length).toBeGreaterThan(1000);

  // Live aim changes rebuild the clipped overlay in the animation loop.
  await page.evaluate((id) => {
    const d = globalThis.__holzDebug;
    const record = d.state.cameras.find((item) => item.id === id);
    d.applyCameraAimLive(record, 0, 0);
  }, turretId);
  await expect.poll(() => page.evaluate((id) => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const overlay = d.cameraCoverageGroup.children.find((item) => item.userData.cameraId === id);
    const geometry = overlay?.children.find((child) => child.isLineSegments)?.geometry;
    if (!geometry) return 1;
    const position = geometry.attributes.position;
    const v = new THREE.Vector3();
    let tip = 0;
    for (let i = 0; i < position.count; i += 1) {
      v.fromBufferAttribute(position, i);
      if (Math.abs(v.x) < 1e-4 && Math.abs(v.y) < 1e-4 && v.z > tip) tip = v.z;
    }
    return tip / d.cameraCoverageRadius();
  }, turretId), null, { timeout: 10000 }).toBeLessThan(0.9);

  await page.locator('#cameraCoverageClose').click();
  await expect(page.locator('body')).not.toHaveClass(/camera-coverage-on/);
  await expect(page.locator('#cameraCoverageHud')).toBeHidden();
  expect(await page.evaluate(() => globalThis.__holzDebug.cameraCoverageGroup.visible)).toBe(false);
});

test('camera view rotates with Alt+LMB while placing, plain LMB orbits the scene, and Alt+Shift+LMB rolls', async ({ page }) => {
  await loadGableFixture(page);
  const wallPoint = await projectWorld(page, 5, 2.2, 0.8);
  await page.locator('#btnCameras').click();
  await page.locator('.camera-card[data-camera-item="turret-8mp"]').click();
  await expect(page.locator('body')).toHaveClass(/camera-placing/);
  await page.mouse.move(wallPoint.x, wallPoint.y);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement?.valid === true)).toBe(true);

  const viewBefore = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      position: d.camera.position.toArray(),
      quaternion: d.camera.quaternion.toArray(),
    };
  });

  // Plain LMB drag during placement rotates the 3D view and keeps placement active.
  await page.mouse.down();
  await page.mouse.move(wallPoint.x + 70, wallPoint.y + 30, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate((before) => {
    const d = globalThis.__holzDebug;
    return d.camera.position.toArray().some((value, index) => Math.abs(value - before.position[index]) > 0.05)
      || d.camera.quaternion.toArray().some((value, index) => Math.abs(value - before.quaternion[index]) > 0.01);
  }, viewBefore)).toBe(true);
  const afterOrbit = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      aimYaw: d.state.cameraPlacement?.aimYaw || 0,
      aimPitch: d.state.cameraPlacement?.aimPitch || 0,
      count: d.state.cameras.length,
      placing: globalThis.document.body.classList.contains('camera-placing'),
    };
  });
  expect(afterOrbit).toEqual({ aimYaw: 0, aimPitch: 0, count: 0, placing: true });

  // Alt+LMB rotates the camera view (aim) instead of orbiting the scene.
  const point = await projectWorld(page, 5, 2.2, 0.8);
  await page.mouse.move(point.x, point.y);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement?.valid === true)).toBe(true);
  const orbitPosition = await page.evaluate(() => globalThis.__holzDebug.camera.position.toArray());
  await page.keyboard.down('Alt');
  await page.mouse.down();
  await page.mouse.move(point.x + 70, point.y + 28, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await expect.poll(() => page.evaluate(() => Math.abs(globalThis.__holzDebug.state.cameraPlacement?.aimYaw || 0))).toBeGreaterThan(0.3);
  const afterAim = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      aimYaw: d.state.cameraPlacement.aimYaw,
      aimPitch: d.state.cameraPlacement.aimPitch,
      count: d.state.cameras.length,
      orbit: d.camera.position.toArray(),
    };
  });
  expect(afterAim.aimPitch).toBeGreaterThan(0.1);
  expect(afterAim.count).toBe(0);
  expect(afterAim.orbit.every((value, index) => Math.abs(value - orbitPosition[index]) < 1e-6)).toBe(true);

  // Alt+Shift+LMB spins every camera around its optical axis (roll) during placement.
  await page.mouse.move(point.x + 20, point.y + 20);
  await page.keyboard.down('Alt');
  await page.keyboard.down('Shift');
  await page.mouse.down();
  await page.mouse.move(point.x + 100, point.y + 20, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await page.keyboard.up('Alt');
  await expect.poll(() => page.evaluate(() => Math.abs(globalThis.__holzDebug.state.cameraPlacement?.roll || 0))).toBeGreaterThan(0.2);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement.aimYaw)).toBeCloseTo(afterAim.aimYaw, 5);

  const placementRoll = await page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement.roll);
  await page.mouse.click(point.x, point.y);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(1);
  const placed = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const record = d.state.cameras[0];
    return {
      aimYaw: record.aimYaw,
      aimPitch: record.aimPitch,
      roll: record.roll,
      selected: d.state.cameraSelected === record.id,
    };
  });
  expect(placed.aimYaw).toBeCloseTo(afterAim.aimYaw, 5);
  expect(placed.aimPitch).toBeCloseTo(afterAim.aimPitch, 5);
  expect(placed.roll).toBeCloseTo(placementRoll, 5);
  expect(placed.selected).toBe(true);
});

test('all cameras roll around their axis after reselecting, rotate view with Alt+LMB, and can be moved', async ({ page }) => {
  await loadGableFixture(page);
  await placeFromLibrary(page, 'turret-8mp', await projectWorld(page, 5, 2.4, -1.0));
  const recordId = await page.evaluate(() => globalThis.__holzDebug.state.cameras[0].id);
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/camera-selected/);

  const center = await projectRecordCenter(page, recordId);
  await page.mouse.click(center.x, center.y);
  await expect(page.locator('body')).toHaveClass(/camera-selected/);
  await expect(page.locator('#btnCameraSelectedMove')).toBeVisible();
  await expect(page.locator('#btnCameraSelectedRollLeft')).toBeVisible();
  await expect(page.locator('#btnCameraSelectedRollRight')).toBeVisible();

  await page.locator('#btnCameraSelectedRollRight').click();
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras[0].roll || 0)).toBeGreaterThan(0.2);
  await page.locator('#btnCameraSelectedRollLeft').click();
  await expect.poll(() => page.evaluate(() => Math.abs(globalThis.__holzDebug.state.cameras[0].roll || 0))).toBeLessThan(1e-6);

  // Alt+Shift+LMB rolls the reselected camera around its own axis on the canvas.
  await page.keyboard.down('Alt');
  await page.keyboard.down('Shift');
  await page.mouse.move(620, 360);
  await page.mouse.down();
  await page.mouse.move(700, 360, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await page.keyboard.up('Alt');
  await expect.poll(() => page.evaluate(() => Math.abs(globalThis.__holzDebug.state.cameras[0].roll || 0))).toBeGreaterThan(0.2);
  const rollBeforeAim = await page.evaluate(() => globalThis.__holzDebug.state.cameras[0].roll);

  // Alt+LMB rotates the selected camera view without orbiting the scene.
  const beforeAim = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      aimYaw: d.state.cameras[0].aimYaw || 0,
      aimPitch: d.state.cameras[0].aimPitch || 0,
      orbit: d.camera.position.toArray(),
    };
  });
  await page.keyboard.down('Alt');
  await page.mouse.move(620, 360);
  await page.mouse.down();
  await page.mouse.move(700, 390, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await expect.poll(() => page.evaluate((before) => {
    const record = globalThis.__holzDebug.state.cameras[0];
    return Math.abs((record.aimYaw || 0) - before.aimYaw) > 0.3 && Math.abs((record.aimPitch || 0) - before.aimPitch) > 0.1;
  }, beforeAim)).toBe(true);
  const afterAim = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      roll: d.state.cameras[0].roll,
      orbit: d.camera.position.toArray(),
    };
  });
  expect(afterAim.roll).toBeCloseTo(rollBeforeAim, 6);
  expect(afterAim.orbit.every((value, index) => Math.abs(value - beforeAim.orbit[index]) < 1e-6)).toBe(true);

  // Reposition the camera through the selection bar without creating a second record.
  const oldPosition = await page.evaluate(() => globalThis.__holzDebug.state.cameras[0].group.position.toArray());
  await page.locator('#btnCameraSelectedMove').click();
  await expect(page.locator('body')).toHaveClass(/camera-placing/);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.cameras[0].group.visible)).toBe(false);
  const newPoint = await projectWorld(page, 5, 2.2, 0.9);
  await page.mouse.move(newPoint.x, newPoint.y);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement?.valid === true)).toBe(true);
  const historyBefore = await page.evaluate(() => globalThis.__holzDebug.state.historyUndo.length);
  await page.mouse.click(newPoint.x, newPoint.y);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement === null)).toBe(true);
  const moved = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const record = d.state.cameras[0];
    return {
      id: record.id,
      count: d.state.cameras.length,
      position: record.group.position.toArray(),
      visible: record.group.visible,
      selected: d.state.cameraSelected === record.id,
      history: d.state.historyUndo.length,
    };
  });
  expect(moved.id).toBe(recordId);
  expect(moved.count).toBe(1);
  expect(moved.visible).toBe(true);
  expect(moved.selected).toBe(true);
  expect(moved.history).toBe(historyBefore + 1);
  expect(Math.hypot(...moved.position.map((value, index) => value - oldPosition[index]))).toBeGreaterThan(0.1);

  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(({ id, oldPosition: old }) => {
    const record = globalThis.__holzDebug.state.cameras.find((item) => item.id === id);
    if (!record) return false;
    return Math.hypot(...record.group.position.toArray().map((value, index) => value - old[index])) < 1e-4;
  }, { id: recordId, oldPosition })).toBe(true);
});

test('all camera types rotate their base around local Z a full 360° and use swapped pan/tilt limits', async ({ page }) => {
  await loadGableFixture(page);
  const ids = {
    turret: await placeDirect(page, 'turret-8mp', [5, 2.6, -1.4], [-1, 0, 0]),
    panorama: await placeDirect(page, 'panorama-180', [5, 2.4, 1.2], [-1, 0, 0]),
    fisheye: await placeDirect(page, 'fisheye-12mp', [5, 1.8, -0.2], [-1, 0, 0]),
    minidome: await placeDirect(page, 'minidome-8mp', [5, 2.0, 0.6], [-1, 0, 0]),
  };

  const limits = await page.evaluate((cameraIds) => {
    const d = globalThis.__holzDebug;
    const result = {};
    for (const [name, id] of Object.entries(cameraIds)) {
      const record = d.state.cameras.find((item) => item.id === id);
      d.applyCameraAimLive(record, 10, 10, 0);
      const max = { pan: record.aimYaw, tilt: record.aimPitch };
      d.applyCameraAimLive(record, -10, -10, 0);
      const min = { pan: record.aimYaw, tilt: record.aimPitch };
      d.applyCameraAimLive(record, 0, 0, 0);
      result[name] = { max, min };
    }
    return result;
  }, ids);
  const toDeg = (radians) => (radians * 180) / Math.PI;
  expect(toDeg(limits.turret.max.pan)).toBeCloseTo(45, 5);
  expect(toDeg(limits.turret.min.pan)).toBeCloseTo(-35, 5);
  expect(toDeg(limits.turret.max.tilt)).toBeCloseTo(180, 5);
  expect(toDeg(limits.turret.min.tilt)).toBeCloseTo(-180, 5);
  expect(toDeg(limits.panorama.max.pan)).toBeCloseTo(15, 5);
  expect(toDeg(limits.panorama.min.pan)).toBeCloseTo(-15, 5);
  expect(toDeg(limits.panorama.max.tilt)).toBeCloseTo(45, 5);
  expect(toDeg(limits.panorama.min.tilt)).toBeCloseTo(-45, 5);
  expect(toDeg(limits.minidome.max.pan)).toBeCloseTo(45, 5);
  expect(toDeg(limits.minidome.min.pan)).toBeCloseTo(-35, 5);
  expect(toDeg(limits.minidome.max.tilt)).toBeCloseTo(180, 5);
  expect(toDeg(limits.minidome.min.tilt)).toBeCloseTo(-180, 5);
  expect(limits.fisheye.max).toEqual({ pan: 0, tilt: 0 });
  expect(limits.fisheye.min).toEqual({ pan: 0, tilt: 0 });

  await page.evaluate(() => globalThis.__holzDebug.clearCameraSelection?.());
  await page.locator('#btnCameraView').click();
  await expect(page.locator('.camera-tile')).toHaveCount(4);
  const snapshot = (cameraIds) => page.evaluate((map) => {
    const d = globalThis.__holzDebug;
    const state = {};
    for (const [name, id] of Object.entries(map)) {
      const record = d.state.cameras.find((item) => item.id === id);
      record.group.updateMatrixWorld(true);
      const head = record.group.userData.aimHead || null;
      const mode = record.group.userData.aimMode || null;
      state[name] = {
        anchor: record.anchorQuaternion.toArray(),
        group: record.group.quaternion.toArray(),
        lens: record.lensNode.getWorldQuaternion(new d.THREE.Quaternion()).toArray(),
        head: head ? (mode === 'head'
          ? [head.rotation.x, head.rotation.y, head.rotation.z, head.rotation.order]
          : head.quaternion.toArray()) : null,
      };
    }
    return state;
  }, cameraIds);
  const before = await snapshot(ids);

  // Every live-view tile exposes a base rotation button; one click rotates the
  // whole base around local Z without changing the head/lens pan/tilt angles.
  for (const id of Object.values(ids)) {
    const tile = page.locator(`.camera-tile[data-camera-id="${id}"]`);
    await expect(tile.locator('[data-camera-action="roll-right"]')).toBeVisible();
    await tile.locator('[data-camera-action="roll-right"]').click();
  }
  await expect.poll(() => page.evaluate((cameraIds) => Object.values(cameraIds).every((id) => {
    const record = globalThis.__holzDebug.state.cameras.find((item) => item.id === id);
    return Math.abs((record?.roll || 0) - Math.PI / 12) < 1e-5;
  }), ids)).toBe(true);

  const afterStep = await page.evaluate(({ cameraIds, initial }) => {
    const d = globalThis.__holzDebug;
    const out = {};
    for (const [name, id] of Object.entries(cameraIds)) {
      const record = d.state.cameras.find((item) => item.id === id);
      record.group.updateMatrixWorld(true);
      const anchor = new d.THREE.Quaternion().fromArray(initial[name].anchor);
      const rollQ = new d.THREE.Quaternion().setFromAxisAngle(new d.THREE.Vector3(0, 0, 1), record.roll);
      const expected = anchor.clone().multiply(rollQ).normalize();
      const lens = record.lensNode.getWorldQuaternion(new d.THREE.Quaternion());
      const previousLens = new d.THREE.Quaternion().fromArray(initial[name].lens);
      const head = record.group.userData.aimHead || null;
      const mode = record.group.userData.aimMode || null;
      const headNow = head ? (mode === 'head'
        ? [head.rotation.x, head.rotation.y, head.rotation.z, head.rotation.order]
        : head.quaternion.toArray()) : null;
      const headSame = JSON.stringify(headNow) === JSON.stringify(initial[name].head)
        || (headNow && initial[name].head && headNow.every((value, index) => Math.abs(value - initial[name].head[index]) < 1e-6));
      out[name] = {
        roll: record.roll,
        baseMatchesAnchorZ: record.group.quaternion.angleTo(expected) < 1e-4,
        baseRotated: record.group.quaternion.angleTo(anchor) > 0.2,
        lensRotated: lens.angleTo(previousLens) > 0.2,
        headSame,
      };
    }
    return out;
  }, { cameraIds: ids, initial: before });
  for (const name of Object.keys(ids)) {
    expect(afterStep[name].roll).toBeCloseTo(Math.PI / 12, 5);
    expect(afterStep[name].baseMatchesAnchorZ).toBe(true);
    expect(afterStep[name].baseRotated).toBe(true);
    expect(afterStep[name].lensRotated).toBe(true);
    expect(afterStep[name].headSame).toBe(true);
  }

  // Rotation is not clamped at 360°: 2π returns the original base orientation,
  // and 3π/2 (270°) / 2π + π/2 (450°) are both accepted.
  const fullTurn = await page.evaluate((cameraIds) => {
    const d = globalThis.__holzDebug;
    const out = {};
    for (const [name, id] of Object.entries(cameraIds)) {
      const record = d.state.cameras.find((item) => item.id === id);
      if (!record) continue;
      const anchor = record.anchorQuaternion.clone();
      d.applyCameraAimLive(record, 0, 0, 2 * Math.PI);
      record.group.updateMatrixWorld(true);
      const fullAngle = record.group.quaternion.angleTo(anchor);
      const fullRoll = record.roll;
      d.applyCameraAimLive(record, 0, 0, 2 * Math.PI + Math.PI / 2);
      record.group.updateMatrixWorld(true);
      const extraRoll = record.roll;
      const extraAngle = record.group.quaternion.angleTo(anchor);
      d.applyCameraAimLive(record, 0, 0, 0);
      out[name] = { fullAngle, fullRoll, extraRoll, extraAngle };
    }
    return out;
  }, ids);
  for (const name of Object.keys(ids)) {
    expect(fullTurn[name].fullRoll).toBeCloseTo(2 * Math.PI, 5);
    expect(fullTurn[name].fullAngle).toBeLessThan(1e-4);
    expect(fullTurn[name].extraRoll).toBeCloseTo(2 * Math.PI + Math.PI / 2, 5);
    expect(fullTurn[name].extraAngle).toBeGreaterThan(0.5);
  }
  await page.locator('#btnCameraViewClose').click();
});

test('placed camera or mount can be selected in 3D and removed with Delete', async ({ page }) => {
  await loadGableFixture(page);
  await placeFromLibrary(page, 'fisheye-12mp', await projectWorld(page, 5, 2.0, -1.8));
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/camera-selected/);

  const recordId = await page.evaluate(() => globalThis.__holzDebug.state.cameras[0].id);
  const center = await projectRecordCenter(page, recordId);
  await page.mouse.click(center.x, center.y);
  await expect(page.locator('body')).toHaveClass(/camera-selected/);
  await expect(page.locator('#cameraSelectionLabel')).toContainText('Fisheye 12 Мп');

  await page.keyboard.press('Delete');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(0);
  await expect(page.locator('body')).not.toHaveClass(/camera-selected/);
  await expect(page.locator('#btnCameraViewCount')).toBeHidden();
});

test('undo and redo restore mount attachment state', async ({ page }) => {
  await loadGableFixture(page);
  await placeFromLibrary(page, 'mount-zj140', await projectWorld(page, 5, 3.6, 0.4));
  const mountId = await page.evaluate(() => globalThis.__holzDebug.state.cameras[0].id);
  const mountCenter = await projectRecordCenter(page, mountId);
  await page.locator('#btnCameras').click();
  await page.locator('.camera-card[data-camera-item="fisheye-12mp"]').click();
  await page.mouse.move(mountCenter.x, mountCenter.y);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameraPlacement?.attached === true)).toBe(true);
  await page.mouse.click(mountCenter.x, mountCenter.y);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(2);
  const attachedId = await page.evaluate(() => globalThis.__holzDebug.state.cameras.find((item) => item.kind === 'camera').id);

  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(1);
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(0);
  await page.keyboard.press('Control+y');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(1);
  await page.keyboard.press('Control+y');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.cameras.length)).toBe(2);
  const restored = await page.evaluate(() => globalThis.__holzDebug.state.cameras.map((item) => ({
    id: item.id,
    attachedTo: item.attachedTo,
  })));
  expect(restored).toEqual([
    { id: mountId, attachedTo: null },
    { id: attachedId, attachedTo: mountId },
  ]);
});
