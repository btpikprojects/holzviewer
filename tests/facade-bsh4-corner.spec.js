import { test, expect } from '@playwright/test';
import { loadGableFixture } from './helpers/facade-ui.js';

test('BSH4 places manually on any model element, not just a Blende', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);

  const card = page.locator('.facade-card').filter({ hasText: 'BSH4' }).first();
  const manualButton = card.locator('.facade-manual-wall-btn');
  await expect(manualButton).toHaveCount(1);
  await manualButton.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeWallManualMode === true,
    null,
    { timeout: 15000 },
  );

  const setup = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 3, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x9c744c }),
    );
    mesh.name = 'Holzbrett';
    mesh.position.set(5.36, 1.8, 0);
    mesh.updateWorldMatrix(true, true);
    d.modelHolder.add(mesh);
    const element = {
      object: mesh,
      name: 'Holzbrett',
      group: { label: 'Holz' },
      row: globalThis.document.createElement('div'),
      triangles: 12,
    };
    d.state.elements.push(element);
    d.state.unbatchedElements.push(element);
    d.state.elementByObject.set(mesh, element);

    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.state.tween = null;
    d.camera.position.set(15, 1.8, 0);
    d.controls.target.set(5.42, 1.8, 0);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);
    d.renderer.render(d.scene, d.camera);

    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    const a = project(new THREE.Vector3(5.42, 1.8, -0.35));
    const b = project(new THREE.Vector3(5.42, 1.8, 0.35));
    d.handleFacadeClick(a.x, a.y);
    return {
      b,
      elementId: d.state.facadeElement?.id || null,
      stage: d.state.facadeWallManualStage,
      startPoint: d.state.facadeWallManual?.startHit?.point?.toArray?.() || null,
      startElement: d.state.facadeWallManual?.startHit?.element?.name || null,
    };
  });

  expect(setup.elementId).toBe('bsh4');
  expect(setup.stage).toBe('second');
  expect(setup.startElement).toBe('Holzbrett');
  expect(setup.startPoint[0]).toBeGreaterThan(5.3);

  await page.evaluate((point) => {
    globalThis.__holzDebug.handleFacadeClick(point.x, point.y);
  }, setup.b);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.facadeWallManualStage === 'height',
    null,
    { timeout: 15000 },
  );
  await expect(page.locator('#facadeHeightPanel')).toBeVisible();
  await page.locator('#facadeHeightInput').fill('2000');
  await page.locator('#facadeHeightInput').dispatchEvent('input');
  await page.locator('#btnFacadeHeightApply').click();
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const placed = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    const meshes = row.group.children.filter((child) => child.isMesh && child.userData?.facadeSheet);
    return {
      mode: d.state.facadeWallManualMode,
      elementId: params.elementId,
      manualWall: params.manualWall,
      manualHeight: params.manualHeight,
      width: params.width,
      effectiveWidth: params.effectiveWidth,
      length: params.length,
      origin: params.origin,
      axisZ: params.axisZ,
      meshes: meshes.length,
    };
  });
  expect(placed.mode).toBe(false);
  expect(placed.elementId).toBe('bsh4');
  expect(placed.manualWall).toBe(true);
  expect(placed.manualHeight).toBeCloseTo(2, 2);
  expect(placed.width).toBeCloseTo(1.1293, 3);
  expect(placed.effectiveWidth).toBeCloseTo(1.0804, 3);
  expect(placed.length).toBeGreaterThan(0.5);
  expect(placed.origin[0]).toBeGreaterThan(5.3);
  expect(placed.axisZ[0]).toBeGreaterThan(0.9);
  expect(placed.meshes).toBeGreaterThan(0);

  const restored = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    const row = d.state.facadeRows[0];
    return {
      rows: d.state.facadeRows.length,
      elementId: row?.params?.elementId || null,
      manualWall: row?.params?.manualWall === true,
      manualHeight: row?.params?.manualHeight ?? null,
      originX: row?.params?.origin?.[0] ?? null,
      sheets: row?.group?.children?.filter((child) => child.userData?.facadeSheet).length || 0,
    };
  });
  expect(restored.rows).toBe(1);
  expect(restored.elementId).toBe('bsh4');
  expect(restored.manualWall).toBe(true);
  expect(restored.manualHeight).toBeCloseTo(2, 2);
  expect(restored.originX).toBeGreaterThan(5.3);
  expect(restored.sheets).toBeGreaterThan(0);
});

test('Profil Außenecke highlights hovered and picked sheets and clears after placement', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await page.waitForTimeout(1000);
  await page.locator('#btnLibraryClose').click();
  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await expect(page.locator('body')).toHaveClass(/has-model/);
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await page.locator('.facade-card').filter({ hasText: 'Profil Außenecke' }).click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeOuterCornerMode === true,
    null,
    { timeout: 15000 },
  );

  const setup = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    d.state.facadeRows.length = 0;
    while (d.facadeGroup.children.length) d.facadeGroup.remove(d.facadeGroup.children[0]);

    const makeSheetRow = (params, mesh, sheetData) => {
      const group = new THREE.Group();
      group.add(mesh);
      sheetData.mesh = mesh;
      mesh.userData.facadeSheet = sheetData;
      d.facadeGroup.add(group);
      const rowIndex = d.state.facadeRows.length;
      sheetData.rowIndex = rowIndex;
      d.state.facadeRows.push({ group, params });
    };

    const wallMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3, 3, 0.05),
      new THREE.MeshBasicMaterial({ color: 0x9ab }),
    );
    wallMesh.position.set(1.5, 1.5, 0);
    makeSheetRow({
      elementId: 'wandtrapezblech',
      origin: [0, 0, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      length: 3,
      width: 1,
      height: 3,
      bottomY: 0,
    }, wallMesh, {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3,
      topRight: 3,
      bottomY: 0,
    });

    const bshMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 3, 3),
      new THREE.MeshBasicMaterial({ color: 0x456 }),
    );
    bshMesh.position.set(0, 1.5, 1.5);
    makeSheetRow({
      kind: 'blende',
      elementId: 'bsh4',
      origin: [0, 0, 0],
      axisX: [0, 0, 1],
      axisY: [0, 1, 0],
      axisZ: [1, 0, 0],
      width: 1.1293,
      height: 1,
      rowHeight: 3,
      effectiveWidth: 1.0804,
      count: 1,
      length: 3,
      bottomY: 0,
      color: '#383e42',
    }, bshMesh, {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3,
      topRight: 3,
      bottomY: 0,
    });

    d.refreshFacadeSheets(false);

    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.state.tween = null;
    d.camera.position.set(6, 2.6, 6);
    d.controls.target.set(0.8, 1.5, 0.8);
    d.camera.lookAt(d.controls.target);
    d.controls.update();
    d.camera.updateMatrixWorld(true);

    const forward = new THREE.Vector3();
    d.camera.getWorldDirection(forward);
    const blocker = new THREE.Mesh(
      new THREE.BoxGeometry(20, 20, 0.05),
      new THREE.MeshBasicMaterial({ color: 0x8b6b4a }),
    );
    blocker.position.copy(d.camera.position).addScaledVector(forward, 1);
    blocker.quaternion.copy(d.camera.quaternion);
    blocker.updateWorldMatrix(true, true);
    d.modelHolder.add(blocker);
    const blockerElement = {
      object: blocker,
      name: 'Holz',
      group: { label: 'Holz' },
      row: globalThis.document.createElement('div'),
    };
    d.state.unbatchedElements.push(blockerElement);
    d.state.elements.push(blockerElement);

    d.renderer.render(d.scene, d.camera);
    const rect = d.renderer.domElement.getBoundingClientRect();
    const project = (point) => {
      const view = point.clone().project(d.camera);
      return {
        x: rect.left + (view.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-view.y * 0.5 + 0.5) * rect.height,
      };
    };
    return {
      screenA: project(new THREE.Vector3(1.2, 1.5, 0.03)),
      screenB: project(new THREE.Vector3(0.03, 1.5, 1.2)),
    };
  });

  const outlineMatches = (rowIndex) => page.evaluate((index) => {
    const d = globalThis.__holzDebug;
    const selection = d.scene.getObjectByName('Facade selection');
    const line = selection?.children?.[0] || null;
    const mesh = d.state.facadeRows[index]?.group?.children?.[0] || null;
    const hover = d.scene.getObjectByName('Hover highlight');
    if (!line || !mesh) {
      return { visible: Boolean(selection?.visible), children: selection?.children?.length || 0, matches: false, hoverChildren: hover?.children?.length || 0 };
    }
    mesh.updateWorldMatrix(true, false);
    const a = line.matrix.elements;
    const b = mesh.matrixWorld.elements;
    let diff = 0;
    for (let i = 0; i < 16; i += 1) diff = Math.max(diff, Math.abs(a[i] - b[i]));
    return {
      visible: Boolean(selection?.visible),
      children: selection?.children?.length || 0,
      matches: diff < 1e-4,
      hoverChildren: hover?.children?.length || 0,
    };
  }, rowIndex);

  await page.mouse.move(setup.screenA.x, setup.screenA.y);
  await page.waitForTimeout(180);
  await expect.poll(() => outlineMatches(0)).toMatchObject({
    visible: true,
    children: 1,
    matches: true,
    hoverChildren: 0,
  });

  await page.mouse.click(setup.screenA.x, setup.screenA.y);
  await page.waitForTimeout(250);
  await expect.poll(() => page.evaluate(
    () => globalThis.__holzDebug.state.facadeCornerStart?.row?.params?.elementId || null,
  )).toBe('wandtrapezblech');
  await expect.poll(() => outlineMatches(0)).toMatchObject({ visible: true, children: 1, matches: true });

  await page.mouse.move(setup.screenB.x, setup.screenB.y);
  await page.waitForTimeout(180);
  await expect.poll(() => outlineMatches(1)).toMatchObject({
    visible: true,
    children: 1,
    matches: true,
    hoverChildren: 0,
  });

  await page.mouse.click(setup.screenB.x, setup.screenB.y);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.facadeRows.some(
      (row) => row.params?.elementId === 'profil-aussenecke',
    ),
    null,
    { timeout: 15000 },
  );
  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const selection = d.scene.getObjectByName('Facade selection');
    const corner = d.state.facadeRows.find((row) => row.params?.elementId === 'profil-aussenecke');
    return {
      cornerHeight: corner?.params?.rowHeight ?? null,
      outlineVisible: Boolean(selection?.visible),
      outlineChildren: selection?.children?.length || 0,
    };
  });
  expect(result.cornerHeight).toBeCloseTo(3, 2);
  expect(result.outlineVisible).toBe(false);
  expect(result.outlineChildren).toBe(0);
});
