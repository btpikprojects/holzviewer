import { test, expect } from '@playwright/test';
import { loadGableFixture } from './helpers/facade-ui.js';

const MATERIAL_OF = `
  const materialOf = (element) => {
    let material = null;
    element.object.traverse((child) => {
      if (!material && child.isMesh && child.material) {
        material = Array.isArray(child.material) ? child.material[0] : child.material;
      }
    });
    return material;
  };
`;

test('group texture control replaces textures for every element in the group with ready and procedural wood', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  if (!(await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open')))) {
    await page.locator('#btnElements').click();
  }
  await expect(page.locator('#elementsPanel')).toHaveClass(/open/);
  await page.waitForTimeout(400);

  const group = page.locator('.element-group').filter({
    has: page.locator('.group-name', { hasText: 'RoofPanel' }),
  }).first();
  await expect(group).toHaveCount(1);
  const shaderButton = group.locator('.group-shader-btn');
  await expect(shaderButton).toHaveCount(1);
  await shaderButton.click();
  const panel = group.locator('.group-shader-panel');
  await expect(panel).toBeVisible();
  await expect(panel.locator('.group-shader-preview-wrap')).toBeHidden();
  await expect(panel.locator('.group-shader-scale')).toBeHidden();
  await expect(panel.locator('.group-shader-contrast')).toBeHidden();

  const initial = await page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const byName = (name) => d.state.elements.find((element) => element.name === name);
    const roofA = materialOf(byName('RoofA'));
    const roofB = materialOf(byName('RoofB'));
    const wall = materialOf(byName('GableWall'));
    return {
      roofAMaterial: roofA?.uuid || null,
      roofBMaterial: roofB?.uuid || null,
      roofAHasMap: Boolean(roofA?.map),
      wallHasMap: Boolean(wall?.map),
      wallUuid: wall?.uuid || null,
    };
  })()`);
  expect(initial.roofAHasMap).toBe(false);
  expect(initial.wallHasMap).toBe(false);
  expect(initial.roofAMaterial).toBeTruthy();

  await group.locator('.group-shader-select').selectOption('oak');
  await expect.poll(() => page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const roof = d.state.elements.find((element) => element.name === 'RoofA');
    return Boolean(materialOf(roof)?.map);
  })()`)).toBe(true);

  const ready = await page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const byName = (name) => d.state.elements.find((element) => element.name === name);
    const roofA = materialOf(byName('RoofA'));
    const roofB = materialOf(byName('RoofB'));
    const wall = materialOf(byName('GableWall'));
    const map = roofA.map;
    const src = String(map?.image?.src || map?.source?.data?.src || '');
    return {
      sameGroupMaterial: roofA === roofB,
      src,
      color: roofA.color?.getHexString?.(),
      wallMap: Boolean(wall.map),
      wallUuid: wall.uuid || null,
      derivedInMaterials: d.state.materials.has(roofA),
      batchHasTexture: d.state.batches.some((batch) => {
        const batchSrc = String(batch.material?.map?.image?.src || batch.material?.map?.source?.data?.src || '');
        return batchSrc.includes('oak');
      }),
      roughness: roofA.roughness,
      textureRepeat: map?.repeat?.x ?? null,
    };
  })()`);
  expect(ready.sameGroupMaterial).toBe(true);
  expect(ready.src).toContain('assets/textures/wood/oak.jpg');
  expect(ready.color).toBe('ffffff');
  expect(ready.wallMap).toBe(false);
  expect(ready.wallUuid).toBe(initial.wallUuid);
  expect(ready.derivedInMaterials).toBe(true);
  expect(ready.batchHasTexture).toBe(true);
  expect(ready.roughness).toBeLessThan(0.7);
  expect(ready.textureRepeat).toBeCloseTo(1, 3);

  await expect(panel.locator('.group-shader-preview-wrap')).toBeVisible();
  await expect(panel.locator('.group-shader-scale')).toBeVisible();
  await expect(panel.locator('.group-shader-contrast')).toBeHidden();

  await group.locator('.group-shader-scale').evaluate((input) => {
    input.value = '2';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect.poll(() => page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const roof = d.state.elements.find((element) => element.name === 'RoofA');
    return materialOf(roof)?.map?.repeat?.x ?? null;
  })()`)).toBeCloseTo(2, 2);

  await group.locator('.group-shader-select').selectOption('proc-oak');
  await expect.poll(() => page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const roof = d.state.elements.find((element) => element.name === 'RoofA');
    return materialOf(roof)?.map?.isCanvasTexture === true;
  })()`)).toBe(true);
  await expect(panel.locator('.group-shader-contrast')).toBeVisible();
  await expect(panel.locator('[data-shader-label="groupShaderReseed"]')).toBeVisible();

  const proceduralBefore = await page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const byName = (name) => d.state.elements.find((element) => element.name === name);
    const roofA = materialOf(byName('RoofA'));
    const roofB = materialOf(byName('RoofB'));
    const wall = materialOf(byName('GableWall'));
    const map = roofA.map;
    return {
      canvas: map.image instanceof HTMLCanvasElement,
      width: map.image?.width || 0,
      height: map.image?.height || 0,
      pattern: map.image?.toDataURL?.('image/jpeg', 0.6) || '',
      sameGroup: roofA === roofB,
      wallMap: Boolean(wall.map),
    };
  })()`);
  expect(proceduralBefore.canvas).toBe(true);
  expect(proceduralBefore.width).toBe(512);
  expect(proceduralBefore.height).toBe(512);
  const previewSrc = await panel.locator('.group-shader-preview').getAttribute('src');
  expect(previewSrc.startsWith('data:image')).toBe(true);
  expect(proceduralBefore.pattern.length).toBeGreaterThan(1000);
  expect(proceduralBefore.sameGroup).toBe(true);
  expect(proceduralBefore.wallMap).toBe(false);

  await panel.locator('[data-shader-label="groupShaderReseed"]').click();
  await expect.poll(() => page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const roof = d.state.elements.find((element) => element.name === 'RoofA');
    const map = materialOf(roof)?.map;
    return map?.image?.toDataURL?.('image/jpeg', 0.6) || '';
  })()`)).not.toBe(proceduralBefore.pattern);

  await panel.locator('[data-shader-label="groupShaderReset"]').click();
  await expect.poll(() => page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const roof = d.state.elements.find((element) => element.name === 'RoofA');
    return Boolean(materialOf(roof)?.map);
  })()`)).toBe(false);

  const restored = await page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const roofA = materialOf(d.state.elements.find((element) => element.name === 'RoofA'));
    const roofB = materialOf(d.state.elements.find((element) => element.name === 'RoofB'));
    return {
      roofAUuid: roofA?.uuid || null,
      roofBUuid: roofB?.uuid || null,
      batchesWithoutWoodTexture: d.state.batches.every((batch) => !batch.material?.map),
    };
  })()`);
  expect(restored.roofAUuid).toBe(initial.roofAMaterial);
  expect(restored.roofBUuid).toBe(initial.roofBMaterial);
  expect(restored.batchesWithoutWoodTexture).toBe(true);
  await expect(panel.locator('.group-shader-preview-wrap')).toBeHidden();
});

test('group texture change keeps a hidden group element hidden in the rebuilt batches', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/?debug');
  await loadGableFixture(page);
  if (!(await page.locator('#elementsPanel').evaluate((el) => el.classList.contains('open')))) {
    await page.locator('#btnElements').click();
  }
  await expect(page.locator('#elementsPanel')).toHaveClass(/open/);
  await page.waitForTimeout(400);

  const group = page.locator('.element-group').filter({
    has: page.locator('.group-name', { hasText: 'RoofPanel' }),
  }).first();
  await group.locator('.group-shader-btn').click();
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const roofA = d.state.elements.find((element) => element.name === 'RoofA');
    roofA.row.querySelector('.item-eye').click();
  });
  await expect.poll(() => page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return d.state.elements.find((element) => element.name === 'RoofA').object.visible;
  })).toBe(false);

  await group.locator('.group-shader-select').selectOption('pine');
  await expect.poll(() => page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const roof = d.state.elements.find((element) => element.name === 'RoofA');
    return Boolean(materialOf(roof)?.map);
  })()`)).toBe(true);

  const visibility = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const roofA = d.state.elements.find((element) => element.name === 'RoofA');
    return {
      visible: roofA.object.visible,
      batchVisible: (roofA.batchRefs || []).map((ref) => ref.batch.getVisibleAt(ref.instanceId)),
    };
  });
  expect(visibility.visible).toBe(false);
  expect(visibility.batchVisible.length).toBeGreaterThan(0);
  expect(visibility.batchVisible.every((visible) => visible === false)).toBe(true);
});
