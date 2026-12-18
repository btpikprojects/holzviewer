import { test, expect } from '@playwright/test';
import { loadGableFixture } from './helpers/facade-ui.js';

async function openGateMode(page) {
  await page.goto('/?debug');
  await loadGableFixture(page);
  await page.locator('#btnFacade').click();
  await page.waitForTimeout(1200);
  await expect(page.locator('.facade-card')).toHaveCount(22);
  const card = page.locator('.facade-card').filter({ hasText: 'Ворота' });
  await expect(card).toHaveCount(1);
  await expect(card.locator('.facade-gate-swatch')).toHaveCount(4);
  await card.click();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.facadeGatesMode === true
      && Boolean(globalThis.__holzDebug?.state?.facadeGeometries?.gates),
    null,
    { timeout: 15000 },
  );
  return card;
}

async function addGateTestBoards(page) {
  return page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const THREE = d.THREE;
    const addBoard = (name, size, position) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(size[0], size[1], size[2]),
        new THREE.MeshStandardMaterial({ color: 0x9c744c }),
      );
      mesh.name = name;
      mesh.position.set(position[0], position[1], position[2]);
      mesh.updateWorldMatrix(true, true);
      d.modelHolder.add(mesh);
      const element = {
        object: mesh,
        name,
        group: { label: 'Holz' },
        row: globalThis.document.createElement('div'),
        triangles: 12,
      };
      d.state.elements.push(element);
      d.state.unbatchedElements.push(element);
      d.state.elementByObject.set(mesh, element);
      return element;
    };
    addBoard('BlendeLeft', [0.12, 2.8, 0.1], [-1.6, 1.6, 0]);
    addBoard('BlendeRight', [0.12, 2.8, 0.1], [1.6, 1.6, 0]);
    addBoard('BlendeTop', [3.8, 0.2, 0.1], [0, 3.1, 0]);

    d.state.autoRotate = false;
    d.controls.autoRotate = false;
    d.controls.enabled = false;
    d.state.tween = null;
    d.camera.position.set(0, 1.8, 11);
    d.controls.target.set(0, 1.8, 0);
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
    return {
      left: project(new THREE.Vector3(-1.6, 1.5, 0.052)),
      right: project(new THREE.Vector3(1.6, 1.5, 0.052)),
    };
  });
}

test('Gates card loads the gate OBJ and texture and places it between two wood Blendes up to the top Blende', async ({ page }) => {
  test.setTimeout(150000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await openGateMode(page);

  const cardSwatches = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      colors: d.state.facadeGateColors || {},
      swatches: [...globalThis.document.querySelectorAll('.facade-gate-swatch')]
        .map((el) => ({ material: el.dataset.materialId, color: el.dataset.color })),
    };
  });
  expect(cardSwatches.swatches.map((item) => item.material)).toEqual([
    'Elements', 'Elements_White', 'Gates', 'Keyhole',
  ]);
  expect(cardSwatches.swatches.map((item) => item.color)).toEqual([
    '#383e42', '#c7d0da', '#c7d0da', '#ffffff',
  ]);

  const points = await addGateTestBoards(page);
  await page.evaluate((point) => {
    globalThis.__holzDebug.handleFacadeClick(point.x, point.y);
  }, points.left);
  await expect.poll(() => page.evaluate(() => Boolean(globalThis.__holzDebug.state.facadeGateFirst))).toBe(true);

  await page.evaluate((point) => {
    globalThis.__holzDebug.handleFacadeClick(point.x, point.y);
  }, points.right);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const result = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const params = row.params;
    const mesh = row.group.children.find((child) => child.isMesh && child.userData?.facadeSheet);
    const box = new d.THREE.Box3().setFromObject(mesh);
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    return {
      mode: d.state.facadeGatesMode,
      first: Boolean(d.state.facadeGateFirst),
      elementId: params.elementId,
      origin: params.origin,
      axisX: params.axisX,
      axisY: params.axisY,
      axisZ: params.axisZ,
      length: params.length,
      rowHeight: params.rowHeight,
      bottomY: params.bottomY,
      gateColors: params.gateColors,
      box: {
        min: box.min.toArray(),
        max: box.max.toArray(),
      },
      materialCount: materials.length,
      materialNames: materials.map((material) => material.name),
      materialColors: materials.map((material) => material.color.getHexString()),
      keyholeMap: Boolean(materials.find((material) => material.name.includes('Keyhole'))?.map),
      keyholeSrc: materials.find((material) => material.name.includes('Keyhole'))?.map?.image?.src || '',
      keyholeLoaded: materials.find((material) => material.name.includes('Keyhole'))?.map?.image?.complete === true,
    };
  });

  expect(result.mode).toBe(true);
  expect(result.first).toBe(false);
  expect(result.elementId).toBe('gates');
  expect(result.length).toBeCloseTo(3.08, 2);
  expect(result.rowHeight).toBeCloseTo(2.8, 2);
  expect(result.bottomY).toBeCloseTo(0.2, 2);
  expect(result.axisX[0]).toBeCloseTo(1, 4);
  expect(result.axisY[1]).toBeCloseTo(1, 4);
  expect(result.axisZ[2]).toBeCloseTo(1, 4);
  expect(result.origin[0]).toBeCloseTo(-1.54, 2);
  expect(result.origin[1]).toBeCloseTo(0.2, 2);
  expect(result.box.min[0]).toBeCloseTo(-1.54, 2);
  expect(result.box.max[0]).toBeCloseTo(1.54, 2);
  expect(result.box.min[1]).toBeCloseTo(0.2, 2);
  expect(result.box.max[1]).toBeCloseTo(3.0, 2);
  expect(result.gateColors).toEqual({
    Elements: '#383e42',
    Elements_White: '#c7d0da',
    Gates: '#c7d0da',
    Keyhole: '#ffffff',
  });
  expect(result.materialCount).toBe(4);
  expect(result.materialNames).toEqual(expect.arrayContaining([
    expect.stringContaining('Elements'),
    expect.stringContaining('Elements_White'),
    expect.stringContaining('Gates'),
    expect.stringContaining('Keyhole'),
  ]));
  expect(result.materialColors).toEqual(['383e42', 'c7d0da', 'ffffff', 'c7d0da']);
  expect(result.keyholeMap).toBe(true);
  expect(result.keyholeSrc).toContain('library/elements/gates/gates_texture.jpg');
  expect(result.keyholeLoaded).toBe(true);

  const restored = await page.evaluate(async () => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    const row = d.state.facadeRows[0];
    const mesh = row.group.children.find((child) => child.isMesh && child.userData?.facadeSheet);
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    return {
      rows: d.state.facadeRows.length,
      elementId: row.params.elementId,
      length: row.params.length,
      rowHeight: row.params.rowHeight,
      gateColors: row.params.gateColors,
      materialCount: materials.length,
      keyholeMap: Boolean(materials.find((material) => material.name.includes('Keyhole'))?.map),
    };
  });
  expect(restored.rows).toBe(1);
  expect(restored.elementId).toBe('gates');
  expect(restored.length).toBeCloseTo(3.08, 2);
  expect(restored.rowHeight).toBeCloseTo(2.8, 2);
  expect(restored.gateColors).toEqual(result.gateColors);
  expect(restored.materialCount).toBe(4);
  expect(restored.keyholeMap).toBe(true);
  expect(errors).toEqual([]);
});

test('all four gate materials can be changed with the RAL selector and card defaults apply to future gates', async ({ page }) => {
  test.setTimeout(150000);
  await openGateMode(page);

  const points = await addGateTestBoards(page);
  await page.evaluate((point) => {
    const d = globalThis.__holzDebug;
    d.handleFacadeClick(point.x, point.y);
  }, points.left);
  await page.evaluate((point) => {
    const d = globalThis.__holzDebug;
    d.handleFacadeClick(point.x, point.y);
  }, points.right);
  await expect.poll(() => page.evaluate(() => globalThis.__holzDebug.state.facadeRows.length)).toBe(1);

  const rowGroup = page.locator('.facade-elements-group').filter({
    has: page.locator('.facade-elements-group-name', { hasText: 'Ворота' }),
  }).first();
  await expect(rowGroup).toHaveCount(1);
  if (await rowGroup.evaluate((el) => el.classList.contains('collapsed'))) {
    await rowGroup.locator('.facade-elements-group-head').click();
  }
  const materialButtons = page.locator('.facade-gate-material-btn');
  await expect(materialButtons).toHaveCount(4);
  await expect(materialButtons.locator('.facade-setting-label').allTextContents()).resolves.toEqual([
    'Elements', 'Elements_White', 'Gates', 'Keyhole',
  ]);

  const choices = {
    Elements: '#c7d0da',
    Elements_White: '#8a8f8a',
    Gates: '#383e42',
    Keyhole: '#4a5158',
  };
  for (const [material, color] of Object.entries(choices)) {
    await page.locator(`.facade-gate-material-btn[data-material="${material}"]`).click();
    await expect(page.locator('#facadeColorOverlay')).toBeVisible();
    await expect(page.locator('#facadeColorSubtitle')).toContainText(material);
    if (material === 'Elements') {
      await expect(page.locator('#facadeColorGrid .facade-color-swatch')).toHaveCount(219);
      await expect(page.locator('#facadeColorGrid .facade-color-swatch[data-color="#cdba88"]')).toHaveCount(1);
      await page.locator('#facadeColorSearch').fill('RAL 2000');
      await expect(page.locator('#facadeColorGrid .facade-color-swatch')).toHaveCount(1);
      await expect(page.locator('#facadeColorGrid .facade-color-swatch')).toContainText('RAL 2000');
      await page.locator('#facadeColorSearch').fill('');
      await expect(page.locator('#facadeColorGrid .facade-color-swatch')).toHaveCount(219);
    }
    await page.locator(`#facadeColorGrid .facade-color-swatch[data-color="${color}"]`).click();
    await expect(page.locator('#facadeColorOverlay')).toBeHidden();
  }

  const changed = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const row = d.state.facadeRows[0];
    const mesh = row.group.children.find((child) => child.isMesh && child.userData?.facadeSheet);
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    return {
      gateColors: row.params.gateColors,
      colors: materials.map((material) => material.color.getHexString()),
      keyholeMap: Boolean(materials.find((material) => material.name.includes('Keyhole'))?.map),
    };
  });
  expect(changed.gateColors).toEqual(choices);
  expect(changed.keyholeMap).toBe(true);
  expect(changed.colors.sort()).toEqual(
    ['c7d0da', '8a8f8a', '383e42', '4a5158'].sort(),
  );

  // Change a card default and verify it only affects newly created gates.
  await page.locator('#btnFacade').click();
  await expect(page.locator('#facadeOverlay')).toBeVisible();
  const cardAgain = page.locator('.facade-card').filter({ hasText: 'Ворота' });
  await expect(cardAgain).toHaveCount(1);
  await cardAgain.locator('.facade-gate-swatch[data-material-id="Elements"]').click();
  await expect(page.locator('#facadeColorOverlay')).toBeVisible();
  await page.locator('#facadeColorGrid .facade-color-swatch[data-color="#0a0a0a"]').click();
  const afterCard = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      session: d.state.facadeGateColors?.gates?.Elements || null,
      existing: d.state.facadeRows[0].params.gateColors.Elements,
    };
  });
  expect(afterCard.session).toBe('#0a0a0a');
  expect(afterCard.existing).toBe('#c7d0da');
});
