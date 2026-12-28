import { test, expect } from '@playwright/test';

async function openDebug(page) {
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.waitForFunction(() => Boolean(globalThis.__holzDebug), null, { timeout: 60000 });
}

test('HDR presets switch and can be disabled', async ({ page }) => {
  test.setTimeout(90000);
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );
  const initial = await page.evaluate(() => ({
    preset: globalThis.__holzDebug.state.hdrPreset,
    source: globalThis.__holzDebug.state.hdrSource,
    environment: Boolean(globalThis.__holzDebug.scene.environment),
  }));
  expect(initial).toEqual({ preset: 'studio-small-03', source: 'preset', environment: true });

  await page.evaluate(() => globalThis.__holzDebug.setHdrPreset('studio-small-09'));
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrPreset === 'studio-small-09'
      && globalThis.__holzDebug.state.hdrSource === 'preset',
    null,
    { timeout: 30000 },
  );

  await page.evaluate(() => globalThis.__holzDebug.setHdrEnabled(false));
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrSource === 'room'
      && globalThis.__holzDebug.state.hdrEnvironmentLoaded === false,
    null,
    { timeout: 30000 },
  );
  expect(await page.evaluate(() => Boolean(globalThis.__holzDebug.scene.environment))).toBe(true);

  await page.evaluate(() => globalThis.__holzDebug.setHdrEnabled(true));
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrSource === 'preset'
      && globalThis.__holzDebug.state.hdrPreset === 'studio-small-09',
    null,
    { timeout: 30000 },
  );

  await page.reload();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );
  expect(await page.evaluate(() => globalThis.__holzDebug.state.hdrPreset)).toBe('studio-small-09');
});

test('rapid HDR switching keeps the last selection', async ({ page }) => {
  test.setTimeout(90000);
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );
  await page.evaluate(() => Promise.all([
    globalThis.__holzDebug.setHdrPreset('autumn-field'),
    globalThis.__holzDebug.setHdrPreset('sunset'),
  ]));
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrPreset === 'sunset'
      && globalThis.__holzDebug.state.hdrSource === 'preset'
      && globalThis.__holzDebug.state.hdrLoading === false,
    null,
    { timeout: 30000 },
  );
});

test('custom HDR applies, persists and rejects invalid bytes', async ({ page }) => {
  test.setTimeout(90000);
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );

  const applied = await page.evaluate(async () => {
    const buffer = await (await fetch('assets/env/autumn_field_puresky_1k.hdr')).arrayBuffer();
    return globalThis.__holzDebug.setCustomHdr(buffer, 'my-autumn.hdr');
  });
  expect(applied).toBe(true);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrSource === 'custom'
      && globalThis.__holzDebug.state.hdrPreset === 'custom',
    null,
    { timeout: 30000 },
  );
  expect(await page.evaluate(() => globalThis.__holzDebug.state.hdrCustomName)).toBe('my-autumn.hdr');

  await page.reload();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.hdrSource === 'custom'
      && globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );
  expect(await page.evaluate(() => globalThis.__holzDebug.state.hdrCustomName)).toBe('my-autumn.hdr');

  const invalid = await page.evaluate(() => globalThis.__holzDebug.setCustomHdr(
    new Uint8Array([1, 2, 3, 4]),
    'broken.hdr',
  ));
  expect(invalid).toBe(false);
  const tooLarge = await page.evaluate(() => globalThis.__holzDebug.setCustomHdr(
    new ArrayBuffer(64 * 1024 * 1024 + 1),
    'huge.hdr',
  ));
  expect(tooLarge).toBe(false);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.hdrSource)).toBe('custom');
});

test('custom HDR still applies when IndexedDB is unavailable', async ({ page }) => {
  test.setTimeout(90000);
  await page.addInitScript(() => {
    const originalOpen = globalThis.indexedDB.open.bind(globalThis.indexedDB);
    globalThis.indexedDB.open = (...args) => {
      if (args[0] === 'holzviewer-library') throw new Error('IDB blocked for test');
      return originalOpen(...args);
    };
  });
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );
  await page.evaluate(() => {
    localStorage.setItem('daeGraphicsHdrPreset', 'studio-small-03');
  });
  const applied = await page.evaluate(async () => {
    const buffer = await (await fetch('assets/env/sunset_jhbcentral_1k.hdr')).arrayBuffer();
    return globalThis.__holzDebug.setCustomHdr(buffer, 'session-only.hdr');
  });
  expect(applied).toBe(true);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.hdrSource)).toBe('custom');
  expect(await page.evaluate(() => localStorage.getItem('daeGraphicsHdrPreset')))
    .toBe('studio-small-03');
});

test('settings popover opens, closes and switches HDR', async ({ page }) => {
  test.setTimeout(90000);
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );

  await page.locator('#btnSettings').click();
  await expect(page.locator('#settingsMenu')).toHaveAttribute('aria-hidden', 'false');
  await expect(page.locator('#settingsHdrPreset option')).toHaveCount(5);
  await expect(page.locator('#settingsHdrPreset')).toHaveValue('studio-small-03');

  await page.locator('#settingsHdrPreset').selectOption('studio-small-09');
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrPreset === 'studio-small-09',
    null,
    { timeout: 30000 },
  );

  await page.locator('#settingsHdrToggle').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrSource === 'room',
    null,
    { timeout: 30000 },
  );
  await page.locator('#settingsHdrToggle').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrSource === 'preset',
    null,
    { timeout: 30000 },
  );

  await page.keyboard.press('Escape');
  await expect(page.locator('#settingsMenu')).toHaveAttribute('aria-hidden', 'true');
  await page.locator('#btnSettings').click();
  await page.locator('#scene').click({ position: { x: 10, y: 10 } });
  await expect(page.locator('#settingsMenu')).toHaveAttribute('aria-hidden', 'true');
});

test('settings upload applies a custom HDR file', async ({ page }) => {
  test.setTimeout(90000);
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );
  await page.locator('#btnSettings').click();
  await page.locator('#settingsHdrInput').setInputFiles('assets/env/autumn_field_puresky_1k.hdr');
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrSource === 'custom'
      && globalThis.__holzDebug.state.hdrPreset === 'custom',
    null,
    { timeout: 30000 },
  );
  expect(await page.evaluate(() => globalThis.__holzDebug.state.hdrCustomName))
    .toBe('autumn_field_puresky_1k.hdr');
});

test('soft shadows apply before and after model load', async ({ page }) => {
  test.setTimeout(120000);
  await openDebug(page);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.directionalLightEnabled)).toBe(false);
  await page.locator('#btnSettings').click();
  await page.locator('#settingsDirectionalToggle').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.directionalLightEnabled === true,
    null,
    { timeout: 15000 },
  );
  await page.locator('#settingsShadowsToggle').click();
  expect(await page.evaluate(() => globalThis.__holzDebug.state.shadowsEnabled)).toBe(true);

  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await page.waitForFunction(() => globalThis.document.body.classList.contains('has-model'), null, { timeout: 30000 });
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.locator('#btnSettings').click();
  await page.waitForTimeout(500);

  const enabled = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      shadowMap: d.renderer.shadowMap.enabled,
      castShadow: d.keyLight.castShadow,
      mapSize: d.keyLight.shadow.mapSize.x,
      catcher: d.shadowCatcher.visible,
      contactShadow: d.contactShadow.visible,
      batches: d.state.batches.length,
      batchesCast: d.state.batches.every((batch) => batch.castShadow && batch.receiveShadow),
    };
  });
  expect(enabled.shadowMap).toBe(true);
  expect(enabled.castShadow).toBe(true);
  expect(enabled.mapSize).toBe(2048);
  expect(enabled.catcher).toBe(true);
  expect(enabled.contactShadow).toBe(false);
  expect(enabled.batches).toBeGreaterThan(0);
  expect(enabled.batchesCast).toBe(true);

  await page.locator('#settingsDirectionalToggle').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.directionalLightEnabled === false,
    null,
    { timeout: 15000 },
  );
  expect(await page.evaluate(() => globalThis.__holzDebug.renderer.shadowMap.enabled)).toBe(false);
  expect(await page.evaluate(() => globalThis.__holzDebug.shadowCatcher.visible)).toBe(false);
  expect(await page.evaluate(() => globalThis.__holzDebug.contactShadow.visible)).toBe(true);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.shadowsEnabled)).toBe(true);

  await page.locator('#settingsDirectionalToggle').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug.renderer.shadowMap.enabled === true,
    null,
    { timeout: 15000 },
  );

  await page.locator('#settingsShadowsToggle').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.shadowsEnabled === false,
    null,
    { timeout: 15000 },
  );
  expect(await page.evaluate(() => globalThis.__holzDebug.state.batches
    .every((batch) => !batch.castShadow && !batch.receiveShadow))).toBe(true);

  await page.locator('#settingsShadowsToggle').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.shadowsEnabled === true
      && globalThis.__holzDebug.renderer.shadowMap.enabled === true,
    null,
    { timeout: 15000 },
  );
  expect(await page.evaluate(() => globalThis.__holzDebug.state.batches
    .every((batch) => batch.castShadow && batch.receiveShadow))).toBe(true);

  await page.reload();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.shadowsEnabled === true
      && globalThis.__holzDebug.renderer.shadowMap.enabled === true,
    null,
    { timeout: 30000 },
  );
  expect(await page.evaluate(() => ({
    shadows: globalThis.__holzDebug.state.shadowsEnabled,
    directional: globalThis.__holzDebug.state.directionalLightEnabled,
    storedShadows: localStorage.getItem('daeGraphicsShadows'),
    storedDirectional: localStorage.getItem('daeGraphicsDirectional'),
  }))).toEqual({
    shadows: true,
    directional: true,
    storedShadows: '1',
    storedDirectional: '1',
  });
});

test('SSAO composer toggles, resizes and survives reload', async ({ page }) => {
  test.setTimeout(120000);
  await openDebug(page);
  await page.locator('#btnSettings').click();
  await page.locator('#settingsSsaoToggle').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.ssaoEnabled === true
      && Boolean(globalThis.__holzDebug.settingsComposer),
    null,
    { timeout: 30000 },
  );

  const composer = await page.evaluate(() => ({
    passes: globalThis.__holzDebug.settingsComposer.passes.length,
    hasSsao: Boolean(globalThis.__holzDebug.ssaoPass),
    width: globalThis.__holzDebug.settingsComposer.renderTarget1.width,
    drawingWidth: globalThis.__holzDebug.renderer.domElement.width,
  }));
  expect(composer.passes).toBe(3);
  expect(composer.hasSsao).toBe(true);
  expect(composer.width).toBe(composer.drawingWidth);

  await page.setViewportSize({ width: 900, height: 600 });
  await page.waitForTimeout(500);
  const resized = await page.evaluate(() => ({
    width: globalThis.__holzDebug.settingsComposer.renderTarget1.width,
    drawingWidth: globalThis.__holzDebug.renderer.domElement.width,
  }));
  expect(resized.width).toBe(resized.drawingWidth);

  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await page.waitForFunction(
    () => globalThis.document.body.classList.contains('has-model'),
    null,
    { timeout: 30000 },
  );
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => globalThis.__holzDebug.renderer.info.render.calls)).toBeGreaterThan(0);

  const scale = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const radius = Math.max(Number(d.state.radius) || 1, 0.1);
    return {
      kernelRadius: d.ssaoPass.kernelRadius,
      expectedKernel: d.THREE.MathUtils.clamp(radius * 0.035, 0.05, 0.8),
      minDistance: d.ssaoPass.minDistance,
      expectedMin: d.THREE.MathUtils.clamp(radius * 0.0005, 0.0001, 0.02),
      maxDistance: d.ssaoPass.maxDistance,
      expectedMax: d.THREE.MathUtils.clamp(radius * 0.08, 0.01, 0.8),
    };
  });
  expect(scale.kernelRadius).toBeCloseTo(scale.expectedKernel, 6);
  expect(scale.minDistance).toBeCloseTo(scale.expectedMin, 6);
  expect(scale.maxDistance).toBeCloseTo(scale.expectedMax, 6);

  await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const target = d.controls.target.clone();
    d.camera.position.copy(target).add(new d.THREE.Vector3(0.7, 0.5, 0.7));
    d.controls.update();
  });
  await page.waitForTimeout(700);
  const uniforms = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const pass = d.ssaoPass.ssaoMaterial.uniforms;
    return {
      near: pass.cameraNear.value,
      far: pass.cameraFar.value,
      cameraNear: d.camera.near,
      cameraFar: d.camera.far,
    };
  });
  expect(uniforms.near).toBeCloseTo(uniforms.cameraNear, 6);
  expect(uniforms.far).toBeCloseTo(uniforms.cameraFar, 6);

  await page.reload();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.ssaoEnabled === true
      && Boolean(globalThis.__holzDebug.settingsComposer),
    null,
    { timeout: 30000 },
  );
});

test('custom HDR races keep the newest selection', async ({ page }) => {
  test.setTimeout(90000);
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );

  const presetRace = await page.evaluate(async () => {
    const buffer = await (await fetch('assets/env/autumn_field_puresky_1k.hdr')).arrayBuffer();
    const custom = globalThis.__holzDebug.setCustomHdr(buffer, 'race.hdr');
    const preset = globalThis.__holzDebug.setHdrPreset('studio-small-03');
    await Promise.all([custom, preset]);
    return {
      source: globalThis.__holzDebug.state.hdrSource,
      preset: globalThis.__holzDebug.state.hdrPreset,
      enabled: localStorage.getItem('daeGraphicsHdr'),
      storedPreset: localStorage.getItem('daeGraphicsHdrPreset'),
    };
  });
  expect(presetRace.source).toBe('preset');
  expect(presetRace.preset).toBe('studio-small-03');
  expect(presetRace.enabled).toBe('1');
  expect(presetRace.storedPreset).toBe('studio-small-03');

  const offRace = await page.evaluate(async () => {
    const buffer = await (await fetch('assets/env/sunset_jhbcentral_1k.hdr')).arrayBuffer();
    const custom = globalThis.__holzDebug.setCustomHdr(buffer, 'race-off.hdr');
    const disabled = globalThis.__holzDebug.setHdrEnabled(false);
    await Promise.all([custom, disabled]);
    return {
      source: globalThis.__holzDebug.state.hdrSource,
      enabled: localStorage.getItem('daeGraphicsHdr'),
      storedPreset: localStorage.getItem('daeGraphicsHdrPreset'),
    };
  });
  expect(offRace.source).toBe('room');
  expect(offRace.enabled).toBe('0');
  expect(offRace.storedPreset).toBe('studio-small-03');
});

test('missing custom HDR falls back without overwriting the saved choice', async ({ page }) => {
  test.setTimeout(90000);
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );

  await page.evaluate(async () => {
    const buffer = await (await fetch('assets/env/autumn_field_puresky_1k.hdr')).arrayBuffer();
    await globalThis.__holzDebug.setCustomHdr(buffer, 'stored.hdr');
  });
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrSource === 'custom',
    null,
    { timeout: 30000 },
  );

  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.open('holzviewer-library', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('keys', 'readwrite');
      tx.objectStore('keys').delete('settingsCustomHdr');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });

  await page.reload();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );
  const fallback = await page.evaluate(() => ({
    storedPreset: localStorage.getItem('daeGraphicsHdrPreset'),
    error: globalThis.__holzDebug.state.hdrError,
    source: globalThis.__holzDebug.state.hdrSource,
  }));
  expect(fallback.storedPreset).toBe('custom');
  expect(fallback.error).toBe('custom-missing');
  expect(fallback.source).toBe('preset');
});

test('custom HDR rejects truncated, wrong-orientation and oversized data', async ({ page }) => {
  test.setTimeout(90000);
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );

  const result = await page.evaluate(async () => {
    const encoder = new TextEncoder();
    const make = (header, data = []) => {
      const head = encoder.encode(header);
      const out = new Uint8Array(head.length + data.length);
      out.set(head, 0);
      out.set(data, head.length);
      return out.buffer;
    };

    const truncated = make(
      '#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 1 +X 8\n',
      [2, 2, 0, 8, 136, 10, 136, 20, 136, 30, 136],
    );
    const wrongOrientation = make(
      '#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n+Y 1 +X 8\n',
      [0, 0, 0, 1],
    );
    const oversized = make(
      '#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 1 +X 5000\n',
    );

    const values = [];
    for (const [buffer, name] of [
      [truncated, 'truncated.hdr'],
      [wrongOrientation, 'wrong-orientation.hdr'],
      [oversized, 'oversized.hdr'],
    ]) {
      values.push(await globalThis.__holzDebug.setCustomHdr(buffer, name));
    }
    return {
      values,
      source: globalThis.__holzDebug.state.hdrSource,
      preset: globalThis.__holzDebug.state.hdrPreset,
    };
  });

  expect(result.values).toEqual([false, false, false]);
  expect(result.source).toBe('preset');
  expect(result.preset).toBe('studio-small-03');
});
