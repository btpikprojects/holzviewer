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

const textureSrc = `
  const textureSrc = (map) => String(map?.image?.src || map?.source?.data?.src || '');
`;

test('group texture control applies ready PBR maps, procedural wood, solid color and imperfection to the whole group', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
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
  await expect(panel.locator('.group-shader-color-btn')).toBeHidden();
  await expect(panel.locator('.group-shader-scale')).toBeHidden();
  await expect(panel.locator('.group-shader-contrast')).toBeHidden();
  await expect(panel.locator('.group-shader-imperfection')).toBeHidden();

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
    ${textureSrc}
    const roof = d.state.elements.find((element) => element.name === 'RoofA');
    const material = materialOf(roof);
    return textureSrc(material?.map).includes('wood-pbr/oak/diffuse')
      && textureSrc(material?.normalMap).includes('wood-pbr/oak/normal')
      && textureSrc(material?.roughnessMap).includes('wood-pbr/oak/roughness');
  })()`)).toBe(true);

  const pbr = await page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    ${textureSrc}
    const byName = (name) => d.state.elements.find((element) => element.name === name);
    const roofA = materialOf(byName('RoofA'));
    const roofB = materialOf(byName('RoofB'));
    const wall = materialOf(byName('GableWall'));
    return {
      sameGroupMaterial: roofA === roofB,
      diffuse: textureSrc(roofA.map),
      normal: textureSrc(roofA.normalMap),
      roughness: textureSrc(roofA.roughnessMap),
      color: roofA.color?.getHexString?.(),
      wallMap: Boolean(wall.map),
      wallUuid: wall.uuid || null,
      derivedInMaterials: d.state.materials.has(roofA),
      batchHasPbr: d.state.batches.some((batch) => {
        const material = batch.material;
        return textureSrc(material?.map).includes('wood-pbr/oak/diffuse')
          && textureSrc(material?.normalMap).includes('wood-pbr/oak/normal')
          && textureSrc(material?.roughnessMap).includes('wood-pbr/oak/roughness');
      }),
      roughnessFactor: roofA.roughness,
      textureRepeat: roofA.map?.repeat?.x ?? null,
    };
  })()`);
  expect(pbr.sameGroupMaterial).toBe(true);
  expect(pbr.diffuse).toContain('assets/textures/wood-pbr/oak/diffuse.jpg');
  expect(pbr.normal).toContain('assets/textures/wood-pbr/oak/normal.jpg');
  expect(pbr.roughness).toContain('assets/textures/wood-pbr/oak/roughness.jpg');
  expect(pbr.color).toBe('ffffff');
  expect(pbr.wallMap).toBe(false);
  expect(pbr.wallUuid).toBe(initial.wallUuid);
  expect(pbr.derivedInMaterials).toBe(true);
  expect(pbr.batchHasPbr).toBe(true);
  expect(pbr.roughnessFactor).toBeLessThan(1);
  expect(pbr.textureRepeat).toBeCloseTo(1, 3);

  await expect(panel.locator('.group-shader-preview-wrap')).toBeVisible();
  await expect(panel.locator('.group-shader-scale')).toBeVisible();
  await expect(panel.locator('.group-shader-contrast')).toBeHidden();
  await expect(panel.locator('.group-shader-color-btn')).toBeHidden();
  await expect(panel.locator('.group-shader-imperfection')).toBeVisible();

  await group.locator('.group-shader-scale').evaluate((input) => {
    input.value = '2';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect.poll(() => page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const roof = d.state.elements.find((element) => element.name === 'RoofA');
    const material = materialOf(roof);
    return {
      map: material?.map?.repeat?.x ?? null,
      normal: material?.normalMap?.repeat?.x ?? null,
      roughness: material?.roughnessMap?.repeat?.x ?? null,
    };
  })()`)).toEqual({ map: 2, normal: 2, roughness: 2 });

  await group.locator('.group-shader-select').selectOption('proc-oak');
  await expect.poll(() => page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const roof = d.state.elements.find((element) => element.name === 'RoofA');
    const material = materialOf(roof);
    return material?.map?.isCanvasTexture === true && !material.normalMap && !material.roughnessMap;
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

  await group.locator('.group-shader-select').selectOption('color');
  const colorButton = panel.locator('.group-shader-color-btn');
  await expect(colorButton).toBeVisible();
  await expect(panel.locator('.group-shader-scale')).toBeHidden();
  await expect(panel.locator('.group-shader-contrast')).toBeHidden();
  await expect(panel.locator('.group-shader-imperfection')).toBeVisible();
  const colorState = await page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    ${textureSrc}
    const byName = (name) => d.state.elements.find((element) => element.name === name);
    const roofA = materialOf(byName('RoofA'));
    const roofB = materialOf(byName('RoofB'));
    const wall = materialOf(byName('GableWall'));
    return {
      map: Boolean(roofA.map),
      normal: Boolean(roofA.normalMap),
      roughnessMap: Boolean(roofA.roughnessMap),
      color: roofA.color?.getHexString?.(),
      sameGroup: roofA === roofB,
      wallHex: wall.color?.getHexString?.(),
      facadeColor: d.state.facadeColor,
      batchColor: d.state.batches.map((batch) => batch.material?.color?.getHexString?.()).filter(Boolean),
    };
  })()`);
  expect(colorState.map).toBe(false);
  expect(colorState.normal).toBe(false);
  expect(colorState.roughnessMap).toBe(false);
  expect(colorState.color).toBe('b08968');
  expect(colorState.sameGroup).toBe(true);
  const colorPreviewSrc = await panel.locator('.group-shader-preview').getAttribute('src');
  expect(colorPreviewSrc.startsWith('data:image/svg+xml')).toBe(true);
  expect(colorState.batchColor).toContain('b08968');

  await colorButton.click();
  await expect(page.locator('#facadeColorOverlay')).toBeVisible();
  await expect(page.locator('#facadeColorSubtitle')).toHaveText('RoofPanel');
  await expect(page.locator('#facadeColorGrid .facade-color-swatch')).toHaveCount(219);
  await expect(page.locator('#facadeColorGrid .facade-color-swatch[data-color="#cdba88"]')).toHaveCount(1);
  await page.locator('#facadeColorSearch').fill('1000');
  await expect(page.locator('#facadeColorGrid .facade-color-swatch')).toHaveCount(1);
  await expect(page.locator('#facadeColorGrid .facade-color-swatch')).toContainText('RAL 1000');
  await page.locator('#facadeColorSearch').fill('');
  await expect(page.locator('#facadeColorGrid .facade-color-swatch')).toHaveCount(219);
  await expect(page.locator('#facadeColorGrid .facade-color-swatch[data-color="#383e42"]')).toBeVisible();
  await page.locator('#facadeColorGrid .facade-color-swatch[data-color="#383e42"]').click();
  await expect(page.locator('#facadeColorOverlay')).toBeHidden();
  await expect.poll(() => page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const roof = d.state.elements.find((element) => element.name === 'RoofA');
    return {
      color: materialOf(roof)?.color?.getHexString?.() || null,
      facadeColor: d.state.facadeColor,
    };
  })()`)).toEqual({ color: '383e42', facadeColor: colorState.facadeColor });
  await expect(panel.locator('.group-shader-color-name')).toHaveText('RAL 7016');
  const colorDotBackground = await panel.locator('.group-shader-color-dot').evaluate(
    (dot) => globalThis.getComputedStyle(dot).backgroundColor,
  );
  expect(colorDotBackground).toBe('rgb(56, 62, 66)');

  await colorButton.click();
  await expect(page.locator('#facadeColorOverlay')).toBeVisible();
  await expect(page.locator('#facadeColorGrid .facade-color-swatch[data-color="#383e42"]'))
    .toHaveClass(/is-selected/);
  await page.locator('#facadeCustomColor').evaluate((input) => {
    input.value = '#336699';
  });
  await page.locator('#btnFacadeCustomApply').click();
  await expect(page.locator('#facadeColorOverlay')).toBeHidden();
  await expect.poll(() => page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const roof = d.state.elements.find((element) => element.name === 'RoofA');
    return {
      color: materialOf(roof)?.color?.getHexString?.() || null,
      facadeColor: d.state.facadeColor,
    };
  })()`)).toEqual({ color: '336699', facadeColor: colorState.facadeColor });

  await panel.locator('.group-shader-imperfection').evaluate((input) => {
    input.value = '0.6';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect.poll(() => page.evaluate(`(() => {
    const d = globalThis.__holzDebug;
    ${MATERIAL_OF}
    const roof = d.state.elements.find((element) => element.name === 'RoofA');
    const material = materialOf(roof);
    if (typeof material?.onBeforeCompile !== 'function') return null;
    const shader = {
      uniforms: {},
      vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <color_fragment>\\n#include <roughnessmap_fragment>',
    };
    material.onBeforeCompile(shader);
    return {
      uniform: shader.uniforms.uImperfection?.value ?? null,
      vertex: shader.vertexShader.includes('vGroupImperfectionPos = position'),
      diffuse: shader.fragmentShader.includes('giTone'),
      scratch: shader.fragmentShader.includes('giScratches'),
      roughness: shader.fragmentShader.includes('(giWear - 0.45)'),
      cacheKey: material.customProgramCacheKey?.() || '',
      color: material.color?.getHexString?.(),
    };
  })()`)).toMatchObject({
    uniform: 0.6,
    vertex: true,
    diffuse: true,
    scratch: true,
    roughness: true,
    cacheKey: 'group-imperfection-v1',
    color: '336699',
  });
  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    d.renderer.render(d.scene, d.camera);
  });
  await page.waitForTimeout(250);
  expect(errors).toEqual([]);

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
