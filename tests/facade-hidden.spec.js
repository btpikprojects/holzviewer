import { test, expect } from '@playwright/test';
import { loadGableFixture, placeFacadeRowOnGable } from './helpers/facade-ui.js';

test('hidden facade sheets are not selectable in 3D and show-all restores rows and sheets', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  await placeFacadeRowOnGable(page);

  await page.locator('.facade-elements-group-head').first().click();
  await expect(page.locator('.facade-sheet-row')).toHaveCount(10);
  const showAll = page.locator('#btnShowAllFacadeElements');
  await expect(showAll).toBeVisible();
  await expect(showAll).toBeDisabled();

  await page.locator('.facade-sheet-row .facade-sheet-eye').first().click();
  await expect(showAll).toBeEnabled();
  const hidden = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const mesh = row.group.children.find((child) => (
      child.userData.facadeSheet?.index === 0 && !child.userData.facadeProxy
    ));
    return {
      hiddenSheets: row.params.hiddenSheets || [],
      meshVisible: mesh?.visible,
    };
  });
  expect(hidden.hiddenSheets).toEqual([0]);
  expect(hidden.meshVisible).toBe(false);

  await page.locator('.facade-elements-group-head .facade-row-eye').click();
  const hiddenRow = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    return {
      hidden: row.params.hidden === true,
      groupVisible: row.group.visible,
    };
  });
  expect(hiddenRow.hidden).toBe(true);
  expect(hiddenRow.groupVisible).toBe(false);

  await showAll.click();
  const shown = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const mesh = row.group.children.find((child) => (
      child.userData.facadeSheet?.index === 0 && !child.userData.facadeProxy
    ));
    return {
      hidden: row.params.hidden === true,
      hiddenSheets: row.params.hiddenSheets || [],
      groupVisible: row.group.visible,
      meshVisible: mesh?.visible,
      buttonDisabled: globalThis.document.querySelector('#btnShowAllFacadeElements')?.disabled,
    };
  });
  expect(shown.hidden).toBe(false);
  expect(shown.hiddenSheets).toEqual([]);
  expect(shown.groupVisible).toBe(true);
  expect(shown.meshVisible).toBe(true);
  expect(shown.buttonDisabled).toBe(true);

  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeMode)).toBe(false);
  if (await page.locator('#facadeElementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseFacadeElements').click();
  }

  const screen = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const centerOf = (index) => {
      const children = row.group.children.filter((child) => (
        child.userData.facadeSheet?.index === index
      ));
      const proxy = children.find((child) => child.userData.facadeProxy);
      const mesh = proxy || children.find((child) => !child.userData.facadeProxy);
      return new d.THREE.Box3().setFromObject(mesh).getCenter(new d.THREE.Vector3());
    };
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.state.tween = null;
    const target = centerOf(0);
    const visibleTarget = centerOf(1);
    d.camera.position.set(target.x + 12, target.y, target.z);
    d.controls.target.copy(target);
    d.camera.lookAt(target);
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
    return {
      hiddenAt: project(target),
      visibleAt: project(visibleTarget),
    };
  });

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows[0].params = { ...d.state.facadeRows[0].params, hiddenSheets: [0] };
    d.refreshFacadeSheets(false);
  });

  await page.mouse.click(screen.hiddenAt.x, screen.hiddenAt.y);
  await page.waitForTimeout(250);
  const hiddenClick = await page.evaluate(() => ({
    selected: globalThis.__holzDebug.state.facadeSelected?.index ?? null,
  }));
  expect(hiddenClick.selected).toBeNull();

  await page.mouse.click(screen.visibleAt.x, screen.visibleAt.y);
  await page.waitForTimeout(250);
  const visibleClick = await page.evaluate(() => ({
    selected: globalThis.__holzDebug.state.facadeSelected?.index ?? null,
  }));
  expect(visibleClick.selected).toBe(1);

  if (await page.locator('#facadeElementsPanel').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#btnCloseFacadeElements').click();
  }
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows[0].params = { ...d.state.facadeRows[0].params, hidden: true };
    d.refreshFacadeSheets(false);
  });
  await page.mouse.click(screen.visibleAt.x, screen.visibleAt.y);
  await page.waitForTimeout(250);
  const hiddenRowClick = await page.evaluate(() => ({
    selected: globalThis.__holzDebug.state.facadeSelected?.index ?? null,
  }));
  expect(hiddenRowClick.selected).toBeNull();
});

test('hidden sheets do not block picking, corner highlight or corner AUTO placement', async ({ page }) => {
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

    const sideMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 3, 3),
      new THREE.MeshBasicMaterial({ color: 0x456 }),
    );
    sideMesh.position.set(0, 1.5, 1.5);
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
      count: 3,
      length: 3,
      bottomY: 0,
      color: '#383e42',
    }, sideMesh, {
      leftOffset: 0,
      visibleWidth: 3,
      topLeft: 3,
      topRight: 3,
      bottomY: 0,
    });

    const hiddenMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 0.05),
      new THREE.MeshBasicMaterial({ color: 0x777 }),
    );
    hiddenMesh.position.set(1.5, 1.5, 0.12);
    makeSheetRow({
      elementId: 'wandtrapezblech',
      origin: [0, 0, 0.1],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      length: 1,
      width: 1,
      height: 1,
      bottomY: 0.5,
      hidden: true,
    }, hiddenMesh, {
      leftOffset: 0,
      visibleWidth: 1,
      topLeft: 1.5,
      topRight: 1.5,
      bottomY: 0.5,
    });

    d.refreshFacadeSheets(false);
    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.state.tween = null;
    d.camera.position.set(3, 2.2, 8);
    d.controls.target.set(1.2, 1.5, 0.8);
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
    const frontPoint = new THREE.Vector3(1.5, 1.5, 0.12);
    const pick = d.pickFacadeSheetAt(
      rect.left + ((frontPoint.clone().project(d.camera).x * 0.5 + 0.5) * rect.width),
      rect.top + ((-frontPoint.clone().project(d.camera).y * 0.5 + 0.5) * rect.height),
    );
    return {
      front: project(frontPoint),
      side: project(new THREE.Vector3(0.03, 1.5, 1.5)),
      pickedRow: pick?.rowIndex ?? null,
    };
  });

  expect(setup.pickedRow).toBe(0);

  await page.mouse.move(setup.front.x, setup.front.y);
  await page.waitForTimeout(180);
  const highlight = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const selection = d.scene.getObjectByName('Facade selection');
    const line = selection?.children?.[0] || null;
    const wallMesh = d.state.facadeRows[0]?.group?.children?.[0] || null;
    if (!line || !wallMesh) {
      return { visible: Boolean(selection?.visible), matchesWall: false };
    }
    wallMesh.updateWorldMatrix(true, false);
    let diff = 0;
    for (let i = 0; i < 16; i += 1) {
      diff = Math.max(diff, Math.abs(line.matrix.elements[i] - wallMesh.matrixWorld.elements[i]));
    }
    return { visible: Boolean(selection?.visible), matchesWall: diff < 1e-4 };
  });
  expect(highlight).toEqual({ visible: true, matchesWall: true });

  const autoHidden = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows[1].params = { ...d.state.facadeRows[1].params, hidden: true };
    d.refreshFacadeSheets(false);
    await d.autoPlaceOuterCorner();
    return d.state.facadeRows.some((row) => row.params?.elementId === 'profil-aussenecke');
  });
  expect(autoHidden).toBe(false);

  const autoShown = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    d.state.facadeRows[1].params = { ...d.state.facadeRows[1].params, hidden: false };
    d.refreshFacadeSheets(false);
    await d.autoPlaceOuterCorner();
    const corner = d.state.facadeRows.find((row) => row.params?.elementId === 'profil-aussenecke');
    return {
      placed: Boolean(corner),
      rowHeight: corner?.params?.rowHeight ?? null,
    };
  });
  expect(autoShown.placed).toBe(true);
  expect(autoShown.rowHeight).toBeCloseTo(3, 2);
});
