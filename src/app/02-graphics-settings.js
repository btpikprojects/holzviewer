/* ---------- graphics settings ---------- */

const SETTINGS_HDR_KEY = 'daeGraphicsHdr';
const SETTINGS_HDR_PRESET_KEY = 'daeGraphicsHdrPreset';
const SETTINGS_DIRECTIONAL_KEY = 'daeGraphicsDirectional';
const SETTINGS_SHADOWS_KEY = 'daeGraphicsShadows';
const SETTINGS_SSAO_KEY = 'daeGraphicsSsao';
const SETTINGS_CUSTOM_HDR_KEY = 'settingsCustomHdr';
const SETTINGS_CUSTOM_HDR_NAME_KEY = 'daeGraphicsCustomHdrName';
const CUSTOM_HDR_MAX_BYTES = 64 * 1024 * 1024;
let customHdrEnvironment = null;

keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.bias = -0.0005;
keyLight.shadow.normalBias = 0.02;

let graphicsComposer = null;
let graphicsSsaoPass = null;

function readSettingString(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

function readSettingBool(key, fallback) {
  const value = readSettingString(key, null);
  if (value === null) return fallback;
  return value === '1' || value === 'true';
}

function writeSettingString(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

let hdrLoadToken = 0;

function refreshSettingsUi() {
  if (!dom.settingsMenu) return;

  const setToggle = (button, on, disabled = false) => {
    if (!button) return;
    button.classList.toggle('is-on', Boolean(on));
    button.setAttribute('aria-checked', String(Boolean(on)));
    button.disabled = Boolean(disabled);
  };

  setToggle(dom.settingsHdrToggle, state.hdrEnabled === true);
  setToggle(dom.settingsDirectionalToggle, state.directionalLightEnabled !== false);
  setToggle(dom.settingsShadowsToggle, state.shadowsEnabled === true,
    state.directionalLightEnabled === false);
  setToggle(dom.settingsSsaoToggle, state.ssaoEnabled === true);

  if (dom.settingsHdrPreset) {
    if (dom.settingsHdrPreset.options.length !== HDR_PRESETS.length + 1) {
      const options = HDR_PRESETS.map((preset) => {
        const option = document.createElement('option');
        option.value = preset.id;
        option.textContent = preset.label;
        return option;
      });
      const custom = document.createElement('option');
      custom.value = 'custom';
      custom.dataset.custom = 'true';
      options.push(custom);
      dom.settingsHdrPreset.replaceChildren(...options);
    }

    const customOption = dom.settingsHdrPreset.querySelector('option[value="custom"]');
    if (customOption) customOption.textContent = t('settingsHdrCustom');

    const known = HDR_PRESETS.some((preset) => preset.id === state.hdrPreset);
    dom.settingsHdrPreset.value = state.hdrPreset === 'custom'
      ? 'custom'
      : (known ? state.hdrPreset : defaultHdrPresetId());
  }

  if (dom.settingsHdrCustomName) {
    dom.settingsHdrCustomName.textContent = state.hdrCustomName
      ? t('settingsHdrCustomFile', { name: state.hdrCustomName })
      : t('settingsHdrCustomHint');
  }

  if (dom.settingsHdrStatus) {
    let text = '';
    let isError = false;
    if (state.hdrLoading) {
      text = t('settingsHdrLoading');
    } else if (state.hdrError === 'custom-too-large') {
      text = t('settingsHdrTooLarge');
      isError = true;
    } else if (state.hdrError === 'not-saved') {
      text = t('settingsHdrNotSaved');
      isError = true;
    } else if (state.hdrError === 'custom-missing') {
      text = t('settingsHdrCustomMissing');
      isError = true;
    } else if (state.hdrError) {
      text = t('settingsHdrError');
      isError = true;
    }
    dom.settingsHdrStatus.textContent = text;
    dom.settingsHdrStatus.classList.toggle('is-error', isError);
  }
}


function defaultHdrPresetId() {
  return HDR_PRESETS[0]?.id || 'studio-small-03';
}

function normalizeHdrPresetId(id) {
  if (id === 'custom') return 'custom';
  return HDR_PRESETS.some((preset) => preset.id === id) ? id : defaultHdrPresetId();
}

async function setHdrPreset(id, { persist = true } = {}) {
  const preset = HDR_PRESETS.find((item) => item.id === id);
  if (!preset) return false;

  const token = ++hdrLoadToken;
  state.hdrLoading = true;
  state.hdrError = '';
  refreshSettingsUi();

  try {
    const environment = await loadPresetEnvironment(id);
    if (token !== hdrLoadToken) return false;

    scene.environment = environment;
    state.hdrEnabled = true;
    state.hdrPreset = id;
    state.hdrSource = 'preset';
    state.hdrEnvironmentLoaded = true;
    state.hdrLoading = false;
    state.hdrError = '';
    if (persist) {
      writeSettingString(SETTINGS_HDR_KEY, '1');
      writeSettingString(SETTINGS_HDR_PRESET_KEY, id);
    }
    refreshSettingsUi();
    return true;
  } catch (error) {
    if (token === hdrLoadToken) {
      state.hdrLoading = false;
      state.hdrError = error?.message || 'HDR environment failed';
      refreshSettingsUi();
      toast(t('settingsHdrError'), 'warn', 5000);
    }
    console.warn('HDR preset failed', error);
    return false;
  }
}

async function readCustomHdrRecord() {
  try {
    const record = await idbGet(KEYS, SETTINGS_CUSTOM_HDR_KEY);
    if (!record || !record.bytes) return null;
    return record;
  } catch {
    return null;
  }
}

function adoptCustomEnvironment(environment, name) {
  const previous = customHdrEnvironment;
  customHdrEnvironment = environment;
  scene.environment = environment;
  state.hdrEnabled = true;
  state.hdrPreset = 'custom';
  state.hdrSource = 'custom';
  state.hdrCustomName = name;
  state.hdrEnvironmentLoaded = true;
  state.hdrLoading = false;
  state.hdrError = '';
  if (previous && previous !== environment) previous.dispose?.();
}

async function applyCustomHdrBytes(bytes, name, { persist = true, token = hdrLoadToken } = {}) {
  const arrayBuffer = bytes instanceof ArrayBuffer
    ? bytes
    : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const environment = createCustomHdrEnvironment(arrayBuffer);
  if (token !== hdrLoadToken) {
    environment.dispose?.();
    return false;
  }
  adoptCustomEnvironment(environment, name);
  refreshSettingsUi();

  if (!persist) return true;

  try {
    await idbPut(KEYS, SETTINGS_CUSTOM_HDR_KEY, {
      name,
      bytes: arrayBuffer,
      size: arrayBuffer.byteLength,
      savedAt: Date.now(),
    });
    if (token !== hdrLoadToken) return false;
    writeSettingString(SETTINGS_HDR_KEY, '1');
    writeSettingString(SETTINGS_HDR_PRESET_KEY, 'custom');
    writeSettingString(SETTINGS_CUSTOM_HDR_NAME_KEY, name);
  } catch (error) {
    if (token === hdrLoadToken) {
      state.hdrError = 'not-saved';
      refreshSettingsUi();
      toast(t('settingsHdrNotSaved'), 'warn', 5000);
    }
    console.warn('Custom HDR could not be saved', error);
  }
  refreshSettingsUi();
  return true;
}

function hdrFailureCode(error) {
  const message = String(error?.message || '');
  if (/dimensions are too large/i.test(message)) return 'custom-too-large';
  return message || 'HDR environment failed';
}

function validateCustomHdrInput(bytes, name) {
  const cleanName = String(name || '').trim();
  const byteLength = Number(bytes?.byteLength) || 0;
  if (!cleanName || !byteLength) return { error: 'custom-invalid' };
  if (byteLength > CUSTOM_HDR_MAX_BYTES) return { error: 'custom-too-large' };
  return { name: cleanName };
}

async function runCustomHdrRequest(bytes, name, token) {
  try {
    const ok = await applyCustomHdrBytes(bytes, name, { persist: true, token });
    if (token !== hdrLoadToken) return false;
    return ok;
  } catch (error) {
    if (token === hdrLoadToken) {
      state.hdrLoading = false;
      state.hdrError = hdrFailureCode(error);
      refreshSettingsUi();
      toast(t('settingsHdrError'), 'warn', 5000);
    }
    console.warn('Custom HDR failed', error);
    return false;
  }
}

async function setCustomHdr(bytes, name) {
  const validated = validateCustomHdrInput(bytes, name);
  if (validated.error) {
    state.hdrError = validated.error;
    refreshSettingsUi();
    return false;
  }

  const token = ++hdrLoadToken;
  state.hdrLoading = true;
  state.hdrError = '';
  refreshSettingsUi();
  return runCustomHdrRequest(bytes, validated.name, token);
}

async function setCustomHdrFile(file) {
  if (!file) return false;

  const token = ++hdrLoadToken;
  state.hdrLoading = true;
  state.hdrError = '';
  refreshSettingsUi();

  try {
    const buffer = await file.arrayBuffer();
    if (token !== hdrLoadToken) return false;
    const validated = validateCustomHdrInput(buffer, file.name);
    if (validated.error) {
      if (token === hdrLoadToken) {
        state.hdrLoading = false;
        state.hdrError = validated.error;
        refreshSettingsUi();
      }
      return false;
    }
    return await runCustomHdrRequest(buffer, validated.name, token);
  } catch (error) {
    if (token === hdrLoadToken) {
      state.hdrLoading = false;
      state.hdrError = hdrFailureCode(error);
      refreshSettingsUi();
      toast(t('settingsHdrError'), 'warn', 5000);
    }
    console.warn('Custom HDR file failed', error);
    return false;
  }
}

async function setHdrEnabled(enabled) {
  if (!enabled) {
    ++hdrLoadToken;
    scene.environment = getRoomEnvironment();
    state.hdrEnabled = false;
    state.hdrSource = 'room';
    state.hdrEnvironmentLoaded = false;
    state.hdrLoading = false;
    state.hdrError = '';
    writeSettingString(SETTINGS_HDR_KEY, '0');
    refreshSettingsUi();
    return true;
  }

  if (state.hdrPreset !== 'custom') {
    return setHdrPreset(normalizeHdrPresetId(state.hdrPreset));
  }

  const token = ++hdrLoadToken;
  state.hdrLoading = true;
  state.hdrError = '';
  refreshSettingsUi();

  if (customHdrEnvironment) {
    if (token !== hdrLoadToken) return false;
    adoptCustomEnvironment(customHdrEnvironment, state.hdrCustomName || 'custom.hdr');
    writeSettingString(SETTINGS_HDR_KEY, '1');
    refreshSettingsUi();
    return true;
  }

  const record = await readCustomHdrRecord();
  if (token !== hdrLoadToken) return false;

  if (record) {
    try {
      const ok = await applyCustomHdrBytes(
        record.bytes,
        record.name || state.hdrCustomName || 'custom.hdr',
        { persist: false, token },
      );
      if (token !== hdrLoadToken) return false;
      writeSettingString(SETTINGS_HDR_KEY, '1');
      return ok;
    } catch (error) {
      console.warn('Stored custom HDR could not be applied', error);
      if (token === hdrLoadToken) state.hdrError = 'custom-missing';
    }
  } else if (token === hdrLoadToken) {
    state.hdrError = 'custom-missing';
  }

  const ok = await setHdrPreset(defaultHdrPresetId(), { persist: false });
  state.hdrError = 'custom-missing';
  writeSettingString(SETTINGS_HDR_KEY, '1');
  refreshSettingsUi();
  toast(t('settingsHdrCustomMissing'), 'warn', 5000);
  return ok;
}

function shadowsActive() {
  return Boolean(state.shadowsEnabled && state.directionalLightEnabled);
}

function updateShadowCamera() {
  const radius = Math.max(Number(state.radius) || 1, 0.5);
  const camera = keyLight.shadow.camera;
  camera.left = -radius * 2.2;
  camera.right = radius * 2.2;
  camera.top = radius * 2.2;
  camera.bottom = -radius * 2.2;
  camera.near = 0.1;
  camera.far = Math.max(radius * 10, 10);
  camera.updateProjectionMatrix();
  updateSsaoScale();
}

function refreshShadowDecorations() {
  if (shadowCatcher) {
    shadowCatcher.visible = shadowsActive() && state.hasModel && stageGroup.visible;
  }
  walkShadow.visible = state.walkMode ? !shadowsActive() : false;
  refreshContactShadowVisibility();
}

function updateShadowState() {
  const active = shadowsActive();
  renderer.shadowMap.enabled = active;
  keyLight.castShadow = active;
  keyLight.visible = state.directionalLightEnabled !== false;
  updateShadowCamera();
  applyModelShadowFlags(modelHolder);
  for (const batch of state.batches || []) {
    batch.castShadow = active;
    batch.receiveShadow = active;
  }
  refreshFacadeShadowFlags();
  refreshShadowDecorations();
}

function setDirectionalLightEnabled(enabled) {
  state.directionalLightEnabled = Boolean(enabled);
  writeSettingString(SETTINGS_DIRECTIONAL_KEY, enabled ? '1' : '0');
  updateShadowState();
  refreshSettingsUi();
}

function setShadowsEnabled(enabled) {
  state.shadowsEnabled = Boolean(enabled);
  writeSettingString(SETTINGS_SHADOWS_KEY, enabled ? '1' : '0');
  updateShadowState();
  refreshSettingsUi();
}

function applyModelShadowFlags(root) {
  const active = shadowsActive();
  root?.traverse?.((child) => {
    if (!child.isMesh) return;
    child.castShadow = active;
    child.receiveShadow = active;
  });
}

function refreshFacadeShadowFlags() {
  const active = shadowsActive();
  facadeGroup.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = active;
    child.receiveShadow = active;
  });
}

function resizeGraphicsComposer() {
  if (!graphicsComposer) return;
  const width = Math.max(1, dom.canvas.clientWidth || window.innerWidth);
  const height = Math.max(1, dom.canvas.clientHeight || window.innerHeight);
  const pixelRatio = renderer.getPixelRatio();
  graphicsComposer.setPixelRatio(pixelRatio);
  graphicsComposer.setSize(width, height);
}

function updateSsaoScale() {
  if (!graphicsSsaoPass) return;
  const radius = Math.max(Number(state.radius) || 1, 0.1);
  graphicsSsaoPass.kernelRadius = THREE.MathUtils.clamp(radius * 0.035, 0.05, 0.8);
  graphicsSsaoPass.minDistance = THREE.MathUtils.clamp(radius * 0.0005, 0.0001, 0.02);
  graphicsSsaoPass.maxDistance = THREE.MathUtils.clamp(radius * 0.08, 0.01, 0.8);
}

function syncSsaoCamera() {
  if (!graphicsSsaoPass) return;
  const uniforms = graphicsSsaoPass.ssaoMaterial.uniforms;
  uniforms.cameraNear.value = camera.near;
  uniforms.cameraFar.value = camera.far;
  uniforms.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
  uniforms.cameraInverseProjectionMatrix.value.copy(camera.projectionMatrixInverse);
}

function ensureGraphicsComposer() {
  if (graphicsComposer) return graphicsComposer;

  graphicsComposer = new EffectComposer(renderer);
  graphicsComposer.addPass(new RenderPass(scene, camera));

  graphicsSsaoPass = new SSAOPass(scene, camera, 1, 1);
  updateSsaoScale();
  graphicsComposer.addPass(graphicsSsaoPass);
  graphicsComposer.addPass(new OutputPass());

  resizeGraphicsComposer();
  if (globalThis.__holzDebug) {
    globalThis.__holzDebug.settingsComposer = graphicsComposer;
    globalThis.__holzDebug.ssaoPass = graphicsSsaoPass;
  }
  return graphicsComposer;
}

function setSsaoEnabled(enabled) {
  state.ssaoEnabled = Boolean(enabled);
  writeSettingString(SETTINGS_SSAO_KEY, enabled ? '1' : '0');
  if (enabled) {
    ensureGraphicsComposer();
    updateSsaoScale();
  }
  refreshSettingsUi();
}

function renderFrame() {
  if (state.ssaoEnabled) {
    ensureGraphicsComposer();
    syncSsaoCamera();
    graphicsComposer.render();
    return;
  }
  renderer.render(scene, camera);
}

async function initGraphicsSettings() {
  const enabled = readSettingBool(SETTINGS_HDR_KEY, true);
  const savedPreset = readSettingString(SETTINGS_HDR_PRESET_KEY, defaultHdrPresetId());

  state.hdrEnabled = enabled;
  state.hdrPreset = savedPreset === 'custom' ? 'custom' : normalizeHdrPresetId(savedPreset);
  state.hdrCustomName = readSettingString(SETTINGS_CUSTOM_HDR_NAME_KEY, '');
  state.directionalLightEnabled = readSettingBool(SETTINGS_DIRECTIONAL_KEY, false);
  state.shadowsEnabled = readSettingBool(SETTINGS_SHADOWS_KEY, false);
  state.ssaoEnabled = readSettingBool(SETTINGS_SSAO_KEY, false);
  updateShadowState();
  if (state.ssaoEnabled) ensureGraphicsComposer();

  if (!enabled) {
    scene.environment = getRoomEnvironment();
    state.hdrSource = 'room';
    state.hdrEnvironmentLoaded = false;
    state.hdrLoading = false;
    refreshSettingsUi();
    return;
  }

  if (state.hdrPreset === 'custom') {
    const record = await readCustomHdrRecord();
    if (record) {
      try {
        await applyCustomHdrBytes(record.bytes, record.name || state.hdrCustomName, { persist: false });
        return;
      } catch (error) {
        console.warn('Stored custom HDR could not be applied', error);
      }
    }
    state.hdrError = 'custom-missing';
    await setHdrPreset(defaultHdrPresetId(), { persist: false });
    state.hdrError = 'custom-missing';
    refreshSettingsUi();
    toast(t('settingsHdrCustomMissing'), 'warn', 5000);
    return;
  }

  const ok = await setHdrPreset(state.hdrPreset, { persist: false });
  if (!ok) {
    state.hdrLoading = false;
    refreshSettingsUi();
  }
}
