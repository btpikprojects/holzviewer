/* Generated from src/app/*.js by scripts/build-app.mjs. Edit the source parts, not this file. */

// ---- 00-core-scene.js ----

import * as THREE from './core/three.js';
import {
  OrbitControls,
  LineSegments2,
  LineSegmentsGeometry,
  LineMaterial,
  OBJLoader,
  MTLLoader,
  ColladaLoader,
  TGALoader,
  GLTFLoader,
  RoomEnvironment,
  EffectComposer,
  RenderPass,
  SSAOPass,
  OutputPass,
} from './core/three.js';

import { state } from './core/state.js';
import { $$, dom } from './core/dom.js';
import {
  REDUCED_MOTION,
  SUPPORTED_FILE,
  IMAGE_FILE,
  INTEGER,
  formatBytes,
  formatDimension,
  baseName,
  formatTriangles,
  groupColor,
} from './core/utils.js';

import { toast } from './ui/toast.js';
import { showLoader, hideLoader, setLoaderStatus, setRing, nextPaint } from './ui/loader.js';
import { language, setLanguage, t, countWord } from './ui/i18n.js';
import { initLibrary } from './library/library-ui.js';
import { idbGet, idbPut, KEYS } from './security/idb.js';

const FACADE_METAL_METALNESS = 0.65;
const FACADE_METAL_ROUGHNESS = 0.12;
const FACADE_METAL_ENV_INTENSITY = 2.2;
const FACADE_ROUGHNESS_STORAGE = 'daeFacadeRoughness';
try {
  const raw = localStorage.getItem(FACADE_ROUGHNESS_STORAGE);
  if (raw !== null && raw !== '') {
    const stored = Number(raw);
    if (Number.isFinite(stored)) {
      state.facadeRoughness = THREE.MathUtils.clamp(stored, 0, 1);
    }
  }
} catch {}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas: dom.canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
} catch (error) {
  dom.fatal.hidden = false;
  throw error;
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(dom.canvas.clientWidth || window.innerWidth, dom.canvas.clientHeight || window.innerHeight, false);
renderer.localClippingEnabled = true;
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x07090d, 22, 90);

const camera = new THREE.PerspectiveCamera(
  40,
  (dom.canvas.clientWidth || window.innerWidth) / (dom.canvas.clientHeight || window.innerHeight),
  0.01,
  10000,
);
camera.position.set(5.4, 3.5, 6.9);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.15, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enableRotate = false;
controls.rotateSpeed = 0.72;
controls.zoomSpeed = 0.9;
controls.panSpeed = 0.72;
controls.screenSpacePanning = true;
controls.minPolarAngle = 0.01;
controls.maxPolarAngle = Math.PI - 0.01;
controls.minDistance = 0.4;
controls.maxDistance = 40;
controls.autoRotate = false;
controls.autoRotateSpeed = 0.65;

scene.environment = (() => {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const texture = pmrem.fromScene(room, 0.04).texture;
  pmrem.dispose();
  room.dispose?.();
  return texture;
})();
scene.environmentIntensity = 1.0;

const hemiLight = new THREE.HemisphereLight(0xaec6ff, 0x090a0d, 0.34);
scene.add(hemiLight);

const keyTarget = new THREE.Object3D();
keyTarget.position.set(0, 1, 0);
scene.add(keyTarget);

const keyLight = new THREE.DirectionalLight(0xfff2e2, 2.0);
keyLight.target = keyTarget;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x7fa8ff, 0.8);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xbfe3ff, 1.45);
scene.add(rimLight);

const modelHolder = new THREE.Group();
scene.add(modelHolder);

const modelSources = new THREE.Group();
modelSources.name = 'Model sources';

const facadeGroup = new THREE.Group();
facadeGroup.name = 'Facade sheets';
scene.add(facadeGroup);

const facadeSelectionGroup = new THREE.Group();
facadeSelectionGroup.name = 'Facade selection';
scene.add(facadeSelectionGroup);

const facadeBaseHandleGroup = new THREE.Group();
facadeBaseHandleGroup.name = 'Facade base handle';
facadeBaseHandleGroup.visible = false;
scene.add(facadeBaseHandleGroup);

const facadeBlendeHandleGroup = new THREE.Group();
facadeBlendeHandleGroup.name = 'Facade blende handles';
facadeBlendeHandleGroup.visible = false;
scene.add(facadeBlendeHandleGroup);

const facadeWallHandleGroup = new THREE.Group();
facadeWallHandleGroup.name = 'Facade wall handles';
facadeWallHandleGroup.visible = false;
scene.add(facadeWallHandleGroup);

const facadeRoofHandleGroup = new THREE.Group();
facadeRoofHandleGroup.name = 'Facade roof handles';
facadeRoofHandleGroup.visible = false;
scene.add(facadeRoofHandleGroup);

const facadeElevationHandleGroup = new THREE.Group();
facadeElevationHandleGroup.name = 'Facade elevation handles';
facadeElevationHandleGroup.visible = false;
scene.add(facadeElevationHandleGroup);

const facadeRotationHandleGroup = new THREE.Group();
facadeRotationHandleGroup.name = 'Facade rotation handles';
facadeRotationHandleGroup.visible = false;
scene.add(facadeRotationHandleGroup);

const hoverHighlightGroup = new THREE.Group();
hoverHighlightGroup.name = 'Hover highlight';
scene.add(hoverHighlightGroup);

const hoverFaceMaterial = new THREE.MeshBasicMaterial({
  color: 0xffb066,
  transparent: true,
  opacity: 0.3,
  side: THREE.DoubleSide,
  depthTest: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});

const hoverFaceOutlineMaterial = new THREE.LineBasicMaterial({
  color: 0xffc17a,
  transparent: true,
  opacity: 0.9,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

let hoverHighlightMesh = null;

const selectionOutline = new THREE.Group();
selectionOutline.visible = false;
selectionOutline.renderOrder = 999;
scene.add(selectionOutline);

const selectionEdgeMaterial = new THREE.LineBasicMaterial({
  color: 0xff8a00,
  transparent: true,
  opacity: 0.95,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const selectionTint = new THREE.Group();
selectionTint.visible = false;
selectionTint.renderOrder = 998;
scene.add(selectionTint);

const selectionTintMaterial = new THREE.MeshBasicMaterial({
  color: 0xff8a00,
  transparent: true,
  opacity: 0.18,
  depthTest: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});

const stageGroup = new THREE.Group();
stageGroup.visible = false;
scene.add(stageGroup);

const rulerGroup = new THREE.Group();
rulerGroup.visible = false;
scene.add(rulerGroup);

const rulerLineMaterial = new LineMaterial({
  color: 0x7fe9ff,
  linewidth: 2.2,
  transparent: true,
  opacity: 0.96,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const rulerDimMaterial = new LineMaterial({
  color: 0x7fe9ff,
  linewidth: 1.1,
  transparent: true,
  opacity: 0.38,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

rulerLineMaterial.resolution.set(window.innerWidth, window.innerHeight);
rulerDimMaterial.resolution.set(window.innerWidth, window.innerHeight);

const rulerPointMaterial = new THREE.PointsMaterial({
  color: 0xc4f8ff,
  size: 7,
  sizeAttenuation: false,
  transparent: true,
  opacity: 0.95,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

// ---- 01-hdr-environment.js ----
// CC0 HDRIs from Poly Haven. The radiance data is decoded in place and
// prefiltered with PMREM so the facade metal gets bright, directional
// reflections instead of the flat room environment.

const HDR_PRESETS = [
  {
    id: 'studio-small-03',
    label: 'Studio Small 03',
    url: 'assets/env/studio_small_03_1k.hdr',
  },
  {
    id: 'studio-small-09',
    label: 'Studio Small 09',
    url: 'assets/env/studio_small_09_1k.hdr',
  },
  {
    id: 'autumn-field',
    label: 'Autumn Field',
    url: 'assets/env/autumn_field_puresky_1k.hdr',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    url: 'assets/env/sunset_jhbcentral_1k.hdr',
  },
];

const hdrEnvironmentCache = new Map();
let roomEnvironment = null;

function hdrHeaderEnd(bytes) {
  for (let index = 0; index + 1 < bytes.length; index += 1) {
    if (bytes[index] === 10 && bytes[index + 1] === 10) return index + 2;
    if (index + 3 < bytes.length
      && bytes[index] === 13 && bytes[index + 1] === 10
      && bytes[index + 2] === 13 && bytes[index + 3] === 10) return index + 4;
  }
  return -1;
}

function decodeRgbe(buffer, maxPixels = Infinity) {
  const bytes = new Uint8Array(buffer);
  const headerEnd = hdrHeaderEnd(bytes);
  if (headerEnd < 0) throw new Error('HDR header is missing');
  let lineEnd = headerEnd;
  while (lineEnd < bytes.length && bytes[lineEnd] !== 10) lineEnd += 1;
  const resolution = new TextDecoder('ascii')
    .decode(bytes.subarray(headerEnd, lineEnd))
    .trim();
  const match = /^([+-])Y\s+(\d+)\s+([+-])X\s+(\d+)$/.exec(resolution);
  if (!match || match[1] !== '-' || match[3] !== '+') {
    throw new Error(`Unsupported HDR orientation: ${resolution}`);
  }
  const height = Number(match[2]);
  const width = Number(match[4]);
  if (!(width > 0 && height > 0)) throw new Error('HDR size is invalid');
  if (width > 4096 || height > 2048 || width * height > maxPixels) {
    throw new Error('HDR dimensions are too large');
  }

  const pixels = new Float32Array(width * height * 4);
  const scanline = new Uint8Array(width * 4);
  let offset = lineEnd + 1;

  for (let y = 0; y < height; y += 1) {
    const rle = width >= 8 && width < 32768
      && offset + 4 <= bytes.length
      && bytes[offset] === 2 && bytes[offset + 1] === 2
      && ((bytes[offset + 2] << 8) | bytes[offset + 3]) === width;
    if (rle) {
      offset += 4;
      for (let channel = 0; channel < 4; channel += 1) {
        let x = 0;
        while (x < width) {
          if (offset >= bytes.length) throw new Error('HDR scanline is truncated');
          const count = bytes[offset];
          offset += 1;
          if (count > 128) {
            const run = count - 128;
            if (offset >= bytes.length) throw new Error('HDR scanline is truncated');
            const value = bytes[offset];
            offset += 1;
            if (x + run > width) throw new Error('HDR run is too long');
            for (let index = 0; index < run; index += 1) {
              scanline[(x + index) * 4 + channel] = value;
            }
            x += run;
          } else {
            if (count === 0 || x + count > width || offset + count > bytes.length) {
              throw new Error('HDR literal is invalid');
            }
            for (let index = 0; index < count; index += 1) {
              scanline[(x + index) * 4 + channel] = bytes[offset + index];
            }
            offset += count;
            x += count;
          }
        }
      }
    } else {
      if (offset + width * 4 > bytes.length) throw new Error('HDR data is truncated');
      scanline.set(bytes.subarray(offset, offset + width * 4));
      offset += width * 4;
    }

    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const exponent = scanline[x * 4 + 3];
      if (exponent === 0) {
        pixels[index + 3] = 1;
        continue;
      }
      const scale = Math.pow(2, exponent - 128) / 256;
      pixels[index] = (scanline[x * 4] + 0.5) * scale;
      pixels[index + 1] = (scanline[x * 4 + 1] + 0.5) * scale;
      pixels[index + 2] = (scanline[x * 4 + 2] + 0.5) * scale;
      pixels[index + 3] = 1;
    }
  }

  return { pixels, width, height };
}

function createEnvironmentFromPixels(pixels, width, height) {
  const texture = new THREE.DataTexture(
    pixels,
    width,
    height,
    THREE.RGBAFormat,
    THREE.FloatType,
  );
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  try {
    return pmrem.fromEquirectangular(texture).texture;
  } finally {
    texture.dispose();
    pmrem.dispose();
  }
}

function createEnvironmentFromBuffer(buffer, maxPixels = Infinity) {
  const { pixels, width, height } = decodeRgbe(buffer, maxPixels);
  return createEnvironmentFromPixels(pixels, width, height);
}

function createCustomHdrEnvironment(bytes) {
  const arrayBuffer = bytes instanceof ArrayBuffer
    ? bytes
    : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const decoded = decodeRgbe(arrayBuffer, 8_388_608);
  if (decoded.width > 4096 || decoded.height > 2048) {
    throw new Error('HDR dimensions are too large');
  }
  return createEnvironmentFromPixels(decoded.pixels, decoded.width, decoded.height);
}

function getRoomEnvironment() {
  if (roomEnvironment) return roomEnvironment;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  try {
    roomEnvironment = pmrem.fromScene(room, 0.04).texture;
  } finally {
    room.dispose?.();
    pmrem.dispose();
  }
  return roomEnvironment;
}

async function loadPresetEnvironment(id) {
  const preset = HDR_PRESETS.find((item) => item.id === id);
  if (!preset) throw new Error(`Unknown HDR preset: ${id}`);
  if (hdrEnvironmentCache.has(id)) return hdrEnvironmentCache.get(id);

  const response = await fetch(preset.url, { cache: 'force-cache' });
  if (!response.ok) throw new Error(`HDR is unavailable: ${response.status}`);
  const environment = createEnvironmentFromBuffer(await response.arrayBuffer());
  hdrEnvironmentCache.set(id, environment);
  return environment;
}

// ---- 02-graphics-settings.js ----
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
  state.directionalLightEnabled = readSettingBool(SETTINGS_DIRECTIONAL_KEY, true);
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

// ---- 03-walk-controller.js ----
/* ---------- walk mode ---------- */

const WALK_PLAYER_RADIUS = 0.24;
const WALK_PLAYER_HEIGHT = 1.8;
const WALK_EYE_HEIGHT = 1.68;
const WALK_SUPPORT_RADIUS = WALK_PLAYER_RADIUS + 0.03;
const WALK_COLLISION_SKIN = 0.002;
const WALK_GRID_CELL_SIZE = 2;
const WALK_GRID_MAX_CELLS = 64;
const WALK_THIRD_PERSON_DISTANCE = 4.2;
const WALK_THIRD_PERSON_TARGET_HEIGHT = 1.35;
const WALK_GRAVITY = 20;
const WALK_JUMP_SPEED = 7;
const WALK_FLOOR_EPSILON = 0.08;
const WALK_STEP_UP = 0.32;
const WALK_CHARACTER_URL = 'assets/characters/business-man.glb';
const WALK_ANIMATIONS_URL = 'assets/characters/mixamo-animations.json';
const WALK_JUMP_CLIP_START = 0.8;
const WALK_JUMP_CLIP_END = 1.2;
const WALK_JUMP_AIRTIME = (2 * WALK_JUMP_SPEED) / WALK_GRAVITY;
const WALK_ANIMATION_TIME_SCALES = {
  idle: 1,
  walk: 2,
  run: 1.05,
  jump: (WALK_JUMP_CLIP_END - WALK_JUMP_CLIP_START) / WALK_JUMP_AIRTIME,
};
const WALK_CHARACTER_HEIGHT = 1.8;
// The rigged GLB faces +Z; the walk forward vector at yaw 0 is -Z.
const WALK_CHARACTER_FACING_OFFSET = Math.PI;

function makeSidewalkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const context = canvas.getContext('2d');
  context.fillStyle = '#4b5057';
  context.fillRect(0, 0, 512, 512);
  const cells = 4;
  const cell = 512 / cells;

  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const seed = (x * 37 + y * 71) % 17;
      const shade = 112 + (seed % 6) * 5;
      context.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 6})`;
      context.fillRect(x * cell + 3, y * cell + 3, cell - 6, cell - 6);
      context.fillStyle = 'rgba(255,255,255,.07)';
      context.fillRect(x * cell + 4, y * cell + 4, cell - 8, 1.5);
      context.fillStyle = 'rgba(35,38,44,.07)';
      context.fillRect(x * cell + 4, y * cell + cell - 6, cell - 8, 2);
    }
  }

  context.strokeStyle = '#44494f';
  context.lineWidth = 5;
  for (let i = 0; i <= cells; i++) {
    context.beginPath();
    context.moveTo(i * cell, 0);
    context.lineTo(i * cell, 512);
    context.stroke();
    context.beginPath();
    context.moveTo(0, i * cell);
    context.lineTo(512, i * cell);
    context.stroke();
  }

  context.fillStyle = 'rgba(25,28,33,.18)';
  for (let i = 0; i < 1200; i++) {
    const x = (i * 73) % 512;
    const y = (i * 151) % 512;
    context.fillRect(x, y, 2, 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

const walkGround = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshStandardMaterial({
    map: makeSidewalkTexture(),
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0.35,
  }),
);
walkGround.rotation.x = -Math.PI / 2;
walkGround.position.y = -0.012;
walkGround.visible = false;
walkGround.receiveShadow = true;
scene.add(walkGround);

const walkShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({
    map: makeContactShadowTexture(),
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    toneMapped: false,
  }),
);
walkShadow.rotation.x = -Math.PI / 2;
walkShadow.position.y = -0.004;
walkShadow.visible = false;
walkShadow.renderOrder = 2;
scene.add(walkShadow);

const walkCharacterGroup = new THREE.Group();
walkCharacterGroup.name = 'Walk character';
walkCharacterGroup.visible = false;
scene.add(walkCharacterGroup);

let walkCharacterModel = null;
let walkCharacterMixer = null;
let walkCharacterActiveAction = null;
let walkCharacterLoadPromise = null;
const walkCharacterActions = {};
const walkCameraForward = new THREE.Vector3();
const walkCameraTarget = new THREE.Vector3();
const walkCameraDirection = new THREE.Vector3();

function walkLook(dx, dy) {
  state.walkYaw -= dx * 0.0022;
  state.walkPitch = THREE.MathUtils.clamp(state.walkPitch - dy * 0.0022, -1.45, 1.45);
}

function dampWalkAngle(current, target, lambda, delta) {
  const difference = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + difference * (1 - Math.exp(-lambda * Math.max(delta, 0)));
}

let walkCollisionWorld = null;
const WALK_SUPPORT_OFFSETS = [
  [0, 0],
  [1, 0],
  [0.70710678, 0.70710678],
  [0, 1],
  [-0.70710678, 0.70710678],
  [-1, 0],
  [-0.70710678, -0.70710678],
  [0, -1],
  [0.70710678, -0.70710678],
];

function walkGridKey(ix, iz) {
  return (ix & 0xffff) * 65536 + (iz & 0xffff);
}

function addWalkTriangle(triangles, stats, kind, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const acx = cx - ax;
  const acy = cy - ay;
  const acz = cz - az;
  const nx = aby * acz - abz * acy;
  const ny = abz * acx - abx * acz;
  const nz = abx * acy - aby * acx;
  if (nx * nx + ny * ny + nz * nz < 1e-18) return;
  const minX = Math.min(ax, bx, cx);
  const maxX = Math.max(ax, bx, cx);
  const minY = Math.min(ay, by, cy);
  const maxY = Math.max(ay, by, cy);
  const minZ = Math.min(az, bz, cz);
  const maxZ = Math.max(az, bz, cz);
  triangles.push({
    ax, ay, az, bx, by, bz, cx, cy, cz,
    minX, maxX, minY, maxY, minZ, maxZ,
  });
  if (kind === 'model') stats.modelTriangles += 1;
  else stats.facadeTriangles += 1;
  const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ);
  if (span > stats.maxTriangleSpan) stats.maxTriangleSpan = span;
}

function walkClipPolygonPlane(poly, plane) {
  const count = poly.length / 3;
  if (!count) return poly;
  const nx = plane.normal.x;
  const ny = plane.normal.y;
  const nz = plane.normal.z;
  const constant = plane.constant;
  const out = [];
  let px = poly[(count - 1) * 3];
  let py = poly[(count - 1) * 3 + 1];
  let pz = poly[(count - 1) * 3 + 2];
  let pd = nx * px + ny * py + nz * pz + constant;
  let pin = pd >= -1e-6;
  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const cx = poly[i3];
    const cy = poly[i3 + 1];
    const cz = poly[i3 + 2];
    const cd = nx * cx + ny * cy + nz * cz + constant;
    const cin = cd >= -1e-6;
    if (cin) {
      if (!pin) {
        const t = pd / (pd - cd);
        out.push(px + (cx - px) * t, py + (cy - py) * t, pz + (cz - pz) * t);
      }
      out.push(cx, cy, cz);
    } else if (pin) {
      const t = pd / (pd - cd);
      out.push(px + (cx - px) * t, py + (cy - py) * t, pz + (cz - pz) * t);
    }
    px = cx;
    py = cy;
    pz = cz;
    pd = cd;
    pin = cin;
  }
  return out;
}

function walkClipPolygonY(poly, limit, sign) {
  const count = poly.length / 3;
  if (!count) return poly;
  const out = [];
  let px = poly[(count - 1) * 3];
  let py = poly[(count - 1) * 3 + 1];
  let pz = poly[(count - 1) * 3 + 2];
  let pd = (py - limit) * sign;
  let pin = pd >= -1e-6;
  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const cx = poly[i3];
    const cy = poly[i3 + 1];
    const cz = poly[i3 + 2];
    const cd = (cy - limit) * sign;
    const cin = cd >= -1e-6;
    if (cin) {
      if (!pin) {
        const t = pd / (pd - cd);
        out.push(px + (cx - px) * t, py + (cy - py) * t, pz + (cz - pz) * t);
      }
      out.push(cx, cy, cz);
    } else if (pin) {
      const t = pd / (pd - cd);
      out.push(px + (cx - px) * t, py + (cy - py) * t, pz + (cz - pz) * t);
    }
    px = cx;
    py = cy;
    pz = cz;
    pd = cd;
    pin = cin;
  }
  return out;
}

function addWalkPolygonTriangles(poly, triangles, stats, kind) {
  const count = poly.length / 3;
  if (count < 3) return;
  const ax = poly[0];
  const ay = poly[1];
  const az = poly[2];
  for (let i = 1; i < count - 1; i += 1) {
    const b = i * 3;
    const c = (i + 1) * 3;
    addWalkTriangle(
      triangles, stats, kind,
      ax, ay, az,
      poly[b], poly[b + 1], poly[b + 2],
      poly[c], poly[c + 1], poly[c + 2],
    );
  }
}

function addWalkMeshTriangles(mesh, kind, stats, triangles) {
  if (!mesh?.isMesh || !mesh.geometry?.attributes?.position) return;
  const geometry = mesh.geometry;
  const position = geometry.attributes.position;
  const count = position.count;
  if (!count) return;

  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const planes = [];
  for (const material of materials) {
    if (!Array.isArray(material?.clippingPlanes)) continue;
    for (const plane of material.clippingPlanes) {
      if (plane?.normal) planes.push(plane);
    }
  }

  mesh.updateWorldMatrix(true, false);
  const matrix = mesh.matrixWorld.elements;
  const world = new Float64Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const offset = i * 3;
    world[offset] = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12];
    world[offset + 1] = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13];
    world[offset + 2] = matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14];
  }

  const indices = geometry.index;
  const triangleCount = Math.floor((indices ? indices.count : count) / 3);
  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const ia = (indices ? indices.getX(triangle * 3) : triangle * 3) * 3;
    const ib = (indices ? indices.getX(triangle * 3 + 1) : triangle * 3 + 1) * 3;
    const ic = (indices ? indices.getX(triangle * 3 + 2) : triangle * 3 + 2) * 3;
    if (!planes.length) {
      addWalkTriangle(
        triangles, stats, kind,
        world[ia], world[ia + 1], world[ia + 2],
        world[ib], world[ib + 1], world[ib + 2],
        world[ic], world[ic + 1], world[ic + 2],
      );
      continue;
    }
    let poly = [
      world[ia], world[ia + 1], world[ia + 2],
      world[ib], world[ib + 1], world[ib + 2],
      world[ic], world[ic + 1], world[ic + 2],
    ];
    for (const plane of planes) {
      poly = walkClipPolygonPlane(poly, plane);
      if (poly.length < 9) break;
    }
    if (poly.length >= 9) addWalkPolygonTriangles(poly, triangles, stats, kind);
  }
}

function addWalkElementTriangles(element, triangles, stats) {
  const root = element?.object;
  if (!root || !root.visible || !isEffectivelyVisible(root)) return;
  const visit = (node) => {
    if (!node.visible) return;
    if (node.isMesh) addWalkMeshTriangles(node, 'model', stats, triangles);
    for (const child of node.children) visit(child);
  };
  visit(root);
}

function addWalkFacadeTriangles(triangles, stats) {
  for (const row of state.facadeRows || []) {
    if (!isFacadeRowVisible(row)) continue;
    for (const child of row.group?.children || []) {
      const sheet = child.userData?.facadeSheet;
      if (!sheet || child.userData?.facadeProxy) continue;
      if (!isFacadeSheetVisible(sheet)) continue;
      addWalkMeshTriangles(child, 'facade', stats, triangles);
    }
  }
}

function buildWalkCollisionGrid(triangles) {
  const grid = new Map();
  const large = [];
  const cell = WALK_GRID_CELL_SIZE;
  for (let index = 0; index < triangles.length; index += 1) {
    const tri = triangles[index];
    const ix0 = Math.floor(tri.minX / cell);
    const ix1 = Math.floor(tri.maxX / cell);
    const iz0 = Math.floor(tri.minZ / cell);
    const iz1 = Math.floor(tri.maxZ / cell);
    if ((ix1 - ix0 + 1) * (iz1 - iz0 + 1) > WALK_GRID_MAX_CELLS) {
      large.push(index);
      continue;
    }
    for (let ix = ix0; ix <= ix1; ix += 1) {
      for (let iz = iz0; iz <= iz1; iz += 1) {
        const key = walkGridKey(ix, iz);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(index);
      }
    }
  }
  return {
    triangles,
    grid,
    large,
    cell,
    stamps: new Uint32Array(triangles.length),
    queryId: 0,
  };
}

function buildWalkColliders() {
  const triangles = [];
  const stats = {
    modelTriangles: 0,
    facadeTriangles: 0,
    totalTriangles: 0,
    maxTriangleSpan: 0,
  };
  for (const element of state.elements || []) {
    addWalkElementTriangles(element, triangles, stats);
  }
  addWalkFacadeTriangles(triangles, stats);
  stats.totalTriangles = triangles.length;
  walkCollisionWorld = buildWalkCollisionGrid(triangles);
  state.walkCollisionInfo = stats;
  state.walkColliderCount = triangles.length;
  return stats;
}

function walkQueryTriangles(world, minX, maxX, minZ, maxZ, visit) {
  if (!world || !world.triangles.length) return false;
  let queryId = world.queryId + 1;
  if (queryId > 0xfffffffe) {
    world.stamps.fill(0);
    queryId = 1;
  }
  world.queryId = queryId;
  const cell = world.cell;
  const ix0 = Math.floor(minX / cell);
  const ix1 = Math.floor(maxX / cell);
  const iz0 = Math.floor(minZ / cell);
  const iz1 = Math.floor(maxZ / cell);
  const triangles = world.triangles;
  const stamps = world.stamps;
  for (let ix = ix0; ix <= ix1; ix += 1) {
    for (let iz = iz0; iz <= iz1; iz += 1) {
      const bucket = world.grid.get(walkGridKey(ix, iz));
      if (!bucket) continue;
      for (let index = 0; index < bucket.length; index += 1) {
        const triangleIndex = bucket[index];
        if (stamps[triangleIndex] === queryId) continue;
        stamps[triangleIndex] = queryId;
        if (visit(triangles[triangleIndex])) return true;
      }
    }
  }
  for (let index = 0; index < world.large.length; index += 1) {
    const triangleIndex = world.large[index];
    if (stamps[triangleIndex] === queryId) continue;
    stamps[triangleIndex] = queryId;
    if (visit(triangles[triangleIndex])) return true;
  }
  return false;
}

function walkCircleSegment2D(ax, az, bx, bz, x, z, radiusSq) {
  const ex = bx - ax;
  const ez = bz - az;
  const lengthSq = ex * ex + ez * ez;
  let closestX = ax;
  let closestZ = az;
  if (lengthSq > 1e-18) {
    let t = ((x - ax) * ex + (z - az) * ez) / lengthSq;
    if (t > 1) t = 1;
    else if (t < 0) t = 0;
    closestX = ax + ex * t;
    closestZ = az + ez * t;
  }
  const dx = x - closestX;
  const dz = z - closestZ;
  return dx * dx + dz * dz < radiusSq;
}

function walkCircleTriangle2D(ax, az, bx, bz, cx, cz, x, z, radiusSq) {
  let dx = ax - x;
  let dz = az - z;
  if (dx * dx + dz * dz < radiusSq) return true;
  dx = bx - x;
  dz = bz - z;
  if (dx * dx + dz * dz < radiusSq) return true;
  dx = cx - x;
  dz = cz - z;
  if (dx * dx + dz * dz < radiusSq) return true;
  if (walkCircleSegment2D(ax, az, bx, bz, x, z, radiusSq)) return true;
  if (walkCircleSegment2D(bx, bz, cx, cz, x, z, radiusSq)) return true;
  if (walkCircleSegment2D(cx, cz, ax, az, x, z, radiusSq)) return true;
  const area2 = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  if (Math.abs(area2) < 1e-12) return false;
  const c1 = (bx - ax) * (z - az) - (bz - az) * (x - ax);
  const c2 = (cx - bx) * (z - bz) - (cz - bz) * (x - bx);
  const c3 = (ax - cx) * (z - cz) - (az - cz) * (x - cx);
  return (c1 > 0 && c2 > 0 && c3 > 0) || (c1 < 0 && c2 < 0 && c3 < 0);
}

function walkCircleConvexPolygon2D(poly, x, z, radiusSq) {
  const count = poly.length / 3;
  if (count < 3) return false;
  let area2 = 0;
  let allPos = true;
  let allNeg = true;
  let prevX = poly[(count - 1) * 3];
  let prevZ = poly[(count - 1) * 3 + 2];
  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const cx = poly[i3];
    const cz = poly[i3 + 2];
    const dx = cx - x;
    const dz = cz - z;
    if (dx * dx + dz * dz < radiusSq) return true;
    if (walkCircleSegment2D(prevX, prevZ, cx, cz, x, z, radiusSq)) return true;
    const ex = cx - prevX;
    const ez = cz - prevZ;
    const cross = ex * (z - prevZ) - ez * (x - prevX);
    if (cross > 1e-10) allNeg = false;
    else if (cross < -1e-10) allPos = false;
    area2 += prevX * cz - cx * prevZ;
    prevX = cx;
    prevZ = cz;
  }
  return (area2 > 1e-10 && allPos) || (area2 < -1e-10 && allNeg);
}

function walkCylinderTriangle(tri, x, z, y0, y1, radiusSq) {
  if (tri.maxY <= y0 + 1e-4 || tri.minY >= y1 - 1e-4) return false;
  if (tri.minY >= y0 && tri.maxY <= y1) {
    return walkCircleTriangle2D(
      tri.ax, tri.az, tri.bx, tri.bz, tri.cx, tri.cz, x, z, radiusSq,
    );
  }
  let poly = [
    tri.ax, tri.ay, tri.az,
    tri.bx, tri.by, tri.bz,
    tri.cx, tri.cy, tri.cz,
  ];
  poly = walkClipPolygonY(poly, y0, 1);
  if (poly.length < 9) return false;
  poly = walkClipPolygonY(poly, y1, -1);
  if (poly.length < 9) return false;
  return walkCircleConvexPolygon2D(poly, x, z, radiusSq);
}

function walkCylinderCollides(x, z, y0, y1, radius) {
  const world = walkCollisionWorld;
  if (!world || !world.triangles.length) return false;
  const radiusSq = radius * radius;
  return walkQueryTriangles(world, x - radius, x + radius, z - radius, z + radius, (tri) => {
    if (tri.maxY <= y0 + 1e-4 || tri.minY >= y1 - 1e-4) return false;
    if (tri.maxX < x - radius || tri.minX > x + radius) return false;
    if (tri.maxZ < z - radius || tri.minZ > z + radius) return false;
    return walkCylinderTriangle(tri, x, z, y0, y1, radiusSq);
  });
}

function walkCollidesAt(x, z, feetY) {
  const radius = Math.max(0.01, WALK_PLAYER_RADIUS - WALK_COLLISION_SKIN);
  return walkCylinderCollides(
    x,
    z,
    feetY + 1e-4,
    feetY + WALK_PLAYER_HEIGHT - 1e-4,
    radius,
  );
}

function walkRayDownY(x, z, maxY) {
  const world = walkCollisionWorld;
  if (!world || !world.triangles.length) return -Infinity;
  let best = -Infinity;
  const test = (tri) => {
    if (tri.minY > maxY + 1e-4) return;
    if (tri.maxX < x - 1e-5 || tri.minX > x + 1e-5) return;
    if (tri.maxZ < z - 1e-5 || tri.minZ > z + 1e-5) return;
    const ax = tri.ax;
    const az = tri.az;
    const bx = tri.bx;
    const bz = tri.bz;
    const cx = tri.cx;
    const cz = tri.cz;
    const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(det) < 1e-12) return;
    const px = x - ax;
    const pz = z - az;
    const u = (px * (cz - az) - (cx - ax) * pz) / det;
    const v = ((bx - ax) * pz - px * (bz - az)) / det;
    const w = 1 - u - v;
    if (u < -1e-5 || v < -1e-5 || w < -1e-5) return;
    const y = w * tri.ay + u * tri.by + v * tri.cy;
    if (y > maxY + 1e-4 || y <= best) return;
    best = y;
  };
  const cell = world.cell;
  const bucket = world.grid.get(
    walkGridKey(Math.floor(x / cell), Math.floor(z / cell)),
  );
  if (bucket) {
    for (let i = 0; i < bucket.length; i += 1) test(world.triangles[bucket[i]]);
  }
  for (let i = 0; i < world.large.length; i += 1) test(world.triangles[world.large[i]]);
  return best;
}

function walkSupportHeightAt(x, z, maxY) {
  let height = state.groundY;
  for (const [dx, dz] of WALK_SUPPORT_OFFSETS) {
    const y = walkRayDownY(
      x + dx * WALK_SUPPORT_RADIUS,
      z + dz * WALK_SUPPORT_RADIUS,
      maxY,
    );
    if (y > height) height = y;
  }
  const carSupport = walkCarSupportHeightAt(x, z, maxY);
  if (carSupport > height) height = carSupport;
  return height;
}

function resolveWalkAxis(from, to, isFree) {
  if (isFree(to)) return to;
  if (!isFree(from)) return from;
  let free = from;
  let blocked = to;
  for (let step = 0; step < 7; step += 1) {
    const middle = (free + blocked) * 0.5;
    if (isFree(middle)) free = middle;
    else blocked = middle;
  }
  return free;
}

function walkStepUpHeight(x, z, feetY) {
  const limit = feetY + WALK_STEP_UP;
  const surface = walkSupportHeightAt(x, z, limit);
  if (surface <= feetY + 0.02 || surface > limit + 1e-3) return null;
  // Ignore climbable steps within one step height of the landing surface so
  // narrow stair treads do not block the raised cylinder as walls would.
  if (walkCollidesAt(x, z, surface + WALK_STEP_UP)) return null;
  return surface;
}

function walkCameraBlocked(x, y, z, radius) {
  if (y < state.groundY + 0.2) return false;
  return walkCylinderCollides(x, z, y - radius, y + radius, radius);
}

function walkCameraClearance(target, direction, maxDistance) {
  const steps = 12;
  for (let i = 1; i <= steps; i += 1) {
    const distance = (maxDistance * i) / steps;
    const x = target.x + direction.x * distance;
    const y = target.y + direction.y * distance;
    const z = target.z + direction.z * distance;
    if (walkCameraBlocked(x, y, z, 0.16)) {
      return Math.max(0.12, (maxDistance * (i - 1)) / steps - 0.08);
    }
  }
  return maxDistance;
}

function updateWalkCamera() {
  if (state.walkCarOccupied) {
    updateWalkCarCamera();
    return;
  }
  if (!state.walkThirdPerson) {
    camera.position.set(state.walkPlayerX, state.walkFeetY + WALK_EYE_HEIGHT, state.walkPlayerZ);
    camera.rotation.set(state.walkPitch, state.walkYaw, 0, 'YXZ');
    return;
  }
  const cosPitch = Math.cos(state.walkPitch);
  walkCameraForward.set(
    -Math.sin(state.walkYaw) * cosPitch,
    Math.sin(state.walkPitch),
    -Math.cos(state.walkYaw) * cosPitch,
  );
  walkCameraTarget.set(
    state.walkPlayerX,
    state.walkFeetY + WALK_THIRD_PERSON_TARGET_HEIGHT,
    state.walkPlayerZ,
  );
  walkCameraDirection.copy(walkCameraForward).multiplyScalar(-1);
  const distance = walkCameraClearance(
    walkCameraTarget,
    walkCameraDirection,
    WALK_THIRD_PERSON_DISTANCE,
  );
  camera.position.copy(walkCameraTarget).addScaledVector(walkCameraDirection, distance);
  const minimumY = state.groundY + 0.25;
  if (camera.position.y < minimumY) camera.position.y = minimumY;
  camera.lookAt(walkCameraTarget);
}

function updateWalkCharacterTransform() {
  walkCharacterGroup.position.set(state.walkPlayerX, state.walkFeetY, state.walkPlayerZ);
  walkCharacterGroup.rotation.y = state.walkFacing + WALK_CHARACTER_FACING_OFFSET;
  walkCharacterGroup.visible = Boolean(
    state.walkMode && state.walkThirdPerson && !state.walkCarOccupied && state.walkCharacterLoaded,
  );
}

function refreshWalkCharacterShadows() {
  refreshWalkCarShadows();
  if (!walkCharacterModel) return;
  const active = shadowsActive();
  walkCharacterModel.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = active;
    child.receiveShadow = active;
  });
}

function findWalkAnimationClip(clips, names) {
  for (const name of names) {
    const match = clips.find((clip) => {
      const tail = String(clip.name || '').split('|').pop().toLowerCase();
      return tail === name.toLowerCase();
    });
    if (match) return match;
  }
  return null;
}

function createWalkIdleClip(walkClip) {
  if (!walkClip?.tracks?.length) return null;
  const clipDuration = 4;
  const keyCount = 17;
  const times = new Float32Array(keyCount);
  for (let i = 0; i < keyCount; i += 1) {
    times[i] = (clipDuration * i) / (keyCount - 1);
  }
  const tracks = [];
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const baseQ = new THREE.Quaternion();
  const deltaQ = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const osc = (time, period, phase = 0) => Math.sin((time / period) * Math.PI * 2 + phase);

  for (const track of walkClip.tracks) {
    const isQuaternion = track.name.endsWith('.quaternion');
    const isPosition = track.name.endsWith('.position');
    if (!isQuaternion && !isPosition) continue;
    const trackTimes = track.times;
    if (!trackTimes?.length) continue;
    const start = trackTimes[0];
    const middle = start + (trackTimes[trackTimes.length - 1] - start) * 0.5;
    const interpolant = track.createInterpolant();
    const a = Array.from(interpolant.evaluate(start));
    const b = Array.from(interpolant.evaluate(middle));
    const bone = track.name.split('.')[0];
    const valueSize = isQuaternion ? 4 : 3;
    const base = isQuaternion ? null : a.map((value, index) => (value + b[index]) * 0.5);
    if (isQuaternion) {
      qa.fromArray(a);
      qb.fromArray(b);
      if (qa.dot(qb) < 0) qb.set(-qb.x, -qb.y, -qb.z, -qb.w);
      baseQ.copy(qa).slerp(qb, 0.5).normalize();
    }
    const values = new Float32Array(keyCount * valueSize);
    for (let key = 0; key < keyCount; key += 1) {
      const time = times[key];
      if (isQuaternion) {
        const q = baseQ.clone();
        let ax = 0;
        let ay = 0;
        let az = 0;
        if (bone === 'Spine' || bone === 'Spine01' || bone === 'Spine02') {
          ax = 0.006 * osc(time, 2, bone === 'Spine' ? 0 : 0.35);
          az = 0.0025 * osc(time, 4, 0);
        } else if (bone === 'Head' || bone === 'neck') {
          ax = 0.008 * osc(time, 2, 0.8);
          az = 0.006 * osc(time, 4, 0.5);
        } else if (bone === 'LeftArm' || bone === 'RightArm') {
          ax = 0.005 * osc(time, 2, 1.2);
        } else if (bone === 'Hips') {
          ay = 0.004 * osc(time, 4, 0);
          az = 0.003 * osc(time, 4, 0.6);
        }
        if (ax || ay || az) {
          euler.set(ax, ay, az, 'XYZ');
          deltaQ.setFromEuler(euler);
          q.multiply(deltaQ);
        }
        q.normalize().toArray(values, key * 4);
      } else {
        let y = base[1];
        if (bone === 'Hips') {
          const amplitude = Math.max(0.01, Math.abs(base[1]) * 0.0035);
          y += amplitude * osc(time, 2, -Math.PI / 2);
        }
        values[key * 3] = base[0];
        values[key * 3 + 1] = y;
        values[key * 3 + 2] = base[2];
      }
    }
    tracks.push(isQuaternion
      ? new THREE.QuaternionKeyframeTrack(track.name, times, values)
      : new THREE.VectorKeyframeTrack(track.name, times, values));
  }
  return tracks.length ? new THREE.AnimationClip('Idle', clipDuration, tracks) : null;
}

function createWalkClipFromData(name, data) {
  if (!data?.tracks?.length) return null;
  const tracks = data.tracks.map((track) => (
    track.type === 'quaternion'
      ? new THREE.QuaternionKeyframeTrack(track.name, track.times, track.values)
      : new THREE.VectorKeyframeTrack(track.name, track.times, track.values)
  ));
  return new THREE.AnimationClip(name, data.duration, tracks);
}

function setWalkAnimation(name) {
  const nextName = name === 'walk' || name === 'run' || name === 'jump' ? name : 'idle';
  state.walkAnimation = nextName;
  if (!walkCharacterMixer) return;
  const next = walkCharacterActions[nextName] || walkCharacterActions.idle;
  if (!next || next === walkCharacterActiveAction) return;
  const previous = walkCharacterActiveAction;
  const timeScale = WALK_ANIMATION_TIME_SCALES[nextName] || 1;
  if (nextName === 'jump') {
    next.reset().setLoop(THREE.LoopOnce, 1).setEffectiveTimeScale(timeScale).setEffectiveWeight(1);
    next.clampWhenFinished = true;
    next.time = WALK_JUMP_CLIP_START;
  } else {
    next.reset().setLoop(THREE.LoopRepeat, Infinity).setEffectiveTimeScale(timeScale).setEffectiveWeight(1);
  }
  if (previous) {
    previous.paused = false;
    next.fadeIn(0.16).play();
    previous.fadeOut(0.16);
  } else {
    next.play();
  }
  walkCharacterActiveAction = next;
}

function ensureWalkCharacter() {
  if (walkCharacterLoadPromise) return walkCharacterLoadPromise;
  const loader = new GLTFLoader();
  const animationDataPromise = fetch(WALK_ANIMATIONS_URL)
    .then((response) => (response.ok ? response.json() : null))
    .catch(() => null);
  walkCharacterLoadPromise = Promise.all([
    loader.loadAsync(WALK_CHARACTER_URL),
    animationDataPromise,
  ]).then(([gltf, animationData]) => {
    const model = gltf.scene || gltf.scenes?.[0];
    if (!model) throw new Error('Walk character has no scene');
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const height = Math.max(box.max.y - box.min.y, 1e-4);
    model.scale.multiplyScalar(WALK_CHARACTER_HEIGHT / height);
    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    model.position.x -= (scaledBox.min.x + scaledBox.max.x) * 0.5;
    model.position.z -= (scaledBox.min.z + scaledBox.max.z) * 0.5;
    model.position.y -= scaledBox.min.y;
    model.traverse((child) => {
      if (!child.isMesh) return;
      if (child.isSkinnedMesh) child.frustumCulled = false;
    });
    walkCharacterGroup.add(model);
    walkCharacterModel = model;
    refreshWalkCharacterShadows();

    const mixer = new THREE.AnimationMixer(model);
    const clips = gltf.animations || [];
    const dataClips = animationData?.clips || {};
    const walkClip = createWalkClipFromData('Walk', dataClips.Walk)
      || findWalkAnimationClip(clips, ['Walk']);
    const runClip = createWalkClipFromData('Run', dataClips.Run)
      || findWalkAnimationClip(clips, ['Run']);
    const idleClip = createWalkClipFromData('Idle', dataClips.Idle)
      || findWalkAnimationClip(clips, ['Idle_Neutral', 'Idle'])
      || createWalkIdleClip(walkClip);
    const jumpClip = createWalkClipFromData('Jump', dataClips.Jump)
      || findWalkAnimationClip(clips, ['Jump']);
    const createAction = (clip) => (clip ? mixer.clipAction(clip) : null);
    walkCharacterActions.idle = createAction(idleClip);
    walkCharacterActions.walk = createAction(walkClip);
    walkCharacterActions.run = createAction(runClip);
    walkCharacterActions.jump = createAction(jumpClip);
    walkCharacterActions.walk = walkCharacterActions.walk || walkCharacterActions.idle;
    walkCharacterActions.run = walkCharacterActions.run
      || walkCharacterActions.walk
      || walkCharacterActions.idle;
    walkCharacterActions.jump = walkCharacterActions.jump || walkCharacterActions.idle;
    walkCharacterMixer = mixer;
    walkCharacterActiveAction = null;
    state.walkCharacterClipNames = [idleClip, walkClip, runClip, jumpClip]
      .filter(Boolean)
      .map((clip) => clip.name);
    state.walkCharacterClipDurations = {
      Idle: idleClip?.duration ?? 0,
      Walk: walkClip?.duration ?? 0,
      Run: runClip?.duration ?? 0,
      Jump: jumpClip?.duration ?? 0,
    };
    state.walkCharacterAnimationSource = dataClips.Idle ? 'mixamo' : 'native';
    state.walkCharacterLoaded = true;
    state.walkCharacterError = false;
    setWalkAnimation(state.walkMode ? state.walkAnimation : 'idle');
    updateWalkCharacterTransform();
    return model;
  }).catch((error) => {
    state.walkCharacterError = true;
    walkCharacterLoadPromise = null;
    console.warn('Walk character failed to load', error);
    return null;
  });
  return walkCharacterLoadPromise;
}

function requestWalkJump() {
  if (!state.walkMode || state.walkCarOccupied || !state.walkGrounded) return false;
  state.walkGrounded = false;
  state.walkJumping = true;
  state.walkVelocityY = WALK_JUMP_SPEED;
  setWalkAnimation('jump');
  return true;
}

function syncWalkViewUi() {
  if (dom.btnWalkView) {
    const thirdPerson = Boolean(state.walkThirdPerson);
    dom.btnWalkView.textContent = t(thirdPerson ? 'walkViewThird' : 'walkViewFirst');
    dom.btnWalkView.title = t('walkViewToggle');
    dom.btnWalkView.setAttribute('aria-label', t('walkViewToggle'));
    dom.btnWalkView.setAttribute('aria-pressed', String(thirdPerson));
  }
  document.body.classList.toggle(
    'walk-third-person',
    Boolean(state.walkMode && state.walkThirdPerson),
  );
}

function toggleWalkPerspective() {
  if (!state.walkMode) return;
  state.walkThirdPerson = !state.walkThirdPerson;
  syncWalkViewUi();
  updateWalkCamera();
  updateWalkCharacterTransform();
}

function updateWalk(delta) {
  const dt = Math.min(Math.max(delta, 0), 0.05);

  if (state.walkCarOccupied) {
    updateWalkCar(dt);
    updateWalkCarUi();
    updateWalkCamera();
    updateWalkCharacterTransform();
    if (walkCharacterMixer) walkCharacterMixer.update(dt);
    return;
  }

  let strafe = 0;
  let forwardMove = 0;
  const keys = state.walkKeys;
  if (keys.has('KeyW') || keys.has('ArrowUp')) forwardMove += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) forwardMove -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;

  let moving = false;
  if (strafe || forwardMove) {
    const length = Math.hypot(strafe, forwardMove);
    strafe /= length;
    forwardMove /= length;
    const forwardX = -Math.sin(state.walkYaw);
    const forwardZ = -Math.cos(state.walkYaw);
    const rightX = Math.cos(state.walkYaw);
    const rightZ = -Math.sin(state.walkYaw);
    const moveX = forwardX * forwardMove + rightX * strafe;
    const moveZ = forwardZ * forwardMove + rightZ * strafe;
    moving = true;
    const speed = state.walkRun ? 5.2 : 2.6;
    const step = speed * dt;
    const limit = state.walkBounds;

    const targetX = THREE.MathUtils.clamp(state.walkPlayerX + moveX * step, -limit, limit);
    if (targetX !== state.walkPlayerX) {
      if (!walkBlocksPlayerAt(targetX, state.walkPlayerZ, state.walkFeetY)) {
        state.walkPlayerX = targetX;
      } else {
        const stepY = state.walkGrounded
          ? walkStepUpHeight(targetX, state.walkPlayerZ, state.walkFeetY)
          : null;
        if (stepY !== null) {
          state.walkPlayerX = targetX;
          state.walkFeetY = stepY;
        } else {
          state.walkPlayerX = resolveWalkAxis(
            state.walkPlayerX,
            targetX,
            (value) => !walkBlocksPlayerAt(value, state.walkPlayerZ, state.walkFeetY),
          );
        }
      }
    }
    const targetZ = THREE.MathUtils.clamp(state.walkPlayerZ + moveZ * step, -limit, limit);
    if (targetZ !== state.walkPlayerZ) {
      if (!walkBlocksPlayerAt(state.walkPlayerX, targetZ, state.walkFeetY)) {
        state.walkPlayerZ = targetZ;
      } else {
        const stepY = state.walkGrounded
          ? walkStepUpHeight(state.walkPlayerX, targetZ, state.walkFeetY)
          : null;
        if (stepY !== null) {
          state.walkPlayerZ = targetZ;
          state.walkFeetY = stepY;
        } else {
          state.walkPlayerZ = resolveWalkAxis(
            state.walkPlayerZ,
            targetZ,
            (value) => !walkBlocksPlayerAt(state.walkPlayerX, value, state.walkFeetY),
          );
        }
      }
    }
    state.walkFacing = dampWalkAngle(
      state.walkFacing,
      Math.atan2(-moveX, -moveZ),
      14,
      dt,
    );
  }

  let feetY = state.walkFeetY;
  let velocityY = state.walkVelocityY;
  if (state.walkGrounded) {
    const support = walkSupportHeightAt(
      state.walkPlayerX,
      state.walkPlayerZ,
      feetY + WALK_FLOOR_EPSILON,
    );
    if (support >= feetY - WALK_FLOOR_EPSILON) {
      feetY = support;
      velocityY = 0;
    } else {
      state.walkGrounded = false;
      velocityY = 0;
    }
  }

  if (!state.walkGrounded) {
    velocityY -= WALK_GRAVITY * dt;
    if (velocityY > 0) {
      const nextY = feetY + velocityY * dt;
      const blockedUpward = (y) => walkCollidesAt(state.walkPlayerX, state.walkPlayerZ, y)
        || walkCarBlocksPlayer(state.walkPlayerX, state.walkPlayerZ, y);
      if (blockedUpward(nextY)) {
        let free = feetY;
        let blocked = nextY;
        for (let step = 0; step < 6; step += 1) {
          const middle = (free + blocked) * 0.5;
          if (blockedUpward(middle)) blocked = middle;
          else free = middle;
        }
        feetY = free;
        velocityY = 0;
      } else {
        feetY = nextY;
      }
    } else {
      const nextY = feetY + velocityY * dt;
      const surface = walkSupportHeightAt(
        state.walkPlayerX,
        state.walkPlayerZ,
        feetY + WALK_FLOOR_EPSILON,
      );
      if (nextY <= surface) {
        feetY = surface;
        velocityY = 0;
        state.walkGrounded = true;
      } else {
        feetY = nextY;
      }
    }
    if (feetY <= state.groundY) {
      feetY = state.groundY;
      velocityY = 0;
      state.walkGrounded = true;
    }
  }

  state.walkFeetY = feetY;
  state.walkVelocityY = velocityY;
  if (state.walkGrounded) state.walkJumping = false;

  updateWalkCar(dt);
  updateWalkCarUi();
  updateWalkCamera();
  updateWalkCharacterTransform();
  const jumping = !state.walkGrounded && state.walkJumping;
  setWalkAnimation(jumping ? 'jump' : (moving ? (state.walkRun ? 'run' : 'walk') : 'idle'));
  if (walkCharacterMixer) walkCharacterMixer.update(dt);
}

function resetOrbitMomentum() {
  if (controls._sphericalDelta) controls._sphericalDelta.set(0, 0, 0);
  if (controls._panOffset) controls._panOffset.set(0, 0, 0);
  if ('_scale' in controls) controls._scale = 1;
}

function enterWalkMode() {
  if (!state.hasModel || state.walkMode) return;
  if (state.facadeMode) exitFacadeMode();
  if (state.rulerMode) exitRulerMode();

  state.walkSaved = {
    position: camera.position.clone(),
    quaternion: camera.quaternion.clone(),
    target: controls.target.clone(),
    fov: camera.fov,
    near: camera.near,
    far: camera.far,
    autoRotate: state.autoRotate,
    hideMode: state.hideMode,
    fogColor: scene.fog.color.clone(),
    fogNear: scene.fog.near,
    fogFar: scene.fog.far,
  };

  state.walkMode = true;
  state.walkWasLocked = false;
  state.walkKeys.clear();
  state.walkRun = false;
  state.walkVelocityY = 0;
  state.walkGrounded = true;
  state.walkJumping = false;
  state.walkThirdPerson = false;
  state.tween = null;
  state.customOrbit = null;
  clearZoomTracking();
  state.pivotTween = null;

  resetOrbitMomentum();
  controls.enabled = false;
  controls.autoRotate = false;
  state.autoRotate = false;
  setHideMode(false, false);
  clearSelection();

  const direction = new THREE.Vector3(camera.position.x, 0, camera.position.z);
  if (direction.lengthSq() < 0.0001) direction.set(1, 0, 1);
  direction.normalize();
  const halfX = Math.max(state.size.x * 0.5, 0.001);
  const halfZ = Math.max(state.size.z * 0.5, 0.001);
  const edgeX = Math.abs(direction.x) > 1e-6 ? halfX / Math.abs(direction.x) : Infinity;
  const edgeZ = Math.abs(direction.z) > 1e-6 ? halfZ / Math.abs(direction.z) : Infinity;
  const edgeDistance = Math.min(edgeX, edgeZ);
  const distance = edgeDistance + Math.max(3, state.radius * 0.2);
  state.walkPlayerX = direction.x * distance;
  state.walkPlayerZ = direction.z * distance;
  state.walkFeetY = state.groundY;

  camera.fov = 70;
  camera.near = 0.05;
  camera.far = Math.max(state.radius * 50, 2000);
  camera.updateProjectionMatrix();
  camera.position.set(state.walkPlayerX, state.groundY + WALK_EYE_HEIGHT, state.walkPlayerZ);
  camera.rotation.order = 'YXZ';
  camera.lookAt(0, state.groundY + Math.min(2.4, Math.max(0.8, state.height * 0.3)), 0);
  const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
  state.walkYaw = euler.y;
  state.walkPitch = euler.x;
  state.walkFacing = state.walkYaw;

  buildWalkColliders();

  stageGroup.visible = false;
  walkGround.visible = true;
  walkGround.position.y = state.groundY - 0.012;
  walkShadow.visible = !shadowsActive();
  walkShadow.position.y = state.groundY - 0.004;
  walkShadow.scale.set(
    Math.max(state.size.x * 1.16, 1),
    Math.max(state.size.z * 1.16, 1),
    1,
  );
  const groundSize = Math.max(state.radius * 20, 80);
  walkGround.scale.set(groundSize, groundSize, 1);
  const map = walkGround.material.map;
  map.repeat.set(groundSize / 2.4, groundSize / 2.4);
  state.walkBounds = Math.max(groundSize * 0.5 - 2, 5);

  state.walkCarOccupied = false;
  ensureWalkCar();
  resetWalkCarForWalkMode();

  scene.fog.color.set(0x26323c);
  scene.fog.near = groundSize * 0.08;
  scene.fog.far = groundSize * 0.45;

  document.body.classList.add('walk-mode');
  dom.walkHud.setAttribute('aria-hidden', 'false');
  dom.walkLockHint.hidden = false;
  dom.canvas.style.cursor = 'crosshair';
  syncToolbar();
  syncWalkViewUi();
  refreshWalkCharacterShadows();
  ensureWalkCharacter();
  updateWalkCharacterTransform();
  updateWalkCarUi();
  updateWalkCamera();
  setWalkAnimation('idle');

  try {
    const lock = dom.canvas.requestPointerLock?.();
    if (lock && lock.catch) lock.catch(() => {});
  } catch {}
}

function exitWalkMode() {
  if (!state.walkMode) return;

  state.walkMode = false;
  state.walkWasLocked = false;
  state.walkKeys.clear();
  state.walkRun = false;
  state.walkVelocityY = 0;
  state.walkGrounded = true;
  state.walkJumping = false;
  state.walkThirdPerson = false;
  state.walkCarOccupied = false;
  state.walkCarSpeed = 0;
  state.walkCarSteer = 0;
  state.walkCarWheelSpin = 0;
  state.walkCarNear = false;
  updateWalkCarTransform();
  updateWalkCarUi();
  walkCollisionWorld = null;
  state.walkCollisionInfo = null;
  state.walkColliderCount = 0;

  if (document.pointerLockElement === dom.canvas) {
    document.exitPointerLock?.();
  }

  const saved = state.walkSaved;
  state.walkSaved = null;

  if (saved) {
    camera.fov = saved.fov;
    camera.near = saved.near;
    camera.far = saved.far;
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    controls.target.copy(saved.target);
    scene.fog.color.copy(saved.fogColor);
    scene.fog.near = saved.fogNear;
    scene.fog.far = saved.fogFar;
    state.autoRotate = saved.autoRotate;
    setHideMode(saved.hideMode, false);
  }

  camera.updateProjectionMatrix();
  resetOrbitMomentum();
  controls.enabled = true;
  controls.autoRotate = false;
  controls.update();

  stageGroup.visible = true;
  if (gridHelper) gridHelper.visible = state.grid;
  walkGround.visible = false;
  walkShadow.visible = false;
  walkCharacterGroup.visible = false;
  setWalkAnimation('idle');

  document.body.classList.remove('walk-mode');
  syncWalkViewUi();
  dom.walkHud.setAttribute('aria-hidden', 'true');
  dom.walkLockHint.hidden = true;
  dom.canvas.style.cursor = '';
  syncToolbar();
}

// ---- 04-walk-car.js ----
/* ---------- walk mode car ---------- */

const WALK_CAR_URL = 'assets/vehicles/executive-sedan.glb';
const WALK_CAR_RADIUS = 1.05;
const WALK_CAR_HEIGHT = 1.5;
const WALK_CAR_WHEEL_RADIUS = 0.345;
const WALK_CAR_WHEELBASE = 2.98;
const WALK_CAR_ENTER_DISTANCE = 4.2;
const WALK_CAR_MAX_FORWARD = 12;
const WALK_CAR_MAX_REVERSE = 4;
const WALK_CAR_ACCEL = 6;
const WALK_CAR_BRAKE = 11;
const WALK_CAR_REVERSE_ACCEL = 4.5;
const WALK_CAR_DRAG = 1.4;
const WALK_CAR_MAX_STEER = 0.55;
const WALK_CAR_STEER_RATE = 2.4;
const WALK_CAR_STEER_RETURN = 3.2;
const WALK_CAR_CHASE_DISTANCE = 5.4;
const WALK_CAR_CHASE_ELEVATION = 0.14;
const WALK_CAR_CHASE_TARGET_HEIGHT = 1.05;
const WALK_CAR_TERRAIN_LOOKAHEAD = 1.9;
const WALK_CAR_BODY_CLEARANCE = 0.26;
const WALK_CAR_MAX_CLIMB = 0.34;
const WALK_CAR_DRIVABLE_NORMAL_Y = 0.55;
const WALK_CAR_STEER_WHEEL_RATIO = 4;
const WALK_CAR_DRIVER_CAMERA = new THREE.Vector3(0.37, 1.08, -0.12);
const WALK_CAR_FOOTPRINT_OFFSETS = [-1.55, 0, 1.55];
const WALK_CAR_TERRAIN_PROBES = [
  [-0.45, -1.49], [0, -1.49], [0.45, -1.49],
  [-0.45, 0], [0, 0], [0.45, 0],
  [-0.45, 1.49], [0, 1.49], [0.45, 1.49],
];
const WALK_CAR_TERRAIN_LIMIT_PROBES = [
  [-0.7, -2.45], [0, -2.45], [0.7, -2.45],
  [-0.7, 2.45], [0, 2.45], [0.7, 2.45],
];
const WALK_CAR_SPAWN_CANDIDATES = [
  [2.6, 2.2],
  [3.0, 1.8],
  [4.5, -0.8],
  [3.2, -3.0],
  [-3.2, 1.8],
  [5.5, 1.0],
  [-4.5, 0],
  [0, -5.0],
  [0, 5.0],
];

const walkCarGroup = new THREE.Group();
walkCarGroup.name = 'Walk car';
walkCarGroup.visible = false;
scene.add(walkCarGroup);

let walkCarModel = null;
let walkCarLoadPromise = null;
let walkCarWheels = [];
let walkCarSteeringWheel = null;
let walkCarHintText = '';
let walkCarHintHidden = true;

function ensureWalkCar() {
  if (walkCarLoadPromise) return walkCarLoadPromise;
  walkCarLoadPromise = new GLTFLoader().loadAsync(WALK_CAR_URL)
    .then((gltf) => {
      const model = gltf.scene || gltf.scenes?.[0];
      if (!model) throw new Error('Walk car has no scene');
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      // Keep the car's real-world metre scale; only center its footprint and rest it on y = 0.
      model.position.x -= (box.min.x + box.max.x) * 0.5;
      model.position.z -= (box.min.z + box.max.z) * 0.5;
      model.position.y -= box.min.y;
      model.traverse((child) => {
        if (!child.isMesh) return;
        child.frustumCulled = false;
      });
      walkCarGroup.add(model);
      walkCarModel = model;
      walkCarWheels = ['FL', 'FR', 'RL', 'RR'].map((suffix) => {
        const node = model.getObjectByName(`Wheel_${suffix}`);
        if (!node) return null;
        node.rotation.reorder('YXZ');
        return {
          suffix,
          node,
          baseY: node.rotation.y,
          front: suffix.startsWith('F'),
          sideSign: suffix.endsWith('L') ? 1 : -1,
        };
      }).filter(Boolean);
      const steering = model.getObjectByName('Steering_Wheel');
      walkCarSteeringWheel = steering
        ? { node: steering, baseQuaternion: steering.quaternion.clone() }
        : null;

      state.walkCarLoaded = true;
      state.walkCarError = false;
      refreshWalkCarShadows();
      updateWalkCarTransform();
      updateWalkCarUi();
      return model;
    })
    .catch((error) => {
      state.walkCarError = true;
      state.walkCarLoaded = false;
      walkCarLoadPromise = null;
      walkCarGroup.visible = false;
      console.warn('Walk car failed to load', error);
      updateWalkCarUi();
      return null;
    });
  return walkCarLoadPromise;
}

function refreshWalkCarShadows() {
  if (!walkCarModel) return;
  const active = shadowsActive();
  walkCarModel.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = active;
    child.receiveShadow = active;
  });
}

function walkCarFootprintOffsets(x, z, yaw) {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return WALK_CAR_FOOTPRINT_OFFSETS.map((offset) => ({
    x: x + sin * offset,
    z: z + cos * offset,
  }));
}

function walkCarCylinderCollides(x, z, y0, y1, radius) {
  const world = walkCollisionWorld;
  if (!world || !world.triangles.length) return false;
  const radiusSq = radius * radius;
  return walkQueryTriangles(world, x - radius, x + radius, z - radius, z + radius, (tri) => {
    if (tri.maxY <= y0 + 1e-4 || tri.minY >= y1 - 1e-4) return false;
    if (tri.maxX < x - radius || tri.minX > x + radius) return false;
    if (tri.maxZ < z - radius || tri.minZ > z + radius) return false;
    const abx = tri.bx - tri.ax;
    const aby = tri.by - tri.ay;
    const abz = tri.bz - tri.az;
    const acx = tri.cx - tri.ax;
    const acy = tri.cy - tri.ay;
    const acz = tri.cz - tri.az;
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-9) return false;
    // Near-horizontal/ramp surfaces are drivable terrain, not walls.
    if (Math.abs(ny / length) >= WALK_CAR_DRIVABLE_NORMAL_Y) return false;
    return walkCylinderTriangle(tri, x, z, y0, y1, radiusSq);
  });
}

function walkStaticSurfaceHeightAt(x, z, maxY) {
  const hit = walkRayDownY(x, z, maxY);
  return Number.isFinite(hit) ? Math.max(hit, state.groundY) : state.groundY;
}

function walkCarCurrentY() {
  return Number.isFinite(state.walkCarY) ? state.walkCarY : state.groundY;
}

function sampleWalkCarTerrain(x, z, yaw, currentY) {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const maxY = currentY + WALK_CAR_TERRAIN_LOOKAHEAD;
  const sample = ([localX, localZ]) => walkStaticSurfaceHeightAt(
    x + localX * cos + localZ * sin,
    z - localX * sin + localZ * cos,
    maxY,
  );
  const heights = WALK_CAR_TERRAIN_PROBES.map(sample);
  const limitHeights = WALK_CAR_TERRAIN_LIMIT_PROBES.map(sample);
  const frontH = Math.max(heights[6], heights[7], heights[8]);
  const midH = Math.max(heights[3], heights[4], heights[5]);
  const rearH = Math.max(heights[0], heights[1], heights[2]);
  const leftH = Math.max(heights[2], heights[5], heights[8]);
  const rightH = Math.max(heights[0], heights[3], heights[6]);
  return {
    frontH,
    midH,
    rearH,
    leftH,
    rightH,
    maxH: Math.max(frontH, midH, rearH, ...limitHeights),
    targetY: Math.max(midH, (frontH + rearH) / 2),
  };
}

function evaluateWalkCarPose(x, z, yaw, currentY, maxClimb) {
  const limit = Math.max(state.walkBounds - WALK_CAR_RADIUS, 0.5);
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  for (const offset of WALK_CAR_FOOTPRINT_OFFSETS) {
    const cx = x + sin * offset;
    const cz = z + cos * offset;
    if (Math.abs(cx) > limit || Math.abs(cz) > limit) return null;
  }
  const terrain = sampleWalkCarTerrain(x, z, yaw, currentY);
  if (terrain.targetY > currentY + maxClimb) return null;
  const radius = Math.max(0.01, WALK_CAR_RADIUS - WALK_COLLISION_SKIN);
  const base = terrain.maxH + WALK_CAR_BODY_CLEARANCE;
  for (const offset of WALK_CAR_FOOTPRINT_OFFSETS) {
    const cx = x + sin * offset;
    const cz = z + cos * offset;
    if (walkCarCylinderCollides(cx, cz, base, base + WALK_CAR_HEIGHT, radius)) return null;
  }
  return {
    x,
    z,
    yaw,
    targetY: terrain.targetY,
    targetPitch: THREE.MathUtils.clamp(
      -Math.atan2(terrain.frontH - terrain.rearH, WALK_CAR_WHEELBASE),
      -0.6,
      0.6,
    ),
    targetRoll: THREE.MathUtils.clamp(
      Math.atan2(terrain.leftH - terrain.rightH, 0.9),
      -0.3,
      0.3,
    ),
  };
}

function walkCarCollidesAt(x, z, yaw, baseY) {
  const currentY = Number.isFinite(baseY) ? baseY : walkCarCurrentY();
  return !evaluateWalkCarPose(x, z, yaw, currentY, WALK_CAR_MAX_CLIMB + 0.06);
}

function walkCarFootprintOverlapsCircle(x, z, yaw, px, pz, radius) {
  const reach = WALK_CAR_RADIUS + radius;
  const reachSq = reach * reach;
  for (const center of walkCarFootprintOffsets(x, z, yaw)) {
    const dx = px - center.x;
    const dz = pz - center.z;
    if (dx * dx + dz * dz < reachSq) return true;
  }
  return false;
}

function walkCarBlocksPlayer(x, z, feetY) {
  if (!state.walkCarLoaded || state.walkCarError || !state.walkMode || state.walkCarOccupied) {
    return false;
  }
  const roof = walkCarCurrentY() + WALK_CAR_HEIGHT;
  if (feetY >= roof - 0.06) return false;
  return walkCarFootprintOverlapsCircle(
    state.walkCarX,
    state.walkCarZ,
    state.walkCarYaw,
    x,
    z,
    Math.max(0.01, WALK_PLAYER_RADIUS - WALK_COLLISION_SKIN),
  );
}

function walkCarSupportHeightAt(x, z, maxY) {
  if (!state.walkMode || !state.walkCarLoaded || state.walkCarError || state.walkCarOccupied) {
    return -Infinity;
  }
  const roof = walkCarCurrentY() + WALK_CAR_HEIGHT;
  if (maxY < roof - 1e-4) return -Infinity;
  const overlaps = walkCarFootprintOverlapsCircle(
    state.walkCarX,
    state.walkCarZ,
    state.walkCarYaw,
    x,
    z,
    Math.max(0.01, WALK_PLAYER_RADIUS - WALK_COLLISION_SKIN),
  );
  return overlaps ? roof : -Infinity;
}

function walkBlocksPlayerAt(x, z, feetY) {
  return walkCollidesAt(x, z, feetY) || walkCarBlocksPlayer(x, z, feetY);
}

function spawnWalkCar() {
  const forwardX = -Math.sin(state.walkYaw);
  const forwardZ = -Math.cos(state.walkYaw);
  const rightX = Math.cos(state.walkYaw);
  const rightZ = -Math.sin(state.walkYaw);
  const yaw = state.walkYaw;
  let spot = null;
  for (const [right, forward] of WALK_CAR_SPAWN_CANDIDATES) {
    const x = state.walkPlayerX + rightX * right + forwardX * forward;
    const z = state.walkPlayerZ + rightZ * right + forwardZ * forward;
    if (!walkCarCollidesAt(x, z, yaw)) {
      spot = { x, z };
      break;
    }
  }
  if (!spot) {
    spot = {
      x: state.walkPlayerX - rightX * 4.5,
      z: state.walkPlayerZ - rightZ * 4.5,
    };
  }
  state.walkCarX = spot.x;
  state.walkCarZ = spot.z;
  state.walkCarY = state.groundY;
  state.walkCarYaw = yaw;
  state.walkCarPitch = 0;
  state.walkCarRoll = 0;
  updateWalkCarTransform();
}

function resetWalkCarForWalkMode() {
  state.walkCarOccupied = false;
  state.walkCarSpeed = 0;
  state.walkCarSteer = 0;
  state.walkCarWheelSpin = 0;
  state.walkCarNear = false;
  spawnWalkCar();
  updateWalkCarUi();
}

function updateWalkCarTransform() {
  walkCarGroup.position.set(state.walkCarX, walkCarCurrentY(), state.walkCarZ);
  walkCarGroup.rotation.set(
    state.walkCarPitch || 0,
    state.walkCarYaw,
    state.walkCarRoll || 0,
    'YXZ',
  );
  walkCarGroup.visible = Boolean(
    state.walkMode && state.walkCarLoaded && !state.walkCarError,
  );
}

function updateWalkCarUi() {
  if (!dom.walkCarHint) return;
  let text = '';
  let visible = false;
  if (state.walkMode && state.walkCarLoaded && !state.walkCarError) {
    if (state.walkCarOccupied) {
      text = t('walkCarExit');
      visible = true;
      state.walkCarNear = false;
    } else {
      const distance = Math.hypot(
        state.walkPlayerX - state.walkCarX,
        state.walkPlayerZ - state.walkCarZ,
      );
      state.walkCarNear = distance <= WALK_CAR_ENTER_DISTANCE;
      if (state.walkCarNear) {
        text = t('walkCarEnter');
        visible = true;
      }
    }
  } else {
    state.walkCarNear = false;
  }
  const hidden = !visible;
  if (text !== walkCarHintText) {
    walkCarHintText = text;
    dom.walkCarHint.textContent = text;
  }
  if (hidden !== walkCarHintHidden) {
    walkCarHintHidden = hidden;
    dom.walkCarHint.hidden = hidden;
  }
}

function findWalkCarExitSpot() {
  const sin = Math.sin(state.walkCarYaw);
  const cos = Math.cos(state.walkCarYaw);
  const offsets = [
    [1.6, 0],
    [-1.6, 0],
    [0, -3.6],
    [0, 3.6],
  ];
  const maxY = walkCarCurrentY() + 1.3;
  for (const [localX, localZ] of offsets) {
    const x = state.walkCarX + cos * localX + sin * localZ;
    const z = state.walkCarZ - sin * localX + cos * localZ;
    if (Math.abs(x) > state.walkBounds || Math.abs(z) > state.walkBounds) continue;
    const feetY = walkSupportHeightAt(x, z, maxY);
    if (walkCollidesAt(x, z, feetY)) continue;
    return { x, z, feetY };
  }
  const fallbackX = state.walkCarX + cos * 1.8;
  const fallbackZ = state.walkCarZ - sin * 1.8;
  return {
    x: fallbackX,
    z: fallbackZ,
    feetY: walkStaticSurfaceHeightAt(fallbackX, fallbackZ, maxY),
  };
}

function toggleWalkCar() {
  if (!state.walkMode || !state.walkCarLoaded || state.walkCarError) return false;
  if (!state.walkCarOccupied) {
    const distance = Math.hypot(
      state.walkPlayerX - state.walkCarX,
      state.walkPlayerZ - state.walkCarZ,
    );
    if (distance > WALK_CAR_ENTER_DISTANCE) return false;
    state.walkCarOccupied = true;
    state.walkCarSpeed = 0;
    state.walkCarSteer = 0;
    state.walkCarWheelSpin = 0;
    state.walkKeys.clear();
    state.walkJumping = false;
    state.walkGrounded = true;
    state.walkVelocityY = 0;
    state.walkFeetY = state.groundY;
    state.walkYaw = state.walkCarYaw + Math.PI;
    state.walkPitch = 0;
    updateWalkCarTransform();
    updateWalkCharacterTransform();
    syncWalkViewUi();
    updateWalkCamera();
    updateWalkCarUi();
    return true;
  }

  const spot = findWalkCarExitSpot();
  state.walkCarOccupied = false;
  state.walkCarSpeed = 0;
  state.walkCarSteer = 0;
  state.walkKeys.clear();
  state.walkPlayerX = spot.x;
  state.walkPlayerZ = spot.z;
  state.walkFeetY = spot.feetY;
  state.walkVelocityY = 0;
  state.walkGrounded = true;
  state.walkJumping = false;
  state.walkFacing = state.walkCarYaw + Math.PI;
  updateWalkCarTransform();
  updateWalkCharacterTransform();
  syncWalkViewUi();
  updateWalkCamera();
  updateWalkCarUi();
  return true;
}

function updateWalkCar(dt) {
  if (!state.walkCarLoaded || state.walkCarError) {
    updateWalkCarTransform();
    return;
  }
  if (!state.walkCarOccupied) {
    state.walkCarSpeed = 0;
    state.walkCarSteer = 0;
  } else {
    const keys = state.walkKeys;
    const throttle = keys.has('KeyW') || keys.has('ArrowUp');
    const brake = keys.has('KeyS') || keys.has('ArrowDown');
    let speed = state.walkCarSpeed;
    if (throttle) {
      speed += (speed < 0 ? WALK_CAR_BRAKE : WALK_CAR_ACCEL) * dt;
    } else if (brake) {
      speed -= (speed > 0 ? WALK_CAR_BRAKE : WALK_CAR_REVERSE_ACCEL) * dt;
    } else if (speed !== 0) {
      const decel = (WALK_CAR_DRAG + Math.abs(speed) * 0.25) * dt;
      speed = speed > 0 ? Math.max(0, speed - decel) : Math.min(0, speed + decel);
    }
    speed = THREE.MathUtils.clamp(speed, -WALK_CAR_MAX_REVERSE, WALK_CAR_MAX_FORWARD);

    const steerInput = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)
      - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
    let steer = state.walkCarSteer;
    if (steerInput) {
      const target = steerInput * WALK_CAR_MAX_STEER / (1 + Math.abs(speed) * 0.045);
      const maxDelta = WALK_CAR_STEER_RATE * dt;
      steer += THREE.MathUtils.clamp(target - steer, -maxDelta, maxDelta);
    } else {
      const maxDelta = WALK_CAR_STEER_RETURN * dt;
      steer += THREE.MathUtils.clamp(-steer, -maxDelta, maxDelta);
    }

    let yaw = state.walkCarYaw;
    if (Math.abs(speed) > 0.001 && Math.abs(steer) > 0.001) {
      const deltaYaw = (speed / WALK_CAR_WHEELBASE) * Math.tan(steer) * dt;
      yaw += deltaYaw;
      state.walkYaw += deltaYaw;
    }

    let x = state.walkCarX;
    let z = state.walkCarZ;
    const currentY = walkCarCurrentY();
    const move = speed * dt;
    const maxClimb = WALK_CAR_MAX_CLIMB + Math.abs(move) * 1.2;
    let pose = null;
    if (move !== 0) {
      const dx = Math.sin(yaw) * move;
      const dz = Math.cos(yaw) * move;
      pose = evaluateWalkCarPose(x + dx, z + dz, yaw, currentY, maxClimb);
      if (!pose && dx !== 0) {
        pose = evaluateWalkCarPose(x + dx, z, yaw, currentY, maxClimb);
        if (pose) speed *= 0.6;
      }
      if (!pose && dz !== 0) {
        pose = evaluateWalkCarPose(x, z + dz, yaw, currentY, maxClimb);
        if (pose) speed *= 0.6;
      }
      if (!pose) speed = 0;
    } else {
      pose = evaluateWalkCarPose(x, z, yaw, currentY, WALK_CAR_MAX_CLIMB);
    }
    if (pose) {
      x = pose.x;
      z = pose.z;
      const blendY = Math.min(1, dt * 20);
      state.walkCarY = currentY + (pose.targetY - currentY) * blendY;
      const blendRot = Math.min(1, dt * 12);
      const pitch = state.walkCarPitch || 0;
      const roll = state.walkCarRoll || 0;
      state.walkCarPitch = pitch + (pose.targetPitch - pitch) * blendRot;
      state.walkCarRoll = roll + (pose.targetRoll - roll) * blendRot;
    }

    state.walkCarX = x;
    state.walkCarZ = z;
    state.walkCarYaw = yaw;
    state.walkCarSpeed = speed;
    state.walkCarSteer = steer;
    state.walkCarWheelSpin += (speed * dt) / WALK_CAR_WHEEL_RADIUS;
  }
  applyWalkCarWheelPose();
  updateWalkCarTransform();
}

function applyWalkCarWheelPose() {
  if (!walkCarModel) return;
  const spin = state.walkCarWheelSpin;
  const steer = state.walkCarSteer;
  for (const wheel of walkCarWheels) {
    wheel.node.rotation.set(
      wheel.sideSign * spin,
      wheel.baseY + (wheel.front ? steer : 0),
      0,
      'YXZ',
    );
  }
  if (walkCarSteeringWheel) {
    walkCarSteeringWheel.node.quaternion.copy(walkCarSteeringWheel.baseQuaternion);
    const turn = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 0, 1),
      -steer * WALK_CAR_STEER_WHEEL_RATIO,
    );
    walkCarSteeringWheel.node.quaternion.multiply(turn);
  }
}

const walkCarCameraTarget = new THREE.Vector3();
const walkCarCameraOffset = new THREE.Vector3();
const walkCarCameraDirection = new THREE.Vector3();
const walkCarCameraEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const walkCarCameraQuaternion = new THREE.Quaternion();

function updateWalkCarCamera() {
  if (!state.walkMode) return;
  const carY = walkCarCurrentY();
  const carPitch = state.walkCarPitch || 0;
  const carRoll = state.walkCarRoll || 0;
  if (!state.walkThirdPerson) {
    walkCarCameraEuler.set(carPitch, state.walkCarYaw, carRoll, 'YXZ');
    walkCarCameraQuaternion.setFromEuler(walkCarCameraEuler);
    camera.position.copy(WALK_CAR_DRIVER_CAMERA)
      .applyQuaternion(walkCarCameraQuaternion)
      .add(new THREE.Vector3(state.walkCarX, carY, state.walkCarZ));
    camera.rotation.set(
      state.walkPitch - carPitch,
      state.walkYaw,
      carRoll,
      'YXZ',
    );
    return;
  }
  walkCarCameraTarget.set(
    state.walkCarX,
    carY + WALK_CAR_CHASE_TARGET_HEIGHT,
    state.walkCarZ,
  );
  const elevation = THREE.MathUtils.clamp(
    WALK_CAR_CHASE_ELEVATION - state.walkPitch,
    -0.3,
    1.15,
  );
  const cosElevation = Math.cos(elevation);
  const sinElevation = Math.sin(elevation);
  const yaw = state.walkYaw;
  walkCarCameraOffset.set(
    Math.sin(yaw) * cosElevation,
    sinElevation,
    Math.cos(yaw) * cosElevation,
  ).multiplyScalar(WALK_CAR_CHASE_DISTANCE);
  const distance = walkCarCameraOffset.length();
  walkCarCameraDirection.copy(walkCarCameraOffset).normalize();
  const clearance = walkCameraClearance(
    walkCarCameraTarget,
    walkCarCameraDirection,
    distance,
  );
  camera.position.copy(walkCarCameraTarget).addScaledVector(
    walkCarCameraDirection,
    clearance,
  );
  const minimumY = state.groundY + 0.4;
  if (camera.position.y < minimumY) camera.position.y = minimumY;
  camera.lookAt(walkCarCameraTarget);
}

// ---- 10-ruler.js ----

function makeRulerSurfaceCursorTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const center = size / 2;
  context.clearRect(0, 0, size, size);
  context.lineCap = 'round';
  context.strokeStyle = 'rgba(0, 0, 0, .55)';
  context.lineWidth = 8;
  context.beginPath();
  context.arc(center, center, 20, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 2.5;
  context.beginPath();
  context.arc(center, center, 20, 0, Math.PI * 2);
  context.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeRulerVertexCursorTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const center = size / 2;
  context.clearRect(0, 0, size, size);
  context.lineCap = 'round';
  context.strokeStyle = 'rgba(0, 0, 0, .55)';
  context.lineWidth = 9;
  context.beginPath();
  context.arc(center, center, 25, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 3.5;
  context.beginPath();
  context.arc(center, center, 25, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.arc(center, center, 5, 0, Math.PI * 2);
  context.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeRulerEdgeCursorTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const center = size / 2;
  context.clearRect(0, 0, size, size);
  context.lineCap = 'round';
  context.strokeStyle = 'rgba(0, 0, 0, .55)';
  context.lineWidth = 9;
  context.beginPath();
  context.arc(center, center, 25, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 3.5;
  context.beginPath();
  context.arc(center, center, 25, 0, Math.PI * 2);
  context.stroke();
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(center, center - 9);
  context.lineTo(center, center + 9);
  context.moveTo(center - 9, center);
  context.lineTo(center + 9, center);
  context.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const rulerVertexCursorMaterial = new THREE.SpriteMaterial({
  map: makeRulerVertexCursorTexture(),
  color: 0xa5f3ff,
  transparent: true,
  opacity: 0.95,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const rulerEdgeCursorMaterial = new THREE.SpriteMaterial({
  map: makeRulerEdgeCursorTexture(),
  color: 0xffd166,
  transparent: true,
  opacity: 0.95,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const rulerSurfaceCursorMaterial = new THREE.SpriteMaterial({
  map: makeRulerSurfaceCursorTexture(),
  color: 0x8fa8b5,
  transparent: true,
  opacity: 0.55,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const rulerCursor = new THREE.Sprite(rulerSurfaceCursorMaterial);
rulerCursor.visible = false;
rulerCursor.renderOrder = 1003;
scene.add(rulerCursor);

const rulerPreviewMaterial = new LineMaterial({
  color: 0xffd166,
  linewidth: 3.2,
  transparent: true,
  opacity: 0.92,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});
rulerPreviewMaterial.resolution.set(window.innerWidth, window.innerHeight);

const rulerPreviewPointMaterial = new THREE.PointsMaterial({
  color: 0xffd166,
  size: 6,
  sizeAttenuation: false,
  transparent: true,
  opacity: 0.95,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const rulerPreviewGroup = new THREE.Group();
rulerPreviewGroup.visible = false;
scene.add(rulerPreviewGroup);

const rulerGuideMaterial = new LineMaterial({
  color: 0x7fe9ff,
  linewidth: 1.6,
  transparent: true,
  opacity: 0.7,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});
rulerGuideMaterial.resolution.set(window.innerWidth, window.innerHeight);

const rulerGuideGroup = new THREE.Group();
rulerGuideGroup.visible = false;
scene.add(rulerGuideGroup);

const rulerEdgeCache = new WeakMap();
const rulerLabelNodes = [];
const rulerScreenProjected = new THREE.Vector3();
const rulerScreenForward = new THREE.Vector3();
const rulerScreenToPoint = new THREE.Vector3();
const rulerEdgeLine = new THREE.Line3();
const rulerEdgeClosest = new THREE.Vector3();

function formatRulerDistance(meters) {
  const unit = state.rulerUnit;
  const factor = unit === 'mm' ? 1000 : unit === 'cm' ? 100 : 1;
  const value = meters * factor;
  const absolute = Math.abs(value);
  const digits = unit === 'mm'
    ? (absolute < 10 ? 1 : 0)
    : unit === 'cm'
      ? (absolute < 100 ? 1 : 0)
      : (absolute < 100 ? 3 : 2);
  const label = unit === 'mm' ? t('rulerUnitMm') : unit === 'cm' ? t('rulerUnitCm') : t('rulerUnitM');
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(value)} ${label}`;
}

function formatRulerAngle(degrees) {
  return `${new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(degrees)}°`;
}

function rulerScreenPoint(point, rect) {
  rulerScreenToPoint.copy(point).sub(camera.position);
  camera.getWorldDirection(rulerScreenForward);
  if (rulerScreenToPoint.dot(rulerScreenForward) <= 0) return null;

  rulerScreenProjected.copy(point).project(camera);
  if (rulerScreenProjected.z < -1 || rulerScreenProjected.z > 1) return null;

  return {
    x: rect.left + (rulerScreenProjected.x * 0.5 + 0.5) * rect.width,
    y: rect.top + (-rulerScreenProjected.y * 0.5 + 0.5) * rect.height,
  };
}

function rulerScreenLength(edge, rect) {
  const a = rulerScreenPoint(edge.a, rect);
  const b = rulerScreenPoint(edge.b, rect);
  if (!a || !b) return Infinity;
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pickRulerHitAt(clientX, clientY) {
  if (!state.elements.length) return null;

  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  viewportPointer.set(x, y);
  viewportRaycaster.setFromCamera(viewportPointer, camera);

  const targets = elementPickTargets();
  if (state.facadeRows.length) targets.push(...facadeGroup.children);
  if (!targets.length) return null;

  const hits = viewportRaycaster.intersectObjects(targets, true);
  for (const rawHit of hits) {
    const hit = resolveBatchedHit(rawHit);
    if (!hit.object.isMesh || !hit.face || !hit.object.geometry?.attributes?.position) continue;
    if (!isEffectivelyVisible(hit.object)) continue;
    return hit;
  }
  return null;
}

function snapRulerPointDetailed(hit, clientX, clientY) {
  const mesh = hit.object;
  const position = mesh.geometry?.attributes?.position;
  const face = hit.face;
  if (!position || !face) return { point: hit.point.clone(), kind: 'surface' };

  const rect = dom.canvas.getBoundingClientRect();
  const indices = [face.a, face.b, face.c];
  const vertices = indices.map((index) =>
    new THREE.Vector3().fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld),
  );

  let best = null;
  let bestDistance = 18;
  for (const vertex of vertices) {
    const screen = rulerScreenPoint(vertex, rect);
    if (!screen) continue;
    const distance = Math.hypot(screen.x - clientX, screen.y - clientY);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = vertex;
    }
  }
  if (best) return { point: best, kind: 'vertex' };

  best = null;
  bestDistance = 14;
  let bestEdgeA = null;
  let bestEdgeB = null;
  for (let i = 0; i < 3; i++) {
    const edgeA = vertices[i];
    const edgeB = vertices[(i + 1) % 3];
    rulerEdgeLine.set(edgeA, edgeB);
    rulerEdgeLine.closestPointToPoint(hit.point, true, rulerEdgeClosest);
    const screen = rulerScreenPoint(rulerEdgeClosest, rect);
    if (!screen) continue;
    const distance = Math.hypot(screen.x - clientX, screen.y - clientY);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = rulerEdgeClosest.clone();
      bestEdgeA = edgeA.clone();
      bestEdgeB = edgeB.clone();
    }
  }

  if (best) return { point: best, kind: 'edge', edgeA: bestEdgeA, edgeB: bestEdgeB };
  return { point: hit.point.clone(), kind: 'surface' };
}

function snapRulerPoint(hit, clientX, clientY) {
  return snapRulerPointDetailed(hit, clientX, clientY).point;
}

function snapFacadeEdgePoint(hit, clientX, clientY) {
  const mesh = hit?.object;
  if (!mesh) return { point: hit?.point?.clone?.() ?? new THREE.Vector3(), kind: 'surface' };
  const edges = getRulerEdges(mesh);
  if (!edges.length) return { point: hit.point.clone(), kind: 'surface' };

  const rect = dom.canvas.getBoundingClientRect();
  let bestVertex = null;
  let bestVertexDistance = 18;
  for (const edge of edges) {
    for (const vertex of [edge.a, edge.b]) {
      const screen = rulerScreenPoint(vertex, rect);
      if (!screen) continue;
      const distance = Math.hypot(screen.x - clientX, screen.y - clientY);
      if (distance < bestVertexDistance) {
        bestVertexDistance = distance;
        bestVertex = vertex.clone();
      }
    }
  }
  if (bestVertex) return { point: bestVertex, kind: 'vertex' };

  let bestEdge = null;
  let bestEdgeDistance = 14;
  for (const edge of edges) {
    rulerEdgeLine.set(edge.a, edge.b);
    rulerEdgeLine.closestPointToPoint(hit.point, true, rulerEdgeClosest);
    const screen = rulerScreenPoint(rulerEdgeClosest, rect);
    if (!screen) continue;
    const distance = Math.hypot(screen.x - clientX, screen.y - clientY);
    if (distance < bestEdgeDistance) {
      bestEdgeDistance = distance;
      bestEdge = rulerEdgeClosest.clone();
    }
  }
  if (bestEdge) return { point: bestEdge, kind: 'edge' };
  return { point: hit.point.clone(), kind: 'surface' };
}

function getRulerEdges(mesh) {
  const cached = rulerEdgeCache.get(mesh);
  if (cached) return cached;

  const edges = [];
  try {
    const edgeGeometry = new THREE.EdgesGeometry(mesh.geometry, 26);
    const position = edgeGeometry.attributes.position;
    if (position) {
      for (let i = 0; i + 1 < position.count; i += 2) {
        const a = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
        const b = new THREE.Vector3().fromBufferAttribute(position, i + 1).applyMatrix4(mesh.matrixWorld);
        const dir = b.clone().sub(a);
        const length = dir.length();
        if (length < 1e-9) continue;
        dir.divideScalar(length);
        edges.push({ a, b, dir, length });
      }
    }
    edgeGeometry.dispose();
  } catch {
    // geometry without usable edges
  }

  rulerEdgeCache.set(mesh, edges);
  return edges;
}

function expandRulerEdge(best, edges) {
  const direction = best.dir.clone();
  const origin = best.a.clone();
  const tolerance = Math.max(state.radius * 0.0004, 0.0005);
  const bestProjection = best.b.clone().sub(origin).dot(direction);
  let min = Math.min(0, bestProjection);
  let max = Math.max(0, bestProjection);

  const checkPoint = (point) => {
    const relative = point.clone().sub(origin);
    const along = relative.dot(direction);
    const perpendicular = relative.addScaledVector(direction, -along).length();
    return { along, perpendicular };
  };

  for (const edge of edges) {
    if (edge === best) continue;
    if (Math.abs(edge.dir.dot(direction)) < 0.999) continue;

    const a = checkPoint(edge.a);
    const b = checkPoint(edge.b);
    if (a.perpendicular > tolerance || b.perpendicular > tolerance) continue;

    min = Math.min(min, a.along, b.along);
    max = Math.max(max, a.along, b.along);
  }

  return {
    a: origin.clone().addScaledVector(direction, min),
    b: origin.clone().addScaledVector(direction, max),
    dir: direction,
    length: max - min,
  };
}

function findRulerEdge(hit, clientX, clientY) {
  const edges = getRulerEdges(hit.object);
  if (!edges.length) return null;

  const rect = dom.canvas.getBoundingClientRect();
  let best = null;
  let bestWorldDistance = Infinity;

  for (const edge of edges) {
    rulerEdgeLine.set(edge.a, edge.b);
    rulerEdgeLine.closestPointToPoint(hit.point, true, rulerEdgeClosest);
    const screen = rulerScreenPoint(rulerEdgeClosest, rect);
    if (!screen) continue;
    const screenDistance = Math.hypot(screen.x - clientX, screen.y - clientY);
    if (screenDistance > 34) continue;

    const worldDistance = rulerEdgeClosest.distanceTo(hit.point);
    if (worldDistance < bestWorldDistance) {
      bestWorldDistance = worldDistance;
      best = edge;
    }
  }

  return best ? expandRulerEdge(best, edges) : null;
}

function findRulerBeamTop(mesh, point, radius) {
  const position = mesh?.geometry?.attributes?.position;
  if (!position) return point.clone();

  const radiusSq = radius * radius;
  const vertex = new THREE.Vector3();
  let best = null;

  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    const dx = vertex.x - point.x;
    const dz = vertex.z - point.z;
    if (dx * dx + dz * dz > radiusSq) continue;
    if (!best || vertex.y > best.y) best = vertex.clone();
  }

  return best || point.clone();
}

function makeRulerHeightResult(edge, mesh) {
  if (mesh.userData?.facadeSheet) {
    const sheet = mesh.userData.facadeSheet;
    const box = new THREE.Box3().setFromObject(mesh);
    const localX = Number.isFinite(sheet.highLocalX)
      ? sheet.highLocalX
      : (sheet.topRight >= sheet.topLeft ? sheet.width : 0);
    const x = sheet.origin.x + sheet.axisX.x * (sheet.leftOffset + localX);
    const z = sheet.origin.z + sheet.axisX.z * (sheet.leftOffset + localX);
    const topY = Number.isFinite(sheet.visibleTop)
      ? sheet.visibleTop
      : Math.max(sheet.topLeft, sheet.topRight);
    const bottomY = Number.isFinite(sheet.bottomY) ? sheet.bottomY : box.min.y;
    const top = new THREE.Vector3(x, topY, z);
    const bottom = new THREE.Vector3(x, bottomY, z);

    return {
      type: 'height',
      a: bottom.clone(),
      b: top.clone(),
      dims: [{ top, bottom }],
    };
  }

  const vertical = Math.abs(edge.dir.y) >= 0.75;
  const radius = Math.max(edge.length * 0.08, state.radius * 0.015, 0.08);
  const dims = [];

  if (vertical) {
    const top = findRulerBeamTop(mesh, edge.a.y >= edge.b.y ? edge.a : edge.b, radius);
    dims.push({ top, bottom: new THREE.Vector3(top.x, state.groundY, top.z) });
  } else {
    for (const point of [edge.a, edge.b]) {
      const top = findRulerBeamTop(mesh, point, radius);
      dims.push({ top, bottom: new THREE.Vector3(top.x, state.groundY, top.z) });
    }
  }

  return {
    type: 'height',
    a: edge.a.clone(),
    b: edge.b.clone(),
    dims,
  };
}

function closestPointsOnSegments(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1);
  const d2 = q2.clone().sub(p2);
  const r = p1.clone().sub(p2);
  const a = d1.lengthSq();
  const e = d2.lengthSq();
  const f = d2.dot(r);
  const epsilon = 1e-12;
  let s = 0;
  let t = 0;

  if (a <= epsilon && e <= epsilon) {
    s = 0;
    t = 0;
  } else if (a <= epsilon) {
    s = 0;
    t = THREE.MathUtils.clamp(f / e, 0, 1);
  } else {
    const c = d1.dot(r);
    if (e <= epsilon) {
      t = 0;
      s = THREE.MathUtils.clamp(-c / a, 0, 1);
    } else {
      const b = d1.dot(d2);
      const denominator = a * e - b * b;
      s = Math.abs(denominator) > epsilon ? THREE.MathUtils.clamp((b * f - c * e) / denominator, 0, 1) : 0;
      t = (b * s + f) / e;

      if (t < 0) {
        t = 0;
        s = THREE.MathUtils.clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = THREE.MathUtils.clamp((b - c) / a, 0, 1);
      }
    }
  }

  const pointA = p1.clone().addScaledVector(d1, s);
  const pointB = p2.clone().addScaledVector(d2, t);
  return { a: pointA, b: pointB, distance: pointA.distanceTo(pointB) };
}

function rulerLineIntersection(edgeA, edgeB) {
  const directionA = edgeA.dir;
  const directionB = edgeB.dir;
  const dot = directionA.dot(directionB);
  const denominator = 1 - dot * dot;
  if (denominator < 1e-8) return null;

  const w0 = edgeA.a.clone().sub(edgeB.a);
  const d = directionA.dot(w0);
  const e = directionB.dot(w0);
  const s = (dot * e - d) / denominator;
  const t = (e - dot * d) / denominator;

  const pointA = edgeA.a.clone().addScaledVector(directionA, s);
  const pointB = edgeB.a.clone().addScaledVector(directionB, t);
  const distance = pointA.distanceTo(pointB);
  const point = pointA.clone().add(pointB).multiplyScalar(0.5);

  const closestA = new THREE.Vector3();
  const closestB = new THREE.Vector3();
  new THREE.Line3(edgeA.a, edgeA.b).closestPointToPoint(point, true, closestA);
  new THREE.Line3(edgeB.a, edgeB.b).closestPointToPoint(point, true, closestB);

  let rayA = closestA.clone().sub(point);
  let rayB = closestB.clone().sub(point);
  const distA = rayA.length();
  const distB = rayB.length();
  if (distA < 1e-6 && distB < 1e-6) return null;

  if (distA < 1e-6) {
    const farA = edgeA.a.distanceToSquared(point) >= edgeA.b.distanceToSquared(point) ? edgeA.a : edgeA.b;
    rayA = farA.clone().sub(point);
  }
  if (distB < 1e-6) {
    const farB = edgeB.a.distanceToSquared(point) >= edgeB.b.distanceToSquared(point) ? edgeB.a : edgeB.b;
    rayB = farB.clone().sub(point);
  }

  rayA.normalize();
  rayB.normalize();
  const sweep = Math.acos(THREE.MathUtils.clamp(rayA.dot(rayB), -1, 1));
  return { point, distance, rayA, rayB, distA, distB, sweep };
}

function makeRulerAngleResult(edgeA, edgeB) {
  const tolerance = Math.max(state.radius * 0.003, 0.005);
  const endpointsA = [edgeA.a, edgeA.b];
  const endpointsB = [edgeB.a, edgeB.b];
  let vertex = null;
  let va = null;
  let vb = null;
  let closest = null;
  let lineInfo = null;

  outer:
  for (const pa of endpointsA) {
    for (const pb of endpointsB) {
      if (pa.distanceTo(pb) > tolerance) continue;
      vertex = pa.clone().add(pb).multiplyScalar(0.5);
      va = (pa === edgeA.a ? edgeA.b : edgeA.a).clone().sub(vertex);
      vb = (pb === edgeB.a ? edgeB.b : edgeB.a).clone().sub(vertex);
      break outer;
    }
  }

  let angleRad;
  if (vertex) {
    if (va.lengthSq() < 1e-12 || vb.lengthSq() < 1e-12) return null;
    angleRad = Math.acos(THREE.MathUtils.clamp(va.clone().normalize().dot(vb.clone().normalize()), -1, 1));
  } else {
    closest = closestPointsOnSegments(edgeA.a, edgeA.b, edgeB.a, edgeB.b);
    vertex = closest.a.clone().add(closest.b).multiplyScalar(0.5);

    const farA = edgeA.a.distanceToSquared(closest.a) >= edgeA.b.distanceToSquared(closest.a) ? edgeA.a : edgeA.b;
    const farB = edgeB.a.distanceToSquared(closest.b) >= edgeB.b.distanceToSquared(closest.b) ? edgeB.a : edgeB.b;
    va = edgeA.dir.clone().multiplyScalar(edgeA.dir.dot(farA.clone().sub(closest.a)) < 0 ? -1 : 1);
    vb = edgeB.dir.clone().multiplyScalar(edgeB.dir.dot(farB.clone().sub(closest.b)) < 0 ? -1 : 1);

    let dot = va.dot(vb);
    angleRad = Math.acos(THREE.MathUtils.clamp(Math.abs(dot), -1, 1));
    if (dot < 0) vb.negate();

    const line = rulerLineIntersection(edgeA, edgeB);
    if (line && line.distance <= Math.max(state.radius * 0.03, 0.03)) {
      if (line.sweep > 0.02 && line.sweep < Math.PI - 0.02) {
        lineInfo = line;
      }
    }
  }

  va.normalize();
  vb.normalize();

  return {
    type: 'angle',
    edgeA: { a: edgeA.a.clone(), b: edgeA.b.clone(), length: edgeA.length, dir: edgeA.dir.clone() },
    edgeB: { a: edgeB.a.clone(), b: edgeB.b.clone(), length: edgeB.length, dir: edgeB.dir.clone() },
    vertex: vertex.clone(),
    va,
    vb,
    angle: THREE.MathUtils.radToDeg(angleRad),
    gap: closest ? closest.distance : 0,
    gapA: closest ? closest.a.clone() : null,
    gapB: closest ? closest.b.clone() : null,
    line: lineInfo,
  };
}

function drawRulerPendingEdge() {
  clearRulerGraphics();
  const edge = state.rulerFirstEdge;
  if (!edge) return;

  rulerLineMaterial.resolution.set(window.innerWidth, window.innerHeight);
  rulerDimMaterial.resolution.set(window.innerWidth, window.innerHeight);
  rulerGroup.visible = true;

  const bright = [];
  const viewDirection = camera.getWorldDirection(new THREE.Vector3());
  const tickSize = Math.max(state.radius * 0.012, 0.008);

  pushRulerSegment(bright, edge.a, edge.b);
  pushRulerTick(bright, edge.a, edge.dir, tickSize, viewDirection);
  pushRulerTick(bright, edge.b, edge.dir, tickSize, viewDirection);
  addRulerLines(bright, []);
  addRulerMarkers([edge.a, edge.b]);

  const midpoint = edge.a.clone().add(edge.b).multiplyScalar(0.5);
  addRulerLabel(midpoint, '1', 0, -16);
  updateRulerLabels();
}

function clearRulerGraphics() {
  for (const child of rulerGroup.children.slice()) {
    rulerGroup.remove(child);
    child.geometry?.dispose?.();
  }
  rulerGroup.visible = false;
  rulerLabelNodes.length = 0;
  dom.rulerLabels.replaceChildren();
}

function pushRulerSegment(target, a, b) {
  target.push(a.x, a.y, a.z, b.x, b.y, b.z);
}

function pushRulerTick(target, point, direction, size, viewDirection) {
  const tick = new THREE.Vector3().crossVectors(direction, viewDirection);
  if (tick.lengthSq() < 1e-10) tick.set(1, 0, 0);
  tick.normalize().multiplyScalar(size);
  pushRulerSegment(target, point.clone().sub(tick), point.clone().add(tick));
}

function addRulerLines(bright, dim) {
  for (const [positions, material] of [[bright, rulerLineMaterial], [dim, rulerDimMaterial]]) {
    if (!positions.length) continue;
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(positions);
    const line = new LineSegments2(geometry, material);
    line.renderOrder = 1001;
    line.frustumCulled = false;
    rulerGroup.add(line);
  }
}

function addRulerMarkers(points) {
  if (!points.length) return;
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const markers = new THREE.Points(geometry, rulerPointMaterial);
  markers.renderOrder = 1002;
  markers.frustumCulled = false;
  rulerGroup.add(markers);
}

function addRulerLabel(position, text, offsetX = 0, offsetY = -16) {
  const element = document.createElement('div');
  element.className = 'ruler-label';
  element.textContent = text;
  dom.rulerLabels.append(element);
  rulerLabelNodes.push({ element, position: position.clone(), offsetX, offsetY });
}

let rulerHoverLastAt = 0;

function hideRulerCursor() {
  rulerCursor.visible = false;
  clearHoverHighlight();
  hideRulerPointGuide();

  if (state.rulerMode && state.rulerTool === 'points' && dom.rulerHint) {
    dom.rulerHint.textContent = state.rulerPoints.length ? t('rulerPickSecond') : t('rulerPickFirst');
  }
}

function clearRulerPointGuide() {
  for (const child of rulerGuideGroup.children.slice()) {
    rulerGuideGroup.remove(child);
    child.geometry?.dispose?.();
  }
  rulerGuideGroup.visible = false;
}

function hideRulerPointGuide() {
  rulerGuideGroup.visible = false;
}

function updateRulerPointGuide(point) {
  if (!state.rulerMode || state.rulerTool !== 'points' || state.rulerPoints.length !== 1) {
    hideRulerPointGuide();
    return;
  }

  const start = state.rulerPoints[0];
  if (start.distanceToSquared(point) < 1e-10) {
    hideRulerPointGuide();
    return;
  }

  clearRulerPointGuide();
  rulerGuideGroup.visible = true;
  rulerGuideMaterial.resolution.set(window.innerWidth, window.innerHeight);

  const geometry = new LineSegmentsGeometry();
  geometry.setPositions([
    start.x, start.y, start.z,
    point.x, point.y, point.z,
  ]);
  const line = new LineSegments2(geometry, rulerGuideMaterial);
  line.renderOrder = 1000;
  line.frustumCulled = false;
  rulerGuideGroup.add(line);
}

function showRulerEdgeLine(edgeA, edgeB) {
  clearRulerEdgePreviewGraphics();
  rulerPreviewGroup.visible = true;
  rulerPreviewMaterial.resolution.set(window.innerWidth, window.innerHeight);

  const lineGeometry = new LineSegmentsGeometry();
  lineGeometry.setPositions([
    edgeA.x, edgeA.y, edgeA.z,
    edgeB.x, edgeB.y, edgeB.z,
  ]);
  const line = new LineSegments2(lineGeometry, rulerPreviewMaterial);
  line.renderOrder = 1001;
  line.frustumCulled = false;
  rulerPreviewGroup.add(line);

  const pointsGeometry = new THREE.BufferGeometry().setFromPoints([edgeA, edgeB]);
  const points = new THREE.Points(pointsGeometry, rulerPreviewPointMaterial);
  points.renderOrder = 1002;
  points.frustumCulled = false;
  rulerPreviewGroup.add(points);
}

function positionRulerCursor(point) {
  rulerCursor.visible = true;
  rulerCursor.position.copy(point);

  const distance = camera.position.distanceTo(point);
  const worldPerPixel = (2 * Math.max(distance, 1e-6) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
    / Math.max(window.innerHeight, 1);
  const size = worldPerPixel * 34;
  rulerCursor.scale.set(size, size, 1);
}

function updateRulerCursor(clientX, clientY) {
  if (!state.rulerMode || state.rulerTool !== 'points') {
    hideRulerCursor();
    return;
  }

  const hit = pickRulerHitAt(clientX, clientY);
  if (!hit) {
    hideRulerCursor();
    return;
  }

  const snapped = snapRulerPointDetailed(hit, clientX, clientY);
  highlightHitFace(hit);
  positionRulerCursor(snapped.point);

  if (snapped.kind === 'edge') {
    rulerCursor.material = rulerEdgeCursorMaterial;
    clearRulerEdgePreviewGraphics();
  } else if (snapped.kind === 'vertex') {
    rulerCursor.material = rulerVertexCursorMaterial;
    clearRulerEdgePreviewGraphics();
  } else {
    rulerCursor.material = rulerSurfaceCursorMaterial;
    clearRulerEdgePreviewGraphics();
  }

  updateRulerPointGuide(snapped.point);

  if (state.rulerPoints.length === 1 && dom.rulerHint) {
    const distance = state.rulerPoints[0].distanceTo(snapped.point);
    if (distance > 1e-6) {
      dom.rulerHint.textContent = String.fromCharCode(0x2192) + ' ' + formatRulerDistance(distance);
    }
  }
}

function clearRulerEdgePreviewGraphics() {
  for (const child of rulerPreviewGroup.children.slice()) {
    rulerPreviewGroup.remove(child);
    child.geometry?.dispose?.();
  }
  rulerPreviewGroup.visible = false;
}

function hideRulerEdgePreview() {
  rulerPreviewGroup.visible = false;
  rulerCursor.visible = false;
  clearHoverHighlight();
}

function updateRulerEdgePreview(clientX, clientY) {
  if (!state.rulerMode || state.rulerTool === 'points') {
    hideRulerEdgePreview();
    return;
  }

  const hit = pickRulerHitAt(clientX, clientY);
  if (!hit) {
    hideRulerEdgePreview();
    return;
  }

  const edge = findRulerEdge(hit, clientX, clientY);
  if (!edge) {
    hideRulerEdgePreview();
    return;
  }

  highlightHitFace(hit);
  showRulerEdgeLine(edge.a, edge.b);

  const closest = new THREE.Vector3();
  new THREE.Line3(edge.a, edge.b).closestPointToPoint(hit.point, true, closest);
  positionRulerCursor(closest);
  rulerCursor.material = rulerEdgeCursorMaterial;
}

function updateRulerLabels() {
  if (!rulerLabelNodes.length) return;

  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.getWorldDirection(rulerScreenForward);

  for (const label of rulerLabelNodes) {
    const toPoint = rulerScreenToPoint.copy(label.position).sub(camera.position);
    if (toPoint.dot(rulerScreenForward) <= 0) {
      label.element.style.display = 'none';
      continue;
    }

    rulerScreenProjected.copy(label.position).project(camera);
    const x = (rulerScreenProjected.x * 0.5 + 0.5) * width;
    const y = (-rulerScreenProjected.y * 0.5 + 0.5) * height;
    if (x < -100 || x > width + 100 || y < -50 || y > height + 50) {
      label.element.style.display = 'none';
      continue;
    }

    const flip = label.offsetX > 0 && x > width * 0.72 ? -1 : 1;
    label.element.style.display = '';
    label.element.style.left = `${x + label.offsetX * flip}px`;
    label.element.style.top = `${y + label.offsetY}px`;
  }
}

function drawRulerPending() {
  clearRulerPointGuide();
  clearRulerGraphics();
  const point = state.rulerPoints[0];
  if (!point) return;

  rulerGroup.visible = true;
  addRulerMarkers([point]);
  addRulerLabel(point, 'A', 0, -16);
  updateRulerLabels();
}

function drawRulerResult() {
  clearRulerPointGuide();
  clearRulerGraphics();
  const result = state.rulerResult;
  if (!result) return;

  rulerLineMaterial.resolution.set(window.innerWidth, window.innerHeight);
  rulerDimMaterial.resolution.set(window.innerWidth, window.innerHeight);
  rulerGroup.visible = true;
  const bright = [];
  const dim = [];
  const markers = [];
  const labels = [];
  const viewDirection = camera.getWorldDirection(new THREE.Vector3());
  const tickSize = Math.max(state.radius * 0.012, 0.008);

  if (result.type === 'points' || result.type === 'beam') {
    const direction = result.b.clone().sub(result.a);
    const length = direction.length();
    if (length > 1e-9) direction.divideScalar(length);

    pushRulerSegment(bright, result.a, result.b);
    pushRulerTick(bright, result.a, direction, tickSize, viewDirection);
    pushRulerTick(bright, result.b, direction, tickSize, viewDirection);
    markers.push(result.a, result.b);

    const midpoint = result.a.clone().add(result.b).multiplyScalar(0.5);
    const prefix = result.type === 'beam' ? 'L ' : '';
    labels.push({ position: midpoint, text: prefix + formatRulerDistance(length), offsetX: 0, offsetY: -18 });
  } else if (result.type === 'height') {
    pushRulerSegment(dim, result.a, result.b);

    for (let i = 0; i < result.dims.length; i++) {
      const item = result.dims[i];
      const direction = new THREE.Vector3(0, 1, 0);
      const value = Math.max(0, item.top.y - item.bottom.y);

      pushRulerSegment(bright, item.top, item.bottom);
      pushRulerTick(bright, item.top, direction, tickSize, viewDirection);
      pushRulerTick(bright, item.bottom, direction, tickSize, viewDirection);
      markers.push(item.top, item.bottom);

      const midpoint = item.top.clone().add(item.bottom).multiplyScalar(0.5);
      const prefix = result.dims.length > 1 ? (i === 0 ? 'H₁ ' : 'H₂ ') : 'H ';
      labels.push({
        position: midpoint,
        text: prefix + formatRulerDistance(value),
        offsetX: result.dims.length > 1 && i === 1 ? -18 : 18,
        offsetY: 0,
      });
    }

    if (result.dims.length > 1) {
      pushRulerSegment(dim, result.dims[0].bottom, result.dims[1].bottom);
    }
  } else if (result.type === 'angle') {
    pushRulerSegment(bright, result.edgeA.a, result.edgeA.b);
    pushRulerSegment(bright, result.edgeB.a, result.edgeB.b);
    markers.push(result.edgeA.a, result.edgeA.b, result.edgeB.a, result.edgeB.b);

    const angleRad = THREE.MathUtils.degToRad(result.angle);
    const gapThreshold = Math.max(state.radius * 0.002, 0.005);

    if (result.line) {
      const line = result.line;
      const radius = Math.max(Math.max(line.distA, line.distB), 1e-4);
      const normal = new THREE.Vector3().crossVectors(line.rayA, line.rayB);

      if (normal.lengthSq() > 1e-10) {
        normal.normalize();
        const steps = 36;
        let previous = line.point.clone().addScaledVector(line.rayA, radius);

        for (let i = 1; i <= steps; i++) {
          const rotation = new THREE.Quaternion().setFromAxisAngle(normal, line.sweep * (i / steps));
          const direction = line.rayA.clone().applyQuaternion(rotation).normalize();
          const point = line.point.clone().addScaledVector(direction, radius);
          pushRulerSegment(bright, previous, point);
          previous = point;
        }

        markers.push(
          line.point,
          line.point.clone().addScaledVector(line.rayA, radius),
          line.point.clone().addScaledVector(line.rayB, radius),
        );

        const middleRotation = new THREE.Quaternion().setFromAxisAngle(normal, line.sweep * 0.5);
        const middleDirection = line.rayA.clone().applyQuaternion(middleRotation).normalize();
        labels.push({
          position: line.point.clone().addScaledVector(middleDirection, radius * 1.12),
          text: formatRulerAngle(result.angle),
          offsetX: 0,
          offsetY: 0,
        });
      }
    } else if (result.gap > gapThreshold && result.gapA && result.gapB) {
      const chord = result.gapB.clone().sub(result.gapA);
      const gap = chord.length();
      const midpoint = result.gapA.clone().add(result.gapB).multiplyScalar(0.5);
      const chordDirection = chord.divideScalar(Math.max(gap, 1e-9));
      const farA = result.edgeA.a.distanceToSquared(result.gapA) >= result.edgeA.b.distanceToSquared(result.gapA)
        ? result.edgeA.a
        : result.edgeA.b;
      const farB = result.edgeB.a.distanceToSquared(result.gapB) >= result.edgeB.b.distanceToSquared(result.gapB)
        ? result.edgeB.a
        : result.edgeB.b;

      let bulge = farA.clone().sub(result.gapA).normalize()
        .add(farB.clone().sub(result.gapB).normalize());
      bulge.addScaledVector(chordDirection, -bulge.dot(chordDirection));

      if (bulge.lengthSq() < 1e-8) {
        const screenUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
        bulge = screenUp.clone().negate();
        bulge.addScaledVector(chordDirection, -bulge.dot(chordDirection));

        if (bulge.lengthSq() < 1e-8) {
          const screenRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
          bulge = screenRight.addScaledVector(chordDirection, -screenRight.dot(chordDirection));
        }
      }

      bulge.normalize();
      const halfGap = gap / 2;
      const sweep = THREE.MathUtils.degToRad(120);
      const radius = halfGap / Math.sin(sweep / 2);
      const centerOffset = halfGap / Math.tan(sweep / 2);
      const arcCenter = midpoint.clone().addScaledVector(bulge, -centerOffset);
      const steps = 36;
      let previous = null;

      for (let i = 0; i <= steps; i++) {
        const angle = -sweep / 2 + sweep * (i / steps);
        const point = arcCenter.clone()
          .addScaledVector(bulge, Math.cos(angle) * radius)
          .addScaledVector(chordDirection, Math.sin(angle) * radius);
        if (previous) pushRulerSegment(bright, previous, point);
        previous = point;
      }

      markers.push(result.gapA, result.gapB);
      labels.push({
        position: arcCenter.clone().addScaledVector(bulge, radius * 1.12),
        text: formatRulerAngle(result.angle),
        offsetX: 0,
        offsetY: 0,
      });
    } else {
      const rect = dom.canvas.getBoundingClientRect();
      const screenA = rulerScreenLength(result.edgeA, rect);
      const screenB = rulerScreenLength(result.edgeB, rect);
      const shortestScreen = Math.min(screenA, screenB);
      const shortest3D = Math.min(result.edgeA.length, result.edgeB.length);
      const vertexDistance = camera.position.distanceTo(result.vertex);
      const worldPerPixel = (2 * Math.max(vertexDistance, 1e-6) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
        / Math.max(window.innerHeight, 1);
      const radiusFromScreen = Number.isFinite(shortestScreen)
        ? shortestScreen * 0.35 * worldPerPixel
        : shortest3D * 0.18;
      const radius = Math.max(
        Math.min(radiusFromScreen, shortest3D * 0.45, state.radius * 0.07),
        0.000001,
      );
      const axis = new THREE.Vector3().crossVectors(result.va, result.vb);

      if (angleRad > 0.03 && angleRad < Math.PI - 0.03 && axis.lengthSq() > 1e-10) {
      axis.normalize();
      const start = result.va.clone();
      const steps = 30;
      let previous = result.vertex.clone().addScaledVector(start, radius);

      for (let i = 1; i <= steps; i++) {
        const rotation = new THREE.Quaternion().setFromAxisAngle(axis, angleRad * (i / steps));
        const direction = start.clone().applyQuaternion(rotation).normalize();
        const point = result.vertex.clone().addScaledVector(direction, radius);
        pushRulerSegment(bright, previous, point);
        previous = point;
      }

      const middleRotation = new THREE.Quaternion().setFromAxisAngle(axis, angleRad * 0.5);
      const middleDirection = start.clone().applyQuaternion(middleRotation).normalize();
      labels.push({
        position: result.vertex.clone().addScaledVector(middleDirection, radius * 1.35),
        text: formatRulerAngle(result.angle),
        offsetX: 0,
        offsetY: 0,
      });
      } else {
        labels.push({
          position: result.vertex.clone(),
          text: formatRulerAngle(result.angle),
          offsetX: 18,
          offsetY: -18,
        });
      }
    }
  }

  addRulerLines(bright, dim);
  addRulerMarkers(markers);
  for (const label of labels) {
    addRulerLabel(label.position, label.text, label.offsetX, label.offsetY);
  }
  updateRulerLabels();
}

function updateRulerUI() {
  if (!dom.rulerValue || !dom.rulerHint) return;

  dom.rulerValue.textContent = '—';
  dom.rulerComponents.textContent = '';
  let hint = '';

  if (!state.hasModel) {
    hint = '';
  } else if (state.rulerTool === 'points') {
    if (state.rulerResult?.type === 'points') {
      const { a, b } = state.rulerResult;
      dom.rulerValue.textContent = formatRulerDistance(state.rulerResult.distance);
      dom.rulerComponents.textContent =
        `DY ${formatRulerDistance(Math.abs(b.y - a.y))} · DZ ${formatRulerDistance(Math.abs(b.z - a.z))}`;
    } else {
      hint = state.rulerPoints.length ? t('rulerPickSecond') : t('rulerPickFirst');
    }
  } else if (state.rulerTool === 'beam') {
    if (state.rulerResult?.type === 'beam') {
      dom.rulerValue.textContent = `L ${formatRulerDistance(state.rulerResult.distance)}`;
    } else {
      hint = t('rulerPickBeam');
    }
  } else if (state.rulerTool === 'height') {
    if (state.rulerResult?.type === 'height') {
      const values = state.rulerResult.dims.map((item) => Math.max(0, item.top.y - item.bottom.y));
      dom.rulerValue.textContent = values.length > 1
        ? `H₁ ${formatRulerDistance(values[0])} · H₂ ${formatRulerDistance(values[1])}`
        : `H ${formatRulerDistance(values[0])}`;
    } else {
      hint = t('rulerPickBeam');
    }
  } else if (state.rulerTool === 'angle') {
    if (state.rulerResult?.type === 'angle') {
      dom.rulerValue.textContent = `∠ ${formatRulerAngle(state.rulerResult.angle)}`;
    } else if (state.rulerFirstEdge) {
      hint = t('rulerPickSecondEdge');
    } else {
      hint = t('rulerPickBeam');
    }
  }

  dom.rulerHint.textContent = hint;
  const angleMode = state.rulerTool === 'angle';
  dom.rulerUnits.classList.toggle('is-muted', angleMode);

  document.querySelectorAll('[data-ruler-mode]').forEach((button) => {
    const active = button.dataset.rulerMode === state.rulerTool;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('[data-ruler-unit]').forEach((button) => {
    const active = button.dataset.rulerUnit === state.rulerUnit;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
    button.disabled = angleMode;
  });
}

function setRulerTool(tool) {
  if (!['points', 'beam', 'height', 'angle'].includes(tool)) return;
  hideRulerCursor();
  hideRulerEdgePreview();
  state.rulerTool = tool;
  state.rulerPoints = [];
  state.rulerFirstEdge = null;
  state.rulerResult = null;
  clearRulerGraphics();
  updateRulerUI();
}

function setRulerUnit(unit) {
  if (!['mm', 'cm', 'm'].includes(unit) || state.rulerTool === 'angle') return;
  state.rulerUnit = unit;
  try { localStorage.setItem('daeRulerUnit', unit); } catch {}
  if (state.rulerResult) drawRulerResult();
  else if (state.rulerPoints.length) drawRulerPending();
  updateRulerUI();
}

function rulerHasSelection() {
  return Boolean(state.rulerResult || state.rulerPoints.length || state.rulerFirstEdge);
}

function resetRulerMeasurement() {
  hideRulerCursor();
  hideRulerEdgePreview();
  state.rulerPoints = [];
  state.rulerFirstEdge = null;
  state.rulerResult = null;
  clearRulerGraphics();
  updateRulerUI();
}

function toggleRulerMode() {
  if (state.walkMode) return;
  if (state.rulerMode) exitRulerMode();
  else enterRulerMode();
}

function enterRulerMode() {
  if (!state.hasModel || state.rulerMode || state.walkMode) return;
  if (state.facadeMode) exitFacadeMode();

  state.rulerMode = true;
  state.rulerPoints = [];
  state.rulerFirstEdge = null;
  state.rulerResult = null;
  state.autoRotate = false;
  hideRulerCursor();
  hideRulerEdgePreview();
  setHideMode(false, false);
  clearSelection();
  setPanelOpen(false, false);

  document.body.classList.add('ruler-active');
  dom.rulerHud.setAttribute('aria-hidden', 'false');
  dom.canvas.style.cursor = 'crosshair';
  clearRulerGraphics();
  updateRulerUI();
  syncToolbar();
}

function exitRulerMode() {
  if (!state.rulerMode) return;

  state.rulerMode = false;
  state.rulerPoints = [];
  state.rulerFirstEdge = null;
  state.rulerResult = null;
  hideRulerCursor();
  hideRulerEdgePreview();
  clearRulerEdgePreviewGraphics();
  clearRulerPointGuide();
  clearRulerGraphics();

  document.body.classList.remove('ruler-active');
  dom.rulerHud.setAttribute('aria-hidden', 'true');
  dom.canvas.style.cursor = 'default';
  updateRulerUI();
  syncToolbar();
}

function handleRulerClick(clientX, clientY) {
  hideRulerEdgePreview();
  hideRulerPointGuide();
  const hit = pickRulerHitAt(clientX, clientY);
  if (!hit) {
    toast(t('rulerNoHit'), 'info', 2200);
    return;
  }

  if (state.rulerTool === 'points') {
    const point = snapRulerPoint(hit, clientX, clientY);

    if (state.rulerPoints.length !== 1) {
      state.rulerResult = null;
      state.rulerPoints = [point];
      drawRulerPending();
      updateRulerUI();
      return;
    }

    const first = state.rulerPoints[0];
    state.rulerResult = {
      type: 'points',
      a: first.clone(),
      b: point.clone(),
      distance: first.distanceTo(point),
    };
    state.rulerPoints = [];
    drawRulerResult();
    updateRulerUI();
    return;
  }

  const edge = findRulerEdge(hit, clientX, clientY);
  if (!edge) {
    toast(t('rulerNearEdge'), 'info', 2200);
    return;
  }

  if (state.rulerTool === 'angle') {
    if (!state.rulerFirstEdge) {
      state.rulerFirstEdge = {
        a: edge.a.clone(),
        b: edge.b.clone(),
        dir: edge.dir.clone(),
        length: edge.length,
      };
      state.rulerResult = null;
      drawRulerPendingEdge();
      updateRulerUI();
      return;
    }

    const first = state.rulerFirstEdge;
    state.rulerFirstEdge = null;
    const result = makeRulerAngleResult(first, edge);
    if (!result) {
      state.rulerFirstEdge = first;
      toast(t('rulerNearEdge'), 'info', 2200);
      return;
    }

    state.rulerResult = result;
    drawRulerResult();
    updateRulerUI();
    return;
  }

  if (state.rulerTool === 'beam') {
    state.rulerResult = {
      type: 'beam',
      a: edge.a.clone(),
      b: edge.b.clone(),
      distance: edge.a.distanceTo(edge.b),
    };
  } else {
    state.rulerResult = makeRulerHeightResult(edge, hit.object);
  }

  drawRulerResult();
  updateRulerUI();
}

try {
  const savedRulerUnit = localStorage.getItem('daeRulerUnit');
  if (['mm', 'cm', 'm'].includes(savedRulerUnit)) state.rulerUnit = savedRulerUnit;

  const savedFacadeOffset = localStorage.getItem('daeFacadeOffset');
  if (savedFacadeOffset !== null && savedFacadeOffset !== '') {
    const value = Number(savedFacadeOffset);
    if (Number.isFinite(value) && value >= 0 && value <= 2000) state.facadeOffset = value / 1000;
  }

  const savedFacadeColor = localStorage.getItem('daeFacadeColor');
  if (/^#[0-9a-f]{6}$/i.test(savedFacadeColor || '')) state.facadeColor = savedFacadeColor;
} catch {}

// ---- 20-layout-help.js ----

function makeRadialTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(90, 106, 130, .64)');
  gradient.addColorStop(0.38, 'rgba(60, 73, 93, .34)');
  gradient.addColorStop(0.7, 'rgba(31, 39, 51, .10)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeContactShadowTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(0, 0, 0, .82)');
  gradient.addColorStop(0.3, 'rgba(0, 0, 0, .66)');
  gradient.addColorStop(0.54, 'rgba(0, 0, 0, .3)');
  gradient.addColorStop(0.78, 'rgba(0, 0, 0, .06)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const stageDisc = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({
    map: makeRadialTexture(),
    transparent: true,
    opacity: 1,
    depthWrite: false,
    toneMapped: false,
  }),
);
stageDisc.rotation.x = -Math.PI / 2;
stageDisc.renderOrder = 0;
stageGroup.add(stageDisc);

const contactShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({
    map: makeContactShadowTexture(),
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    toneMapped: false,
  }),
);
contactShadow.rotation.x = -Math.PI / 2;
contactShadow.renderOrder = 1;
stageGroup.add(contactShadow);

const shadowCatcher = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.ShadowMaterial({ opacity: 0.28 }),
);
shadowCatcher.rotation.x = -Math.PI / 2;
shadowCatcher.position.y = 0.001;
shadowCatcher.receiveShadow = true;
shadowCatcher.visible = false;
shadowCatcher.renderOrder = 1;
stageGroup.add(shadowCatcher);

let gridHelper = null;

const decoGroup = new THREE.Group();
{
  const geometry = new THREE.IcosahedronGeometry(1.85, 1);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry),
    new THREE.LineBasicMaterial({ color: 0xd7ff63, transparent: true, opacity: 0.15, depthWrite: false }),
  );
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: 0xd7ff63, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  decoGroup.add(edges, points);
  decoGroup.position.set(3.35, 2.15, -1.1);
  decoGroup.rotation.set(0.38, 0.65, 0.1);
  scene.add(decoGroup);
}


let lastFrameTime = performance.now();
let elapsedTime = 0;

function updateFileSub() {
  if (!state.fileSize) return;
  dom.fileSub.textContent = `${formatBytes(state.fileSize)} · ${t(state.materialModeKey)}`;
}

function setFilebarCollapsed(collapsed) {
  dom.filebar.classList.toggle('collapsed', collapsed);
  dom.btnFileToggle.setAttribute('aria-expanded', String(!collapsed));
  const label = collapsed ? t('fileInfoShow') : t('fileInfoHide');
  dom.btnFileToggle.setAttribute('aria-label', label);
  dom.btnFileToggle.title = label;
}

function renderHelp() {
  const sections = t('helpSections');
  dom.helpBody.replaceChildren();
  if (!Array.isArray(sections)) return;

  for (const section of sections) {
    const group = document.createElement('section');
    group.className = 'help-group';

    const title = document.createElement('h3');
    title.textContent = section.title;
    group.append(title);

    const list = document.createElement('div');
    list.className = 'help-list';

    for (const item of section.items || []) {
      const row = document.createElement('div');
      row.className = 'help-row';

      const keys = document.createElement('span');
      keys.className = 'help-keys';
      (item.keys || []).forEach((key, index) => {
        if (index) {
          const plus = document.createElement('span');
          plus.className = 'help-plus';
          plus.textContent = '+';
          keys.append(plus);
        }
        const kbd = document.createElement('kbd');
        kbd.textContent = key;
        keys.append(kbd);
      });

      const label = document.createElement('span');
      label.className = 'help-label';
      label.textContent = item.text;

      row.append(keys, label);
      list.append(row);
    }

    group.append(list);
    dom.helpBody.append(group);
  }
}

function setHelpOpen(open) {
  const next = Boolean(open);
  if (state.helpOpen === next) return;

  state.helpOpen = next;
  document.body.classList.toggle('help-open', next);
  dom.helpOverlay.setAttribute('aria-hidden', String(!next));

  if (next) {
    setLangMenuOpen(false);
    requestAnimationFrame(() => dom.btnHelpClose.focus());
  } else {
    dom.btnHelp.focus({ preventScroll: true });
  }
}

function applyLanguage() {
  document.documentElement.lang = language;
  dom.langCurrentCode.textContent = language.toUpperCase();
  document.querySelectorAll('#langCurrent .lang-flag').forEach((flag) => {
    if (flag.dataset.flag === language) flag.removeAttribute('hidden');
    else flag.setAttribute('hidden', '');
  });
  document.querySelectorAll('.lang-option').forEach((option) => {
    const active = option.dataset.lang === language;
    option.classList.toggle('active', active);
    option.setAttribute('aria-selected', String(active));
  });

  document.querySelector('.brand-text small').textContent = t('tagline');
  dom.openButtonLabel.textContent = t('open');
  document.querySelector('.eyebrow').textContent = t('eyebrow');
  document.querySelector('.empty h1').innerHTML = t('headline');
  document.querySelector('.lede').innerHTML = t('lede');
  dom.openFolderLabel.textContent = t('folder');
  dom.chooseFilesLabel.textContent = t('files');
  document.querySelector('.micro').innerHTML = t('micro');

  const toolIds = ['btnElements', 'btnHideMode', 'btnReset', 'btnRotate', 'btnWire', 'btnGrid', 'btnRuler', 'btnWalk', 'btnShot'];
  toolIds.forEach((id, index) => {
    const button = document.getElementById(id);
    const label = t('tools')[index];
    button.dataset.label = label;
    button.title = label;
    button.setAttribute('aria-label', label.split(' · ')[0]);
  });

  dom.walkTitle.textContent = t('walkTitle');
  dom.walkHelp.innerHTML = t('walkHelp');
  dom.walkLockHint.textContent = t('walkLock');
  dom.btnWalkExit.textContent = t('walkExit');
  syncWalkViewUi();

  dom.rulerTitle.textContent = t('rulerTitle');
  document.querySelectorAll('[data-ruler-mode]').forEach((button) => {
    const key = { points: 'rulerPoints', beam: 'rulerBeam', height: 'rulerHeight', angle: 'rulerAngle' }[button.dataset.rulerMode];
    if (key) button.textContent = t(key);
  });
  document.querySelectorAll('[data-ruler-unit]').forEach((button) => {
    const key = { mm: 'rulerUnitMm', cm: 'rulerUnitCm', m: 'rulerUnitM' }[button.dataset.rulerUnit];
    if (key) button.textContent = t(key);
  });
  dom.btnRulerClear.textContent = t('rulerClear');
  dom.btnRulerClose.setAttribute('aria-label', t('rulerClose'));
  updateRulerUI();
  if (state.rulerMode) {
    if (state.rulerResult) drawRulerResult();
    else if (state.rulerPoints.length) drawRulerPending();
    else if (state.rulerFirstEdge) drawRulerPendingEdge();
  }

  dom.btnLibraryLabel.textContent = t('library');
  dom.btnLibrary.title = t('library');
  dom.btnLibrary.setAttribute('aria-label', t('library'));
  dom.libraryTitle.textContent = t('libraryTitle');
  dom.librarySubtitle.textContent = state.libraryUnlocked ? t('librarySubtitle') : t('libraryLockedSubtitle');
  dom.btnLibraryClose.setAttribute('aria-label', t('libraryClose'));
  dom.btnLibraryLock.textContent = t('libraryLockAction');
  dom.btnLibraryLock.setAttribute('aria-label', t('libraryLockAction'));
  dom.libraryEmptyTitle.textContent = t('libraryEmptyTitle');
  dom.libraryEmptyText.textContent = t('libraryEmptyText');
  dom.btnFacadeLabel.textContent = t('facade');
  dom.btnFacade.title = t('facade');
  dom.btnFacade.setAttribute('aria-label', t('facade'));
  dom.facadeTitle.textContent = t('facadeTitle');
  dom.facadeSubtitle.textContent = t('facadeSubtitle');
  dom.btnFacadeClose.setAttribute('aria-label', t('facadeClose'));
  dom.facadeOffsetTitle.textContent = t('facadeOffsetTitle');
  dom.facadeOffsetText.textContent = t('facadeOffsetText');
  dom.facadeOffsetUnit.textContent = t('facadeOffsetUnit');
  dom.facadeOffsetCancel.textContent = t('facadeOffsetCancel');
  dom.facadeOffsetApply.textContent = t('facadeOffsetApply');
  dom.facadeHeightLabel.textContent = t('facadeWallManualHeightLabel');
  dom.facadeHeightUnit.textContent = t('facadeOffsetUnit');
  dom.btnFacadeHeightApply.textContent = t('facadeWallManualHeightApply');
  setFilebarCollapsed(dom.filebar.classList.contains('collapsed'));
  dom.facadeElementsEyebrow.textContent = t('facadeElementsEyebrow');
  dom.facadeElementsTitle.textContent = t('facadeElementsTitle');
  dom.btnCloseFacadeElements.setAttribute('aria-label', t('facadeCloseElements'));
  dom.btnFacadeSaveLabel.textContent = t('facadeSaveButton');
  dom.btnShowAllFacadeElements.textContent = t('showAll');
  dom.btnShowAllFacadeElements.setAttribute('aria-label', t('showAll'));
  dom.btnCollapseAllFacadeGroups.textContent = t('collapseAll');
  dom.btnCollapseAllFacadeGroups.setAttribute('aria-label', t('collapseAll'));
  dom.btnFacadeSave.title = t('facadeSaveButton');
  dom.btnFacadeSave.setAttribute('aria-label', t('facadeSaveButton'));
  syncFacadeRoughnessControl();
  dom.facadeSaveNameLabel.textContent = t('facadeSaveNameLabel');
  dom.btnFacadeSaveCancel.textContent = t('facadeOffsetCancel');
  dom.facadeChipLabel.textContent = t('facadeElementsTitle');
  dom.facadeColorTitle.textContent = state.facadeColorGroup
    ? t('groupShaderColorTitle')
    : t('facadeColorTitle');
  dom.facadeColorSubtitle.textContent = state.facadeColorGroup
    ? (state.facadeColorGroup.label || t('groupShaderColorTitle'))
    : t('facadeColorSubtitle');
  dom.btnFacadeColorClose.setAttribute('aria-label', t('facadeColorClose'));
  dom.facadeCustomLabel.textContent = t('facadeColorCustom');
  dom.btnFacadeCustomApply.textContent = t('facadeCustomApply');
  dom.facadeCustomColor.setAttribute('aria-label', t('facadeColorCustom'));
  renderFacadeColorOptions();
  if (state.facadeElements.length) renderFacadeElements();
  if (state.facadeSheets.length) renderFacadeSheetPanel(false);
  setFacadePanelOpen(state.facadePanelOpen);
  updateFacadeHud();
  dom.btnSettingsLabel.textContent = t('settings');
  dom.btnSettings.title = t('settings');
  dom.btnSettings.setAttribute('aria-label', t('settings'));
  dom.settingsEyebrow.textContent = 'DAE Studio · Graphics';
  dom.settingsTitle.textContent = t('settingsTitle');
  dom.settingsHdrLabel.textContent = t('settingsHdr');
  dom.settingsHdrHint.textContent = t('settingsHdrHint');
  dom.settingsHdrPresetLabel.textContent = t('settingsHdrPreset');
  dom.settingsHdrUpload.textContent = t('settingsHdrUpload');
  dom.settingsDirectionalLabel.textContent = t('settingsDirectional');
  dom.settingsDirectionalHint.textContent = t('settingsDirectionalHint');
  dom.settingsShadowsLabel.textContent = t('settingsShadows');
  dom.settingsShadowsHint.textContent = t('settingsShadowsHint');
  dom.settingsSsaoLabel.textContent = t('settingsSsao');
  dom.settingsSsaoHint.textContent = t('settingsSsaoHint');
  refreshSettingsUi();
  dom.btnHelpLabel.textContent = t('help');
  dom.btnHelp.title = t('help');
  dom.btnHelp.setAttribute('aria-label', t('help'));
  dom.helpTitle.textContent = t('helpTitle');
  dom.helpSubtitle.textContent = t('helpSubtitle');
  dom.btnHelpClose.setAttribute('aria-label', t('helpClose'));
  dom.btnHelpDone.textContent = t('helpDone');
  renderHelp();
  dom.libraryLockTitle.textContent = t('libraryLockTitle');
  dom.libraryLockText.textContent = t('libraryLockText');
  dom.libraryPassword.placeholder = t('libraryPassword');
  dom.libraryPassword.setAttribute('aria-label', t('libraryPassword'));
  dom.libraryUnlockButton.textContent = t('libraryUnlock');
  dom.libraryRememberLabel.textContent = t('libraryRemember');
  dom.libraryLockError.textContent = t('libraryWrongPassword');

  document.querySelector('.elements-eyebrow').textContent = t('scene');
  document.querySelector('.elements-title-row h2').textContent = t('elements');
  dom.elementsSearch.placeholder = t('search');
  dom.elementsEmpty.textContent = t('none');
  dom.btnShowAllElements.textContent = t('showAll');
  dom.btnCloseElements.setAttribute('aria-label', t('close'));
  dom.elementsGroupNote.textContent = state.modelType === 'dae' ? t('byDae') : t('byMaterial');
  dom.dimensionsLabel.textContent = t('dims');
  dom.trisWord.textContent = t('tris');
  dom.vertsWord.textContent = t('verts');
  dom.meshWord.textContent = countWord(state.meshCount, 'mesh');
  document.getElementById('btnFixMaterials').textContent = t('folder');
  dom.hideSelectedLabel.textContent = t('hide');
  dom.btnClearSelection.setAttribute('aria-label', t('clear'));
  document.querySelector('.load-title').textContent = t('loader');
  document.querySelector('.drop-inner p').textContent = t('drop');
  document.querySelector('.drop-inner span').textContent = t('dropSub');

  updateFileSub();
  for (const group of state.elementGroups) syncGroupShaderUi(group);
  if (dom.elementsSearch.value.trim()) applyElementSearch();
  else updatePanelMeta();
  updateSelectionBar();
  rebuildBeamBadges();
}

// ---- 21-panel-resize.js ----
/* ---------- resizable side panels ---------- */

const PANEL_RESIZE_CONFIGS = [
  {
    panel: dom.elementsPanel,
    handle: dom.elementsPanelResize,
    storageKey: 'daeElementsPanelWidth',
    cssProperty: '--elements-panel-width',
    defaultWidth: 380,
    minWidth: 300,
    edge: 'left',
    viewportGap: 96,
  },
  {
    panel: dom.facadeElementsPanel,
    handle: dom.facadeElementsPanelResize,
    storageKey: 'daeFacadePanelWidth',
    cssProperty: '--facade-panel-width',
    defaultWidth: 420,
    minWidth: 340,
    edge: 'right',
    viewportGap: 24,
  },
];

function panelResizeMaxWidth(config) {
  return Math.max(config.minWidth, window.innerWidth - config.viewportGap);
}

function clampPanelWidth(config, width) {
  const max = panelResizeMaxWidth(config);
  return Math.min(Math.max(Number(width) || config.defaultWidth, config.minWidth), max);
}

function readPanelStoredWidth(config) {
  try {
    const raw = localStorage.getItem(config.storageKey);
    if (raw === null || raw === '') return null;
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0) return null;
    return clampPanelWidth(config, value);
  } catch {
    return null;
  }
}

function applyPanelWidth(config, width, persist = false) {
  const next = clampPanelWidth(config, width);
  config.width = next;
  config.panel.style.setProperty(config.cssProperty, `${next}px`);
  if (config.handle) {
    config.handle.setAttribute('aria-valuenow', String(Math.round(next)));
    config.handle.setAttribute('aria-valuemin', String(config.minWidth));
    config.handle.setAttribute('aria-valuemax', String(Math.round(panelResizeMaxWidth(config))));
  }
  if (persist) {
    try {
      localStorage.setItem(config.storageKey, String(Math.round(next)));
    } catch {}
  }
  return next;
}

function bindPanelResize(config) {
  if (!config.panel || !config.handle) return;
  const { handle, panel } = config;
  applyPanelWidth(config, readPanelStoredWidth(config) ?? config.defaultWidth, false);

  let lastPointerDownAt = 0;
  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const now = performance.now();
    if (now - lastPointerDownAt < 350) {
      lastPointerDownAt = 0;
      event.preventDefault();
      try { localStorage.removeItem(config.storageKey); } catch {}
      applyPanelWidth(config, config.defaultWidth, false);
      return;
    }
    lastPointerDownAt = now;

    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = panel.getBoundingClientRect().width;
    let moved = false;
    handle.classList.add('is-dragging');
    document.body.classList.add('panel-resizing');
    try { handle.setPointerCapture(event.pointerId); } catch {}

    const onMove = (moveEvent) => {
      if (moveEvent.pointerId !== event.pointerId) return;
      const delta = moveEvent.clientX - startX;
      if (Math.abs(delta) > 0.5) moved = true;
      applyPanelWidth(
        config,
        config.edge === 'left' ? startWidth - delta : startWidth + delta,
        false,
      );
    };
    const onEnd = (endEvent) => {
      if (endEvent.pointerId !== event.pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      try { handle.releasePointerCapture(event.pointerId); } catch {}
      handle.classList.remove('is-dragging');
      document.body.classList.remove('panel-resizing');
      if (moved) applyPanelWidth(config, panel.getBoundingClientRect().width, true);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  });

  handle.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 40 : 16;
    let next = null;
    if (event.key === 'ArrowLeft') {
      next = config.width + (config.edge === 'left' ? step : -step);
    } else if (event.key === 'ArrowRight') {
      next = config.width + (config.edge === 'left' ? -step : step);
    } else if (event.key === 'Home') {
      next = config.minWidth;
    } else if (event.key === 'End') {
      next = panelResizeMaxWidth(config);
    }
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    applyPanelWidth(config, next, true);
  });
}

for (const config of PANEL_RESIZE_CONFIGS) bindPanelResize(config);

// ---- 30-model-materials.js ----
function readTextFile(file, onProgress) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress((event.loaded / event.total) * 100);
      }
    };
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error || new Error('Не удалось прочитать файл'));
    reader.onabort = () => reject(new Error('Чтение файла прервано'));
    reader.readAsText(file);
  });
}

function makeMissingTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2;
  const context = canvas.getContext('2d');
  context.fillStyle = '#7c8189';
  context.fillRect(0, 0, 2, 2);
  return canvas.toDataURL('image/png');
}

const MISSING_TEXTURE = makeMissingTexture();

function parsePbrOverrides(mtlText) {
  const overrides = new Map();
  let current = null;
  for (const raw of mtlText.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(\S+)\s+(.+)$/);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const value = match[2].trim();
    if (key === 'newmtl') {
      current = value;
      overrides.set(current, {});
    } else if (current && (key === 'pr' || key === 'pm')) {
      const number = Number.parseFloat(value);
      if (Number.isFinite(number)) {
        overrides.get(current)[key === 'pr' ? 'roughness' : 'metalness'] =
          THREE.MathUtils.clamp(number, 0, 1);
      }
    }
  }
  return overrides;
}

function roughnessFromShininess(shininess = 30) {
  return THREE.MathUtils.clamp(Math.sqrt(2 / (Math.max(1, shininess) + 2)), 0.28, 0.96);
}

function upgradeMaterial(material, overrides, maxAnisotropy) {
  if (!material || !material.isMeshPhongMaterial) {
    if (material) {
      material.side = THREE.DoubleSide;
      if (material.isMeshStandardMaterial) material.envMapIntensity = 0.85;
    }
    return { material, replaced: false };
  }

  const pbr = overrides.get(material.name) || {};
  const standard = new THREE.MeshStandardMaterial({
    name: material.name,
    color: material.color ? material.color.clone() : new THREE.Color(0xffffff),
    map: material.map || null,
    alphaMap: material.alphaMap || null,
    normalMap: material.normalMap || null,
    bumpMap: material.bumpMap || null,
    bumpScale: material.bumpScale ?? 1,
    emissive: material.emissive ? material.emissive.clone() : new THREE.Color(0x000000),
    emissiveMap: material.emissiveMap || null,
    emissiveIntensity: material.emissiveIntensity ?? 1,
    aoMap: material.aoMap || null,
    lightMap: material.lightMap || null,
    transparent: material.transparent,
    opacity: material.opacity,
    alphaTest: material.alphaTest,
    side: THREE.DoubleSide,
    depthWrite: material.depthWrite,
    roughness: pbr.roughness ?? roughnessFromShininess(material.shininess),
    metalness: pbr.metalness ?? 0,
    vertexColors: material.vertexColors,
    envMapIntensity: 0.75,
    wireframe: state.wireframe,
    dithering: true,
  });

  for (const key of ['map', 'alphaMap', 'normalMap', 'bumpMap', 'emissiveMap', 'aoMap', 'lightMap']) {
    const texture = standard[key];
    if (!texture) continue;
    texture.anisotropy = maxAnisotropy;
    if (key === 'map' || key === 'emissiveMap') texture.colorSpace = THREE.SRGBColorSpace;
  }

  if (material.specularMap) material.specularMap.dispose();
  return { material: standard, replaced: true };
}

function prepareMeshes(root) {
  root.traverse((child) => {
    if (!child.isMesh) return;
    const geometry = child.geometry;
    if (!geometry) return;
    if (!geometry.attributes.normal) {
      geometry.computeVertexNormals();
    }
    if (geometry.attributes.normal) {
      geometry.attributes.normal.needsUpdate = true;
    }
  });
}

function applyClay(root) {
  const clay = new THREE.MeshStandardMaterial({
    name: 'Studio clay',
    color: new THREE.Color('#b4b9c5'),
    roughness: 0.48,
    metalness: 0.03,
    side: THREE.DoubleSide,
    envMapIntensity: 0.8,
    wireframe: state.wireframe,
    dithering: true,
  });
  const vertexClay = clay.clone();
  vertexClay.vertexColors = true;
  vertexClay.name = 'Studio clay (vertex colors)';

  const used = new Set();
  root.traverse((child) => {
    if (!child.isMesh) return;
    const hasColors = Boolean(child.geometry?.attributes?.color);
    const material = hasColors ? vertexClay : clay;
    child.material = material;
    used.add(material);
  });

  if (!used.has(vertexClay)) vertexClay.dispose();
  return used;
}

function applyMtlMaterials(root, overrides) {
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const cache = new Map();
  const used = new Set();

  root.traverse((child) => {
    if (!child.isMesh) return;

    const convert = (material) => {
      let cached = cache.get(material);
      if (!cached) {
        const result = upgradeMaterial(material, overrides, maxAnisotropy);
        cached = result.material;
        cache.set(material, cached);
        if (result.replaced) material.dispose();
      }
      used.add(cached);
      return cached;
    };

    child.material = Array.isArray(child.material)
      ? child.material.map(convert)
      : convert(child.material);
  });

  return used;
}

function countStats(root) {
  let triangles = 0;
  let vertices = 0;
  let meshes = 0;

  root.traverse((child) => {
    if (!child.isMesh) return;
    meshes++;
    const geometry = child.geometry;
    if (!geometry) return;
    const position = geometry.attributes.position;
    if (position) vertices += position.count;
    if (geometry.index) triangles += geometry.index.count / 3;
    else if (position) triangles += position.count / 3;
  });

  return { triangles: Math.round(triangles), vertices, meshes };
}

const ELEMENT_COLLATOR = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

// ---- 35-group-shader.js ----
/* ---------- group texture / material overrides ---------- */

const WOOD_PALETTES = {
  oak: { dark: [94, 58, 32], mid: [165, 117, 71], light: [211, 171, 118] },
  pine: { dark: [150, 101, 55], mid: [214, 172, 114], light: [246, 218, 171] },
  walnut: { dark: [42, 25, 17], mid: [96, 59, 37], light: [145, 96, 60] },
  ash: { dark: [152, 134, 112], mid: [207, 194, 173], light: [243, 236, 223] },
};

const GROUP_WOOD_PRESETS = {
  oak: {
    kind: 'pbr',
    maps: {
      diffuse: 'assets/textures/wood-pbr/oak/diffuse.jpg',
      normal: 'assets/textures/wood-pbr/oak/normal.jpg',
      roughness: 'assets/textures/wood-pbr/oak/roughness.jpg',
    },
    roughness: 0.9,
    labelKey: 'groupShaderOak',
  },
  pine: {
    kind: 'pbr',
    maps: {
      diffuse: 'assets/textures/wood-pbr/pine/diffuse.jpg',
      normal: 'assets/textures/wood-pbr/pine/normal.jpg',
      roughness: 'assets/textures/wood-pbr/pine/roughness.jpg',
    },
    roughness: 0.85,
    labelKey: 'groupShaderPine',
  },
  dark: {
    kind: 'pbr',
    maps: {
      diffuse: 'assets/textures/wood-pbr/dark/diffuse.jpg',
      normal: 'assets/textures/wood-pbr/dark/normal.jpg',
      roughness: 'assets/textures/wood-pbr/dark/roughness.jpg',
    },
    roughness: 0.9,
    labelKey: 'groupShaderDark',
  },
  weathered: {
    kind: 'pbr',
    maps: {
      diffuse: 'assets/textures/wood-pbr/weathered/diffuse.jpg',
      normal: 'assets/textures/wood-pbr/weathered/normal.jpg',
      roughness: 'assets/textures/wood-pbr/weathered/roughness.jpg',
    },
    roughness: 0.95,
    labelKey: 'groupShaderWeathered',
  },
  'proc-oak': {
    kind: 'procedural',
    palette: 'oak',
    roughness: 0.58,
    labelKey: 'groupShaderProcOak',
  },
  'proc-pine': {
    kind: 'procedural',
    palette: 'pine',
    roughness: 0.62,
    labelKey: 'groupShaderProcPine',
  },
  'proc-walnut': {
    kind: 'procedural',
    palette: 'walnut',
    roughness: 0.52,
    labelKey: 'groupShaderProcWalnut',
  },
  'proc-ash': {
    kind: 'procedural',
    palette: 'ash',
    roughness: 0.6,
    labelKey: 'groupShaderProcAsh',
  },
  color: {
    kind: 'color',
    roughness: 0.58,
    labelKey: 'groupShaderColorOption',
  },
};

const GROUP_COLOR_DEFAULT = '#b08968';

function defaultGroupShaderState() {
  return {
    preset: 'original',
    scale: 1,
    contrast: 0.65,
    seed: 3,
    roughness: null,
    color: GROUP_COLOR_DEFAULT,
    imperfection: 0,
  };
}

let meshBaseMaterials = new WeakMap();

function resetMeshBaseMaterials() {
  meshBaseMaterials = new WeakMap();
}

function rememberMeshBaseMaterials(root) {
  root.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    meshBaseMaterials.set(
      child,
      Array.isArray(child.material) ? child.material.slice() : child.material,
    );
  });
}

function baseMaterialForMesh(mesh) {
  let base = meshBaseMaterials.get(mesh);
  if (!base) {
    base = Array.isArray(mesh.material) ? mesh.material.slice() : mesh.material;
    if (base) meshBaseMaterials.set(mesh, base);
  }
  return base;
}

function configureExternalTexture(texture, colorSpace = THREE.NoColorSpace) {
  texture.colorSpace = colorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = Math.max(1, renderer?.capabilities?.getMaxAnisotropy?.() || 1);
}

const groupWoodTextureLoader = new THREE.TextureLoader();
const pbrWoodTextures = new Map();

function loadPbrWoodTexture(presetId, mapName, url) {
  const key = `${presetId}:${mapName}`;
  if (pbrWoodTextures.has(key)) return pbrWoodTextures.get(key);
  const texture = groupWoodTextureLoader.load(url);
  texture.name = `Group PBR ${key}`;
  configureExternalTexture(
    texture,
    mapName === 'diffuse' ? THREE.SRGBColorSpace : THREE.NoColorSpace,
  );
  pbrWoodTextures.set(key, texture);
  return texture;
}

for (const [id, preset] of Object.entries(GROUP_WOOD_PRESETS)) {
  if (preset.kind !== 'pbr') continue;
  for (const [mapName, url] of Object.entries(preset.maps)) {
    loadPbrWoodTexture(id, mapName, url);
  }
}

function woodNoiseHash(x, y, seed) {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return value - Math.floor(value);
}

function proceduralWoodRgb(palette, u, v, contrast, seed, size) {
  const TAU = Math.PI * 2;
  const s = seed * 1.618;
  const wave = (fx, fy, phase) => Math.sin(TAU * (fx * u + fy * v) + phase);
  const warp = 0.14 * wave(1, 1, s)
    + 0.09 * wave(2, -1, s * 1.7)
    + 0.05 * wave(3, 2, s * 2.3)
    + 0.025 * wave(5, 3, s * 3.1);
  const ringPhase = TAU * (5 * u) + warp * TAU * 4.2 + 0.5 * wave(0, 2, s * 0.9);
  const ring = 0.5 + 0.5 * Math.sin(ringPhase + 0.5 * s);
  const late = Math.pow(ring, 3);
  const fibers = 0.5 + 0.5 * Math.sin(
    TAU * (29 * u) + warp * TAU * 18 + 0.8 * wave(1, 3, s),
  );
  const pores = 0.5 + 0.5 * Math.sin(TAU * (73 * u + 5 * v) + s);
  const broad = 0.5 + 0.5 * Math.sin(TAU * u + wave(0, 1, s * 0.4) + s);
  const grainNoise = woodNoiseHash(
    Math.floor(u * size),
    Math.floor(v * size),
    seed,
  ) - 0.5;
  let t = 0.54
    + (broad - 0.5) * 0.24
    - late * (0.16 + contrast * 0.28)
    + (fibers - 0.5) * (0.07 + contrast * 0.09)
    + (pores - 0.5) * 0.03
    + grainNoise * 0.045;
  t = THREE.MathUtils.clamp(t, 0, 1);
  const from = t < 0.5 ? palette.dark : palette.mid;
  const to = t < 0.5 ? palette.mid : palette.light;
  const k = t < 0.5 ? t * 2 : (t - 0.5) * 2;
  return [
    Math.round(from[0] + (to[0] - from[0]) * k),
    Math.round(from[1] + (to[1] - from[1]) * k),
    Math.round(from[2] + (to[2] - from[2]) * k),
  ];
}

function createProceduralWoodCanvas(paletteId, style) {
  const palette = WOOD_PALETTES[paletteId] || WOOD_PALETTES.oak;
  const size = 512;
  const contrast = THREE.MathUtils.clamp(
    Number.isFinite(Number(style.contrast)) ? Number(style.contrast) : 0.65,
    0,
    1,
  );
  const seed = Number.isFinite(Number(style.seed)) ? Number(style.seed) : 3;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  const data = image.data;
  let cursor = 0;
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const rgb = proceduralWoodRgb(palette, x / size, v, contrast, seed, size);
      data[cursor] = rgb[0];
      data[cursor + 1] = rgb[1];
      data[cursor + 2] = rgb[2];
      data[cursor + 3] = 255;
      cursor += 4;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

function solidColorPreviewUrl(color) {
  const value = /^#[0-9a-f]{6}$/i.test(color || '') ? color : GROUP_COLOR_DEFAULT;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="54" height="36"><rect width="54" height="36" fill="${value}"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function createGroupTextureSet(presetId, preset, style) {
  const scale = THREE.MathUtils.clamp(
    Number.isFinite(Number(style.scale)) ? Number(style.scale) : 1,
    0.25,
    4,
  );
  if (preset.kind === 'pbr') {
    const textures = [];
    const cloneMap = (mapName) => {
      const source = pbrWoodTextures.get(`${presetId}:${mapName}`);
      if (!source) return null;
      const texture = source.clone();
      texture.name = `Group PBR ${presetId}:${mapName}`;
      configureExternalTexture(
        texture,
        mapName === 'diffuse' ? THREE.SRGBColorSpace : THREE.NoColorSpace,
      );
      texture.repeat.set(scale, scale);
      texture.needsUpdate = true;
      textures.push(texture);
      return texture;
    };
    const map = cloneMap('diffuse');
    const normalMap = cloneMap('normal');
    const roughnessMap = cloneMap('roughness');
    if (!map) return null;
    return {
      map,
      normalMap,
      roughnessMap,
      textures,
      previewUrl: preset.maps.diffuse,
    };
  }
  if (preset.kind === 'procedural') {
    const canvas = createProceduralWoodCanvas(preset.palette, style);
    const texture = new THREE.CanvasTexture(canvas);
    texture.name = `Group wood ${presetId}`;
    configureExternalTexture(texture, THREE.SRGBColorSpace);
    texture.repeat.set(scale, scale);
    texture.needsUpdate = true;
    return {
      map: texture,
      normalMap: null,
      roughnessMap: null,
      textures: [texture],
      previewUrl: canvas.toDataURL('image/jpeg', 0.78),
    };
  }
  return null;
}

function ensureGroupMeshUv(mesh) {
  const geometry = mesh?.geometry;
  const position = geometry?.attributes?.position;
  if (!position || geometry.attributes.uv) return;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box || box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3());
  const axes = ['x', 'y', 'z'].sort((a, b) => size[b] - size[a]);
  let uAxis = axes[0];
  let vAxis = axes[1];
  if (axes[2] === 'y') {
    vAxis = axes[0];
    uAxis = axes[1];
  } else if (axes[0] === 'y') {
    uAxis = axes[1];
    vAxis = 'y';
  } else if (axes[1] === 'y') {
    uAxis = axes[0];
    vAxis = 'y';
  }
  const component = (index, axis) => (
    axis === 'x' ? position.getX(index)
      : axis === 'y' ? position.getY(index)
        : position.getZ(index)
  );
  const spanU = Math.max(size[uAxis], 1e-6);
  const spanV = Math.max(size[vAxis], 1e-6);
  const tilesU = Math.max(1, spanU / 2);
  const tilesV = Math.max(1, spanV / 2);
  const uv = new Float32Array(position.count * 2);
  for (let index = 0; index < position.count; index += 1) {
    const u = ((component(index, uAxis) - box.min[uAxis]) / spanU) * tilesU;
    const v = ((component(index, vAxis) - box.min[vAxis]) / spanV) * tilesV;
    uv[index * 2] = u;
    uv[index * 2 + 1] = v;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function applyGroupImperfectionShader(material, amount) {
  const strength = THREE.MathUtils.clamp(Number(amount) || 0, 0, 1);
  if (!(strength > 0.001)) return;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uImperfection = { value: strength };
    shader.vertexShader = `varying vec3 vGroupImperfectionPos;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vGroupImperfectionPos = position;',
    );
    let fragment = shader.fragmentShader;
    fragment = `uniform float uImperfection;
varying vec3 vGroupImperfectionPos;
float giHash(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123);
}
float giNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = giHash(i);
  float n100 = giHash(i + vec3(1.0, 0.0, 0.0));
  float n010 = giHash(i + vec3(0.0, 1.0, 0.0));
  float n110 = giHash(i + vec3(1.0, 1.0, 0.0));
  float n001 = giHash(i + vec3(0.0, 0.0, 1.0));
  float n101 = giHash(i + vec3(1.0, 0.0, 1.0));
  float n011 = giHash(i + vec3(0.0, 1.0, 1.0));
  float n111 = giHash(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
}
${fragment}`;
    fragment = fragment.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  float giStrength = clamp(uImperfection, 0.0, 1.0);
  float giBroad = giNoise(vGroupImperfectionPos * 6.0);
  float giFine = giNoise(vGroupImperfectionPos * 27.0 + 3.7);
  float giScratches = smoothstep(0.74, 0.94, giNoise(vec3(
    vGroupImperfectionPos.x * 38.0,
    vGroupImperfectionPos.y * 5.0,
    vGroupImperfectionPos.z * 38.0
  ) + 7.1));
  float giStain = smoothstep(0.58, 0.9, giNoise(vGroupImperfectionPos * 2.7 + 5.3));
  float giWear = clamp(giBroad * 0.55 + giFine * 0.25 + giScratches * 0.45, 0.0, 1.0);
  vec3 giTone = mix(vec3(0.68, 0.6, 0.5), vec3(1.1, 1.05, 0.98), giBroad);
  diffuseColor.rgb *= mix(vec3(1.0), giTone, giStrength * 0.55);
  diffuseColor.rgb *= mix(1.0, 0.78, giStain * giStrength);
  diffuseColor.rgb += vec3(0.14, 0.12, 0.1) * giScratches * giStrength;`,
    );
    fragment = fragment.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor + (giWear - 0.45) * 0.5 * giStrength, 0.04, 1.0);`,
    );
    shader.fragmentShader = fragment;
  };
  material.customProgramCacheKey = () => 'group-imperfection-v1';
  material.needsUpdate = true;
}

function buildGroupTextureMaterial(base, presetId, preset, maps, style, roughness) {
  const material = base.clone();
  material.name = `${base.name || 'Material'} · ${presetId}`;
  for (const key of [
    'map',
    'normalMap',
    'bumpMap',
    'roughnessMap',
    'metalnessMap',
    'aoMap',
    'lightMap',
    'emissiveMap',
    'alphaMap',
  ]) {
    if (key in material) material[key] = null;
  }
  if (preset.kind === 'color') {
    if (material.color) material.color.set(style.color || GROUP_COLOR_DEFAULT);
  } else {
    if (material.color) material.color.set(0xffffff);
    material.map = maps?.map || null;
    if (preset.kind === 'pbr') {
      material.normalMap = maps?.normalMap || null;
      if (material.normalScale) material.normalScale.set(1, 1);
      material.roughnessMap = maps?.roughnessMap || null;
    }
  }
  if ('roughness' in material) material.roughness = roughness;
  if ('metalness' in material) material.metalness = 0;
  if ('envMapIntensity' in material) material.envMapIntensity = 0.86;
  if ('vertexColors' in material) material.vertexColors = false;
  if ('transparent' in material) {
    material.transparent = false;
    material.opacity = 1;
  }
  if ('alphaTest' in material) material.alphaTest = 0;
  if (preset.kind !== 'pbr' && 'normalScale' in material && material.normalScale?.set) {
    material.normalScale.set(1, 1);
  }
  material.wireframe = state.wireframe;
  material.userData.groupShaderOwned = true;
  material.userData.groupShaderBase = base;
  material.userData.groupShaderPreset = presetId;
  applyGroupImperfectionShader(material, style.imperfection);
  material.needsUpdate = true;
  return material;
}

function disposeGroupShaderResources(group) {
  if (!group) return;
  for (const material of group.shaderMaterials || []) {
    state.materials?.delete?.(material);
    material?.dispose?.();
  }
  for (const texture of group.shaderTextures || []) {
    texture?.dispose?.();
  }
  group.shaderMaterials = [];
  group.shaderTextures = [];
  group.shaderPreviewUrl = null;
}

function disposeAllGroupShaderResources() {
  for (const group of state.elementGroups || []) {
    disposeGroupShaderResources(group);
  }
}

function rebuildModelBatchesForMaterials() {
  if (typeof resetBatchedModel !== 'function' || typeof buildBatchedModel !== 'function') return;
  resetBatchedModel();
  try {
    buildBatchedModel();
  } catch (error) {
    console.warn('Batching failed; using standard rendering.', error);
    resetBatchedModel();
  }
  for (const element of state.elements) {
    if (element.object.visible !== false) continue;
    for (const ref of element.batchRefs || []) {
      ref.batch.setVisibleAt(ref.instanceId, false);
    }
  }
  if (typeof applyModelShadowFlags === 'function') applyModelShadowFlags(modelHolder);
  if (typeof shadowsActive === 'function') {
    const active = shadowsActive();
    for (const batch of state.batches || []) {
      batch.castShadow = active;
      batch.receiveShadow = active;
    }
  }
  if (typeof refreshShadowDecorations === 'function') refreshShadowDecorations();
}

function resetGroupElementsToBase(group) {
  for (const element of group.elements) {
    element.object.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      const base = baseMaterialForMesh(child);
      if (!base) return;
      child.material = Array.isArray(base) ? base.slice() : base;
    });
  }
}

function applyGroupShader(group, options = {}) {
  if (!group) return;
  const style = group.shader || defaultGroupShaderState();
  const presetId = GROUP_WOOD_PRESETS[style.preset] ? style.preset : 'original';
  const preset = presetId === 'original' ? null : GROUP_WOOD_PRESETS[presetId];

  resetGroupElementsToBase(group);
  disposeGroupShaderResources(group);

  if (preset) {
    const maps = preset.kind === 'color' ? null : createGroupTextureSet(presetId, preset, style);
    if (preset.kind === 'color' || maps) {
      if (preset.kind === 'color') {
        group.shaderPreviewUrl = solidColorPreviewUrl(style.color);
      } else {
        group.shaderTextures = maps.textures;
        group.shaderPreviewUrl = maps.previewUrl;
      }
      const roughness = Number.isFinite(Number(style.roughness))
        ? THREE.MathUtils.clamp(Number(style.roughness), 0, 1)
        : (preset.roughness ?? 0.58);
      const cache = new Map();
      const owned = [];
      const derivedFor = (base) => {
        if (!base) return base;
        if (cache.has(base)) return cache.get(base);
        const derived = buildGroupTextureMaterial(base, presetId, preset, maps, style, roughness);
        cache.set(base, derived);
        owned.push(derived);
        state.materials?.add?.(derived);
        return derived;
      };

      for (const element of group.elements) {
        element.object.traverse((child) => {
          if (!child.isMesh || !child.material) return;
          const base = baseMaterialForMesh(child);
          if (!base) return;
          if (preset.kind !== 'color') ensureGroupMeshUv(child);
          child.material = Array.isArray(base) ? base.map(derivedFor) : derivedFor(base);
        });
      }
      group.shaderMaterials = owned;
    }
  }

  if (options.rebuild !== false) rebuildModelBatchesForMaterials();
  syncGroupShaderUi(group);
}

function setGroupShaderPreset(group, presetId) {
  if (!group) return;
  const nextId = GROUP_WOOD_PRESETS[presetId] ? presetId : 'original';
  const previous = group.shader || defaultGroupShaderState();
  const preset = GROUP_WOOD_PRESETS[nextId];
  const keepRoughness = nextId !== 'original'
    && previous.preset !== 'original'
    && Number.isFinite(Number(previous.roughness));
  group.shader = {
    preset: nextId,
    scale: Number.isFinite(Number(previous.scale)) ? previous.scale : 1,
    contrast: Number.isFinite(Number(previous.contrast)) ? previous.contrast : 0.65,
    seed: Number.isFinite(Number(previous.seed)) ? previous.seed : 3,
    roughness: nextId === 'original'
      ? null
      : (keepRoughness ? Number(previous.roughness) : (preset.roughness ?? 0.58)),
    color: /^#[0-9a-f]{6}$/i.test(previous.color || '') ? previous.color : GROUP_COLOR_DEFAULT,
    imperfection: Number.isFinite(Number(previous.imperfection))
      ? THREE.MathUtils.clamp(Number(previous.imperfection), 0, 1)
      : 0,
  };
  applyGroupShader(group);
}

function setGroupShaderScale(group, value) {
  if (!group) return;
  const current = group.shader || defaultGroupShaderState();
  const preset = GROUP_WOOD_PRESETS[current.preset];
  if (!preset || (preset.kind !== 'pbr' && preset.kind !== 'procedural')) return;
  const scale = Number(value);
  if (!Number.isFinite(scale)) return;
  group.shader = {
    ...current,
    scale: THREE.MathUtils.clamp(scale, 0.25, 4),
  };
  applyGroupShader(group);
}

function setGroupShaderContrast(group, value) {
  if (!group) return;
  const current = group.shader || defaultGroupShaderState();
  const preset = GROUP_WOOD_PRESETS[current.preset];
  if (!preset || preset.kind !== 'procedural') return;
  const contrast = Number(value);
  if (!Number.isFinite(contrast)) return;
  group.shader = {
    ...current,
    contrast: THREE.MathUtils.clamp(contrast, 0, 1),
  };
  applyGroupShader(group);
}

function setGroupShaderRoughness(group, value) {
  if (!group) return;
  const current = group.shader || defaultGroupShaderState();
  if (current.preset === 'original') return;
  const roughness = Number(value);
  if (!Number.isFinite(roughness)) return;
  group.shader = {
    ...current,
    roughness: THREE.MathUtils.clamp(roughness, 0, 1),
  };
  applyGroupShader(group);
}

function setGroupShaderColor(group, color) {
  if (!group) return;
  if (!/^#[0-9a-f]{6}$/i.test(color || '')) return;
  const current = group.shader || defaultGroupShaderState();
  if (current.preset === 'original') return;
  group.shader = { ...current, color: color.toLowerCase() };
  applyGroupShader(group);
}

function setGroupShaderImperfection(group, value) {
  if (!group) return;
  const current = group.shader || defaultGroupShaderState();
  if (current.preset === 'original') return;
  const imperfection = Number(value);
  if (!Number.isFinite(imperfection)) return;
  group.shader = {
    ...current,
    imperfection: THREE.MathUtils.clamp(imperfection, 0, 1),
  };
  applyGroupShader(group);
}

function reseedGroupShader(group) {
  if (!group) return;
  const current = group.shader || defaultGroupShaderState();
  const preset = GROUP_WOOD_PRESETS[current.preset];
  if (!preset || preset.kind !== 'procedural') return;
  const seed = Number.isFinite(Number(current.seed)) ? Math.floor(Number(current.seed)) : 3;
  group.shader = {
    ...current,
    seed: (seed % 24) + 1,
  };
  applyGroupShader(group);
}

function resetGroupShader(group) {
  if (!group) return;
  group.shader = defaultGroupShaderState();
  applyGroupShader(group);
}

function syncGroupShaderUi(group) {
  if (!group?.shaderPanel) return;
  const style = group.shader || defaultGroupShaderState();
  const presetId = GROUP_WOOD_PRESETS[style.preset] ? style.preset : 'original';
  const preset = presetId === 'original' ? null : GROUP_WOOD_PRESETS[presetId];
  const kind = preset?.kind || null;
  const isProcedural = kind === 'procedural';
  const isColor = kind === 'color';
  const isTexture = kind === 'pbr' || kind === 'procedural';
  const isOverride = Boolean(preset);

  if (group.shaderSelect) group.shaderSelect.value = presetId;
  if (group.shaderPreviewWrap) group.shaderPreviewWrap.hidden = !isOverride;
  if (group.shaderPreview && isOverride) {
    const url = group.shaderPreviewUrl || preset.maps?.diffuse || '';
    if (url && group.shaderPreview.getAttribute('src') !== url) {
      group.shaderPreview.src = url;
    }
  }
  if (group.shaderPreviewName) {
    if (!preset) group.shaderPreviewName.textContent = '';
    else if (isColor) group.shaderPreviewName.textContent = `${t('groupShaderColor')} ${style.color || GROUP_COLOR_DEFAULT}`;
    else group.shaderPreviewName.textContent = t(preset.labelKey);
  }

  const colorValue = /^#[0-9a-f]{6}$/i.test(style.color || '')
    ? style.color
    : GROUP_COLOR_DEFAULT;
  if (group.shaderColorRow) group.shaderColorRow.hidden = !isColor;
  if (group.shaderColorButton) group.shaderColorButton.disabled = !isColor;
  if (group.shaderColorDot) group.shaderColorDot.style.background = colorValue;
  if (group.shaderColorName) {
    group.shaderColorName.textContent = typeof facadeColorLabel === 'function'
      ? facadeColorLabel(colorValue)
      : colorValue;
  }

  const scale = THREE.MathUtils.clamp(
    Number.isFinite(Number(style.scale)) ? Number(style.scale) : 1,
    0.25,
    4,
  );
  if (group.shaderScaleRow) group.shaderScaleRow.hidden = !isTexture;
  if (group.shaderScale) {
    group.shaderScale.value = String(scale);
    group.shaderScale.disabled = !isTexture;
  }
  if (group.shaderScaleValue) group.shaderScaleValue.textContent = scale.toFixed(2);

  const contrast = THREE.MathUtils.clamp(
    Number.isFinite(Number(style.contrast)) ? Number(style.contrast) : 0.65,
    0,
    1,
  );
  if (group.shaderContrastRow) group.shaderContrastRow.hidden = !isProcedural;
  if (group.shaderContrast) {
    group.shaderContrast.value = String(contrast);
    group.shaderContrast.disabled = !isProcedural;
  }
  if (group.shaderContrastValue) group.shaderContrastValue.textContent = contrast.toFixed(2);

  const roughness = Number.isFinite(Number(style.roughness))
    ? Number(style.roughness)
    : (preset?.roughness ?? 0.58);
  if (group.shaderRoughnessRow) group.shaderRoughnessRow.hidden = !isOverride;
  if (group.shaderRoughness) {
    group.shaderRoughness.value = String(roughness);
    group.shaderRoughness.disabled = !isOverride;
  }
  if (group.shaderRoughnessValue) {
    group.shaderRoughnessValue.textContent = isOverride ? roughness.toFixed(2) : '—';
  }

  const imperfection = isOverride
    ? THREE.MathUtils.clamp(Number(style.imperfection) || 0, 0, 1)
    : 0;
  if (group.shaderImperfectionRow) group.shaderImperfectionRow.hidden = !isOverride;
  if (group.shaderImperfection) {
    group.shaderImperfection.value = String(imperfection);
    group.shaderImperfection.disabled = !isOverride;
  }
  if (group.shaderImperfectionValue) {
    group.shaderImperfectionValue.textContent = isOverride ? imperfection.toFixed(2) : '—';
  }

  if (group.shaderReseed) group.shaderReseed.hidden = !isProcedural;
  if (group.shaderButton) {
    group.shaderButton.textContent = t('groupShader');
    group.shaderButton.classList.toggle('is-active', isOverride);
    group.shaderButton.title = `${t('groupShaderHint')}: ${group.label}`;
    group.shaderButton.setAttribute('aria-label', `${t('groupShaderHint')}: ${group.label}`);
  }
  group.shaderPanel.querySelectorAll('[data-shader-label]').forEach((node) => {
    node.textContent = t(node.dataset.shaderLabel);
  });
  group.shaderPanel.querySelectorAll('option[data-shader-option]').forEach((node) => {
    node.textContent = t(node.dataset.shaderOption);
  });
  group.shaderPanel.querySelectorAll('optgroup[data-shader-optgroup]').forEach((node) => {
    node.label = t(node.dataset.shaderOptgroup);
  });
}

function syncGroupShaderPanel(group) {
  if (!group?.shaderPanel) return;
  group.shaderPanel.hidden = !group.shaderOpen;
  if (group.shaderButton) {
    group.shaderButton.setAttribute('aria-expanded', String(Boolean(group.shaderOpen)));
  }
}

function createGroupShaderRow(labelKey, control, output = null) {
  const row = document.createElement('label');
  row.className = 'group-shader-row';
  const label = document.createElement('span');
  label.dataset.shaderLabel = labelKey;
  label.textContent = t(labelKey);
  row.append(label, control);
  if (output) row.append(output);
  return row;
}

function createGroupShaderPanel(group) {
  const panel = document.createElement('div');
  panel.className = 'group-shader-panel';
  panel.hidden = true;

  const previewWrap = document.createElement('div');
  previewWrap.className = 'group-shader-preview-wrap';
  const preview = document.createElement('img');
  preview.className = 'group-shader-preview';
  preview.alt = '';
  const previewName = document.createElement('span');
  previewName.className = 'group-shader-preview-name';
  previewWrap.append(preview, previewName);

  const select = document.createElement('select');
  select.className = 'group-shader-select';
  select.setAttribute('aria-label', t('groupShaderTexture'));

  const originalOption = document.createElement('option');
  originalOption.value = 'original';
  originalOption.dataset.shaderOption = 'groupShaderOriginal';
  originalOption.textContent = t('groupShaderOriginal');
  select.append(originalOption);

  const addGroup = (optgroupKey, ids) => {
    const groupEl = document.createElement('optgroup');
    groupEl.dataset.shaderOptgroup = optgroupKey;
    groupEl.label = t(optgroupKey);
    for (const id of ids) {
      const preset = GROUP_WOOD_PRESETS[id];
      const option = document.createElement('option');
      option.value = id;
      option.dataset.shaderOption = preset.labelKey;
      option.textContent = t(preset.labelKey);
      groupEl.append(option);
    }
    select.append(groupEl);
  };
  addGroup('groupShaderReadyGroup', ['oak', 'pine', 'dark', 'weathered']);
  addGroup('groupShaderProceduralGroup', ['proc-oak', 'proc-pine', 'proc-walnut', 'proc-ash']);
  const colorOption = document.createElement('option');
  colorOption.value = 'color';
  colorOption.dataset.shaderOption = 'groupShaderColorOption';
  colorOption.textContent = t('groupShaderColorOption');
  select.append(colorOption);
  select.addEventListener('change', () => setGroupShaderPreset(group, select.value));
  const textureRow = createGroupShaderRow('groupShaderTexture', select);

  const colorButton = document.createElement('button');
  colorButton.type = 'button';
  colorButton.className = 'group-shader-color-btn';
  const colorDot = document.createElement('span');
  colorDot.className = 'group-shader-color-dot';
  const colorName = document.createElement('span');
  colorName.className = 'group-shader-color-name';
  colorButton.append(colorDot, colorName);
  colorButton.addEventListener('click', (event) => {
    event.stopPropagation();
    setFacadeColorOpen(true, null, null, group);
  });
  const colorRow = createGroupShaderRow('groupShaderColor', colorButton);

  const scale = document.createElement('input');
  scale.type = 'range';
  scale.className = 'group-shader-scale';
  scale.min = '0.25';
  scale.max = '4';
  scale.step = '0.05';
  scale.value = '1';
  const scaleValue = document.createElement('output');
  scaleValue.className = 'group-shader-value';
  scaleValue.textContent = '1.00';
  scale.addEventListener('input', () => {
    scaleValue.textContent = Number(scale.value).toFixed(2);
  });
  scale.addEventListener('change', () => setGroupShaderScale(group, scale.value));
  const scaleRow = createGroupShaderRow('groupShaderScale', scale, scaleValue);

  const contrast = document.createElement('input');
  contrast.type = 'range';
  contrast.className = 'group-shader-contrast';
  contrast.min = '0';
  contrast.max = '1';
  contrast.step = '0.01';
  contrast.value = '0.65';
  const contrastValue = document.createElement('output');
  contrastValue.className = 'group-shader-value';
  contrastValue.textContent = '0.65';
  contrast.addEventListener('input', () => {
    contrastValue.textContent = Number(contrast.value).toFixed(2);
  });
  contrast.addEventListener('change', () => setGroupShaderContrast(group, contrast.value));
  const contrastRow = createGroupShaderRow('groupShaderContrast', contrast, contrastValue);

  const roughness = document.createElement('input');
  roughness.type = 'range';
  roughness.className = 'group-shader-roughness';
  roughness.min = '0';
  roughness.max = '1';
  roughness.step = '0.01';
  roughness.value = '0.58';
  const roughnessValue = document.createElement('output');
  roughnessValue.className = 'group-shader-value';
  roughnessValue.textContent = '—';
  roughness.addEventListener('input', () => {
    if (roughnessValue) roughnessValue.textContent = Number(roughness.value).toFixed(2);
  });
  roughness.addEventListener('change', () => setGroupShaderRoughness(group, roughness.value));
  const roughnessRow = createGroupShaderRow('groupShaderRoughness', roughness, roughnessValue);

  const imperfection = document.createElement('input');
  imperfection.type = 'range';
  imperfection.className = 'group-shader-imperfection';
  imperfection.min = '0';
  imperfection.max = '1';
  imperfection.step = '0.01';
  imperfection.value = '0';
  const imperfectionValue = document.createElement('output');
  imperfectionValue.className = 'group-shader-value';
  imperfectionValue.textContent = '—';
  imperfection.addEventListener('input', () => {
    imperfectionValue.textContent = Number(imperfection.value).toFixed(2);
  });
  imperfection.addEventListener('change', () => {
    setGroupShaderImperfection(group, imperfection.value);
  });
  const imperfectionRow = createGroupShaderRow(
    'groupShaderImperfection',
    imperfection,
    imperfectionValue,
  );

  const actions = document.createElement('div');
  actions.className = 'group-shader-actions';
  const reseed = document.createElement('button');
  reseed.type = 'button';
  reseed.className = 'group-shader-action';
  reseed.dataset.shaderLabel = 'groupShaderReseed';
  reseed.textContent = t('groupShaderReseed');
  reseed.addEventListener('click', () => reseedGroupShader(group));
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'group-shader-action';
  reset.dataset.shaderLabel = 'groupShaderReset';
  reset.textContent = t('groupShaderReset');
  reset.addEventListener('click', () => resetGroupShader(group));
  actions.append(reseed, reset);

  panel.append(
    previewWrap,
    textureRow,
    colorRow,
    scaleRow,
    contrastRow,
    roughnessRow,
    imperfectionRow,
    actions,
  );

  group.shaderPanel = panel;
  group.shaderSelect = select;
  group.shaderPreviewWrap = previewWrap;
  group.shaderPreview = preview;
  group.shaderPreviewName = previewName;
  group.shaderColorRow = colorRow;
  group.shaderColorButton = colorButton;
  group.shaderColorDot = colorDot;
  group.shaderColorName = colorName;
  group.shaderScaleRow = scaleRow;
  group.shaderScale = scale;
  group.shaderScaleValue = scaleValue;
  group.shaderContrastRow = contrastRow;
  group.shaderContrast = contrast;
  group.shaderContrastValue = contrastValue;
  group.shaderRoughnessRow = roughnessRow;
  group.shaderRoughness = roughness;
  group.shaderRoughnessValue = roughnessValue;
  group.shaderImperfectionRow = imperfectionRow;
  group.shaderImperfection = imperfection;
  group.shaderImperfectionValue = imperfectionValue;
  group.shaderReseed = reseed;
  group.shader = defaultGroupShaderState();
  group.shaderOpen = false;
  group.shaderMaterials = [];
  group.shaderTextures = [];
  return panel;
}

// ---- 40-elements-history.js ----
function elementMaterialNames(object) {
  const names = new Set();
  object.traverse((child) => {
    if (!child.material) return;
    const list = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of list) {
      if (!material) continue;
      const name = String(material.name || '').trim();
      names.add(name || 'Без материала');
    }
  });
  return Array.from(names);
}

function elementTriangles(object) {
  let triangles = 0;
  object.traverse((child) => {
    if (!child.isMesh || !child.geometry) return;
    const geometry = child.geometry;
    if (geometry.index) triangles += geometry.index.count / 3;
    else if (geometry.attributes.position) triangles += geometry.attributes.position.count / 3;
  });
  return Math.round(triangles);
}

function makeEyeControl() {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'eye-btn';

  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NAMESPACE, 'use');
  use.setAttribute('href', '#i-eye');
  svg.append(use);
  button.append(svg);

  return { button, use };
}

function makeFocusControl() {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'eye-btn focus-btn';

  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NAMESPACE, 'use');
  use.setAttribute('href', '#i-focus');
  svg.append(use);
  button.append(svg);

  return button;
}

function updateElementRow(element) {
  const visible = element.object.visible;
  element.row.classList.toggle('is-hidden', !visible);
  element.eye.classList.toggle('is-hidden', !visible);
  element.eyeUse.setAttribute('href', visible ? '#i-eye' : '#i-eye-off');
  element.eye.setAttribute('aria-pressed', String(visible));
  element.eye.setAttribute('aria-label', `${visible ? 'Скрыть' : 'Показать'} элемент ${element.displayName || element.name}`);
}

function setElementVisible(element, visible) {
  element.object.visible = visible;
  if (element.batchRefs) {
    for (const ref of element.batchRefs) {
      ref.batch.setVisibleAt(ref.instanceId, visible);
    }
  }
  updateElementRow(element);
  if (!visible && isElementSelected(element)) {
    state.selectedElements = state.selectedElements.filter((item) => item !== element);
    element.row.classList.remove('is-selected');
    updateSelectionBar();
    if (!state.selectedElements.length) clearSelectionOutline();
    rebuildBeamBadges();
  }
}

function syncGroupState(group) {
  const total = group.elements.length;
  let visible = 0;
  for (const element of group.elements) {
    if (element.object.visible) visible++;
  }

  const stateName = visible === 0 ? 'hidden' : visible === total ? 'visible' : 'mixed';
  group.el.classList.toggle('all-hidden', stateName === 'hidden');
  group.countEl.textContent = visible === total ? String(total) : `${visible}/${total}`;
  group.eye.classList.toggle('is-hidden', stateName === 'hidden');
  group.eye.classList.toggle('mixed', stateName === 'mixed');
  group.eyeUse.setAttribute(
    'href',
    stateName === 'hidden' ? '#i-eye-off' : stateName === 'mixed' ? '#i-eye-mixed' : '#i-eye',
  );
  group.eye.setAttribute('aria-pressed', String(stateName === 'visible'));
  group.eye.setAttribute(
    'aria-label',
    stateName === 'visible'
      ? `Скрыть группу ${group.label}`
      : `Показать группу ${group.label}`,
  );
}

function updatePanelMeta() {
  if (dom.elementsSearch.value.trim()) return;

  const total = state.elements.length;
  const types = state.elementGroups.length;
  const hidden = state.elements.reduce((count, element) => count + (element.object.visible ? 0 : 1), 0);

  let text = `${types} ${countWord(types, 'type')} · ${total} ${countWord(total, 'element')}`;
  if (hidden > 0) text += ` · ${hidden} ${t('hiddenWord')}`;
  dom.elementsMeta.textContent = text;
}

function refreshContactShadowVisibility() {
  const total = state.elements.length;
  const hidden = state.elements.reduce((count, element) => count + (element.object.visible ? 0 : 1), 0);
  contactShadow.visible = !shadowsActive() && (total === 0 ? true : hidden < total);
}

function updateVisibilitySummary() {
  const hidden = state.elements.reduce((count, element) => count + (element.object.visible ? 0 : 1), 0);

  refreshContactShadowVisibility();
  dom.btnShowAllElements.disabled = hidden === 0;
  dom.btnElements.classList.toggle('has-hidden', hidden > 0);
  updatePanelMeta();
}

function setGroupCollapsed(group, collapsed) {
  group.collapsed = collapsed;
  group.el.classList.toggle('collapsed', collapsed);
  group.caret.setAttribute('aria-expanded', String(!collapsed));
  group.caret.setAttribute('aria-label', `${collapsed ? 'Развернуть' : 'Свернуть'} группу ${group.label}`);
}

function toggleGroup(group) {
  const allVisible = group.elements.every((element) => element.object.visible);
  const nextVisible = !allVisible;

  recordHistoryAction(allVisible ? t('historyHide') : t('historyShow'), () => {
    for (const element of group.elements) {
      setElementVisible(element, nextVisible);
    }
    syncGroupState(group);
    updateVisibilitySummary();
    refreshSelectionUI();
  });
}

function showAllElements() {
  recordHistoryAction(t('historyShowAll'), () => {
    for (const element of state.elements) {
      setElementVisible(element, true);
    }
    for (const group of state.elementGroups) {
      syncGroupState(group);
    }
    updateVisibilitySummary();
  });
}

function captureHistoryState() {
  const elementIndex = new Map();
  state.elements.forEach((element, index) => elementIndex.set(element, index));

  return {
    visibility: Uint8Array.from(state.elements, (element) => (element.object.visible ? 1 : 0)),
    selected: state.selectedElements
      .map((element) => elementIndex.get(element))
      .filter((index) => Number.isInteger(index))
      .sort((a, b) => a - b),
    wireframe: state.wireframe,
    grid: state.grid,
    autoRotate: state.autoRotate,
    facade: state.facadeRows.map((row) => row.params),
  };
}

function historyStatesEqual(a, b) {
  if (!a || !b) return false;
  if (a.wireframe !== b.wireframe || a.grid !== b.grid || a.autoRotate !== b.autoRotate) return false;
  if (JSON.stringify(a.facade) !== JSON.stringify(b.facade)) return false;
  if (a.selected.length !== b.selected.length) return false;
  for (let i = 0; i < a.selected.length; i++) {
    if (a.selected[i] !== b.selected[i]) return false;
  }
  if (a.visibility.length !== b.visibility.length) return false;
  for (let i = 0; i < a.visibility.length; i++) {
    if (a.visibility[i] !== b.visibility[i]) return false;
  }
  return true;
}

function applyHistoryState(snapshot) {
  if (!snapshot) return;

  for (let index = 0; index < state.elements.length; index++) {
    const element = state.elements[index];
    const visible = snapshot.visibility[index] === 1;
    element.object.visible = visible;
    if (element.batchRefs) {
      for (const ref of element.batchRefs) {
        ref.batch.setVisibleAt(ref.instanceId, visible);
      }
    }
    updateElementRow(element);
  }

  for (const group of state.elementGroups) {
    syncGroupState(group);
  }
  updateVisibilitySummary();

  if (state.wireframe !== snapshot.wireframe) {
    state.wireframe = snapshot.wireframe;
    for (const material of state.materials) {
      material.wireframe = state.wireframe;
      material.needsUpdate = true;
    }
  }

  state.grid = snapshot.grid;
  if (gridHelper) gridHelper.visible = state.grid;
  state.autoRotate = snapshot.autoRotate;

  state.selectedElements = snapshot.selected
    .map((index) => state.elements[index])
    .filter(Boolean);

  rebuildFacadeRows(snapshot.facade || []);
  syncToolbar();
  refreshSelectionUI();
}

function resetHistory() {
  state.historyUndo = [];
  state.historyRedo = [];
}

function recordHistoryAction(label, mutate) {
  if (!state.hasModel) {
    mutate();
    return;
  }

  const before = captureHistoryState();
  mutate();
  const after = captureHistoryState();

  if (historyStatesEqual(before, after)) return;

  state.historyUndo.push({ label, before });
  if (state.historyUndo.length > state.historyLimit) state.historyUndo.shift();
  state.historyRedo = [];
}

function undoHistory() {
  if (!state.hasModel) return;
  if (state.facadeChangeAdjust) {
    cancelFacadeChangeAdjust();
    return;
  }

  if (!state.historyUndo.length) {
    toast(t('historyEmpty'), 'info', 2000);
    return;
  }

  const entry = state.historyUndo.pop();
  state.historyRedo.push({ label: entry.label, before: captureHistoryState() });
  applyHistoryState(entry.before);
  toast(`${t('historyUndo')}: ${entry.label}`, 'info', 2000);
}

function redoHistory() {
  if (!state.hasModel) return;
  if (state.facadeChangeAdjust) return;

  if (!state.historyRedo.length) {
    toast(t('historyEmpty'), 'info', 2000);
    return;
  }

  const entry = state.historyRedo.pop();
  state.historyUndo.push({ label: entry.label, before: captureHistoryState() });
  applyHistoryState(entry.before);
  toast(`${t('historyRedo')}: ${entry.label}`, 'info', 2000);
}

function onElementsListClick(event) {
  const shaderButton = event.target.closest?.('.group-shader-btn');
  if (shaderButton) {
    const groupEl = shaderButton.closest('.element-group');
    const group = groupEl ? state.elementGroups[Number(groupEl.dataset.group)] : null;
    if (!group) return;
    if (group.collapsed) setGroupCollapsed(group, false);
    group.shaderOpen = !group.shaderOpen;
    syncGroupShaderPanel(group);
    return;
  }
  if (event.target.closest?.('.group-shader-panel')) return;

  const eye = event.target.closest?.('.eye-btn');
  if (eye) {
    const item = eye.closest('.element-item');
    if (item) {
      const element = state.elements[Number(item.dataset.element)];
      if (element) {
        const visible = element.object.visible;
        recordHistoryAction(visible ? t('historyHide') : t('historyShow'), () => {
          setElementVisible(element, !visible);
          syncGroupState(element.group);
          updateVisibilitySummary();
          refreshSelectionUI();
        });
      }
      return;
    }

    const groupEl = eye.closest('.element-group');
    if (groupEl) {
      const group = state.elementGroups[Number(groupEl.dataset.group)];
      if (group) toggleGroup(group);
    }
    return;
  }

  const head = event.target.closest?.('.element-group-head');
  if (head) {
    const groupEl = head.closest('.element-group');
    if (!groupEl) return;
    const group = state.elementGroups[Number(groupEl.dataset.group)];
    if (!group) return;

    if (event.target.closest?.('.group-caret')) {
      setGroupCollapsed(group, !group.collapsed);
    } else {
      selectGroup(group, event.shiftKey);
    }
    return;
  }

  const item = event.target.closest?.('.element-item');
  if (!item) return;
  const element = state.elements[Number(item.dataset.element)];
  if (element && element.object.visible) selectElement(element, event.shiftKey);
}

const viewportRaycaster = new THREE.Raycaster();
const viewportPointer = new THREE.Vector2();

// ---- 50-picking-hover.js ----
function isEffectivelyVisible(object) {
  let node = object;
  while (node && node !== modelHolder && node !== modelSources) {
    if (!node.visible) return false;
    node = node.parent;
  }
  return true;
}

const orbitPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function elementPickTargets() {
  const targets = [];

  if (state.batches.length) {
    targets.push(...state.batches);
    for (const element of state.unbatchedElements) {
      if (element.object.visible && isEffectivelyVisible(element.object)) targets.push(element.object);
    }
  } else {
    for (const element of state.elements) {
      if (element.object.visible && isEffectivelyVisible(element.object)) targets.push(element.object);
    }
  }

  return targets;
}

function resolveBatchedHit(hit) {
  const batch = hit.object;
  if (!batch?.isBatchedMesh || hit.batchId === undefined) return hit;

  const source = state.batchSources?.get(batch)?.[hit.batchId];
  if (!source) return hit;

  let face = hit.face;
  if (face) {
    const geometryId = batch.getGeometryIdAt(hit.batchId);
    const range = batch.getGeometryRangeAt(geometryId, {});
    face = {
      ...face,
      a: face.a - range.vertexStart,
      b: face.b - range.vertexStart,
      c: face.c - range.vertexStart,
    };
  }

  return { ...hit, object: source.mesh, face, batchedObject: batch };
}

function clearHoverHighlight() {
  if (!hoverHighlightMesh) return;
  hoverHighlightGroup.remove(hoverHighlightMesh);
  hoverHighlightMesh.traverse((child) => child.geometry?.dispose?.());
  hoverHighlightMesh = null;
}

function buildCoplanarFaceGeometry(mesh, face) {
  const geometry = mesh.geometry;
  const position = geometry?.attributes?.position;
  const index = geometry?.index;
  if (!position) return null;

  const triangleCount = Math.floor((index ? index.count : position.count) / 3);
  if (!triangleCount) return null;

  const seedIndices = [face.a, face.b, face.c];
  if (seedIndices.some((i) => !Number.isInteger(i) || i < 0 || i >= position.count)) return null;

  const pointA = new THREE.Vector3().fromBufferAttribute(position, seedIndices[0]);
  const pointB = new THREE.Vector3().fromBufferAttribute(position, seedIndices[1]);
  const pointC = new THREE.Vector3().fromBufferAttribute(position, seedIndices[2]);
  const normal = pointB.clone().sub(pointA).cross(pointC.clone().sub(pointA));
  if (normal.lengthSq() < 1e-20) return null;
  normal.normalize();
  const planeOffset = -normal.dot(pointA);

  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const size = new THREE.Vector3();
  geometry.boundingBox?.getSize(size);
  const diagonal = size.length() || 1;
  const tolerance = Math.max(1e-7, diagonal * 2e-6);
  const grid = Math.max(tolerance * 8, 1e-7);
  const vertexKey = (v) => `${Math.round(v.x / grid)},${Math.round(v.y / grid)},${Math.round(v.z / grid)}`;
  const seedKey = [vertexKey(pointA), vertexKey(pointB), vertexKey(pointC)].sort().join('|');

  const vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const triangle = [0, 0, 0];
  const candidates = [];
  const keyMap = new Map();
  let seedCandidate = -1;

  for (let t = 0; t < triangleCount; t += 1) {
    if (index) {
      triangle[0] = index.getX(t * 3);
      triangle[1] = index.getX(t * 3 + 1);
      triangle[2] = index.getX(t * 3 + 2);
    } else {
      triangle[0] = t * 3;
      triangle[1] = t * 3 + 1;
      triangle[2] = t * 3 + 2;
    }

    if (triangle[0] === triangle[1] || triangle[1] === triangle[2] || triangle[0] === triangle[2]) continue;

    for (let k = 0; k < 3; k += 1) vertices[k].fromBufferAttribute(position, triangle[k]);
    const distanceA = normal.dot(vertices[0]) + planeOffset;
    const distanceB = normal.dot(vertices[1]) + planeOffset;
    const distanceC = normal.dot(vertices[2]) + planeOffset;
    if (Math.abs(distanceA) > tolerance || Math.abs(distanceB) > tolerance || Math.abs(distanceC) > tolerance) continue;

    const keys = [vertexKey(vertices[0]), vertexKey(vertices[1]), vertexKey(vertices[2])];
    const candidate = {
      ia: triangle[0],
      ib: triangle[1],
      ic: triangle[2],
      keys,
    };
    const candidateIndex = candidates.length;
    candidates.push(candidate);

    for (const key of keys) {
      let bucket = keyMap.get(key);
      if (!bucket) {
        bucket = [];
        keyMap.set(key, bucket);
      }
      bucket.push(candidateIndex);
    }

    if (seedCandidate < 0 && [...keys].sort().join('|') === seedKey) seedCandidate = candidateIndex;
  }

  if (seedCandidate < 0 || !candidates.length) return null;

  const visited = new Uint8Array(candidates.length);
  const queue = [seedCandidate];
  const component = [];
  const maxTriangles = 3000;
  visited[seedCandidate] = 1;

  while (queue.length && component.length < maxTriangles) {
    const candidateIndex = queue.pop();
    const candidate = candidates[candidateIndex];
    component.push(candidate);

    for (const key of candidate.keys) {
      for (const neighbor of keyMap.get(key) || []) {
        if (visited[neighbor]) continue;
        visited[neighbor] = 1;
        queue.push(neighbor);
      }
    }
  }

  const positions = new Float32Array(component.length * 9);
  const vertex = new THREE.Vector3();
  let cursor = 0;
  for (const triangleInfo of component) {
    for (const vertexIndex of [triangleInfo.ia, triangleInfo.ib, triangleInfo.ic]) {
      vertex.fromBufferAttribute(position, vertexIndex).applyMatrix4(mesh.matrixWorld);
      positions[cursor] = vertex.x;
      positions[cursor + 1] = vertex.y;
      positions[cursor + 2] = vertex.z;
      cursor += 3;
    }
  }

  const edgeMap = new Map();
  for (const triangleInfo of component) {
    const [keyA, keyB, keyC] = triangleInfo.keys;
    const edges = [
      [keyA, keyB, triangleInfo.ia, triangleInfo.ib],
      [keyB, keyC, triangleInfo.ib, triangleInfo.ic],
      [keyC, keyA, triangleInfo.ic, triangleInfo.ia],
    ];

    for (const [key1, key2, start, end] of edges) {
      const edgeKey = key1 < key2 ? `${key1}|${key2}` : `${key2}|${key1}`;
      const edge = edgeMap.get(edgeKey);
      if (edge) edge.count += 1;
      else edgeMap.set(edgeKey, { count: 1, start, end });
    }
  }

  const outlinePositions = [];
  for (const edge of edgeMap.values()) {
    if (edge.count !== 1) continue;
    for (const vertexIndex of [edge.start, edge.end]) {
      vertex.fromBufferAttribute(position, vertexIndex).applyMatrix4(mesh.matrixWorld);
      outlinePositions.push(vertex.x, vertex.y, vertex.z);
    }
  }

  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  result.computeBoundingSphere();

  let outline = null;
  if (outlinePositions.length) {
    outline = new THREE.BufferGeometry();
    outline.setAttribute('position', new THREE.Float32BufferAttribute(outlinePositions, 3));
    outline.computeBoundingSphere();
  }

  return { surface: result, outline };
}

function highlightHitFace(hit) {
  clearHoverHighlight();
  if (!hit?.face || !hit.object?.isMesh || !hit.object.geometry?.attributes?.position) return;

  const resolved = resolveBatchedHit(hit);
  const mesh = resolved.object;
  const face = resolved.face;
  if (!face) return;

  const highlight = buildCoplanarFaceGeometry(mesh, face);
  if (!highlight) return;

  hoverHighlightMesh = new THREE.Mesh(highlight.surface, hoverFaceMaterial);
  hoverHighlightMesh.frustumCulled = false;
  hoverHighlightMesh.renderOrder = 1006;

  if (highlight.outline) {
    const outline = new THREE.LineSegments(highlight.outline, hoverFaceOutlineMaterial);
    outline.frustumCulled = false;
    outline.renderOrder = 1007;
    hoverHighlightMesh.add(outline);
  }

  hoverHighlightGroup.add(hoverHighlightMesh);
}

function pickScenePointAt(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  viewportPointer.set(x, y);
  viewportRaycaster.setFromCamera(viewportPointer, camera);

  const targets = elementPickTargets();
  const hits = viewportRaycaster.intersectObjects(targets, true);
  if (hits.length) return hits[0].point.clone();

  const ground = new THREE.Vector3();
  if (viewportRaycaster.ray.intersectPlane(orbitPlane, ground)) return ground;
  return null;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const ORBIT_FORWARD = new THREE.Vector3(0, 0, -1);
const ORBIT_RIGHT = new THREE.Vector3(1, 0, 0);

function applyCameraOrbitRotation(pivot, yaw, pitch) {
  const oldPosition = camera.position.clone();
  const oldQuaternion = camera.quaternion.clone();

  const yawQ = new THREE.Quaternion().setFromAxisAngle(WORLD_UP, yaw);
  const offset = camera.position.clone().sub(pivot).applyQuaternion(yawQ);
  camera.position.copy(pivot).add(offset);
  camera.quaternion.premultiply(yawQ);

  const right = ORBIT_RIGHT.clone().applyQuaternion(camera.quaternion).normalize();
  const pitchQ = new THREE.Quaternion().setFromAxisAngle(right, pitch);
  const offset2 = camera.position.clone().sub(pivot).applyQuaternion(pitchQ);
  camera.position.copy(pivot).add(offset2);
  camera.quaternion.premultiply(pitchQ);

  const forward = ORBIT_FORWARD.clone().applyQuaternion(camera.quaternion);
  if (Math.abs(forward.y) > 0.985) {
    camera.position.copy(oldPosition);
    camera.quaternion.copy(oldQuaternion);
    if (state.customOrbit) state.customOrbit.pendingPitch = 0;
  }
}

function flushCustomOrbit() {
  const orbit = state.customOrbit;
  if (!orbit) return;
  const yaw = orbit.pendingYaw;
  const pitch = orbit.pendingPitch;
  orbit.pendingYaw = 0;
  orbit.pendingPitch = 0;
  if (Math.abs(yaw) + Math.abs(pitch) > 0.000001) {
    applyCameraOrbitRotation(orbit.pivot, yaw, pitch);
  }
}

function finalizeCustomOrbit() {
  if (!state.customOrbit) return;

  const orbit = state.customOrbit;
  const targetDistance = orbit.targetDistance;
  state.customOrbit = null;

  const forward = ORBIT_FORWARD.clone().applyQuaternion(camera.quaternion).normalize();
  const fallbackDistance = camera.position.distanceTo(controls.target);
  const distance = Math.max(
    Number.isFinite(targetDistance) && targetDistance > 0 ? targetDistance : fallbackDistance,
    0.001,
  );
  controls.target.copy(camera.position).addScaledVector(forward, distance);
  clearZoomTracking();
}

function updateCustomOrbit(delta) {
  const orbit = state.customOrbit;
  if (!orbit) return;

  const ease = 1 - Math.exp(-10 * delta);
  const yaw = orbit.pendingYaw * ease;
  const pitch = orbit.pendingPitch * ease;
  if (Math.abs(yaw) + Math.abs(pitch) > 0.000001) {
    applyCameraOrbitRotation(orbit.pivot, yaw, pitch);
  }
  orbit.pendingYaw -= yaw;
  orbit.pendingPitch -= pitch;

  if (!orbit.active && Math.abs(orbit.pendingYaw) + Math.abs(orbit.pendingPitch) < 0.00015) {
    finalizeCustomOrbit();
  }
}

function pickElementAt(clientX, clientY) {
  if (!state.elementByObject || !state.elements.length) return null;

  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  viewportPointer.set(x, y);
  viewportRaycaster.setFromCamera(viewportPointer, camera);

  const targets = elementPickTargets();
  if (!targets.length) return null;

  const hits = viewportRaycaster.intersectObjects(targets, true);
  for (const hit of hits) {
    if (hit.batchId !== undefined && state.elementByBatch) {
      const element = state.elementByBatch.get(hit.object)?.[hit.batchId];
      if (element) return element;
      continue;
    }

    let node = hit.object;
    while (node && node !== modelHolder) {
      const element = state.elementByObject.get(node);
      if (element) return element;
      node = node.parent;
    }
  }
  return null;
}

const textureColorCache = new WeakMap();
let colorSampleCanvas = null;
let colorSampleContext = null;

// ---- 60-beam.js ----
function textureAverageColor(texture) {
  if (!texture || !texture.image) return null;
  if (textureColorCache.has(texture)) return textureColorCache.get(texture);

  const image = texture.image;
  if (!image.width || !image.height) return null;

  if (!colorSampleCanvas) {
    colorSampleCanvas = document.createElement('canvas');
    colorSampleCanvas.width = 16;
    colorSampleCanvas.height = 16;
    colorSampleContext = colorSampleCanvas.getContext('2d', { willReadFrequently: true });
  }

  try {
    colorSampleContext.clearRect(0, 0, 16, 16);
    colorSampleContext.drawImage(image, 0, 0, 16, 16);
    const data = colorSampleContext.getImageData(0, 0, 16, 16).data;
    let r = 0, g = 0, b = 0, count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      count++;
    }
    if (!count) return null;
    const color = { r: r / count / 255, g: g / count / 255, b: b / count / 255 };
    textureColorCache.set(texture, color);
    return color;
  } catch {
    return null;
  }
}

function materialAverageColor(material) {
  if (!material) return null;
  if (material.map) {
    const sampled = textureAverageColor(material.map);
    if (sampled) return sampled;
  }
  if (material.color) {
    return { r: material.color.r, g: material.color.g, b: material.color.b };
  }
  return null;
}

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h / 6, s, l };
}

function hslToRgb(h, s, l) {
  if (s === 0) return { r: l, g: l, b: l };
  const hue2rgb = (p, q, value) => {
    let t = value;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return { r: hue2rgb(p, q, h + 1 / 3), g: hue2rgb(p, q, h), b: hue2rgb(p, q, h - 1 / 3) };
}

function dominantSelectionColor(elements) {
  let r = 0, g = 0, b = 0, weightSum = 0;

  for (const element of elements) {
    element.object.traverse((mesh) => {
      if (!mesh.isMesh || !mesh.geometry) return;
      const position = mesh.geometry.attributes.position;
      const index = mesh.geometry.index;
      const triangleWeight = Math.max(1, index ? index.count : position ? position.count : 1);
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const weight = triangleWeight / Math.max(1, materials.length);

      for (const material of materials) {
        const color = materialAverageColor(material);
        if (!color) continue;
        r += color.r * weight;
        g += color.g * weight;
        b += color.b * weight;
        weightSum += weight;
      }
    });
  }

  if (weightSum > 0) {
    r /= weightSum;
    g /= weightSum;
    b /= weightSum;
  } else {
    r = g = b = 0.6;
  }

  const hsl = rgbToHsl(r, g, b);
  const isGray = hsl.s < 0.12;
  let hue = (hsl.h + 0.5) % 1;
  if (isGray) hue = hsl.l > 0.52 ? 0.62 : 0.2;
  const lightness = hsl.l > 0.55 ? 0.5 : 0.7;
  const rgb = hslToRgb(hue, 0.95, lightness);
  const hex = '#' + [rgb.r, rgb.g, rgb.b]
    .map((channel) => Math.round(Math.max(0, Math.min(1, channel)) * 255).toString(16).padStart(2, '0'))
    .join('');
  return hex;
}

const beamBadgeNodes = [];
const MAX_BEAM_BADGES = 40;

function collectElementVertices(element) {
  const points = [];
  element.object.updateWorldMatrix(true, true);

  element.object.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;
    const position = mesh.geometry.attributes.position;
    const index = mesh.geometry.index;
    const matrix = mesh.matrixWorld.elements;
    const total = index ? index.count : position.count;
    const stride = Math.max(1, Math.ceil(total / 24000));

    for (let i = 0; i < total; i += stride) {
      const vertex = index ? index.getX(i) : i;
      const x = position.getX(vertex);
      const y = position.getY(vertex);
      const z = position.getZ(vertex);
      points.push([
        matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
        matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
        matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
      ]);
    }
  });

  return points;
}

function normalizeVector(vector) {
  const length = Math.hypot(vector[0], vector[1], vector[2]);
  if (length < 1e-9) return null;
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

function perpendicularVector(axis) {
  const candidate = Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const projection = candidate[0] * axis[0] + candidate[1] * axis[1] + candidate[2] * axis[2];
  return normalizeVector(candidate.map((value, index) => value - axis[index] * projection)) || [0, 0, 1];
}

function convexHull2D(points) {
  const unique = [];
  const seen = new Set();

  for (const point of points) {
    const key = `${point[0].toFixed(5)}:${point[1].toFixed(5)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(point);
  }

  if (unique.length <= 2) return unique;

  unique.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (origin, a, b) =>
    (a[0] - origin[0]) * (b[1] - origin[1]) - (a[1] - origin[1]) * (b[0] - origin[0]);

  const lower = [];
  for (const point of unique) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) {
      lower.pop();
    }
    lower.push(point);
  }

  const upper = [];
  for (let i = unique.length - 1; i >= 0; i--) {
    const point = unique[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) {
      upper.pop();
    }
    upper.push(point);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function analyzeElementBox(points) {
  const count = points.length;
  if (count < 3) return null;

  const mean = [0, 0, 0];
  for (const point of points) {
    mean[0] += point[0];
    mean[1] += point[1];
    mean[2] += point[2];
  }
  mean[0] /= count;
  mean[1] /= count;
  mean[2] /= count;

  const covariance = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const point of points) {
    const x = point[0] - mean[0];
    const y = point[1] - mean[1];
    const z = point[2] - mean[2];
    covariance[0][0] += x * x;
    covariance[0][1] += x * y;
    covariance[0][2] += x * z;
    covariance[1][1] += y * y;
    covariance[1][2] += y * z;
    covariance[2][2] += z * z;
  }
  covariance[1][0] = covariance[0][1];
  covariance[2][0] = covariance[0][2];
  covariance[2][1] = covariance[1][2];

  const multiply = (matrix, vector) => [
    matrix[0][0] * vector[0] + matrix[0][1] * vector[1] + matrix[0][2] * vector[2],
    matrix[1][0] * vector[0] + matrix[1][1] * vector[1] + matrix[1][2] * vector[2],
    matrix[2][0] * vector[0] + matrix[2][1] * vector[1] + matrix[2][2] * vector[2],
  ];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  const axes = [];
  const work = covariance.map((row) => row.slice());

  for (let axisIndex = 0; axisIndex < 2; axisIndex++) {
    let vector = axisIndex === 0 ? [1, 0, 0] : perpendicularVector(axes[0]);

    for (let iteration = 0; iteration < 36; iteration++) {
      let next = multiply(work, vector);
      for (const axis of axes) {
        const projection = dot(next, axis);
        next = next.map((value, index) => value - axis[index] * projection);
      }
      const normalized = normalizeVector(next);
      if (!normalized) break;
      vector = normalized;
    }

    vector = normalizeVector(vector) || perpendicularVector(axes[0] || [0, 1, 0]);
    axes.push(vector);

    const lambda = dot(vector, multiply(covariance, vector));
    for (let row = 0; row < 3; row++) {
      for (let column = 0; column < 3; column++) {
        work[row][column] -= lambda * vector[row] * vector[column];
      }
    }
  }

  const third = normalizeVector([
    axes[0][1] * axes[1][2] - axes[0][2] * axes[1][1],
    axes[0][2] * axes[1][0] - axes[0][0] * axes[1][2],
    axes[0][0] * axes[1][1] - axes[0][1] * axes[1][0],
  ]) || [0, 0, 1];
  axes.push(third);

  const boxes = axes.map((axis) => {
    let min = Infinity;
    let max = -Infinity;
    for (const point of points) {
      const value = dot(point, axis);
      if (value < min) min = value;
      if (value > max) max = value;
    }
    return { axis, min, max, extent: max - min, mid: (min + max) / 2 };
  });

  boxes.sort((a, b) => b.extent - a.extent);
  if (!(boxes[0].extent > 0)) return null;

  const center = new THREE.Vector3();
  for (const box of boxes) {
    center.addScaledVector(new THREE.Vector3(box.axis[0], box.axis[1], box.axis[2]), box.mid);
  }

  return {
    length: boxes[0].extent,
    width: boxes[1].extent,
    depth: boxes[2].extent,
    sectionExtentA: boxes[1].extent,
    sectionExtentB: boxes[2].extent,
    center,
    lengthAxis: boxes[0].axis,
    sectionAxisA: boxes[1].axis,
    sectionAxisB: boxes[2].axis,
  };
}

function projectSectionHull(points, axisA, axisB) {
  const projected = points.map((point) => [
    point[0] * axisA[0] + point[1] * axisA[1] + point[2] * axisA[2],
    point[0] * axisB[0] + point[1] * axisB[1] + point[2] * axisB[2],
  ]);

  let hull = convexHull2D(projected);
  if (hull.length >= 3) return hull;

  const valuesA = projected.map((point) => point[0]);
  const valuesB = projected.map((point) => point[1]);
  const minA = Math.min(...valuesA);
  const maxA = Math.max(...valuesA);
  const minB = Math.min(...valuesB);
  const maxB = Math.max(...valuesB);
  return [[minA, minB], [maxA, minB], [maxA, maxB], [minA, maxB]];
}

function minimumAreaRectangle(hull) {
  if (hull.length < 3) return null;

  let best = null;
  for (let index = 0; index < hull.length; index++) {
    const a = hull[index];
    const b = hull[(index + 1) % hull.length];
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const [x, y] of hull) {
      const rotatedX = x * cos - y * sin;
      const rotatedY = x * sin + y * cos;
      if (rotatedX < minX) minX = rotatedX;
      if (rotatedX > maxX) maxX = rotatedX;
      if (rotatedY < minY) minY = rotatedY;
      if (rotatedY > maxY) maxY = rotatedY;
    }

    const width = maxX - minX;
    const height = maxY - minY;
    const area = width * height;
    if (!best || area < best.area) {
      best = { angle, minX, maxX, minY, maxY, width, height, area };
    }
  }

  return best;
}

function alignSectionHull(hull, rectangle) {
  const cos = Math.cos(-rectangle.angle);
  const sin = Math.sin(-rectangle.angle);
  return hull.map(([x, y]) => [
    x * cos - y * sin - rectangle.minX,
    x * sin + y * cos - rectangle.minY,
  ]);
}

function sliceElementSection(element, center, normal) {
  const axisA = perpendicularVector(normal);
  const axisB = normalizeVector([
    normal[1] * axisA[2] - normal[2] * axisA[1],
    normal[2] * axisA[0] - normal[0] * axisA[2],
    normal[0] * axisA[1] - normal[1] * axisA[0],
  ]) || [0, 0, 1];
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
    new THREE.Vector3(normal[0], normal[1], normal[2]),
    center,
  );
  const points = [];
  const maxTriangles = 120000;
  let triangleCount = 0;

  element.object.updateWorldMatrix(true, true);

  element.object.traverse((mesh) => {
    if (triangleCount >= maxTriangles) return;
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;

    const position = mesh.geometry.attributes.position;
    const index = mesh.geometry.index;
    const total = index ? index.count : position.count;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const next = new THREE.Vector3();

    const readVertex = (target, offset) => {
      const vertex = index ? index.getX(offset) : offset;
      return target.fromBufferAttribute(position, vertex).applyMatrix4(mesh.matrixWorld);
    };

    for (let i = 0; i + 2 < total; i += 3) {
      readVertex(a, i);
      readVertex(b, i + 1);
      readVertex(c, i + 2);

      const da = plane.distanceToPoint(a);
      const db = plane.distanceToPoint(b);
      const dc = plane.distanceToPoint(c);
      const distances = [da, db, dc];
      const vertices = [a, b, c];

      for (let edge = 0; edge < 3; edge++) {
        const d1 = distances[edge];
        const d2 = distances[(edge + 1) % 3];
        if ((d1 <= 0 && d2 > 0) || (d1 > 0 && d2 <= 0)) {
          const t = d1 / (d1 - d2);
          next.copy(vertices[edge]).lerp(vertices[(edge + 1) % 3], t);
          points.push([next.x, next.y, next.z]);
        }
      }

      triangleCount += 1;
      if (triangleCount >= maxTriangles) break;
    }
  });

  if (points.length < 3) return null;

  const hull = projectSectionHull(points, axisA, axisB);
  if (hull.length < 3) return null;

  return hull;
}

function measureAxis(points, axis) {
  let min = Infinity;
  let max = -Infinity;
  for (const point of points) {
    const value = point[0] * axis[0] + point[1] * axis[1] + point[2] * axis[2];
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return { axis, min, max, extent: max - min, mid: (min + max) / 2 };
}

function computeBeamMetrics(element) {
  if (element.beamMetrics) return element.beamMetrics;

  const points = collectElementVertices(element);
  const metrics = analyzeElementBox(points);
  if (!metrics) return null;

  element.object.updateWorldMatrix(true, true);
  const candidates = [];
  const addCandidate = (axis) => {
    const normal = normalizeVector(axis);
    if (!normal) return;
    if (candidates.some((candidate) => Math.abs(
      candidate[0] * normal[0] + candidate[1] * normal[1] + candidate[2] * normal[2],
    ) > 0.9999)) return;
    candidates.push(normal);
  };

  addCandidate(metrics.lengthAxis);
  addCandidate(metrics.sectionAxisA);
  addCandidate(metrics.sectionAxisB);

  const matrix = element.object.matrixWorld.elements;
  addCandidate([matrix[0], matrix[1], matrix[2]]);
  addCandidate([matrix[4], matrix[5], matrix[6]]);
  addCandidate([matrix[8], matrix[9], matrix[10]]);

  let best = null;
  for (const normal of candidates) {
    const hull = sliceElementSection(element, metrics.center, normal);
    if (!hull || hull.length < 3) continue;

    const rectangle = minimumAreaRectangle(hull);
    if (!rectangle || !(rectangle.width > 0) || !(rectangle.height > 0)) continue;

    const length = measureAxis(points, normal).extent;
    const area = rectangle.width * rectangle.height;
    const better = !best
      || area < best.area * 0.995
      || (area <= best.area * 1.005 && length > best.length);

    if (better) {
      best = { normal, hull, rectangle, length, area };
    }
  }

  if (best) {
    const normal = best.normal;
    const axisA = perpendicularVector(normal);
    const axisB = normalizeVector([
      normal[1] * axisA[2] - normal[2] * axisA[1],
      normal[2] * axisA[0] - normal[0] * axisA[2],
      normal[0] * axisA[1] - normal[1] * axisA[0],
    ]) || [0, 0, 1];
    const lengthInfo = measureAxis(points, normal);
    const sectionInfoA = measureAxis(points, axisA);
    const sectionInfoB = measureAxis(points, axisB);

    metrics.length = lengthInfo.extent;
    metrics.lengthAxis = normal;
    metrics.sectionAxisA = axisA;
    metrics.sectionAxisB = axisB;
    metrics.sectionExtentA = sectionInfoA.extent;
    metrics.sectionExtentB = sectionInfoB.extent;
    metrics.center = new THREE.Vector3();
    for (const info of [lengthInfo, sectionInfoA, sectionInfoB]) {
      metrics.center.addScaledVector(
        new THREE.Vector3(info.axis[0], info.axis[1], info.axis[2]),
        info.mid,
      );
    }

    metrics.hull = alignSectionHull(best.hull, best.rectangle);
    metrics.width = Math.max(best.rectangle.width, best.rectangle.height);
    metrics.depth = Math.min(best.rectangle.width, best.rectangle.height);
  } else {
    const hull = projectSectionHull(points, metrics.sectionAxisA, metrics.sectionAxisB);
    const rectangle = minimumAreaRectangle(hull);
    if (rectangle && rectangle.width > 0 && rectangle.height > 0) {
      metrics.hull = alignSectionHull(hull, rectangle);
      metrics.width = Math.max(rectangle.width, rectangle.height);
      metrics.depth = Math.min(rectangle.width, rectangle.height);
    } else {
      metrics.hull = hull;
    }
  }

  element.beamMetrics = metrics;
  return metrics;
}

function formatBeamSize(metrics) {
  const formatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
  const width = Math.max(1, Math.round(metrics.width * 1000));
  const depth = Math.max(1, Math.round(metrics.depth * 1000));
  return `${formatter.format(width)} × ${formatter.format(depth)} ${t('rulerUnitMm')}`;
}

function formatBeamLength(meters) {
  if (meters >= 1) {
    return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(meters)} ${t('rulerUnitM')}`;
  }
  if (meters >= 0.01) {
    return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(meters * 100)} ${t('rulerUnitCm')}`;
  }
  return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(meters * 1000)} ${t('rulerUnitMm')}`;
}

function formatFacadeSheetLength(meters) {
  return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 }).format(meters)} ${t('rulerUnitM')}`;
}

function createSectionSvg(metrics) {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('viewBox', '0 0 64 44');
  svg.setAttribute('aria-hidden', 'true');

  const hull = metrics.hull;
  const xs = hull.map((point) => point[0]);
  const ys = hull.map((point) => point[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const width = Math.max(maxX - minX, 1e-6);
  const height = Math.max(maxY - minY, 1e-6);
  const padding = 6;
  const scale = Math.min((64 - padding * 2) / width, (44 - padding * 2) / height);
  const offsetX = (64 - width * scale) / 2;
  const offsetY = (44 - height * scale) / 2;

  const polygon = document.createElementNS(SVG_NAMESPACE, 'polygon');
  polygon.setAttribute('points', hull.map(([x, y]) =>
    `${offsetX + (x - minX) * scale},${offsetY + (y - minY) * scale}`).join(' '));
  polygon.setAttribute('fill', 'rgba(255, 138, 0, .16)');
  polygon.setAttribute('stroke', '#ff9a3c');
  polygon.setAttribute('stroke-width', '1.4');
  polygon.setAttribute('stroke-linejoin', 'round');
  svg.append(polygon);

  return svg;
}

function clearBeamBadges() {
  beamBadgeNodes.length = 0;
  dom.beamBadges.replaceChildren();
  dom.beamLeaders.replaceChildren();
}

function rebuildBeamBadges() {
  if (state.walkMode || state.rulerMode) {
    clearBeamBadges();
    return;
  }

  const selected = state.selectedElements.filter((element) => element.object.visible);

  if (!selected.length || selected.length > MAX_BEAM_BADGES) {
    if (beamBadgeNodes.length) clearBeamBadges();
    return;
  }

  clearBeamBadges();

  for (const element of selected) {
    const metrics = computeBeamMetrics(element);
    if (!metrics) continue;

    const badge = document.createElement('div');
    badge.className = 'beam-badge';

    const copy = document.createElement('div');
    copy.className = 'beam-badge-copy';

    const size = document.createElement('span');
    size.className = 'beam-badge-size';
    size.textContent = formatBeamSize(metrics);

    const length = document.createElement('span');
    length.className = 'beam-badge-length';
    length.textContent = formatBeamLength(metrics.length);

    copy.append(size, length);
    badge.append(createSectionSvg(metrics), copy);
    dom.beamBadges.append(badge);

    const leader = document.createElementNS(SVG_NAMESPACE, 'line');
    leader.classList.add('beam-leader');
    const dot = document.createElementNS(SVG_NAMESPACE, 'circle');
    dot.classList.add('beam-leader-dot');
    dot.setAttribute('r', '4.5');
    dom.beamLeaders.append(leader, dot);

    beamBadgeNodes.push({
      node: badge,
      leader,
      dot,
      metrics,
      position: metrics.center.clone(),
      width: badge.offsetWidth || 160,
      height: badge.offsetHeight || 52,
    });
  }

  updateBeamBadges();
}

const beamScreenProjected = new THREE.Vector3();
const beamScreenForward = new THREE.Vector3();
const beamScreenToPoint = new THREE.Vector3();
const beamCorner = new THREE.Vector3();

function beamScreenBounds(metrics, viewportWidth, viewportHeight) {
  const axes = [metrics.lengthAxis, metrics.sectionAxisA, metrics.sectionAxisB];
  const half = [
    metrics.length / 2,
    (metrics.sectionExtentA ?? metrics.width) / 2,
    (metrics.sectionExtentB ?? metrics.depth) / 2,
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let cornerIndex = 0; cornerIndex < 8; cornerIndex++) {
    const signs = [
      cornerIndex & 1 ? 1 : -1,
      cornerIndex & 2 ? 1 : -1,
      cornerIndex & 4 ? 1 : -1,
    ];

    let x = metrics.center.x;
    let y = metrics.center.y;
    let z = metrics.center.z;

    for (let axisIndex = 0; axisIndex < 3; axisIndex++) {
      const distance = half[axisIndex] * signs[axisIndex];
      const axis = axes[axisIndex];
      x += axis[0] * distance;
      y += axis[1] * distance;
      z += axis[2] * distance;
    }

    beamCorner.set(x, y, z).project(camera);
    if (beamCorner.z < -1 || beamCorner.z > 1) return null;

    const screenX = (beamCorner.x * 0.5 + 0.5) * viewportWidth;
    const screenY = (-beamCorner.y * 0.5 + 0.5) * viewportHeight;
    if (screenX < minX) minX = screenX;
    if (screenX > maxX) maxX = screenX;
    if (screenY < minY) minY = screenY;
    if (screenY > maxY) maxY = screenY;
  }

  return { minX, maxX, minY, maxY };
}

function rectanglesOverlap(a, b) {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

function hideBeamLeader(item) {
  if (item.leader) item.leader.style.display = 'none';
  if (item.dot) item.dot.style.display = 'none';
}

function updateBeamBadges() {
  if (!beamBadgeNodes.length || state.walkMode || state.rulerMode) return;

  camera.updateMatrixWorld();
  camera.getWorldDirection(beamScreenForward);

  const width = window.innerWidth;
  const height = window.innerHeight;
  const placed = [];
  const gap = 22;
  const beamObstacles = beamBadgeNodes
    .map((item) => beamScreenBounds(item.metrics, width, height))
    .filter(Boolean)
    .map((bounds) => ({
      left: bounds.minX,
      right: bounds.maxX,
      top: bounds.minY,
      bottom: bounds.maxY,
    }));

  for (const item of beamBadgeNodes) {
    hideBeamLeader(item);

    beamScreenToPoint.copy(item.position).sub(camera.position);
    if (beamScreenToPoint.dot(beamScreenForward) <= 0) {
      item.node.style.display = 'none';
      continue;
    }

    const bounds = beamScreenBounds(item.metrics, width, height);
    if (!bounds) {
      item.node.style.display = 'none';
      continue;
    }

    if (bounds.maxX < 0 || bounds.minX > width || bounds.maxY < 0 || bounds.minY > height) {
      item.node.style.display = 'none';
      continue;
    }

    const badgeWidth = item.width || 160;
    const badgeHeight = item.height || 52;
    const centerX = THREE.MathUtils.clamp(
      (bounds.minX + bounds.maxX) / 2,
      8 + badgeWidth / 2,
      width - 8 - badgeWidth / 2,
    );
    const centerY = THREE.MathUtils.clamp(
      (bounds.minY + bounds.maxY) / 2,
      8 + badgeHeight / 2,
      height - 8 - badgeHeight / 2,
    );

    const candidates = [];
    const horizontalOffsets = [0, -90, 90, -180, 180];
    const verticalOffsets = [0, -60, 60, -120, 120];

    const topY = bounds.minY - gap;
    if (topY - badgeHeight >= 8) {
      for (const offsetX of horizontalOffsets) {
        const x = THREE.MathUtils.clamp(
          centerX + offsetX,
          8 + badgeWidth / 2,
          width - 8 - badgeWidth / 2,
        );
        candidates.push({
          x,
          y: topY,
          transform: 'translate(-50%, -100%)',
          rect: {
            left: x - badgeWidth / 2,
            right: x + badgeWidth / 2,
            top: topY - badgeHeight,
            bottom: topY,
          },
        });
      }
    }

    const bottomY = bounds.maxY + gap;
    if (bottomY + badgeHeight <= height - 8) {
      for (const offsetX of horizontalOffsets) {
        const x = THREE.MathUtils.clamp(
          centerX + offsetX,
          8 + badgeWidth / 2,
          width - 8 - badgeWidth / 2,
        );
        candidates.push({
          x,
          y: bottomY,
          transform: 'translate(-50%, 0)',
          rect: {
            left: x - badgeWidth / 2,
            right: x + badgeWidth / 2,
            top: bottomY,
            bottom: bottomY + badgeHeight,
          },
        });
      }
    }

    const rightX = bounds.maxX + gap;
    if (rightX + badgeWidth <= width - 8) {
      for (const offsetY of verticalOffsets) {
        const y = THREE.MathUtils.clamp(
          centerY + offsetY,
          8 + badgeHeight / 2,
          height - 8 - badgeHeight / 2,
        );
        candidates.push({
          x: rightX,
          y,
          transform: 'translate(0, -50%)',
          rect: {
            left: rightX,
            right: rightX + badgeWidth,
            top: y - badgeHeight / 2,
            bottom: y + badgeHeight / 2,
          },
        });
      }
    }

    const leftX = bounds.minX - gap;
    if (leftX - badgeWidth >= 8) {
      for (const offsetY of verticalOffsets) {
        const y = THREE.MathUtils.clamp(
          centerY + offsetY,
          8 + badgeHeight / 2,
          height - 8 - badgeHeight / 2,
        );
        candidates.push({
          x: leftX,
          y,
          transform: 'translate(-100%, -50%)',
          rect: {
            left: leftX - badgeWidth,
            right: leftX,
            top: y - badgeHeight / 2,
            bottom: y + badgeHeight / 2,
          },
        });
      }
    }

    const freeCandidates = candidates.filter((candidate) =>
      !beamObstacles.some((rectangle) => rectanglesOverlap(candidate.rect, rectangle)));

    if (!freeCandidates.length) {
      item.node.style.display = 'none';
      continue;
    }

    let target = null;
    for (const candidate of freeCandidates) {
      if (!placed.some((rectangle) => rectanglesOverlap(candidate.rect, rectangle))) {
        target = candidate;
        break;
      }
    }

    if (!target) target = freeCandidates[0];

    item.node.style.display = '';
    item.node.style.transform = target.transform;
    item.node.style.left = `${target.x}px`;
    item.node.style.top = `${target.y}px`;
    placed.push(target.rect);

    beamScreenToPoint.copy(item.position).sub(camera.position);
    if (beamScreenToPoint.dot(beamScreenForward) > 0) {
      beamScreenProjected.copy(item.position).project(camera);
      if (beamScreenProjected.z >= -1 && beamScreenProjected.z <= 1) {
        const anchorX = (beamScreenProjected.x * 0.5 + 0.5) * width;
        const anchorY = (-beamScreenProjected.y * 0.5 + 0.5) * height;
        if (anchorX >= 0 && anchorX <= width && anchorY >= 0 && anchorY <= height) {
          const badgeX = (target.rect.left + target.rect.right) / 2;
          const badgeY = (target.rect.top + target.rect.bottom) / 2;
          item.leader.setAttribute('x1', String(badgeX));
          item.leader.setAttribute('y1', String(badgeY));
          item.leader.setAttribute('x2', String(anchorX));
          item.leader.setAttribute('y2', String(anchorY));
          item.dot.setAttribute('cx', String(anchorX));
          item.dot.setAttribute('cy', String(anchorY));
          item.leader.style.display = '';
          item.dot.style.display = '';
        }
      }
    }
  }
}

// ---- 70-selection.js ----
function clearSelectionOutline() {
  const geometries = new Set();
  for (const child of [...selectionOutline.children]) {
    selectionOutline.remove(child);
    if (child.geometry) geometries.add(child.geometry);
  }
  for (const geometry of geometries) geometry.dispose();

  for (const child of [...selectionTint.children]) {
    selectionTint.remove(child);
  }

  selectionOutline.visible = false;
  selectionTint.visible = false;
}

function buildSelectionOutline(elements) {
  clearSelectionOutline();

  for (const element of elements) {
    const object = element.object;
    if (!object || !object.visible) continue;

    object.updateWorldMatrix(true, true);
    object.traverse((mesh) => {
      if (!mesh.isMesh || !mesh.geometry || !mesh.visible) return;

      const tint = new THREE.Mesh(mesh.geometry, selectionTintMaterial);
      tint.matrixAutoUpdate = false;
      tint.matrix.copy(mesh.matrixWorld);
      tint.renderOrder = 998;
      tint.frustumCulled = false;
      selectionTint.add(tint);

      const edges = new THREE.EdgesGeometry(mesh.geometry, 25);
      const position = edges.attributes.position;
      if (!position || position.count === 0) {
        edges.dispose();
        return;
      }

      const line = new THREE.LineSegments(edges, selectionEdgeMaterial);
      line.matrixAutoUpdate = false;
      line.matrix.copy(mesh.matrixWorld);
      line.renderOrder = 999;
      line.frustumCulled = false;
      selectionOutline.add(line);
    });
  }

  selectionOutline.visible = selectionOutline.children.length > 0;
  selectionTint.visible = selectionTint.children.length > 0;
}

function isElementSelected(element) {
  return state.selectedElements.includes(element);
}

function selectionLabel() {
  const list = state.selectedElements;
  if (!list.length) return '';
  if (list.length === 1) return list[0].displayName || list[0].name;
  return `${list.length} ${t('selected')}`;
}

function updateSelectionBar() {
  const label = selectionLabel();
  if (!label) {
    dom.selectionBar.classList.remove('visible');
    dom.selectionBar.setAttribute('aria-hidden', 'true');
    dom.selectionName.textContent = '';
    dom.selectionName.title = '';
    document.body.classList.remove('has-selection');
    return;
  }

  dom.selectionName.textContent = label;
  dom.selectionName.title = label;
  dom.selectionBar.classList.add('visible');
  dom.selectionBar.setAttribute('aria-hidden', 'false');
  document.body.classList.add('has-selection');
}

function refreshSelectionUI() {
  for (const element of state.elements) {
    element.row.classList.toggle('is-selected', isElementSelected(element));
  }

  for (const group of state.elementGroups) {
    let selected = 0;
    for (const element of group.elements) {
      if (isElementSelected(element)) selected++;
    }
    group.el.classList.toggle('has-selected', selected > 0);
    group.el.classList.toggle('all-selected', selected === group.elements.length && selected > 0);
  }

  buildSelectionOutline(state.selectedElements);
  updateSelectionBar();
  rebuildBeamBadges();
}

function revealElementInPanel(element) {
  if (!element || !element.row || !element.group) return;

  if (!state.panelOpen && window.innerWidth > 900 && !state.panelTouched) setPanelOpen(true, false);
  if (!state.panelOpen) return;

  if (dom.elementsSearch.value.trim() && element.row.classList.contains('search-hidden')) {
    dom.elementsSearch.value = '';
    applyElementSearch();
  }

  if (element.group.collapsed) setGroupCollapsed(element.group, false);

  const scrollToRow = () => {
    const list = dom.elementsList;
    if (!list || !element.row.isConnected) return;
    const rowRect = element.row.getBoundingClientRect();
    if (rowRect.height <= 0) return;
    const listRect = list.getBoundingClientRect();
    const target = list.scrollTop + rowRect.top - listRect.top - (list.clientHeight - rowRect.height) / 2;
    const maxScroll = Math.max(0, list.scrollHeight - list.clientHeight);
    list.scrollTop = THREE.MathUtils.clamp(target, 0, maxScroll);
  };

  scrollToRow();
  requestAnimationFrame(scrollToRow);
}

function selectElement(element, additive = false) {
  if (!element || !element.object.visible) return;
  clearFacadeSelection();

  if (additive) {
    if (isElementSelected(element)) {
      state.selectedElements = state.selectedElements.filter((item) => item !== element);
    } else {
      state.selectedElements = [...state.selectedElements, element];
    }
  } else {
    state.selectedElements = [element];
  }
  refreshSelectionUI();
  revealElementInPanel(element);
}

function selectGroup(group, additive = false) {
  const candidates = group.elements.filter((element) => element.object.visible);
  if (!candidates.length) return;

  if (additive) {
    const next = new Set(state.selectedElements);
    for (const element of candidates) next.add(element);
    state.selectedElements = Array.from(next);
  } else {
    state.selectedElements = candidates.slice();
  }
  refreshSelectionUI();
  revealElementInPanel(candidates[0]);
}

function clearSelection() {
  state.selectedElements = [];
  refreshSelectionUI();
}

function setHideMode(enabled, announce = true) {
  if (enabled && state.facadeMode) exitFacadeMode();
  state.hideMode = enabled;
  dom.canvas.classList.toggle('hide-mode', enabled);
  dom.canvas.style.cursor = enabled ? 'crosshair' : '';
  if (enabled) clearSelection();
  syncToolbar();

  if (announce && state.hasModel) {
    toast(
      enabled ? t('modeOn') : t('modeOff'),
      'info',
      3000,
    );
  }
}

function hideElementsInViewport(elements) {
  const list = (elements || []).filter((element) => element && element.object.visible);
  if (!list.length) return;

  const groups = new Set(list.map((element) => element.group));

  recordHistoryAction(t('historyHide'), () => {
    state.selectedElements = [];
    clearSelection();

    for (const element of list) {
      setElementVisible(element, false);
    }
    for (const group of groups) syncGroupState(group);
    updateVisibilitySummary();
  });

  const text = list.length === 1
    ? t('hiddenOne', { name: list[0].displayName || list[0].name })
    : t('hiddenMany', { n: list.length });

  toast(text, 'info', 6500, { label: t('undo'), onClick: undoHistory });
}

function hideElementInViewport(element) {
  hideElementsInViewport([element]);
}

function applyElementSearch() {
  const query = dom.elementsSearch.value.trim().toLocaleLowerCase('ru');
  dom.elementsList.classList.toggle('searching', Boolean(query));

  let matches = 0;
  for (const group of state.elementGroups) {
    const groupMatches = Boolean(query) && group.label.toLocaleLowerCase('ru').includes(query);
    let groupMatchesCount = 0;

    for (const element of group.elements) {
      const matchesElement = !query || groupMatches || element.nameLower.includes(query);
      element.row.classList.toggle('search-hidden', !matchesElement);
      if (matchesElement) groupMatchesCount++;
    }

    group.el.classList.toggle('search-hidden', groupMatchesCount === 0);
    matches += groupMatchesCount;
  }

  dom.elementsEmpty.hidden = matches > 0;
  if (query) {
    dom.elementsMeta.textContent = `${matches} ${t('of')} ${state.elements.length}`;
  } else {
    updatePanelMeta();
  }
}

function setPanelOpen(open, touched = true) {
  state.panelOpen = open;
  if (touched) state.panelTouched = true;

  dom.elementsPanel.classList.toggle('open', open);
  dom.elementsPanel.setAttribute('aria-hidden', String(!open));
  if (!open) dom.elementsSearch.blur();
  syncToolbar();
}

function toggleElementsPanel() {
  if (!state.hasModel) return;
  setPanelOpen(!state.panelOpen, true);
}

// ---- 80-elements-panel.js ----
function makeElementDescriptor(object, fallbackName) {
  const name = String(object.name || '').trim() || fallbackName;
  return {
    object,
    name,
    nameLower: name.toLocaleLowerCase('ru'),
    triangles: elementTriangles(object),
  };
}

function collectObjGroups(root) {
  const candidates = root.children.length ? Array.from(root.children) : [root];
  const groups = new Map();
  let fallbackIndex = 0;

  for (const child of candidates) {
    if (!child || !child.isObject3D) continue;

    const materialNames = elementMaterialNames(child);
    materialNames.sort((a, b) => ELEMENT_COLLATOR.compare(a, b));
    const typeLabel = materialNames.length ? materialNames.join(' · ') : 'Без материала';
    const typeKey = materialNames.length ? JSON.stringify(materialNames) : '__none__';

    if (!groups.has(typeKey)) {
      groups.set(typeKey, {
        key: typeKey,
        label: typeLabel,
        color: groupColor(typeLabel),
        elements: [],
        collapsed: true,
      });
    }

    groups.get(typeKey).elements.push(makeElementDescriptor(child, `Элемент ${++fallbackIndex}`));
  }

  const sortedGroups = Array.from(groups.values());
  sortedGroups.sort((a, b) => {
    const aSpecial = a.key === '__none__';
    const bSpecial = b.key === '__none__';
    if (aSpecial !== bSpecial) return aSpecial ? 1 : -1;
    return ELEMENT_COLLATOR.compare(a.label, b.label);
  });
  for (const group of sortedGroups) {
    group.elements.sort((a, b) => ELEMENT_COLLATOR.compare(a.name, b.name));
  }
  return sortedGroups;
}

function daeTypeName(name) {
  const raw = String(name || '').trim();
  if (!raw) return '';

  const parts = raw.split(/\s+/);
  if (parts.length % 2 === 0) {
    const half = parts.length / 2;
    const first = parts.slice(0, half).join(' ');
    const second = parts.slice(half).join(' ');
    if (first.toLocaleLowerCase() === second.toLocaleLowerCase()) return first;
  }
  return raw;
}

function collectDaeGroups(root) {
  const isRenderable = (object) => Boolean(object && (object.isMesh || object.isLine || object.isPoints));
  const meshCache = new WeakMap();

  const hasMesh = (object) => {
    if (!object || !object.isObject3D) return false;
    if (meshCache.has(object)) return meshCache.get(object);

    let found = isRenderable(object);
    if (!found) {
      for (const child of object.children) {
        if (hasMesh(child)) {
          found = true;
          break;
        }
      }
    }
    meshCache.set(object, found);
    return found;
  };

  const isLeafElement = (node) => {
    if (!node || !node.isGroup || !node.children.length) return false;

    let hasDirectMesh = false;
    let hasNestedMeshGroup = false;

    for (const child of node.children) {
      if (isRenderable(child)) hasDirectMesh = true;
      else if (child.isGroup && hasMesh(child)) hasNestedMeshGroup = true;
    }
    return hasDirectMesh && !hasNestedMeshGroup;
  };

  const collectElements = (node, output) => {
    for (const child of node.children) {
      if (isRenderable(child)) {
        output.push(child);
      } else if (child.isGroup && hasMesh(child)) {
        if (isLeafElement(child)) output.push(child);
        else collectElements(child, output);
      }
    }
  };

  let typeRoot = root;
  while (typeRoot.children.length === 1) {
    const child = typeRoot.children[0];
    if (!child.isGroup || !child.children.length || !hasMesh(child)) break;
    typeRoot = child;
  }

  const groups = [];
  let fallbackIndex = 0;

  const addGroup = (rawLabel, objects) => {
    if (!objects.length) return;
    const label = daeTypeName(rawLabel) || `Группа ${groups.length + 1}`;
    const elements = objects.map((object) => makeElementDescriptor(object, `Элемент ${++fallbackIndex}`));
    elements.sort((a, b) => ELEMENT_COLLATOR.compare(a.name, b.name));
    groups.push({
      key: `dae:${groups.length}`,
      label,
      color: groupColor(label),
      elements,
      collapsed: true,
    });
  };

  const typeNodes = typeRoot.children.filter((child) => child.isGroup && hasMesh(child));
  const directMeshes = typeRoot.children.filter(isRenderable);
  const allLeaves = typeNodes.length > 1 && typeNodes.every(isLeafElement);

  if (allLeaves) {
    const objects = [...typeNodes, ...directMeshes];
    addGroup(typeRoot.name, objects);
  } else if (typeNodes.length) {
    for (const typeNode of typeNodes) {
      const elements = [];
      collectElements(typeNode, elements);
      addGroup(typeNode.name, elements);
    }
    if (directMeshes.length) addGroup(typeRoot.name, directMeshes);
  } else {
    const elements = [];
    collectElements(typeRoot, elements);
    if (elements.length) addGroup(typeRoot.name, elements);
  }

  if (!groups.length) {
    const elements = [];
    root.traverse((object) => {
      if (isRenderable(object)) elements.push(object);
    });
    addGroup(root.name || 'Модель', elements);
  }

  return groups;
}

function buildElementsPanel(root, panelMode = 'obj') {
  exitFacadeMode();
  clearFacadeRows();
  resetHistory();
  clearSelection();
  dom.elementsList.replaceChildren();
  dom.elementsSearch.value = '';
  dom.elementsList.classList.remove('searching');
  dom.elementsEmpty.hidden = true;

  state.elements = [];
  state.elementGroups = [];
  resetMeshBaseMaterials();
  rememberMeshBaseMaterials(root);

  let panelGroups = panelMode === 'dae' ? collectDaeGroups(root) : collectObjGroups(root);
  dom.elementsGroupNote.textContent = panelMode === 'dae' ? t('byDae') : t('byMaterial');

  const osbElements = [];
  panelGroups = panelGroups.filter((group) => {
    const remaining = [];
    for (const element of group.elements) {
      if (/^board(?:$|[^a-z])/i.test(element.name)) osbElements.push(element);
      else remaining.push(element);
    }
    group.elements = remaining;
    return remaining.length > 0;
  });
  if (osbElements.length) {
    panelGroups.unshift({
      key: 'osb',
      label: 'OSB',
      color: groupColor('OSB'),
      elements: osbElements,
      collapsed: true,
    });
  }

  const seenNames = new Map();
  for (const group of panelGroups) {
    for (const element of group.elements) {
      const seen = seenNames.get(element.name) || 0;
      seenNames.set(element.name, seen + 1);
      element.displayName = seen === 0 ? element.name : `${element.name} · ${seen + 1}`;
    }
  }

  const fragment = document.createDocumentFragment();

  panelGroups.forEach((group, groupIndex) => {
    const groupEl = document.createElement('div');
    groupEl.className = 'element-group';
    groupEl.dataset.group = String(groupIndex);
    groupEl.setAttribute('role', 'listitem');

    const head = document.createElement('div');
    head.className = 'element-group-head';

    const caret = document.createElement('button');
    caret.type = 'button';
    caret.className = 'group-caret';
    caret.setAttribute('aria-expanded', 'true');
    caret.setAttribute('aria-label', `Свернуть группу ${group.label}`);
    const caretSvg = document.createElementNS(SVG_NAMESPACE, 'svg');
    caretSvg.setAttribute('viewBox', '0 0 24 24');
    caretSvg.setAttribute('aria-hidden', 'true');
    const caretUse = document.createElementNS(SVG_NAMESPACE, 'use');
    caretUse.setAttribute('href', '#i-chevron');
    caretSvg.append(caretUse);
    caret.append(caretSvg);

    const dot = document.createElement('span');
    dot.className = 'group-dot';
    dot.style.background = group.color;
    dot.style.color = group.color;

    const groupName = document.createElement('span');
    groupName.className = 'group-name';
    groupName.textContent = group.label;
    groupName.title = group.label;

    const count = document.createElement('span');
    count.className = 'group-count';
    count.textContent = String(group.elements.length);

    const groupEye = makeEyeControl();
    groupEye.button.classList.add('group-eye');

    const shaderButton = document.createElement('button');
    shaderButton.type = 'button';
    shaderButton.className = 'group-shader-btn';
    shaderButton.textContent = t('groupShader');
    shaderButton.title = `${t('groupShaderHint')}: ${group.label}`;
    shaderButton.setAttribute('aria-label', `${t('groupShaderHint')}: ${group.label}`);
    shaderButton.setAttribute('aria-expanded', 'false');

    head.append(caret, dot, groupName, count, shaderButton, groupEye.button);

    const items = document.createElement('div');
    items.className = 'element-items';
    items.setAttribute('role', 'list');

    const groupState = {
      ...group,
      el: groupEl,
      caret,
      countEl: count,
      eye: groupEye.button,
      eyeUse: groupEye.use,
      itemsEl: items,
      shaderButton,
    };
    const shaderPanel = createGroupShaderPanel(groupState);
    groupState.shaderButton = shaderButton;

    group.elements.forEach((element) => {
      const index = state.elements.length;
      const row = document.createElement('div');
      row.className = 'element-item';
      row.dataset.element = String(index);
      row.setAttribute('role', 'listitem');

      const name = document.createElement('span');
      name.className = 'element-name';
      name.textContent = element.displayName || element.name;
      name.title = element.displayName || element.name;

      const triangles = document.createElement('span');
      triangles.className = 'element-tris';
      triangles.textContent = formatTriangles(element.triangles);
      triangles.title = `${INTEGER.format(element.triangles)} треугольников`;

      const focus = makeFocusControl();
      focus.classList.add('item-focus');
      focus.setAttribute('aria-label', `${t('focusElement')}: ${name.textContent}`);
      focus.title = t('focusElement');
      focus.addEventListener('click', (event) => {
        event.stopPropagation();
        focusObjects([element.object]);
      });

      const eye = makeEyeControl();
      eye.button.classList.add('item-eye');
      eye.use.setAttribute('href', '#i-eye');

      row.append(name, triangles, focus, eye.button);
      items.append(row);

      element.row = row;
      element.eye = eye.button;
      element.eyeUse = eye.use;
      element.group = groupState;
      state.elements.push(element);
    });

    groupEl.append(head, shaderPanel, items);
    fragment.append(groupEl);
    if (groupState.collapsed) setGroupCollapsed(groupState, true);
    syncGroupShaderUi(groupState);
    state.elementGroups.push(groupState);
  });

  dom.elementsList.append(fragment);
  dom.elementsCount.textContent = INTEGER.format(state.elements.length);
  dom.elementsEmpty.hidden = state.elements.length > 0;
  dom.elementsEmpty.textContent = state.elements.length ? t('none') : t('noElements');

  state.elementByObject = new WeakMap();
  for (const element of state.elements) {
    element.object.visible = true;
    state.elementByObject.set(element.object, element);
    updateElementRow(element);
  }
  for (const group of state.elementGroups) {
    syncGroupState(group);
  }
  updateVisibilitySummary();

  const complex = state.elementGroups.length > 1 || state.elements.length > 8;
  const autoOpen = !state.panelTouched && window.innerWidth > 900 && complex;
  setPanelOpen(autoOpen ? true : state.panelOpen, false);
  prepareFacadeTargets();
}

function isBatchableMesh(mesh) {
  if (!mesh || !mesh.isMesh || mesh.isSkinnedMesh || mesh.isInstancedMesh) return false;
  if (!mesh.geometry || !mesh.geometry.attributes.position) return false;
  if (Array.isArray(mesh.material) || !mesh.material) return false;
  if (mesh.geometry.morphAttributes && Object.keys(mesh.geometry.morphAttributes).length) return false;

  const drawCount = mesh.geometry.drawRange?.count ?? Infinity;
  if (Number.isFinite(drawCount) && drawCount < mesh.geometry.attributes.position.count) return false;

  return true;
}

function elementBatchMeshes(element) {
  const meshes = [];
  let batchable = true;

  element.object.traverse((child) => {
    if (!child.isMesh) return;
    if (!isBatchableMesh(child)) {
      batchable = false;
      return;
    }
    meshes.push(child);
  });

  return batchable && meshes.length ? meshes : null;
}

function batchLayoutKey(mesh) {
  const geometry = mesh.geometry;
  const attributes = Object.keys(geometry.attributes).sort().map((name) => {
    const attribute = geometry.attributes[name];
    const arrayType = attribute.isInterleavedBufferAttribute
      ? 'interleaved'
      : attribute.array?.constructor?.name || 'unknown';
    return `${name}:${attribute.itemSize}:${attribute.normalized ? 1 : 0}:${arrayType}`;
  }).join(',');

  return `${mesh.material.uuid}|${geometry.index ? 'indexed' : 'plain'}|${attributes}`;
}

function buildBatchedModel() {
  const groups = new Map();
  const batchedElements = [];
  const unbatchedElements = [];

  for (const element of state.elements) {
    element.batchRefs = [];
    const meshes = elementBatchMeshes(element);

    if (!meshes) {
      unbatchedElements.push(element);
      continue;
    }

    batchedElements.push(element);
    for (const mesh of meshes) {
      const key = batchLayoutKey(mesh);
      let group = groups.get(key);
      if (!group) {
        group = { material: mesh.material, meshes: [] };
        groups.set(key, group);
      }
      group.meshes.push({ mesh, element });
    }
  }

  state.batches = [];
  state.unbatchedElements = unbatchedElements;
  state.elementByBatch = new WeakMap();
  state.batchSources = new WeakMap();

  if (!batchedElements.length) return;

  modelHolder.updateMatrixWorld(true);

  for (const group of groups.values()) {
    let vertexCount = 0;
    let indexCount = 0;

    for (const item of group.meshes) {
      const geometry = item.mesh.geometry;
      geometry.computeBoundingSphere();
      vertexCount += geometry.attributes.position.count;
      if (geometry.index) indexCount += geometry.index.count;
    }

    const batch = new THREE.BatchedMesh(group.meshes.length, vertexCount, indexCount, group.material);
    batch.name = `Batch: ${group.material.name || 'material'}`;
    batch.perObjectFrustumCulled = true;
    batch.sortObjects = Boolean(group.material.transparent);
    batch.castShadow = shadowsActive();
    batch.receiveShadow = shadowsActive();

    state.batches.push(batch);
    modelHolder.add(batch);

    const elements = new Array(group.meshes.length);
    const sources = new Array(group.meshes.length);

    for (const { mesh, element } of group.meshes) {
      const geometryId = batch.addGeometry(mesh.geometry);
      const instanceId = batch.addInstance(geometryId);
      elements[instanceId] = element;
      sources[instanceId] = { mesh, element };
      element.batchRefs.push({ batch, instanceId });
    }

    state.elementByBatch.set(batch, elements);
    state.batchSources.set(batch, sources);
  }

  for (const element of batchedElements) {
    modelSources.attach(element.object);
  }
  modelSources.updateMatrixWorld(true);

  for (const batch of state.batches) {
    const sources = state.batchSources.get(batch);
    for (let index = 0; index < sources.length; index++) {
      batch.setMatrixAt(index, sources[index].mesh.matrixWorld);
    }
    batch.computeBoundingSphere();
  }
}

function resetBatchedModel() {
  for (const batch of state.batches) {
    batch.removeFromParent();
    batch.dispose();
  }

  for (const element of state.elements) {
    element.batchRefs = [];
    if (element.object.parent === modelSources) {
      modelHolder.attach(element.object);
    }
  }

  state.batches = [];
  state.unbatchedElements = state.elements.slice();
  state.batchSources = null;
  state.elementByBatch = null;
}

function collectMaterialTextures(material, textures) {
  if (!material) return;
  for (const key of Object.keys(material)) {
    const value = material[key];
    if (value && value.isTexture) textures.add(value);
  }
}

function disposeObject(root) {
  const materials = new Set();
  const textures = new Set();

  root.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (!child.material) return;
    const list = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of list) materials.add(material);
  });

  for (const material of materials) {
    collectMaterialTextures(material, textures);
    material.dispose();
  }
  for (const texture of textures) texture.dispose();

  root.removeFromParent();
}

function clearModel() {
  disposeAllGroupShaderResources();
  const batchTextures = new Set();
  for (const batch of state.batches) {
    const material = batch.material;
    batch.removeFromParent();
    batch.dispose();
    collectMaterialTextures(material, batchTextures);
    material?.dispose?.();
  }
  for (const texture of batchTextures) texture.dispose();
  state.batches = [];

  while (modelHolder.children.length) {
    disposeObject(modelHolder.children[0]);
  }

  while (modelSources.children.length) {
    const child = modelSources.children[0];
    child.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
    });
    child.removeFromParent();
  }

  state.batches = [];
  state.unbatchedElements = [];
  state.batchSources = null;
  state.elementByBatch = null;
}

function updateStage(radius) {
  const discScale = radius * 8;
  stageDisc.scale.setScalar(discScale);
  stageDisc.position.y = -radius * 0.0025;

  const footprintX = Math.max(state.size.x, radius * 0.16);
  const footprintZ = Math.max(state.size.z, radius * 0.16);
  contactShadow.scale.set(footprintX * 1.62, footprintZ * 1.62, 1);
  contactShadow.position.set(footprintX * 0.08, -radius * 0.001, footprintZ * 0.22);

  const catcherSize = Math.max(radius * 4, 1);
  shadowCatcher.scale.set(catcherSize, catcherSize, 1);
  shadowCatcher.position.set(0, -radius * 0.0005, 0);

  if (gridHelper) {
    gridHelper.removeFromParent();
    gridHelper.geometry.dispose();
    gridHelper.material.dispose();
    gridHelper = null;
  }

  gridHelper = new THREE.GridHelper(radius * 14, 70, 0x53617a, 0x2b3442);
  gridHelper.material.transparent = true;
  gridHelper.material.opacity = 0.55;
  gridHelper.material.depthWrite = false;
  gridHelper.renderOrder = 2;
  gridHelper.position.y = -radius * 0.0004;
  gridHelper.visible = state.grid;
  stageGroup.add(gridHelper);
  stageGroup.visible = true;
  refreshShadowDecorations();
}

function updateLights(radius, height) {
  const center = new THREE.Vector3(0, height * 0.45, 0);
  keyTarget.position.copy(center);

  keyLight.position.set(
    center.x - radius * 1.8,
    center.y + radius * 2.1,
    center.z + radius * 1.9,
  );
  fillLight.position.set(radius * 3.1, center.y + radius * 1.4, radius * 2.1);
  fillLight.intensity = 0.8;

  rimLight.position.set(-radius * 2.8, center.y + radius * 2.1, -radius * 3.3);
  rimLight.intensity = 1.45;

  hemiLight.intensity = 0.34;
  updateShadowCamera();
}

function computeFit() {
  const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
  const tanVertical = Math.tan(halfFov);
  const tanHorizontal = tanVertical * camera.aspect;

  const target = new THREE.Vector3(0, state.height * 0.5, 0);
  const direction = new THREE.Vector3(1, 0.68, 1.15).normalize();
  const elevation = Math.asin(direction.y);
  const horizontal = Math.cos(elevation);
  const startYaw = Math.atan2(direction.x, direction.z);

  const halfX = Math.max(state.size.x * 0.5, 0.0001);
  const halfY = Math.max(state.height * 0.5, 0.0001);
  const halfZ = Math.max(state.size.z * 0.5, 0.0001);
  const up = new THREE.Vector3(0, 1, 0);
  const rel = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const cameraUp = new THREE.Vector3();

  let distance = 0;
  const steps = 32;

  for (let i = 0; i < steps; i++) {
    const yaw = startYaw + (i / steps) * Math.PI * 2;
    dir.set(Math.sin(yaw) * horizontal, Math.sin(elevation), Math.cos(yaw) * horizontal);
    forward.copy(dir).negate();
    right.crossVectors(forward, up).normalize();
    cameraUp.crossVectors(right, forward).normalize();

    for (const x of [-halfX, halfX]) {
      for (const y of [-halfY, halfY]) {
        for (const z of [-halfZ, halfZ]) {
          rel.set(x, y, z);
          const required = rel.dot(dir) + Math.max(
            Math.abs(rel.dot(right)) / tanHorizontal,
            Math.abs(rel.dot(cameraUp)) / tanVertical,
          );
          if (required > distance) distance = required;
        }
      }
    }
  }

  distance = Math.max(distance, state.radius * 0.1) * 1.18;
  if (camera.aspect < 0.8) distance *= 1.2;
  const position = target.clone().addScaledVector(direction, distance);

  return { position, target, distance };
}

function applyCameraLimits() {
  camera.near = Math.max(state.radius * 0.0015, 0.00005);
  camera.far = Math.max(state.radius * 160, 20);
  camera.updateProjectionMatrix();

  controls.minDistance = 0.000001;
  controls.maxDistance = 1e9;
  controls.maxTargetRadius = 1e9;
}

function clearZoomTracking() {
  state.zoomTargetDistance = null;
  state.zoomAnchor = null;
  state.zoomStartCameraOffset = null;
  state.zoomStartTargetOffset = null;
  state.zoomStartDistance = 0;
  state.zoomStartedAt = 0;
}

function updateCameraClipPlanes() {
  if (!state.hasModel) return;

  const distance = camera.position.distanceTo(controls.target);
  const near = Math.max(distance * 0.001, 0.000001);
  const far = Math.max(distance * 10, state.radius * 200, 100);

  const nearChanged = Math.abs(camera.near - near) > Math.max(near * 0.01, 1e-9);
  const farChanged = Math.abs(camera.far - far) > Math.max(far * 0.01, 1e-6);
  if (nearChanged || farChanged) {
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
  }
}

function flyTo(position, target, duration = 950) {
  clearZoomTracking();
  state.pivotTween = null;
  state.customOrbit = null;
  if (REDUCED_MOTION || duration <= 0) {
    camera.position.copy(position);
    controls.target.copy(target);
    controls.update();
    state.tween = null;
    return;
  }

  state.tween = {
    fromPosition: camera.position.clone(),
    toPosition: position.clone(),
    fromTarget: controls.target.clone(),
    toTarget: target.clone(),
    start: performance.now(),
    duration,
  };
}

function focusObjects(objects, animate = true) {
  const list = (Array.isArray(objects) ? objects : [objects]).filter(Boolean);
  if (!list.length) return;

  const box = new THREE.Box3();
  for (const object of list) box.expandByObject(object);
  if (box.isEmpty()) return;

  const target = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const direction = camera.position.clone().sub(controls.target);
  if (direction.lengthSq() < 1e-8) direction.set(1, 0.68, 1.15);
  direction.normalize();

  const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
  const tanVertical = Math.tan(halfFov);
  const tanHorizontal = tanVertical * camera.aspect;
  const up = new THREE.Vector3(0, 1, 0);
  const forward = direction.clone().negate();
  const right = new THREE.Vector3().crossVectors(forward, up);
  if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
  right.normalize();
  const cameraUp = new THREE.Vector3().crossVectors(right, forward).normalize();

  const half = size.clone().multiplyScalar(0.5);
  const rel = new THREE.Vector3();
  let distance = 0;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        rel.set(half.x * sx, half.y * sy, half.z * sz);
        const required = rel.dot(direction) + Math.max(
          Math.abs(rel.dot(right)) / tanHorizontal,
          Math.abs(rel.dot(cameraUp)) / tanVertical,
        );
        if (required > distance) distance = required;
      }
    }
  }

  distance = Math.max(distance * 1.2, 0.8);
  if (camera.aspect < 0.8) distance *= 1.15;
  const position = target.clone().addScaledVector(direction, distance);
  applyCameraLimits();
  state.userInteracted = false;
  flyTo(position, target, animate ? 620 : 0);
}

function resetView(animate = true) {
  if (!state.hasModel) return;
  const fit = computeFit();
  applyCameraLimits();
  state.userInteracted = false;
  flyTo(fit.position, fit.target, animate ? 900 : 0);
}

function syncToolbar() {
  dom.btnRotate.classList.toggle('active', state.autoRotate);
  dom.btnWire.classList.toggle('active', state.wireframe);
  dom.btnGrid.classList.toggle('active', state.grid);
  dom.btnElements.classList.toggle('active', state.panelOpen);
  dom.btnHideMode.classList.toggle('active', state.hideMode);
  dom.btnRuler.classList.toggle('active', state.rulerMode);
  dom.btnRuler.setAttribute('aria-pressed', String(state.rulerMode));
  dom.btnWalk.classList.toggle('active', state.walkMode);
  dom.btnWalk.setAttribute('aria-pressed', String(state.walkMode));
  dom.btnRotate.setAttribute('aria-pressed', String(state.autoRotate));
  dom.btnWire.setAttribute('aria-pressed', String(state.wireframe));
  dom.btnGrid.setAttribute('aria-pressed', String(state.grid));
  dom.btnElements.setAttribute('aria-pressed', String(state.panelOpen));
  dom.btnHideMode.setAttribute('aria-pressed', String(state.hideMode));
}

function detectFloorLevel(object) {
  object.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(object);
  if (bounds.isEmpty()) return 0;

  const height = bounds.max.y - bounds.min.y;
  if (height <= 1e-9) return bounds.min.y;

  const lowLimit = bounds.min.y + height * 0.3;
  const bucketSize = Math.max(height * 0.002, 1e-5);
  const buckets = new Map();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  object.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;
    const position = mesh.geometry.attributes.position;
    const index = mesh.geometry.index;
    const triangles = index ? index.count / 3 : position.count / 3;

    for (let t = 0; t < triangles; t++) {
      const ia = index ? index.getX(t * 3) : t * 3;
      const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      a.fromBufferAttribute(position, ia).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(position, ib).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(position, ic).applyMatrix4(mesh.matrixWorld);

      ab.subVectors(b, a);
      ac.subVectors(c, a);
      cross.crossVectors(ab, ac);
      const doubleArea = cross.length();
      if (doubleArea < 1e-9) continue;
      if (cross.y / doubleArea < 0.75) continue;

      const centerY = (a.y + b.y + c.y) / 3;
      if (centerY > lowLimit) continue;

      const key = Math.round(centerY / bucketSize);
      buckets.set(key, (buckets.get(key) || 0) + doubleArea * 0.5);
    }
  });

  let bestKey = null;
  let bestArea = 0;
  for (const [key, area] of buckets) {
    if (area > bestArea) {
      bestArea = area;
      bestKey = key;
    }
  }

  if (bestKey === null) return bounds.min.y;
  const footprint = Math.max((bounds.max.x - bounds.min.x) * (bounds.max.z - bounds.min.z), 1e-6);
  if (bestArea < footprint * 0.02) return bounds.min.y;
  return bestKey * bucketSize;
}

function commitModel(object, modelFile, info, urls, materialMode, materials, panelMode = 'obj') {
  const previousUrls = state.objectUrls;

  clearModel();
  modelHolder.add(object);
  state.materials = materials;
  state.modelType = panelMode;

  state.objectUrls = urls;
  for (const url of previousUrls) URL.revokeObjectURL(url);

  state.hasModel = true;
  state.fileName = modelFile.name;
  state.radius = info.radius;
  state.height = info.height;
  state.size.copy(info.size);
  state.groundY = detectFloorLevel(object);
  state.userInteracted = false;

  const heavy = info.triangles > 1500000 || info.meshes > 2500;
  state.maxPixelRatio = heavy ? 1.25 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, state.maxPixelRatio));
  renderer.setSize(dom.canvas.clientWidth || window.innerWidth, dom.canvas.clientHeight || window.innerHeight, false);
  resizeGraphicsComposer();
  if (heavy) state.autoRotate = false;

  updateStage(info.radius);
  updateLights(info.radius, info.height);
  applyCameraLimits();

  scene.fog.near = info.radius * 4.2;
  scene.fog.far = info.radius * 18;

  const fit = computeFit();
  const introDistance = fit.distance * 1.16;
  camera.position.copy(fit.target).addScaledVector(
    fit.position.clone().sub(fit.target).normalize(),
    introDistance,
  );
  controls.target.copy(fit.target);
  controls.update();
  flyTo(fit.position, fit.target, 1050);

  dom.fileName.textContent = modelFile.name;
  state.fileSize = modelFile.size;
  state.materialModeKey = materialMode.includes('DAE') ? 'materialsDae' : materialMode.includes('MTL') ? 'materialsMtl' : 'studioMaterial';
  state.meshCount = info.meshes;
  updateFileSub();
  dom.statTris.textContent = INTEGER.format(info.triangles);
  dom.statVerts.textContent = INTEGER.format(info.vertices);
  dom.statMeshes.textContent = INTEGER.format(info.meshes);
  dom.meshWord.textContent = countWord(info.meshes, 'mesh');
  dom.dimensions.textContent =
    `${formatDimension(info.size.x)} × ${formatDimension(info.size.y)} × ${formatDimension(info.size.z)}`;

  document.title = `${modelFile.name} — DAE Studio`;
  decoGroup.visible = false;
  document.body.classList.add('has-model');
  dom.emptyState.setAttribute('aria-hidden', 'true');
  for (const button of [dom.btnElements, dom.btnHideMode, dom.btnReset, dom.btnRotate, dom.btnWire, dom.btnGrid, dom.btnRuler, dom.btnWalk, dom.btnShot]) {
    button.disabled = false;
  }
  syncToolbar();
  buildElementsPanel(object, panelMode);
  try {
    buildBatchedModel();
  } catch (error) {
    console.warn('Batching failed; using standard rendering.', error);
    resetBatchedModel();
  }
  applyModelShadowFlags(object);
  for (const batch of state.batches) {
    batch.castShadow = shadowsActive();
    batch.receiveShadow = shadowsActive();
  }
  refreshShadowDecorations();
}

function createAssetManager(files, urls, blobUrls) {
  const filesByName = new Map();

  for (const file of files) {
    const key = file.name.toLowerCase();
    if (!filesByName.has(key)) filesByName.set(key, file);
  }

  const manager = new THREE.LoadingManager();
  manager.addHandler(/\.tga$/i, new TGALoader(manager));

  manager.setURLModifier((url) => {
    if (!url || url.startsWith('blob:') || url.startsWith('data:')) return url;
    let decoded = url;
    try {
      decoded = decodeURIComponent(url);
    } catch {
      // Keep the original URL if decoding fails.
    }
    const path = decoded.split(/[?#]/)[0];
    const name = baseName(path);
    const file = filesByName.get(name);
    if (file) {
      if (!blobUrls.has(file)) {
        const blobUrl = URL.createObjectURL(file);
        blobUrls.set(file, blobUrl);
        urls.push(blobUrl);
      }
      return blobUrls.get(file);
    }
    if (IMAGE_FILE.test(name)) {
      state.missingTextures.add(path.split(/[\\/]/).pop());
      return MISSING_TEXTURE;
    }
    return url;
  });

  manager.onError = (url) => {
    if (typeof url === 'string' && !url.startsWith('data:')) {
      state.missingTextures.add(url.split(/[?#]/)[0].split(/[\\/]/).pop());
    }
  };

  return manager;
}

async function loadObjModel(objFile, files) {
  state.loading = true;
  state.missingTextures = new Set();
  const urls = [];
  const blobUrls = new Map();
  const manager = createAssetManager(files, urls, blobUrls);

  showLoader(objFile);
  setLoaderStatus('Чтение файла');

  let objText = '';
  try {
    objText = await readTextFile(objFile, (progress) => {
      setRing(progress, false);
    });

    setRing(100, false);
    setRing(0, true);
    setLoaderStatus('Разбор геометрии');
    await nextPaint();

    const header = objText.slice(0, 65536);
    const mtlReference = header.match(/^\s*mtllib\s+(.+?)\s*$/mi);
    const mtlFiles = files.filter((file) => /\.mtl$/i.test(file.name));
    let mtlFile = null;

    if (mtlReference) {
      const wanted = baseName(mtlReference[1].trim());
      mtlFile = mtlFiles.find((file) => file.name.toLowerCase() === wanted) || null;
    }
    if (!mtlFile && mtlFiles.length) mtlFile = mtlFiles[0];

    let materialCreator = null;
    let overrides = new Map();
    let materialMode = 'студийный материал';

    if (mtlFile) {
      setLoaderStatus('Материалы и текстуры');
      try {
        const mtlText = await mtlFile.text();
        overrides = parsePbrOverrides(mtlText);
        const mtlLoader = new MTLLoader(manager);
        materialCreator = mtlLoader.parse(mtlText, '');
        materialCreator.preload();
        materialMode = 'материалы MTL';
      } catch (error) {
        console.warn('Не удалось разобрать MTL:', error);
        materialCreator = null;
        materialMode = 'студийный материал';
      }
    }

    setLoaderStatus('Сборка модели');
    await nextPaint();

    const objLoader = new OBJLoader(manager);
    if (materialCreator) objLoader.setMaterials(materialCreator);

    const object = objLoader.parse(objText);
    objText = '';

    prepareMeshes(object);

    const nextMaterials = materialCreator
      ? applyMtlMaterials(object, overrides)
      : applyClay(object);

    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    if (bounds.isEmpty()) {
      throw new Error('В файле не найдено геометрии');
    }

    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    object.position.x -= center.x;
    object.position.y -= bounds.min.y;
    object.position.z -= center.z;
    object.updateMatrixWorld(true);

    const finalBounds = new THREE.Box3().setFromObject(object);
    if (finalBounds.isEmpty()) {
      throw new Error('В файле не найдено геометрии');
    }
    const sphere = finalBounds.getBoundingSphere(new THREE.Sphere());
    const stats = countStats(object);
    if (stats.meshes === 0) {
      throw new Error('В файле не найдено полигональных мешей');
    }

    setLoaderStatus('Подготовка сцены');

    const info = {
      ...stats,
      size,
      radius: Math.max(sphere.radius, 0.0001),
      height: Math.max(size.y, 0.0001),
    };

    commitModel(object, objFile, info, urls, materialMode, nextMaterials, 'obj');
    state.currentModelFile = objFile;
    state.currentFiles = files.slice();

    const missingCount = state.missingTextures.size;
    const mtlProblem = !materialCreator && Boolean(mtlReference || mtlFile);
    state.materialsIncomplete = missingCount > 0 || mtlProblem;
    dom.fileWarning.hidden = !state.materialsIncomplete;
    if (missingCount > 0) {
      dom.fileWarningText.textContent = `Не хватает текстур: ${missingCount}`;
    } else if (mtlProblem) {
      dom.fileWarningText.textContent = mtlFile ? 'MTL не удалось прочитать' : 'MTL и текстуры не выбраны';
    }

    hideLoader();

    const warnings = [];
    if (!materialCreator && mtlReference && !mtlFile) {
      warnings.push('В наборе нет MTL — включён нейтральный студийный материал.');
    }
    if (!materialCreator && mtlFile) {
      warnings.push('MTL не удалось разобрать — включён нейтральный материал.');
    }
    if (missingCount > 0) {
      const names = Array.from(state.missingTextures);
      const shown = names.slice(0, 3).join(', ');
      const tail = names.length > 3 ? ` и ещё ${names.length - 3}` : '';
      warnings.push(`В наборе нет текстур: ${shown}${tail}. Откройте папку целиком или добавьте файлы.`);
    }
    if (warnings.length) {
      toast(warnings.join(' '), 'warn', 7800);
    }
    return true;
  } catch (error) {
    console.error(error);
    hideLoader();
    for (const url of urls) URL.revokeObjectURL(url);
    toast(
      `Не удалось открыть модель. ${error && error.message ? error.message : 'Проверьте, что файл является корректным OBJ.'}`,
      'error',
      8000,
    );
    return false;
  } finally {
    state.loading = false;
  }
}

async function loadDaeModel(daeFile, files) {
  state.loading = true;
  state.missingTextures = new Set();
  const urls = [];
  const blobUrls = new Map();
  const manager = createAssetManager(files, urls, blobUrls);

  showLoader(daeFile);
  setLoaderStatus('Чтение DAE');

  try {
    const daeText = await readTextFile(daeFile, (progress) => {
      setRing(progress, false);
    });

    setRing(100, false);
    setRing(0, true);
    setLoaderStatus('Разбор COLLADA');
    await nextPaint();

    const collada = new ColladaLoader(manager).parse(daeText, '');
    if (!collada || !collada.scene) {
      throw new Error('В DAE не найдена сцена');
    }

    const object = new THREE.Group();
    object.name = daeFile.name;
    object.add(collada.scene);
    object.updateMatrixWorld(true);

    prepareMeshes(object);

    setLoaderStatus('Материалы и текстуры');
    await nextPaint();
    const nextMaterials = applyMtlMaterials(object, new Map());

    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    if (bounds.isEmpty()) {
      throw new Error('В DAE не найдено геометрии');
    }

    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    object.position.x -= center.x;
    object.position.y -= bounds.min.y;
    object.position.z -= center.z;
    object.updateMatrixWorld(true);

    const finalBounds = new THREE.Box3().setFromObject(object);
    if (finalBounds.isEmpty()) {
      throw new Error('В DAE не найдено геометрии');
    }

    const sphere = finalBounds.getBoundingSphere(new THREE.Sphere());
    const stats = countStats(object);
    if (stats.meshes === 0) {
      throw new Error('В DAE не найдено полигональных мешей');
    }

    setLoaderStatus('Подготовка сцены');

    const info = {
      ...stats,
      size,
      radius: Math.max(sphere.radius, 0.0001),
      height: Math.max(size.y, 0.0001),
    };

    commitModel(object, daeFile, info, urls, 'материалы DAE', nextMaterials, 'dae');
    state.currentModelFile = daeFile;
    state.currentFiles = files.slice();

    const missingCount = state.missingTextures.size;
    state.materialsIncomplete = missingCount > 0;
    dom.fileWarning.hidden = !state.materialsIncomplete;
    if (missingCount > 0) {
      dom.fileWarningText.textContent = `Не хватает текстур: ${missingCount}`;
    }

    hideLoader();

    if (missingCount > 0) {
      const names = Array.from(state.missingTextures);
      const shown = names.slice(0, 3).join(', ');
      const tail = names.length > 3 ? ` и ещё ${names.length - 3}` : '';
      toast(`В наборе нет текстур: ${shown}${tail}. Откройте папку целиком или добавьте файлы.`, 'warn', 7800);
    }
    return true;
  } catch (error) {
    console.error(error);
    hideLoader();
    for (const url of urls) URL.revokeObjectURL(url);
    toast(
      `Не удалось открыть модель. ${error && error.message ? error.message : 'Проверьте, что файл является корректным DAE.'}`,
      'error',
      8000,
    );
    return false;
  } finally {
    state.loading = false;
  }
}

async function loadModel(modelFile, files) {
  if (/\.dae$/i.test(modelFile.name)) {
    return loadDaeModel(modelFile, files);
  }
  return loadObjModel(modelFile, files);
}

function isSupportedFile(file) {
  return SUPPORTED_FILE.test(file.name);
}

async function collectDroppedFiles(dataTransfer) {
  const entries = [];
  if (dataTransfer.items) {
    for (const item of Array.from(dataTransfer.items)) {
      if (item.kind !== 'file') continue;
      const entry = item.webkitGetAsEntry?.();
      if (entry) entries.push(entry);
    }
  }

  if (entries.length) {
    const collected = [];
    try {
      for (const entry of entries) {
        await walkEntry(entry, collected);
      }
    } catch (error) {
      console.warn('?? ??????? ????????? ????? ???????????? ??????:', error);
    }
    if (collected.length) return collected;
  }

  return Array.from(dataTransfer.files || []);
}

async function walkEntry(entry, collected) {
  if (collected.length >= 600) return;

  if (entry.isFile) {
    if (!isSupportedFile(entry)) return;
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
    if (isSupportedFile(file)) collected.push(file);
    return;
  }

  if (!entry.isDirectory) return;

  const reader = entry.createReader();
  while (collected.length < 600) {
    const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    if (!batch.length) break;
    for (const child of batch) {
      await walkEntry(child, collected);
      if (collected.length >= 600) break;
    }
  }
}

function mergeFileSets(baseFiles, extraFiles) {
  const byName = new Map();
  for (const file of [...(baseFiles || []), ...(extraFiles || [])]) {
    byName.set(file.name.toLowerCase(), file);
  }
  return Array.from(byName.values());
}

async function handleFiles(rawFiles, context = {}) {
  if (state.loading) {
    toast('Подождите, предыдущая модель ещё открывается.', 'info', 3000);
    return;
  }

  if (state.walkMode) exitWalkMode();
  if (state.rulerMode) exitRulerMode();

  const files = Array.from(rawFiles || []).filter(isSupportedFile);
  if (!files.length) {
    toast('Не найдено поддерживаемых файлов. Нужен .dae и текстуры.', 'warn', 6000);
    return;
  }

  const sortedModels = files
    .filter((file) => /\.(dae|obj)$/i.test(file.name))
    .sort((a, b) => {
      const depthA = (a.webkitRelativePath || '').split(/[\\/]/).length;
      const depthB = (b.webkitRelativePath || '').split(/[\\/]/).length;
      if (depthA !== depthB) return depthA - depthB;
      return b.size - a.size;
    });

  const daeModels = sortedModels.filter((file) => /\.dae$/i.test(file.name));
  const models = daeModels.length ? daeModels : sortedModels;

  if (!models.length) {
    if (state.hasModel && state.currentModelFile && state.currentFiles) {
      const merged = mergeFileSets(state.currentFiles, files);
      await loadModel(state.currentModelFile, merged);
      return;
    }
    toast('Нужен файл .dae. Можно перетащить его вместе с текстурами или выбрать папку целиком.', 'warn', 6000);
    return;
  }

  const loaded = await loadModel(models[0], files);
  if (!loaded) return;

  state.libraryProject = context.libraryProject || null;
  if (!context.facade) return;

  try {
    await restoreFacadeProject(context.facade);
  } catch (error) {
    console.warn('Could not restore the saved facade', error);
    toast(t('facadeRestoreFailed'), 'warn', 4200);
  }
}

function downloadPreview() {
  if (!state.hasModel) return;

  try {
    renderFrame();
    const source = renderer.domElement;
    const width = source.width;
    const height = source.height;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');

    const background = context.createLinearGradient(0, 0, 0, height);
    background.addColorStop(0, '#172030');
    background.addColorStop(0.55, '#0b0f16');
    background.addColorStop(1, '#06070a');
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);

    const glow = context.createRadialGradient(
      width * 0.52, height * 0.22, 0,
      width * 0.52, height * 0.22, Math.max(width, height) * 0.72,
    );
    glow.addColorStop(0, 'rgba(104, 137, 220, .16)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);

    context.drawImage(source, 0, 0);

    const vignette = context.createRadialGradient(
      width / 2, height / 2, Math.min(width, height) * 0.32,
      width / 2, height / 2, Math.max(width, height) * 0.78,
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, .55)');
    context.fillStyle = vignette;
    context.fillRect(0, 0, width, height);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement('a');
      const name = state.fileName.replace(/\.obj$/i, '').replace(/[^\wа-яё-]+/gi, '_') || 'model';
      link.href = URL.createObjectURL(blob);
      link.download = `${name}-preview.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1500);
      toast('Превью сохранено в PNG.', 'info', 3200);
    }, 'image/png');
  } catch (error) {
    console.error(error);
    toast('Не удалось сохранить превью.', 'error', 4000);
  }
}

function onResize() {
  const width = Math.max(1, dom.canvas.clientWidth || window.innerWidth);
  const height = Math.max(1, dom.canvas.clientHeight || window.innerHeight);

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, state.maxPixelRatio));
  renderer.setSize(width, height, false);
  rulerLineMaterial.resolution.set(width, height);
  rulerDimMaterial.resolution.set(width, height);
  rulerPreviewMaterial.resolution.set(width, height);
  rulerGuideMaterial.resolution.set(width, height);

  decoGroup.visible = !state.hasModel && width > 1180;

  if (state.hasModel && !state.userInteracted && !state.tween) {
    const fit = computeFit();
    camera.position.copy(fit.position);
    controls.target.copy(fit.target);
    controls.update();
  }
  resizeGraphicsComposer();
}

// ---- 85-ui-events.js ----
/* ---------- UI events ---------- */

for (const button of $$('[data-open]')) {
  button.addEventListener('click', () => dom.fileInput.click());
}
for (const button of $$('[data-open-folder]')) {
  button.addEventListener('click', () => dom.folderInput.click());
}

dom.fileInput.addEventListener('change', (event) => {
  const files = Array.from(event.target.files || []);
  event.target.value = '';
  event.target.blur();
  if (files.length) handleFiles(files);
});

dom.folderInput.addEventListener('change', (event) => {
  const files = Array.from(event.target.files || []);
  event.target.value = '';
  event.target.blur();
  if (files.length) handleFiles(files);
});

dom.btnReset.addEventListener('click', () => resetView(true));

dom.btnFileToggle.addEventListener('click', () => {
  setFilebarCollapsed(!dom.filebar.classList.contains('collapsed'));
});

dom.btnHelp.addEventListener('click', () => setHelpOpen(true));
dom.btnHelpClose.addEventListener('click', () => setHelpOpen(false));
dom.btnHelpDone.addEventListener('click', () => setHelpOpen(false));
dom.helpOverlay.addEventListener('click', (event) => {
  if (event.target === dom.helpOverlay) setHelpOpen(false);
});

dom.btnRotate.addEventListener('click', () => {
  recordHistoryAction(t('historyRotate'), () => {
    state.autoRotate = !state.autoRotate;
    syncToolbar();
  });
});

dom.btnWire.addEventListener('click', () => {
  recordHistoryAction(t('historyWireframe'), () => {
    state.wireframe = !state.wireframe;
    for (const material of state.materials) {
      material.wireframe = state.wireframe;
      material.needsUpdate = true;
    }
    syncToolbar();
  });
});

dom.btnGrid.addEventListener('click', () => {
  recordHistoryAction(t('historyGrid'), () => {
    state.grid = !state.grid;
    if (gridHelper) gridHelper.visible = state.grid;
    syncToolbar();
  });
});

dom.btnShot.addEventListener('click', downloadPreview);

dom.btnWalk.addEventListener('click', () => {
  if (!state.hasModel) return;
  if (state.walkMode) exitWalkMode();
  else enterWalkMode();
});

dom.btnWalkView.addEventListener('click', () => {
  toggleWalkPerspective();
  dom.btnWalkView.blur();
});
dom.btnWalkExit.addEventListener('click', exitWalkMode);

dom.btnRuler.addEventListener('click', toggleRulerMode);
dom.btnRulerClose.addEventListener('click', exitRulerMode);
dom.btnRulerClear.addEventListener('click', resetRulerMeasurement);
dom.rulerModes.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-ruler-mode]');
  if (button) setRulerTool(button.dataset.rulerMode);
});
dom.rulerUnits.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-ruler-unit]');
  if (button) setRulerUnit(button.dataset.rulerUnit);
});

dom.canvas.addEventListener('pointermove', (event) => {
  if (state.facadeMode) {
    if (event.buttons || canvasPress) {
      hideRulerCursor();
      return;
    }
    const now = performance.now();
    if (now - rulerHoverLastAt < 45) return;
    rulerHoverLastAt = now;
    updateFacadeCursor(event.clientX, event.clientY);
    return;
  }

  if (!state.rulerMode) {
    hideRulerCursor();
    hideRulerEdgePreview();
    return;
  }
  if (event.buttons || canvasPress) {
    hideRulerCursor();
    hideRulerEdgePreview();
    return;
  }
  const now = performance.now();
  if (now - rulerHoverLastAt < 45) return;
  rulerHoverLastAt = now;

  if (state.rulerTool === 'points') {
    hideRulerEdgePreview();
    updateRulerCursor(event.clientX, event.clientY);
  } else {
    hideRulerCursor();
    updateRulerEdgePreview(event.clientX, event.clientY);
  }
});

dom.canvas.addEventListener('pointerleave', () => {
  hideRulerCursor();
  hideRulerEdgePreview();
  if (state.facadeCutMode) clearFacadeWallCutPreview();
  if (state.facadeOuterCornerMode && !state.facadeCornerStart) clearFacadeSheetOutline();
});

let walkIgnoreLook = false;

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === dom.canvas;
  state.walkWasLocked = locked;
  if (!state.walkMode) return;
  dom.walkLockHint.hidden = locked;
  dom.canvas.style.cursor = locked ? 'none' : 'crosshair';
  if (locked) walkIgnoreLook = true;
});

let walkDrag = null;

dom.canvas.addEventListener('pointerdown', (event) => {
  if (!state.walkMode || event.button !== 0) return;
  walkDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  if (document.pointerLockElement !== dom.canvas) {
    try {
      const lock = dom.canvas.requestPointerLock?.();
      if (lock && lock.catch) lock.catch(() => {});
    } catch {}
  }
});

window.addEventListener('pointermove', (event) => {
  if (!state.walkMode) return;

  if (document.pointerLockElement === dom.canvas) {
    if (walkIgnoreLook) {
      walkIgnoreLook = false;
      return;
    }
    const dx = THREE.MathUtils.clamp(event.movementX || 0, -150, 150);
    const dy = THREE.MathUtils.clamp(event.movementY || 0, -150, 150);
    walkLook(dx, dy);
    return;
  }

  if (!walkDrag || event.pointerId !== walkDrag.id) return;
  walkLook(event.clientX - walkDrag.x, event.clientY - walkDrag.y);
  walkDrag.x = event.clientX;
  walkDrag.y = event.clientY;
});

window.addEventListener('pointerup', (event) => {
  if (walkDrag && event.pointerId === walkDrag.id) walkDrag = null;
});

window.addEventListener('blur', () => {
  walkDrag = null;
  state.walkKeys.clear();
  state.walkRun = false;
});

dom.btnHideMode.addEventListener('click', () => {
  if (!state.hasModel) return;
  setHideMode(!state.hideMode, true);
});

dom.btnHideSelected.addEventListener('click', () => {
  hideElementsInViewport(state.selectedElements);
});

dom.btnClearSelection.addEventListener('click', clearSelection);

function setLibraryOpen(open) {
  app.library?.setLibraryOpen(open);
}

function setLangMenuOpen(open) {
  if (open) setSettingsOpen(false);
  dom.langSwitch.classList.toggle('open', open);
  dom.langCurrent.setAttribute('aria-expanded', String(open));
  dom.langMenu.setAttribute('aria-hidden', String(!open));
}

dom.langCurrent.addEventListener('click', (event) => {
  event.stopPropagation();
  setLangMenuOpen(!dom.langSwitch.classList.contains('open'));
});

document.querySelectorAll('.lang-option').forEach((option) => {
  option.addEventListener('click', (event) => {
    event.stopPropagation();
    setLanguage(option.dataset.lang);
    try { localStorage.setItem('daeStudioLang', language); } catch {}
    applyLanguage();
    setLangMenuOpen(false);
  });
});

function setSettingsOpen(open) {
  dom.settingsSwitch.classList.toggle('open', open);
  dom.btnSettings.setAttribute('aria-expanded', String(open));
  dom.settingsMenu.setAttribute('aria-hidden', String(!open));
}

dom.btnSettings.addEventListener('click', (event) => {
  event.stopPropagation();
  if (dom.langSwitch.classList.contains('open')) setLangMenuOpen(false);
  setSettingsOpen(!dom.settingsSwitch.classList.contains('open'));
  if (dom.settingsSwitch.classList.contains('open')) refreshSettingsUi();
});

dom.settingsHdrToggle.addEventListener('click', () => {
  void setHdrEnabled(!state.hdrEnabled);
});

dom.settingsDirectionalToggle.addEventListener('click', () => {
  setDirectionalLightEnabled(state.directionalLightEnabled === false);
});

dom.settingsShadowsToggle.addEventListener('click', () => {
  if (state.directionalLightEnabled === false) return;
  setShadowsEnabled(!state.shadowsEnabled);
});

dom.settingsSsaoToggle.addEventListener('click', () => {
  setSsaoEnabled(!state.ssaoEnabled);
});

dom.settingsHdrPreset.addEventListener('change', () => {
  const value = dom.settingsHdrPreset.value;
  if (value === 'custom') {
    if (!state.hdrCustomName) {
      dom.settingsHdrInput.value = '';
      dom.settingsHdrInput.click();
      refreshSettingsUi();
      return;
    }
    state.hdrPreset = 'custom';
    void setHdrEnabled(true);
    return;
  }
  void setHdrPreset(value);
});

dom.settingsHdrUpload.addEventListener('click', () => {
  dom.settingsHdrInput.value = '';
  dom.settingsHdrInput.click();
});

dom.settingsHdrInput.addEventListener('change', () => {
  const file = dom.settingsHdrInput.files?.[0];
  dom.settingsHdrInput.value = '';
  if (!file) return;
  void setCustomHdrFile(file);
});

document.addEventListener('click', (event) => {
  if (!event.target.closest?.('#langSwitch')) setLangMenuOpen(false);
  if (!event.target.closest?.('#settingsSwitch')) setSettingsOpen(false);
});


registerFacadeEvents();

dom.btnElements.addEventListener('click', toggleElementsPanel);
dom.btnCloseElements.addEventListener('click', () => setPanelOpen(false, true));
dom.btnShowAllElements.addEventListener('click', showAllElements);
dom.elementsSearch.addEventListener('input', applyElementSearch);
dom.elementsSearch.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  if (dom.elementsSearch.value) {
    dom.elementsSearch.value = '';
    applyElementSearch();
  } else {
    setPanelOpen(false, true);
  }
});
dom.elementsList.addEventListener('click', onElementsListClick);

let canvasPress = null;
const activePointers = new Set();
dom.canvas.addEventListener('pointerdown', (event) => {
  if (state.walkMode) return;
  activePointers.add(event.pointerId);
  if (state.customOrbit) {
    state.customOrbit.pendingYaw = 0;
    state.customOrbit.pendingPitch = 0;
    finalizeCustomOrbit();
  }
  if (activePointers.size > 1) {
    canvasPress = null;
    return;
  }
  if (!state.hasModel || !event.isPrimary || event.button !== 0) return;
  if (startFacadeBaseDrag(event.clientX, event.clientY)) {
    event.preventDefault();
    return;
  }
  if (startFacadeWallDrag(event.clientX, event.clientY)) {
    event.preventDefault();
    return;
  }
  if (startFacadeRoofDrag(event.clientX, event.clientY)) {
    event.preventDefault();
    return;
  }
  if (startFacadeElevationDrag(event.clientX, event.clientY)) {
    event.preventDefault();
    return;
  }
  if (startFacadeRotationDrag(event.clientX, event.clientY)) {
    event.preventDefault();
    return;
  }
  if (startFacadeBlendeDrag(event.clientX, event.clientY)) {
    event.preventDefault();
    return;
  }
  canvasPress = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    time: performance.now(),
    moved: false,
  };
});

window.addEventListener('pointermove', (event) => {
  if (!state.facadeBaseDrag && !state.facadeBlendeDrag && !state.facadeWallDrag
    && !state.facadeRoofDrag && !state.facadeElevationDrag && !state.facadeRotationDrag) {
    updateFacadeBlendeHover(event.clientX, event.clientY);
    updateFacadeBaseHover(event.clientX, event.clientY);
    updateFacadeWallHover(event.clientX, event.clientY);
    updateFacadeRoofHover(event.clientX, event.clientY);
    updateFacadeElevationHover(event.clientX, event.clientY);
    updateFacadeRotationHover(event.clientX, event.clientY);
  }
  if (state.facadeBaseDrag) {
    updateFacadeBaseDrag(event.clientX, event.clientY);
    return;
  }
  if (state.facadeWallDrag) {
    updateFacadeWallDrag(event.clientX, event.clientY);
    return;
  }
  if (state.facadeRoofDrag) {
    updateFacadeRoofDrag(event.clientX, event.clientY);
    return;
  }
  if (state.facadeElevationDrag) {
    updateFacadeElevationDrag(event.clientX, event.clientY);
    return;
  }
  if (state.facadeRotationDrag) {
    updateFacadeRotationDrag(event.clientX, event.clientY);
    return;
  }
  if (state.facadeBlendeDrag) {
    updateFacadeBlendeDrag(event.clientX, event.clientY);
    return;
  }
  if (!canvasPress || event.pointerId !== canvasPress.id) return;
  const dx = event.clientX - canvasPress.x;
  const dy = event.clientY - canvasPress.y;
  if (!canvasPress.moved && Math.hypot(dx, dy) > 6) {
    canvasPress.moved = true;
    const pivot = pickScenePointAt(canvasPress.x, canvasPress.y) || controls.target.clone();
    state.customOrbit = {
      pivot,
      pendingYaw: 0,
      pendingPitch: 0,
      active: true,
      lastX: canvasPress.x,
      lastY: canvasPress.y,
      targetDistance: camera.position.distanceTo(controls.target),
    };
    clearZoomTracking();
  }

  if (canvasPress.moved && state.customOrbit) {
    const stepX = event.clientX - state.customOrbit.lastX;
    const stepY = event.clientY - state.customOrbit.lastY;
    state.customOrbit.lastX = event.clientX;
    state.customOrbit.lastY = event.clientY;
    const scale = (Math.PI * 2 / Math.max(1, dom.canvas.clientHeight)) * 0.8;
    state.customOrbit.pendingYaw -= stepX * scale;
    state.customOrbit.pendingPitch -= stepY * scale;
  }
});

window.addEventListener('pointerup', (event) => {
  activePointers.delete(event.pointerId);
  if (state.walkMode) return;
  if (state.facadeBaseDrag) {
    updateFacadeBaseDrag(event.clientX, event.clientY, true);
    finishFacadeBaseDrag();
    canvasPress = null;
    return;
  }
  if (state.facadeWallDrag) {
    updateFacadeWallDrag(event.clientX, event.clientY, true);
    finishFacadeWallDrag();
    canvasPress = null;
    return;
  }
  if (state.facadeRoofDrag) {
    updateFacadeRoofDrag(event.clientX, event.clientY, true);
    finishFacadeRoofDrag();
    canvasPress = null;
    return;
  }
  if (state.facadeElevationDrag) {
    updateFacadeElevationDrag(event.clientX, event.clientY, true);
    finishFacadeElevationDrag();
    canvasPress = null;
    return;
  }
  if (state.facadeRotationDrag) {
    updateFacadeRotationDrag(event.clientX, event.clientY, true);
    finishFacadeRotationDrag();
    canvasPress = null;
    return;
  }
  if (state.facadeBlendeDrag) {
    updateFacadeBlendeDrag(event.clientX, event.clientY, true);
    finishFacadeBlendeDrag();
    canvasPress = null;
    return;
  }
  if (!canvasPress || event.pointerId !== canvasPress.id) return;  const press = canvasPress;
  canvasPress = null;

  if (state.customOrbit && press.moved) {
    state.customOrbit.pendingYaw = 0;
    state.customOrbit.pendingPitch = 0;
    finalizeCustomOrbit();
    return;
  }

  if (press.moved || performance.now() - press.time > 900) return;

  if (state.facadeMode) {
    handleFacadeClick(event.clientX, event.clientY, { altKey: event.altKey });
    return;
  }

  if (state.rulerMode) {
    handleRulerClick(event.clientX, event.clientY);
    return;
  }

  if (!state.hideMode) {
    const sheet = pickFacadeSheetAt(event.clientX, event.clientY);
    if (sheet) {
      selectFacadeSheet(sheet);
      return;
    }
  }

  const element = pickElementAt(event.clientX, event.clientY);
  if (state.hideMode) {
    if (element) hideElementInViewport(element);
    return;
  }

  if (element) selectElement(element, event.shiftKey);
  else if (!event.shiftKey) {
    clearSelection();
    clearFacadeSelection();
  }
});

window.addEventListener('pointercancel', (event) => {
  activePointers.delete(event.pointerId);
  canvasPress = null;
  if (state.facadeBaseDrag) cancelFacadeBaseDrag();
  if (state.facadeWallDrag) cancelFacadeWallDrag();
  if (state.facadeRoofDrag) cancelFacadeRoofDrag();
  if (state.facadeElevationDrag) cancelFacadeElevationDrag();
  if (state.facadeRotationDrag) cancelFacadeRotationDrag();
  if (state.facadeBlendeDrag) cancelFacadeBlendeDrag();
  if (state.customOrbit) {
    state.customOrbit.pendingYaw = 0;
    state.customOrbit.pendingPitch = 0;
    finalizeCustomOrbit();
  }
});

dom.canvas.addEventListener('pointerleave', () => {
  if (!state.facadeBlendeDrag) state.facadeBlendeHoverSide = null;
  if (!state.facadeBaseDrag) state.facadeBaseHoverSide = null;
  if (!state.facadeRotationDrag) state.facadeRotationHoverAxis = null;
});

window.addEventListener('blur', () => {
  hideRulerCursor();
  hideRulerEdgePreview();
  activePointers.clear();
  canvasPress = null;
  if (state.facadeBaseDrag) cancelFacadeBaseDrag();
  if (state.facadeBlendeDrag) cancelFacadeBlendeDrag();
  if (state.facadeRotationDrag) cancelFacadeRotationDrag();
  state.facadeBlendeHoverSide = null;
  state.facadeBaseHoverSide = null;
  state.facadeRotationHoverAxis = null;
  if (state.customOrbit) {
    state.customOrbit.pendingYaw = 0;
    state.customOrbit.pendingPitch = 0;
    finalizeCustomOrbit();
  }
});

dom.canvas.addEventListener('wheel', (event) => {
  if (!state.hasModel || state.customOrbit || state.walkMode) return;
  if (state.rulerMode) {
    hideRulerCursor();
    hideRulerEdgePreview();
  }
  event.preventDefault();
  event.stopImmediatePropagation();

  state.tween = null;

  if (!state.zoomAnchor) {
    const hit = pickScenePointAt(event.clientX, event.clientY);
    const anchor = hit && camera.position.distanceTo(hit) > 1e-4
      ? hit
      : controls.target.clone();
    state.zoomAnchor = anchor.clone();
    state.zoomStartDistance = Math.max(camera.position.distanceTo(anchor), 1e-6);
    state.zoomStartCameraOffset = camera.position.clone().sub(anchor);
    state.zoomStartTargetOffset = controls.target.clone().sub(anchor);
    state.zoomTargetDistance = state.zoomStartDistance;
  }

  const base = state.zoomTargetDistance ?? camera.position.distanceTo(state.zoomAnchor);
  const delta = Math.max(-180, Math.min(180, event.deltaY));
  const next = base * Math.exp(delta * 0.0007);
  state.zoomTargetDistance = THREE.MathUtils.clamp(next, 1e-6, 1e9);
  state.zoomStartedAt = performance.now();
}, { passive: false, capture: true });

controls.addEventListener('start', () => {
  state.userInteracted = true;
  state.tween = null;
  clearZoomTracking();
  state.pivotTween = null;
});

window.addEventListener('resize', onResize);

window.addEventListener('keydown', (event) => {
  if (event.defaultPrevented) return;

  const shortcutTarget = event.target;
  const shortcutIsEditable = shortcutTarget && (
    shortcutTarget.tagName === 'INPUT'
    || shortcutTarget.tagName === 'TEXTAREA'
    || shortcutTarget.tagName === 'SELECT'
    || shortcutTarget.isContentEditable
  );

  if (event.key === 'Escape' && dom.settingsSwitch.classList.contains('open')) {
    event.preventDefault();
    setSettingsOpen(false);
    return;
  }

  if (state.helpOpen) {
    if (event.key === 'Escape') {
      event.preventDefault();
      setHelpOpen(false);
    }
    return;
  }

  if (state.facadeColorOpen) {
    if (event.key === 'Escape') {
      event.preventDefault();
      setFacadeColorOpen(false);
    }
    return;
  }

  if (state.facadeChangeAdjust) {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelFacadeChangeAdjust();
    } else if ((event.ctrlKey || event.metaKey) && !event.altKey
      && event.code === 'KeyZ' && !event.shiftKey) {
      event.preventDefault();
      cancelFacadeChangeAdjust();
    }
    return;
  }

  if (state.facadeBaseDrag && event.key === 'Escape') {
    event.preventDefault();
    cancelFacadeBaseDrag();
    return;
  }

  if (state.facadeWallDrag && event.key === 'Escape') {
    event.preventDefault();
    cancelFacadeWallDrag();
    return;
  }

  if (state.facadeRoofDrag && event.key === 'Escape') {
    event.preventDefault();
    cancelFacadeRoofDrag();
    return;
  }

  if (state.facadeElevationDrag && event.key === 'Escape') {
    event.preventDefault();
    cancelFacadeElevationDrag();
    return;
  }

  if (state.facadeRotationDrag && event.key === 'Escape') {
    event.preventDefault();
    cancelFacadeRotationDrag();
    return;
  }

  if (state.facadeBlendeDrag && event.key === 'Escape') {
    event.preventDefault();
    cancelFacadeBlendeDrag();
    return;
  }

  if (state.hasModel
    && !state.libraryOpen
    && !state.facadeOpen
    && dom.facadeOffsetOverlay.hidden
    && !shortcutIsEditable
    && (event.ctrlKey || event.metaKey)
    && !event.altKey) {
    if (event.code === 'KeyZ') {
      event.preventDefault();
      if (event.shiftKey) redoHistory();
      else undoHistory();
      return;
    }
    if (event.code === 'KeyY') {
      event.preventDefault();
      redoHistory();
      return;
    }
  }

  if (event.key === 'Escape') {
    if (!dom.facadeOffsetOverlay.hidden) {
      event.preventDefault();
      closeFacadeOffset();
      return;
    }
    if (state.facadeOpen) {
      event.preventDefault();
      setFacadeOpen(false);
      return;
    }
    if (state.facadeMode) {
      event.preventDefault();
      if (state.facadeRoofManualMode) cancelFacadeManualRoof();
      else if (state.facadeCutMode) cancelFacadeWallCut();
      else exitFacadeMode();
      return;
    }
  }

  if (state.libraryOpen) {
    if (event.key === 'Escape') {
      event.preventDefault();
      setLibraryOpen(false);
    }
    return;
  }

  if (state.walkMode) {
    const code = event.code;
    if (event.key === 'Escape' || code === 'KeyF') {
      event.preventDefault();
      exitWalkMode();
      return;
    }
    if (event.key === 'Shift' || code === 'ShiftLeft' || code === 'ShiftRight') {
      state.walkRun = true;
      return;
    }
    if (code === 'Space') {
      event.preventDefault();
      if (!event.repeat) requestWalkJump();
      return;
    }
    if (code === 'KeyV') {
      event.preventDefault();
      if (!event.repeat) toggleWalkPerspective();
      return;
    }
    if (code === 'KeyE') {
      event.preventDefault();
      if (!event.repeat) toggleWalkCar();
      return;
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      event.preventDefault();
      if (!event.repeat) state.walkKeys.add(code);
      state.walkRun = event.shiftKey;
    }
    return;
  }

  if (event.key === 'Escape' && dom.langSwitch.classList.contains('open')) {
    event.preventDefault();
    setLangMenuOpen(false);
    return;
  }

  if (event.key === 'Escape' && state.rulerMode) {
    event.preventDefault();
    if (rulerHasSelection()) resetRulerMeasurement();
    else exitRulerMode();
    return;
  }

  if (event.key === 'Escape') {
    if (state.panelOpen) {
      event.preventDefault();
      setPanelOpen(false, true);
      return;
    }
    if (state.selectedElements.length) {
      event.preventDefault();
      clearSelection();
      return;
    }
    if (state.hideMode) {
      event.preventDefault();
      setHideMode(false, true);
      return;
    }
  }

  if (!state.hasModel) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;

  if ((event.key === 'Delete' || event.key === 'Backspace')
    && state.facadeSelected
    && !state.facadeOpen
    && dom.facadeOffsetOverlay.hidden
    && dom.facadeSaveOverlay.hidden) {
    event.preventDefault();
    deleteFacadeSheet(state.facadeSelected);
    return;
  }

  const code = event.code;
  if (code === 'KeyH') {
    setHideMode(!state.hideMode, true);
  } else if (code === 'KeyE') {
    toggleElementsPanel();
  } else if (code === 'KeyR') {
    resetView(true);
  } else if (code === 'KeyW') {
    dom.btnWire.click();
  } else if (code === 'KeyG') {
    dom.btnGrid.click();
  } else if (code === 'KeyP') {
    downloadPreview();
  } else if (code === 'KeyM') {
    toggleRulerMode();
  } else if (code === 'KeyF') {
    enterWalkMode();
  } else if (code === 'Space') {
    if (target && target.tagName === 'BUTTON') return;
    event.preventDefault();
    dom.btnRotate.click();
  }
});

window.addEventListener('keyup', (event) => {
  if (!state.walkMode) return;
  if (event.code) state.walkKeys.delete(event.code);
  if (event.key === 'Shift') state.walkRun = false;
});

let dragDepth = 0;
function isFileDrag(event) {
  return Array.from(event.dataTransfer?.types || []).includes('Files');
}

window.addEventListener('dragenter', (event) => {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  dragDepth++;
  document.body.classList.add('dragging');
});

window.addEventListener('dragover', (event) => {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
});

window.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) document.body.classList.remove('dragging');
});

window.addEventListener('blur', () => {
  dragDepth = 0;
  document.body.classList.remove('dragging');
});

window.addEventListener('drop', async (event) => {
  event.preventDefault();
  dragDepth = 0;
  document.body.classList.remove('dragging');
  if (!event.dataTransfer) return;
  const files = await collectDroppedFiles(event.dataTransfer);
  if (files.length) handleFiles(files);
});

// ---- 90-facade-rows.js ----
﻿/* ---------- facade mode ---------- */

const facadeRaycaster = new THREE.Raycaster();
let facadeCornerHoverSheet = null;
const facadeDown = new THREE.Vector3(0, -1, 0);
const facadeUp = new THREE.Vector3(0, 1, 0);
const facadePickMaterial = new THREE.MeshBasicMaterial({
  visible: false,
  side: THREE.DoubleSide,
});

const facadeDefaultElement = {
  id: 'wandtrapezblech',
  name: 'Wandtrapezblech',
  obj: 'library/elements/wandtrapezblech.obj',
  width: 1.0839,
  height: 1.0,
  effectiveWidth: 1.035,
  overlap: 0.0489,
  color: '#c7d0da',
};

const FACADE_DEFAULT_GATE_MATERIALS = [
  { id: 'Elements', name: 'Elements', color: '#383e42' },
  { id: 'Elements_White', name: 'Elements_White', color: '#c7d0da' },
  { id: 'Gates', name: 'Gates', color: '#c7d0da' },
  { id: 'Keyhole', name: 'Keyhole', color: '#ffffff' },
];

function facadeGateMaterialDefinitions(elementId = 'gates') {
  const element = (state.facadeElements || []).find((item) => item.id === elementId);
  if (Array.isArray(element?.materials) && element.materials.length) return element.materials;
  return FACADE_DEFAULT_GATE_MATERIALS;
}

function facadeGateElementColors(elementId = 'gates') {
  const colors = {};
  for (const material of facadeGateMaterialDefinitions(elementId)) {
    const id = material.id || material.name;
    colors[id] = /^#[0-9a-f]{6}$/i.test(material.color || '')
      ? material.color.toLowerCase()
      : '#c7d0da';
  }
  const stored = state.facadeGateColors?.[elementId];
  if (stored && typeof stored === 'object') {
    for (const [id, color] of Object.entries(stored)) {
      if (/^#[0-9a-f]{6}$/i.test(color || '')) colors[id] = color.toLowerCase();
    }
  }
  return colors;
}

function facadeGateRowColors(row) {
  const elementId = row?.params?.elementId || 'gates';
  return {
    ...facadeGateElementColors(elementId),
    ...(row?.params?.gateColors && typeof row.params.gateColors === 'object'
      ? row.params.gateColors
      : {}),
  };
}

function isFacadeRowVisible(row) {
  if (!row || row.params?.hidden === true) return false;
  if (row.group && row.group.visible === false) return false;
  return true;
}

function facadeRowForSheet(sheet) {
  if (!sheet) return null;
  if (sheet.row) return sheet.row;
  if (Number.isInteger(sheet.rowIndex) && state.facadeRows?.[sheet.rowIndex]) {
    return state.facadeRows[sheet.rowIndex];
  }
  const parent = sheet.mesh?.parent || null;
  if (parent) {
    return (state.facadeRows || []).find((row) => row?.group === parent) || null;
  }
  return null;
}

function isFacadeSheetVisible(sheet) {
  if (!sheet || sheet.hidden === true) return false;
  const row = facadeRowForSheet(sheet);
  if (row) {
    if (!isFacadeRowVisible(row)) return false;
    if (Array.isArray(row.params?.hiddenSheets)
      && row.params.hiddenSheets.includes(sheet.index)) return false;
  }
  const mesh = sheet.mesh;
  if (mesh) {
    if (mesh.visible === false) return false;
    let node = mesh.parent;
    while (node && node !== facadeGroup) {
      if (node.visible === false) return false;
      node = node.parent;
    }
  }
  return true;
}

function facadeRowHasVisibleSheet(row) {
  if (!isFacadeRowVisible(row)) return false;
  const children = row.group?.children;
  if (!Array.isArray(children) || !children.length) return true;
  let hasSheet = false;
  for (const child of children) {
    const sheet = child?.userData?.facadeSheet;
    if (!sheet || child.userData?.facadeProxy) continue;
    hasSheet = true;
    if (isFacadeSheetVisible(sheet)) return true;
  }
  return !hasSheet;
}

function facadeModelBounds() {
  return new THREE.Box3().setFromObject(modelHolder);
}

function measureFacadeElement(element) {
  const object = element.object;
  if (!object) return null;
  object.updateWorldMatrix(true, true);
  const bbox = new THREE.Box3().setFromObject(object);
  if (bbox.isEmpty()) return null;
  const size = bbox.getSize(new THREE.Vector3());

  let verticalArea = 0;
  let topArea = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  object.traverse((child) => {
    if (!child.isMesh || !child.geometry?.attributes?.position) return;
    const position = child.geometry.attributes.position;
    const index = child.geometry.index;
    const total = Math.floor((index ? index.count : position.count) / 3);
    for (let triangle = 0; triangle < total; triangle += 1) {
      const ia = index ? index.getX(triangle * 3) : triangle * 3;
      const ib = index ? index.getX(triangle * 3 + 1) : triangle * 3 + 1;
      const ic = index ? index.getX(triangle * 3 + 2) : triangle * 3 + 2;
      a.fromBufferAttribute(position, ia).applyMatrix4(child.matrixWorld);
      b.fromBufferAttribute(position, ib).applyMatrix4(child.matrixWorld);
      c.fromBufferAttribute(position, ic).applyMatrix4(child.matrixWorld);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      cross.crossVectors(ab, ac);
      const doubleArea = cross.length();
      if (doubleArea < 1e-9) continue;
      const area = doubleArea * 0.5;
      const normalY = cross.y / doubleArea;
      if (normalY >= 0.55) topArea += area;
      else if (Math.abs(normalY) < 0.55) verticalArea += area;
    }
  });

  return {
    element,
    bbox,
    size,
    verticalArea,
    topArea,
    maxY: bbox.max.y,
  };
}

function isFacadeBlendeTarget(element) {
  const object = element?.object;
  if (!object || !isEffectivelyVisible(object)) return false;

  const bbox = new THREE.Box3().setFromObject(object);
  if (bbox.isEmpty()) return false;
  const size = bbox.getSize(new THREE.Vector3());
  if (size.y < 0.08 || size.y > 0.8) return false;

  // A Blende 440x120 is a long, shallow board. The short horizontal side is
  // its depth; the long side is the face the sheets are mounted on. The lower
  // height bound also accepts 120 mm boards, which some models use above the
  // vertical boards.
  const horizontal = [size.x, size.z].sort((a, b) => a - b);
  return horizontal[0] <= 0.25 && horizontal[1] >= 1;
}

function isFacadeDetailTarget(element) {
  const object = element?.object;
  if (!object || !isEffectivelyVisible(object)) return false;
  if (state.facadeConcreteTargets?.includes(element)) return false;

  const bbox = new THREE.Box3().setFromObject(object);
  if (bbox.isEmpty()) return false;
  const size = bbox.getSize(new THREE.Vector3());
  if (size.y < 1.0) return false;

  // A vertical board such as the 550 x 80 mm Blende: one narrow horizontal
  // side and one wide side. Walls and large panels are excluded by the upper
  // bound; the 70 mm Detail 1 wrap is meant for board-sized members.
  const horizontal = [size.x, size.z].sort((a, b) => a - b);
  return horizontal[0] >= 0.02 && horizontal[0] <= 0.2
    && horizontal[1] >= 0.3 && horizontal[1] <= 2.5;
}

function isFacadeDetail4Target(element) {
  const object = element?.object;
  if (!object || !isEffectivelyVisible(object)) return false;
  if (state.facadeConcreteTargets?.includes(element)) return false;

  const bbox = new THREE.Box3().setFromObject(object);
  if (bbox.isEmpty()) return false;
  const size = bbox.getSize(new THREE.Vector3());
  if (size.y < 1.0) return false;

  // A 60x40 (or 68x48) garage post: both horizontal sides are narrow.
  const horizontal = [size.x, size.z].sort((a, b) => a - b);
  return horizontal[0] >= 0.02 && horizontal[0] <= 0.2
    && horizontal[1] >= 0.02 && horizontal[1] <= 0.2;
}

function prepareFacadeTargets() {
  const concretePattern = /beton|concrete|platte|floor/i;
  // Torblechkappe also accepts floor/slab layers whose names are not English or
  // German, for example the Lithuanian `SS Grindys` / `Pamatas` layers in Essen.
  const torblechConcretePattern = /beton|concrete|platte|plate|floor|decke|boden|slab|grind|pamat|estrich|fundament/i;
  const topPattern = /dach|roof|wand|koppelpfett|pfett|purlin|rafter|sparren|balken|beam|trГ¤ger|traeger|joist/i;
  const wallPattern = /wand|wall/i;
  const purlinPattern = /koppelpfett|pfett|purlin|rafter|sparren|balken|beam|trГ¤ger|traeger|joist/i;

  state.facadeConcreteTargets = state.elements.filter((element) =>
    concretePattern.test(element.group?.label || '') || concretePattern.test(element.name));
  state.facadePurlinTargets = state.elements.filter((element) =>
    purlinPattern.test(element.group?.label || ''));
  state.facadeTargets = state.elements.filter((element) =>
    topPattern.test(element.group?.label || ''));
  state.facadeWallTargets = state.elements.filter((element) =>
    wallPattern.test(element.group?.label || ''));

  const knownWalls = state.facadeWallTargets.length > 0;
  // A handful of named beams is not enough to trust the name heuristic; in
  // that case the geometric fallback below adds every beam-like element.
  const knownRoof = state.facadePurlinTargets.length >= 4;
  const knownConcrete = state.facadeConcreteTargets.length > 0;
  const unknownTargets = !knownWalls || !knownRoof || !knownConcrete;
  const measured = unknownTargets
    ? state.elements
      .filter((element) => !state.facadeConcreteTargets.includes(element))
      .map(measureFacadeElement)
      .filter(Boolean)
    : [];

  if (!knownConcrete) {
    const concreteCandidates = measured
      .filter((item) => item.maxY <= state.groundY + 1.5 && item.size.y < 1.5 && item.topArea >= 1.0)
      .sort((a, b) => b.topArea - a.topArea);
    state.facadeConcreteTargets = concreteCandidates.map((item) => item.element);
  }

  // Torblechkappe alone gets the broader list, so base rows, walls, curbs and
  // every other facade tool keep using the unmodified concrete targets.
  const concreteSet = new Set(state.facadeConcreteTargets);
  state.facadeTorblechConcreteTargets = state.elements.filter((element) =>
    concreteSet.has(element)
    || torblechConcretePattern.test(element.group?.label || '')
    || torblechConcretePattern.test(element.name));

  if (!knownWalls) {
    const candidates = measured
      .filter((item) => item.size.y >= 1.2 && item.verticalArea >= 2.0)
      .sort((a, b) => b.verticalArea - a.verticalArea);
    state.facadeWallTargets = candidates.map((item) => item.element);
  }

  if (!knownRoof) {
    const wallSet = new Set(state.facadeWallTargets);
    const candidates = measured
      .filter((item) => !wallSet.has(item.element))
      .filter((item) => item.maxY > state.groundY + 1.0 && item.topArea >= 0.1)
      .sort((a, b) => b.topArea - a.topArea);
    const beams = new Set(state.facadePurlinTargets);
    for (const item of candidates) beams.add(item.element);
    state.facadePurlinTargets = [...beams];
  }

  if (!state.facadeTargets.length) {
    state.facadeTargets = state.elements.filter((element) =>
      !state.facadeConcreteTargets.includes(element));
  }
  if (!state.facadeWallTargets.length) {
    const wallSet = new Set(state.facadeWallTargets);
    state.facadeWallTargets = state.facadeTargets.filter((element) => !wallSet.has(element));
  }

  for (const element of [
    ...state.facadeTargets,
    ...state.facadeWallTargets,
    ...state.facadeConcreteTargets,
    ...state.facadeTorblechConcreteTargets,
    ...state.facadePurlinTargets,
  ]) {
    element.object?.updateWorldMatrix(true, true);
  }

  state.facadeBlendeTargets = state.elements.filter(isFacadeBlendeTarget);
  state.facadeDetailTargets = state.elements.filter(isFacadeDetailTarget);
  state.facadeDetail4Targets = state.elements.filter(isFacadeDetail4Target);

  state.facadePurlinTopY = null;
  if (state.facadePurlinTargets.length) {
    const box = new THREE.Box3();
    for (const element of state.facadePurlinTargets) {
      box.expandByObject(element.object);
    }
    if (!box.isEmpty()) state.facadePurlinTopY = box.max.y;
  }

  state.facadePurlinSamples = collectFacadeTopSamples(state.facadePurlinTargets);
  state.facadeWallSamples = collectFacadeTopSamples(state.facadeWallTargets);
  state.facadePurlinAxis = computeFacadePurlinAxis();
}

function computeFacadePurlinAxis() {
  const targets = state.facadePurlinTargets || [];
  if (!targets.length) return null;

  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  let xWeight = 0;
  let zWeight = 0;

  for (const element of targets) {
    if (!element.object) continue;
    box.setFromObject(element.object);
    if (box.isEmpty()) continue;
    box.getSize(size);
    if (size.x >= size.z * 1.2) xWeight += size.x;
    else if (size.z >= size.x * 1.2) zWeight += size.z;
  }

  if (xWeight || zWeight) {
    return xWeight >= zWeight ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  }
  return null;
}

function facadeRaycast(origin, direction, elements) {
  if (!elements.length) return [];
  facadeRaycaster.set(origin, direction);
  facadeRaycaster.near = 0;
  facadeRaycaster.far = 1e6;
  return facadeRaycaster.intersectObjects(elements.map((element) => element.object), true);
}

function facadeElementForHit(hit) {
  if (hit.batchId !== undefined && state.elementByBatch) {
    const element = state.elementByBatch.get(hit.object)?.[hit.batchId];
    if (element) return element;
  }

  let node = hit.object;
  while (node && node !== modelHolder && node !== modelSources) {
    const element = state.elementByObject?.get(node);
    if (element) return element;
    node = node.parent;
  }
  return null;
}

function facadePointerRay(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;
  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  return facadeRaycaster.ray.clone();
}

function pickFacadePoint(clientX, clientY, options = {}) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  const pointer = new THREE.Vector2(x, y);
  facadeRaycaster.setFromCamera(pointer, camera);

  const hitFrom = (targets) => {
    if (!targets.length) return null;
    const hits = facadeRaycaster.intersectObjects(targets, true);
    for (const rawHit of hits) {
      if (!rawHit.face) continue;
      const element = facadeElementForHit(rawHit);
      if (element && state.facadeConcreteTargets?.includes(element)) continue;

      const resolved = resolveBatchedHit(rawHit);
      if (!resolved.object?.isMesh || !resolved.face) continue;

      const normal = resolved.face.normal.clone();
      normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
      if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) continue;
      if (Math.abs(normal.y) > 0.55) continue;

      const point = rawHit.point.clone();
      if (normal.dot(camera.position.clone().sub(point)) < 0) normal.negate();

      const snapped = snapRulerPointDetailed(resolved, clientX, clientY);
      return { point: snapped.point, normal, element, kind: snapped.kind, hit: resolved };
    }
    return null;
  };

  // Manual wall placement can start on any visible non-concrete element,
  // including beams and boards in front of a wall, not only wall groups.
  if (options?.anyElementFirst === true) {
    const anyHit = hitFrom(elementPickTargets());
    if (anyHit) return anyHit;
  }

  const wallTargets = (state.facadeWallTargets || [])
    .filter((element) => element.object && isEffectivelyVisible(element.object))
    .map((element) => element.object);
  const wallHit = hitFrom(wallTargets);
  if (wallHit) return wallHit;

  // Fallback for models whose wall groups are not recognizable by name/geometry.
  return hitFrom(elementPickTargets());
}

function pickFacadeBasePoint(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const wallTargets = (state.facadeWallTargets || [])
    .filter((element) => element.object && isEffectivelyVisible(element.object))
    .map((element) => element.object);
  const concreteTargets = (state.facadeConcreteTargets || [])
    .filter((element) => element.object && isEffectivelyVisible(element.object))
    .map((element) => element.object);
  const targets = [...new Set([...wallTargets, ...concreteTargets])];
  if (!targets.length) return null;

  const hits = facadeRaycaster.intersectObjects(targets, true);
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const element = facadeElementForHit(rawHit);
    const isConcrete = Boolean(element && state.facadeConcreteTargets?.includes(element));
    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;

    const normal = resolved.face.normal.clone();
    normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
    if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) continue;
    if (!isConcrete && Math.abs(normal.y) > 0.55) continue;

    const point = rawHit.point.clone();
    if (normal.dot(camera.position.clone().sub(point)) < 0) normal.negate();

    const snapped = snapFacadeEdgePoint(resolved, clientX, clientY);
    const snapOffset = Math.abs(snapped.point.clone().sub(rawHit.point).dot(normal));
    const snapDistance = snapped.point.distanceTo(rawHit.point);
    const useSnap = snapOffset <= 0.35 && snapDistance <= 0.75;
    return {
      point: useSnap ? snapped.point : rawHit.point.clone(),
      normal,
      element,
      kind: useSnap ? snapped.kind : (isConcrete ? 'concrete' : 'surface'),
      hit: resolved,
      concrete: isConcrete,
    };
  }

  return null;
}

function pickFacadeBlendePoint(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const targets = (state.facadeBlendeTargets || [])
    .filter((element) => element.object && isEffectivelyVisible(element.object))
    .map((element) => element.object);
  if (!targets.length) return null;

  const hits = facadeRaycaster.intersectObjects([...new Set(targets)], true);
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const element = facadeElementForHit(rawHit);
    if (!element || !state.facadeBlendeTargets?.includes(element)) continue;

    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;

    const bbox = new THREE.Box3().setFromObject(element.object);
    if (bbox.isEmpty()) continue;
    const size = bbox.getSize(new THREE.Vector3());

    const normal = resolved.face.normal.clone();
    normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
    if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) continue;
    if (Math.abs(normal.y) > 0.55) continue;
    normal.y = 0;
    if (normal.lengthSq() < 1e-8) continue;
    normal.normalize();

    // Only the long front/back faces are usable; the small end caps would
    // start a row across the board instead of along it.
    const longAxis = size.x >= size.z
      ? new THREE.Vector3(1, 0, 0)
      : new THREE.Vector3(0, 0, 1);
    if (Math.abs(normal.dot(longAxis)) > 0.35) continue;

    const point = rawHit.point.clone();
    if (normal.dot(camera.position.clone().sub(point)) < 0) normal.negate();

    const snapped = snapFacadeEdgePoint(resolved, clientX, clientY);
    const snapOffset = Math.abs(snapped.point.clone().sub(rawHit.point).dot(normal));
    const snapDistance = snapped.point.distanceTo(rawHit.point);
    const useSnap = snapOffset <= 0.35 && snapDistance <= 0.75;
    return {
      point: useSnap ? snapped.point : rawHit.point.clone(),
      normal,
      element,
      kind: useSnap ? snapped.kind : 'surface',
      hit: resolved,
      boardBox: bbox,
    };
  }

  return null;
}

function pickFacadeDetailPoint(clientX, clientY, targets, broadFaceOnly = false) {
  if (!state.hasModel) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const objects = (targets || [])
    .filter((element) => element.object && isEffectivelyVisible(element.object))
    .map((element) => element.object);
  if (!objects.length) return null;

  const hits = facadeRaycaster.intersectObjects([...new Set(objects)], true);
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const element = facadeElementForHit(rawHit);
    if (!element || !targets?.includes(element)) continue;
    if (state.facadeConcreteTargets?.includes(element)) continue;

    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;

    const bbox = new THREE.Box3().setFromObject(element.object);
    if (bbox.isEmpty()) continue;

    const normal = resolved.face.normal.clone();
    normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
    if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) continue;
    if (broadFaceOnly) {
      if (Math.abs(normal.y) > 0.55) continue;
      normal.y = 0;
      if (normal.lengthSq() < 1e-8) continue;
      normal.normalize();
      // Only the wide front/back faces can define the wrap frame. The narrow
      // side faces would make the top run cross the board instead of span it.
      const size = bbox.getSize(new THREE.Vector3());
      const longAxis = size.x >= size.z
        ? new THREE.Vector3(1, 0, 0)
        : new THREE.Vector3(0, 0, 1);
      if (Math.abs(normal.dot(longAxis)) > 0.35) continue;
    }

    const point = rawHit.point.clone();
    if (normal.dot(camera.position.clone().sub(point)) < 0) normal.negate();

    const snapped = snapFacadeEdgePoint(resolved, clientX, clientY);
    const snapOffset = Math.abs(snapped.point.clone().sub(rawHit.point).dot(normal));
    const snapDistance = snapped.point.distanceTo(rawHit.point);
    const useSnap = snapOffset <= 0.35 && snapDistance <= 0.75;
    return {
      point: useSnap ? snapped.point : rawHit.point.clone(),
      normal,
      element,
      kind: useSnap ? snapped.kind : 'surface',
      hit: resolved,
      boardBox: bbox,
    };
  }

  return null;
}

function pickFacadeDetailFramePoint(clientX, clientY) {
  return pickFacadeDetailPoint(clientX, clientY, state.facadeDetailTargets, true);
}

function pickFacadeDetailSpanPoint(clientX, clientY) {
  return pickFacadeDetailPoint(clientX, clientY, state.facadeDetailTargets, false);
}

function pickFacadeDetail4Point(clientX, clientY) {
  return pickFacadeDetailPoint(clientX, clientY, state.facadeDetail4Targets, false);
}

function pickFacadeGateWoodPoint(clientX, clientY) {
  if (!state.hasModel) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const targets = elementPickTargets();
  if (!targets.length) return null;

  const hits = facadeRaycaster.intersectObjects(targets, true);
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const element = facadeElementForHit(rawHit);
    if (!element || !element.object) continue;
    if (!element.object.visible || !isEffectivelyVisible(element.object)) continue;
    if (state.facadeConcreteTargets?.includes(element)) continue;

    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;

    const bbox = new THREE.Box3().setFromObject(element.object);
    if (bbox.isEmpty()) continue;

    const normal = resolved.face.normal.clone();
    normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
    if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) continue;
    if (Math.abs(normal.y) > 0.55) continue;
    normal.y = 0;
    if (normal.lengthSq() < 1e-8) continue;
    normal.normalize();

    const point = rawHit.point.clone();
    if (normal.dot(camera.position.clone().sub(point)) < 0) normal.negate();

    return {
      point,
      normal,
      element,
      hit: resolved,
      boardBox: bbox,
    };
  }

  return null;
}

function pickFacadeBaseSnap(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const targets = [
    ...(state.facadeWallTargets || []),
    ...(state.facadeConcreteTargets || []),
    ...(state.facadePurlinTargets || []),
  ]
    .filter((element) => element.object && isEffectivelyVisible(element.object))
    .map((element) => element.object);
  if (!targets.length) return null;

  const hits = facadeRaycaster.intersectObjects([...new Set(targets)], true);
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;
    const snapped = snapFacadeEdgePoint(resolved, clientX, clientY);
    if (snapped.kind !== 'vertex' && snapped.kind !== 'edge') return null;
    return {
      point: snapped.point,
      kind: snapped.kind,
      element: facadeElementForHit(rawHit),
      hit: resolved,
    };
  }
  return null;
}

function pickFacadeBlendeSnap(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const candidates = [
    ...(state.facadeWallTargets || []),
    ...(state.facadePurlinTargets || []),
  ];
  if (!candidates.length) {
    candidates.push(...(state.facadeTargets || []).filter(
      (element) => !state.facadeConcreteTargets?.includes(element),
    ));
  }
  const targets = candidates
    .filter((element) => element.object && isEffectivelyVisible(element.object))
    .map((element) => element.object);
  if (!targets.length) return null;

  const hits = facadeRaycaster.intersectObjects([...new Set(targets)], true);
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;
    const snapped = snapFacadeEdgePoint(resolved, clientX, clientY);
    if (snapped.kind !== 'vertex' && snapped.kind !== 'edge') return null;
    return {
      point: snapped.point,
      kind: snapped.kind,
      element: facadeElementForHit(rawHit),
      hit: resolved,
    };
  }
  return null;
}

function pickFacadeBoardEdgePoint(clientX, clientY, edge = 'top') {
  if (!state.hasModel) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  const element = pickElementAt(clientX, clientY);
  if (!element || state.facadeConcreteTargets?.includes(element)) return null;

  const bbox = new THREE.Box3().setFromObject(element.object);
  if (bbox.isEmpty()) return null;
  const size = bbox.getSize(new THREE.Vector3());
  const edgeY = edge === 'bottom' ? bbox.min.y : bbox.max.y;
  if (size.y < 0.01) return null;
  if (Math.max(size.x, size.z) < 0.5) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  facadeRaycaster.near = 0;
  facadeRaycaster.far = 1e6;
  const hits = facadeRaycaster.intersectObject(element.object, true);

  let hitPoint = null;
  let normal = new THREE.Vector3(0, 1, 0);
  let resolvedHit = null;
  let kind = 'surface';
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;
    hitPoint = rawHit.point.clone();
    resolvedHit = resolved;
    normal = resolved.face.normal.clone();
    normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
    if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) {
      normal.set(0, 1, 0);
    } else if (normal.dot(camera.position.clone().sub(hitPoint)) < 0) {
      normal.negate();
    }
    break;
  }
  if (!hitPoint) hitPoint = pickScenePointAt(clientX, clientY);
  if (!hitPoint) return null;

  const nearEdge = edge === 'bottom'
    ? hitPoint.y <= edgeY + 0.35
    : hitPoint.y >= edgeY - 0.35;
  if (!nearEdge) return null;

  if (resolvedHit) {
    const snapped = snapFacadeEdgePoint(resolvedHit, clientX, clientY);
    const snapOffset = Math.abs(snapped.point.clone().sub(hitPoint).dot(normal));
    const snapDistance = snapped.point.distanceTo(hitPoint);
    const snappedNearEdge = edge === 'bottom'
      ? snapped.point.y <= edgeY + 0.35
      : snapped.point.y >= edgeY - 0.35;
    if (snapOffset <= 0.35 && snapDistance <= 0.75 && snappedNearEdge) {
      hitPoint = snapped.point.clone();
      kind = snapped.kind;
    }
  }

  return {
    point: hitPoint,
    normal,
    element,
    kind,
    edge,
    edgeY,
    hit: resolvedHit,
    boardBox: bbox,
    topY: bbox.max.y,
    bottomY: bbox.min.y,
    longAxis: size.x >= size.z
      ? new THREE.Vector3(1, 0, 0)
      : new THREE.Vector3(0, 0, 1),
  };
}

function pickFacadeCapPoint(clientX, clientY) {
  return pickFacadeBoardEdgePoint(clientX, clientY, 'top');
}

function pickFacadeUnderPoint(clientX, clientY) {
  return pickFacadeBoardEdgePoint(clientX, clientY, 'bottom');
}

function facadeFrontNormal() {
  const sum = new THREE.Vector3();
  for (const row of state.facadeRows || []) {
    if (!facadeRowHasVisibleSheet(row)) continue;
    const params = row.params || {};
    if (params.kind && params.kind !== 'wall') continue;
    const normal = new THREE.Vector3().fromArray(params.axisZ || []);
    normal.y = 0;
    if (normal.lengthSq() < 1e-8) continue;
    normal.normalize();
    const weight = Number.isFinite(Number(params.length)) ? Number(params.length) : 1;
    sum.addScaledVector(normal, Math.max(weight, 0.1));
  }
  if (sum.lengthSq() < 1e-8) return null;
  return sum.normalize();
}

function pickFacadeRoofPoint(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const purlinOnly = (state.facadePurlinTargets || []).length >= 4;
  const targets = purlinOnly
    ? elementPickTargets()
    : [...new Set([
      ...(state.facadePurlinTargets || []),
      ...(state.facadeTargets || []),
    ])]
      .filter((element) => element?.object && isEffectivelyVisible(element.object))
      .map((element) => element.object);
  if (!targets.length) return null;

  const hits = facadeRaycaster.intersectObjects(targets, true);
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const element = facadeElementForHit(rawHit);
    if (purlinOnly && (!element || !state.facadePurlinTargets?.includes(element))) {
      // The first visible surface is OSB, a wall, bracing, or concrete. Do not
      // look through it for a purlin behind.
      return null;
    }
    if (element && state.facadeConcreteTargets?.includes(element)) continue;

    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;

    const isBeam = Boolean(element && state.facadePurlinTargets?.includes(element));
    const normal = resolved.face.normal.clone();
    normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
    if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) continue;
    if (!isBeam && normal.y < 0.2) continue;
    if (normal.dot(camera.position.clone().sub(rawHit.point)) < 0) normal.negate();

    const snapped = snapRulerPointDetailed(resolved, clientX, clientY);
    // Reject a snap that jumped to another surface (for example a wall corner
    // below the roof) or moved too far in world space at a zoomed-out view.
    const snapOffset = Math.abs(snapped.point.clone().sub(rawHit.point).dot(normal));
    const snapDistance = snapped.point.distanceTo(rawHit.point);
    const useSnap = snapOffset <= 0.35 && snapDistance <= 0.75;
    const point = useSnap ? snapped.point : rawHit.point.clone();
    return {
      point,
      normal,
      element,
      kind: useSnap ? snapped.kind : 'surface',
      hit: resolved,
      beam: isBeam,
    };
  }

  return null;
}

function facadeConcreteHitY(point, light = false) {
  const targets = state.facadeConcreteTargets || [];
  if (!targets.length) return null;

  const offsets = [[0, 0]];
  const radii = light ? [0.1] : [0.05, 0.1, 0.2, 0.3];
  const directions = light
    ? [[1, 0], [-1, 0], [0, 1], [0, -1]]
    : [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [1, 1], [1, -1], [-1, 1], [-1, -1],
    ];
  for (const radius of radii) {
    for (const [x, z] of directions) {
      const length = Math.hypot(x, z);
      offsets.push([x / length * radius, z / length * radius]);
    }
  }

  const origin = new THREE.Vector3();
  for (const [dx, dz] of offsets) {
    origin.set(point.x + dx, point.y + 0.01, point.z + dz);
    const hits = facadeRaycast(origin, facadeDown, targets);
    if (hits.length) return hits[0].point.y;
  }

  const bounds = facadeModelBounds();
  for (const [dx, dz] of offsets) {
    origin.set(point.x + dx, bounds.max.y + 1, point.z + dz);
    const fallback = facadeRaycast(origin, facadeDown, targets);
    if (fallback.length) return fallback[0].point.y;
  }

  return null;
}

function findFacadeConcreteY(point, light = false) {
  return facadeConcreteHitY(point, light) ?? state.groundY;
}

function facadeTorblechConcreteHitY(point) {
  const targets = state.facadeTorblechConcreteTargets || [];
  if (!targets.length) return null;

  const offsets = [[0, 0]];
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    offsets.push([dx * 0.1, dz * 0.1]);
  }

  const origin = new THREE.Vector3();
  for (const [dx, dz] of offsets) {
    origin.set(point.x + dx, point.y + 0.01, point.z + dz);
    const hits = facadeRaycast(origin, facadeDown, targets);
    if (hits.length) return hits[0].point.y;
  }

  // A gap or overhang can hide the concrete from the point itself. Keep the
  // highest concrete surface that still lies below the board point; a slab
  // above the reference point is never a valid floor.
  const bounds = facadeModelBounds();
  for (const [dx, dz] of offsets) {
    origin.set(point.x + dx, bounds.max.y + 1, point.z + dz);
    const fallback = facadeRaycast(origin, facadeDown, targets)
      .find((hit) => hit.point.y <= point.y + 0.01);
    if (fallback) return fallback.point.y;
  }

  return null;
}

function findFacadeTorblechConcreteY(point) {
  return facadeTorblechConcreteHitY(point) ?? findFacadeConcreteY(point);
}

function buildFacadeBottomProfile(origin, axisX, length, offset) {
  if (!(state.facadeConcreteTargets || []).length || !(length >= 0.2)) return null;

  const sampleY = facadeModelBounds().max.y + 1;
  const count = Math.max(2, Math.min(400, Math.ceil(length / 0.25) + 1));
  const step = length / (count - 1);
  const samples = [];
  const point = new THREE.Vector3();

  for (let index = 0; index < count; index += 1) {
    const t = index * step;
    point.set(
      origin.x + axisX.x * t,
      sampleY,
      origin.z + axisX.z * t,
    );
    const hit = facadeConcreteHitY(point, true);
    samples.push({ t, y: hit === null ? null : hit + offset });
  }

  // A row may end slightly outside the curb/slab. Do not drop the sheet to
  // the ground there: continue the nearest curb level to the row end.
  const fallback = state.groundY + offset;
  for (let index = 0; index < samples.length; index += 1) {
    if (samples[index].y !== null) continue;
    let left = null;
    let right = null;
    for (let probe = index - 1; probe >= 0; probe -= 1) {
      if (samples[probe].y !== null) { left = samples[probe].y; break; }
    }
    for (let probe = index + 1; probe < samples.length; probe += 1) {
      if (samples[probe].y !== null) { right = samples[probe].y; break; }
    }
    samples[index].y = left ?? right ?? fallback;
  }

  for (let index = 0; index < samples.length - 1; index += 1) {
    if (samples[index].y >= samples[index + 1].y - 0.1) break;
    samples[index].y = samples[index + 1].y;
  }
  for (let index = samples.length - 1; index > 0; index -= 1) {
    if (samples[index].y >= samples[index - 1].y - 0.1) break;
    samples[index].y = samples[index - 1].y;
  }

  const stepped = [];
  for (let index = 0; index < samples.length; index += 1) {
    const sample = samples[index];
    if (index > 0) {
      const previous = samples[index - 1];
      const dt = sample.t - previous.t;
      const dy = sample.y - previous.y;
      if (Math.abs(dy) > 0.1 && dt <= 1) {
        const stepT = refineFacadeCurbStep(
          origin, axisX, sampleY, previous.t, sample.t, previous.y, sample.y, offset,
        );
        if (stepped.length && Math.abs(stepped[stepped.length - 1].t - previous.t) < 1e-9) {
          stepped.pop();
        }
        stepped.push({ t: Math.max(previous.t, stepT - 0.001), y: previous.y });
        stepped.push({ t: Math.min(sample.t, stepT + 0.001), y: sample.y });
        continue;
      }
    }
    stepped.push(sample);
  }

  const kept = [stepped[0]];
  for (let index = 1; index < stepped.length; index += 1) {
    const previous = kept[kept.length - 1];
    const sample = stepped[index];
    if (Math.abs(sample.y - previous.y) <= 0.005) continue;
    const before = stepped[index - 1];
    if (before.t > previous.t + 1e-6) kept.push(before);
    kept.push(sample);
  }

  const last = stepped[stepped.length - 1];
  if (last.t > kept[kept.length - 1].t + 1e-6) kept.push(last);
  else kept[kept.length - 1] = last;

  return kept.length >= 2 ? kept : null;
}

function facadeHorizontalDistanceToRow(x, z, row) {
  if (!Array.isArray(row?.origin) || !Array.isArray(row?.axisX)) return Infinity;
  const span = Number(row.axisX[0]) ** 2 + Number(row.axisX[2]) ** 2;
  const length = Number(row.length);
  if (!(span > 1e-8) || !Number.isFinite(length) || length < 0.2) return Infinity;
  let t = ((x - row.origin[0]) * row.axisX[0]
    + (z - row.origin[2]) * row.axisX[2]) / span;
  t = THREE.MathUtils.clamp(t, 0, length);
  return Math.hypot(
    x - (row.origin[0] + row.axisX[0] * t),
    z - (row.origin[2] + row.axisX[2] * t),
  );
}

// Projects saved before the curb sampling fix stored the lower concrete slab
// under some wall rows. Re-sample the raw curb geometry once on restore and
// lift only the rows that sit below their local curb; rows already at or above
// the curb are left alone.
function refreshFacadeCurbBottoms(rows) {
  if (!Array.isArray(rows) || !rows.length) return rows;
  if (!(state.facadeConcreteTargets || []).length) return rows;

  const walls = [];
  for (const row of rows) {
    if (!row || row.elementId !== 'wandtrapezblech' || row.kind) continue;
    const origin = new THREE.Vector3().fromArray(row.origin || []);
    const axisX = new THREE.Vector3().fromArray(row.axisX || []);
    const length = Number(row.length);
    if (!Number.isFinite(length) || length < 0.2 || axisX.lengthSq() < 1e-8) continue;
    axisX.normalize();
    const offset = Number.isFinite(Number(row.offset))
      ? Number(row.offset)
      : state.facadeOffset;
    const profile = buildFacadeBottomProfile(
      new THREE.Vector3(origin.x, 0, origin.z), axisX, length, offset,
    );
    if (!profile?.length) continue;
    const bottom = Math.min(...profile.map((point) => point.y));
    const current = Number(row.bottomY);
    if (Number.isFinite(current) && bottom > current + 0.002) {
      row.bottomProfile = profile;
      row.bottomY = bottom;
      row.origin = [origin.x, bottom, origin.z];
    }
    walls.push(row);
  }

  for (const row of rows) {
    if (!row || row.elementId !== 'profil-aussenecke' || row.kind !== 'blende') continue;
    const origin = new THREE.Vector3().fromArray(row.origin || []);
    let target = Infinity;
    for (const wall of walls) {
      if (facadeHorizontalDistanceToRow(origin.x, origin.z, wall) > 1.0) continue;
      const bottom = Number(wall.bottomY);
      if (Number.isFinite(bottom)) target = Math.min(target, bottom);
    }
    if (!Number.isFinite(target)) continue;
    const current = Number(row.bottomY);
    const rowHeight = Number(row.rowHeight);
    if (!Number.isFinite(current) || !Number.isFinite(rowHeight)) continue;
    if (target <= current + 0.002 || rowHeight - (target - current) < 0.2) continue;
    const delta = target - current;
    row.bottomY = target;
    row.origin = [origin.x, origin.y + delta, origin.z];
    row.rowHeight = rowHeight - delta;
  }

  return rows;
}

function refineFacadeCurbStep(
  origin, axisX, sampleY, tBefore, tAfter, yBefore, yAfter, offset,
) {
  if (!(tAfter > tBefore + 1e-6)) return (tBefore + tAfter) / 2;

  let low = tBefore;
  let high = tAfter;
  const point = new THREE.Vector3();

  for (let iteration = 0; iteration < 12; iteration += 1) {
    const middle = (low + high) / 2;
    point.set(
      origin.x + axisX.x * middle,
      sampleY,
      origin.z + axisX.z * middle,
    );
    const hit = facadeConcreteHitY(point, true);
    if (hit === null) {
      high = middle;
      continue;
    }
    const y = hit + offset;
    if (Math.abs(y - yBefore) <= Math.abs(y - yAfter)) low = middle;
    else high = middle;
  }

  return (low + high) / 2;
}

function facadeBottomAt(profile, t, fallback) {
  if (!profile?.length) return fallback;
  if (t <= profile[0].t) return profile[0].y;
  const last = profile[profile.length - 1];
  if (t >= last.t) return last.y;

  let low = 0;
  let high = profile.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (profile[middle].t <= t) low = middle;
    else high = middle;
  }

  const start = profile[low];
  const end = profile[high];
  const span = end.t - start.t;
  if (span <= 1e-6) return end.y;
  return start.y + (end.y - start.y) * ((t - start.t) / span);
}

function facadeBottomSegments(profile, startT, endT, fallback) {
  const points = [{ t: startT, y: facadeBottomAt(profile, startT, fallback) }];
  for (const point of profile || []) {
    if (point.t > startT + 1e-6 && point.t < endT - 1e-6) points.push(point);
  }
  points.push({ t: endT, y: facadeBottomAt(profile, endT, fallback) });

  const segments = [];
  let segmentStart = points[0].t;
  let segmentStartY = points[0].y;
  let previous = points[0];

  for (let index = 1; index < points.length; index += 1) {
    const next = points[index];
    const dt = next.t - previous.t;
    const dy = next.y - previous.y;
    if (dt > 1e-6 && Math.abs(dy) > 0.1 && dt <= 1) {
      if (previous.t > segmentStart + 1e-6) {
        segments.push({
          start: segmentStart,
          end: previous.t,
          yStart: segmentStartY,
          yEnd: previous.y,
        });
      }
      segmentStart = previous.t;
      segmentStartY = next.y;
    }
    previous = next;
  }

  if (endT > segmentStart + 1e-6) {
    segments.push({
      start: segmentStart,
      end: endT,
      yStart: segmentStartY,
      yEnd: facadeBottomAt(profile, endT, fallback),
    });
  }

  return segments;
}

function buildFacadeBottomClipPlane(origin, axisX, axisY, startT, endT, yStart, yEnd) {
  if (Math.abs(yEnd - yStart) < 1e-4) {
    return new THREE.Plane(new THREE.Vector3(0, 1, 0), -yStart);
  }

  const dt = endT - startT;
  const dy = yEnd - yStart;
  const normal = new THREE.Vector3()
    .addScaledVector(axisX, dy)
    .addScaledVector(axisY, -dt)
    .normalize();
  const point = new THREE.Vector3(
    origin.x + axisX.x * startT,
    yStart,
    origin.z + axisX.z * startT,
  );
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
  const probe = point.clone().addScaledVector(new THREE.Vector3(0, 1, 0), 0.01);
  if (plane.distanceToPoint(probe) < 0) plane.negate();
  return plane;
}

function collectFacadeTopSamples(targets = state.facadePurlinTargets) {
  const list = targets || [];
  const samples = [];
  if (!list.length) return samples;

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const edgeA = new THREE.Vector3();
  const edgeB = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const center = new THREE.Vector3();

  for (const element of list) {
    const object = element.object;
    if (!object) continue;
    object.updateWorldMatrix(true, true);

    object.traverse((child) => {
      if (!child.isMesh || !child.geometry?.attributes?.position) return;
      const geometry = child.geometry;
      const position = geometry.attributes.position;
      const index = geometry.index;
      const triangleCount = Math.floor((index ? index.count : position.count) / 3);

      for (let triangle = 0; triangle < triangleCount; triangle += 1) {
        const ia = index ? index.getX(triangle * 3) : triangle * 3;
        const ib = index ? index.getX(triangle * 3 + 1) : triangle * 3 + 1;
        const ic = index ? index.getX(triangle * 3 + 2) : triangle * 3 + 2;

        a.fromBufferAttribute(position, ia).applyMatrix4(child.matrixWorld);
        b.fromBufferAttribute(position, ib).applyMatrix4(child.matrixWorld);
        c.fromBufferAttribute(position, ic).applyMatrix4(child.matrixWorld);
        edgeA.subVectors(b, a);
        edgeB.subVectors(c, a);
        normal.crossVectors(edgeA, edgeB);
        if (normal.lengthSq() < 1e-12) continue;
        normal.normalize();
        if (normal.y < 0.55) continue;

        center.copy(a).add(b).add(c).multiplyScalar(1 / 3);
        samples.push({ x: center.x, y: center.y, z: center.z });
      }
    });
  }

  return samples;
}

function buildFacadePurlinPlane(origin, axisX, length, bottomY) {
  const samples = state.facadePurlinSamples || [];
  if (!samples.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();

  const maxPerp = 8;
  const margin = 0.5;
  const points = [];
  let meanX = 0;
  let meanY = 0;
  let meanZ = 0;

  for (const sample of samples) {
    if (sample.y < bottomY + 0.5) continue;

    const dx = sample.x - origin.x;
    const dz = sample.z - origin.z;
    const t = dx * axis.x + dz * axis.y;
    if (t < -margin || t > length + margin) continue;

    const perp = Math.abs(dx * axis.y - dz * axis.x);
    if (perp > maxPerp) continue;

    points.push(sample);
    meanX += sample.x;
    meanY += sample.y;
    meanZ += sample.z;
  }

  if (points.length < 4) return null;
  meanX /= points.length;
  meanY /= points.length;
  meanZ /= points.length;

  let sumXX = 0;
  let sumZZ = 0;
  let sumXZ = 0;
  let sumXY = 0;
  let sumZY = 0;

  for (const point of points) {
    const dx = point.x - meanX;
    const dy = point.y - meanY;
    const dz = point.z - meanZ;
    sumXX += dx * dx;
    sumZZ += dz * dz;
    sumXZ += dx * dz;
    sumXY += dx * dy;
    sumZY += dz * dy;
  }

  const determinant = sumXX * sumZZ - sumXZ * sumXZ;
  let slopeX = 0;
  let slopeZ = 0;

  if (Math.abs(determinant) > Math.max(1e-8, sumXX * sumZZ * 1e-7)) {
    slopeX = (sumXY * sumZZ - sumZY * sumXZ) / determinant;
    slopeZ = (sumZY * sumXX - sumXY * sumXZ) / determinant;
  } else if (sumZZ > 1e-8) {
    slopeZ = sumZY / sumZZ;
  } else if (sumXX > 1e-8) {
    slopeX = sumXY / sumXX;
  }

  const intercept = meanY - slopeX * meanX - slopeZ * meanZ;
  const midX = origin.x + axisX.x * (length * 0.5);
  const midZ = origin.z + axisX.z * (length * 0.5);
  const flatY = slopeX * midX + slopeZ * midZ + intercept;

  let residualSum = 0;
  for (const point of points) {
    const predicted = slopeX * point.x + slopeZ * point.z + intercept;
    const residual = point.y - predicted;
    residualSum += residual * residual;
  }
  const rms = Math.sqrt(residualSum / points.length);

  return {
    slopeX,
    slopeZ,
    intercept,
    flatY,
    samples: points.length,
    rms,
  };
}

function buildFacadeWallTopProfile(origin, axisX, length, bottomY, margin = 2.5, axisZ = null) {
  const samples = state.facadeWallSamples || [];
  if (!samples.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();
  const normal = axisZ
    ? new THREE.Vector2(axisZ.x, axisZ.z).normalize()
    : new THREE.Vector2(-axis.y, axis.x);

  const binSize = 0.25;
  const bins = new Map();
  const planeTolerance = 0.35;

  for (const sample of samples) {
    if (sample.y < bottomY + 0.5) continue;

    const dx = sample.x - origin.x;
    const dz = sample.z - origin.z;
    const t = dx * axis.x + dz * axis.y;
    if (t < -margin || t > length + margin) continue;

    const perp = Math.abs(dx * normal.x + dz * normal.y);
    if (perp > planeTolerance) continue;

    const bin = Math.floor(t / binSize);
    const current = bins.get(bin);
    if (!current || sample.y > current.y) bins.set(bin, { t, y: sample.y });
  }

  if (!bins.size) return null;

  return [...bins.values()].sort((a, b) => a.t - b.t);
}

function buildFacadePurlinGableProfile(origin, axisX, length, bottomY, axisZ = null, tolerance = 0.35) {
  const targets = state.facadePurlinTargets || [];
  if (!targets.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();
  const normal = axisZ
    ? new THREE.Vector2(axisZ.x, axisZ.z).normalize()
    : new THREE.Vector2(-axis.y, axis.x);
  const plane = origin.x * normal.x + origin.z * normal.y;
  const points = [];
  const bbox = new THREE.Box3();

  for (const element of targets) {
    const object = element.object;
    if (!object) continue;
    bbox.setFromObject(object);
    if (bbox.isEmpty()) continue;

    const size = bbox.getSize(new THREE.Vector3());
    const horizontal = [size.x, size.z].sort((a, b) => a - b);
    if (horizontal[1] < 2 || horizontal[0] > 0.8 || size.y > 0.8) continue;

    const longAlongX = size.x >= size.z;
    const longDot = Math.abs(longAlongX ? normal.x : normal.y);
    if (longDot < 0.7) continue;

    let minN = Infinity;
    let maxN = -Infinity;
    for (const x of [bbox.min.x, bbox.max.x]) {
      for (const z of [bbox.min.z, bbox.max.z]) {
        const n = x * normal.x + z * normal.y;
        minN = Math.min(minN, n);
        maxN = Math.max(maxN, n);
      }
    }
    if (plane < minN - tolerance || plane > maxN + tolerance) continue;
    if (bbox.max.y <= bottomY + 0.3) continue;

    const center = bbox.getCenter(new THREE.Vector3());
    const t = (center.x - origin.x) * axis.x + (center.z - origin.z) * axis.y;
    if (t < -0.5 || t > length + 0.5) continue;
    points.push({ t, y: bbox.max.y });
  }

  if (points.length < 4) return null;

  const byT = new Map();
  for (const point of points) {
    const key = Math.round(point.t * 10) / 10;
    const current = byT.get(key);
    if (!current || point.y > current.y) byT.set(key, { t: key, y: point.y });
  }
  const unique = [...byT.values()].sort((a, b) => a.t - b.t);
  if (unique.length < 4) return null;

  const maxY = Math.max(...unique.map((point) => point.y));
  const topPoints = unique.filter((point) => point.y >= maxY - 0.02);
  const ridgeT = topPoints.reduce((sum, point) => sum + point.t, 0) / topPoints.length;
  const left = unique.filter((point) => point.t < ridgeT - 1e-3);
  const right = unique.filter((point) => point.t > ridgeT + 1e-3);
  if (left.length < 2 || right.length < 2) return null;

  const leftLine = fitFacadeProfileLine(left);
  const rightLine = fitFacadeProfileLine(right);
  if (!leftLine || !rightLine) return null;
  if (leftLine.slope <= 0.005 || rightLine.slope >= -0.005) return null;

  const denominator = leftLine.slope - rightLine.slope;
  if (Math.abs(denominator) < 1e-4) return null;
  const apexT = (rightLine.intercept - leftLine.intercept) / denominator;
  const apexY = leftLine.slope * apexT + leftLine.intercept;
  if (!Number.isFinite(apexT) || !Number.isFinite(apexY)) return null;
  if (apexT < 0 || apexT > length) return null;
  if (apexY < maxY - 0.15 || apexY > maxY + 0.15) return null;

  return [
    { t: 0, y: leftLine.intercept },
    { t: apexT, y: apexY },
    { t: length, y: rightLine.slope * length + rightLine.intercept },
  ];
}

function buildFacadePurlinBboxProfile(origin, axisX, length, bottomY, axisZ = null, tolerance = 0.35, useBottom = false) {
  const targets = state.facadePurlinTargets || [];
  if (!targets.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();
  const normal = axisZ
    ? new THREE.Vector2(axisZ.x, axisZ.z).normalize()
    : new THREE.Vector2(-axis.y, axis.x);
  const plane = origin.x * normal.x + origin.z * normal.y;
  const points = new Map();
  const bbox = new THREE.Box3();

  for (const element of targets) {
    const object = element.object;
    if (!object) continue;
    bbox.setFromObject(object);
    if (bbox.isEmpty()) continue;

    const size = bbox.getSize(new THREE.Vector3());
    const horizontal = [size.x, size.z].sort((a, b) => a - b);
    if (horizontal[1] < 2 || horizontal[0] > 0.8 || size.y > 0.8) continue;

    const longAlongX = size.x >= size.z;
    const longDot = Math.abs(longAlongX ? normal.x : normal.y);
    if (longDot < 0.7) continue;

    let minN = Infinity;
    let maxN = -Infinity;
    let minT = Infinity;
    let maxT = -Infinity;
    for (const x of [bbox.min.x, bbox.max.x]) {
      for (const z of [bbox.min.z, bbox.max.z]) {
        const n = x * normal.x + z * normal.y;
        const t = (x - origin.x) * axis.x + (z - origin.z) * axis.y;
        minN = Math.min(minN, n);
        maxN = Math.max(maxN, n);
        minT = Math.min(minT, t);
        maxT = Math.max(maxT, t);
      }
    }

    if (plane < minN - tolerance || plane > maxN + tolerance) continue;
    if (maxT < 0 || minT > length) continue;
    if (bbox.max.y <= bottomY + 0.3) continue;

    const t = (Math.max(0, minT) + Math.min(length, maxT)) / 2;
    const key = Math.round(t * 20) / 20;
    const y = useBottom ? bbox.min.y : bbox.max.y;
    const current = points.get(key);
    if (!current || y > current.y) points.set(key, { t, y });
  }

  if (points.size < 2) return null;
  return [...points.values()].sort((a, b) => a.t - b.t);
}

function buildFacadeRoofRayProfile(origin, axisX, length, bottomY, axisZ = null) {
  const targets = state.facadePurlinTargets || [];
  if (!targets.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();
  const bounds = facadeModelBounds();
  const originPoint = new THREE.Vector3();
  const points = [];
  const step = 0.25;

  for (let t = 0; t <= length + 0.001; t += step) {
    const x = origin.x + axis.x * t;
    const z = origin.z + axis.y * t;
    originPoint.set(x, bounds.max.y + 1, z);
    const hits = facadeRaycast(originPoint, facadeDown, targets);
    if (!hits.length) continue;
    const y = hits[0].point.y;
    if (y <= bottomY + 0.2) continue;
    points.push({ t: Math.min(t, length), y });
  }

  return points.length >= 2 ? points : null;
}

function buildFacadePurlinProfile(origin, axisX, length, bottomY, margin = 2.5, wallProfile = null, axisZ = null) {
  const samples = state.facadePurlinSamples || [];
  if (!samples.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();
  const normal = axisZ
    ? new THREE.Vector2(axisZ.x, axisZ.z).normalize()
    : new THREE.Vector2(-axis.y, axis.x);

  const binSize = 0.25;
  const candidates = [];
  const planeCounts = new Map();

  for (const sample of samples) {
    if (sample.y < bottomY + 0.4) continue;

    const dx = sample.x - origin.x;
    const dz = sample.z - origin.z;
    const t = dx * axis.x + dz * axis.y;
    if (t < -margin || t > length + margin) continue;

    const perp = Math.abs(dx * normal.x + dz * normal.y);
    if (perp < 0.05 || perp > 25) continue;

    const planeKey = Math.round(perp * 2) / 2;
    planeCounts.set(planeKey, (planeCounts.get(planeKey) || 0) + 1);
    candidates.push({ t, y: sample.y, perp });
  }

  if (!candidates.length) return null;

  const nearestPlane = [...planeCounts.entries()]
    .filter(([, count]) => count >= 3)
    .sort((a, b) => a[0] - b[0])[0]?.[0]
    ?? [...planeCounts.entries()].sort((a, b) => a[0] - b[0])[0]?.[0];

  const bins = new Map();
  for (const candidate of candidates) {
    if (Math.abs(candidate.perp - nearestPlane) > 3.0) continue;
    const bin = Math.floor(candidate.t / binSize);
    const current = bins.get(bin);
    if (!current || candidate.y > current.y) {
      bins.set(bin, { t: candidate.t, y: candidate.y });
    }
  }

  if (!bins.size) return null;

  return [...bins.values()].sort((a, b) => a.t - b.t);
}

function facadeProfileEnvelope(profile, halfWindow = 1.5) {
  if (!profile?.length) return null;

  return profile.map((point) => {
    let maxY = -Infinity;
    for (const other of profile) {
      if (Math.abs(other.t - point.t) <= halfWindow) maxY = Math.max(maxY, other.y);
    }
    return { t: point.t, y: maxY };
  });
}

function fitFacadeProfileLine(points) {
  if (points.length < 2) return null;
  let sumT = 0;
  let sumY = 0;
  let sumTT = 0;
  let sumTY = 0;

  for (const point of points) {
    sumT += point.t;
    sumY += point.y;
    sumTT += point.t * point.t;
    sumTY += point.t * point.y;
  }

  const count = points.length;
  const denominator = count * sumTT - sumT * sumT;
  if (Math.abs(denominator) < 1e-9) return null;

  const slope = (count * sumTY - sumT * sumY) / denominator;
  const intercept = (sumY - slope * sumT) / count;
  return { slope, intercept };
}

function sharpenFacadePurlinProfile(profile) {
  if (!profile || profile.length < 4) return profile;

  let maxY = -Infinity;
  let minY = Infinity;
  let maxIndex = 0;
  profile.forEach((point, index) => {
    minY = Math.min(minY, point.y);
    if (point.y > maxY) {
      maxY = point.y;
      maxIndex = index;
    }
  });

  const band = Math.max(0.03, (maxY - minY) * 0.08);
  let plateauStart = maxIndex;
  let plateauEnd = maxIndex;
  while (plateauStart > 0 && profile[plateauStart - 1].y >= maxY - band) plateauStart -= 1;
  while (plateauEnd < profile.length - 1 && profile[plateauEnd + 1].y >= maxY - band) plateauEnd += 1;

  const leftPoints = profile.slice(0, plateauStart);
  const rightPoints = profile.slice(plateauEnd + 1);
  if (leftPoints.length < 2 || rightPoints.length < 2) return profile;

  const leftLine = fitFacadeProfileLine(leftPoints);
  const rightLine = fitFacadeProfileLine(rightPoints);
  if (!leftLine || !rightLine) return profile;
  if (leftLine.slope <= 0.01 || rightLine.slope >= -0.01) return profile;

  const denominator = leftLine.slope - rightLine.slope;
  if (Math.abs(denominator) < 1e-5) return profile;

  const ridgeT = (rightLine.intercept - leftLine.intercept) / denominator;
  const ridgeY = leftLine.slope * ridgeT + leftLine.intercept;
  const first = profile[0];
  const last = profile[profile.length - 1];

  if (ridgeT <= first.t || ridgeT >= last.t) return profile;
  if (ridgeY < maxY - 0.25 || ridgeY > maxY + 0.35) return profile;

  return [
    { t: first.t, y: leftLine.slope * first.t + leftLine.intercept },
    { t: ridgeT, y: ridgeY },
    { t: last.t, y: rightLine.slope * last.t + rightLine.intercept },
  ];
}

function trimFacadeProfileToRange(profile, length) {
  if (!profile?.length || !(length > 0)) return profile;

  const inside = profile
    .filter((point) => point.t >= -1e-4 && point.t <= length + 1e-4)
    .map((point) => ({ t: THREE.MathUtils.clamp(point.t, 0, length), y: point.y }));
  if (!inside.length) return null;

  if (inside[0].t > 1e-4) {
    const first = inside[0];
    const second = inside[1];
    const slope = second
      ? (second.y - first.y) / Math.max(second.t - first.t, 1e-6)
      : 0;
    inside.unshift({ t: 0, y: first.y + slope * (0 - first.t) });
  }

  const last = inside[inside.length - 1];
  if (last.t < length - 1e-4) {
    const previous = inside[inside.length - 2];
    const slope = previous
      ? (last.y - previous.y) / Math.max(last.t - previous.t, 1e-6)
      : 0;
    inside.push({ t: length, y: last.y + slope * (length - last.t) });
  }
  return inside;
}

function buildFacadeTopClipPlanes(profile, startT, endT, origin, axisX, axisY) {
  const planes = [];
  if (!profile?.length) return planes;

  const planePoint = new THREE.Vector3();
  const bottomProbe = new THREE.Vector3();

  for (let index = 1; index < profile.length; index += 1) {
    const previous = profile[index - 1];
    const next = profile[index];
    const dt = next.t - previous.t;
    if (dt <= 1e-6 || next.t < startT || previous.t > endT) continue;

    const dy = next.y - previous.y;
    const normal = new THREE.Vector3()
      .addScaledVector(axisX, dy)
      .addScaledVector(axisY, -dt)
      .normalize();
    const t = THREE.MathUtils.clamp(startT, previous.t, next.t);
    const y = previous.y + (t - previous.t) * (dy / dt);
    planePoint.set(
      origin.x + axisX.x * t,
      y,
      origin.z + axisX.z * t,
    );
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, planePoint);
    bottomProbe.set(planePoint.x, y - 0.01, planePoint.z);
    if (plane.distanceToPoint(bottomProbe) < 0) plane.negate();
    planes.push(plane);
  }

  if (!planes.length && Number.isFinite(profile[0].y)) {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(origin.x, profile[0].y, origin.z),
    );
    planes.push(plane);
  }

  return planes;
}

function trimFacadeGableProfile(profile) {
  if (!profile || profile.length < 3) return profile;

  let peakIndex = 0;
  for (let index = 1; index < profile.length; index += 1) {
    if (profile[index].y > profile[peakIndex].y) peakIndex = index;
  }

  if (peakIndex === 0 || peakIndex === profile.length - 1) return profile;

  const peak = profile[peakIndex];
  const threshold = peak.y - 0.3;

  let left = profile[0];
  for (let index = peakIndex - 1; index >= 0; index -= 1) {
    left = profile[index];
    if (left.y <= threshold) break;
  }

  let right = profile[profile.length - 1];
  for (let index = peakIndex + 1; index < profile.length; index += 1) {
    right = profile[index];
    if (right.y <= threshold) break;
  }

  if (peak.y <= Math.max(left.y, right.y) + 0.3) return profile;

  return [left, peak, right];
}

function combineFacadeGableProfiles(wallProfile, purlinProfile) {
  if (!wallProfile?.length) return purlinProfile;
  if (!purlinProfile?.length) return wallProfile;

  const wallPeak = wallProfile.reduce((best, point) => point.y > best.y ? point : best, wallProfile[0]);
  const purlinPeak = purlinProfile.reduce((best, point) => point.y > best.y ? point : best, purlinProfile[0]);
  const rise = purlinPeak.y - wallPeak.y;

  if (rise <= 0.02 || rise > 0.5) return wallProfile;
  if (wallPeak.t <= wallProfile[0].t || wallPeak.t >= wallProfile[wallProfile.length - 1].t) {
    return wallProfile;
  }

  return [
    wallProfile[0],
    { t: wallPeak.t, y: purlinPeak.y },
    wallProfile[wallProfile.length - 1],
  ];
}

function facadePurlinProfileHeight(profile, t) {
  if (!profile?.length) return null;

  if (t <= profile[0].t) return profile[0].y;
  if (t >= profile[profile.length - 1].t) return profile[profile.length - 1].y;

  for (let index = 1; index < profile.length; index += 1) {
    const previous = profile[index - 1];
    const next = profile[index];
    if (t <= next.t) {
      const factor = (t - previous.t) / Math.max(next.t - previous.t, 1e-6);
      return previous.y + (next.y - previous.y) * factor;
    }
  }

  return profile[profile.length - 1].y;
}

function facadePurlinPlaneHeight(plane, x, z) {
  if (!plane) return null;
  if (Number.isFinite(plane.slopeX) && Number.isFinite(plane.slopeZ)) {
    return plane.slopeX * x + plane.slopeZ * z + plane.intercept;
  }
  return plane.flatY;
}

function facadePurlinTopForT(context, t) {
  if (!context) return null;
  if (context.plane) {
    const x = context.origin.x + context.axisX.x * t;
    const z = context.origin.z + context.axisX.z * t;
    return facadePurlinPlaneHeight(context.plane, x, z);
  }
  if (!context.profile?.length) return null;
  return facadePurlinProfileHeight(context.profile, t);
}

function facadePurlinTopAt(x, z, bounds, context = null) {
  if (!context) return state.facadePurlinTopY ?? null;
  if (context.plane) return facadePurlinPlaneHeight(context.plane, x, z);
  if (!context.profile?.length) return null;

  const dx = x - context.origin.x;
  const dz = z - context.origin.z;
  const t = dx * context.axisX.x + dz * context.axisX.z;
  return facadePurlinProfileHeight(context.profile, t);
}

function facadeTopAt(x, z, bottomY, normal, bounds, purlinContext = null) {
  const purlinTop = facadePurlinTopAt(x, z, bounds, purlinContext);
  if (purlinTop !== null) return purlinTop;

  const targets = state.facadeWallTargets || [];
  if (!targets.length) return bounds.max.y;

  const origin = new THREE.Vector3(x, bounds.max.y + 1, z);
  let hits = facadeRaycast(origin, facadeDown, targets);
  if (!hits.length) {
    hits = facadeRaycast(origin, facadeDown, state.facadeTargets || []);
  }

  let top = hits.length ? hits[0].point.y : null;
  if (top === null) top = bounds.max.y;
  return top;
}

const FACADE_MARKER_PIXELS = 12;

function updateFacadeMarkerScale() {
  const marker = state.facadeMarker;
  if (!marker) return;

  const distance = camera.position.distanceTo(marker.position);
  const worldPerPixel = (2 * Math.max(distance, 1e-6) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
    / Math.max(window.innerHeight, 1);
  marker.scale.setScalar(worldPerPixel * (FACADE_MARKER_PIXELS / 2));
}

function setFacadeMarker(point) {
  clearFacadeMarker();
  const geometry = new THREE.SphereGeometry(1, 16, 12);
  const material = new THREE.MeshBasicMaterial({
    color: 0xd7ff63,
    depthTest: false,
    transparent: true,
    opacity: 0.95,
  });
  const marker = new THREE.Mesh(geometry, material);
  marker.position.copy(point);
  marker.renderOrder = 1005;
  marker.frustumCulled = false;
  scene.add(marker);
  state.facadeMarker = marker;
  updateFacadeMarkerScale();
}

function clearFacadeMarker() {
  if (!state.facadeMarker) return;
  state.facadeMarker.removeFromParent();
  state.facadeMarker.geometry.dispose();
  state.facadeMarker.material.dispose();
  state.facadeMarker = null;
}

function updateFacadeModePanel() {
  if (!dom.facadeModePanel) return;
  const rowIndex = state.facadeEditRow;
  const row = Number.isInteger(rowIndex) ? state.facadeRows[rowIndex] : null;
  const placementActive = state.facadeMode
    || state.facadeCutMode
    || state.facadeWallManualMode
    || state.facadeRoofManualMode;
  const visible = Boolean(row) && !placementActive;
  dom.facadeModePanel.hidden = !visible;
  if (!visible) return;

  dom.facadeModeTitle.textContent = `${t('facadeModeTitle')} ${rowIndex + 1}`;
  const buttons = [
    ['move', dom.btnFacadeModeMove, 'facadeModeMove', 'facadeModeMoveTitle'],
    ['resize', dom.btnFacadeModeResize, 'facadeModeResize', 'facadeModeResizeTitle'],
    ['rotate', dom.btnFacadeModeRotate, 'facadeModeRotate', 'facadeModeRotateTitle'],
    ['cut', dom.btnFacadeModeCut, 'facadeModeCut', 'facadeModeCutTitle'],
  ];
  for (const [mode, button, label, title] of buttons) {
    if (!button) continue;
    button.querySelector('.facade-mode-label').textContent = t(label);
    button.title = t(title);
    button.setAttribute('aria-pressed', String(state.facadeEditMode === mode));
    button.classList.toggle('active', state.facadeEditMode === mode);
  }
  if (dom.btnFacadeModeCut) {
    const canCut = Boolean(row);
    dom.btnFacadeModeCut.disabled = !canCut;
    dom.btnFacadeModeCut.title = canCut
      ? t('facadeModeCutTitle')
      : t('facadeModeCutUnavailable');
  }
  if (dom.btnFacadeModeOpeningCut) {
    const label = dom.btnFacadeModeOpeningCut.querySelector('.facade-mode-label');
    if (label) label.textContent = t('facadeOpeningCutButton');
    const supported = Boolean(row) && facadeRowSupportsOpeningCut(row);
    dom.btnFacadeModeOpeningCut.disabled = !supported;
    dom.btnFacadeModeOpeningCut.title = supported
      ? t('facadeOpeningCutTitle')
      : t('facadeOpeningCutUnavailable');
    const active = Boolean(state.facadeCutMode && state.facadeCutKind === 'opening');
    dom.btnFacadeModeOpeningCut.setAttribute('aria-pressed', String(active));
    dom.btnFacadeModeOpeningCut.classList.toggle('active', active);
  }
  if (dom.btnFacadeModeTwoPlaneCut) {
    const label = dom.btnFacadeModeTwoPlaneCut.querySelector('.facade-mode-label');
    if (label) label.textContent = t('facadeTwoPlaneCutButton');
    dom.btnFacadeModeTwoPlaneCut.disabled = !row;
    dom.btnFacadeModeTwoPlaneCut.title = t('facadeTwoPlaneCutTitle');
    const active = Boolean(state.facadeCutMode && state.facadeCutKind === 'two-plane');
    dom.btnFacadeModeTwoPlaneCut.setAttribute('aria-pressed', String(active));
    dom.btnFacadeModeTwoPlaneCut.classList.toggle('active', active);
  }
}

function updateFacadeHud() {
  if (!dom.facadeHudText || !dom.facadeHudMeta) return;
  updateFacadeModePanel();

  if (state.facadeCutMode) {
    if (state.facadeCutKind === 'opening') {
      const count = Array.isArray(state.facadeOpeningCutPoints)
        ? state.facadeOpeningCutPoints.length
        : 0;
      dom.facadeHudText.textContent = t('facadeOpeningCutHint', { n: count });
      dom.facadeHudMeta.textContent = t('facadeOpeningCutMeta');
    } else if (state.facadeCutKind === 'two-plane') {
      dom.facadeHudText.textContent = state.facadeCutStage === 'first-plane'
        ? t('facadeTwoPlaneCutHintFirst')
        : (state.facadeCutStage === 'second-plane'
          ? t('facadeTwoPlaneCutHintSecond')
          : t('facadeTwoPlaneCutHintSide'));
      dom.facadeHudMeta.textContent = t('facadeTwoPlaneCutMeta');
    } else {
      dom.facadeHudText.textContent = state.facadeCutStage === 'side'
        ? t('facadeWallCutHintSide')
        : t('facadeWallCutHintPlane');
      dom.facadeHudMeta.textContent = t('facadeWallCutMeta');
    }
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeWallManualMode) {
    const stage = state.facadeWallManualStage;
    dom.facadeHudText.textContent = stage === 'height'
      ? t('facadeWallManualHintHeight')
      : (stage === 'second'
        ? t('facadeWallManualHintSecond')
        : t('facadeWallManualHintFirst'));
    dom.facadeHudMeta.textContent = stage === 'height'
      ? `${Math.round(state.facadeWallManualHeight * 1000)} ${t('facadeOffsetUnit')} · ${t('facadeWallManualMeta')}`
      : t('facadeWallManualMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeRoofManualMode) {
    const stage = state.facadeRoofManualStage;
    dom.facadeHudText.textContent = stage === 'eave-first'
      ? t('facadeRoofManualHintFirst')
      : stage === 'eave-second'
        ? t('facadeRoofManualHintSecond')
        : t('facadeRoofManualHintSlope');
    dom.facadeHudMeta.textContent = t('facadeRoofManualMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeRoofMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeRoofHintSecond')
      : t('facadeRoofHintFirst');
    dom.facadeHudMeta.textContent = t('facadeRoofHintMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeGatesMode) {
    dom.facadeHudText.textContent = state.facadeGateFirst
      ? t('facadeGatesHintSecond')
      : t('facadeGatesHintFirst');
    dom.facadeHudMeta.textContent = t('facadeGatesMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeOuterCornerMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeCornerHintSecond')
      : t('facadeCornerHintFirst');
    dom.facadeHudMeta.textContent = state.facadeStage === 'second'
      ? t('facadeCornerMetaSecond')
      : t('facadeCornerMetaFirst');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeTorblendeMode) {
    dom.facadeHudText.textContent = t('facadeTorblendeHint');
    dom.facadeHudMeta.textContent = t('facadeTorblendeMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeTorblechMode) {
    dom.facadeHudText.textContent = t('facadeTorblechHint');
    dom.facadeHudMeta.textContent = t('facadeTorblechMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeDetailFrameMode) {
    dom.facadeHudText.textContent = t('facadeDetailFrameHint');
    dom.facadeHudMeta.textContent = t('facadeDetailFrameMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeDetailSpanMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeDetailSpanHintSecond')
      : t('facadeDetailSpanHintFirst');
    dom.facadeHudMeta.textContent = t('facadeDetailSpanMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeDetailRunMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeDetailRunHintSecond')
      : t('facadeDetailRunHintFirst');
    dom.facadeHudMeta.textContent = t('facadeDetailRunMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeDetail4Mode) {
    dom.facadeHudText.textContent = t('facadeDetail4Hint');
    dom.facadeHudMeta.textContent = t('facadeDetail4Meta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeUnderMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeUnderHintSecond')
      : t('facadeUnderHintFirst');
    dom.facadeHudMeta.textContent = t('facadeUnderHintMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeCapMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeCapHintSecond')
      : t('facadeCapHintFirst');
    dom.facadeHudMeta.textContent = t('facadeCapHintMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeBlendeMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeBlendeHintSecond')
      : t('facadeBlendeHintFirst');
    dom.facadeHudMeta.textContent = state.facadeElement?.strip
      ? t('facadeBlendeStripHintMeta')
      : t('facadeBlendeHintMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeBaseMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeBaseHintSecond')
      : t('facadeBaseHintFirst');
    dom.facadeHudMeta.textContent = t('facadeBaseHintMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  dom.facadeHudText.textContent = state.facadeStage === 'second'
    ? t('facadeHintSecond')
    : t('facadeHintFirst');
  dom.facadeHudMeta.textContent = t('facadeHintMeta', {
    offset: Math.round(state.facadeOffset * 1000),
  });
  dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
}

const FACADE_GROUP_LABEL = 'wandtrapezblezh';
const FACADE_DETAIL_TYPE_KEY = 'detail1';

function clearFacadeSheetOutline() {
  facadeCornerHoverSheet = null;
  for (const child of [...facadeSelectionGroup.children]) {
    facadeSelectionGroup.remove(child);
    child.geometry?.dispose?.();
    if (child.userData?.ownsFacadeMaterial) child.material?.dispose?.();
  }
  facadeSelectionGroup.visible = false;
}

function setFacadePanelOpen(open) {
  if (open && state.facadeCutMode) return;
  const count = state.facadeSheets.length;
  const next = Boolean(open && count);
  const showChip = !next && count > 0;

  state.facadePanelOpen = next;
  dom.facadeElementsPanel.classList.toggle('open', next);
  dom.facadeElementsPanel.setAttribute('aria-hidden', String(!next));
  dom.btnFacadeSheets.textContent = next ? t('facadeSheetsHide') : t('facadeSheets');
  dom.btnFacadeSheets.disabled = count === 0;

  dom.facadeChipCount.textContent = String(count);
  dom.btnFacadePanelChip.classList.toggle('visible', showChip);
  dom.btnFacadePanelChip.setAttribute('aria-hidden', String(!showChip));
  dom.btnFacadePanelChip.setAttribute('aria-label', `${t('facadeElementsTitle')} В· ${count}`);
}

function facadeTrashIcon() {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NAMESPACE, 'use');
  use.setAttribute('href', '#i-trash');
  svg.append(use);
  return svg;
}

function setFacadeEyeState(control, visible, label) {
  if (!control) return;
  control.use.setAttribute('href', visible ? '#i-eye' : '#i-eye-off');
  control.button.classList.toggle('is-hidden', !visible);
  control.button.setAttribute('aria-pressed', String(visible));
  control.button.setAttribute('aria-label', `${visible ? t('historyHide') : t('historyShow')} ${label}`);
}

function createFacadeCoordinateField(label, value, step, unit, onCommit) {
  const field = document.createElement('label');
  field.className = 'facade-coord-field';
  const name = document.createElement('span');
  name.textContent = label;
  const input = document.createElement('input');
  input.type = 'number';
  input.step = String(step);
  input.value = value;
  input.setAttribute('aria-label', `${label}, ${unit}`);
  const suffix = document.createElement('span');
  suffix.className = 'facade-coord-unit';
  suffix.textContent = unit;
  input.addEventListener('change', onCommit);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    onCommit();
    input.blur();
  });
  field.append(name, input, suffix);
  return { field, input };
}

function formatFacadeRotationAngle(value) {
  const rounded = Math.round(value * 100) / 100;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function createFacadeRotationSettings(row, rowIndex, applyEuler = null) {
  const commitRotation = (euler) => {
    if (typeof applyEuler === 'function') applyEuler(euler);
    else setFacadeRowRotationEuler(rowIndex, euler);
  };
  const wrapper = document.createElement('div');
  wrapper.className = 'facade-rotation-settings';
  const heading = document.createElement('span');
  heading.className = 'facade-coord-heading';
  heading.textContent = t('facadeRotationTitle');
  wrapper.append(heading);

  const fields = document.createElement('div');
  fields.className = 'facade-rotation-fields';
  const euler = facadeRotationEulerDegrees(row);
  const makeField = (axis, label) => {
    const field = document.createElement('label');
    field.className = 'facade-rotation-field';
    const name = document.createElement('span');
    name.textContent = label;
    const input = document.createElement('input');
    input.type = 'number';
    input.step = '1';
    input.value = formatFacadeRotationAngle(euler[axis]);
    input.setAttribute('aria-label', `${t('facadeRotationTitle')} ${label}`);
    const unit = document.createElement('span');
    unit.className = 'facade-coord-unit';
    unit.textContent = '°';
    field.append(name, input, unit);
    return { field, input };
  };
  const xField = makeField('x', 'X');
  const yField = makeField('y', 'Y');
  const zField = makeField('z', 'Z');
  const applyRotation = () => {
    const x = Number(xField.input.value);
    const y = Number(yField.input.value);
    const z = Number(zField.input.value);
    if (![x, y, z].every(Number.isFinite)) {
      renderFacadeSheetPanel(false);
      return;
    }
    commitRotation({ x, y, z });
  };
  for (const field of [xField, yField, zField]) {
    field.input.addEventListener('change', applyRotation);
    field.input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      event.stopPropagation();
      applyRotation();
      field.input.blur();
    });
  }
  fields.append(xField.field, yField.field, zField.field);

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'facade-rotation-reset';
  reset.textContent = t('facadeRotationReset');
  reset.addEventListener('click', (event) => {
    event.stopPropagation();
    commitRotation({ x: 0, y: 0, z: 0 });
  });

  const hint = document.createElement('span');
  hint.className = 'facade-rotation-hint';
  hint.textContent = t('facadeRotationHint');
  wrapper.append(fields, reset, hint);
  return wrapper;
}

function createFacadeCoordinateSettings(row, rowIndex) {
  const details = document.createElement('details');
  details.className = 'facade-coords';
  details.open = state.facadeCoordsOpen === true;
  details.addEventListener('toggle', () => {
    state.facadeCoordsOpen = details.open;
  });
  const summary = document.createElement('summary');
  summary.textContent = t('facadeCoordsTitle');
  details.append(summary);

  const origin = facadeRowFrame(row).origin;
  const local = facadeRowLocalPosition(row) || new THREE.Vector3();
  const worldRow = document.createElement('div');
  worldRow.className = 'facade-coord-row';
  const worldTitle = document.createElement('span');
  worldTitle.className = 'facade-coord-heading';
  worldTitle.textContent = t('facadeCoordsWorld');
  worldRow.append(worldTitle);
  const worldX = createFacadeCoordinateField('X', origin.x.toFixed(3), '0.001', 'м', () => {});
  const worldY = createFacadeCoordinateField('Y', origin.y.toFixed(3), '0.001', 'м', () => {});
  const worldZ = createFacadeCoordinateField('Z', origin.z.toFixed(3), '0.001', 'м', () => {});
  const applyWorld = () => {
    const x = Number(worldX.input.value);
    const y = Number(worldY.input.value);
    const z = Number(worldZ.input.value);
    if (![x, y, z].every(Number.isFinite)) {
      renderFacadeSheetPanel(false);
      return;
    }
    setFacadeRowWorldPosition(rowIndex, new THREE.Vector3(x, y, z));
  };
  for (const field of [worldX, worldY, worldZ]) {
    field.input.onchange = applyWorld;
  }
  worldRow.append(worldX.field, worldY.field, worldZ.field);

  const localRow = document.createElement('div');
  localRow.className = 'facade-coord-row';
  const localTitle = document.createElement('span');
  localTitle.className = 'facade-coord-heading';
  localTitle.textContent = t('facadeCoordsLocal');
  localRow.append(localTitle);
  const localX = createFacadeCoordinateField('X', String(Math.round(local.x * 1000)), '1', 'мм', () => {});
  const localY = createFacadeCoordinateField('Y', String(Math.round(local.y * 1000)), '1', 'мм', () => {});
  const localZ = createFacadeCoordinateField('Z', String(Math.round(local.z * 1000)), '1', 'мм', () => {});
  const applyLocal = () => {
    const x = Number(localX.input.value) / 1000;
    const y = Number(localY.input.value) / 1000;
    const z = Number(localZ.input.value) / 1000;
    if (![x, y, z].every(Number.isFinite)) {
      renderFacadeSheetPanel(false);
      return;
    }
    setFacadeRowLocalPosition(rowIndex, new THREE.Vector3(x, y, z));
  };
  for (const field of [localX, localY, localZ]) {
    field.input.onchange = applyLocal;
  }
  localRow.append(localX.field, localY.field, localZ.field);

  const sizeRow = document.createElement('div');
  sizeRow.className = 'facade-coord-row';
  const sizeTitle = document.createElement('span');
  sizeTitle.className = 'facade-coord-heading';
  sizeTitle.textContent = t('facadeSizeLength') + ' / ' + t('facadeSizeWidth');
  sizeRow.append(sizeTitle);
  const lengthValue = Number.isFinite(Number(row.params.length)) ? Number(row.params.length) : 0;
  const widthValue = Number.isFinite(Number(row.params.width)) ? Number(row.params.width) : 0;
  const lengthField = createFacadeCoordinateField(t('facadeSizeLength'), lengthValue.toFixed(3), '0.001', t('facadeSizeUnit'), () => {});
  const widthField = createFacadeCoordinateField(t('facadeSizeWidth'), widthValue.toFixed(3), '0.001', t('facadeSizeUnit'), () => {});
  const applySize = () => {
    const length = Number(lengthField.input.value);
    const width = Number(widthField.input.value);
    if (!Number.isFinite(length) || !Number.isFinite(width) || length <= 0 || width <= 0) {
      renderFacadeSheetPanel(false);
      return;
    }
    setFacadeRowSize(rowIndex, { length, width });
  };
  lengthField.input.onchange = applySize;
  widthField.input.onchange = applySize;
  sizeRow.append(lengthField.field, widthField.field);

  details.append(worldRow, localRow, sizeRow);
  if (state.facadeEditMode === 'rotate' && state.facadeEditRow === rowIndex) {
    details.append(createFacadeRotationSettings(row, rowIndex));
  }
  return details;
}

function renderFacadeSheetPanel(openPanel = false) {
  dom.facadeGroups.replaceChildren();
  dom.facadeElementsCount.textContent = String(state.facadeSheets.length);
  dom.facadeElementsMeta.textContent = t('facadeElementsMeta', {
    n: state.facadeSheets.length,
    rows: state.facadeRows.length,
  });

  const sheetsByRow = new Map();
  for (const sheet of state.facadeSheets) {
    if (!sheetsByRow.has(sheet.row)) sheetsByRow.set(sheet.row, []);
    sheetsByRow.get(sheet.row).push(sheet);
  }

  const typeGroups = new Map();

  state.facadeRows.forEach((row, rowIndex) => {
    const sheets = sheetsByRow.get(row) || [];
    if (!sheets.length) return;

    const rowParams = state.facadeRows[rowIndex]?.params || {};
    const rowElement = state.facadeElements.find((element) => element.id === rowParams.elementId);
    const typeKey = facadeRowTypeKey(row);
    let typeGroup = typeGroups.get(typeKey);

    if (!typeGroup) {
      const typeName = typeKey === FACADE_DETAIL_TYPE_KEY
        ? t('facadeDetailGroupName')
        : (rowElement?.name || typeKey);
      const typeColor = (rowParams.color || state.facadeColor).toLowerCase();
      const typeEl = document.createElement('div');
      typeEl.className = 'facade-type-group';
      typeEl.dataset.type = typeKey;

      const typeHead = document.createElement('div');
      typeHead.className = 'facade-type-group-head';
      typeHead.setAttribute('role', 'button');
      typeHead.setAttribute('tabindex', '0');

      const typeCaret = document.createElement('button');
      typeCaret.type = 'button';
      typeCaret.className = 'facade-type-caret';
      typeCaret.setAttribute('aria-label', typeName);
      const typeCaretSvg = document.createElementNS(SVG_NAMESPACE, 'svg');
      typeCaretSvg.setAttribute('viewBox', '0 0 24 24');
      typeCaretSvg.setAttribute('aria-hidden', 'true');
      const typeCaretUse = document.createElementNS(SVG_NAMESPACE, 'use');
      typeCaretUse.setAttribute('href', '#i-chevron');
      typeCaretSvg.append(typeCaretUse);
      typeCaret.append(typeCaretSvg);

      const typeDot = document.createElement('span');
      typeDot.className = 'facade-elements-dot';
      typeDot.setAttribute('aria-hidden', 'true');
      typeDot.style.background = typeColor;
      typeDot.style.boxShadow = `0 0 8px ${typeColor}80`;

      const typeNameEl = document.createElement('span');
      typeNameEl.className = 'facade-type-group-name';
      typeNameEl.textContent = typeName;

      const typeCountEl = document.createElement('span');
      typeCountEl.className = 'facade-type-group-count';

      const typeEye = makeEyeControl();
      typeEye.button.classList.add('facade-type-eye');

      typeHead.append(typeCaret, typeDot, typeNameEl, typeCountEl, typeEye.button);

      const typeBody = document.createElement('div');
      typeBody.className = 'facade-type-group-body';
      typeEl.append(typeHead, typeBody);

      const collapsed = state.facadeCollapsedTypes.has(typeKey);
      typeEl.classList.toggle('collapsed', collapsed);
      typeHead.setAttribute('aria-expanded', String(!collapsed));
      typeCaret.setAttribute('aria-label', collapsed
        ? `${t('historyShow')} ${typeName}`
        : `${t('historyHide')} ${typeName}`);

      const toggleType = () => {
        const isCollapsed = state.facadeCollapsedTypes.has(typeKey);
        if (isCollapsed) state.facadeCollapsedTypes.delete(typeKey);
        else state.facadeCollapsedTypes.add(typeKey);
        typeEl.classList.toggle('collapsed', !isCollapsed);
        typeHead.setAttribute('aria-expanded', String(isCollapsed));
        typeCaret.setAttribute('aria-label', isCollapsed
          ? `${t('historyShow')} ${typeName}`
          : `${t('historyHide')} ${typeName}`);
        updateFacadeCollapseAllButton();
      };
      typeHead.addEventListener('click', (event) => {
        if (event.target.closest('.eye-btn')) return;
        toggleType();
      });
      typeHead.addEventListener('keydown', (event) => {
        if (event.target !== typeHead) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          toggleType();
        }
      });
      typeEye.button.addEventListener('click', (event) => {
        event.stopPropagation();
        const allHidden = typeGroup.rows.length > 0
          && typeGroup.rows.every((item) => item.row.params?.hidden === true);
        setFacadeTypeHidden(typeKey, !allHidden);
      });

      typeGroup = {
        key: typeKey,
        name: typeName,
        el: typeEl,
        head: typeHead,
        body: typeBody,
        caret: typeCaret,
        countEl: typeCountEl,
        eye: typeEye,
        rows: [],
      };
      typeGroups.set(typeKey, typeGroup);
      dom.facadeGroups.append(typeEl);
    }

    typeGroup.rows.push({ row, rowIndex, sheets });

    if (rowParams.detail === true) {
      typeGroup.detailRows = typeGroup.detailRows || [];
      typeGroup.detailRows.push({ row, rowIndex, sheets });
      return;
    }

    const group = document.createElement('div');
    group.className = 'facade-elements-group';
    const expanded = state.facadeExpandedRows.has(rowIndex);
    group.classList.toggle('collapsed', !expanded);
    group.classList.toggle('is-hidden', rowParams.hidden === true);

    const head = document.createElement('div');
    head.className = 'facade-elements-group-head';
    head.setAttribute('role', 'button');
    head.setAttribute('tabindex', '0');
    head.setAttribute('aria-expanded', String(expanded));

    const caret = document.createElement('button');
    caret.type = 'button';
    caret.className = 'facade-group-caret';
    caret.setAttribute('aria-label', expanded ? t('historyHide') : t('historyShow'));
    const caretSvg = document.createElementNS(SVG_NAMESPACE, 'svg');
    caretSvg.setAttribute('viewBox', '0 0 24 24');
    caretSvg.setAttribute('aria-hidden', 'true');
    const caretUse = document.createElementNS(SVG_NAMESPACE, 'use');
    caretUse.setAttribute('href', '#i-chevron');
    caretSvg.append(caretUse);
    caret.append(caretSvg);

    const dot = document.createElement('span');
    dot.className = 'facade-elements-dot';
    dot.setAttribute('aria-hidden', 'true');

    const name = document.createElement('span');
    name.className = 'facade-elements-group-name';
    const specialKind = rowParams.kind;
    if (specialKind === 'roof' || specialKind === 'base' || specialKind === 'blende') {
      const fallback = specialKind === 'roof'
        ? 'facadeRoofGroup'
        : specialKind === 'base'
          ? 'facadeBaseGroup'
          : 'facadeBlendeGroup';
      name.textContent = rowElement?.name || t(fallback);
    } else {
      name.textContent = `${FACADE_GROUP_LABEL} ${rowIndex + 1}`;
    }

    const count = document.createElement('span');
    count.className = 'facade-elements-group-count';
    count.textContent = String(sheets.length);

    const rowFocus = makeFocusControl();
    rowFocus.classList.add('facade-row-focus');
    rowFocus.setAttribute('aria-label', `${t('focusElement')}: ${name.textContent}`);
    rowFocus.title = t('focusElement');
    rowFocus.addEventListener('click', (event) => {
      event.stopPropagation();
      focusObjects([row.group]);
    });
    rowFocus.addEventListener('keydown', (event) => event.stopPropagation());

    const rowEye = makeEyeControl();
    rowEye.button.classList.add('facade-row-eye');
    setFacadeEyeState(rowEye, rowParams.hidden !== true, name.textContent);
    rowEye.button.addEventListener('click', (event) => {
      event.stopPropagation();
      setFacadeRowHidden(rowIndex, rowParams.hidden !== true);
    });

    const cutPlaneCount = Array.isArray(rowParams.cutPlanes)
      ? rowParams.cutPlanes.length
      : (rowParams.cutPlane ? 1 : 0);
    const cutWedgeCount = Array.isArray(rowParams.cutWedges)
      ? rowParams.cutWedges.length * 2
      : 0;
    const cutCount = cutPlaneCount + cutWedgeCount;
    const openingCount = Array.isArray(rowParams.openingCuts)
      ? rowParams.openingCuts.length
      : 0;
    const supportsOpeningCut = facadeRowSupportsOpeningCut(row);
    let rowCut = null;
    if (rowParams.manualWall === true || rowParams.manualRoof === true) {
      rowCut = document.createElement('button');
      rowCut.type = 'button';
      rowCut.className = 'facade-row-cut';
      rowCut.setAttribute('aria-label', `${t('facadeWallCutButton')}: ${name.textContent}`);
      rowCut.title = t('facadeWallCutButton');
      rowCut.append(document.createTextNode(t('facadeWallCutButton')));
      if (cutCount) {
        const badge = document.createElement('span');
        badge.className = 'facade-row-cut-count';
        badge.textContent = `×${cutCount}`;
        rowCut.append(badge);
      }
      rowCut.addEventListener('click', (event) => {
        event.stopPropagation();
        startFacadeWallCut(rowIndex);
      });
      rowCut.addEventListener('keydown', (event) => event.stopPropagation());
    }
    let rowOpeningCut = null;
    if (supportsOpeningCut) {
      rowOpeningCut = document.createElement('button');
      rowOpeningCut.type = 'button';
      rowOpeningCut.className = 'facade-row-opening-cut';
      rowOpeningCut.setAttribute('aria-label', `${t('facadeOpeningCutButton')}: ${name.textContent}`);
      rowOpeningCut.title = t('facadeOpeningCutTitle');
      rowOpeningCut.append(document.createTextNode(t('facadeOpeningCutShortButton')));
      if (openingCount) {
        const badge = document.createElement('span');
        badge.className = 'facade-row-cut-count';
        badge.textContent = `×${openingCount}`;
        rowOpeningCut.append(badge);
      }
      rowOpeningCut.addEventListener('click', (event) => {
        event.stopPropagation();
        startFacadeOpeningCut(rowIndex);
      });
      rowOpeningCut.addEventListener('keydown', (event) => event.stopPropagation());
    }

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'facade-group-delete';
    remove.setAttribute('aria-label', `${t('facadeDeleteRow')}: ${name.textContent}`);
    remove.append(facadeTrashIcon());
    remove.addEventListener('click', (event) => {
      event.stopPropagation();
      deleteFacadeRow(rowIndex);
    });
    remove.addEventListener('keydown', (event) => event.stopPropagation());

    head.append(caret, dot, name, count, rowFocus);
    if (rowCut) head.append(rowCut);
    if (rowOpeningCut) head.append(rowOpeningCut);
    head.append(rowEye.button, remove);

    const toggle = () => {
      if (state.facadeExpandedRows.has(rowIndex)) state.facadeExpandedRows.delete(rowIndex);
      else state.facadeExpandedRows.add(rowIndex);
      renderFacadeSheetPanel(false);
    };
    const selectAndFocus = () => {
      const target = sheets.find((item) => isFacadeSheetVisible(item)) || null;
      if (!target) return;
      selectFacadeSheet(target);
      focusObjects([row.group]);
    };
    caret.addEventListener('click', (event) => {
      event.stopPropagation();
      toggle();
    });
    caret.addEventListener('keydown', (event) => event.stopPropagation());
    head.addEventListener('click', (event) => {
      if (event.target.closest?.('.facade-group-caret')) return;
      selectAndFocus();
    });
    head.addEventListener('keydown', (event) => {
      if (event.target !== head) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectAndFocus();
      }
    });

    const rowColor = (rowParams.color || state.facadeColor).toLowerCase();
    const settings = document.createElement('div');
    settings.className = 'facade-group-settings';
    settings.addEventListener('click', (event) => event.stopPropagation());

    const offsetRow = document.createElement('label');
    offsetRow.className = 'facade-setting-row';
    const offsetLabel = document.createElement('span');
    offsetLabel.className = 'facade-setting-label';
    const offsetLabelText = rowParams.under
      ? t('facadePanelUnderOffsetLabel')
      : rowParams.kind === 'blende'
        ? t('facadePanelBlendeOffsetLabel')
        : t('facadePanelOffsetLabel');
    offsetLabel.textContent = offsetLabelText;
    const offsetNumber = document.createElement('span');
    offsetNumber.className = 'facade-number';
    const offsetInput = document.createElement('input');
    offsetInput.type = 'number';
    offsetInput.min = rowParams.kind === 'blende' ? '-2000' : '0';
    offsetInput.max = '2000';
    offsetInput.step = '5';
    offsetInput.value = String(Math.round((rowParams.offset ?? state.facadeOffset) * 1000));
    offsetInput.setAttribute('aria-label', `${offsetLabelText}, ${t('facadeOffsetUnit')}`);
    const offsetUnit = document.createElement('span');
    offsetUnit.textContent = t('facadeOffsetUnit');
    offsetNumber.append(offsetInput, offsetUnit);
    offsetRow.append(offsetLabel, offsetNumber);
    offsetInput.addEventListener('change', () => applyFacadeRowOffset(rowIndex, offsetInput.value));
    offsetInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      applyFacadeRowOffset(rowIndex, offsetInput.value);
      offsetInput.blur();
    });

    const colorButton = document.createElement('button');
    colorButton.type = 'button';
    colorButton.className = 'facade-color-btn';
    const colorDot = document.createElement('span');
    colorDot.className = 'facade-color-dot';
    colorDot.style.background = rowColor;
    const colorLabel = document.createElement('span');
    colorLabel.className = 'facade-setting-label';
    colorLabel.textContent = t('facadeColorLabel');
    const colorName = document.createElement('span');
    colorName.className = 'facade-color-name';
    colorName.textContent = facadeColorLabel(rowColor);
    colorButton.append(colorDot, colorLabel, colorName);
    colorButton.addEventListener('click', (event) => {
      event.stopPropagation();
      setFacadeColorOpen(true, rowIndex);
    });

    if (rowIndex >= 0) {
      const cutActions = document.createElement('div');
      cutActions.className = 'facade-cut-actions';
      const cutButton = document.createElement('button');
      cutButton.type = 'button';
      cutButton.className = 'facade-color-btn facade-cut-btn';
      const cutLabel = document.createElement('span');
      cutLabel.className = 'facade-setting-label';
      cutLabel.textContent = t('facadeWallCutButton');
      const cutState = document.createElement('span');
      cutState.className = 'facade-color-name';
      cutState.textContent = cutCount ? `× ${cutCount}` : '';
      cutButton.append(cutLabel, cutState);
      cutButton.addEventListener('click', (event) => {
        event.stopPropagation();
        startFacadeWallCut(rowIndex);
      });
      cutActions.append(cutButton);
      if (cutCount) {
        const cutClear = document.createElement('button');
        cutClear.type = 'button';
        cutClear.className = 'facade-cut-clear';
        cutClear.textContent = t('facadeWallCutRemoveAll');
        cutClear.addEventListener('click', (event) => {
          event.stopPropagation();
          removeFacadeWallCuts(rowIndex);
        });
        cutActions.append(cutClear);
      }
      settings.append(cutActions);

      if (supportsOpeningCut) {
        const openingActions = document.createElement('div');
        openingActions.className = 'facade-cut-actions';
        const openingButton = document.createElement('button');
        openingButton.type = 'button';
        openingButton.className = 'facade-color-btn facade-cut-btn facade-opening-cut-btn';
        const openingLabel = document.createElement('span');
        openingLabel.className = 'facade-setting-label';
        openingLabel.textContent = t('facadeOpeningCutButton');
        const openingState = document.createElement('span');
        openingState.className = 'facade-color-name';
        openingState.textContent = openingCount ? `× ${openingCount}` : '';
        openingButton.append(openingLabel, openingState);
        openingButton.addEventListener('click', (event) => {
          event.stopPropagation();
          startFacadeOpeningCut(rowIndex);
        });
        openingActions.append(openingButton);
        if (openingCount) {
          const openingClear = document.createElement('button');
          openingClear.type = 'button';
          openingClear.className = 'facade-cut-clear';
          openingClear.textContent = t('facadeOpeningCutRemoveAll');
          openingClear.addEventListener('click', (event) => {
            event.stopPropagation();
            removeFacadeOpeningCuts(rowIndex);
          });
          openingActions.append(openingClear);
        }
        settings.append(openingActions);
      }

      const twoPlaneActions = document.createElement('div');
      twoPlaneActions.className = 'facade-cut-actions';
      const twoPlaneButton = document.createElement('button');
      twoPlaneButton.type = 'button';
      twoPlaneButton.className = 'facade-color-btn facade-cut-btn facade-two-plane-cut-btn';
      const twoPlaneLabel = document.createElement('span');
      twoPlaneLabel.className = 'facade-setting-label';
      twoPlaneLabel.textContent = t('facadeTwoPlaneCutButton');
      twoPlaneButton.append(twoPlaneLabel);
      twoPlaneButton.title = t('facadeTwoPlaneCutTitle');
      twoPlaneButton.addEventListener('click', (event) => {
        event.stopPropagation();
        startFacadeTwoPlaneCut(rowIndex);
      });
      twoPlaneActions.append(twoPlaneButton);
      settings.append(twoPlaneActions);
    }

    const isGatesRow = rowParams.elementId === 'gates';
    if (isGatesRow) {
      const gateColors = facadeGateRowColors(row);
      for (const material of facadeGateMaterialDefinitions(rowParams.elementId)) {
        const materialId = material.id || material.name;
        const materialColor = gateColors[materialId] || '#c7d0da';
        const materialButton = document.createElement('button');
        materialButton.type = 'button';
        materialButton.className = 'facade-color-btn facade-gate-material-btn';
        materialButton.dataset.material = materialId;
        const materialDot = document.createElement('span');
        materialDot.className = 'facade-color-dot';
        materialDot.style.background = materialColor;
        const materialLabel = document.createElement('span');
        materialLabel.className = 'facade-setting-label';
        materialLabel.textContent = material.name || materialId;
        const materialName = document.createElement('span');
        materialName.className = 'facade-color-name';
        materialName.textContent = facadeColorLabel(materialColor);
        materialButton.append(materialDot, materialLabel, materialName);
        materialButton.title = `${t('facadeGateMaterialTitle')}: ${materialLabel.textContent} · ${facadeColorLabel(materialColor)}`;
        materialButton.addEventListener('click', (event) => {
          event.stopPropagation();
          setFacadeColorOpen(true, rowIndex, null, null, { rowIndex, materialId });
        });
        settings.append(materialButton);
      }
    }
    if (!isGatesRow) settings.append(colorButton);
    settings.append(createFacadeCoordinateSettings(row, rowIndex));
    if (rowParams.kind !== 'base' && (!rowParams.cap || rowParams.under)) {
      settings.prepend(offsetRow);
    }
    dot.style.background = rowColor;
    dot.style.boxShadow = `0 0 8px ${rowColor}80`;

    const list = document.createElement('div');
    list.className = 'facade-sheet-list';

    for (const sheet of sheets) {
      const sheetRow = document.createElement('div');
      sheetRow.className = 'facade-sheet-row';
      sheetRow.classList.toggle('is-hidden', sheet.hidden === true);

      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'facade-sheet-item';
      item.classList.toggle('is-selected', state.facadeSelected === sheet);
      item.classList.toggle('is-hidden', sheet.hidden === true);

      const sheetName = document.createElement('span');
      sheetName.className = 'facade-sheet-name';
      sheetName.textContent = sheet.name;

      const length = document.createElement('span');
      length.className = 'facade-sheet-length';
      length.textContent = formatFacadeSheetLength(sheet.length);

      item.append(sheetName, length);
      item.addEventListener('click', () => selectFacadeSheet(sheet));

      const sheetFocus = makeFocusControl();
      sheetFocus.classList.add('facade-sheet-focus');
      sheetFocus.setAttribute('aria-label', `${t('focusElement')}: ${sheet.name}`);
      sheetFocus.title = t('focusElement');
      sheetFocus.addEventListener('click', (event) => {
        event.stopPropagation();
        focusObjects([sheet.mesh]);
      });

      const sheetEye = makeEyeControl();
      sheetEye.button.classList.add('facade-sheet-eye');
      setFacadeEyeState(sheetEye, sheet.hidden !== true, sheet.name);
      sheetEye.button.addEventListener('click', (event) => {
        event.stopPropagation();
        setFacadeSheetHidden(row, sheet, sheet.hidden !== true);
      });

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'facade-sheet-delete';
      remove.setAttribute('aria-label', `${t('facadeDeleteSheet')}: ${sheet.name}`);
      remove.append(facadeTrashIcon());
      remove.addEventListener('click', (event) => {
        event.stopPropagation();
        deleteFacadeSheet(sheet);
      });

      sheetRow.append(item, sheetFocus, sheetEye.button, remove);
      list.append(sheetRow);
    }

    group.append(head, settings, list);
    typeGroup.body.append(group);
  });

  for (const typeGroup of typeGroups.values()) {
    if (typeGroup.detailRows?.length) {
      renderFacadeDetailGroups(typeGroup.body, typeGroup.detailRows);
    }
  }

  for (const typeGroup of typeGroups.values()) {
    const sheetCount = typeGroup.rows
      .reduce((total, item) => total + item.sheets.length, 0);
    const hiddenRows = typeGroup.rows
      .filter((item) => item.row.params?.hidden === true).length;
    const allHidden = typeGroup.rows.length > 0 && hiddenRows === typeGroup.rows.length;
    const mixed = hiddenRows > 0 && !allHidden;

    typeGroup.countEl.textContent = String(sheetCount);
    typeGroup.el.classList.toggle('is-hidden', allHidden);
    typeGroup.eye.button.classList.toggle('is-hidden', allHidden);
    typeGroup.eye.button.classList.toggle('mixed', mixed);
    typeGroup.eye.use.setAttribute(
      'href',
      allHidden ? '#i-eye-off' : mixed ? '#i-eye-mixed' : '#i-eye',
    );
    typeGroup.eye.button.setAttribute('aria-pressed', String(!allHidden));
    typeGroup.eye.button.setAttribute(
      'aria-label',
      `${allHidden ? t('historyShow') : t('historyHide')} ${typeGroup.name}`,
    );
    typeGroup.head.setAttribute('aria-label', `${typeGroup.name}, ${sheetCount}`);
  }

  if (openPanel && state.facadeSheets.length) setFacadePanelOpen(true);
  else setFacadePanelOpen(state.facadePanelOpen);
  updateFacadeCollapseAllButton();
}

function facadeDetailLengthLabel(length) {
  return formatFacadeSheetLength(length).replace(/^L = /, '');
}

function facadeDetailKey(row) {
  return row?.params?.detailKey || 'detail1';
}

function facadeDetailLabel(row) {
  return row?.params?.detailLabel || t('facadeDetailGroupName');
}

function facadeDetailExpandKey(row) {
  const length = Number(row?.params?.length) || 0;
  return `detail:${facadeDetailKey(row)}:${Math.round(length * 1000)}`;
}

function renderFacadeDetailGroups(host, entries) {
  const groups = new Map();
  for (const entry of entries) {
    const length = Number(entry.row.params?.length) || 0;
    const key = Math.round(length * 1000);
    if (!groups.has(key)) groups.set(key, { length, entries: [] });
    groups.get(key).entries.push(entry);
  }

  const ordered = [...groups.values()].sort((a, b) => a.length - b.length);
  for (const groupData of ordered) {
    const { length, entries: groupEntries } = groupData;
    const expandKey = facadeDetailExpandKey(groupEntries[0].row);
    const expanded = state.facadeExpandedRows.has(expandKey);
    const lengthLabel = facadeDetailLengthLabel(length);
    const groupLabel = facadeDetailLabel(groupEntries[0].row);
    const pieceCount = groupEntries
      .reduce((total, entry) => total + entry.sheets.length, 0);
    const group = document.createElement('div');
    group.className = 'facade-elements-group';
    group.classList.toggle('collapsed', !expanded);

    const head = document.createElement('div');
    head.className = 'facade-elements-group-head';
    head.setAttribute('role', 'button');
    head.setAttribute('tabindex', '0');
    head.setAttribute('aria-expanded', String(expanded));
    head.setAttribute(
      'aria-label',
      `${groupLabel}, ${lengthLabel}, ${pieceCount}`,
    );

    const caret = document.createElement('button');
    caret.type = 'button';
    caret.className = 'facade-group-caret';
    caret.setAttribute('aria-label', expanded ? t('historyHide') : t('historyShow'));
    const caretSvg = document.createElementNS(SVG_NAMESPACE, 'svg');
    caretSvg.setAttribute('viewBox', '0 0 24 24');
    caretSvg.setAttribute('aria-hidden', 'true');
    const caretUse = document.createElementNS(SVG_NAMESPACE, 'use');
    caretUse.setAttribute('href', '#i-chevron');
    caretSvg.append(caretUse);
    caret.append(caretSvg);

    const dot = document.createElement('span');
    dot.className = 'facade-elements-dot';
    dot.setAttribute('aria-hidden', 'true');
    const color = (groupEntries[0].row.params?.color || state.facadeColor).toLowerCase();
    dot.style.background = color;
    dot.style.boxShadow = `0 0 8px ${color}80`;

    const name = document.createElement('span');
    name.className = 'facade-elements-group-name';
    name.textContent = groupLabel;

    const lengthEl = document.createElement('span');
    lengthEl.className = 'facade-sheet-length';
    lengthEl.textContent = lengthLabel;

    const count = document.createElement('span');
    count.className = 'facade-elements-group-count';
    count.textContent = String(pieceCount);

    const groupFocus = makeFocusControl();
    groupFocus.classList.add('facade-row-focus');
    groupFocus.setAttribute('aria-label', `${t('focusElement')}: ${groupLabel} ${lengthLabel}`);
    groupFocus.title = t('focusElement');
    groupFocus.addEventListener('click', (event) => {
      event.stopPropagation();
      focusObjects(groupEntries.map((entry) => entry.row.group));
    });
    groupFocus.addEventListener('keydown', (event) => event.stopPropagation());

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'facade-group-delete';
    remove.setAttribute('aria-label', `${t('facadeDetailDeleteGroup')} ${lengthLabel}`);
    remove.append(facadeTrashIcon());
    remove.addEventListener('click', (event) => {
      event.stopPropagation();
      deleteFacadeDetailGroup(groupEntries);
    });
    remove.addEventListener('keydown', (event) => event.stopPropagation());

    head.append(caret, dot, name, lengthEl, count, groupFocus, remove);

    const toggle = () => {
      if (state.facadeExpandedRows.has(expandKey)) state.facadeExpandedRows.delete(expandKey);
      else state.facadeExpandedRows.add(expandKey);
      renderFacadeSheetPanel(false);
    };
    const selectAndFocus = () => {
      const visible = [];
      for (const entry of groupEntries) {
        const sheet = entry.sheets.find((item) => isFacadeSheetVisible(item));
        if (sheet) visible.push({ entry, sheet });
      }
      if (!visible.length) return;
      selectFacadeSheet(visible[0].sheet);
      focusObjects(groupEntries.map((entry) => entry.row.group));
    };
    caret.addEventListener('click', (event) => {
      event.stopPropagation();
      toggle();
    });
    caret.addEventListener('keydown', (event) => event.stopPropagation());
    head.addEventListener('click', (event) => {
      if (event.target.closest?.('.facade-group-caret')) return;
      selectAndFocus();
    });
    head.addEventListener('keydown', (event) => {
      if (event.target !== head) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectAndFocus();
      }
    });

    const list = document.createElement('div');
    list.className = 'facade-sheet-list';
    for (const entry of groupEntries) {
      const sheetRow = document.createElement('div');
      sheetRow.className = 'facade-sheet-row';
      sheetRow.classList.toggle('is-hidden', entry.row.params?.hidden === true);

      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'facade-sheet-item';
      item.classList.toggle('is-selected', state.facadeSelected?.row === entry.row);
      const itemLength = document.createElement('span');
      itemLength.className = 'facade-sheet-length';
      itemLength.textContent = lengthLabel;
      item.append(itemLength);
      item.addEventListener('click', () => {
        state.facadeExpandedRows.add(expandKey);
        const sheet = entry.sheets[0];
        if (sheet) selectFacadeSheet(sheet);
      });

      const sheetFocus = makeFocusControl();
      sheetFocus.classList.add('facade-sheet-focus');
      sheetFocus.setAttribute('aria-label', `${t('focusElement')}: ${groupLabel} ${lengthLabel}`);
      sheetFocus.title = t('focusElement');
      sheetFocus.addEventListener('click', (event) => {
        event.stopPropagation();
        focusObjects([entry.row.group]);
      });

      const eye = makeEyeControl();
      eye.button.classList.add('facade-sheet-eye');
      setFacadeEyeState(
        eye,
        entry.row.params?.hidden !== true,
        `${groupLabel} ${lengthLabel}`,
      );
      eye.button.addEventListener('click', (event) => {
        event.stopPropagation();
        setFacadeRowHidden(entry.rowIndex, entry.row.params?.hidden !== true);
      });

      const sheetRemove = document.createElement('button');
      sheetRemove.type = 'button';
      sheetRemove.className = 'facade-sheet-delete';
      sheetRemove.setAttribute('aria-label', `${t('facadeDeleteRow')} ${lengthLabel}`);
      sheetRemove.append(facadeTrashIcon());
      sheetRemove.addEventListener('click', (event) => {
        event.stopPropagation();
        deleteFacadeRow(entry.rowIndex);
      });

      sheetRow.append(item, sheetFocus, eye.button, sheetRemove);
      list.append(sheetRow);
    }

    if (state.facadeEditMode === 'rotate') {
      const rotationSettings = document.createElement('div');
      rotationSettings.className = 'facade-group-settings facade-detail-rotation';
      rotationSettings.addEventListener('click', (event) => event.stopPropagation());
      rotationSettings.append(createFacadeRotationSettings(
        groupEntries[0].row,
        groupEntries[0].rowIndex,
        (euler) => setFacadeDetailGroupRotation(groupEntries, euler),
      ));
      group.append(head, rotationSettings, list);
    } else {
      group.append(head, list);
    }
    host.append(group);
  }
}

function deleteFacadeDetailGroup(entries) {
  if (!entries?.length) return;
  const targets = new Set(entries.map((entry) => entry.row));
  recordHistoryAction(t('historyFacadeDeleteRow'), () => {
    const paramsList = state.facadeRows
      .filter((row) => !targets.has(row))
      .map((row) => row.params);
    const panelScroll = dom.facadeGroups.scrollTop;
    rebuildFacadeRows(paramsList, { openPanel: true });
    requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
  });
  toast(t('facadeDetailGroupDeleted'), 'info', 6500, {
    label: t('undo'),
    onClick: undoHistory,
  });
}

function facadeRowTypeKey(row) {
  const params = row?.params || {};
  if (params.detail === true) return facadeDetailKey(row);
  return params.elementId || params.kind || 'wall';
}

function applyFacadeVisibility() {
  for (const row of state.facadeRows) {
    const rowHidden = row.params?.hidden === true;
    row.group.visible = !rowHidden;
    const hiddenSheets = new Set(Array.isArray(row.params?.hiddenSheets)
      ? row.params.hiddenSheets
      : []);
    for (const mesh of row.group.children) {
      const sheet = mesh.userData?.facadeSheet;
      if (!sheet) continue;
      sheet.hidden = hiddenSheets.has(sheet.index);
      mesh.visible = !sheet.hidden;
    }
  }
  updateFacadeShowAllButton();
}

function rerenderFacadePanel() {
  const scroll = dom.facadeGroups.scrollTop;
  renderFacadeSheetPanel(false);
  requestAnimationFrame(() => { dom.facadeGroups.scrollTop = scroll; });
}

function invalidateFacadeRotationHandles() {
  if (!Number.isInteger(state.facadeRotationRow)) return;
  const row = state.facadeRows[state.facadeRotationRow];
  if (row?.group) {
    delete row.group.userData.facadeRowPivot;
    delete row.group.userData.facadeRowBaseSize;
  }
  updateFacadeRotationHandles(state.facadeRotationRow);
}

function facadeHasHiddenSheets() {
  return (state.facadeRows || []).some((row) => (
    row?.params?.hidden === true
    || (Array.isArray(row?.params?.hiddenSheets) && row.params.hiddenSheets.length > 0)
  ));
}

function updateFacadeShowAllButton() {
  if (!dom.btnShowAllFacadeElements) return;
  dom.btnShowAllFacadeElements.disabled = !facadeHasHiddenSheets();
}

function showAllFacadeElements() {
  let changed = false;
  for (const row of state.facadeRows || []) {
    if (!row?.params) continue;
    const hidden = row.params.hidden === true;
    const hiddenSheets = Array.isArray(row.params.hiddenSheets) ? row.params.hiddenSheets : [];
    if (!hidden && !hiddenSheets.length) continue;
    row.params = {
      ...row.params,
      hidden: false,
      hiddenSheets: [],
    };
    changed = true;
  }
  if (!changed) return;
  applyFacadeVisibility();
  invalidateFacadeRotationHandles();
  rerenderFacadePanel();
  updateFacadeShowAllButton();
}

function facadeHasExpandedGroups() {
  const typeKeys = new Set((state.facadeRows || []).map((row) => facadeRowTypeKey(row)));
  const anyTypeOpen = [...typeKeys].some((key) => !state.facadeCollapsedTypes.has(key));
  return anyTypeOpen || state.facadeExpandedRows.size > 0;
}

function updateFacadeCollapseAllButton() {
  if (!dom.btnCollapseAllFacadeGroups) return;
  dom.btnCollapseAllFacadeGroups.disabled = !state.facadeRows?.length
    || !facadeHasExpandedGroups();
}

function collapseAllFacadeGroups() {
  if (!state.facadeRows?.length) return;
  state.facadeCollapsedTypes = new Set(state.facadeRows.map((row) => facadeRowTypeKey(row)));
  state.facadeExpandedRows = new Set();
  renderFacadeSheetPanel(false);
  updateFacadeCollapseAllButton();
}

function setFacadeSheetHidden(row, sheet, hidden) {
  if (!row?.params || !sheet) return;
  const hiddenSheets = new Set(Array.isArray(row.params.hiddenSheets)
    ? row.params.hiddenSheets
    : []);
  if (hidden) hiddenSheets.add(sheet.index);
  else hiddenSheets.delete(sheet.index);
  row.params = {
    ...row.params,
    hiddenSheets: [...hiddenSheets].sort((a, b) => a - b),
  };
  if (hidden && state.facadeSelected === sheet) clearFacadeSelection();
  applyFacadeVisibility();
  invalidateFacadeRotationHandles();
  rerenderFacadePanel();
}

function setFacadeRowHidden(rowIndex, hidden) {
  const row = state.facadeRows[rowIndex];
  if (!row?.params) return;
  row.params = { ...row.params, hidden: Boolean(hidden) };
  if (hidden && state.facadeSelected?.row === row) clearFacadeSelection();
  applyFacadeVisibility();
  invalidateFacadeRotationHandles();
  rerenderFacadePanel();
}

function setFacadeTypeHidden(typeKey, hidden) {
  let changed = false;
  state.facadeRows.forEach((row) => {
    if (!row?.params || facadeRowTypeKey(row) !== typeKey) return;
    row.params = { ...row.params, hidden: Boolean(hidden) };
    changed = true;
  });
  if (!changed) return;
  if (hidden && state.facadeSelected && facadeRowTypeKey(state.facadeSelected.row) === typeKey) {
    clearFacadeSelection();
  }
  applyFacadeVisibility();
  invalidateFacadeRotationHandles();
  rerenderFacadePanel();
}

function facadeSheetLengthLocalAxis(params) {
  return params?.kind === 'base' || params?.kind === 'blende'
    ? new THREE.Vector3(1, 0, 0)
    : new THREE.Vector3(0, 1, 0);
}

function facadeSheetVisibleLength(mesh, localAxis, fallback) {
  const points = facadeClippedMeshPoints(mesh);
  if (!points.length) return fallback;
  const axis = localAxis.clone().transformDirection(mesh.matrixWorld).normalize();
  let min = Infinity;
  let max = -Infinity;
  for (const point of points) {
    const value = point.dot(axis);
    if (value < min) min = value;
    if (value > max) max = value;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return 0;
  return Math.max(0, max - min);
}

function refreshFacadeSheets(openPanel = false, preserveSelection = null) {
  state.facadeSheets = [];

  state.facadeRows.forEach((row, rowIndex) => {
    const hiddenSheets = new Set(Array.isArray(row.params?.hiddenSheets)
      ? row.params.hiddenSheets
      : []);
    const cutPlanes = Array.isArray(row.params?.cutPlanes)
      ? row.params.cutPlanes
      : (row.params?.cutPlane ? [row.params.cutPlane] : []);
    const cutWedges = Array.isArray(row.params?.cutWedges) ? row.params.cutWedges : [];
    const lengthAxis = cutPlanes.length || cutWedges.length
      ? facadeSheetLengthLocalAxis(row.params)
      : null;
    let sheetIndex = 0;
    for (const mesh of row.group.children) {
      const sheet = mesh.userData.facadeSheet;
      if (!sheet || mesh.userData.facadeProxy) continue;
      if (lengthAxis) {
        sheet.length = facadeSheetVisibleLength(mesh, lengthAxis, sheet.length);
      }
      sheet.row = row;
      sheet.rowIndex = rowIndex;
      sheet.hidden = hiddenSheets.has(sheet.index);
      sheet.name = `${t('facadeSheetName')} ${sheetIndex + 1}`;
      sheetIndex += 1;
      state.facadeSheets.push(sheet);
    }
  });

  if (preserveSelection) {
    const sheet = state.facadeSheets.find((item) => (
      item.rowIndex === preserveSelection.rowIndex && item.index === preserveSelection.index
    ));
    if (sheet && isFacadeSheetVisible(sheet)) {
      state.facadeSelected = sheet;
      buildFacadeSheetOutline(sheet);
    } else {
      state.facadeSelected = null;
      clearFacadeSheetOutline();
    }
  } else if (state.facadeSelected && (
    !state.facadeSheets.includes(state.facadeSelected)
    || !isFacadeSheetVisible(state.facadeSelected)
  )) {
    state.facadeSelected = null;
    clearFacadeSheetOutline();
  }

  applyFacadeVisibility();
  renderFacadeSheetPanel(openPanel);
  updateFacadeBaseHandle();
  updateFacadeBlendeHandle();
  updateFacadeWallHandle();
  updateFacadeRoofHandle();
  refreshFacadeShadowFlags();
  updateFacadeEditHandles();
}

function facadeSheetIndex(row, sheet) {
  if (Number.isInteger(sheet?.index)) return sheet.index;
  const effective = Number(row?.params?.effectiveWidth) || 1;
  return Math.round((Number(sheet?.leftOffset) || 0) / effective);
}

function removeRowExpansion(rowIndex) {
  const next = new Set();
  for (const index of state.facadeExpandedRows) {
    if (index === rowIndex) continue;
    next.add(index > rowIndex ? index - 1 : index);
  }
  state.facadeExpandedRows = next;
}

function deleteFacadeRow(rowIndex, {
  label = t('historyFacadeDeleteRow'),
  message = t('facadeRowDeleted'),
} = {}) {
  const row = state.facadeRows[rowIndex];
  if (!row) return;

  recordHistoryAction(label, () => {
    if (state.facadeColorOpen) setFacadeColorOpen(false);
    removeRowExpansion(rowIndex);
    const paramsList = state.facadeRows
      .filter((_, index) => index !== rowIndex)
      .map((item) => item.params);
    const panelScroll = dom.facadeGroups.scrollTop;
    rebuildFacadeRows(paramsList, { openPanel: true });
    requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
  });

  toast(message, 'info', 6500, { label: t('undo'), onClick: undoHistory });
}

function deleteFacadeSheet(sheet) {
  if (!sheet) return;

  const rowIndex = state.facadeRows.findIndex((row) => row === sheet.row);
  if (rowIndex < 0) return;

  const row = state.facadeRows[rowIndex];
  const index = facadeSheetIndex(row, sheet);
  if (!Number.isInteger(index) || index < 0) return;

  const remaining = state.facadeSheets.filter(
    (item) => item.row === row && item !== sheet,
  ).length;

  if (!remaining) {
    deleteFacadeRow(rowIndex, {
      label: t('historyFacadeDeleteSheet'),
      message: t('facadeRowDeleted'),
    });
    return;
  }

  const skip = new Set(Array.isArray(row.params.skip) ? row.params.skip : []);
  skip.add(index);

  recordHistoryAction(t('historyFacadeDeleteSheet'), () => {
    const paramsList = state.facadeRows.map((item, itemIndex) => (
      itemIndex === rowIndex
        ? { ...item.params, skip: [...skip].sort((a, b) => a - b) }
        : item.params
    ));
    const panelScroll = dom.facadeGroups.scrollTop;
    rebuildFacadeRows(paramsList, { openPanel: true });
    requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
  });

  toast(t('facadeSheetDeleted'), 'info', 6500, { label: t('undo'), onClick: undoHistory });
}

// ---- 91-facade-mode.js ----
﻿import { createFacadePayload, normalizeFacadePayload } from './library/facade-payload.js';

// The wall sheet geometry starts at its back face. Keep only a small
// ventilation gap from the wood; the corrugation adds its own depth.
const FACADE_WALL_STANDOFF = 0.005;
const FACADE_MAX_ROW_SIZE = 500;
const FACADE_CAP_BOARD_GAP = 0.001;
const FACADE_UNDER_FORWARD_OFFSET = 0.009;
const FACADE_DETAIL_WIDTH = 0.071;
const FACADE_DETAIL_BELOW = 0.01;
// The OBJ keeps its 70 mm face 1 mm above local Z=0. Placing local Z=0 on the
// board face leaves that 1 mm as an anti-z-fight gap, so no extra seat shift.
const FACADE_DETAIL_SEAT = 0;
// Facade parts sit only 1-5 mm in front of the wood, which is below the depth
// buffer resolution once the camera is far away. Bias facade depth slightly
// toward the viewer so the metal wins those near-ties without increasing the
// physical gap to the wood.
const FACADE_DEPTH_BIAS_FACTOR = -1;
const FACADE_DEPTH_BIAS_UNITS = -2;
const FACADE_BLENDE_MIN_WIDTH = 0.2;
const FACADE_BLENDE_MAX_WIDTH = FACADE_MAX_ROW_SIZE;

function createFacadeMaterial(options = {}) {
  return new THREE.MeshStandardMaterial({
    metalness: FACADE_METAL_METALNESS,
    roughness: FACADE_METAL_ROUGHNESS,
    envMapIntensity: FACADE_METAL_ENV_INTENSITY,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: FACADE_DEPTH_BIAS_FACTOR,
    polygonOffsetUnits: FACADE_DEPTH_BIAS_UNITS,
    ...options,
  });
}

function bendFacadeCornerGeometry(geometry, angle) {
  if (!geometry || !Number.isFinite(angle) || Math.abs(angle) < 1e-6) return;
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  if (!bounds || bounds.isEmpty()) return;
  const width = bounds.max.x - bounds.min.x;
  const depth = bounds.max.z - bounds.min.z;
  if (!(width > 0) || !(depth > 0)) return;

  // Profil Außenecke is a 90° sheet with a 2.5 mm wall thickness. Bend the
  // second wing around the inner corner so both plates follow the wall planes.
  const thickness = Math.min(0.0025, width * 0.25, depth * 0.25);
  const pivotX = bounds.min.x + thickness;
  const pivotZ = bounds.max.z - thickness;
  const wingLimit = pivotZ - depth * 0.1;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const position = geometry.attributes?.position;
  if (!position) return;

  for (let index = 0; index < position.count; index += 1) {
    const z = position.getZ(index);
    if (z >= wingLimit) continue;
    const x = position.getX(index);
    const dx = x - pivotX;
    const dz = z - pivotZ;
    position.setX(index, pivotX + dx * cos + dz * sin);
    position.setZ(index, pivotZ - dx * sin + dz * cos);
  }
  position.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.computeVertexNormals();
}

// Facade profiles are painted sheet metal. Keep a glossy powder-coat look with
// strong environment reflections; elements may override roughness in the
// manifest through their `roughness` field. The metal constants and the saved
// roughness value live in 00-core-scene.js so early UI setup can use them.

function facadeMetalRoughness(element) {
  if (Number.isFinite(state.facadeRoughness)) return state.facadeRoughness;
  const value = Number(element?.roughness);
  return Number.isFinite(value)
    ? THREE.MathUtils.clamp(value, 0, 1)
    : FACADE_METAL_ROUGHNESS;
}

function syncFacadeRoughnessControl() {
  const value = facadeMetalRoughness(state.facadeElement);
  if (dom.facadeRoughnessLabel) {
    dom.facadeRoughnessLabel.textContent = t('facadeRoughnessLabel');
  }
  if (dom.facadeRoughness) {
    dom.facadeRoughness.value = String(value);
    dom.facadeRoughness.title = t('facadeRoughnessTitle');
    dom.facadeRoughness.setAttribute('aria-valuetext', value.toFixed(2));
  }
  if (dom.facadeRoughnessValue) dom.facadeRoughnessValue.textContent = value.toFixed(2);
}

function applyFacadeRoughness(value) {
  const next = THREE.MathUtils.clamp(Number(value) || 0, 0, 1);
  state.facadeRoughness = next;
  try { localStorage.setItem(FACADE_ROUGHNESS_STORAGE, String(next)); } catch {}
  for (const info of Object.values(state.facadeGeometries || {})) {
    if (info?.material) info.material.roughness = next;
  }
  for (const row of state.facadeRows || []) {
    const materials = new Set();
    if (row.group?.userData?.rowMaterial) materials.add(row.group.userData.rowMaterial);
    row.group?.traverse?.((child) => {
      if (!child.material) return;
      if (Array.isArray(child.material)) child.material.forEach((material) => materials.add(material));
      else materials.add(child.material);
    });
    for (const material of materials) material.roughness = next;
  }
  syncFacadeRoughnessControl();
}

function buildFacadeSheetOutline(sheet) {
  clearFacadeSheetOutline();
  if (!isFacadeSheetVisible(sheet)) return;
  const mesh = sheet.mesh;
  if (!mesh?.geometry) return;

  mesh.updateWorldMatrix(true, false);
  const edges = new THREE.EdgesGeometry(mesh.geometry, 25);
  if (!edges.attributes.position?.count) {
    edges.dispose();
    return;
  }

  const clippingPlanes = mesh.material?.clippingPlanes;
  const lineMaterial = clippingPlanes?.length ? selectionEdgeMaterial.clone() : selectionEdgeMaterial;
  if (clippingPlanes?.length) {
    lineMaterial.clippingPlanes = clippingPlanes;
    lineMaterial.clipShadows = true;
  }

  const line = new THREE.LineSegments(edges, lineMaterial);
  line.matrixAutoUpdate = false;
  line.matrix.copy(mesh.matrixWorld);
  line.renderOrder = 1004;
  line.frustumCulled = false;
  line.raycast = () => {};
  line.userData.ownsFacadeMaterial = Boolean(clippingPlanes?.length);
  facadeSelectionGroup.add(line);
  facadeSelectionGroup.visible = true;
}

function facadeCornerSheetAccept(captured = new Map()) {
  return (candidate) => {
    if (!isFacadeSheetVisible(candidate)) return false;
    if (!captured.has(candidate)) {
      captured.set(candidate, captureFacadeCornerWall(candidate));
    }
    return Boolean(captured.get(candidate));
  };
}

function updateFacadeCornerSheetHighlight(sheet) {
  const target = sheet || state.facadeCornerStart?.sheet || null;
  if (target === facadeCornerHoverSheet) return;
  if (target) {
    buildFacadeSheetOutline(target);
    facadeCornerHoverSheet = target;
  } else {
    clearFacadeSheetOutline();
  }
}

function selectFacadeSheet(sheet) {
  if (state.facadeCutMode) return;
  if (!sheet || !isFacadeSheetVisible(sheet) || !sheet.mesh?.parent) return;

  if (state.facadeMode) {
    state.facadeStage = 'first';
    state.facadeStart = null;
    clearFacadeMarker();
    updateFacadeHud();
  }

  state.facadeSelected = sheet;
  if (sheet.row?.params?.kind === 'base') {
    state.facadeBaseHandleRow = sheet.rowIndex;
  } else {
    state.facadeBaseHandleRow = null;
  }
  state.facadeBlendeHandleRow = sheet.row?.params?.kind === 'blende' && !sheet.row?.params?.strip
    ? sheet.rowIndex
    : null;
  state.facadeWallHandleRow = sheet.row?.params?.manualWall === true
    ? sheet.rowIndex
    : null;
  state.facadeRoofHandleRow = sheet.row?.params?.manualRoof === true
    ? sheet.rowIndex
    : null;
  state.facadeEditRow = Number.isInteger(sheet.rowIndex) ? sheet.rowIndex : null;
  updateFacadeEditHandles();
  if (sheet.row?.params?.detail === true) {
    state.facadeCollapsedTypes.delete(facadeDetailKey(sheet.row));
    state.facadeExpandedRows.add(facadeDetailExpandKey(sheet.row));
  } else if (Number.isInteger(sheet.rowIndex)) {
    state.facadeExpandedRows.add(sheet.rowIndex);
  }
  clearSelection();
  buildFacadeSheetOutline(sheet);
  renderFacadeSheetPanel(false);
  setFacadePanelOpen(true);

  requestAnimationFrame(() => {
    dom.facadeGroups
      .querySelector('.facade-sheet-item.is-selected')
      ?.scrollIntoView({ block: 'nearest' });
  });
}

const FACADE_COLORS = [
  { id: 'ral9006', label: 'RAL 9006', color: '#c7d0da' },
  { id: 'ral7016', label: 'RAL 7016', color: '#383e42' },
  { id: 'ral7001', label: 'RAL 7001', color: '#8a8f8a' },
  { id: 'ral9005', label: 'RAL 9005', color: '#0a0a0a' },
  { id: 'epoxy', labelKey: 'facadeColorEpoxy', color: '#4a5158' },
  { id: 'ral7026', label: 'RAL 7026', color: '#374447' },
  { id: 'white', labelKey: 'facadeColorWhite', color: '#ffffff' },
];

// Colors chosen on a library card live only for this session. Existing rows
// keep their own color; only rows created later read this value.
function facadeElementColor(element, fallback = state.facadeColor || '#c7d0da') {
  const target = typeof element === 'string' ? { id: element } : (element || {});
  const id = typeof target.id === 'string' ? target.id : '';
  const chosen = id ? state.facadeElementColors?.[id] : null;
  if (/^#[0-9a-f]{6}$/i.test(chosen || '')) return chosen.toLowerCase();
  if (/^#[0-9a-f]{6}$/i.test(target.color || '')) return target.color.toLowerCase();
  return fallback;
}

function facadeColorLabel(color) {
  const value = String(color || '').toLowerCase();
  const option = FACADE_COLORS.find((item) => item.color.toLowerCase() === value);
  if (!option) return t('facadeColorCustom');
  return option.labelKey ? t(option.labelKey) : option.label;
}

function facadeRowColor(rowIndex) {
  const row = state.facadeRows[rowIndex];
  return (row?.params?.color || state.facadeColor || '#c7d0da').toLowerCase();
}

function activeFacadeColor() {
  if (state.facadeColorGate) {
    const gate = state.facadeColorGate;
    if (Number.isInteger(gate.rowIndex) && state.facadeRows[gate.rowIndex]) {
      return facadeGateRowColors(state.facadeRows[gate.rowIndex])[gate.materialId] || '#c7d0da';
    }
    if (typeof gate.elementId === 'string') {
      return facadeGateElementColors(gate.elementId)[gate.materialId] || '#c7d0da';
    }
  }
  if (state.facadeColorGroup) {
    return state.facadeColorGroup.shader?.color || GROUP_COLOR_DEFAULT;
  }
  if (Number.isInteger(state.facadeColorTarget)) {
    return facadeRowColor(state.facadeColorTarget);
  }
  if (state.facadeColorElement) {
    return facadeElementColor(state.facadeColorElement);
  }
  return state.facadeColor;
}

function markFacadeColorOptions() {
  if (!dom.facadeColorGrid) return;
  const active = activeFacadeColor();
  dom.facadeColorGrid.querySelectorAll('.facade-color-swatch').forEach((button) => {
    button.classList.toggle('is-selected', button.dataset.color.toLowerCase() === active);
  });
}

function renderFacadeColorOptions() {
  if (!dom.facadeColorGrid) return;
  dom.facadeColorGrid.replaceChildren();

  for (const option of FACADE_COLORS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'facade-color-swatch';
    button.dataset.color = option.color;

    const dot = document.createElement('span');
    dot.className = 'facade-color-swatch-dot';
    dot.style.background = option.color;

    const label = document.createElement('span');
    label.textContent = option.labelKey ? t(option.labelKey) : option.label;

    button.append(dot, label);
    button.addEventListener('click', () => applyFacadeColor(option.color));
    dom.facadeColorGrid.append(button);
  }

  markFacadeColorOptions();
}

function setFacadeColorOpen(open, rowIndex = null, elementId = null, group = null, gate = null) {
  state.facadeColorOpen = Boolean(open);
  state.facadeColorGate = state.facadeColorOpen && gate ? gate : null;
  const hasGate = Boolean(state.facadeColorGate);
  state.facadeColorGroup = state.facadeColorOpen && !hasGate && group ? group : null;
  const hasGroup = Boolean(state.facadeColorGroup);
  state.facadeColorTarget = state.facadeColorOpen && !hasGate && !hasGroup && Number.isInteger(rowIndex)
    ? rowIndex
    : null;
  state.facadeColorElement = state.facadeColorOpen
    && !hasGate
    && !hasGroup
    && state.facadeColorTarget === null
    && typeof elementId === 'string'
    ? elementId
    : null;
  dom.facadeColorOverlay.hidden = !state.facadeColorOpen;
  dom.facadeColorOverlay.setAttribute('aria-hidden', String(!state.facadeColorOpen));
  if (state.facadeColorOpen) {
    const element = state.facadeColorElement
      ? (state.facadeElements || []).find((item) => item.id === state.facadeColorElement)
      : null;
    if (hasGate) {
      const gateTarget = state.facadeColorGate;
      const row = Number.isInteger(gateTarget.rowIndex)
        ? state.facadeRows[gateTarget.rowIndex]
        : null;
      const gateElementId = row?.params?.elementId || gateTarget.elementId || 'gates';
      const gateElement = (state.facadeElements || [])
        .find((item) => item.id === gateElementId);
      dom.facadeColorEyebrow.textContent = 'DAE Studio · RAL';
      dom.facadeColorTitle.textContent = t('facadeGateMaterialTitle');
      dom.facadeColorSubtitle.textContent = gateElement
        ? `${gateElement.name}: ${gateTarget.materialId}`
        : gateTarget.materialId;
    } else {
      dom.facadeColorEyebrow.textContent = hasGroup ? 'DAE Studio · RAL' : 'DAE Studio · Metal';
      dom.facadeColorTitle.textContent = hasGroup
        ? t('groupShaderColorTitle')
        : t('facadeColorTitle');
      dom.facadeColorSubtitle.textContent = hasGroup
        ? (state.facadeColorGroup.label || t('groupShaderColorTitle'))
        : (element ? element.name : t('facadeColorSubtitle'));
    }
    renderFacadeColorOptions();
    dom.facadeCustomColor.value = activeFacadeColor();
  } else {
    dom.facadeColorEyebrow.textContent = 'DAE Studio · Metal';
    dom.facadeColorTitle.textContent = t('facadeColorTitle');
    dom.facadeColorSubtitle.textContent = t('facadeColorSubtitle');
  }
}

function applyFacadeColor(color) {
  if (!/^#[0-9a-f]{6}$/i.test(color || '')) return;

  const value = color.toLowerCase();
  const rowIndex = state.facadeColorTarget;
  const elementId = state.facadeColorElement;
  const group = state.facadeColorGroup;
  const gate = state.facadeColorGate;
  if (gate) {
    const materialId = gate.materialId;
    if (Number.isInteger(gate.rowIndex) && state.facadeRows[gate.rowIndex]) {
      const row = state.facadeRows[gate.rowIndex];
      const colors = { ...facadeGateRowColors(row), [materialId]: value };
      row.params = {
        ...row.params,
        gateColors: colors,
        color: colors.Gates || colors.Elements || row.params.color,
      };
      const panelScroll = dom.facadeGroups.scrollTop;
      rebuildFacadeRows(state.facadeRows.map((item) => item.params));
      requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
    } else if (typeof gate.elementId === 'string') {
      state.facadeGateColors = {
        ...(state.facadeGateColors || {}),
        [gate.elementId]: {
          ...facadeGateElementColors(gate.elementId),
          ...(state.facadeGateColors?.[gate.elementId] || {}),
          [materialId]: value,
        },
      };
      refreshFacadeGateSwatches();
    }
  } else if (group) {
    if (group.shader?.preset !== 'color') setGroupShaderPreset(group, 'color');
    setGroupShaderColor(group, value);
  } else if (elementId && !Number.isInteger(rowIndex)) {
    state.facadeElementColors = {
      ...(state.facadeElementColors || {}),
      [elementId]: value,
    };
    refreshFacadeElementColorButtons();
  } else if (Number.isInteger(rowIndex) && state.facadeRows[rowIndex]) {
    state.facadeRows[rowIndex].params = {
      ...state.facadeRows[rowIndex].params,
      color: value,
    };
    state.facadeColor = value;
    try { localStorage.setItem('daeFacadeColor', value); } catch {}
    const panelScroll = dom.facadeGroups.scrollTop;
    rebuildFacadeRows(state.facadeRows.map((row) => row.params));
    requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
  } else {
    state.facadeColor = value;
    try { localStorage.setItem('daeFacadeColor', value); } catch {}
  }

  setFacadeColorOpen(false);
}

function applyFacadeRowOffset(rowIndex, rawValue) {
  const row = state.facadeRows[rowIndex];
  if (!row || !row.params) return;

  const raw = Number(rawValue);
  if (!Number.isFinite(raw)) return;

  const mm = Math.round(THREE.MathUtils.clamp(
    raw,
    row.params?.kind === 'blende' ? -2000 : 0,
    2000,
  ));
  const nextOffset = mm / 1000;
  const previousOffset = Number.isFinite(row.params.offset)
    ? row.params.offset
    : nextOffset;
  if (Math.abs(nextOffset - previousOffset) < 1e-9) return;

  const nextParams = {
    ...row.params,
    origin: Array.isArray(row.params.origin) ? [...row.params.origin] : row.params.origin,
  };
  const concreteY = Number.isFinite(nextParams.bottomY)
    ? nextParams.bottomY - previousOffset
    : null;
  const delta = nextOffset - previousOffset;

  nextParams.offset = nextOffset;
  if (concreteY !== null) nextParams.bottomY = concreteY + nextOffset;
  if (Array.isArray(nextParams.origin)) nextParams.origin[1] += delta;
  if (Array.isArray(nextParams.bottomProfile)) {
    nextParams.bottomProfile = nextParams.bottomProfile.map((point) => ({
      ...point,
      y: point.y + delta,
    }));
  }

  if (row.params.kind === 'blende') {
    const panelScroll = dom.facadeGroups.scrollTop;
    replaceFacadeBlendeRow(rowIndex, nextParams);
    requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
    updateFacadeHud();
    return;
  }

  state.facadeRows[rowIndex] = { ...row, params: nextParams };
  const panelScroll = dom.facadeGroups.scrollTop;
  rebuildFacadeRows(state.facadeRows.map((item) => item.params));
  requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
  updateFacadeHud();
}

function clearFacadeSelection() {
  hideFacadeBaseHandles();
  hideFacadeBlendeHandles();
  hideFacadeWallHandles();
  hideFacadeRoofHandles();
  hideFacadeElevationHandles();
  hideFacadeRotationHandles();
  state.facadeEditRow = null;
  updateFacadeModePanel();
  if (!state.facadeSelected && !facadeSelectionGroup.children.length) return;
  state.facadeSelected = null;
  clearFacadeSheetOutline();
  renderFacadeSheetPanel(false);
}

function pickFacadeSheetAt(clientX, clientY, accept = null, options = {}) {
  if (!state.facadeRows.length) return null;

  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const ignoreModelOcclusion = options?.ignoreModelOcclusion === true;

  const pickAt = (x, y) => {
    const pointer = new THREE.Vector2(x, y);
    facadeRaycaster.setFromCamera(pointer, camera);
    const hits = facadeRaycaster.intersectObject(facadeGroup, true);
    if (!hits.length) return null;

    // A model element closer to the camera (a wooden board in front of the
    // metal sheet) owns the click. Without this check the sheet behind it is
    // picked even though the user is looking straight at the wood.
    const modelTargets = ignoreModelOcclusion ? [] : elementPickTargets();
    const occluder = modelTargets.length
      ? (facadeRaycaster.intersectObjects(modelTargets, true)[0]?.distance ?? Infinity)
      : Infinity;
    const seen = new Set();

    for (const hit of hits) {
      if (hit.distance > occluder + 0.001) continue;
      let node = hit.object;
      while (node) {
        const sheet = node.userData?.facadeSheet;
        if (sheet) break;
        node = node.parent;
      }
      const sheet = node?.userData?.facadeSheet;
      if (!sheet || seen.has(sheet)) continue;
      seen.add(sheet);
      if (!isFacadeSheetVisible(sheet)) continue;
      if (accept && !accept(sheet)) continue;
      return sheet;
    }
    return null;
  };

  const toNdc = (px, py) => {
    const x = ((px - rect.left) / rect.width) * 2 - 1;
    const y = -((py - rect.top) / rect.height) * 2 + 1;
    return x >= -1 && x <= 1 && y >= -1 && y <= 1 ? [x, y] : null;
  };

  const center = toNdc(clientX, clientY);
  if (!center) return null;

  const direct = pickAt(center[0], center[1]);
  if (direct) return direct;

  for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [4, 0], [-4, 0], [0, 4], [0, -4]]) {
    const point = toNdc(clientX + dx, clientY + dy);
    if (!point) continue;
    const sheet = pickAt(point[0], point[1]);
    if (sheet) return sheet;
  }

  return null;
}

function disposeFacadeRowGroup(group) {
  group.removeFromParent();
  group.traverse((object) => {
    if (object.geometry) object.geometry.dispose();
    if (object.userData?.ownsFacadeMaterial) {
      if (Array.isArray(object.material)) object.material.forEach((material) => material?.dispose?.());
      else object.material?.dispose?.();
    }
  });
  group.userData.rowMaterial?.dispose?.();
}

function clearFacadeRows() {
  for (const row of state.facadeRows) {
    disposeFacadeRowGroup(row.group);
  }
  state.facadeRows = [];
  state.facadeSelected = null;
  state.facadeSheets = [];
  state.facadeExpandedRows = new Set();
  state.facadeBaseHandleRow = null;
  state.facadeBaseDrag = null;
  state.facadeBlendeHandleRow = null;
  state.facadeBlendeDrag = null;
  closeFacadeChangeAdjustUi();
  clearFacadeSheetOutline();
  updateFacadeBaseHandle();
  hideFacadeBlendeHandles();
  hideFacadeRotationHandles();
  renderFacadeSheetPanel(false);
  setFacadePanelOpen(false);
  updateFacadeShowAllButton();
  updateFacadeCollapseAllButton();
}

function normalizeFacadeOpeningPolygon(points) {
  if (!Array.isArray(points) || points.length !== 4) return null;
  const parsed = [];
  for (const point of points) {
    const x = Array.isArray(point) ? Number(point[0]) : Number(point?.x);
    const y = Array.isArray(point) ? Number(point[1]) : Number(point?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    parsed.push(new THREE.Vector2(x, y));
  }
  for (let i = 0; i < parsed.length; i += 1) {
    for (let j = i + 1; j < parsed.length; j += 1) {
      if (parsed[i].distanceToSquared(parsed[j]) < 1e-8) return null;
    }
  }
  const centroid = new THREE.Vector2();
  for (const point of parsed) centroid.add(point);
  centroid.multiplyScalar(1 / parsed.length);
  parsed.sort((a, b) => (
    Math.atan2(a.y - centroid.y, a.x - centroid.x)
      - Math.atan2(b.y - centroid.y, b.x - centroid.x)
  ));
  let area2 = 0;
  for (let i = 0; i < parsed.length; i += 1) {
    const a = parsed[i];
    const b = parsed[(i + 1) % parsed.length];
    area2 += a.x * b.y - b.x * a.y;
  }
  if (Math.abs(area2) < 2e-4) return null;
  if (area2 < 0) parsed.reverse();
  for (let i = 0; i < parsed.length; i += 1) {
    const a = parsed[i];
    const b = parsed[(i + 1) % parsed.length];
    const c = parsed[(i + 2) % parsed.length];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross < -1e-6) return null;
  }
  return parsed;
}

function normalizeFacadeCutWedgePolygon(points) {
  if (!Array.isArray(points) || points.length < 3 || points.length > 16) return null;
  const parsed = [];
  for (const point of points) {
    const x = Array.isArray(point) ? Number(point[0]) : Number(point?.x);
    const y = Array.isArray(point) ? Number(point[1]) : Number(point?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    parsed.push(new THREE.Vector2(x, y));
  }
  const cleaned = [];
  for (const point of parsed) {
    const previous = cleaned[cleaned.length - 1];
    if (!previous || previous.distanceToSquared(point) > 1e-8) cleaned.push(point);
  }
  if (cleaned.length > 1 && cleaned[0].distanceToSquared(cleaned[cleaned.length - 1]) <= 1e-8) {
    cleaned.pop();
  }
  if (cleaned.length < 3) return null;
  const centroid = new THREE.Vector2();
  for (const point of cleaned) centroid.add(point);
  centroid.multiplyScalar(1 / cleaned.length);
  cleaned.sort((a, b) => (
    Math.atan2(a.y - centroid.y, a.x - centroid.x)
      - Math.atan2(b.y - centroid.y, b.x - centroid.x)
  ));
  let area2 = 0;
  for (let index = 0; index < cleaned.length; index += 1) {
    const a = cleaned[index];
    const b = cleaned[(index + 1) % cleaned.length];
    area2 += a.x * b.y - b.x * a.y;
  }
  if (Math.abs(area2) < 1e-6) return null;
  if (area2 < 0) cleaned.reverse();
  for (let index = 0; index < cleaned.length; index += 1) {
    const a = cleaned[index];
    const b = cleaned[(index + 1) % cleaned.length];
    const c = cleaned[(index + 2) % cleaned.length];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross < -1e-4) return null;
  }
  return cleaned;
}

function facadeCutWedgePolygons(params) {
  const values = Array.isArray(params?.cutWedges) ? params.cutWedges : [];
  const polygons = [];
  for (const value of values) {
    const polygon = normalizeFacadeCutWedgePolygon(value?.points);
    if (polygon) polygons.push(polygon);
  }
  return polygons;
}

function facadeClipCutPolygonHalfPlane(poly, a, b, c) {
  if (!poly.length) return [];
  if (Math.hypot(a, b) < 1e-10) return c >= 0 ? poly : [];
  const result = [];
  const eps = 1e-9;
  for (let index = 0; index < poly.length; index += 1) {
    const current = poly[index];
    const previous = poly[(index + poly.length - 1) % poly.length];
    const currentDistance = a * current.x + b * current.y + c;
    const previousDistance = a * previous.x + b * previous.y + c;
    const currentInside = currentDistance >= -eps;
    const previousInside = previousDistance >= -eps;
    if (currentInside) {
      if (!previousInside) {
        const t = previousDistance / (previousDistance - currentDistance);
        result.push(previous.clone().lerp(current, t));
      }
      result.push(current);
    } else if (previousInside) {
      const t = previousDistance / (previousDistance - currentDistance);
      result.push(previous.clone().lerp(current, t));
    }
  }
  return result;
}

function facadeCutWedgeLocalPolygon(row, wedgePlanes) {
  if (!row?.params || !Array.isArray(wedgePlanes) || wedgePlanes.length !== 2) return null;
  const origin = new THREE.Vector3().fromArray(row.params.origin || []);
  const axisX = new THREE.Vector3().fromArray(row.params.axisX || [1, 0, 0]);
  const axisY = new THREE.Vector3().fromArray(row.params.axisY || [0, 1, 0]);
  if (axisX.lengthSq() < 1e-8 || axisY.lengthSq() < 1e-8) return null;
  axisX.normalize();
  axisY.normalize();
  const p0 = facadeRowTransformPoint(row, origin.clone());
  const px = facadeRowTransformPoint(row, origin.clone().add(axisX));
  const py = facadeRowTransformPoint(row, origin.clone().add(axisY));
  const bound = 1000;
  let polygon = [
    new THREE.Vector2(-bound, -bound),
    new THREE.Vector2(bound, -bound),
    new THREE.Vector2(bound, bound),
    new THREE.Vector2(-bound, bound),
  ];
  for (const plane of wedgePlanes) {
    if (!plane?.normal || !plane?.point) return null;
    const normal = plane.normal.clone();
    if (normal.lengthSq() < 1e-8) return null;
    normal.normalize();
    const point = plane.point.clone();
    const d0 = normal.dot(p0.clone().sub(point));
    const dx = normal.dot(px.clone().sub(point));
    const dy = normal.dot(py.clone().sub(point));
    polygon = facadeClipCutPolygonHalfPlane(polygon, dx - d0, dy - d0, d0);
    if (polygon.length < 3) return null;
  }
  return normalizeFacadeCutWedgePolygon(polygon);
}

function facadeRowSupportsCutWedge(row) {
  const params = row?.params || {};
  if (params.elementId === 'gates') return false;
  if (params.kind === 'base' || params.kind === 'blende') return false;
  return true;
}

function facadeOpeningCutPolygons(params) {
  const values = Array.isArray(params?.openingCuts) ? params.openingCuts : [];
  const polygons = [];
  for (const value of values) {
    const polygon = normalizeFacadeOpeningPolygon(value?.points);
    if (polygon) polygons.push(polygon);
  }
  return polygons;
}

function facadeOpeningVertexLerp(a, b, t) {
  const vertex = {
    p: [
      a.p[0] + (b.p[0] - a.p[0]) * t,
      a.p[1] + (b.p[1] - a.p[1]) * t,
      a.p[2] + (b.p[2] - a.p[2]) * t,
    ],
  };
  if (a.n && b.n) {
    vertex.n = [
      a.n[0] + (b.n[0] - a.n[0]) * t,
      a.n[1] + (b.n[1] - a.n[1]) * t,
      a.n[2] + (b.n[2] - a.n[2]) * t,
    ];
  }
  if (a.uv && b.uv) {
    vertex.uv = [
      a.uv[0] + (b.uv[0] - a.uv[0]) * t,
      a.uv[1] + (b.uv[1] - a.uv[1]) * t,
    ];
  }
  return vertex;
}

function facadeClipOpeningPiece(piece, ax, ay, bx, by, sign) {
  if (piece.length < 3) return [];
  const result = [];
  const eps = 1e-9;
  const distance = (vertex) => (
    sign * ((bx - ax) * (vertex.p[1] - ay) - (by - ay) * (vertex.p[0] - ax))
  );
  for (let index = 0; index < piece.length; index += 1) {
    const current = piece[index];
    const previous = piece[(index + piece.length - 1) % piece.length];
    const currentDistance = distance(current);
    const previousDistance = distance(previous);
    const currentInside = currentDistance >= -eps;
    const previousInside = previousDistance >= -eps;
    if (currentInside) {
      if (!previousInside) {
        const t = previousDistance / (previousDistance - currentDistance);
        result.push(facadeOpeningVertexLerp(previous, current, t));
      }
      result.push(current);
    } else if (previousInside) {
      const t = previousDistance / (previousDistance - currentDistance);
      result.push(facadeOpeningVertexLerp(previous, current, t));
    }
  }
  return result;
}

function facadeSubtractOpeningPolygon(polygons, hole) {
  const result = [];
  const edges = hole.map((point, index) => [point, hole[(index + 1) % hole.length]]);
  for (const polygon of polygons) {
    let remaining = [polygon];
    for (const [a, b] of edges) {
      const next = [];
      for (const piece of remaining) {
        const outside = facadeClipOpeningPiece(piece, a.x, a.y, b.x, b.y, -1);
        if (outside.length >= 3) result.push(outside);
        const inside = facadeClipOpeningPiece(piece, a.x, a.y, b.x, b.y, 1);
        if (inside.length >= 3) next.push(inside);
      }
      remaining = next;
      if (!remaining.length) break;
    }
  }
  return result;
}

function facadeOpeningPolygonBounds(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Subtracts convex opening polygons from a sheet's XY projection while
 * preserving every other triangle, its normals and its UVs.
 */
function facadeApplyOpeningCutsToGeometry(geometry, holes, { offsetX = 0, yScale = 1 } = {}) {
  if (!geometry || !Array.isArray(holes) || !holes.length) return geometry;
  const position = geometry.attributes?.position;
  if (!position) return geometry;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const localHoles = [];
  for (const hole of holes) {
    const local = hole.map((point) => ({
      x: point.x - offsetX,
      y: point.y / Math.max(yScale, 1e-8),
    }));
    const bounds = facadeOpeningPolygonBounds(local);
    if (bounds.maxX < box.min.x || bounds.minX > box.max.x) continue;
    if (bounds.maxY < box.min.y || bounds.minY > box.max.y) continue;
    localHoles.push({ points: local, bounds });
  }
  if (!localHoles.length) return geometry;

  const normalAttr = geometry.attributes.normal || null;
  const uvAttr = geometry.attributes.uv || null;
  const index = geometry.index;
  const triangleCount = index ? index.count : position.count;
  const outPos = [];
  const outNorm = [];
  const outUv = [];
  const vertexRecord = (vertexIndex) => {
    const vertex = {
      p: [
        position.getX(vertexIndex),
        position.getY(vertexIndex),
        position.getZ(vertexIndex),
      ],
    };
    if (normalAttr) {
      vertex.n = [
        normalAttr.getX(vertexIndex),
        normalAttr.getY(vertexIndex),
        normalAttr.getZ(vertexIndex),
      ];
    }
    if (uvAttr) {
      vertex.uv = [uvAttr.getX(vertexIndex), uvAttr.getY(vertexIndex)];
    }
    return vertex;
  };
  const pushVertex = (vertex) => {
    outPos.push(vertex.p[0], vertex.p[1], vertex.p[2]);
    if (normalAttr && vertex.n) {
      const length = Math.hypot(vertex.n[0], vertex.n[1], vertex.n[2]);
      if (length > 1e-8) outNorm.push(vertex.n[0] / length, vertex.n[1] / length, vertex.n[2] / length);
      else outNorm.push(vertex.n[0], vertex.n[1], vertex.n[2]);
    }
    if (uvAttr && vertex.uv) outUv.push(vertex.uv[0], vertex.uv[1]);
  };

  let changed = false;
  for (let triangle = 0; triangle + 2 < triangleCount; triangle += 3) {
    const ia = index ? index.getX(triangle) : triangle;
    const ib = index ? index.getX(triangle + 1) : triangle + 1;
    const ic = index ? index.getX(triangle + 2) : triangle + 2;
    const ax = position.getX(ia);
    const ay = position.getY(ia);
    const bx = position.getX(ib);
    const by = position.getY(ib);
    const cx = position.getX(ic);
    const cy = position.getY(ic);
    const triMinX = Math.min(ax, bx, cx);
    const triMaxX = Math.max(ax, bx, cx);
    const triMinY = Math.min(ay, by, cy);
    const triMaxY = Math.max(ay, by, cy);
    const overlapping = localHoles.filter((hole) => (
      hole.bounds.maxX >= triMinX && hole.bounds.minX <= triMaxX
      && hole.bounds.maxY >= triMinY && hole.bounds.minY <= triMaxY
    ));
    if (!overlapping.length) {
      for (const vertexIndex of [ia, ib, ic]) pushVertex(vertexRecord(vertexIndex));
      continue;
    }
    changed = true;
    let polygons = [[vertexRecord(ia), vertexRecord(ib), vertexRecord(ic)]];
    for (const hole of overlapping) {
      polygons = facadeSubtractOpeningPolygon(polygons, hole.points);
      if (!polygons.length) break;
    }
    for (const polygon of polygons) {
      for (let i = 1; i + 1 < polygon.length; i += 1) {
        const a = polygon[0];
        const b = polygon[i];
        const c = polygon[i + 1];
        const area2 = Math.abs(
          (b.p[0] - a.p[0]) * (c.p[1] - a.p[1])
            - (b.p[1] - a.p[1]) * (c.p[0] - a.p[0]),
        );
        if (area2 < 1e-12) continue;
        pushVertex(a);
        pushVertex(b);
        pushVertex(c);
      }
    }
  }
  if (!changed) return geometry;

  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  if (normalAttr) result.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
  if (uvAttr) result.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  result.computeBoundingBox();
  result.computeBoundingSphere();
  return result;
}

function facadeRowSupportsOpeningCut(row) {
  const params = row?.params || {};
  if (params.elementId === 'wandtrapezblech') return true;
  return params.kind === 'roof' && params.elementId === 'trapezblech';
}

function buildFacadeRow(params) {
  const info = state.facadeGeometries?.[params.elementId] || null;
  const base = info?.geometry || state.facadeGeometry;
  if (!base) return null;

  const origin = new THREE.Vector3().fromArray(params.origin);
  const axisX = new THREE.Vector3().fromArray(params.axisX);
  const axisY = new THREE.Vector3().fromArray(params.axisY);
  const axisZ = new THREE.Vector3().fromArray(params.axisZ);
  const bounds = facadeModelBounds();
  const cutBottomY = Number.isFinite(state.groundY) ? state.groundY : bounds.min.y;
  const baseWidth = info?.base?.width || state.facadeBase.width;
  const baseHeight = info?.base?.height || state.facadeBase.height;
  const basis = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);
  const group = new THREE.Group();
  group.name = 'Facade row';

  const rowLength = Number.isFinite(params.length)
    ? params.length
    : (params.count - 1) * params.effectiveWidth + params.width;

  let bottomProfile = Array.isArray(params.bottomProfile) && params.bottomProfile.length >= 2
    ? params.bottomProfile
    : null;
  if (!bottomProfile) {
    bottomProfile = buildFacadeBottomProfile(
      origin,
      axisX,
      rowLength,
      params.offset ?? state.facadeOffset,
    );
    if (bottomProfile?.length) params.bottomProfile = bottomProfile;
  }
  const rowBottomY = bottomProfile?.length
    ? Math.min(...bottomProfile.map((point) => point.y))
    : params.bottomY;
  params.bottomY = rowBottomY;
  origin.y = rowBottomY;
  const manualHeight = params.manualWall === true
    && Number.isFinite(Number(params.manualHeight))
    && Number(params.manualHeight) > 0
    ? Number(params.manualHeight)
    : null;
  const wallCutPlanes = facadeWallCutPlanes(params);
  const openingCuts = params.elementId === 'wandtrapezblech'
    ? facadeOpeningCutPolygons(params)
    : [];
  const cutWedges = facadeCutWedgePolygons(params);
  const sheetCutouts = [...openingCuts, ...cutWedges];

  const wallProfile = buildFacadeWallTopProfile(
    origin, axisX, rowLength, cutBottomY, 2.5, axisZ,
  );

  const purlinPlane = buildFacadePurlinPlane(
    origin, axisX, rowLength, cutBottomY,
  );
  const purlinPlaneReliable = Boolean(
    purlinPlane
    && purlinPlane.samples >= 6
    && Number.isFinite(purlinPlane.rms)
    && purlinPlane.rms <= 0.05,
  );

  let cutProfile = null;
  let cutPlane = purlinPlaneReliable ? purlinPlane : null;

  if (!cutPlane) {
    const gableProfile = buildFacadePurlinGableProfile(
      origin, axisX, rowLength, cutBottomY, axisZ,
    );
    if (gableProfile) {
      cutProfile = gableProfile;
    } else {
    const purlinTopProfile = buildFacadePurlinBboxProfile(
      origin, axisX, rowLength, cutBottomY, axisZ, 0.35, false,
    );
    if (purlinTopProfile?.length >= 2) {
      const rawMax = Math.max(...purlinTopProfile.map((point) => point.y));
      const sharpened = sharpenFacadePurlinProfile(purlinTopProfile) || purlinTopProfile;
      cutProfile = sharpened.map((point) => ({
        t: point.t,
        y: Math.min(point.y, rawMax),
      }));
    } else {
      const roofRayProfile = buildFacadeRoofRayProfile(
        origin, axisX, rowLength, cutBottomY, axisZ,
      );
      const roofProfileRaw = roofRayProfile || buildFacadePurlinProfile(
        origin, axisX, rowLength, cutBottomY, 2.5, null, axisZ,
      );
      const roofProfile = sharpenFacadePurlinProfile(roofProfileRaw);
      const roofInRow = (roofProfile || [])
        .filter((point) => point.t >= -0.25 && point.t <= rowLength + 0.25);
      const roofBase = roofInRow.length >= 2 ? roofInRow : (roofProfile || []);

      if (roofBase.length >= 2) {
        const roofLine = fitFacadeProfileLine(roofBase);
        const roofVariation = roofLine ? Math.abs(roofLine.slope) * rowLength : 0;
        const roofIsGable = roofProfile?.length === 3
          && roofProfile[1].y > Math.max(roofProfile[0].y, roofProfile[2].y) + 0.2;

        if (roofIsGable) {
          cutProfile = roofProfile;
        } else if (roofVariation > 0.03) {
          cutProfile = roofBase;
        } else {
          const values = roofBase.map((point) => point.y).sort((a, b) => a - b);
          cutPlane = { flatY: values[Math.floor(values.length * 0.85)] };
        }
      } else if (wallProfile?.length >= 2) {
        const wallLine = fitFacadeProfileLine(wallProfile);
        const wallVariation = wallLine ? Math.abs(wallLine.slope) * rowLength : 0;
        if (wallVariation > 0.03) {
          cutProfile = wallProfile;
        } else {
          const values = wallProfile.map((point) => point.y).sort((a, b) => a - b);
          cutPlane = { flatY: values[Math.floor(values.length * 0.85)] };
        }
      } else if (roofProfile?.length) {
        cutProfile = roofProfile;
      }

      if (!cutPlane && !cutProfile) {
        if (Number.isFinite(state.facadePurlinTopY)) {
          cutPlane = { flatY: state.facadePurlinTopY };
        } else {
          cutProfile = [
            { t: 0, y: bounds.max.y },
            { t: rowLength, y: bounds.max.y },
          ];
        }
      }
    }
    }
  }

  const purlinContext = {
    origin: origin.clone(),
    axisX: axisX.clone(),
    plane: cutPlane,
    profile: cutPlane
      ? null
      : (trimFacadeProfileToRange(cutProfile, rowLength) || cutProfile),
  };

  if (manualHeight !== null) {
    const startY = facadeBottomAt(bottomProfile, 0, rowBottomY);
    const endY = facadeBottomAt(bottomProfile, rowLength, rowBottomY);
    purlinContext.plane = null;
    purlinContext.profile = [
      { t: 0, y: startY + manualHeight },
      { t: rowLength, y: endY + manualHeight },
    ];
  }

  const useTopClip = Boolean(!purlinContext.plane && purlinContext.profile?.length);
  const topClipHeight = 100;
  const rowMaterial = info?.material
    ? info.material.clone()
    : (state.facadeMaterial
      ? state.facadeMaterial.clone()
      : createFacadeMaterial({ color: params.color || state.facadeColor }));
  rowMaterial.color.set(params.color || state.facadeColor);
  group.userData.rowMaterial = rowMaterial;

  const skipped = new Set(Array.isArray(params.skip) ? params.skip : []);
  let lastVisibleIndex = -1;
  for (let index = params.count - 1; index >= 0; index -= 1) {
    if (!skipped.has(index)) {
      lastVisibleIndex = index;
      break;
    }
  }

  for (let index = 0; index < params.count; index++) {
    if (skipped.has(index)) continue;
    const leftOffset = index * params.effectiveWidth;
    const remaining = rowLength - leftOffset;
    if (remaining <= 0.015) continue;

    const clipped = remaining < params.width - 0.001 && index === lastVisibleIndex;
    const visibleWidth = clipped
      ? Math.max(0, Math.min(params.width, remaining))
      : params.width;
    const visibleStartT = leftOffset;
    const visibleEndT = leftOffset + visibleWidth;

    const sheetContext = purlinContext;
    const columnLeftPoint = new THREE.Vector3(
      origin.x + axisX.x * visibleStartT,
      rowBottomY,
      origin.z + axisX.z * visibleStartT,
    );
    const columnRightPoint = new THREE.Vector3(
      origin.x + axisX.x * visibleEndT,
      rowBottomY,
      origin.z + axisX.z * visibleEndT,
    );
    const columnTopLeft = facadeTopAt(
      columnLeftPoint.x, columnLeftPoint.z, rowBottomY, axisZ, bounds, sheetContext,
    );
    const columnTopRight = facadeTopAt(
      columnRightPoint.x, columnRightPoint.z, rowBottomY, axisZ, bounds, sheetContext,
    );
    if (columnTopLeft === null || columnTopRight === null) continue;

    const segments = facadeBottomSegments(bottomProfile, visibleStartT, visibleEndT, rowBottomY);

    for (const segment of segments) {
      const segmentWidth = segment.end - segment.start;
      if (segmentWidth <= 0.015) continue;

      const segmentLeftPoint = new THREE.Vector3(
        origin.x + axisX.x * segment.start,
        rowBottomY,
        origin.z + axisX.z * segment.start,
      );
      const segmentRightPoint = new THREE.Vector3(
        origin.x + axisX.x * segment.end,
        rowBottomY,
        origin.z + axisX.z * segment.end,
      );
      const topLeft = facadeTopAt(
        segmentLeftPoint.x, segmentLeftPoint.z, rowBottomY, axisZ, bounds, sheetContext,
      );
      const topRight = facadeTopAt(
        segmentRightPoint.x, segmentRightPoint.z, rowBottomY, axisZ, bounds, sheetContext,
      );
      if (topLeft === null || topRight === null) continue;

      const topPlanes = useTopClip
        ? buildFacadeTopClipPlanes(
          sheetContext.profile, segment.start, segment.end, origin, axisX, axisY,
        )
        : [];
      const tallCut = topPlanes.length > 0;

      const geometry = base.clone();
      const position = geometry.attributes.position;

      for (let vertex = 0; vertex < position.count; vertex++) {
        const x = THREE.MathUtils.clamp(position.getX(vertex) / baseWidth, 0, 1);
        const y = THREE.MathUtils.clamp(position.getY(vertex) / baseHeight, 0, 1);
        if (tallCut) {
          position.setY(vertex, y * topClipHeight);
          continue;
        }
        const t = THREE.MathUtils.clamp(leftOffset + x * params.width, 0, rowLength);
        const purlinTop = facadePurlinTopForT(sheetContext, t);
        const topY = purlinTop !== null
          ? purlinTop
          : columnTopLeft + (columnTopRight - columnTopLeft)
            * ((t - visibleStartT) / Math.max(visibleEndT - visibleStartT, 1e-6));
        position.setY(vertex, y * Math.max(0.08, topY - rowBottomY));
      }

      position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();

      let sheetGeometry = geometry;
      if (sheetCutouts.length) {
        sheetGeometry = facadeApplyOpeningCutsToGeometry(geometry, sheetCutouts, {
          offsetX: leftOffset,
          yScale: 1,
        });
        if (sheetGeometry !== geometry) geometry.dispose();
        if (!sheetGeometry.attributes?.position?.count) {
          sheetGeometry.dispose();
          continue;
        }
      }

      let visibleTop = -Infinity;
      let highLocalX = 0;

      const considerTopAt = (localX) => {
        const t = segment.start + localX;
        const purlinTop = facadePurlinTopForT(sheetContext, t);
        const top = purlinTop !== null
          ? purlinTop
          : topLeft + (topRight - topLeft) * (localX / Math.max(segmentWidth, 1e-6));
        if (top > visibleTop) {
          visibleTop = top;
          highLocalX = localX;
        }
      };

      considerTopAt(0);
      considerTopAt(segmentWidth);
      if (sheetContext?.profile?.length) {
        for (const point of sheetContext.profile) {
          if (point.t > segment.start && point.t < segment.end) {
            considerTopAt(point.t - segment.start);
          }
        }
      }

      const clippingPlanes = [];
      if (clipped) {
        clippingPlanes.push(new THREE.Plane().setFromNormalAndCoplanarPoint(
          axisX.clone().negate(),
          origin.clone().addScaledVector(axisX, rowLength),
        ));
      }
      if (segment.start > visibleStartT + 1e-6) {
        clippingPlanes.push(new THREE.Plane().setFromNormalAndCoplanarPoint(
          axisX.clone(),
          origin.clone().addScaledVector(axisX, segment.start),
        ));
      }
      if (segment.end < visibleEndT - 1e-6) {
        clippingPlanes.push(new THREE.Plane().setFromNormalAndCoplanarPoint(
          axisX.clone().negate(),
          origin.clone().addScaledVector(axisX, segment.end),
        ));
      }
      const bottomAboveRow = Math.max(
        Math.abs(segment.yStart - rowBottomY),
        Math.abs(segment.yEnd - rowBottomY),
      );
      if (bottomAboveRow > 0.001) {
        clippingPlanes.push(buildFacadeBottomClipPlane(
          origin, axisX, axisY, segment.start, segment.end, segment.yStart, segment.yEnd,
        ));
      }
      if (topPlanes.length) clippingPlanes.push(...topPlanes);
      if (wallCutPlanes.length) clippingPlanes.push(...wallCutPlanes);

      let material = rowMaterial;
      let ownsMaterial = false;
      if (clippingPlanes.length) {
        material = rowMaterial.clone();
        material.clippingPlanes = clippingPlanes;
        material.clipShadows = true;
        ownsMaterial = true;
      }

      const sheetBottom = Math.min(segment.yStart, segment.yEnd);
      const sheetData = {
        mesh: null,
        index,
        length: Math.max(0, visibleTop - sheetBottom),
        bottomY: sheetBottom,
        topLeft,
        topRight,
        visibleTop,
        highLocalX,
        visibleWidth: segmentWidth,
        origin: origin.clone(),
        axisX: axisX.clone(),
        leftOffset: segment.start,
        width: params.width,
      };

      const mesh = new THREE.Mesh(sheetGeometry, material);
      mesh.position.copy(origin).addScaledVector(axisX, leftOffset);
      mesh.quaternion.setFromRotationMatrix(basis);
      mesh.userData.ownsFacadeMaterial = ownsMaterial;
      sheetData.mesh = mesh;
      mesh.userData.facadeSheet = sheetData;
      group.add(mesh);

      if (tallCut) {
        mesh.raycast = () => {};

        const proxyGeometry = base.clone();
        const proxyPosition = proxyGeometry.attributes.position;
        for (let vertex = 0; vertex < proxyPosition.count; vertex++) {
          const x = THREE.MathUtils.clamp(proxyPosition.getX(vertex) / baseWidth, 0, 1);
          const y = THREE.MathUtils.clamp(proxyPosition.getY(vertex) / baseHeight, 0, 1);
          const t = THREE.MathUtils.clamp(leftOffset + x * params.width, 0, rowLength);
          const purlinTop = facadePurlinTopForT(sheetContext, t);
          const topY = purlinTop !== null
            ? purlinTop
            : columnTopLeft + (columnTopRight - columnTopLeft)
              * ((t - visibleStartT) / Math.max(visibleEndT - visibleStartT, 1e-6));
          proxyPosition.setY(vertex, y * Math.max(0.08, topY - rowBottomY));
        }
        proxyPosition.needsUpdate = true;
        proxyGeometry.computeVertexNormals();
        proxyGeometry.computeBoundingBox();
        proxyGeometry.computeBoundingSphere();

        let proxyFinalGeometry = proxyGeometry;
        if (sheetCutouts.length) {
          proxyFinalGeometry = facadeApplyOpeningCutsToGeometry(proxyGeometry, sheetCutouts, {
            offsetX: leftOffset,
            yScale: 1,
          });
          if (proxyFinalGeometry !== proxyGeometry) proxyGeometry.dispose();
        }

        if (proxyFinalGeometry.attributes?.position?.count) {
          const proxyMaterial = clippingPlanes.length ? facadePickMaterial.clone() : facadePickMaterial;
          if (clippingPlanes.length) {
            proxyMaterial.clippingPlanes = clippingPlanes;
            proxyMaterial.clipShadows = true;
          }

          const proxy = new THREE.Mesh(proxyFinalGeometry, proxyMaterial);
          proxy.position.copy(mesh.position);
          proxy.quaternion.copy(mesh.quaternion);
          proxy.userData.facadeSheet = sheetData;
          proxy.userData.facadeProxy = true;
          proxy.userData.ownsFacadeMaterial = clippingPlanes.length > 0;
          group.add(proxy);
        } else {
          proxyFinalGeometry.dispose();
        }
      }
    }
  }

  if (!group.children.length) {
    group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.userData?.ownsFacadeMaterial) object.material?.dispose?.();
    });
    group.userData.rowMaterial?.dispose?.();
    return null;
  }

  facadeGroup.add(group);
  return group;
}

/**
 * Lays 4.5 m base profiles along the curb, flush to the wood. Neighbouring
 * pieces overlap by 210 mm and the last piece is cut at the run end.
 */
function buildFacadeBase(params) {
  const info = state.facadeGeometries?.[params.elementId] || null;
  const base = info?.geometry || state.facadeGeometry;
  if (!base) return null;

  const origin = new THREE.Vector3().fromArray(params.origin);
  const axisX = new THREE.Vector3().fromArray(params.axisX).normalize();
  const axisY = new THREE.Vector3().fromArray(params.axisY).normalize();
  const axisZ = new THREE.Vector3().fromArray(params.axisZ).normalize();
  const pieceLength = Number(params.width) || info?.base?.width || state.facadeBase?.width || 4.5;
  const pieceHeight = Number(params.height) || info?.base?.height || state.facadeBase?.height || 0.135;
  const seatOffset = Number.isFinite(Number(params.seatOffset))
    ? Number(params.seatOffset)
    : (Number(info?.base?.seatOffset) || 0);
  const configuredOverlap = Number.isFinite(Number(params.overlap))
    ? Number(params.overlap)
    : (Number(info?.overlap) || 0.21);
  const overlap = THREE.MathUtils.clamp(configuredOverlap, 0, pieceLength * 0.5);
  const step = Math.max(0.05, pieceLength - overlap);
  const rowLength = Number.isFinite(params.length) ? params.length : 0;
  if (rowLength < 0.05) return null;

  let bottomProfile = Array.isArray(params.bottomProfile) && params.bottomProfile.length >= 2
    ? params.bottomProfile
    : null;
  if (!bottomProfile) {
    bottomProfile = buildFacadeBottomProfile(origin, axisX, rowLength, params.offset || 0);
    if (bottomProfile?.length) params.bottomProfile = bottomProfile;
  }
  const curbBottomY = bottomProfile?.length
    ? Math.min(...bottomProfile.map((point) => point.y))
    : (Number.isFinite(Number(params.curbBottomY))
      ? Number(params.curbBottomY)
      : (Number.isFinite(Number(params.bottomY)) ? Number(params.bottomY) - seatOffset : 0));
  params.curbBottomY = curbBottomY;
  params.bottomY = curbBottomY + seatOffset;
  const segments = facadeBottomSegments(bottomProfile, 0, rowLength, curbBottomY);
  if (!segments.length) return null;

  const material = info?.material
    ? info.material.clone()
    : (state.facadeMaterial
      ? state.facadeMaterial.clone()
      : createFacadeMaterial({ color: params.color || state.facadeColor }));
  material.color.set(params.color || state.facadeColor);
  const rowCutPlanes = facadeWallCutPlanes(params);

  const group = new THREE.Group();
  group.name = 'Facade base';
  group.userData.rowMaterial = material;
  const basis = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);
  let pieceIndex = 0;

  for (const segment of segments) {
    let cursor = segment.start;
    const segmentSpan = Math.max(segment.end - segment.start, 1e-6);
    const levelAt = (t) => segment.yStart
      + (segment.yEnd - segment.yStart)
        * THREE.MathUtils.clamp((t - segment.start) / segmentSpan, 0, 1);
    while (cursor + 0.05 < segment.end) {
      const visible = Math.min(pieceLength, segment.end - cursor);
      if (visible < 0.05) break;

      const baseY = levelAt(cursor) + seatOffset;
      const endY = levelAt(cursor + visible) + seatOffset;
      const rise = endY - baseY;

      // The profile is a straight extrusion, so its end can be cut by moving
      // the outer ring of vertices. Rotating 180 degrees keeps the winding and
      // puts the mounting face on local Z=0, flush with the wood.
      const geometry = base.clone();
      geometry.rotateY(Math.PI);
      geometry.computeBoundingBox();
      geometry.translate(
        -geometry.boundingBox.min.x,
        0,
        -geometry.boundingBox.min.z,
      );

      const position = geometry.attributes.position;
      for (let vertex = 0; vertex < position.count; vertex += 1) {
        position.setX(vertex, Math.min(position.getX(vertex), visible));
      }
      if (Math.abs(rise) > 1e-6) {
        for (let vertex = 0; vertex < position.count; vertex += 1) {
          const share = position.getX(vertex) / visible;
          position.setY(vertex, position.getY(vertex) + rise * share);
        }
        geometry.computeVertexNormals();
      }
      position.needsUpdate = true;
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.copy(origin).addScaledVector(axisX, cursor);
      mesh.position.y = baseY;
      mesh.quaternion.setFromRotationMatrix(basis);
      if (rowCutPlanes.length) {
        const cutMaterial = material.clone();
        cutMaterial.clippingPlanes = rowCutPlanes;
        cutMaterial.clipShadows = true;
        mesh.material = cutMaterial;
        mesh.userData.ownsFacadeMaterial = true;
      }

      const sheetData = {
        mesh: null,
        index: pieceIndex,
        length: visible,
        bottomY: Math.min(baseY, endY),
        origin: origin.clone(),
        axisX: axisX.clone(),
        leftOffset: cursor,
        width: visible,
        visibleWidth: visible,
        visibleTop: baseY + pieceHeight + Math.max(0, rise),
        topLeft: baseY + pieceHeight,
        topRight: endY + pieceHeight,
      };
      mesh.userData.facadeSheet = sheetData;
      sheetData.mesh = mesh;
      group.add(mesh);
      pieceIndex += 1;
      cursor += step;
    }
  }

  if (!group.children.length) {
    group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
    });
    group.userData.rowMaterial?.dispose?.();
    return null;
  }

  facadeGroup.add(group);
  return group;
}

let facadeBaseHandles = null;

/**
 * Covers the front face of a 440x120 Blende with BSH4 panels. The row height
 * comes from the board, columns step by the sheet's effective width, and the
 * last sheet is clipped at the run end.
 */
function buildFacadeBlende(params) {
  const info = state.facadeGeometries?.[params.elementId] || null;
  const base = info?.geometry || state.facadeGeometry;
  if (!base) return null;

  const origin = new THREE.Vector3().fromArray(params.origin);
  const axisX = new THREE.Vector3().fromArray(params.axisX).normalize();
  const axisY = new THREE.Vector3().fromArray(params.axisY).normalize();
  const axisZ = new THREE.Vector3().fromArray(params.axisZ).normalize();
  const basis = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);

  const rowLength = Number(params.length) || 0;
  const panelWidth = Number(params.width) || info?.base?.width || 1.1293;
  const panelHeight = Number(params.height) || info?.base?.height || 1;
  const rowHeight = Number(params.rowHeight) || panelHeight;
  const effectiveWidth = Number(params.effectiveWidth) || panelWidth;
  if (rowLength < 0.05 || rowHeight < 0.001) return null;

  const count = Math.max(1, Math.min(200, Number.isInteger(params.count)
    ? params.count
    : Math.ceil((rowLength - panelWidth) / Math.max(effectiveWidth, 1e-6)) + 1));
  const yScale = rowHeight / Math.max(panelHeight, 1e-6);

  const material = info?.material
    ? info.material.clone()
    : (state.facadeMaterial
      ? state.facadeMaterial.clone()
      : createFacadeMaterial({ color: params.color || state.facadeColor }));
  material.color.set(params.color || state.facadeColor);

  const group = new THREE.Group();
  group.name = 'Facade blende';
  group.userData.rowMaterial = material;

  const skipped = new Set(Array.isArray(params.skip) ? params.skip : []);
  const rowCutPlanes = facadeWallCutPlanes(params);
  for (let index = 0; index < count; index += 1) {
    if (skipped.has(index)) continue;
    const leftOffset = index * effectiveWidth;
    const remaining = rowLength - leftOffset;
    if (remaining <= 0.015) continue;

    const clipped = remaining < panelWidth - 0.001;
    const visibleWidth = clipped ? Math.min(panelWidth, remaining) : panelWidth;

    const geometry = base.clone();
    geometry.scale(1, yScale, 1);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const clippingPlanes = [];
    if (clipped) {
      clippingPlanes.push(new THREE.Plane().setFromNormalAndCoplanarPoint(
        axisX.clone().negate(),
        origin.clone().addScaledVector(axisX, rowLength),
      ));
    }
    if (rowCutPlanes.length) clippingPlanes.push(...rowCutPlanes);

    let sheetMaterial = material;
    let ownsMaterial = false;
    if (clippingPlanes.length) {
      sheetMaterial = material.clone();
      sheetMaterial.clippingPlanes = clippingPlanes;
      sheetMaterial.clipShadows = true;
      ownsMaterial = true;
    }

    const mesh = new THREE.Mesh(geometry, sheetMaterial);
    mesh.position.copy(origin).addScaledVector(axisX, leftOffset);
    mesh.quaternion.setFromRotationMatrix(basis);
    mesh.userData.ownsFacadeMaterial = ownsMaterial;

    const sheetData = {
      mesh: null,
      index,
      length: visibleWidth,
      bottomY: origin.y,
      visibleTop: origin.y + rowHeight,
      topLeft: origin.y + rowHeight,
      topRight: origin.y + rowHeight,
      visibleWidth,
      origin: origin.clone(),
      axisX: axisX.clone(),
      leftOffset,
      width: panelWidth,
    };
    mesh.userData.facadeSheet = sheetData;
    sheetData.mesh = mesh;
    group.add(mesh);
  }

  if (!group.children.length) {
    group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.userData?.ownsFacadeMaterial) object.material?.dispose?.();
    });
    group.userData.rowMaterial?.dispose?.();
    return null;
  }

  facadeGroup.add(group);
  return group;
}

function buildFacadeGates(params) {
  const elementId = params.elementId || 'gates';
  const info = state.facadeGeometries?.[elementId] || state.facadeGeometries?.gates || null;
  const base = info?.geometry;
  if (!base || !info?.base) return null;

  const origin = new THREE.Vector3().fromArray(params.origin || [0, 0, 0]);
  const axisX = new THREE.Vector3().fromArray(params.axisX || [1, 0, 0]);
  const axisY = new THREE.Vector3().fromArray(params.axisY || [0, 1, 0]);
  const axisZ = new THREE.Vector3().fromArray(params.axisZ || [0, 0, 1]);
  if (!axisX.lengthSq() || !axisY.lengthSq() || !axisZ.lengthSq()) return null;
  axisX.normalize();
  axisY.normalize();
  axisZ.normalize();
  const basis = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);

  const baseWidth = info.base.width || 2.9;
  const baseHeight = info.base.height || 3.4;
  const targetWidth = Number(params.length) || Number(params.width) || baseWidth;
  const targetHeight = Number(params.rowHeight) || Number(params.height) || baseHeight;
  if (!(targetWidth > 0.05) || !(targetHeight > 0.05)) return null;

  const geometry = base.clone();
  geometry.scale(targetWidth / baseWidth, targetHeight / baseHeight, 1);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const colors = facadeGateRowColors({ params });
  const definitions = Array.isArray(info.materials) && info.materials.length
    ? info.materials
    : facadeGateMaterialDefinitions(elementId);
  const element = (state.facadeElements || []).find((item) => item.id === elementId)
    || { name: 'Ворота', roughness: 0.45 };
  const roughness = facadeMetalRoughness(element);
  const definitionById = new Map();
  for (const definition of definitions) {
    if (definition?.id) definitionById.set(definition.id, definition);
    if (definition?.name) definitionById.set(definition.name, definition);
  }
  const materialNames = Array.isArray(info.materialNames) && info.materialNames.length
    ? info.materialNames
    : definitions.map((definition, index) => definition.id || definition.name || `Material ${index + 1}`);
  const materials = materialNames.map((name, index) => {
    const definition = definitionById.get(name) || definitions[index] || { id: name, name };
    const materialId = definition.id || definition.name || name;
    const color = colors[materialId]
      || colors[name]
      || definition.color
      || params.color
      || state.facadeColor
      || '#c7d0da';
    const textureKey = definition.id || definition.name || name;
    const texture = definition.texture
      ? (info.textures?.[textureKey] || info.textures?.[name] || info.textures?.__default__ || null)
      : null;
    const material = createFacadeMaterial({
      name: `${element.name || 'Gates'} · ${name}`,
      color: new THREE.Color(color),
      map: texture || null,
      roughness,
      side: THREE.DoubleSide,
    });
    if (texture) material.needsUpdate = true;
    material.userData.facadeGateMaterial = materialId;
    return material;
  });

  const group = new THREE.Group();
  group.name = 'Facade gates';
  group.userData.gateMaterials = materials;
  const mesh = new THREE.Mesh(geometry, materials);
  mesh.position.copy(origin);
  mesh.quaternion.setFromRotationMatrix(basis);
  mesh.userData.ownsFacadeMaterial = true;
  const sheetData = {
    mesh: null,
    index: 0,
    length: targetWidth,
    bottomY: origin.y,
    visibleTop: origin.y + targetHeight,
    topLeft: origin.y + targetHeight,
    topRight: origin.y + targetHeight,
    visibleWidth: targetWidth,
    origin: origin.clone(),
    axisX: axisX.clone(),
    leftOffset: 0,
    width: targetWidth,
  };
  mesh.userData.facadeSheet = sheetData;
  sheetData.mesh = mesh;
  group.add(mesh);
  facadeGroup.add(group);
  return group;
}

/**
 * Caps the top edge of a board with BSH3. The geometry is anchored at the
 * profile top (local Y=0), so the mesh sits on the board top and hangs down.
 */
function buildFacadeCap(params) {
  const info = state.facadeGeometries?.[params.elementId] || null;
  const base = info?.geometry || state.facadeGeometry;
  if (!base) return null;

  const origin = new THREE.Vector3().fromArray(params.origin);
  const axisX = new THREE.Vector3().fromArray(params.axisX).normalize();
  const axisY = new THREE.Vector3().fromArray(params.axisY).normalize();
  const axisZ = new THREE.Vector3().fromArray(params.axisZ).normalize();
  const basis = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);

  const rowLength = Number(params.length) || 0;
  const panelWidth = Number(params.width) || info?.base?.width || 3.55;
  const panelHeight = Number(params.height) || info?.base?.height || 0.13;
  const rowHeight = Number(params.rowHeight) || panelHeight;
  const effectiveWidth = Number(params.effectiveWidth) || panelWidth;
  if (rowLength < 0.05 || rowHeight < 0.001) return null;

  const stretched = params.stretch === true;
  const count = stretched
    ? 1
    : Math.max(1, Math.min(200, Number.isInteger(params.count)
      ? params.count
      : Math.ceil((rowLength - panelWidth) / Math.max(effectiveWidth, 1e-6)) + 1));
  const yScale = rowHeight / Math.max(panelHeight, 1e-6);
  const xScale = stretched ? rowLength / Math.max(panelWidth, 1e-6) : 1;

  const material = info?.material
    ? info.material.clone()
    : (state.facadeMaterial
      ? state.facadeMaterial.clone()
      : createFacadeMaterial({ color: params.color || state.facadeColor }));
  material.color.set(params.color || state.facadeColor);
  const rowCutPlanes = facadeWallCutPlanes(params);

  const group = new THREE.Group();
  group.name = 'Facade cap';
  group.userData.rowMaterial = material;

  const skipped = new Set(Array.isArray(params.skip) ? params.skip : []);
  const minimumRemaining = params.detail === true ? 0.005 : 0.015;
  for (let index = 0; index < count; index += 1) {
    if (skipped.has(index)) continue;
    const leftOffset = index * effectiveWidth;
    const remaining = rowLength - leftOffset;
    if (remaining <= minimumRemaining) continue;

    const clipped = !stretched && remaining < panelWidth - 0.001;
    const visibleWidth = stretched
      ? rowLength
      : (clipped ? Math.min(panelWidth, remaining) : panelWidth);

    const geometry = base.clone();
    geometry.scale(xScale, yScale, 1);
    if (Number.isFinite(Number(params.cornerBendAngle))
      && Math.abs(Number(params.cornerBendAngle)) > 1e-6) {
      bendFacadeCornerGeometry(geometry, Number(params.cornerBendAngle));
    }
    if (params.swapLegs === true) {
      // Swap the 10 mm and 30 mm legs in place: the short edge becomes 30 mm
      // and the long edge becomes 10 mm. The web, the overhang and the whole
      // profile stay exactly where they were.
      geometry.computeBoundingBox();
      const bounds = geometry.boundingBox;
      const depth = bounds.max.z - bounds.min.z;
      const shortEdge = bounds.min.y + 0.002;
      const longEdge = bounds.max.y - 0.002;
      const shortBottom = bounds.min.z + depth * (2 / 3);
      const legLimit = bounds.min.z + depth * 0.9;
      const position = geometry.attributes?.position;
      if (position) {
        for (let vertex = 0; vertex < position.count; vertex += 1) {
          const y = position.getY(vertex);
          const z = position.getZ(vertex);
          if (z >= legLimit) continue;
          if (y <= shortEdge) position.setZ(vertex, bounds.min.z);
          else if (y >= longEdge) position.setZ(vertex, shortBottom);
        }
        position.needsUpdate = true;
        geometry.computeVertexNormals();
      }
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const clippingPlanes = [];
    if (clipped) {
      clippingPlanes.push(new THREE.Plane().setFromNormalAndCoplanarPoint(
        axisX.clone().negate(),
        origin.clone().addScaledVector(axisX, rowLength),
      ));
    }
    if (rowCutPlanes.length) clippingPlanes.push(...rowCutPlanes);

    let sheetMaterial = material;
    let ownsMaterial = false;
    if (clippingPlanes.length) {
      sheetMaterial = material.clone();
      sheetMaterial.clippingPlanes = clippingPlanes;
      sheetMaterial.clipShadows = true;
      ownsMaterial = true;
    }

    const mesh = new THREE.Mesh(geometry, sheetMaterial);
    mesh.position.copy(origin).addScaledVector(axisX, leftOffset);
    mesh.quaternion.setFromRotationMatrix(basis);
    mesh.userData.ownsFacadeMaterial = ownsMaterial;

    const sheetData = {
      mesh: null,
      index,
      length: visibleWidth,
      bottomY: origin.y - rowHeight,
      visibleTop: origin.y,
      topLeft: origin.y,
      topRight: origin.y,
      visibleWidth,
      origin: origin.clone(),
      axisX: axisX.clone(),
      leftOffset,
      width: stretched ? rowLength : panelWidth,
    };
    mesh.userData.facadeSheet = sheetData;
    sheetData.mesh = mesh;
    group.add(mesh);
  }

  if (!group.children.length) {
    group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.userData?.ownsFacadeMaterial) object.material?.dispose?.();
    });
    group.userData.rowMaterial?.dispose?.();
    return null;
  }

  facadeGroup.add(group);
  return group;
}

function ensureFacadeBaseHandles() {
  if (facadeBaseHandles) return facadeBaseHandles;
  const makeArrow = () => {
    const arrow = createFacadeHandleArrow();
    facadeBaseHandleGroup.add(arrow);
    return arrow;
  };
  facadeBaseHandles = { start: makeArrow(), end: makeArrow() };
  return facadeBaseHandles;
}

function updateFacadeBaseHandle(rowIndex = state.facadeBaseHandleRow) {
  const handles = ensureFacadeBaseHandles();
  if (state.facadeEditMode !== 'resize' || state.facadeCutMode) {
    facadeBaseHandleGroup.visible = false;
    state.facadeBaseHoverSide = null;
    return false;
  }
  const index = Number.isInteger(rowIndex) ? rowIndex : -1;
  const row = state.facadeRows[index];
  if (!row || !facadeRowHasVisibleSheet(row) || row.params?.kind !== 'base') {
    facadeBaseHandleGroup.visible = false;
    state.facadeBaseHandleRow = null;
    state.facadeBaseHoverSide = null;
    return false;
  }

  const pieces = row.group.children
    .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
    .sort((a, b) => a.userData.facadeSheet.leftOffset - b.userData.facadeSheet.leftOffset);
  if (!pieces.length) {
    facadeBaseHandleGroup.visible = false;
    state.facadeBaseHandleRow = null;
    state.facadeBaseHoverSide = null;
    return false;
  }

  const first = pieces[0].userData.facadeSheet;
  const last = pieces[pieces.length - 1].userData.facadeSheet;
  const origin = new THREE.Vector3().fromArray(row.params.origin);
  const axisX = new THREE.Vector3().fromArray(row.params.axisX).normalize();
  const axisZ = new THREE.Vector3().fromArray(row.params.axisZ).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const arrowHalf = 0.12;

  handles.start.position.copy(origin)
    .addScaledVector(axisX, -arrowHalf)
    .addScaledVector(axisZ, 0.02);
  handles.start.position.y = first.bottomY + 0.07;
  handles.start.quaternion.setFromUnitVectors(up, axisX.clone().negate());

  handles.end.position.copy(origin)
    .addScaledVector(axisX, last.leftOffset + last.length + arrowHalf)
    .addScaledVector(axisZ, 0.02);
  handles.end.position.y = last.bottomY + 0.07;
  handles.end.quaternion.setFromUnitVectors(up, axisX);

  applyFacadeRowRotationToObject(row, handles.start);
  applyFacadeRowRotationToObject(row, handles.end);
  handles.start.userData.facadeBaseHandle = { rowIndex: index, side: 'start' };
  handles.end.userData.facadeBaseHandle = { rowIndex: index, side: 'end' };
  if (state.facadeBaseHandleRow !== index) state.facadeBaseHoverSide = null;
  state.facadeBaseHandleRow = index;
  facadeBaseHandleGroup.visible = true;
  return true;
}

function hideFacadeBaseHandles() {
  facadeBaseHandleGroup.visible = false;
  state.facadeBaseHandleRow = null;
  state.facadeBaseHoverSide = null;
}

function pickFacadeBaseHandle(clientX, clientY) {
  if (!facadeBaseHandleGroup.visible || !facadeBaseHandles) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x >= -1 && x <= 1 && y >= -1 && y <= 1) {
    facadeBaseHandleGroup.updateWorldMatrix(true, true);
    facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
    facadeRaycaster.near = 0;
    facadeRaycaster.far = 1e6;
    const hits = facadeRaycaster.intersectObjects(
      [facadeBaseHandles.start, facadeBaseHandles.end],
      true,
    );
    for (const hit of hits) {
      let node = hit.object;
      while (node && node.parent !== facadeBaseHandleGroup) node = node.parent;
      const data = node?.userData?.facadeBaseHandle;
      if (data && typeof data === 'object') return { side: data.side, distance: 0 };
    }
  }

  let best = null;
  for (const side of ['start', 'end']) {
    const handle = facadeBaseHandles[side];
    const point = handle.position.clone().project(camera);
    const screenX = rect.left + (point.x * 0.5 + 0.5) * rect.width;
    const screenY = rect.top + (-point.y * 0.5 + 0.5) * rect.height;
    const distance = Math.hypot(clientX - screenX, clientY - screenY);
    if (distance > 16) continue;
    if (!best || distance < best.distance) best = { side, distance };
  }
  return best;
}

let facadeWallHandles = null;

function ensureFacadeWallHandles() {
  if (facadeWallHandles) return facadeWallHandles;
  const makeArrow = () => {
    const arrow = createFacadeHandleArrow();
    facadeWallHandleGroup.add(arrow);
    return arrow;
  };
  facadeWallHandles = {
    start: makeArrow(),
    end: makeArrow(),
    normal: makeArrow(),
    top: makeArrow(),
    bottom: makeArrow(),
  };
  return facadeWallHandles;
}

function facadeWallRowFrame(row) {
  const params = row?.params;
  if (params?.manualWall !== true) return null;
  const origin = new THREE.Vector3().fromArray(params.origin || []);
  const axisX = new THREE.Vector3().fromArray(params.axisX || []);
  const axisZ = new THREE.Vector3().fromArray(params.axisZ || []);
  const length = Number(params.length);
  const height = Number(params.manualHeight);
  if (axisX.lengthSq() < 1e-8 || axisZ.lengthSq() < 1e-8) return null;
  if (!(length >= 0.5) || !(height >= 0.2)) return null;
  axisX.normalize();
  axisZ.normalize();
  const bottomAt = (t) => facadeBottomAt(
    params.bottomProfile,
    t,
    Number.isFinite(Number(params.bottomY)) ? Number(params.bottomY) : 0,
  );
  return { origin, axisX, axisZ, length, height, bottomAt };
}

function updateFacadeWallHandle(rowIndex = state.facadeWallHandleRow) {
  const handles = ensureFacadeWallHandles();
  if (state.facadeEditMode !== 'resize' || state.facadeCutMode) {
    facadeWallHandleGroup.visible = false;
    state.facadeWallHoverSide = null;
    return false;
  }
  const index = Number.isInteger(rowIndex) ? rowIndex : -1;
  const row = state.facadeRows[index];
  const frame = facadeRowHasVisibleSheet(row) ? facadeWallRowFrame(row) : null;
  if (!frame) {
    facadeWallHandleGroup.visible = false;
    state.facadeWallHandleRow = null;
    state.facadeWallHoverSide = null;
    return false;
  }

  const up = new THREE.Vector3(0, 1, 0);
  const arrowHalf = 0.12;
  const midT = frame.length / 2;
  const midBottom = frame.bottomAt(midT);
  const startY = frame.bottomAt(0) + frame.height / 2;
  const endY = frame.bottomAt(frame.length) + frame.height / 2;
  const midY = midBottom + frame.height / 2;

  handles.start.position.copy(frame.origin)
    .addScaledVector(frame.axisX, -arrowHalf)
    .addScaledVector(frame.axisZ, 0.02);
  handles.start.position.y = startY;
  handles.start.quaternion.setFromUnitVectors(up, frame.axisX.clone().negate());

  handles.end.position.copy(frame.origin)
    .addScaledVector(frame.axisX, frame.length + arrowHalf)
    .addScaledVector(frame.axisZ, 0.02);
  handles.end.position.y = endY;
  handles.end.quaternion.setFromUnitVectors(up, frame.axisX.clone());

  const normalPoint = frame.origin.clone()
    .addScaledVector(frame.axisX, midT)
    .addScaledVector(frame.axisZ, 0.02);
  normalPoint.y = midY;
  handles.normal.position.copy(normalPoint);
  handles.normal.quaternion.setFromUnitVectors(up, frame.axisZ.clone());

  const topPoint = frame.origin.clone().addScaledVector(frame.axisX, midT);
  topPoint.y = midBottom + frame.height + 0.06;
  handles.top.position.copy(topPoint);
  handles.top.quaternion.setFromUnitVectors(up, up.clone());
  const bottomPoint = frame.origin.clone().addScaledVector(frame.axisX, midT);
  bottomPoint.y = midBottom - 0.06;
  handles.bottom.position.copy(bottomPoint);
  handles.bottom.quaternion.setFromUnitVectors(up, up.clone().negate());

  for (const side of ['start', 'end', 'normal', 'top', 'bottom']) {
    applyFacadeRowRotationToObject(row, handles[side]);
    handles[side].userData.facadeWallHandle = { rowIndex: index, side };
  }
  if (state.facadeWallHandleRow !== index) state.facadeWallHoverSide = null;
  state.facadeWallHandleRow = index;
  facadeWallHandleGroup.visible = true;
  return true;
}

function hideFacadeWallHandles() {
  facadeWallHandleGroup.visible = false;
  state.facadeWallHandleRow = null;
  state.facadeWallHoverSide = null;
}

function pickFacadeWallHandle(clientX, clientY) {
  if (!facadeWallHandleGroup.visible || !facadeWallHandles) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x >= -1 && x <= 1 && y >= -1 && y <= 1) {
    facadeWallHandleGroup.updateWorldMatrix(true, true);
    facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
    facadeRaycaster.near = 0;
    facadeRaycaster.far = 1e6;
    const hits = facadeRaycaster.intersectObjects(
      Object.values(facadeWallHandles),
      true,
    );
    for (const hit of hits) {
      let node = hit.object;
      while (node && node.parent !== facadeWallHandleGroup) node = node.parent;
      const data = node?.userData?.facadeWallHandle;
      if (data && typeof data === 'object') return { side: data.side, distance: 0 };
    }
  }

  let best = null;
  for (const side of ['start', 'end', 'normal', 'top', 'bottom']) {
    const handle = facadeWallHandles[side];
    const point = handle.position.clone().project(camera);
    const screenX = rect.left + (point.x * 0.5 + 0.5) * rect.width;
    const screenY = rect.top + (-point.y * 0.5 + 0.5) * rect.height;
    const distance = Math.hypot(clientX - screenX, clientY - screenY);
    if (distance > 16) continue;
    if (!best || distance < best.distance) best = { side, distance };
  }
  return best;
}

function updateFacadeWallHover(clientX, clientY) {
  if (!facadeWallHandleGroup.visible || state.facadeWallDrag) return;
  const hit = pickFacadeWallHandle(clientX, clientY);
  state.facadeWallHoverSide = hit?.side || null;
}

function updateFacadeWallHandleAnimation(delta, time) {
  if (!facadeWallHandleGroup.visible || !facadeWallHandles) return;
  const dragSide = state.facadeWallDrag?.side || null;
  for (const side of ['start', 'end', 'normal', 'top', 'bottom']) {
    const handle = facadeWallHandles[side];
    const fill = handle.userData.fillMaterial;
    if (!fill) continue;
    const hovering = state.facadeWallHoverSide === side;
    const dragging = dragSide === side;
    let targetScale = hovering ? 1.16 : 1;
    if (dragging) targetScale = 1.28 + Math.sin(time * 10) * 0.06;
    const scale = THREE.MathUtils.damp(handle.scale.x, targetScale, 14, delta);
    handle.scale.setScalar(scale);
    const color = dragging
      ? FACADE_HANDLE_ARROW_COLORS.drag
      : hovering
        ? FACADE_HANDLE_ARROW_COLORS.hover
        : FACADE_HANDLE_ARROW_COLORS.idle;
    fill.color.lerp(color, 1 - Math.exp(-14 * delta));
    fill.emissiveIntensity = THREE.MathUtils.damp(
      fill.emissiveIntensity,
      dragging ? 0.9 : hovering ? 0.6 : 0.35,
      14,
      delta,
    );
  }
}

let facadeRoofHandles = null;

function ensureFacadeRoofHandles() {
  if (facadeRoofHandles) return facadeRoofHandles;
  const makeArrow = () => {
    const arrow = createFacadeHandleArrow();
    facadeRoofHandleGroup.add(arrow);
    return arrow;
  };
  facadeRoofHandles = {
    start: makeArrow(),
    end: makeArrow(),
    eave: makeArrow(),
    ridge: makeArrow(),
    normal: makeArrow(),
  };
  return facadeRoofHandles;
}

function facadeRoofRowFrame(row) {
  const params = row?.params;
  if (params?.manualRoof !== true) return null;
  const origin = new THREE.Vector3().fromArray(params.origin || []);
  const axisX = new THREE.Vector3().fromArray(params.axisX || []);
  const axisY = new THREE.Vector3().fromArray(params.axisY || []);
  const axisZ = new THREE.Vector3().fromArray(params.axisZ || []);
  const width = Number(params.width);
  const length = Number(params.length);
  if (axisX.lengthSq() < 1e-8 || axisY.lengthSq() < 1e-8 || axisZ.lengthSq() < 1e-8) {
    return null;
  }
  if (!(width >= 0.25) || !(length >= 0.25)) return null;
  return {
    origin,
    axisX: axisX.normalize(),
    axisY: axisY.normalize(),
    axisZ: axisZ.normalize(),
    width,
    length,
  };
}

function updateFacadeRoofHandle(rowIndex = state.facadeRoofHandleRow) {
  const handles = ensureFacadeRoofHandles();
  if (state.facadeEditMode !== 'resize' || state.facadeCutMode) {
    facadeRoofHandleGroup.visible = false;
    state.facadeRoofHoverSide = null;
    return false;
  }
  const index = Number.isInteger(rowIndex) ? rowIndex : -1;
  const row = state.facadeRows[index];
  const frame = facadeRowHasVisibleSheet(row) ? facadeRoofRowFrame(row) : null;
  if (!frame) {
    facadeRoofHandleGroup.visible = false;
    state.facadeRoofHandleRow = null;
    state.facadeRoofHoverSide = null;
    return false;
  }
  const up = new THREE.Vector3(0, 1, 0);
  const arrowHalf = 0.12;
  const mid = frame.origin.clone()
    .addScaledVector(frame.axisX, frame.width / 2)
    .addScaledVector(frame.axisY, frame.length / 2);

  handles.start.position.copy(frame.origin)
    .addScaledVector(frame.axisX, -arrowHalf);
  handles.start.quaternion.setFromUnitVectors(up, frame.axisX.clone().negate());
  handles.end.position.copy(frame.origin)
    .addScaledVector(frame.axisX, frame.width + arrowHalf);
  handles.end.quaternion.setFromUnitVectors(up, frame.axisX.clone());

  const midEave = frame.origin.clone().addScaledVector(frame.axisX, frame.width / 2);
  handles.eave.position.copy(midEave).addScaledVector(frame.axisY, -arrowHalf);
  handles.eave.quaternion.setFromUnitVectors(up, frame.axisY.clone().negate());
  handles.ridge.position.copy(midEave)
    .addScaledVector(frame.axisY, frame.length + arrowHalf);
  handles.ridge.quaternion.setFromUnitVectors(up, frame.axisY.clone());

  handles.normal.position.copy(mid).addScaledVector(frame.axisZ, 0.02);
  handles.normal.quaternion.setFromUnitVectors(up, frame.axisZ.clone());

  for (const side of ['start', 'end', 'eave', 'ridge', 'normal']) {
    applyFacadeRowRotationToObject(state.facadeRows[index], handles[side]);
    handles[side].userData.facadeRoofHandle = { rowIndex: index, side };
  }
  if (state.facadeRoofHandleRow !== index) state.facadeRoofHoverSide = null;
  state.facadeRoofHandleRow = index;
  facadeRoofHandleGroup.visible = true;
  return true;
}

function hideFacadeRoofHandles() {
  facadeRoofHandleGroup.visible = false;
  state.facadeRoofHandleRow = null;
  state.facadeRoofHoverSide = null;
}

function pickFacadeRoofHandle(clientX, clientY) {
  if (!facadeRoofHandleGroup.visible || !facadeRoofHandles) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  let best = null;
  for (const side of ['start', 'end', 'eave', 'ridge', 'normal']) {
    const handle = facadeRoofHandles[side];
    const point = handle.position.clone().project(camera);
    const screenX = rect.left + (point.x * 0.5 + 0.5) * rect.width;
    const screenY = rect.top + (-point.y * 0.5 + 0.5) * rect.height;
    const distance = Math.hypot(clientX - screenX, clientY - screenY);
    if (distance > 16) continue;
    if (!best || distance < best.distance) best = { side, distance };
  }
  return best;
}

function updateFacadeRoofHover(clientX, clientY) {
  if (!facadeRoofHandleGroup.visible || state.facadeRoofDrag) return;
  const hit = pickFacadeRoofHandle(clientX, clientY);
  state.facadeRoofHoverSide = hit?.side || null;
}

function updateFacadeRoofHandleAnimation(delta, time) {
  if (!facadeRoofHandleGroup.visible || !facadeRoofHandles) return;
  const dragSide = state.facadeRoofDrag?.side || null;
  for (const side of ['start', 'end', 'eave', 'ridge', 'normal']) {
    const handle = facadeRoofHandles[side];
    const fill = handle.userData.fillMaterial;
    if (!fill) continue;
    const hovering = state.facadeRoofHoverSide === side;
    const dragging = dragSide === side;
    let targetScale = hovering ? 1.16 : 1;
    if (dragging) targetScale = 1.28 + Math.sin(time * 10) * 0.06;
    const scale = THREE.MathUtils.damp(handle.scale.x, targetScale, 14, delta);
    handle.scale.setScalar(scale);
    const color = dragging
      ? FACADE_HANDLE_ARROW_COLORS.drag
      : hovering
        ? FACADE_HANDLE_ARROW_COLORS.hover
        : FACADE_HANDLE_ARROW_COLORS.idle;
    fill.color.lerp(color, 1 - Math.exp(-14 * delta));
    fill.emissiveIntensity = THREE.MathUtils.damp(
      fill.emissiveIntensity,
      dragging ? 0.9 : hovering ? 0.6 : 0.35,
      14,
      delta,
    );
  }
}

let facadeElevationHandles = null;

function ensureFacadeElevationHandles() {
  if (facadeElevationHandles) return facadeElevationHandles;
  const makeArrow = () => {
    const arrow = createFacadeHandleArrow();
    const fill = arrow.userData.fillMaterial;
    if (fill) {
      fill.color.set(0x67ffb0);
      fill.emissive.set(0x00552a);
      fill.emissiveIntensity = 0.35;
    }
    facadeElevationHandleGroup.add(arrow);
    return arrow;
  };
  facadeElevationHandles = { up: makeArrow(), down: makeArrow() };
  return facadeElevationHandles;
}

function updateFacadeElevationHandle(rowIndex = state.facadeElevationRow) {
  const handles = ensureFacadeElevationHandles();
  const index = Number.isInteger(rowIndex) ? rowIndex : -1;
  const row = state.facadeRows[index];
  if (!row || state.facadeEditMode !== 'move' || state.facadeCutMode) {
    facadeElevationHandleGroup.visible = false;
    state.facadeElevationRow = null;
    state.facadeElevationHoverSide = null;
    return false;
  }
  const box = facadeRowVisibleBox(row);
  if (box.isEmpty()) {
    facadeElevationHandleGroup.visible = false;
    return false;
  }
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const offset = Math.max(0.18, Math.min(0.7, size.y * 0.28 + 0.12));
  const up = new THREE.Vector3(0, 1, 0);
  handles.up.position.set(center.x, box.max.y + 0.15, center.z);
  handles.up.quaternion.setFromUnitVectors(up, up.clone());
  handles.down.position.set(center.x, box.min.y - 0.15, center.z);
  handles.down.quaternion.setFromUnitVectors(up, up.clone().negate());
  handles.up.userData.facadeElevationHandle = { rowIndex: index, side: 'up' };
  handles.down.userData.facadeElevationHandle = { rowIndex: index, side: 'down' };
  state.facadeElevationRow = index;
  facadeElevationHandleGroup.visible = true;
  return true;
}

function hideFacadeElevationHandles() {
  facadeElevationHandleGroup.visible = false;
  state.facadeElevationRow = null;
  state.facadeElevationHoverSide = null;
}

function pickFacadeElevationHandle(clientX, clientY) {
  if (!facadeElevationHandleGroup.visible || !facadeElevationHandles) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  let best = null;
  for (const side of ['up', 'down']) {
    const handle = facadeElevationHandles[side];
    const point = handle.position.clone().project(camera);
    const screenX = rect.left + (point.x * 0.5 + 0.5) * rect.width;
    const screenY = rect.top + (-point.y * 0.5 + 0.5) * rect.height;
    const distance = Math.hypot(clientX - screenX, clientY - screenY);
    if (distance > 16) continue;
    if (!best || distance < best.distance) best = { side, distance };
  }
  return best;
}

function updateFacadeElevationHover(clientX, clientY) {
  if (!facadeElevationHandleGroup.visible || state.facadeElevationDrag) return;
  const hit = pickFacadeElevationHandle(clientX, clientY);
  state.facadeElevationHoverSide = hit?.side || null;
}

function updateFacadeElevationHandleAnimation(delta, time) {
  if (!facadeElevationHandleGroup.visible || !facadeElevationHandles) return;
  const dragSide = state.facadeElevationDrag?.side || null;
  for (const side of ['up', 'down']) {
    const handle = facadeElevationHandles[side];
    const fill = handle.userData.fillMaterial;
    if (!fill) continue;
    const hovering = state.facadeElevationHoverSide === side;
    const dragging = dragSide === side;
    const targetScale = dragging
      ? 1.28 + Math.sin(time * 10) * 0.06
      : hovering
        ? 1.16
        : 1;
    const scale = THREE.MathUtils.damp(handle.scale.x, targetScale, 14, delta);
    handle.scale.setScalar(scale);
    fill.color.lerp(
      dragging ? new THREE.Color(0x9dffd0) : hovering ? new THREE.Color(0x86ffc4) : new THREE.Color(0x67ffb0),
      1 - Math.exp(-14 * delta),
    );
  }
}

function updateFacadeEditHandles() {
  if (!Number.isInteger(state.facadeEditRow)
    || !state.facadeRows[state.facadeEditRow]
    || !facadeRowHasVisibleSheet(state.facadeRows[state.facadeEditRow])) {
    hideFacadeElevationHandles();
    hideFacadeRotationHandles();
    if (state.facadeEditMode === 'move' || state.facadeEditMode === 'rotate' || state.facadeCutMode) {
      hideFacadeBaseHandles();
      hideFacadeBlendeHandles();
      hideFacadeWallHandles();
      hideFacadeRoofHandles();
    } else {
      updateFacadeBaseHandle();
      updateFacadeBlendeHandle();
      updateFacadeWallHandle();
      updateFacadeRoofHandle();
    }
    updateFacadeModePanel();
    return;
  }
  if (state.facadeCutMode) {
    facadeBaseHandleGroup.visible = false;
    facadeBlendeHandleGroup.visible = false;
    facadeWallHandleGroup.visible = false;
    facadeRoofHandleGroup.visible = false;
    hideFacadeElevationHandles();
    hideFacadeRotationHandles();
    updateFacadeModePanel();
    return;
  }
  if (state.facadeEditMode === 'rotate') {
    facadeBaseHandleGroup.visible = false;
    facadeBlendeHandleGroup.visible = false;
    facadeWallHandleGroup.visible = false;
    facadeRoofHandleGroup.visible = false;
    hideFacadeElevationHandles();
    updateFacadeRotationHandles(state.facadeEditRow);
  } else if (state.facadeEditMode === 'move') {
    hideFacadeRotationHandles();
    facadeBaseHandleGroup.visible = false;
    facadeBlendeHandleGroup.visible = false;
    facadeWallHandleGroup.visible = false;
    facadeRoofHandleGroup.visible = false;
    updateFacadeElevationHandle(state.facadeEditRow);
  } else {
    hideFacadeRotationHandles();
    hideFacadeElevationHandles();
    updateFacadeBaseHandle();
    updateFacadeBlendeHandle();
    updateFacadeWallHandle();
    updateFacadeRoofHandle();
  }
  updateFacadeModePanel();
}

function setFacadeEditMode(mode) {
  if (!['move', 'resize', 'rotate', 'cut'].includes(mode)) return;
  if (mode === 'cut') {
    const row = state.facadeRows[state.facadeEditRow];
    if (!row) return;
    startFacadeWallCut(state.facadeEditRow);
    return;
  }
  state.facadeEditMode = mode;
  updateFacadeEditHandles();
  rerenderFacadePanel();
}

function startFacadeElevationDrag(clientX, clientY) {
  const hit = pickFacadeElevationHandle(clientX, clientY);
  if (!hit) return false;
  const rowIndex = state.facadeElevationRow;
  const row = state.facadeRows[rowIndex];
  if (!row) return false;
  const box = facadeRowVisibleBox(row);
  if (box.isEmpty()) return false;
  const center = box.getCenter(new THREE.Vector3());
  const toCamera = camera.position.clone().sub(center);
  toCamera.y = 0;
  if (toCamera.lengthSq() < 1e-6) toCamera.set(0, 0, 1);
  toCamera.normalize();
  const rect = dom.canvas.getBoundingClientRect();
  const worldPerPixel = rect.height
    ? (2 * camera.position.distanceTo(center)
      * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / rect.height
    : 0.01;
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(toCamera, center);
  const startRay = facadePointerRay(clientX, clientY);
  const startPoint = startRay?.intersectPlane(plane, new THREE.Vector3()) || null;
  state.facadeElevationDrag = {
    rowIndex,
    side: hit.side,
    beforeParams: cloneFacadeParams(row.params),
    origin: new THREE.Vector3().fromArray(row.params.origin || []),
    center,
    planeNormal: toCamera,
    startPoint,
    startClientY: clientY,
    worldPerPixel: Number.isFinite(worldPerPixel) ? worldPerPixel : 0.01,
    lastUpdate: 0,
  };
  state.facadeElevationHoverSide = hit.side;
  return true;
}

function updateFacadeElevationDrag(clientX, clientY, force = false) {
  const drag = state.facadeElevationDrag;
  if (!drag) return;
  const now = performance.now();
  if (!force && now - drag.lastUpdate < 40) return;
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
    drag.planeNormal,
    drag.center,
  );
  const ray = facadePointerRay(clientX, clientY);
  const target = ray?.intersectPlane(plane, new THREE.Vector3());
  const referenceY = Number.isFinite(drag.startPoint?.y) ? drag.startPoint.y : drag.origin.y;
  let deltaY = target ? target.y - referenceY : null;
  if (deltaY === null || !Number.isFinite(deltaY)) {
    deltaY = (drag.startClientY - clientY) * drag.worldPerPixel;
  }
  if (!Number.isFinite(deltaY) || Math.abs(deltaY) < 1e-5) return;
  drag.lastUpdate = now;
  replaceFacadeAnyRow(
    drag.rowIndex,
    shiftFacadeRowParams(drag.beforeParams, new THREE.Vector3(0, deltaY, 0)),
  );
  updateFacadeElevationHandle(drag.rowIndex);
}

function finishFacadeElevationDrag() {
  const drag = state.facadeElevationDrag;
  if (!drag) return;
  state.facadeElevationDrag = null;
  state.facadeElevationHoverSide = null;
  const row = state.facadeRows[drag.rowIndex];
  if (!row) return;
  const before = cloneFacadeParams(drag.beforeParams);
  const finalParams = cloneFacadeParams(row.params);
  const deltaY = Number(finalParams.origin[1]) - Number(before.origin[1]);
  const unchanged = Math.abs(deltaY) < 0.002
    && JSON.stringify(finalParams.bottomProfile) === JSON.stringify(before.bottomProfile);
  if (unchanged) {
    updateFacadeElevationHandle(drag.rowIndex);
    return;
  }
  const historyEntry = recordFacadeDragHistory(drag.rowIndex, before, finalParams);
  openFacadeChangeAdjust({
    rowIndex: drag.rowIndex,
    beforeParams: before,
    value: deltaY * 1000,
    apply: (deltaMm) => {
      replaceFacadeAnyRow(
        drag.rowIndex,
        shiftFacadeRowParams(before, new THREE.Vector3(0, deltaMm / 1000, 0)),
      );
    },
    labelKey: 'facadeAdjustMove',
    unitKey: 'facadeOffsetUnit',
    metaLabelKey: 'facadeAdjustPositionY',
    metaUnitKey: 'facadeOffsetUnit',
    metaValue: (currentRow) => String(Math.round(facadeRowFrame(currentRow).origin.y * 1000)),
    historyEntry,
  });
  updateFacadeElevationHandle(drag.rowIndex);
}

function cancelFacadeElevationDrag(restore = true) {
  const drag = state.facadeElevationDrag;
  if (!drag) return;
  state.facadeElevationDrag = null;
  state.facadeElevationHoverSide = null;
  if (restore && drag.beforeParams) {
    replaceFacadeAnyRow(drag.rowIndex, drag.beforeParams);
  }
  updateFacadeElevationHandle(drag.rowIndex);
}

function facadeWallCount(length, width, effectiveWidth) {
  return Math.max(1, Math.min(200, Math.ceil((length - width) / effectiveWidth) + 1));
}

function replaceFacadeWallRow(rowIndex, params) {
  const row = state.facadeRows[rowIndex];
  if (!row || params?.manualWall !== true) return null;
  return replaceFacadeAnyRow(rowIndex, params);
}

function setFacadeWallGeometry(rowIndex, {
  origin = null,
  length = null,
  startY = null,
  endY = null,
  normalOffset = null,
  height = null,
  bottomShift = null,
} = {}) {
  const row = state.facadeRows[rowIndex];
  if (!row || row.params?.manualWall !== true) return null;
  const params = cloneFacadeParams(row.params);
  const axisZ = new THREE.Vector3().fromArray(params.axisZ).normalize();
  const nextOrigin = origin
    ? (origin.isVector3 ? origin.clone() : new THREE.Vector3().fromArray(origin))
    : new THREE.Vector3().fromArray(params.origin);
  if (normalOffset !== null && Number.isFinite(Number(normalOffset))) {
    nextOrigin.addScaledVector(axisZ, Number(normalOffset));
  }
  if (length !== null && Number.isFinite(Number(length))) {
    params.length = Number(length);
  }
  if (height !== null && Number.isFinite(Number(height))) {
    params.manualHeight = THREE.MathUtils.clamp(Number(height), 0.2, 20);
  }
  if (bottomShift !== null && Number.isFinite(Number(bottomShift))) {
    const currentHeight = THREE.MathUtils.clamp(Number(params.manualHeight) || 0.2, 0.2, 20);
    const shift = THREE.MathUtils.clamp(Number(bottomShift), -20, currentHeight - 0.2);
    params.manualHeight = currentHeight - shift;
    if (Array.isArray(params.bottomProfile)) {
      params.bottomProfile = params.bottomProfile.map((point) => ({
        ...point,
        y: point.y + shift,
      }));
    }
  }
  if (startY !== null && Number.isFinite(Number(startY))) {
    const endValue = endY !== null && Number.isFinite(Number(endY))
      ? Number(endY)
      : facadeBottomAt(params.bottomProfile, params.length, params.bottomY);
    params.bottomProfile = [
      { t: 0, y: Number(startY) },
      { t: params.length, y: endValue },
    ];
  }
  const width = Number(params.width) || 1.0839;
  const effectiveWidth = Number(params.effectiveWidth) || 1.035;
  params.count = facadeWallCount(params.length, width, effectiveWidth);
  const minY = params.bottomProfile?.length
    ? Math.min(...params.bottomProfile.map((point) => point.y))
    : Number(params.bottomY) || 0;
  params.bottomY = minY;
  nextOrigin.y = minY;
  params.origin = nextOrigin.toArray();
  return replaceFacadeWallRow(rowIndex, params);
}

function replaceFacadeRoofRow(rowIndex, params) {
  const row = state.facadeRows[rowIndex];
  if (!row || params?.manualRoof !== true) return null;
  return replaceFacadeAnyRow(rowIndex, params);
}

function setFacadeRoofGeometry(rowIndex, {
  origin = null,
  width = null,
  length = null,
  normalOffset = null,
} = {}) {
  const row = state.facadeRows[rowIndex];
  if (!row || row.params?.manualRoof !== true) return null;
  const params = cloneFacadeParams(row.params);
  const axisZ = new THREE.Vector3().fromArray(params.axisZ).normalize();
  const nextOrigin = origin
    ? (origin.isVector3 ? origin.clone() : new THREE.Vector3().fromArray(origin))
    : new THREE.Vector3().fromArray(params.origin);
  if (normalOffset !== null && Number.isFinite(Number(normalOffset))) {
    const offset = Number(normalOffset);
    nextOrigin.addScaledVector(axisZ, offset);
    params.manualOffset = THREE.MathUtils.clamp(
      (Number(params.manualOffset) || 0) + offset,
      -2,
      2,
    );
  }
  if (width !== null && Number.isFinite(Number(width))) {
    params.width = THREE.MathUtils.clamp(Number(width), 0.25, FACADE_MAX_ROW_SIZE);
  }
  if (length !== null && Number.isFinite(Number(length))) {
    params.length = THREE.MathUtils.clamp(Number(length), 0.25, FACADE_MAX_ROW_SIZE);
  }
  params.origin = nextOrigin.toArray();
  params.bottomY = nextOrigin.y;
  return replaceFacadeRoofRow(rowIndex, params);
}

function startFacadeRoofDrag(clientX, clientY) {
  const hit = pickFacadeRoofHandle(clientX, clientY);
  if (!hit) return false;
  const rowIndex = state.facadeRoofHandleRow;
  const row = state.facadeRows[rowIndex];
  const frame = facadeRoofRowFrame(row);
  if (!frame) return false;
  const rect = dom.canvas.getBoundingClientRect();
  const worldPerPixel = rect.height
    ? (2 * camera.position.distanceTo(frame.origin)
      * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / rect.height
    : 0;
  state.facadeRoofDrag = {
    rowIndex,
    side: hit.side,
    beforeParams: cloneFacadeParams(row.params),
    origin: frame.origin.clone(),
    axisX: frame.axisX.clone(),
    axisY: frame.axisY.clone(),
    axisZ: frame.axisZ.clone(),
    width: frame.width,
    length: frame.length,
    startClientY: clientY,
    worldPerPixel: Number.isFinite(worldPerPixel) ? worldPerPixel : 0.01,
    lastUpdate: 0,
  };
  state.facadeRoofHoverSide = hit.side;
  return true;
}

function updateFacadeRoofDrag(clientX, clientY, force = false) {
  const drag = state.facadeRoofDrag;
  if (!drag) return;
  const row = state.facadeRows[drag.rowIndex];
  if (!row || row.params?.manualRoof !== true) return;
  const now = performance.now();
  if (!force && now - drag.lastUpdate < 40) return;

  const snap = pickFacadeBaseSnap(clientX, clientY);
  const baseRay = facadeRowBaseRay(row, clientX, clientY);
  const snapBase = snap ? facadeRowBasePoint(row, snap.point) : null;
  if (snap) {
    positionRulerCursor(snap.point);
    rulerCursor.material = snap.kind === 'vertex'
      ? rulerVertexCursorMaterial
      : rulerEdgeCursorMaterial;
    rulerCursor.visible = true;
  } else {
    rulerCursor.visible = false;
  }

  if (drag.side === 'normal') {
    let offset = snapBase
      ? (snapBase.x - drag.origin.x) * drag.axisZ.x
        + (snapBase.y - drag.origin.y) * drag.axisZ.y
        + (snapBase.z - drag.origin.z) * drag.axisZ.z
      : facadeAxisPointerOffset(clientX, clientY, drag.origin, drag.axisZ, baseRay);
    if (offset === null || !Number.isFinite(offset)) {
      offset = (drag.startClientY - clientY) * drag.worldPerPixel;
    }
    const clamped = THREE.MathUtils.clamp(offset, -2, 2);
    if (Math.abs(clamped) < 1e-4) return;
    drag.lastUpdate = now;
    setFacadeRoofGeometry(drag.rowIndex, { normalOffset: clamped });
    drag.origin.addScaledVector(drag.axisZ, clamped);
    return;
  }

  let target = snapBase || null;
  if (!target) {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(drag.axisZ, drag.origin);
    target = baseRay?.intersectPlane(plane, new THREE.Vector3());
  }
  if (!target) return;
  drag.lastUpdate = now;

  if (drag.side === 'start' || drag.side === 'end') {
    const t = (target.x - drag.origin.x) * drag.axisX.x
      + (target.z - drag.origin.z) * drag.axisX.z;
    if (drag.side === 'end') {
      setFacadeRoofGeometry(drag.rowIndex, { width: t });
    } else {
      const endT = drag.width;
      const startT = THREE.MathUtils.clamp(t, endT - FACADE_MAX_ROW_SIZE, endT - 0.25);
      const nextOrigin = drag.origin.clone().addScaledVector(drag.axisX, startT);
      setFacadeRoofGeometry(drag.rowIndex, {
        origin: nextOrigin,
        width: endT - startT,
      });
      drag.origin.copy(nextOrigin);
      drag.width = endT - startT;
    }
    return;
  }

  const t = (target.x - drag.origin.x) * drag.axisY.x
    + (target.y - drag.origin.y) * drag.axisY.y
    + (target.z - drag.origin.z) * drag.axisY.z;
  if (drag.side === 'ridge') {
    setFacadeRoofGeometry(drag.rowIndex, { length: t });
  } else if (drag.side === 'eave') {
    const shift = THREE.MathUtils.clamp(t, -FACADE_MAX_ROW_SIZE, drag.length - 0.25);
    const nextOrigin = drag.origin.clone().addScaledVector(drag.axisY, shift);
    setFacadeRoofGeometry(drag.rowIndex, {
      origin: nextOrigin,
      length: drag.length - shift,
    });
    drag.origin.copy(nextOrigin);
    drag.length -= shift;
  }
}

function finishFacadeRoofDrag() {
  const drag = state.facadeRoofDrag;
  if (!drag) return;
  state.facadeRoofDrag = null;
  state.facadeRoofHoverSide = null;
  rulerCursor.visible = false;
  const row = state.facadeRows[drag.rowIndex];
  if (!row || row.params?.manualRoof !== true) return;
  const finalParams = cloneFacadeParams(row.params);
  const before = cloneFacadeParams(drag.beforeParams);
  const unchanged = Math.abs(finalParams.width - before.width) < 0.002
    && Math.abs(finalParams.length - before.length) < 0.002
    && Math.abs(finalParams.manualOffset - before.manualOffset) < 0.002
    && JSON.stringify(finalParams.origin) === JSON.stringify(before.origin);
  if (unchanged) {
    updateFacadeRoofHandle(drag.rowIndex);
    return;
  }
  const historyEntry = recordFacadeDragHistory(drag.rowIndex, before, finalParams);
  const side = drag.side;
  const beforeOrigin = new THREE.Vector3().fromArray(before.origin || []);
  const axisZ = new THREE.Vector3().fromArray(before.axisZ || [0, 0, 1]).normalize();
  const finalOrigin = new THREE.Vector3().fromArray(finalParams.origin || []);
  const offsetMeta = (currentRow) => String(Math.round(
    new THREE.Vector3().fromArray(currentRow.params.origin || [])
      .sub(beforeOrigin)
      .dot(axisZ) * 1000,
  ));
  let value;
  if (side === 'start' || side === 'end') {
    value = (finalParams.width - before.width) * 1000;
  } else if (side === 'eave' || side === 'ridge') {
    value = (finalParams.length - before.length) * 1000;
  } else {
    value = finalOrigin.clone().sub(beforeOrigin).dot(axisZ) * 1000;
  }
  const options = {
    rowIndex: drag.rowIndex,
    beforeParams: before,
    value,
    apply: (deltaMm) => {
      replaceFacadeAnyRow(
        drag.rowIndex,
        facadeRoofAdjustedParams(before, side, deltaMm / 1000),
      );
    },
    unitKey: 'facadeOffsetUnit',
    historyEntry,
  };
  if (side === 'start' || side === 'end') {
    Object.assign(options, {
      labelKey: 'facadeAdjustWidth',
      metaLabelKey: 'facadeAdjustWidthRow',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round((currentRow.params.width || 0) * 1000)),
    });
  } else if (side === 'eave' || side === 'ridge') {
    Object.assign(options, {
      labelKey: 'facadeBaseAdjustDelta',
      metaLabelKey: 'facadeBaseAdjustLength',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round((currentRow.params.length || 0) * 1000)),
    });
  } else {
    Object.assign(options, {
      labelKey: 'facadeAdjustOffset',
      metaLabelKey: 'facadeAdjustOffset',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: offsetMeta,
    });
  }
  openFacadeChangeAdjust(options);
  updateFacadeRoofHandle(drag.rowIndex);
}

function cancelFacadeRoofDrag(restore = true) {
  const drag = state.facadeRoofDrag;
  if (!drag) return;
  state.facadeRoofDrag = null;
  state.facadeRoofHoverSide = null;
  rulerCursor.visible = false;
  if (restore && drag.beforeParams) {
    replaceFacadeRoofRow(drag.rowIndex, drag.beforeParams);
  }
  updateFacadeRoofHandle(drag.rowIndex);
}

function facadeAxisPointerOffset(clientX, clientY, point, axis, rayOverride = null) {
  const ray = rayOverride || facadePointerRay(clientX, clientY);
  if (!ray) return null;
  const direction = ray.direction.clone().normalize();
  const unitAxis = axis.clone().normalize();
  const w0 = ray.origin.clone().sub(point);
  const b = direction.dot(unitAxis);
  const d = direction.dot(w0);
  const e = unitAxis.dot(w0);
  const denominator = 1 - b * b;
  if (Math.abs(denominator) < 0.08) return null;
  return (e - b * d) / denominator;
}

function startFacadeWallDrag(clientX, clientY) {
  const hit = pickFacadeWallHandle(clientX, clientY);
  if (!hit) return false;
  const rowIndex = state.facadeWallHandleRow;
  const row = state.facadeRows[rowIndex];
  const frame = facadeWallRowFrame(row);
  if (!frame) return false;
  const distance = camera.position.distanceTo(frame.origin);
  const worldPerPixel = (2 * Math.max(distance, 1e-6)
    * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
    / Math.max(window.innerHeight, 1);
  state.facadeWallDrag = {
    rowIndex,
    side: hit.side,
    beforeParams: cloneFacadeParams(row.params),
    origin: frame.origin.clone(),
    axisX: frame.axisX.clone(),
    axisZ: frame.axisZ.clone(),
    length: frame.length,
    startY: frame.bottomAt(0),
    endY: frame.bottomAt(frame.length),
    startClientY: clientY,
    worldPerPixel,
    lastUpdate: 0,
  };
  state.facadeWallHoverSide = hit.side;
  return true;
}

function updateFacadeWallDrag(clientX, clientY, force = false) {
  const drag = state.facadeWallDrag;
  if (!drag) return;
  const row = state.facadeRows[drag.rowIndex];
  if (!row || row.params?.manualWall !== true) return;

  const normalSide = drag.side === 'normal';
  const snap = pickFacadeBaseSnap(clientX, clientY);
  const baseRay = facadeRowBaseRay(row, clientX, clientY);
  const snapBase = snap ? facadeRowBasePoint(row, snap.point) : null;
  let target = null;
  if (snap) {
    target = snapBase;
    positionRulerCursor(snap.point);
    rulerCursor.material = snap.kind === 'vertex'
      ? rulerVertexCursorMaterial
      : rulerEdgeCursorMaterial;
  } else if (!normalSide) {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(drag.axisZ, drag.origin);
    target = baseRay?.intersectPlane(plane, new THREE.Vector3());
    if (!target) return;
    rulerCursor.visible = false;
  }

  const now = performance.now();
  if (!force && now - drag.lastUpdate < 40) return;

  if (normalSide) {
    let offset = snapBase
      ? (snapBase.x - drag.origin.x) * drag.axisZ.x
        + (snapBase.z - drag.origin.z) * drag.axisZ.z
      : facadeAxisPointerOffset(clientX, clientY, drag.origin, drag.axisZ, baseRay);
    if (offset === null || !Number.isFinite(offset)) {
      offset = (drag.startClientY - clientY) * drag.worldPerPixel;
    }
    const clamped = THREE.MathUtils.clamp(offset, -5, 5);
    if (Math.abs(clamped) < 1e-4) return;
    drag.lastUpdate = now;
    setFacadeWallGeometry(drag.rowIndex, { normalOffset: clamped });
    drag.origin.addScaledVector(drag.axisZ, clamped);
    return;
  }

  if (!target) return;

  if (drag.side === 'top' || drag.side === 'bottom') {
    const bottomMid = facadeBottomAt(
      row.params.bottomProfile,
      drag.length / 2,
      Number(row.params.bottomY) || 0,
    );
    drag.lastUpdate = now;
    if (drag.side === 'top') {
      setFacadeWallGeometry(drag.rowIndex, {
        height: target.y - bottomMid,
      });
    } else {
      setFacadeWallGeometry(drag.rowIndex, {
        bottomShift: target.y - bottomMid,
      });
    }
    return;
  }

  const rawT = (target.x - drag.origin.x) * drag.axisX.x
    + (target.z - drag.origin.z) * drag.axisX.z;
  if (!Number.isFinite(rawT)) return;
  const slope = (drag.endY - drag.startY) / Math.max(drag.length, 1e-6);
  let nextLength = drag.length;
  let nextStartY = drag.startY;
  let nextEndY = drag.endY;
  let nextOrigin = drag.origin.clone();

  if (drag.side === 'start') {
    const newT = THREE.MathUtils.clamp(rawT, -200, drag.length - 0.5);
    nextLength = drag.length - newT;
    nextStartY = drag.startY + slope * newT;
    nextEndY = drag.endY;
    nextOrigin.addScaledVector(drag.axisX, newT);
  } else {
    nextLength = THREE.MathUtils.clamp(rawT, 0.5, 200);
    nextStartY = drag.startY;
    nextEndY = drag.startY + slope * nextLength;
  }

  if (Math.abs(nextLength - row.params.length) < 0.002
    && Math.abs(nextStartY - (row.params.bottomProfile?.[0]?.y ?? nextStartY)) < 0.002
    && Math.abs(nextEndY
      - (row.params.bottomProfile?.[row.params.bottomProfile.length - 1]?.y ?? nextEndY)) < 0.002) {
    return;
  }
  drag.lastUpdate = now;
  setFacadeWallGeometry(drag.rowIndex, {
    origin: nextOrigin,
    length: nextLength,
    startY: nextStartY,
    endY: nextEndY,
  });
}

function finishFacadeWallDrag() {
  const drag = state.facadeWallDrag;
  if (!drag) return;
  state.facadeWallDrag = null;
  state.facadeWallHoverSide = null;
  rulerCursor.visible = false;
  const row = state.facadeRows[drag.rowIndex];
  if (!row || row.params?.manualWall !== true) return;
  const finalParams = cloneFacadeParams(row.params);
  const before = cloneFacadeParams(drag.beforeParams);
  const unchanged = Math.abs(finalParams.length - before.length) < 0.002
    && Math.abs(finalParams.manualHeight - before.manualHeight) < 0.002
    && JSON.stringify(finalParams.origin) === JSON.stringify(before.origin)
    && JSON.stringify(finalParams.bottomProfile) === JSON.stringify(before.bottomProfile);
  if (unchanged) {
    updateFacadeWallHandle(drag.rowIndex);
    return;
  }
  const historyEntry = recordFacadeDragHistory(drag.rowIndex, before, finalParams);
  const side = drag.side;
  const beforeOrigin = new THREE.Vector3().fromArray(before.origin || []);
  const axisZ = new THREE.Vector3().fromArray(before.axisZ || [0, 0, 1]).normalize();
  const finalOrigin = new THREE.Vector3().fromArray(finalParams.origin || []);
  const isLength = side === 'start' || side === 'end';
  const isHeight = side === 'top' || side === 'bottom';
  let value;
  if (isLength) {
    value = (finalParams.length - before.length) * 1000;
  } else if (isHeight) {
    value = (Number(finalParams.manualHeight) - Number(before.manualHeight)) * 1000;
  } else {
    value = finalOrigin.clone().sub(beforeOrigin).dot(axisZ) * 1000;
  }
  const options = {
    rowIndex: drag.rowIndex,
    beforeParams: before,
    value,
    apply: (deltaMm) => {
      replaceFacadeAnyRow(
        drag.rowIndex,
        facadeWallAdjustedParams(before, side, deltaMm / 1000),
      );
    },
    unitKey: 'facadeOffsetUnit',
    historyEntry,
  };
  if (isLength) {
    Object.assign(options, {
      labelKey: 'facadeBaseAdjustDelta',
      metaLabelKey: 'facadeBaseAdjustLength',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round((currentRow.params.length || 0) * 1000)),
    });
  } else if (isHeight) {
    Object.assign(options, {
      labelKey: 'facadeAdjustHeight',
      metaLabelKey: 'facadeAdjustHeightRow',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round((currentRow.params.manualHeight || 0) * 1000)),
    });
  } else {
    Object.assign(options, {
      labelKey: 'facadeAdjustOffset',
      metaLabelKey: 'facadeAdjustOffset',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round(
        new THREE.Vector3().fromArray(currentRow.params.origin || [])
          .sub(beforeOrigin)
          .dot(axisZ) * 1000,
      )),
    });
  }
  openFacadeChangeAdjust(options);
  updateFacadeWallHandle(drag.rowIndex);
}

function cancelFacadeWallDrag(restore = true) {
  const drag = state.facadeWallDrag;
  if (!drag) return;
  state.facadeWallDrag = null;
  state.facadeWallHoverSide = null;
  rulerCursor.visible = false;
  if (restore && drag.beforeParams) {
    replaceFacadeWallRow(drag.rowIndex, drag.beforeParams);
  }
  updateFacadeWallHandle(drag.rowIndex);
}

function cloneFacadeParams(params) {
  return JSON.parse(JSON.stringify(params));
}

const FACADE_HANDLE_ARROW_COLORS = {
  idle: new THREE.Color(0xff9a2f),
  hover: new THREE.Color(0xffb347),
  drag: new THREE.Color(0xffd166),
};

let facadeBlendeHandles = null;

function createFacadeHandleArrow() {
  const group = new THREE.Group();
  group.userData.facadeBlendeHandle = true;

  const fillMaterial = new THREE.MeshStandardMaterial({
    color: FACADE_HANDLE_ARROW_COLORS.idle.clone(),
    emissive: new THREE.Color(0x8a2f00),
    emissiveIntensity: 0.35,
    metalness: 0.15,
    roughness: 0.38,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const outlineMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const shaftGeometry = new THREE.CylinderGeometry(0.032, 0.032, 0.15, 10);
  const headGeometry = new THREE.ConeGeometry(0.072, 0.095, 12);
  const parts = [
    { geometry: shaftGeometry, y: -0.045 },
    { geometry: headGeometry, y: 0.0775 },
  ];

  for (const part of parts) {
    const outline = new THREE.Mesh(part.geometry, outlineMaterial);
    outline.position.y = part.y;
    outline.scale.set(1.35, 1.12, 1.35);
    outline.renderOrder = 1005;
    outline.frustumCulled = false;
    group.add(outline);

    const fill = new THREE.Mesh(part.geometry, fillMaterial);
    fill.position.y = part.y;
    fill.renderOrder = 1006;
    fill.frustumCulled = false;
    group.add(fill);
  }

  group.userData.fillMaterial = fillMaterial;
  group.userData.outlineMaterial = outlineMaterial;
  return group;
}

function ensureFacadeBlendeHandles() {
  if (facadeBlendeHandles) return facadeBlendeHandles;
  const makeArrow = (flip) => {
    const arrow = createFacadeHandleArrow();
    if (flip) arrow.rotation.z = Math.PI;
    facadeBlendeHandleGroup.add(arrow);
    return arrow;
  };
  facadeBlendeHandles = {
    top: makeArrow(false),
    bottom: makeArrow(true),
    start: makeArrow(false),
    end: makeArrow(false),
  };
  return facadeBlendeHandles;
}

function updateFacadeBlendeHandleAnimation(delta, time) {
  if (!facadeBlendeHandleGroup.visible || !facadeBlendeHandles) return;
  const dragSide = state.facadeBlendeDrag?.side || null;
  for (const side of ['top', 'bottom', 'start', 'end']) {
    const handle = facadeBlendeHandles[side];
    const fill = handle.userData.fillMaterial;
    if (!fill) continue;

    const hovering = state.facadeBlendeHoverSide === side;
    const dragging = dragSide === side;
    let targetScale = hovering ? 1.16 : 1;
    if (dragging) targetScale = 1.28 + Math.sin(time * 10) * 0.06;

    const scale = THREE.MathUtils.damp(handle.scale.x, targetScale, 14, delta);
    handle.scale.setScalar(scale);

    const color = dragging
      ? FACADE_HANDLE_ARROW_COLORS.drag
      : hovering
        ? FACADE_HANDLE_ARROW_COLORS.hover
        : FACADE_HANDLE_ARROW_COLORS.idle;
    fill.color.lerp(color, 1 - Math.exp(-14 * delta));
    fill.emissiveIntensity = THREE.MathUtils.damp(
      fill.emissiveIntensity,
      dragging ? 0.9 : hovering ? 0.6 : 0.35,
      14,
      delta,
    );
  }
}

function updateFacadeBlendeHover(clientX, clientY) {
  if (!facadeBlendeHandleGroup.visible) {
    state.facadeBlendeHoverSide = null;
    return;
  }
  if (state.facadeBlendeDrag) {
    state.facadeBlendeHoverSide = state.facadeBlendeDrag.side;
    return;
  }
  const hit = pickFacadeBlendeHandle(clientX, clientY);
  state.facadeBlendeHoverSide = hit?.side || null;
}

function updateFacadeBaseHandleAnimation(delta, time) {
  if (!facadeBaseHandleGroup.visible || !facadeBaseHandles) return;
  const dragSide = state.facadeBaseDrag?.side || null;
  for (const side of ['start', 'end']) {
    const handle = facadeBaseHandles[side];
    const fill = handle.userData.fillMaterial;
    if (!fill) continue;

    const hovering = state.facadeBaseHoverSide === side;
    const dragging = dragSide === side;
    let targetScale = hovering ? 1.16 : 1;
    if (dragging) targetScale = 1.28 + Math.sin(time * 10) * 0.06;

    const scale = THREE.MathUtils.damp(handle.scale.x, targetScale, 14, delta);
    handle.scale.setScalar(scale);

    const color = dragging
      ? FACADE_HANDLE_ARROW_COLORS.drag
      : hovering
        ? FACADE_HANDLE_ARROW_COLORS.hover
        : FACADE_HANDLE_ARROW_COLORS.idle;
    fill.color.lerp(color, 1 - Math.exp(-14 * delta));
    fill.emissiveIntensity = THREE.MathUtils.damp(
      fill.emissiveIntensity,
      dragging ? 0.9 : hovering ? 0.6 : 0.35,
      14,
      delta,
    );
  }
}

function updateFacadeBaseHover(clientX, clientY) {
  if (!facadeBaseHandleGroup.visible) {
    state.facadeBaseHoverSide = null;
    return;
  }
  if (state.facadeBaseDrag) {
    state.facadeBaseHoverSide = state.facadeBaseDrag.side;
    return;
  }
  const hit = pickFacadeBaseHandle(clientX, clientY);
  state.facadeBaseHoverSide = hit?.side || null;
}

function updateFacadeBlendeHandle(rowIndex = state.facadeBlendeHandleRow) {
  const handles = ensureFacadeBlendeHandles();
  if (state.facadeEditMode !== 'resize' || state.facadeCutMode) {
    facadeBlendeHandleGroup.visible = false;
    state.facadeBlendeHoverSide = null;
    return false;
  }
  const index = Number.isInteger(rowIndex) ? rowIndex : -1;
  const row = state.facadeRows[index];
  if (!row || !facadeRowHasVisibleSheet(row) || row.params?.kind !== 'blende' || row.params?.strip) {
    facadeBlendeHandleGroup.visible = false;
    state.facadeBlendeHandleRow = null;
    state.facadeBlendeHoverSide = null;
    return false;
  }

  const origin = new THREE.Vector3().fromArray(row.params.origin);
  const axisX = new THREE.Vector3().fromArray(row.params.axisX).normalize();
  const axisZ = new THREE.Vector3().fromArray(row.params.axisZ).normalize();
  const bottomY = Number(row.params.bottomY);
  const rowHeight = Number(row.params.rowHeight);
  const length = Number(row.params.length);
  if (!Number.isFinite(bottomY) || !(rowHeight >= 0.05) || !(length >= 0.05)) {
    facadeBlendeHandleGroup.visible = false;
    state.facadeBlendeHandleRow = null;
    state.facadeBlendeHoverSide = null;
    return false;
  }

  const middle = origin.clone()
    .addScaledVector(axisX, length / 2)
    .addScaledVector(axisZ, 0.02);
  const gap = 0.12;
  const up = new THREE.Vector3(0, 1, 0);
  const middleY = bottomY + rowHeight / 2;

  handles.top.position.copy(middle);
  handles.top.position.y = bottomY + rowHeight + gap;

  handles.bottom.position.copy(middle);
  handles.bottom.position.y = bottomY - gap;

  handles.start.position.copy(origin)
    .addScaledVector(axisX, -gap)
    .addScaledVector(axisZ, 0.02);
  handles.start.position.y = middleY;
  handles.start.quaternion.setFromUnitVectors(up, axisX.clone().negate());

  handles.end.position.copy(origin)
    .addScaledVector(axisX, length + gap)
    .addScaledVector(axisZ, 0.02);
  handles.end.position.y = middleY;
  handles.end.quaternion.setFromUnitVectors(up, axisX.clone());

  for (const side of ['top', 'bottom', 'start', 'end']) {
    applyFacadeRowRotationToObject(row, handles[side]);
    handles[side].userData.facadeBlendeHandle = { rowIndex: index, side };
  }
  if (state.facadeBlendeHandleRow !== index) state.facadeBlendeHoverSide = null;
  state.facadeBlendeHandleRow = index;
  facadeBlendeHandleGroup.visible = true;
  return true;
}

function hideFacadeBlendeHandles() {
  facadeBlendeHandleGroup.visible = false;
  state.facadeBlendeHandleRow = null;
  state.facadeBlendeHoverSide = null;
}

function pickFacadeBlendeHandle(clientX, clientY) {
  if (!facadeBlendeHandleGroup.visible || !facadeBlendeHandles) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x >= -1 && x <= 1 && y >= -1 && y <= 1) {
    facadeBlendeHandleGroup.updateWorldMatrix(true, true);
    facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
    facadeRaycaster.near = 0;
    facadeRaycaster.far = 1e6;
    const hits = facadeRaycaster.intersectObjects(
      [facadeBlendeHandles.top, facadeBlendeHandles.bottom, facadeBlendeHandles.start, facadeBlendeHandles.end],
      true,
    );
    for (const hit of hits) {
      let node = hit.object;
      while (node && node.parent !== facadeBlendeHandleGroup) node = node.parent;
      const data = node?.userData?.facadeBlendeHandle;
      if (data && typeof data === 'object') return { side: data.side, distance: 0 };
    }
  }

  let best = null;
  for (const side of ['top', 'bottom', 'start', 'end']) {
    const handle = facadeBlendeHandles[side];
    const point = handle.position.clone().project(camera);
    const screenX = rect.left + (point.x * 0.5 + 0.5) * rect.width;
    const screenY = rect.top + (-point.y * 0.5 + 0.5) * rect.height;
    const distance = Math.hypot(clientX - screenX, clientY - screenY);
    if (distance > 16) continue;
    if (!best || distance < best.distance) best = { side, distance };
  }
  return best;
}

function replaceFacadeBlendeRow(rowIndex, params) {
  const row = state.facadeRows[rowIndex];
  if (!row || params?.kind !== 'blende') return null;
  return replaceFacadeAnyRow(rowIndex, params);
}

function setFacadeBlendeHeight(rowIndex, bottomY, rowHeight) {
  const row = state.facadeRows[rowIndex];
  if (!row || row.params?.kind !== 'blende') return null;
  const nextBottom = THREE.MathUtils.clamp(Number(bottomY) || 0, -50, 50);
  const nextHeight = THREE.MathUtils.clamp(Number(rowHeight) || 0, 0.05, 20);
  const params = cloneFacadeParams(row.params);
  params.bottomY = nextBottom;
  params.rowHeight = nextHeight;
  if (Array.isArray(params.origin)) params.origin[1] = nextBottom;
  return replaceFacadeBlendeRow(rowIndex, params);
}

function facadeBlendeWidthParams(params, origin, length) {
  const next = cloneFacadeParams(params);
  const nextLength = THREE.MathUtils.clamp(
    Number(length) || 0,
    FACADE_BLENDE_MIN_WIDTH,
    FACADE_BLENDE_MAX_WIDTH,
  );
  next.length = nextLength;
  if (origin) {
    next.origin = (origin.isVector3 ? origin.clone() : new THREE.Vector3().fromArray(origin)).toArray();
  }
  const panelWidth = Number(next.width) || 1.1293;
  const effectiveWidth = Number(next.effectiveWidth) || panelWidth;
  next.count = Math.max(1, Math.min(200,
    Math.ceil((nextLength - panelWidth) / Math.max(effectiveWidth, 1e-6)) + 1));
  return next;
}

function startFacadeBlendeDrag(clientX, clientY) {
  const hit = pickFacadeBlendeHandle(clientX, clientY);
  if (!hit) return false;
  const rowIndex = state.facadeBlendeHandleRow;
  const row = state.facadeRows[rowIndex];
  if (!row || row.params?.kind !== 'blende') return false;
  state.facadeBlendeDrag = {
    rowIndex,
    side: hit.side,
    beforeParams: cloneFacadeParams(row.params),
    lastUpdate: 0,
  };
  state.facadeBlendeHoverSide = hit.side;
  return true;
}

function updateFacadeBlendeDrag(clientX, clientY, force = false) {
  const drag = state.facadeBlendeDrag;
  if (!drag) return;
  const row = state.facadeRows[drag.rowIndex];
  if (!row || row.params?.kind !== 'blende') return;

  if (drag.side === 'start' || drag.side === 'end') {
    const before = drag.beforeParams || row.params;
    const referenceOrigin = new THREE.Vector3().fromArray(before.origin);
    const axisX = new THREE.Vector3().fromArray(before.axisX || [1, 0, 0]).normalize();
    const axisZ = new THREE.Vector3().fromArray(before.axisZ || [0, 0, 1]).normalize();
    const startLength = Number(before.length) || 0;
    const snap = pickFacadeBlendeSnap(clientX, clientY);
    const baseRay = facadeRowBaseRay(row, clientX, clientY);
    let rawT = null;
    if (snap) {
      const snapBase = facadeRowBasePoint(row, snap.point);
      rawT = snapBase.clone().sub(referenceOrigin).dot(axisX);
      positionRulerCursor(snap.point);
      rulerCursor.material = snap.kind === 'vertex'
        ? rulerVertexCursorMaterial
        : rulerEdgeCursorMaterial;
    } else {
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(axisZ, referenceOrigin);
      const point = baseRay?.intersectPlane(plane, new THREE.Vector3());
      if (!point) return;
      rawT = point.clone().sub(referenceOrigin).dot(axisX);
      rulerCursor.visible = false;
    }
    if (!Number.isFinite(rawT)) return;

    let nextOrigin = referenceOrigin;
    let nextLength = startLength;
    if (drag.side === 'start') {
      const startT = THREE.MathUtils.clamp(
        rawT,
        startLength - FACADE_BLENDE_MAX_WIDTH,
        startLength - FACADE_BLENDE_MIN_WIDTH,
      );
      nextOrigin = referenceOrigin.clone().addScaledVector(axisX, startT);
      nextLength = startLength - startT;
    } else {
      nextLength = THREE.MathUtils.clamp(
        rawT,
        FACADE_BLENDE_MIN_WIDTH,
        FACADE_BLENDE_MAX_WIDTH,
      );
    }

    const now = performance.now();
    if (!force && now - drag.lastUpdate < 40) return;
    const currentOrigin = new THREE.Vector3().fromArray(row.params.origin || []);
    if (Math.abs(nextLength - Number(row.params.length)) < 0.002
      && nextOrigin.distanceToSquared(currentOrigin) < 1e-8) return;
    drag.lastUpdate = now;
    replaceFacadeBlendeRow(
      drag.rowIndex,
      facadeBlendeAdjustedParams(before, drag.side, nextLength - startLength),
    );
    return;
  }

  const origin = new THREE.Vector3().fromArray(row.params.origin);
  const axisZ = new THREE.Vector3().fromArray(row.params.axisZ).normalize();
  const bottomY = Number(row.params.bottomY);
  const rowHeight = Number(row.params.rowHeight);
  const topY = bottomY + rowHeight;
  if (!Number.isFinite(bottomY) || !Number.isFinite(rowHeight)) return;

  const snap = pickFacadeBlendeSnap(clientX, clientY);
  const baseRay = facadeRowBaseRay(row, clientX, clientY);
  const snapBase = snap ? facadeRowBasePoint(row, snap.point) : null;
  let targetY = null;
  if (snap) {
    targetY = snapBase?.y ?? null;
    positionRulerCursor(snap.point);
    rulerCursor.material = snap.kind === 'vertex'
      ? rulerVertexCursorMaterial
      : rulerEdgeCursorMaterial;
  } else {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(axisZ, origin);
    const point = baseRay?.intersectPlane(plane, new THREE.Vector3());
    if (!point) return;
    targetY = point.y;
    rulerCursor.visible = false;
  }
  if (!Number.isFinite(targetY)) return;

  let nextBottom = bottomY;
  let nextHeight = rowHeight;
  if (drag.side === 'top') {
    const nextTop = THREE.MathUtils.clamp(targetY, bottomY + 0.05, bottomY + 20);
    nextHeight = nextTop - bottomY;
  } else {
    nextBottom = THREE.MathUtils.clamp(targetY, topY - 20, topY - 0.05);
    nextHeight = topY - nextBottom;
  }

  const now = performance.now();
  if (!force && now - drag.lastUpdate < 40) return;
  if (Math.abs(nextHeight - rowHeight) < 0.002
    && Math.abs(nextBottom - bottomY) < 0.002) return;
  drag.lastUpdate = now;
  setFacadeBlendeHeight(drag.rowIndex, nextBottom, nextHeight);
}

function finishFacadeBlendeDrag() {
  const drag = state.facadeBlendeDrag;
  if (!drag) return;
  state.facadeBlendeDrag = null;
  state.facadeBlendeHoverSide = null;
  rulerCursor.visible = false;
  const row = state.facadeRows[drag.rowIndex];
  if (!row || row.params?.kind !== 'blende') return;

  const before = cloneFacadeParams(drag.beforeParams);
  const isWidth = drag.side === 'start' || drag.side === 'end';
  const unchanged = isWidth
    ? Math.abs(row.params.length - before.length) < 0.002
    : Math.abs(row.params.rowHeight - before.rowHeight) < 0.002
      && Math.abs(row.params.bottomY - before.bottomY) < 0.002;
  if (unchanged) {
    updateFacadeBlendeHandle(drag.rowIndex);
    return;
  }

  const finalParams = cloneFacadeParams(row.params);
  const historyEntry = recordFacadeDragHistory(drag.rowIndex, before, finalParams);
  const side = drag.side;
  if (isWidth) {
    openFacadeChangeAdjust({
      rowIndex: drag.rowIndex,
      beforeParams: before,
      value: (finalParams.length - before.length) * 1000,
      apply: (deltaMm) => {
        replaceFacadeAnyRow(
          drag.rowIndex,
          facadeBlendeAdjustedParams(before, side, deltaMm / 1000),
        );
      },
      labelKey: 'facadeAdjustWidth',
      unitKey: 'facadeOffsetUnit',
      metaLabelKey: 'facadeAdjustWidthRow',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round((currentRow.params.length || 0) * 1000)),
      historyEntry,
    });
  } else {
    openFacadeChangeAdjust({
      rowIndex: drag.rowIndex,
      beforeParams: before,
      value: (finalParams.rowHeight - before.rowHeight) * 1000,
      apply: (deltaMm) => {
        replaceFacadeAnyRow(
          drag.rowIndex,
          facadeBlendeAdjustedParams(before, side, deltaMm / 1000),
        );
      },
      labelKey: 'facadeAdjustHeight',
      unitKey: 'facadeOffsetUnit',
      metaLabelKey: 'facadeAdjustHeightRow',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round((currentRow.params.rowHeight || 0) * 1000)),
      historyEntry,
    });
  }
  updateFacadeBlendeHandle(drag.rowIndex);
}

function cancelFacadeBlendeDrag(restore = true) {
  const drag = state.facadeBlendeDrag;
  if (!drag) return;
  state.facadeBlendeDrag = null;
  state.facadeBlendeHoverSide = null;
  rulerCursor.visible = false;
  if (restore && drag.beforeParams) {
    replaceFacadeBlendeRow(drag.rowIndex, drag.beforeParams);
  }
  updateFacadeBlendeHandle(drag.rowIndex);
}

function trimFacadeBaseProfile(profile, length) {
  if (!Array.isArray(profile) || !profile.length) return null;
  const kept = profile.filter((point) => point.t < length - 1e-6);
  const fallback = profile[0].y;
  kept.push({ t: length, y: facadeBottomAt(profile, length, fallback) });
  return kept.length >= 2 ? kept : null;
}

function nearestFacadeBaseStep(profile, t, tolerance) {
  if (!Array.isArray(profile) || profile.length < 2) return null;
  let best = null;
  for (let index = 1; index < profile.length; index += 1) {
    const previous = profile[index - 1];
    const point = profile[index];
    if (Math.abs(point.y - previous.y) <= 0.1) continue;
    const distance = Math.abs(point.t - t);
    if (distance > tolerance) continue;
    if (!best || distance < best.distance) best = { t: point.t, distance };
  }
  return best ? best.t : null;
}

function replaceFacadeBaseRow(rowIndex, params) {
  const row = state.facadeRows[rowIndex];
  if (!row || params?.kind !== 'base') return null;
  return replaceFacadeAnyRow(rowIndex, params);
}

function setFacadeBaseLength(rowIndex, length, { profile = null, origin = null } = {}) {
  const row = state.facadeRows[rowIndex];
  if (!row || row.params?.kind !== 'base') return null;
  const nextLength = THREE.MathUtils.clamp(Number(length) || 0, 0.5, 200);
  const params = cloneFacadeParams(row.params);
  params.length = nextLength;
  const nextOrigin = origin
    ? (origin.isVector3 ? origin.clone() : new THREE.Vector3().fromArray(origin))
    : new THREE.Vector3().fromArray(params.origin);
  params.origin = nextOrigin.toArray();
  const axisX = new THREE.Vector3().fromArray(params.axisX).normalize();
  const sampled = profile || buildFacadeBottomProfile(nextOrigin, axisX, nextLength, 0);
  if (sampled?.length) params.bottomProfile = trimFacadeBaseProfile(sampled, nextLength);
  else delete params.bottomProfile;
  return replaceFacadeBaseRow(rowIndex, params);
}

function startFacadeBaseDrag(clientX, clientY) {
  const hit = pickFacadeBaseHandle(clientX, clientY);
  if (!hit) return false;
  const rowIndex = state.facadeBaseHandleRow;
  const row = state.facadeRows[rowIndex];
  if (!row || row.params?.kind !== 'base') return false;
  const origin = new THREE.Vector3().fromArray(row.params.origin);
  const axisX = new THREE.Vector3().fromArray(row.params.axisX).normalize();
  const axisZ = new THREE.Vector3().fromArray(row.params.axisZ).normalize();
  const probeLength = Math.max(row.params.length + 5, 15);
  state.facadeBaseDrag = {
    rowIndex,
    side: hit.side,
    beforeParams: cloneFacadeParams(row.params),
    startLength: row.params.length,
    length: row.params.length,
    referenceOrigin: origin.toArray(),
    referenceAxisX: axisX.toArray(),
    referenceAxisZ: axisZ.toArray(),
    profile: hit.side === 'end'
      ? buildFacadeBottomProfile(origin, axisX, probeLength, 0)
      : null,
    lastUpdate: 0,
    lastRawT: null,
  };
  state.facadeBaseHoverSide = hit.side;
  return true;
}

function updateFacadeBaseDrag(clientX, clientY, force = false) {
  const drag = state.facadeBaseDrag;
  if (!drag) return;
  const row = state.facadeRows[drag.rowIndex];
  if (!row || row.params?.kind !== 'base') return;

  const referenceOrigin = new THREE.Vector3().fromArray(drag.referenceOrigin);
  const axisX = new THREE.Vector3().fromArray(drag.referenceAxisX);
  const axisZ = new THREE.Vector3().fromArray(drag.referenceAxisZ);

  const snap = pickFacadeBaseSnap(clientX, clientY);
  const baseRay = facadeRowBaseRay(row, clientX, clientY);
  let rawT = null;
  if (snap) {
    const snapBase = facadeRowBasePoint(row, snap.point);
    rawT = snapBase.clone().sub(referenceOrigin).dot(axisX);
    positionRulerCursor(snap.point);
    rulerCursor.material = snap.kind === 'vertex'
      ? rulerVertexCursorMaterial
      : rulerEdgeCursorMaterial;
  } else {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(axisZ, referenceOrigin);
    const point = baseRay?.intersectPlane(plane, new THREE.Vector3());
    if (!point) return;
    rawT = point.clone().sub(referenceOrigin).dot(axisX);
    rulerCursor.visible = false;
  }
  if (!Number.isFinite(rawT)) return;
  let nextLength = drag.length;
  let nextOrigin = null;

  if (drag.side === 'end') {
    let endT = THREE.MathUtils.clamp(rawT, 0.5, 200);
    const movingOut = drag.lastRawT === null
      ? rawT > drag.length
      : rawT > drag.lastRawT + 0.001;
    const step = nearestFacadeBaseStep(drag.profile, endT, 0.2);
    if (step !== null && (!movingOut || rawT <= step)) endT = step;
    nextLength = endT;
  } else {
    const startT = THREE.MathUtils.clamp(rawT, drag.startLength - 200, drag.startLength - 0.5);
    nextOrigin = referenceOrigin.clone().addScaledVector(axisX, startT);
    nextLength = drag.startLength - startT;
  }

  const now = performance.now();
  drag.lastRawT = rawT;
  if (!force && now - drag.lastUpdate < 40) return;
  if (Math.abs(nextLength - drag.length) < 0.002 && !nextOrigin) return;
  drag.lastUpdate = now;
  drag.length = nextLength;
  if (drag.side === 'start') {
    setFacadeBaseLength(drag.rowIndex, nextLength, { origin: nextOrigin });
  } else {
    setFacadeBaseLength(drag.rowIndex, nextLength, { profile: drag.profile });
  }
}

function finishFacadeBaseDrag() {
  const drag = state.facadeBaseDrag;
  if (!drag) return;
  state.facadeBaseDrag = null;
  state.facadeBaseHoverSide = null;
  rulerCursor.visible = false;
  const row = state.facadeRows[drag.rowIndex];
  if (!row) return;
  const before = cloneFacadeParams(drag.beforeParams);
  const finalParams = cloneFacadeParams(row.params);
  if (Math.abs(finalParams.length - before.length) < 0.002) {
    updateFacadeBaseHandle(drag.rowIndex);
    return;
  }
  const historyEntry = recordFacadeDragHistory(drag.rowIndex, before, finalParams);
  const side = drag.side;
  openFacadeChangeAdjust({
    rowIndex: drag.rowIndex,
    beforeParams: before,
    value: (finalParams.length - before.length) * 1000,
    apply: (deltaMm) => {
      replaceFacadeAnyRow(
        drag.rowIndex,
        facadeBaseAdjustedParams(before, side, deltaMm / 1000),
      );
    },
    labelKey: 'facadeBaseAdjustDelta',
    unitKey: 'facadeOffsetUnit',
    metaLabelKey: 'facadeBaseAdjustLength',
    metaUnitKey: 'facadeOffsetUnit',
    metaValue: (currentRow) => String(Math.round((currentRow.params.length || 0) * 1000)),
    historyEntry,
  });
  updateFacadeBaseHandle(drag.rowIndex);
}

function cancelFacadeBaseDrag(restore = true) {
  const drag = state.facadeBaseDrag;
  if (!drag) return;
  state.facadeBaseDrag = null;
  state.facadeBaseHoverSide = null;
  rulerCursor.visible = false;
  if (restore && drag.beforeParams) {
    replaceFacadeBaseRow(drag.rowIndex, drag.beforeParams);
  }
  updateFacadeBaseHandle(drag.rowIndex);
}

function removeFacadeHistoryEntry(entry) {
  if (!entry) return;
  const index = state.historyUndo.indexOf(entry);
  if (index >= 0) state.historyUndo.splice(index, 1);
  if (Array.isArray(entry.facadeRedoBefore)) {
    state.historyRedo = entry.facadeRedoBefore.slice();
  }
}

function recordFacadeDragHistory(rowIndex, beforeParams, finalParams) {
  const redoBefore = state.historyRedo.slice();
  const lastBefore = state.historyUndo[state.historyUndo.length - 1];
  replaceFacadeAnyRow(rowIndex, beforeParams);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeAnyRow(rowIndex, finalParams);
  });
  const lastAfter = state.historyUndo[state.historyUndo.length - 1];
  if (lastAfter && lastAfter !== lastBefore) {
    lastAfter.facadeRedoBefore = redoBefore;
    return lastAfter;
  }
  return null;
}

function formatFacadeAdjustValue(value, decimals = 0) {
  const scale = 10 ** decimals;
  const rounded = Math.round(Number(value) * scale) / scale;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function updateFacadeChangeAdjustDisplay() {
  const adjust = state.facadeChangeAdjust;
  if (!adjust) return;
  const row = state.facadeRows[adjust.rowIndex];
  if (dom.facadeBaseAdjustLengthLabel) {
    dom.facadeBaseAdjustLengthLabel.textContent = adjust.metaLabelKey
      ? t(adjust.metaLabelKey)
      : '';
  }
  if (dom.facadeBaseAdjustLength) {
    dom.facadeBaseAdjustLength.textContent = adjust.metaValue && row
      ? String(adjust.metaValue(row))
      : '';
  }
  if (dom.facadeBaseAdjustLengthUnit) {
    dom.facadeBaseAdjustLengthUnit.textContent = adjust.metaUnitKey
      ? t(adjust.metaUnitKey)
      : '';
  }
}

function openFacadeChangeAdjust({
  rowIndex,
  beforeParams,
  value,
  apply,
  titleKey = 'facadeAdjustTitle',
  labelKey,
  unitKey,
  metaLabelKey = null,
  metaUnitKey = null,
  metaValue = null,
  historyEntry = null,
  step = 1,
  decimals = 0,
}) {
  const row = state.facadeRows[rowIndex];
  if (!row) return;
  state.facadeChangeAdjust = {
    rowIndex,
    beforeParams: cloneFacadeParams(beforeParams),
    value: Number(value) || 0,
    apply,
    historyEntry,
    metaLabelKey,
    metaUnitKey,
    metaValue,
    decimals,
  };
  if (dom.facadeBaseAdjustTitle) dom.facadeBaseAdjustTitle.textContent = t(titleKey);
  if (dom.facadeBaseAdjustDeltaLabel) dom.facadeBaseAdjustDeltaLabel.textContent = t(labelKey);
  if (dom.facadeBaseAdjustUnit) dom.facadeBaseAdjustUnit.textContent = t(unitKey);
  if (dom.btnFacadeBaseAdjustClose) {
    dom.btnFacadeBaseAdjustClose.setAttribute('aria-label', t('facadeBaseAdjustClose'));
  }
  if (dom.facadeBaseAdjustDelta) {
    dom.facadeBaseAdjustDelta.step = String(step);
    dom.facadeBaseAdjustDelta.value = formatFacadeAdjustValue(value, decimals);
  }
  dom.facadeBaseAdjust.hidden = false;
  updateFacadeChangeAdjustDisplay();
  requestAnimationFrame(() => {
    dom.facadeBaseAdjustDelta?.focus();
    dom.facadeBaseAdjustDelta?.select();
  });
}

function applyFacadeChangeAdjustDelta(value) {
  const adjust = state.facadeChangeAdjust;
  if (!adjust) return;
  const number = Number(value);
  if (!Number.isFinite(number)) return;
  adjust.value = number;
  adjust.apply(number);
  updateFacadeChangeAdjustDisplay();
}

function closeFacadeChangeAdjustUi() {
  state.facadeChangeAdjust = null;
  if (dom.facadeBaseAdjust) dom.facadeBaseAdjust.hidden = true;
  if (dom.facadeBaseAdjustDelta) dom.facadeBaseAdjustDelta.blur();
}

function commitFacadeChangeAdjust() {
  const adjust = state.facadeChangeAdjust;
  if (!adjust) return;
  const row = state.facadeRows[adjust.rowIndex];
  if (!row) {
    removeFacadeHistoryEntry(adjust.historyEntry);
    closeFacadeChangeAdjustUi();
    return;
  }
  const finalParams = cloneFacadeParams(row.params);
  const unchanged = JSON.stringify(finalParams) === JSON.stringify(adjust.beforeParams);
  closeFacadeChangeAdjustUi();
  if (unchanged) {
    removeFacadeHistoryEntry(adjust.historyEntry);
    replaceFacadeAnyRow(adjust.rowIndex, adjust.beforeParams);
    return;
  }
  if (!adjust.historyEntry) {
    replaceFacadeAnyRow(adjust.rowIndex, adjust.beforeParams);
    recordHistoryAction(t('historyFacade'), () => {
      replaceFacadeAnyRow(adjust.rowIndex, finalParams);
    });
  }
}

function cancelFacadeChangeAdjust() {
  const adjust = state.facadeChangeAdjust;
  if (!adjust) return;
  closeFacadeChangeAdjustUi();
  if (state.facadeRows[adjust.rowIndex]) {
    replaceFacadeAnyRow(adjust.rowIndex, adjust.beforeParams);
  }
  removeFacadeHistoryEntry(adjust.historyEntry);
}

function facadeTranslateAdjustedCuts(next, beforeParams, delta) {
  if (delta.lengthSq() < 1e-12) return;
  const quaternion = facadeRowRotationQuaternion(beforeParams);
  facadeTranslateParamsCuts(next, delta.clone().applyQuaternion(quaternion));
}

function facadeWallAdjustedParams(beforeParams, side, deltaMeters) {
  const before = cloneFacadeParams(beforeParams);
  if (side === 'normal') {
    const next = cloneFacadeParams(before);
    const axisZ = new THREE.Vector3().fromArray(before.axisZ || [0, 0, 1]).normalize();
    const origin = new THREE.Vector3().fromArray(before.origin || [])
      .addScaledVector(axisZ, deltaMeters);
    const minY = Array.isArray(before.bottomProfile) && before.bottomProfile.length
      ? Math.min(...before.bottomProfile.map((point) => Number(point.y)))
      : (Number(before.bottomY) || 0);
    origin.y = minY;
    next.origin = origin.toArray();
    next.bottomY = minY;
    return next;
  }
  const next = cloneFacadeParams(before);
  const beforeOrigin = new THREE.Vector3().fromArray(before.origin || []);
  const origin = beforeOrigin.clone();
  if (side === 'top' || side === 'bottom') {
    const currentHeight = THREE.MathUtils.clamp(Number(before.manualHeight) || 0.2, 0.2, 20);
    const height = THREE.MathUtils.clamp(currentHeight + deltaMeters, 0.2, 20);
    next.manualHeight = height;
    if (side === 'bottom') {
      const shift = -(height - currentHeight);
      if (Array.isArray(next.bottomProfile)) {
        next.bottomProfile = next.bottomProfile.map((point) => ({
          ...point,
          y: point.y + shift,
        }));
      }
      const minY = next.bottomProfile?.length
        ? Math.min(...next.bottomProfile.map((point) => point.y))
        : (Number(before.bottomY) || 0) + shift;
      next.bottomY = minY;
      origin.y = minY;
      next.origin = origin.toArray();
      facadeTranslateAdjustedCuts(next, before, origin.clone().sub(beforeOrigin));
    }
    return next;
  }
  const axisX = new THREE.Vector3().fromArray(before.axisX || [1, 0, 0]).normalize();
  const beforeLength = Number(before.length) || 0;
  const width = Number(before.width) || 1.0839;
  const effectiveWidth = Number(before.effectiveWidth) || 1.035;
  const length = THREE.MathUtils.clamp(beforeLength + deltaMeters, 0.5, 200);
  const actual = length - beforeLength;
  const startY = facadeBottomAt(before.bottomProfile, 0, Number(before.bottomY) || 0);
  const endY = facadeBottomAt(before.bottomProfile, beforeLength, Number(before.bottomY) || 0);
  const slope = (endY - startY) / Math.max(beforeLength, 1e-6);
  let nextStartY = startY;
  let nextEndY = endY;
  if (side === 'start') {
    const newT = -actual;
    nextStartY = startY + slope * newT;
    nextEndY = endY;
    origin.addScaledVector(axisX, newT);
  } else {
    nextStartY = startY;
    nextEndY = startY + slope * length;
  }
  next.length = length;
  next.bottomProfile = [
    { t: 0, y: nextStartY },
    { t: length, y: nextEndY },
  ];
  next.bottomY = Math.min(nextStartY, nextEndY);
  origin.y = next.bottomY;
  next.origin = origin.toArray();
  next.count = facadeWallCount(length, width, effectiveWidth);
  facadeTranslateAdjustedCuts(next, before, origin.clone().sub(beforeOrigin));
  return next;
}

function facadeRoofAdjustedParams(beforeParams, side, deltaMeters) {
  const before = cloneFacadeParams(beforeParams);
  const origin = new THREE.Vector3().fromArray(before.origin || []);
  const axisX = new THREE.Vector3().fromArray(before.axisX || [1, 0, 0]).normalize();
  const axisY = new THREE.Vector3().fromArray(before.axisY || [0, 1, 0]).normalize();
  const axisZ = new THREE.Vector3().fromArray(before.axisZ || [0, 0, 1]).normalize();
  if (side === 'normal') {
    const next = cloneFacadeParams(before);
    const nextOrigin = origin.clone().addScaledVector(axisZ, deltaMeters);
    next.origin = nextOrigin.toArray();
    next.bottomY = nextOrigin.y;
    next.manualOffset = THREE.MathUtils.clamp(
      (Number(before.manualOffset) || 0) + deltaMeters,
      -2,
      2,
    );
    return next;
  }
  const next = cloneFacadeParams(before);
  const nextOrigin = origin.clone();
  if (side === 'start' || side === 'end') {
    const beforeWidth = Number(before.width) || 0;
    const width = THREE.MathUtils.clamp(beforeWidth + deltaMeters, 0.25, FACADE_MAX_ROW_SIZE);
    const actual = width - beforeWidth;
    if (side === 'start') nextOrigin.addScaledVector(axisX, -actual);
    next.width = width;
  } else {
    const beforeLength = Number(before.length) || 0;
    const length = THREE.MathUtils.clamp(beforeLength + deltaMeters, 0.25, FACADE_MAX_ROW_SIZE);
    const actual = length - beforeLength;
    if (side === 'eave') nextOrigin.addScaledVector(axisY, -actual);
    next.length = length;
  }
  next.origin = nextOrigin.toArray();
  next.bottomY = nextOrigin.y;
  facadeTranslateAdjustedCuts(next, before, nextOrigin.clone().sub(origin));
  return next;
}

function facadeBlendeAdjustedParams(beforeParams, side, deltaMeters) {
  const before = cloneFacadeParams(beforeParams);
  if (side === 'start' || side === 'end') {
    const beforeOrigin = new THREE.Vector3().fromArray(before.origin || []);
    const axisX = new THREE.Vector3().fromArray(before.axisX || [1, 0, 0]).normalize();
    const beforeLength = Number(before.length) || 0;
    const length = THREE.MathUtils.clamp(
      beforeLength + deltaMeters,
      FACADE_BLENDE_MIN_WIDTH,
      FACADE_BLENDE_MAX_WIDTH,
    );
    const actual = length - beforeLength;
    const origin = beforeOrigin.clone();
    if (side === 'start') origin.addScaledVector(axisX, -actual);
    const next = facadeBlendeWidthParams(before, origin, length);
    facadeTranslateAdjustedCuts(next, before, origin.clone().sub(beforeOrigin));
    return next;
  }
  const next = cloneFacadeParams(before);
  const bottomY = Number(before.bottomY) || 0;
  const rowHeight = Number(before.rowHeight) || 0;
  const height = THREE.MathUtils.clamp(rowHeight + deltaMeters, 0.05, 20);
  const actual = height - rowHeight;
  const nextBottom = side === 'bottom' ? bottomY - actual : bottomY;
  next.rowHeight = height;
  next.bottomY = nextBottom;
  if (!Array.isArray(next.origin)) next.origin = [0, 0, 0];
  next.origin[1] = nextBottom;
  facadeTranslateAdjustedCuts(
    next,
    before,
    new THREE.Vector3(0, nextBottom - bottomY, 0),
  );
  return next;
}

function facadeBaseAdjustedParams(beforeParams, side, deltaMeters) {
  const before = cloneFacadeParams(beforeParams);
  const next = cloneFacadeParams(before);
  const beforeOrigin = new THREE.Vector3().fromArray(before.origin || []);
  const axisX = new THREE.Vector3().fromArray(before.axisX || [1, 0, 0]).normalize();
  const beforeLength = Number(before.length) || 0;
  const length = THREE.MathUtils.clamp(beforeLength + deltaMeters, 0.5, 200);
  const actual = length - beforeLength;
  const origin = beforeOrigin.clone();
  if (side === 'start') origin.addScaledVector(axisX, -actual);
  next.length = length;
  next.origin = origin.toArray();
  const probeLength = side === 'end'
    ? Math.max(beforeLength + 5, 15)
    : length;
  const profile = trimFacadeBaseProfile(
    buildFacadeBottomProfile(origin, axisX, probeLength, 0),
    length,
  );
  if (profile) next.bottomProfile = profile;
  else delete next.bottomProfile;
  if (side === 'start') {
    facadeTranslateAdjustedCuts(next, before, origin.clone().sub(beforeOrigin));
  }
  return next;
}

function buildFacadeRoof(params) {
  const info = state.facadeGeometries?.[params.elementId] || null;
  const base = info?.geometry || state.facadeGeometry;
  if (!base) return null;

  const origin = new THREE.Vector3().fromArray(params.origin);
  const axisX = new THREE.Vector3().fromArray(params.axisX).normalize();
  const axisY = new THREE.Vector3().fromArray(params.axisY).normalize();
  const axisZ = new THREE.Vector3().fromArray(params.axisZ).normalize();
  const basis = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);
  const group = new THREE.Group();
  group.name = 'Facade roof';

  const roofWidth = Number(params.width) || 0;
  const roofLength = Number(params.length) || 0;
  if (roofWidth < 0.05 || roofLength < 0.05) return null;

  const sheetWidth = Number(params.sheetWidth) || info?.base?.width || 1.08;
  const sheetHeight = Number(params.sheetHeight) || info?.base?.height || 1;
  const effectiveWidth = Number(params.effectiveWidth) || sheetWidth;
  const columns = Math.max(1, Math.ceil((roofWidth - sheetWidth) / Math.max(effectiveWidth, 1e-6)) + 1);
  const lengthScale = roofLength / Math.max(sheetHeight, 1e-6);

  const material = info?.material
    ? info.material.clone()
    : (state.facadeMaterial
      ? state.facadeMaterial.clone()
      : createFacadeMaterial({ color: params.color || state.facadeColor }));
  material.color.set(params.color || state.facadeColor);
  group.userData.rowMaterial = material;

  const clipWidth = new THREE.Plane().setFromNormalAndCoplanarPoint(
    axisX.clone().negate(),
    origin.clone().addScaledVector(axisX, roofWidth),
  );
  const rowCutPlanes = facadeWallCutPlanes(params);
  const openingCuts = params.elementId === 'trapezblech'
    ? facadeOpeningCutPolygons(params)
    : [];
  const cutWedges = facadeCutWedgePolygons(params);
  const sheetCutouts = [...openingCuts, ...cutWedges];
  const skipped = new Set(Array.isArray(params.skip) ? params.skip : []);

  for (let column = 0; column < columns; column += 1) {
    if (skipped.has(column)) continue;
    const left = column * effectiveWidth;
    const remainingWidth = roofWidth - left;
    if (remainingWidth <= 0.015) continue;

    let geometry = base.clone();
    if (sheetCutouts.length) {
      const opened = facadeApplyOpeningCutsToGeometry(geometry, sheetCutouts, {
        offsetX: left,
        yScale: lengthScale,
      });
      if (opened !== geometry) geometry.dispose();
      geometry = opened;
      if (!geometry.attributes?.position?.count) {
        geometry.dispose();
        continue;
      }
    }
    const clippingPlanes = [...rowCutPlanes];
    if (remainingWidth < sheetWidth - 0.001) {
      clippingPlanes.push(clipWidth);
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(origin).addScaledVector(axisX, left);
    mesh.quaternion.setFromRotationMatrix(basis);
    mesh.scale.set(1, lengthScale, 1);

    if (clippingPlanes.length) {
      const clippedMaterial = material.clone();
      clippedMaterial.clippingPlanes = clippingPlanes;
      clippedMaterial.clipShadows = true;
      mesh.material = clippedMaterial;
      mesh.userData.ownsFacadeMaterial = true;
    }

    const visibleWidth = Math.min(sheetWidth, remainingWidth);
    const sheet = {
      mesh,
      index: column,
      length: roofLength,
      bottomY: origin.y,
      visibleTop: origin.y + roofLength * axisY.y,
      visibleWidth,
      origin: origin.clone(),
      axisX: axisX.clone(),
      leftOffset: left,
      width: sheetWidth,
      rowOffset: 0,
    };
    mesh.userData.facadeSheet = sheet;
    group.add(mesh);
  }

  if (!group.children.length) {
    group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.userData?.ownsFacadeMaterial) object.material?.dispose?.();
    });
    return null;
  }

  facadeGroup.add(group);
  return group;
}

function buildFacadeAnyRow(params) {
  const group = params.elementId === 'gates'
    ? buildFacadeGates(params)
    : params.kind === 'roof'
      ? buildFacadeRoof(params)
      : params.kind === 'base'
        ? buildFacadeBase(params)
        : params.kind === 'blende'
          ? (params.cap ? buildFacadeCap(params) : buildFacadeBlende(params))
          : buildFacadeRow(params);
  if (!group) return null;
  applyFacadeRowRotation(group, params);
  return group;
}

function replaceFacadeAnyRow(rowIndex, params) {
  const row = state.facadeRows[rowIndex];
  if (!row) return null;
  const selected = state.facadeSelected?.row === row
    ? { rowIndex, index: state.facadeSelected.index }
    : null;
  const nextParams = cloneFacadeParams(params);
  const group = buildFacadeAnyRow(nextParams);
  if (!group) return null;
  disposeFacadeRowGroup(row.group);
  state.facadeRows[rowIndex] = { group, params: nextParams };
  refreshFacadeSheets(false, selected);
  updateFacadeEditHandles();
  return group;
}

function shiftFacadeRowParams(params, delta) {
  const nextParams = cloneFacadeParams(params);
  const origin = new THREE.Vector3().fromArray(nextParams.origin || []);
  origin.add(delta);
  nextParams.origin = origin.toArray();
  if (Array.isArray(nextParams.bottomProfile)) {
    nextParams.bottomProfile = nextParams.bottomProfile.map((point) => ({
      ...point,
      y: point.y + delta.y,
    }));
  }
  if (Number.isFinite(Number(nextParams.bottomY))) {
    nextParams.bottomY = Number(nextParams.bottomY) + delta.y;
  }
  if (Number.isFinite(Number(nextParams.curbBottomY))) {
    nextParams.curbBottomY = Number(nextParams.curbBottomY) + delta.y;
  }
  if (Array.isArray(nextParams.rotationPivot) && nextParams.rotationPivot.length === 3) {
    nextParams.rotationPivot = [
      Number(nextParams.rotationPivot[0]) + delta.x,
      Number(nextParams.rotationPivot[1]) + delta.y,
      Number(nextParams.rotationPivot[2]) + delta.z,
    ];
  }
  const shiftCutPlane = (plane) => {
    if (!plane || !Array.isArray(plane.point) || plane.point.length !== 3) return plane;
    return {
      ...plane,
      point: [
        Number(plane.point[0]) + delta.x,
        Number(plane.point[1]) + delta.y,
        Number(plane.point[2]) + delta.z,
      ],
    };
  };
  if (Array.isArray(nextParams.cutPlanes)) {
    nextParams.cutPlanes = nextParams.cutPlanes.map(shiftCutPlane);
  }
  if (nextParams.cutPlane) nextParams.cutPlane = shiftCutPlane(nextParams.cutPlane);
  return nextParams;
}

function setFacadeRowWorldPosition(rowIndex, worldPosition) {
  const row = state.facadeRows[rowIndex];
  if (!row || !worldPosition) return null;
  const frame = facadeRowFrame(row);
  const delta = worldPosition.clone().sub(frame.origin);
  return commitFacadeRowParams(rowIndex, shiftFacadeRowParams(row.params, delta));
}

function facadeLocalReferencePoint() {
  const bounds = facadeModelBounds();
  const center = bounds.getCenter(new THREE.Vector3());
  if (Number.isFinite(Number(state.groundY))) center.y = Number(state.groundY);
  return center;
}

function facadeRowLocalPosition(row) {
  if (!row) return null;
  const frame = facadeRowFrame(row);
  const reference = facadeLocalReferencePoint();
  const offset = frame.origin.clone().sub(reference);
  return new THREE.Vector3(
    offset.dot(frame.axisX),
    offset.dot(frame.axisY),
    offset.dot(frame.axisZ),
  );
}

function setFacadeRowLocalPosition(rowIndex, localPosition) {
  const row = state.facadeRows[rowIndex];
  if (!row || !localPosition) return null;
  const reference = facadeLocalReferencePoint();
  const frame = facadeRowFrame(row);
  const world = reference.clone()
    .addScaledVector(frame.axisX, localPosition.x)
    .addScaledVector(frame.axisY, localPosition.y)
    .addScaledVector(frame.axisZ, localPosition.z);
  return setFacadeRowWorldPosition(rowIndex, world);
}

function facadeRowResizedParams(params, { length = null, width = null } = {}) {
  const nextParams = cloneFacadeParams(params);
  if (length !== null && Number.isFinite(Number(length))) {
    nextParams.length = THREE.MathUtils.clamp(Number(length), 0.05, FACADE_MAX_ROW_SIZE);
  }
  if (width !== null && Number.isFinite(Number(width))) {
    nextParams.width = THREE.MathUtils.clamp(Number(width), 0.05, FACADE_MAX_ROW_SIZE);
  }
  if (nextParams.kind !== 'roof' && nextParams.kind !== 'base'
    && Number.isFinite(Number(nextParams.length)) && Number.isFinite(Number(nextParams.width))) {
    const effectiveWidth = Number(nextParams.effectiveWidth) || Number(nextParams.width);
    if (nextParams.stretch === true) {
      nextParams.count = 1;
    } else if (Number.isFinite(effectiveWidth) && effectiveWidth > 0) {
      nextParams.count = Math.max(1, Math.min(200,
        Math.ceil((nextParams.length - nextParams.width) / effectiveWidth) + 1));
    }
  }
  return nextParams;
}

function commitFacadeRowParams(rowIndex, finalParams) {
  const row = state.facadeRows[rowIndex];
  if (!row || !finalParams) return null;
  const before = cloneFacadeParams(row.params);
  if (JSON.stringify(before) === JSON.stringify(finalParams)) {
    updateFacadeEditHandles();
    return null;
  }
  replaceFacadeAnyRow(rowIndex, before);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeAnyRow(rowIndex, finalParams);
  });
  updateFacadeEditHandles();
  return finalParams;
}

function setFacadeRowSize(rowIndex, { length = null, width = null } = {}) {
  const row = state.facadeRows[rowIndex];
  if (!row) return null;
  return commitFacadeRowParams(rowIndex, facadeRowResizedParams(row.params, { length, width }));
}

function rebuildFacadeRows(paramsList, { openPanel = true } = {}) {
  const expandedRows = new Set(state.facadeExpandedRows);
  clearFacadeRows();
  state.facadeExpandedRows = expandedRows;
  if (!state.facadeGeometry) return;

  for (const params of paramsList || []) {
    const group = buildFacadeAnyRow(params);
    if (group) state.facadeRows.push({ group, params });
  }

  refreshFacadeSheets(openPanel && state.facadeRows.length > 0);
}

function facadeSaveRows() {
  const postAreas = [];
  for (const element of state.elements || []) {
    const object = element.object;
    if (!object) continue;
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) continue;
    const size = box.getSize(new THREE.Vector3());
    if (size.y < 1.0) continue;
    const small = Math.min(size.x, size.z);
    const large = Math.max(size.x, size.z);
    const is60x40 = Math.abs(small - 0.04) <= 0.006
      && Math.abs(large - 0.06) <= 0.008;
    const is68x48 = Math.abs(small - 0.048) <= 0.006
      && Math.abs(large - 0.068) <= 0.008;
    if (!is60x40 && !is68x48) continue;
    postAreas.push(box.clone().expandByScalar(0.25));
  }
  if (!postAreas.length) return state.facadeRows.map((row) => row.params);

  const entries = state.facadeRows.map((row, index) => ({ row, index }));
  const keep = new Set();
  const seen = new Set();
  const rowBoxes = new WeakMap();
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const { row, index } = entries[i];
    if (row.params?.elementId !== 'detail4') {
      keep.add(index);
      continue;
    }
    let box = rowBoxes.get(row.group);
    if (!box) {
      box = new THREE.Box3().setFromObject(row.group);
      rowBoxes.set(row.group, box);
    }
    const area = postAreas.findIndex((post) => post.intersectsBox(box));
    if (area < 0) {
      keep.add(index);
      continue;
    }
    const axisZ = row.params?.axisZ || [];
    const facing = axisZ.map((value) => Math.round(Number(value) * 10)).join(',');
    const key = `${area}:${facing}`;
    if (seen.has(key)) continue;
    seen.add(key);
    keep.add(index);
  }
  return entries
    .filter(({ index }) => keep.has(index))
    .sort((a, b) => a.index - b.index)
    .map(({ row }) => row.params);
}

function createFacadeSnapshot() {
  if (!state.facadeRows.length) return null;
  return createFacadePayload({
    rows: facadeSaveRows(),
    color: state.facadeColor,
    offset: state.facadeOffset,
  });
}

async function restoreFacadeProject(facade) {
  let payload = null;
  try {
    payload = normalizeFacadePayload(facade);
  } catch (error) {
    console.warn('Could not read the saved facade', error);
    toast(t('facadeRestoreFailed'), 'warn', 4200);
    return { rows: 0, sheets: 0, skipped: 0 };
  }

  await loadFacadeElements();
  const elementsById = new Map((state.facadeElements || []).map((element) => [element.id, element]));
  const loadedElements = new Set();
  const validRows = [];
  let skipped = 0;

  for (const row of payload.rows) {
    const element = elementsById.get(row.elementId);
    if (!element) {
      skipped += 1;
      continue;
    }
    if (!loadedElements.has(element.id)) {
      try {
        await ensureFacadeElement(element);
        loadedElements.add(element.id);
      } catch (error) {
        console.warn('Could not load a facade element', error);
        skipped += 1;
        continue;
      }
    }
    validRows.push(row);
  }

  if (!validRows.length) {
    toast(t('facadeRestorePartial'), 'warn', 4200);
    return { rows: 0, sheets: 0, skipped };
  }

  if (!(state.facadeConcreteTargets || []).length) prepareFacadeTargets();
  if (payload.preserveBottoms !== true) refreshFacadeCurbBottoms(validRows);

  state.facadeColor = payload.color;
  state.facadeOffset = payload.offset;
  rebuildFacadeRows(validRows, { openPanel: false });
  const sheets = state.facadeSheets.length;
  toast(t('facadeRestored', { n: sheets }), 'info', 2400);
  if (skipped > 0) toast(t('facadeRestorePartial'), 'warn', 4200);
  return { rows: validRows.length, sheets, skipped };
}

async function captureFacadeThumbnail({ projectName = '' } = {}) {
  if (!state.hasModel) {
    throw new Error('A model is required to capture a facade thumbnail.');
  }

  const width = 800;
  const height = 500;
  const saved = {
    aspect: camera.aspect,
    position: camera.position.clone(),
    quaternion: camera.quaternion.clone(),
    target: controls.target.clone(),
    pixelRatio: renderer.getPixelRatio(),
    stageVisible: stageGroup.visible,
    gridVisible: gridHelper ? gridHelper.visible : null,
    decoVisible: decoGroup.visible,
    hoverVisible: hoverHighlightGroup.visible,
    selectionVisible: facadeSelectionGroup.visible,
    markerVisible: state.facadeMarker ? state.facadeMarker.visible : null,
    elementSelectionVisible: selectionOutline.visible,
    elementTintVisible: selectionTint.visible,
    walkGroundVisible: walkGround.visible,
    walkShadowVisible: walkShadow.visible,
    rulerGroupVisible: rulerGroup.visible,
    rulerCursorVisible: rulerCursor.visible,
    rulerPreviewVisible: rulerPreviewGroup.visible,
    rulerGuideVisible: rulerGuideGroup.visible,
  };

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('A 2D canvas is required to capture a facade thumbnail.');

  try {
    stageGroup.visible = false;
    decoGroup.visible = false;
    hoverHighlightGroup.visible = false;
    facadeSelectionGroup.visible = false;
    selectionOutline.visible = false;
    selectionTint.visible = false;
    walkGround.visible = false;
    walkShadow.visible = false;
    rulerGroup.visible = false;
    rulerCursor.visible = false;
    rulerPreviewGroup.visible = false;
    rulerGuideGroup.visible = false;
    if (gridHelper) gridHelper.visible = false;
    if (state.facadeMarker) state.facadeMarker.visible = false;

    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    resizeGraphicsComposer();
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const fit = computeFit();
    camera.position.copy(fit.position);
    controls.target.copy(fit.target);
    camera.lookAt(fit.target);
    controls.update();
    renderFrame();

    drawThumbnailBackground(context, width, height);
    context.drawImage(renderer.domElement, 0, 0, width, height);
    drawThumbnailVignette(context, width, height);
  } finally {
    camera.aspect = saved.aspect;
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    controls.target.copy(saved.target);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(saved.pixelRatio);
    onResize();
    stageGroup.visible = saved.stageVisible;
    decoGroup.visible = saved.decoVisible;
    hoverHighlightGroup.visible = saved.hoverVisible;
    facadeSelectionGroup.visible = saved.selectionVisible;
    selectionOutline.visible = saved.elementSelectionVisible;
    selectionTint.visible = saved.elementTintVisible;
    walkGround.visible = saved.walkGroundVisible;
    walkShadow.visible = saved.walkShadowVisible;
    rulerGroup.visible = saved.rulerGroupVisible;
    rulerCursor.visible = saved.rulerCursorVisible;
    rulerPreviewGroup.visible = saved.rulerPreviewVisible;
    rulerGuideGroup.visible = saved.rulerGuideVisible;
    if (gridHelper && saved.gridVisible !== null) gridHelper.visible = saved.gridVisible;
    if (state.facadeMarker && saved.markerVisible !== null) state.facadeMarker.visible = saved.markerVisible;
    controls.update();
  }

  return canvasToJpeg(canvas, projectName);
}

function drawThumbnailBackground(context, width, height) {
  const background = context.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, '#172030');
  background.addColorStop(0.55, '#0b0f16');
  background.addColorStop(1, '#06070a');
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  const glow = context.createRadialGradient(
    width * 0.52, height * 0.22, 0,
    width * 0.52, height * 0.22, Math.max(width, height) * 0.72,
  );
  glow.addColorStop(0, 'rgba(104, 137, 220, .16)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);
}

function drawThumbnailVignette(context, width, height) {
  const vignette = context.createRadialGradient(
    width / 2, height / 2, Math.min(width, height) * 0.32,
    width / 2, height / 2, Math.max(width, height) * 0.78,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, .55)');
  context.fillStyle = vignette;
  context.fillRect(0, 0, width, height);
}

function canvasToJpeg(canvas, projectName) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error(`Could not render the thumbnail for "${projectName || 'project'}".`));
    }, 'image/jpeg', 0.85);
  });
}

async function ensureFacadeElement(element = null) {
  const target = element || facadeDefaultElement;
  const cached = state.facadeGeometries?.[target.id];
  if (cached) {
    state.facadeGeometry = cached.geometry;
    state.facadeBase = cached.base;
    state.facadeMaterial = cached.material;
    state.facadeGeometryId = target.id;
    return true;
  }
  if (state.facadeLoadPromise && state.facadeLoadingId === target.id) {
    return state.facadeLoadPromise;
  }

  state.facadeLoadingId = target.id;
  state.facadeLoadPromise = (async () => {
    const response = await fetch(target.obj);
    if (!response.ok) throw new Error('Facade element is unavailable');

    const text = await response.text();
    const object = new OBJLoader().parse(text);
    let mesh = null;
    object.traverse((child) => {
      if (!mesh && child.isMesh) mesh = child;
    });
    if (!mesh) throw new Error('Facade element has no mesh');

    const geometry = mesh.geometry.clone();
    const sourceMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const materialNames = sourceMaterials.map((material, index) => (
      String(material?.name || '').trim() || `Material ${index + 1}`
    ));
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (!box || box.isEmpty()) throw new Error('Facade element has no bounds');
    const anchorTop = target.anchor === 'top';
    geometry.translate(
      -box.min.x,
      anchorTop ? -box.max.y : -box.min.y,
      anchorTop ? 0 : -box.min.z,
    );
    if (target.flipDepth === true) {
      // Turn the profile around so its wide flat face becomes the local z=0
      // mounting plane. A half turn keeps the triangle winding correct.
      const width = box.max.x - box.min.x;
      const depth = box.max.z - box.min.z;
      geometry.rotateY(Math.PI);
      geometry.translate(width, 0, depth);
    }
    geometry.computeBoundingBox();
    geometry.computeVertexNormals();

    const base = {
      width: box.max.x - box.min.x,
      height: box.max.y - box.min.y,
      depth: box.max.z - box.min.z,
      anchorTop,
      seatOffset: Number(target.seatOffset) || 0,
    };
    const material = createFacadeMaterial({
      color: new THREE.Color(state.facadeColor),
      roughness: facadeMetalRoughness(target),
      dithering: true,
    });

    const textures = {};
    const textureJobs = [];
    for (const definition of target.materials || []) {
      const key = definition?.id || definition?.name;
      if (key && typeof definition.texture === 'string' && definition.texture) {
        textureJobs.push([key, definition.texture]);
      }
    }
    if (typeof target.texture === 'string' && target.texture) {
      textureJobs.push(['__default__', target.texture]);
    }
    if (textureJobs.length) {
      const textureLoader = new THREE.TextureLoader();
      await Promise.all(textureJobs.map(async ([key, url]) => {
        const texture = await textureLoader.loadAsync(url);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = Math.max(1, renderer?.capabilities?.getMaxAnisotropy?.() || 1);
        texture.needsUpdate = true;
        textures[key] = texture;
      }));
    }

    state.facadeGeometries[target.id] = {
      geometry,
      base,
      material,
      materialNames,
      materials: Array.isArray(target.materials) ? target.materials : [],
      textures,
    };
    state.facadeGeometry = geometry;
    state.facadeBase = base;
    state.facadeMaterial = material;
    state.facadeGeometryId = target.id;

    return true;
  })();

  try {
    return await state.facadeLoadPromise;
  } catch (error) {
    state.facadeLoadPromise = null;
    state.facadeLoadingId = null;
    throw error;
  }
}

async function enterFacadeMode() {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }

  try {
    await ensureFacadeElement(state.facadeElement || facadeDefaultElement);
  } catch (error) {
    console.error('Facade element failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }

  if (state.walkMode) exitWalkMode();
  if (state.rulerMode) exitRulerMode();
  setHideMode(false, false);
  clearSelection();
  state.facadeWallManualMode = false;
  state.facadeWallManualStage = 'first';
  state.facadeWallManual = null;
  clearFacadeManualWallPreview();
  hideFacadeManualHeightPanel();
  state.facadeRoofManualMode = false;
  state.facadeRoofManualStage = 'eave-first';
  state.facadeRoofManual = null;
  clearFacadeManualRoofPreview();
  state.facadeCutMode = false;
  state.facadeCutKind = 'plane';
  state.facadeCutStage = 'plane';
  state.facadeCutRow = null;
  state.facadeCutPlane = null;
  state.facadeOpeningCutPoints = [];
  state.facadeTwoPlaneCutPlanes = [];
  clearFacadeWallCutPreview();
  state.facadeGatesMode = false;
  state.facadeGateFirst = null;
  clearFacadeGatePreview();

  state.facadeRoofMode = state.facadeElement?.placement === 'roof';
  state.facadeBaseMode = state.facadeElement?.placement === 'base';
  state.facadeBlendeMode = state.facadeElement?.placement === 'blende';
  state.facadeCapMode = state.facadeElement?.placement === 'cap';
  state.facadeUnderMode = state.facadeElement?.placement === 'under';
  const facadeDetailPlacement = state.facadeElement?.placement === 'detail';
  const facadeDetailMode = state.facadeElement?.detailMode;
  state.facadeDetailFrameMode = facadeDetailPlacement
    && facadeDetailMode !== 'span'
    && facadeDetailMode !== 'span-all'
    && facadeDetailMode !== 'side4'
    && facadeDetailMode !== 'torblechkappe'
    && facadeDetailMode !== 'torblende-senkrecht'
    && facadeDetailMode !== 'outer-corner'
    && facadeDetailMode !== 'gates';
  state.facadeDetailSpanMode = facadeDetailPlacement && facadeDetailMode === 'span';
  state.facadeDetailRunMode = facadeDetailPlacement && facadeDetailMode === 'span-all';
  state.facadeDetail4Mode = facadeDetailPlacement && facadeDetailMode === 'side4';
  state.facadeTorblechMode = facadeDetailPlacement && facadeDetailMode === 'torblechkappe';
  state.facadeTorblendeMode = facadeDetailPlacement && facadeDetailMode === 'torblende-senkrecht';
  state.facadeOuterCornerMode = facadeDetailPlacement && facadeDetailMode === 'outer-corner';
  state.facadeGatesMode = facadeDetailPlacement && facadeDetailMode === 'gates';
  state.facadeCornerStart = null;
  state.facadeGateFirst = null;
  if (state.facadeOuterCornerMode) clearFacadeSheetOutline();
  if (!state.facadeGatesMode) clearFacadeGatePreview();
  state.facadeMode = true;
  state.facadeStage = 'first';
  state.facadeStart = null;
  if (state.facadeBaseMode) {
    let lastBase = null;
    state.facadeRows.forEach((row, index) => {
      if (!facadeRowHasVisibleSheet(row)) return;
      if (row.params?.kind === 'base') lastBase = index;
    });
    state.facadeBaseHandleRow = lastBase;
  }
  if (state.facadeBlendeMode) {
    let lastBlende = null;
    state.facadeRows.forEach((row, index) => {
      if (!facadeRowHasVisibleSheet(row)) return;
      if (row.params?.kind === 'blende' && !row.params.strip) lastBlende = index;
    });
    state.facadeBlendeHandleRow = lastBlende;
  }
  updateFacadeBaseHandle();
  updateFacadeBlendeHandle();
  clearFacadeMarker();
  rulerGroup.visible = true;
  document.body.classList.add('facade-mode');
  updateFacadeHud();
}

function exitFacadeMode() {
  if (!state.facadeMode) return;
  if (state.facadeChangeAdjust) cancelFacadeChangeAdjust();
  if (state.facadeBlendeDrag) cancelFacadeBlendeDrag();
  state.facadeWallManualMode = false;
  state.facadeWallManualStage = 'first';
  state.facadeWallManual = null;
  clearFacadeManualWallPreview();
  hideFacadeManualHeightPanel();
  state.facadeRoofManualMode = false;
  state.facadeRoofManualStage = 'eave-first';
  state.facadeRoofManual = null;
  clearFacadeManualRoofPreview();
  state.facadeCutMode = false;
  state.facadeCutKind = 'plane';
  state.facadeCutStage = 'plane';
  state.facadeCutRow = null;
  state.facadeCutPlane = null;
  state.facadeOpeningCutPoints = [];
  state.facadeTwoPlaneCutPlanes = [];
  clearFacadeWallCutPreview();
  state.facadeMode = false;
  if (Number.isInteger(state.facadeWallHandleRow)) {
    updateFacadeWallHandle(state.facadeWallHandleRow);
  }
  if (Number.isInteger(state.facadeRoofHandleRow)) {
    updateFacadeRoofHandle(state.facadeRoofHandleRow);
  }
  state.facadeRoofMode = false;
  state.facadeBaseMode = false;
  state.facadeBlendeMode = false;
  state.facadeCapMode = false;
  state.facadeUnderMode = false;
  state.facadeDetailFrameMode = false;
  state.facadeDetailSpanMode = false;
  state.facadeDetailRunMode = false;
  state.facadeDetail4Mode = false;
  state.facadeTorblechMode = false;
  state.facadeTorblendeMode = false;
  const wasCornerPlacement = state.facadeOuterCornerMode || Boolean(state.facadeCornerStart);
  state.facadeOuterCornerMode = false;
  state.facadeCornerStart = null;
  state.facadeGatesMode = false;
  state.facadeGateFirst = null;
  clearFacadeGatePreview();
  if (wasCornerPlacement) clearFacadeSheetOutline();
  state.facadeBaseDrag = null;
  state.facadeStage = 'first';
  state.facadeStart = null;
  clearFacadeMarker();
  clearHoverHighlight();
  rulerCursor.visible = false;
  if (!state.rulerMode) rulerGroup.visible = false;
  document.body.classList.remove('facade-mode');
  updateFacadeHud();
}

function facadePlaneCandidate(hit) {
  if (!hit?.normal) return null;
  const normal = hit.normal.clone();
  normal.y = 0;
  if (normal.lengthSq() < 1e-8) return null;
  normal.normalize();
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, hit.point);
  const project = (point) => {
    const projected = point.clone();
    projected.addScaledVector(normal, -plane.distanceToPoint(projected));
    return projected;
  };
  return {
    normal,
    plane,
    project,
    cameraDistance: Math.abs(plane.distanceToPoint(camera.position)),
  };
}

let facadeManualWallPreview = null;
let facadeManualWallPreviewAt = 0;

function clearFacadeManualWallPreview() {
  if (!facadeManualWallPreview) return;
  facadeManualWallPreview.removeFromParent();
  facadeManualWallPreview.traverse((object) => {
    object.geometry?.dispose?.();
    if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose?.());
    else object.material?.dispose?.();
  });
  facadeManualWallPreview = null;
}

let facadeManualRoofPreview = null;
let facadeManualRoofPreviewAt = 0;

function clearFacadeManualRoofPreview() {
  if (!facadeManualRoofPreview) return;
  facadeManualRoofPreview.removeFromParent();
  facadeManualRoofPreview.traverse((object) => {
    object.geometry?.dispose?.();
    if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose?.());
    else object.material?.dispose?.();
  });
  facadeManualRoofPreview = null;
}

function updateFacadeManualRoofPreview(eaveFrame, roofFrame, force = false) {
  if (!eaveFrame && !roofFrame) {
    clearFacadeManualRoofPreview();
    return;
  }
  const now = performance.now();
  if (!force && now - facadeManualRoofPreviewAt < 30) return;
  facadeManualRoofPreviewAt = now;
  clearFacadeManualRoofPreview();

  const group = new THREE.Group();
  group.name = 'Facade manual roof preview';
  group.renderOrder = 1004;
  const points = [];
  if (roofFrame) {
    const a = roofFrame.origin.clone();
    const b = a.clone().addScaledVector(roofFrame.axisX, roofFrame.width);
    const c = b.clone().addScaledVector(roofFrame.axisY, roofFrame.length);
    const d = a.clone().addScaledVector(roofFrame.axisY, roofFrame.length);
    points.push(a, b, c, a, c, d);
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const fill = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color: 0x67beff,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    fill.renderOrder = 1004;
    group.add(fill);
  }
  const linePoints = roofFrame
    ? (() => {
      const a = roofFrame.origin.clone();
      const b = a.clone().addScaledVector(roofFrame.axisX, roofFrame.width);
      const c = b.clone().addScaledVector(roofFrame.axisY, roofFrame.length);
      const d = a.clone().addScaledVector(roofFrame.axisY, roofFrame.length);
      return [a, b, b, c, c, d, d, a];
    })()
    : [eaveFrame.startPoint.clone(), eaveFrame.endPoint.clone()];
  const lineGeometry = new THREE.BufferGeometry().setFromPoints(linePoints);
  const lines = new THREE.LineSegments(
    lineGeometry,
    new THREE.LineBasicMaterial({
      color: 0x9bdcff,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      toneMapped: false,
    }),
  );
  lines.renderOrder = 1005;
  group.add(lines);
  facadeManualRoofPreview = group;
  scene.add(group);
}

function pickFacadeManualWallPoint(clientX, clientY) {
  return pickFacadePoint(clientX, clientY, { anyElementFirst: true })
    || pickFacadeBasePoint(clientX, clientY);
}

function pickFacadeManualRoofPoint(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;
  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  facadeRaycaster.near = 0;
  facadeRaycaster.far = 1e6;
  const targets = elementPickTargets();
  if (!targets.length) return null;
  const hits = facadeRaycaster.intersectObjects(targets, true);
  for (const rawHit of hits) {
    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;
    const snapped = snapRulerPointDetailed(resolved, clientX, clientY);
    const normal = resolved.face.normal.clone()
      .applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld))
      .normalize();
    return {
      point: snapped.point?.clone?.() || rawHit.point.clone(),
      normal,
      element: facadeElementForHit(rawHit),
      hit: resolved,
      kind: snapped.kind || 'surface',
    };
  }
  return null;
}

function facadeManualRoofEaveFrame(startHit, endHit) {
  if (!startHit?.point || !endHit?.point) return null;
  const raw = new THREE.Vector3(endHit.point.x - startHit.point.x, 0, endHit.point.z - startHit.point.z);
  const width = raw.length();
  if (width < 0.25) return null;
  const axisX = raw.normalize();
  const eaveY = (startHit.point.y + endHit.point.y) / 2;
  const startPoint = new THREE.Vector3(startHit.point.x, eaveY, startHit.point.z);
  const endPoint = new THREE.Vector3(endHit.point.x, eaveY, endHit.point.z);
  return { axisX, width, eaveY, startPoint, endPoint };
}

function projectFacadeManualRoofSlopePoint(eaveFrame, clientX, clientY) {
  if (!eaveFrame) return null;
  const mid = eaveFrame.startPoint.clone()
    .addScaledVector(eaveFrame.axisX, eaveFrame.width / 2);
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
    eaveFrame.axisX.clone().normalize(),
    mid,
  );
  const ray = facadePointerRay(clientX, clientY);
  if (!ray) return null;
  const point = ray.intersectPlane(plane, new THREE.Vector3());
  if (!point) return null;
  return {
    point,
    normal: new THREE.Vector3(0, 1, 0),
    element: null,
    kind: 'plane',
  };
}

function facadeManualRoofFrame(eaveFrame, slopeHit) {
  if (!eaveFrame || !slopeHit?.point) return null;
  const mid = eaveFrame.startPoint.clone()
    .addScaledVector(eaveFrame.axisX, eaveFrame.width / 2);
  const slopeVector = slopeHit.point.clone().sub(mid);
  slopeVector.addScaledVector(eaveFrame.axisX, -slopeVector.dot(eaveFrame.axisX));
  if (slopeVector.lengthSq() < 0.09) return null;
  const length = slopeVector.length();
  const axisY = slopeVector.clone().normalize();
  let axisX = eaveFrame.axisX.clone();
  let axisZ = new THREE.Vector3().crossVectors(axisX, axisY).normalize();
  let origin = eaveFrame.startPoint.clone();
  const outward = slopeHit.normal?.clone?.();
  const flip = outward && outward.lengthSq() > 1e-6
    ? axisZ.dot(outward) < 0
    : axisZ.y < 0;
  if (flip) {
    axisX.negate();
    axisZ.negate();
    origin = eaveFrame.endPoint.clone();
  }
  return {
    origin,
    axisX,
    axisY,
    axisZ,
    width: eaveFrame.width,
    length,
    eaveFrame,
  };
}

function projectFacadeManualSecondPoint(startHit, clientX, clientY) {
  if (!startHit?.normal) return null;
  const ray = facadePointerRay(clientX, clientY);
  if (!ray) return null;
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
    startHit.normal.clone().normalize(),
    startHit.point,
  );
  const point = ray.intersectPlane(plane, new THREE.Vector3());
  if (!point) return null;
  return {
    point,
    normal: startHit.normal.clone(),
    element: startHit.element,
    kind: 'plane',
    hit: null,
  };
}

function facadeManualWallFrame(startHit, endHit) {
  const candidates = [];
  for (const source of [startHit, endHit]) {
    const candidate = facadePlaneCandidate(source);
    if (!candidate) continue;
    if (candidates.some((existing) => (
      Math.abs(existing.plane.distanceToPoint(source.point)) < 0.01
      && Math.abs(existing.normal.dot(candidate.normal)) > 0.999
    ))) continue;
    const first = candidate.project(startHit.point);
    const second = candidate.project(endHit.point);
    const raw = second.clone().sub(first);
    raw.y = 0;
    const length = raw.length();
    if (length < 0.2) continue;
    candidates.push({ ...candidate, first, second, raw, length });
  }
  const best = candidates
    .sort((a, b) => b.length - a.length || a.cameraDistance - b.cameraDistance)[0];
  if (!best) return null;

  const up = new THREE.Vector3(0, 1, 0);
  const axisZ = best.normal.clone().normalize();
  const axisX = best.raw.clone().normalize();
  let startPoint = best.first.clone();
  let endPoint = best.second.clone();
  if (axisX.clone().cross(up).dot(axisZ) < 0) {
    axisX.negate();
    [startPoint, endPoint] = [endPoint, startPoint];
  }
  const origin = new THREE.Vector3(startPoint.x, 0, startPoint.z)
    .addScaledVector(axisZ, FACADE_WALL_STANDOFF);
  const minY = Math.min(startPoint.y, endPoint.y);
  origin.y = minY;
  return {
    startPoint,
    endPoint,
    axisX,
    axisZ,
    length: best.length,
    origin,
    minY,
    bottomProfile: [
      { t: 0, y: startPoint.y },
      { t: best.length, y: endPoint.y },
    ],
  };
}

function updateFacadeManualWallPreview(frame, height, force = false) {
  if (!frame) {
    clearFacadeManualWallPreview();
    return;
  }
  const now = performance.now();
  if (!force && now - facadeManualWallPreviewAt < 30) return;
  facadeManualWallPreviewAt = now;
  clearFacadeManualWallPreview();

  const bottomAt = (t) => new THREE.Vector3(
    frame.origin.x + frame.axisX.x * t,
    facadeBottomAt(frame.bottomProfile, t, frame.minY),
    frame.origin.z + frame.axisX.z * t,
  );
  const b0 = bottomAt(0);
  const b1 = bottomAt(frame.length);
  const t0 = b0.clone().add(new THREE.Vector3(0, height, 0));
  const t1 = b1.clone().add(new THREE.Vector3(0, height, 0));

  const group = new THREE.Group();
  group.name = 'Facade manual wall preview';
  group.renderOrder = 1004;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    b0.x, b0.y, b0.z,
    b1.x, b1.y, b1.z,
    t1.x, t1.y, t1.z,
    b0.x, b0.y, b0.z,
    t1.x, t1.y, t1.z,
    t0.x, t0.y, t0.z,
  ], 3));
  const fill = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: 0x67beff,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  fill.renderOrder = 1004;
  group.add(fill);

  const linePoints = [
    b0, b1, t0, t1, b0, t0, b1, t1,
  ];
  const seam = Math.max(0.5, Number(state.facadeElement?.effectiveWidth) || 1.035);
  const seams = Math.min(200, Math.floor(frame.length / seam));
  for (let index = 1; index < seams; index += 1) {
    const t = index * seam;
    const bottom = bottomAt(t);
    const top = bottom.clone().add(new THREE.Vector3(0, height, 0));
    linePoints.push(bottom, top);
  }
  const positions = [];
  for (let index = 0; index < linePoints.length; index += 1) {
    const point = linePoints[index];
    positions.push(point.x, point.y, point.z);
  }
  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const lines = new THREE.LineSegments(
    lineGeometry,
    new THREE.LineBasicMaterial({
      color: 0x9bdcff,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      toneMapped: false,
    }),
  );
  lines.renderOrder = 1005;
  group.add(lines);

  facadeManualWallPreview = group;
  scene.add(group);
}

function facadeManualHeightFromWorld(frame, point) {
  const t = THREE.MathUtils.clamp(
    (point.x - frame.origin.x) * frame.axisX.x
      + (point.z - frame.origin.z) * frame.axisX.z,
    0,
    frame.length,
  );
  const bottom = facadeBottomAt(frame.bottomProfile, t, frame.minY);
  return THREE.MathUtils.clamp(point.y - bottom, 0.2, 20);
}

function syncFacadeManualHeightInput() {
  if (!dom.facadeHeightInput) return;
  if (document.activeElement === dom.facadeHeightInput) return;
  dom.facadeHeightInput.value = String(Math.round(state.facadeWallManualHeight * 1000));
}

function setFacadeManualWallHeight(value, syncInput = true) {
  const height = THREE.MathUtils.clamp(Number(value) || 0.2, 0.2, 20);
  state.facadeWallManualHeight = height;
  const frame = state.facadeWallManual?.frame || state.facadeWallManual?.previewFrame;
  if (frame) updateFacadeManualWallPreview(frame, height, true);
  if (syncInput) syncFacadeManualHeightInput();
  updateFacadeHud();
}

function showFacadeManualHeightPanel() {
  if (!dom.facadeHeightPanel) return;
  dom.facadeHeightLabel.textContent = t('facadeWallManualHeightLabel');
  dom.facadeHeightUnit.textContent = t('facadeOffsetUnit');
  dom.btnFacadeHeightApply.textContent = t('facadeWallManualHeightApply');
  dom.facadeHeightPanel.hidden = false;
  syncFacadeManualHeightInput();
}

function hideFacadeManualHeightPanel() {
  if (dom.facadeHeightPanel) dom.facadeHeightPanel.hidden = true;
}

function updateFacadeManualWallPointer(clientX, clientY, hit) {
  if (!state.facadeWallManualMode || !state.facadeWallManual) return;
  const stage = state.facadeWallManualStage;
  if (stage === 'second') {
    const endHit = hit || projectFacadeManualSecondPoint(
      state.facadeWallManual.startHit,
      clientX,
      clientY,
    );
    if (!endHit) return;
    const frame = facadeManualWallFrame(state.facadeWallManual.startHit, endHit);
    if (!frame) return;
    state.facadeWallManual.previewFrame = frame;
    updateFacadeManualWallPreview(frame, state.facadeWallManualHeight);
    return;
  }
  if (stage === 'height') {
    const frame = state.facadeWallManual.frame;
    if (!frame) return;
    let point = hit?.point || null;
    if (!point) {
      const ray = facadePointerRay(clientX, clientY);
      if (!ray) return;
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        frame.axisZ,
        frame.origin,
      );
      point = ray.intersectPlane(plane, new THREE.Vector3());
    }
    if (!point) return;
    const height = facadeManualHeightFromWorld(frame, point);
    state.facadeWallManualHeight = height;
    syncFacadeManualHeightInput();
    updateFacadeManualWallPreview(frame, height, true);
    updateFacadeHud();
  }
}

function handleFacadeManualWallClick(clientX, clientY) {
  const stage = state.facadeWallManualStage;
  if (stage === 'height') {
    const frame = state.facadeWallManual?.frame;
    if (!frame) return;
    const hit = pickFacadeManualWallPoint(clientX, clientY);
    if (hit) {
      state.facadeWallManualHeight = facadeManualHeightFromWorld(frame, hit.point);
    }
    confirmFacadeManualWall();
    return;
  }

  let hit = pickFacadeManualWallPoint(clientX, clientY);
  if (!hit && stage === 'second' && state.facadeWallManual?.startHit) {
    hit = projectFacadeManualSecondPoint(
      state.facadeWallManual.startHit,
      clientX,
      clientY,
    );
  }
  if (!hit) {
    toast(t('facadeNoHit'), 'info', 2200);
    return;
  }

  if (stage === 'first') {
    state.facadeWallManual = { startHit: hit };
    state.facadeWallManualStage = 'second';
    state.facadeStage = 'second';
    setFacadeMarker(hit.point);
    updateFacadeHud();
    return;
  }

  if (!state.facadeWallManual?.startHit) {
    state.facadeWallManualStage = 'first';
    state.facadeStage = 'first';
    updateFacadeHud();
    return;
  }

  const frame = facadeManualWallFrame(state.facadeWallManual.startHit, hit);
  if (!frame) {
    toast(t('facadeWallManualTooShort'), 'info', 2600);
    return;
  }
  state.facadeWallManual.frame = frame;
  state.facadeWallManualStage = 'height';
  state.facadeStage = 'height';
  clearFacadeMarker();
  setFacadeMarker(frame.endPoint);
  showFacadeManualHeightPanel();
  updateFacadeManualWallPreview(frame, state.facadeWallManualHeight, true);
  updateFacadeHud();
}

function confirmFacadeManualWall() {
  const frame = state.facadeWallManual?.frame;
  if (!frame) return;
  const height = THREE.MathUtils.clamp(state.facadeWallManualHeight, 0.2, 20);
  const width = state.facadeElement?.width || state.facadeBase?.width || 1.0839;
  const effectiveWidth = state.facadeElement?.effectiveWidth || 1.035;
  const count = Math.max(1, Math.min(200, Math.ceil((frame.length - width) / effectiveWidth) + 1));
  const params = {
    elementId: state.facadeElement?.id || 'wandtrapezblech',
    origin: [frame.origin.x, frame.minY, frame.origin.z],
    axisX: frame.axisX.toArray(),
    axisY: [0, 1, 0],
    axisZ: frame.axisZ.toArray(),
    bottomY: frame.minY,
    offset: 0,
    color: facadeElementColor(state.facadeElement),
    width,
    height: 1,
    effectiveWidth,
    count,
    length: frame.length,
    manualWall: true,
    manualHeight: height,
    bottomProfile: frame.bottomProfile.map((point) => ({ ...point })),
  };

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeRow(params);
    if (!group) return;
    placed = group.children.length;
    state.facadeRows.push({ group, params });
    state.facadeExpandedRows.add(state.facadeRows.length - 1);
    refreshFacadeSheets(true);
  });

  clearFacadeManualWallPreview();
  hideFacadeManualHeightPanel();
  clearFacadeMarker();
  state.facadeWallManualMode = false;
  state.facadeWallManualStage = 'first';
  state.facadeWallManual = null;
  if (placed > 0) toast(t('facadeWallManualPlaced'), 'info', 2600);
  exitFacadeMode();
}

function cancelFacadeManualWall() {
  clearFacadeManualWallPreview();
  hideFacadeManualHeightPanel();
  clearFacadeMarker();
  state.facadeWallManualMode = false;
  state.facadeWallManualStage = 'first';
  state.facadeWallManual = null;
  exitFacadeMode();
}

async function startFacadeManualWallMode(element) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }
  try {
    await ensureFacadeElement(element);
  } catch (error) {
    console.error('Manual wall element failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  state.facadeElement = element;
  closeFacadeOffset();
  setFacadeOpen(false);
  await enterFacadeMode();
  state.facadeWallManualMode = true;
  state.facadeWallManualStage = 'first';
  state.facadeWallManual = null;
  state.facadeWallManualHeight = THREE.MathUtils.clamp(
    Number(state.facadeWallManualHeight) || 3,
    0.2,
    20,
  );
  state.facadeStage = 'first';
  state.facadeStart = null;
  clearFacadeManualWallPreview();
  hideFacadeManualHeightPanel();
  clearFacadeMarker();
  updateFacadeHud();
}

async function startFacadeManualRoofMode(element) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }
  try {
    await ensureFacadeElement(element);
  } catch (error) {
    console.error('Manual roof element failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  state.facadeElement = element;
  closeFacadeOffset();
  setFacadeOpen(false);
  await enterFacadeMode();
  state.facadeRoofManualMode = true;
  state.facadeRoofManualStage = 'eave-first';
  state.facadeRoofManual = null;
  state.facadeStage = 'first';
  state.facadeStart = null;
  clearFacadeManualRoofPreview();
  clearFacadeMarker();
  updateFacadeHud();
}

function updateFacadeManualRoofPointer(clientX, clientY, hit) {
  const manual = state.facadeRoofManual;
  if (!state.facadeRoofManualMode || !manual) return;
  if (state.facadeRoofManualStage === 'eave-second') {
    let endHit = hit;
    if (!endHit?.point) {
      const ray = facadePointerRay(clientX, clientY);
      if (!ray) return;
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -manual.startHit.point.y);
      const point = ray.intersectPlane(plane, new THREE.Vector3());
      if (!point) return;
      endHit = { point, normal: new THREE.Vector3(0, 1, 0), element: null };
    }
    const eaveFrame = facadeManualRoofEaveFrame(manual.startHit, endHit);
    if (!eaveFrame) return;
    manual.previewFrame = eaveFrame;
    updateFacadeManualRoofPreview(eaveFrame, null);
    return;
  }
  if (state.facadeRoofManualStage === 'slope') {
    const slopeHit = hit?.point
      ? hit
      : projectFacadeManualRoofSlopePoint(manual.eaveFrame, clientX, clientY);
    if (!slopeHit) return;
    const frame = facadeManualRoofFrame(manual.eaveFrame, slopeHit);
    if (!frame) return;
    manual.previewFrame = frame;
    updateFacadeManualRoofPreview(manual.eaveFrame, frame);
  }
}

function handleFacadeManualRoofClick(clientX, clientY) {
  const stage = state.facadeRoofManualStage;
  let hit = pickFacadeManualRoofPoint(clientX, clientY);
  if (!hit && stage === 'slope' && state.facadeRoofManual?.eaveFrame) {
    hit = projectFacadeManualRoofSlopePoint(
      state.facadeRoofManual.eaveFrame,
      clientX,
      clientY,
    );
  }
  if (!hit) {
    toast(t('facadeNoHit'), 'info', 2200);
    return;
  }
  if (stage === 'eave-first') {
    state.facadeRoofManual = { startHit: hit };
    state.facadeRoofManualStage = 'eave-second';
    state.facadeStage = 'second';
    setFacadeMarker(hit.point);
    updateFacadeHud();
    return;
  }
  if (stage === 'eave-second') {
    const manual = state.facadeRoofManual;
    if (!manual?.startHit) {
      state.facadeRoofManualStage = 'eave-first';
      updateFacadeHud();
      return;
    }
    const eaveFrame = facadeManualRoofEaveFrame(manual.startHit, hit);
    if (!eaveFrame) {
      toast(t('facadeRoofManualTooShort'), 'info', 2600);
      return;
    }
    manual.eaveFrame = eaveFrame;
    manual.endHit = hit;
    state.facadeRoofManualStage = 'slope';
    state.facadeStage = 'slope';
    clearFacadeMarker();
    setFacadeMarker(eaveFrame.endPoint);
    updateFacadeManualRoofPreview(eaveFrame, null, true);
    updateFacadeHud();
    return;
  }

  const manual = state.facadeRoofManual;
  if (!manual?.eaveFrame) return;
  const frame = facadeManualRoofFrame(manual.eaveFrame, hit);
  if (!frame) {
    toast(t('facadeRoofManualSlopeBad'), 'info', 2600);
    return;
  }
  manual.frame = frame;
  confirmFacadeManualRoof();
}

function confirmFacadeManualRoof() {
  const frame = state.facadeRoofManual?.frame;
  if (!frame) return;
  const sheetWidth = state.facadeElement?.width || state.facadeBase?.width || 1.08;
  const sheetHeight = state.facadeElement?.height || state.facadeBase?.height || 1;
  const effectiveWidth = state.facadeElement?.effectiveWidth || sheetWidth;
  const params = {
    kind: 'roof',
    elementId: state.facadeElement?.id || 'trapezblech',
    origin: frame.origin.toArray(),
    axisX: frame.axisX.toArray(),
    axisY: frame.axisY.toArray(),
    axisZ: frame.axisZ.toArray(),
    width: frame.width,
    length: frame.length,
    sheetWidth,
    sheetHeight,
    effectiveWidth,
    color: facadeElementColor(state.facadeElement),
    offset: 0,
    bottomY: frame.origin.y,
    gable: false,
    manualRoof: true,
    manualOffset: 0,
  };
  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeRoof(params);
    if (!group) return;
    placed = group.children.length;
    const row = { group, params };
    state.facadeRows.push(row);
    state.facadeExpandedRows.add(state.facadeRows.length - 1);
    refreshFacadeSheets(true);
    const sheet = state.facadeSheets.find((item) => item.row === row);
    if (sheet) selectFacadeSheet(sheet);
  });
  clearFacadeManualRoofPreview();
  clearFacadeMarker();
  state.facadeRoofManualMode = false;
  state.facadeRoofManualStage = 'eave-first';
  state.facadeRoofManual = null;
  if (placed > 0) toast(t('facadeRoofManualPlaced'), 'info', 2600);
  exitFacadeMode();
}

function cancelFacadeManualRoof() {
  clearFacadeManualRoofPreview();
  clearFacadeMarker();
  state.facadeRoofManualMode = false;
  state.facadeRoofManualStage = 'eave-first';
  state.facadeRoofManual = null;
  exitFacadeMode();
}

let facadeGatePreviewGroup = null;

function clearFacadeGatePreview() {
  if (!facadeGatePreviewGroup) return;
  facadeGatePreviewGroup.removeFromParent();
  facadeGatePreviewGroup.traverse((object) => {
    object.geometry?.dispose?.();
    if (Array.isArray(object.material)) object.material.forEach((material) => material?.dispose?.());
    else object.material?.dispose?.();
  });
  facadeGatePreviewGroup = null;
}

function updateFacadeGatePreview(first, second) {
  const frame = facadeGateFrame(first, second);
  if (!frame) {
    clearFacadeGatePreview();
    return;
  }
  const info = state.facadeGeometries?.gates;
  if (!info?.geometry || !info.base) return;
  clearFacadeGatePreview();
  const geometry = info.geometry.clone();
  geometry.scale(
    frame.width / Math.max(info.base.width, 1e-6),
    frame.height / Math.max(info.base.height, 1e-6),
    1,
  );
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const material = new THREE.MeshBasicMaterial({
    color: 0x67beff,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(frame.origin);
  mesh.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(frame.axisX, frame.axisY, frame.axisZ),
  );
  mesh.renderOrder = 1004;
  const group = new THREE.Group();
  group.name = 'Facade gates preview';
  group.add(mesh);
  facadeGatePreviewGroup = group;
  scene.add(group);
}

function facadeGateFrame(first, second) {
  if (!first?.boardBox || !second?.boardBox) return null;
  const normalA = first.normal?.clone?.();
  const normalB = second.normal?.clone?.();
  if (!normalA || !normalB) return null;
  normalA.y = 0;
  normalB.y = 0;
  if (!normalA.lengthSq() || !normalB.lengthSq()) return null;
  normalA.normalize();
  normalB.normalize();
  if (normalA.dot(normalB) < 0.5) return null;
  const axisZ = normalA.clone().add(normalB);
  axisZ.y = 0;
  if (axisZ.lengthSq() < 1e-6) return null;
  axisZ.normalize();
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisX = new THREE.Vector3().crossVectors(axisY, axisZ).normalize();
  if (axisX.lengthSq() < 1e-6) return null;

  const boxA = first.boardBox;
  const boxB = second.boardBox;
  const xA = facadeBoxProjection(boxA, axisX);
  const xB = facadeBoxProjection(boxB, axisX);
  let leftEdge = null;
  let rightEdge = null;
  if (xA.max <= xB.min) {
    leftEdge = xA.max;
    rightEdge = xB.min;
  } else if (xB.max <= xA.min) {
    leftEdge = xB.max;
    rightEdge = xA.min;
  }
  if (leftEdge === null || rightEdge === null) return null;
  const width = rightEdge - leftEdge;
  if (!(width >= 0.2)) return null;

  const zA = facadeBoxProjection(boxA, axisZ);
  const zB = facadeBoxProjection(boxB, axisZ);
  const front = Math.max(zA.max, zB.max);
  const minDepth = Math.min(zA.min, zB.min);
  const maxDepth = Math.max(zA.max, zB.max);
  const center = axisX.clone().multiplyScalar((leftEdge + rightEdge) / 2)
    .add(axisZ.clone().multiplyScalar(front));
  const probe = new THREE.Vector3(
    center.x,
    Math.max(boxA.min.y, boxB.min.y),
    center.z,
  );
  const bottomY = findFacadeTorblechConcreteY(probe) ?? state.groundY;
  const selectedTop = Math.max(boxA.max.y, boxB.max.y);

  const topCandidates = [];
  for (const element of state.elements || []) {
    if (!element?.object || !element.object.visible) continue;
    if (!isEffectivelyVisible(element.object)) continue;
    if (element === first.element || element === second.element) continue;
    if (state.facadeConcreteTargets?.includes(element)) continue;
    const box = new THREE.Box3().setFromObject(element.object);
    if (box.isEmpty()) continue;
    const xProj = facadeBoxProjection(box, axisX);
    const overlap = Math.min(xProj.max, rightEdge) - Math.max(xProj.min, leftEdge);
    if (overlap < Math.min(width * 0.5, 0.3)) continue;
    const zProj = facadeBoxProjection(box, axisZ);
    if (zProj.max < minDepth - 0.6 || zProj.min > maxDepth + 0.6) continue;
    if (box.min.y <= bottomY + 0.3) continue;
    topCandidates.push({ box });
  }

  let topY = selectedTop;
  if (topCandidates.length) {
    topCandidates.sort((a, b) => {
      const aAbove = a.box.min.y >= selectedTop - 0.35 ? 0 : 1;
      const bAbove = b.box.min.y >= selectedTop - 0.35 ? 0 : 1;
      if (aAbove !== bAbove) return aAbove - bAbove;
      if (aAbove === 0) return a.box.min.y - b.box.min.y;
      return b.box.min.y - a.box.min.y;
    });
    const chosen = topCandidates[0];
    if (chosen.box.min.y > bottomY + 0.5 && chosen.box.min.y < selectedTop + 2.5) {
      topY = chosen.box.min.y;
    }
  }
  const height = topY - bottomY;
  if (!(height >= 0.2)) return null;

  const info = state.facadeGeometries?.gates;
  const depth = Number(info?.base?.depth) || 0.07;
  const origin = axisX.clone().multiplyScalar(leftEdge)
    .add(axisZ.clone().multiplyScalar(front - depth));
  origin.y = bottomY;

  return {
    origin,
    axisX,
    axisY,
    axisZ,
    width,
    height,
    bottomY,
    topY,
    front,
    depth,
  };
}

function facadeGateParams(frame, element = null) {
  const target = element || state.facadeElement || { id: 'gates', name: 'Ворота' };
  const elementId = target.id || 'gates';
  const colors = facadeGateElementColors(elementId);
  return {
    kind: 'blende',
    elementId,
    origin: frame.origin.toArray(),
    axisX: frame.axisX.toArray(),
    axisY: frame.axisY.toArray(),
    axisZ: frame.axisZ.toArray(),
    width: frame.width,
    height: frame.height,
    rowHeight: frame.height,
    effectiveWidth: frame.width,
    count: 1,
    length: frame.width,
    bottomY: frame.bottomY,
    offset: 0,
    color: colors.Gates || colors.Elements || facadeElementColor(target),
    strip: true,
    cap: true,
    stretch: true,
    gateColors: colors,
  };
}

function createFacadeGateRow(frame, element = null) {
  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const params = facadeGateParams(frame, element);
    const group = buildFacadeAnyRow(params);
    if (!group) return;
    placed = group.children.length;
    state.facadeRows.push({ group, params });
    state.facadeExpandedRows.add(state.facadeRows.length - 1);
    refreshFacadeSheets(true);
  });
  if (placed > 0) toast(t('facadeGatesPlaced'), 'info', 2600);
  else toast(t('facadeBadRow'), 'warn', 2600);
}

function handleFacadeGateClick(clientX, clientY) {
  const hit = pickFacadeGateWoodPoint(clientX, clientY);
  if (!hit) {
    toast(t('facadeGatesNoHit'), 'info', 2400);
    return;
  }
  if (!state.facadeGateFirst) {
    state.facadeGateFirst = hit;
    state.facadeStage = 'second';
    setFacadeMarker(hit.point);
    updateFacadeHud();
    return;
  }
  const frame = facadeGateFrame(state.facadeGateFirst, hit);
  if (!frame) {
    toast(t('facadeGatesBadFrame'), 'info', 2600);
    return;
  }
  const element = state.facadeElement
    || (state.facadeElements || []).find((item) => item.id === 'gates')
    || { id: 'gates', name: 'Ворота' };
  createFacadeGateRow(frame, element);
  state.facadeGateFirst = null;
  state.facadeStage = 'first';
  clearFacadeGatePreview();
  clearFacadeMarker();
  updateFacadeHud();
}

function facadeWallCutPlanes(params) {
  const values = Array.isArray(params?.cutPlanes)
    ? params.cutPlanes
    : (params?.cutPlane ? [params.cutPlane] : []);
  const planes = [];
  for (const value of values) {
    if (!value || !Array.isArray(value.normal) || !Array.isArray(value.point)) continue;
    const normal = new THREE.Vector3().fromArray(value.normal);
    if (normal.lengthSq() < 1e-6) continue;
    normal.normalize();
    const point = new THREE.Vector3().fromArray(value.point);
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z)) {
      continue;
    }
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
    plane.userCut = true;
    planes.push(plane);
  }
  return planes;
}

function pickFacadeCutPlaneAt(clientX, clientY) {
  const objects = [];
  const seen = new Set();
  for (const element of state.elements || []) {
    const object = element?.object;
    if (!object || seen.has(object) || !isEffectivelyVisible(object)) continue;
    seen.add(object);
    objects.push(object);
  }
  if (!objects.length) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;
  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  facadeRaycaster.near = 0;
  facadeRaycaster.far = 1e6;
  const hits = facadeRaycaster.intersectObjects(objects, true);
  for (const hit of hits) {
    if (!hit.face?.normal) continue;
    const normal = hit.face.normal.clone()
      .transformDirection(hit.object.matrixWorld)
      .normalize();
    return { point: hit.point.clone(), normal, hit };
  }
  return null;
}

let facadeCutPreviewGroup = null;
let facadeCutPreviewPlane = null;
let facadeCutPreviewLine = null;
let facadeTwoPlanePreviewGroup = null;
let facadeTwoPlanePreviewEntries = [];
let facadeOpeningPreviewGroup = null;
let facadeOpeningPreviewFill = null;
let facadeOpeningPreviewLine = null;
let facadeOpeningPreviewMarkers = [];

function ensureFacadeCutPreview() {
  if (facadeCutPreviewGroup) return;
  const group = new THREE.Group();
  group.name = 'Facade cut preview';
  group.visible = false;
  group.renderOrder = 1004;

  const planeGeometry = new THREE.PlaneGeometry(1, 1);
  const planeMaterial = new THREE.MeshBasicMaterial({
    color: 0x7fd4ff,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const plane = new THREE.Mesh(planeGeometry, planeMaterial);
  plane.name = 'Facade cut preview plane';
  plane.renderOrder = 1004;
  plane.frustumCulled = false;

  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(planeGeometry),
    new THREE.LineBasicMaterial({
      color: 0x9be7ff,
      transparent: true,
      opacity: 0.72,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  outline.renderOrder = 1005;
  outline.frustumCulled = false;
  plane.add(outline);
  group.add(plane);

  const line = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.98,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  line.name = 'Facade cut preview line';
  line.renderOrder = 1006;
  line.frustumCulled = false;
  group.add(line);

  scene.add(group);
  facadeCutPreviewGroup = group;
  facadeCutPreviewPlane = plane;
  facadeCutPreviewLine = line;
}

function facadeCutPreviewPoints(row, point, normal) {
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
  const points = [];
  const eps = 1e-5;
  const pa = new THREE.Vector3();
  const pb = new THREE.Vector3();
  const pc = new THREE.Vector3();
  row.group.updateMatrixWorld(true);

  for (const mesh of row.group.children) {
    if (!mesh.isMesh || !mesh.userData.facadeSheet || mesh.userData.facadeProxy) continue;
    if (!mesh.visible || !isEffectivelyVisible(mesh)) continue;
    const position = mesh.geometry?.attributes?.position;
    if (!position) continue;
    const index = mesh.geometry.index;
    const triangleCount = index ? index.count : position.count;
    const clipPlanes = Array.isArray(mesh.material?.clippingPlanes)
      ? mesh.material.clippingPlanes
      : [];

    for (let triangle = 0; triangle + 2 < triangleCount; triangle += 3) {
      const ia = index ? index.getX(triangle) : triangle;
      const ib = index ? index.getX(triangle + 1) : triangle + 1;
      const ic = index ? index.getX(triangle + 2) : triangle + 2;
      pa.fromBufferAttribute(position, ia).applyMatrix4(mesh.matrixWorld);
      pb.fromBufferAttribute(position, ib).applyMatrix4(mesh.matrixWorld);
      pc.fromBufferAttribute(position, ic).applyMatrix4(mesh.matrixWorld);
      const da = plane.distanceToPoint(pa);
      const db = plane.distanceToPoint(pb);
      const dc = plane.distanceToPoint(pc);
      if ((da > eps && db > eps && dc > eps) || (da < -eps && db < -eps && dc < -eps)) {
        continue;
      }

      const segment = [];
      const addEdge = (a, b, daValue, dbValue) => {
        if ((daValue > eps && dbValue < -eps) || (daValue < -eps && dbValue > eps)) {
          const t = daValue / (daValue - dbValue);
          segment.push(a.clone().lerp(b, t));
        }
      };
      addEdge(pa, pb, da, db);
      addEdge(pb, pc, db, dc);
      addEdge(pc, pa, dc, da);
      if (segment.length < 2) continue;

      let start = segment[0];
      let end = segment[1];
      let visible = true;
      for (const clip of clipPlanes) {
        const ds = clip.distanceToPoint(start);
        const de = clip.distanceToPoint(end);
        if (ds < -eps && de < -eps) {
          visible = false;
          break;
        }
        if (ds < -eps) {
          const t = ds / (ds - de);
          start = start.clone().lerp(end, t);
        } else if (de < -eps) {
          const t = de / (de - ds);
          end = end.clone().lerp(start, t);
        }
      }
      if (!visible || start.distanceToSquared(end) < 1e-10) continue;
      points.push(start, end);
    }
  }
  return points;
}

function ensureFacadeTwoPlaneCutPreview() {
  if (facadeTwoPlanePreviewGroup) return;
  const group = new THREE.Group();
  group.name = 'Facade two-plane cut preview';
  group.visible = false;
  group.renderOrder = 1004;
  const planeGeometry = new THREE.PlaneGeometry(1, 1);
  const edgesGeometry = new THREE.EdgesGeometry(planeGeometry);
  const colors = [0x7fd4ff, 0xff9f6b];
  const outlineColors = [0x9be7ff, 0xffc49b];
  for (let index = 0; index < 2; index += 1) {
    const plane = new THREE.Mesh(
      planeGeometry,
      new THREE.MeshBasicMaterial({
        color: colors[index],
        transparent: true,
        opacity: 0.15,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    plane.name = `Facade two-plane preview plane ${index + 1}`;
    plane.renderOrder = 1004;
    plane.frustumCulled = false;
    const outline = new THREE.LineSegments(
      edgesGeometry,
      new THREE.LineBasicMaterial({
        color: outlineColors[index],
        transparent: true,
        opacity: 0.72,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    outline.renderOrder = 1005;
    outline.frustumCulled = false;
    plane.add(outline);
    const line = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({
        color: index === 0 ? 0xffd166 : 0xff9f6b,
        transparent: true,
        opacity: 0.98,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    line.name = `Facade two-plane preview line ${index + 1}`;
    line.renderOrder = 1006;
    line.frustumCulled = false;
    group.add(plane, line);
    facadeTwoPlanePreviewEntries.push({ plane, line });
  }
  scene.add(group);
  facadeTwoPlanePreviewGroup = group;
}

function updateFacadeTwoPlaneCutPreview(row, planes) {
  const frame = row ? facadeManualCutFrame(row) : null;
  if (!row || !frame || row.params?.hidden === true || !isEffectivelyVisible(row.group)) {
    if (facadeTwoPlanePreviewGroup) facadeTwoPlanePreviewGroup.visible = false;
    return false;
  }
  ensureFacadeTwoPlaneCutPreview();
  const size = Math.max(1.5, Math.hypot(frame.length, frame.height || frame.width || 0) * 1.3);
  let any = false;
  for (let index = 0; index < 2; index += 1) {
    const entry = facadeTwoPlanePreviewEntries[index];
    const data = Array.isArray(planes) ? planes[index] : null;
    const normal = data?.normal?.clone?.()?.normalize?.();
    if (!entry || !data?.point || !normal || normal.lengthSq() < 1e-8) {
      if (entry) {
        entry.plane.visible = false;
        entry.line.visible = false;
      }
      continue;
    }
    any = true;
    entry.plane.visible = true;
    entry.plane.position.copy(data.point);
    entry.plane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    entry.plane.scale.set(size, size, 1);
    const points = facadeCutPreviewPoints(row, data.point, normal);
    entry.line.geometry.dispose();
    entry.line.geometry = new THREE.BufferGeometry().setFromPoints(points);
    entry.line.visible = points.length > 0;
  }
  facadeTwoPlanePreviewGroup.visible = any;
  if (any) facadeTwoPlanePreviewGroup.updateMatrixWorld(true);
  return any;
}

function ensureFacadeOpeningCutPreview() {
  if (facadeOpeningPreviewGroup) return;
  const group = new THREE.Group();
  group.name = 'Facade opening cut preview';
  group.visible = false;
  group.renderOrder = 1004;
  const fill = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      color: 0xffa94d,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  fill.name = 'Facade opening cut preview fill';
  fill.renderOrder = 1004;
  fill.frustumCulled = false;
  const line = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({
      color: 0xffc078,
      transparent: true,
      opacity: 0.98,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  line.name = 'Facade opening cut preview line';
  line.renderOrder = 1006;
  line.frustumCulled = false;
  const markerGeometry = new THREE.SphereGeometry(0.055, 12, 8);
  const markerMaterial = new THREE.MeshBasicMaterial({
    color: 0xffb25c,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  for (let index = 0; index < 4; index += 1) {
    const marker = new THREE.Mesh(markerGeometry, markerMaterial);
    marker.name = `Facade opening cut point ${index + 1}`;
    marker.renderOrder = 1007;
    marker.frustumCulled = false;
    marker.visible = false;
    group.add(marker);
    facadeOpeningPreviewMarkers.push(marker);
  }
  group.add(fill, line);
  scene.add(group);
  facadeOpeningPreviewGroup = group;
  facadeOpeningPreviewFill = fill;
  facadeOpeningPreviewLine = line;
}

function facadeOpeningBaseFrame(row) {
  const origin = new THREE.Vector3().fromArray(row?.params?.origin || []);
  const axisX = new THREE.Vector3().fromArray(row?.params?.axisX || [1, 0, 0]);
  const axisY = new THREE.Vector3().fromArray(row?.params?.axisY || [0, 1, 0]);
  const axisZ = new THREE.Vector3().fromArray(row?.params?.axisZ || [0, 0, 1]);
  if (axisX.lengthSq() < 1e-8) axisX.set(1, 0, 0);
  if (axisY.lengthSq() < 1e-8) axisY.set(0, 1, 0);
  if (axisZ.lengthSq() < 1e-8) axisZ.set(0, 0, 1);
  axisX.normalize();
  axisY.normalize();
  axisZ.normalize();
  return { origin, axisX, axisY, axisZ };
}

function facadeOpeningLocalToWorld(row, point) {
  const frame = facadeOpeningBaseFrame(row);
  const base = frame.origin.clone()
    .addScaledVector(frame.axisX, point.x)
    .addScaledVector(frame.axisY, point.y);
  return facadeRowTransformPoint(row, base);
}

function facadeRowSheetPointFromClient(row, clientX, clientY) {
  if (!row?.group) return null;
  const ray = facadePointerRay(clientX, clientY);
  if (!ray) return null;
  row.group.updateWorldMatrix(true, true);
  facadeRaycaster.set(ray.origin, ray.direction);
  facadeRaycaster.near = 0;
  facadeRaycaster.far = 1e6;
  const hits = facadeRaycaster.intersectObjects(row.group.children, true);
  for (const hit of hits) {
    const object = hit.object;
    if (!object?.isMesh || !object.userData?.facadeSheet) continue;
    if (!object.visible || !isEffectivelyVisible(object)) continue;
    const planes = Array.isArray(object.material?.clippingPlanes)
      ? object.material.clippingPlanes
      : [];
    if (planes.some((plane) => plane.distanceToPoint(hit.point) < -1e-5)) continue;
    return hit.point.clone();
  }
  return null;
}

function facadeRowPlanePointFromClient(row, clientX, clientY) {
  if (!row) return null;
  const frame = facadeOpeningBaseFrame(row);
  const ray = facadeRowBaseRay(row, clientX, clientY);
  if (!ray) return null;
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(frame.axisZ, frame.origin);
  const basePoint = ray.intersectPlane(plane, new THREE.Vector3());
  if (!basePoint) return null;
  return facadeRowTransformPoint(row, basePoint);
}

function facadeRowKeepSidePointFromClient(row, clientX, clientY) {
  return facadeRowSheetPointFromClient(row, clientX, clientY)
    || facadeRowPlanePointFromClient(row, clientX, clientY);
}

function updateFacadeOpeningCutPreview(row, points, hoverPoint = null) {
  if (!row || row.params?.hidden === true || !isEffectivelyVisible(row.group)) {
    if (facadeOpeningPreviewGroup) facadeOpeningPreviewGroup.visible = false;
    return false;
  }
  ensureFacadeOpeningCutPreview();
  const committed = Array.isArray(points)
    ? points.filter((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y))
    : [];
  const display = committed.map((point) => facadeOpeningLocalToWorld(row, point));
  if (hoverPoint && committed.length < 4
    && Number.isFinite(hoverPoint.x) && Number.isFinite(hoverPoint.y)) {
    display.push(facadeOpeningLocalToWorld(row, hoverPoint));
  }
  for (let index = 0; index < facadeOpeningPreviewMarkers.length; index += 1) {
    const marker = facadeOpeningPreviewMarkers[index];
    const point = display[index];
    marker.visible = Boolean(point);
    if (point) marker.position.copy(point);
  }
  const linePositions = [];
  for (let index = 0; index + 1 < display.length; index += 1) {
    linePositions.push(...display[index].toArray(), ...display[index + 1].toArray());
  }
  if (committed.length >= 3 && display.length === 4) {
    linePositions.push(...display[3].toArray(), ...display[0].toArray());
  }
  facadeOpeningPreviewLine.geometry.dispose();
  const lineGeometry = new THREE.BufferGeometry();
  if (linePositions.length) {
    lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  }
  facadeOpeningPreviewLine.geometry = lineGeometry;
  facadeOpeningPreviewLine.visible = linePositions.length > 0;

  const fillPositions = [];
  if (display.length >= 3) {
    const center = new THREE.Vector3();
    for (const point of display) center.add(point);
    center.multiplyScalar(1 / display.length);
    for (let index = 0; index < display.length; index += 1) {
      const a = display[index];
      const b = display[(index + 1) % display.length];
      fillPositions.push(...center.toArray(), ...a.toArray(), ...b.toArray());
    }
  }
  facadeOpeningPreviewFill.geometry.dispose();
  const fillGeometry = new THREE.BufferGeometry();
  if (fillPositions.length) {
    fillGeometry.setAttribute('position', new THREE.Float32BufferAttribute(fillPositions, 3));
  }
  facadeOpeningPreviewFill.geometry = fillGeometry;
  facadeOpeningPreviewFill.visible = fillPositions.length > 0;

  const any = display.length > 0;
  facadeOpeningPreviewGroup.visible = any;
  if (any) facadeOpeningPreviewGroup.updateMatrixWorld(true);
  return any;
}

function pickFacadeOpeningCutPointAt(clientX, clientY) {
  const row = state.facadeRows[state.facadeCutRow];
  if (!row) return null;
  const frame = facadeOpeningBaseFrame(row);
  const manualHit = row.params?.kind === 'roof'
    ? pickFacadeManualRoofPoint(clientX, clientY)
    : pickFacadeManualWallPoint(clientX, clientY);
  let basePoint = null;
  let worldPoint = null;
  let hit = null;
  let kind = 'plane';
  if (manualHit?.point) {
    basePoint = facadeRowBasePoint(row, manualHit.point);
    worldPoint = manualHit.point.clone();
    hit = manualHit.hit || null;
    kind = manualHit.kind || 'surface';
  } else {
    const ray = facadeRowBaseRay(row, clientX, clientY);
    if (!ray) return null;
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(frame.axisZ, frame.origin);
    basePoint = ray.intersectPlane(plane, new THREE.Vector3());
    if (!basePoint) return null;
    worldPoint = facadeRowTransformPoint(row, basePoint);
  }
  const relative = basePoint.clone().sub(frame.origin);
  const point = new THREE.Vector2(relative.dot(frame.axisX), relative.dot(frame.axisY));
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  return { point, worldPoint, hit, kind };
}

function handleFacadeOpeningCutClick(clientX, clientY) {
  const row = state.facadeRows[state.facadeCutRow];
  if (!row) return;
  const hit = pickFacadeOpeningCutPointAt(clientX, clientY);
  if (!hit) {
    toast(t('facadeOpeningCutNoHit'), 'info', 2400);
    return;
  }
  const points = Array.isArray(state.facadeOpeningCutPoints)
    ? state.facadeOpeningCutPoints
    : [];
  if (points.some((point) => point.distanceTo(hit.point) < 0.01)) {
    toast(t('facadeOpeningCutDuplicate'), 'info', 2200);
    return;
  }
  points.push(hit.point.clone());
  state.facadeOpeningCutPoints = points;
  setFacadeMarker(hit.worldPoint);
  if (points.length < 4) {
    updateFacadeOpeningCutPreview(row, points, null);
    updateFacadeHud();
    return;
  }
  const polygon = normalizeFacadeOpeningPolygon(points);
  if (!polygon) {
    points.pop();
    updateFacadeOpeningCutPreview(row, points, null);
    updateFacadeHud();
    toast(t('facadeOpeningCutBadShape'), 'warn', 2800);
    return;
  }
  applyFacadeOpeningCut(state.facadeCutRow, polygon);
}

function applyFacadeOpeningCut(rowIndex, points) {
  const row = state.facadeRows[rowIndex];
  if (!row || !facadeRowSupportsOpeningCut(row)) return false;
  const polygon = normalizeFacadeOpeningPolygon(points);
  if (!polygon) return false;
  const before = cloneFacadeParams(row.params);
  const finalParams = cloneFacadeParams(row.params);
  const current = Array.isArray(finalParams.openingCuts) ? finalParams.openingCuts : [];
  const nextPoints = polygon.map((point) => [point.x, point.y]);
  const duplicate = current.some((value) => {
    const existing = normalizeFacadeOpeningPolygon(value?.points);
    if (!existing) return false;
    return existing.every((point, index) => (
      Math.hypot(point.x - nextPoints[index][0], point.y - nextPoints[index][1]) < 1e-4
    ));
  });
  if (!duplicate) current.push({ points: nextPoints });
  finalParams.openingCuts = current;
  replaceFacadeManualCutRow(rowIndex, before);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeManualCutRow(rowIndex, finalParams);
  });
  if (state.facadeCutMode && state.facadeCutKind === 'opening') {
    state.facadeCutStage = 'points';
    state.facadeCutRow = rowIndex;
    state.facadeOpeningCutPoints = [];
    state.facadeCutPlane = null;
    state.facadeTwoPlaneCutPlanes = [];
    clearFacadeMarker();
    clearFacadeWallCutPreview();
    hideRulerCursor();
    updateFacadeHud();
  } else {
    updateFacadeEditHandles();
  }
  toast(`${t('facadeOpeningCutApplied')} · ${current.length}`, 'info', 2600);
  return true;
}

function removeFacadeOpeningCuts(rowIndex) {
  const row = state.facadeRows[rowIndex];
  const hasOpenings = Array.isArray(row?.params?.openingCuts)
    && row.params.openingCuts.length > 0;
  if (!row || !hasOpenings) return;
  const before = cloneFacadeParams(row.params);
  const finalParams = cloneFacadeParams(row.params);
  delete finalParams.openingCuts;
  replaceFacadeManualCutRow(rowIndex, before);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeManualCutRow(rowIndex, finalParams);
  });
  if (state.facadeCutMode && state.facadeCutKind === 'opening') {
    state.facadeOpeningCutPoints = [];
    clearFacadeWallCutPreview();
    hideRulerCursor();
    updateFacadeHud();
  } else {
    updateFacadeEditHandles();
  }
  toast(t('facadeOpeningCutRemoved'), 'info', 2400);
}

function facadeTwoPlaneCutNormals(first, second) {
  if (!first?.normal || !first?.point || !second?.normal || !second?.point) return null;
  const firstNormal = first.normal.clone();
  const secondNormal = second.normal.clone();
  if (firstNormal.lengthSq() < 1e-8 || secondNormal.lengthSq() < 1e-8) return null;
  firstNormal.normalize();
  secondNormal.normalize();
  // Two roof slopes meet at the ridge; parallel slopes cannot form a triangle.
  if (Math.abs(firstNormal.dot(secondNormal)) > 0.9995) return null;
  if (Math.abs(firstNormal.y) < 1e-4 || Math.abs(secondNormal.y) < 1e-4) return null;
  return [firstNormal, secondNormal];
}

function facadeTwoPlaneGableCutPlanes(first, second) {
  const normals = facadeTwoPlaneCutNormals(first, second);
  if (!normals) return null;
  const [firstNormal, secondNormal] = normals;
  if (firstNormal.y > 0) firstNormal.negate();
  if (secondNormal.y > 0) secondNormal.negate();
  return [
    { normal: firstNormal, point: first.point.clone() },
    { normal: secondNormal, point: second.point.clone() },
  ];
}

function handleFacadeTwoPlaneCutClick(clientX, clientY) {
  const row = state.facadeRows[state.facadeCutRow];
  if (!row) return;
  if (!['first-plane', 'second-plane', 'side'].includes(state.facadeCutStage)) {
    state.facadeCutStage = 'first-plane';
    state.facadeTwoPlaneCutPlanes = [];
  }
  if (state.facadeCutStage === 'side') {
    const locked = state.facadeTwoPlaneCutPlanes || [];
    if (locked.length < 2) {
      state.facadeCutStage = 'first-plane';
      state.facadeTwoPlaneCutPlanes = [];
      updateFacadeHud();
      return;
    }
    const normals = facadeTwoPlaneCutNormals(locked[0], locked[1]);
    if (!normals) {
      toast(t('facadeTwoPlaneCutBadSlopes'), 'info', 2800);
      state.facadeCutStage = 'first-plane';
      state.facadeTwoPlaneCutPlanes = [];
      updateFacadeHud();
      return;
    }
    // Pick the kept side on the actual visible row sheet first (its corrugated
    // face can sit several centimetres in front of the row plane and shift far
    // along the wall at a grazing viewing angle), then fall back to the row plane.
    const keepPoint = facadeRowKeepSidePointFromClient(row, clientX, clientY)
      || pickFacadeCutPlaneAt(clientX, clientY)?.point
      || null;
    if (!keepPoint) {
      toast(t('facadeWallCutNoSide'), 'info', 2400);
      return;
    }
    const distances = locked.map((plane, index) => (
      normals[index].dot(keepPoint.clone().sub(plane.point))
    ));
    if (distances.some((distance) => Math.abs(distance) < 0.02)) {
      toast(t('facadeWallCutNoSide'), 'info', 2400);
      return;
    }
    const wedgePlanes = facadeTwoPlaneGableCutPlanes(locked[0], locked[1]);
    if (!wedgePlanes) {
      toast(t('facadeTwoPlaneCutBadSlopes'), 'info', 2800);
      return;
    }
    // Downward-oriented planes define the roof gable wedge: below both slopes.
    // Clicking inside that wedge keeps it; clicking outside (for example on a
    // wall row above the roof) removes the wedge and keeps everything outside.
    const insideGableWedge = wedgePlanes.every((plane) => (
      plane.normal.dot(keepPoint.clone().sub(plane.point)) > 0
    ));
    if (insideGableWedge || !facadeRowSupportsCutWedge(row)) {
      const planes = locked.map((plane, index) => ({
        normal: normals[index].multiplyScalar(Math.sign(distances[index])),
        point: plane.point.clone(),
      }));
      applyFacadeTwoPlaneCut(state.facadeCutRow, planes[0], planes[1]);
      return;
    }
    if (!applyFacadeTwoPlaneExclusionCut(state.facadeCutRow, wedgePlanes)) {
      toast(t('facadeTwoPlaneCutBadSlopes'), 'info', 2800);
    }
    return;
  }

  const hit = pickFacadeCutPlaneAt(clientX, clientY);
  if (!hit) {
    toast(t('facadeWallCutNoHit'), 'info', 2400);
    return;
  }
  if (state.facadeCutStage === 'first-plane') {
    state.facadeTwoPlaneCutPlanes = [{
      normal: hit.normal.clone().normalize(),
      point: hit.point.clone(),
    }];
    state.facadeCutStage = 'second-plane';
    setFacadeMarker(hit.point);
    updateFacadeTwoPlaneCutPreview(row, state.facadeTwoPlaneCutPlanes);
    updateFacadeHud();
    return;
  }

  const first = state.facadeTwoPlaneCutPlanes?.[0] || null;
  if (!first) {
    state.facadeCutStage = 'first-plane';
    state.facadeTwoPlaneCutPlanes = [];
    updateFacadeHud();
    return;
  }
  const next = {
    normal: hit.normal.clone().normalize(),
    point: hit.point.clone(),
  };
  if (!facadeTwoPlaneCutNormals(first, next)) {
    toast(t('facadeTwoPlaneCutBadSlopes'), 'info', 2800);
    updateFacadeTwoPlaneCutPreview(row, [first, null]);
    updateFacadeHud();
    return;
  }
  state.facadeTwoPlaneCutPlanes = [first, next];
  state.facadeCutStage = 'side';
  setFacadeMarker(hit.point);
  updateFacadeTwoPlaneCutPreview(row, state.facadeTwoPlaneCutPlanes);
  updateFacadeHud();
}

function applyFacadeTwoPlaneCut(rowIndex, firstPlane, secondPlane) {
  const row = state.facadeRows[rowIndex];
  if (!row) return false;
  const before = cloneFacadeParams(row.params);
  const finalParams = cloneFacadeParams(row.params);
  const current = Array.isArray(finalParams.cutPlanes)
    ? finalParams.cutPlanes
    : (finalParams.cutPlane ? [finalParams.cutPlane] : []);
  for (const plane of [firstPlane, secondPlane]) {
    if (!plane?.normal || !plane?.point) continue;
    const next = facadeWallCutPlaneData(plane);
    if (!facadeWallCutPlaneIsDuplicate(current, next)) current.push(next);
  }
  finalParams.cutPlanes = current;
  delete finalParams.cutPlane;
  replaceFacadeManualCutRow(rowIndex, before);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeManualCutRow(rowIndex, finalParams);
  });
  state.facadeCutMode = true;
  state.facadeCutKind = 'two-plane';
  state.facadeCutStage = 'first-plane';
  state.facadeCutRow = rowIndex;
  state.facadeCutPlane = null;
  state.facadeTwoPlaneCutPlanes = [];
  state.facadeOpeningCutPoints = [];
  clearFacadeMarker();
  clearFacadeWallCutPreview();
  hideRulerCursor();
  updateFacadeHud();
  toast(`${t('facadeWallCutApplied')} · ${current.length}`, 'info', 2600);
  return true;
}

function applyFacadeTwoPlaneExclusionCut(rowIndex, wedgePlanes) {
  const row = state.facadeRows[rowIndex];
  if (!row || !facadeRowSupportsCutWedge(row)) return false;
  const polygon = facadeCutWedgeLocalPolygon(row, wedgePlanes);
  if (!polygon) return false;
  const before = cloneFacadeParams(row.params);
  const finalParams = cloneFacadeParams(row.params);
  const current = Array.isArray(finalParams.cutWedges) ? finalParams.cutWedges : [];
  const nextPoints = polygon.map((point) => [point.x, point.y]);
  const duplicate = current.some((value) => {
    const existing = normalizeFacadeCutWedgePolygon(value?.points);
    if (!existing || existing.length !== polygon.length) return false;
    return existing.every((point, index) => (
      Math.hypot(point.x - nextPoints[index][0], point.y - nextPoints[index][1]) < 1e-4
    ));
  });
  if (!duplicate) current.push({ points: nextPoints });
  finalParams.cutWedges = current;
  replaceFacadeManualCutRow(rowIndex, before);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeManualCutRow(rowIndex, finalParams);
  });
  state.facadeCutMode = true;
  state.facadeCutKind = 'two-plane';
  state.facadeCutStage = 'first-plane';
  state.facadeCutRow = rowIndex;
  state.facadeCutPlane = null;
  state.facadeTwoPlaneCutPlanes = [];
  state.facadeOpeningCutPoints = [];
  clearFacadeMarker();
  clearFacadeWallCutPreview();
  hideRulerCursor();
  updateFacadeHud();
  const planeCount = (Array.isArray(finalParams.cutPlanes) ? finalParams.cutPlanes.length : 0)
    + current.length * 2;
  toast(`${t('facadeWallCutApplied')} · ${planeCount}`, 'info', 2600);
  return true;
}

function facadeManualCutFrame(row) {
  if (row?.params?.manualWall === true) return facadeWallRowFrame(row);
  if (row?.params?.manualRoof === true) return facadeRoofRowFrame(row);
  if (!row?.group) return null;
  const box = new THREE.Box3().setFromObject(row.group);
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  return {
    length: Math.max(size.x, size.z, 0.5),
    height: Math.max(size.y, 0.5),
  };
}

function replaceFacadeManualCutRow(rowIndex, params) {
  return replaceFacadeAnyRow(rowIndex, params);
}

function showFacadeWallCutPreview(point, normal) {
  const row = state.facadeRows[state.facadeCutRow];
  const frame = facadeManualCutFrame(row);
  if (!row || !frame || !point || !normal) return false;
  if (row.params?.hidden === true || !isEffectivelyVisible(row.group)) {
    clearFacadeWallCutPreview();
    return false;
  }
  ensureFacadeCutPreview();
  const unitNormal = normal.clone().normalize();
  if (unitNormal.lengthSq() < 1e-8) return false;
  const size = Math.max(1.5, Math.hypot(frame.length, frame.height || frame.width || 0) * 1.3);
  facadeCutPreviewGroup.visible = true;
  facadeCutPreviewPlane.position.copy(point);
  facadeCutPreviewPlane.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    unitNormal,
  );
  facadeCutPreviewPlane.scale.set(size, size, 1);

  const points = facadeCutPreviewPoints(row, point, unitNormal);
  facadeCutPreviewLine.geometry.dispose();
  facadeCutPreviewLine.geometry = new THREE.BufferGeometry().setFromPoints(points);
  facadeCutPreviewLine.visible = points.length > 0;
  facadeCutPreviewGroup.updateMatrixWorld(true);
  return true;
}

function clearFacadeWallCutPreview() {
  clearHoverHighlight();
  if (facadeCutPreviewGroup) {
    facadeCutPreviewGroup.visible = false;
    if (facadeCutPreviewLine) {
      facadeCutPreviewLine.geometry.dispose();
      facadeCutPreviewLine.geometry = new THREE.BufferGeometry();
      facadeCutPreviewLine.visible = false;
    }
  }
  if (facadeTwoPlanePreviewGroup) facadeTwoPlanePreviewGroup.visible = false;
  if (facadeOpeningPreviewGroup) {
    facadeOpeningPreviewGroup.visible = false;
    if (facadeOpeningPreviewFill) {
      facadeOpeningPreviewFill.geometry.dispose();
      facadeOpeningPreviewFill.geometry = new THREE.BufferGeometry();
      facadeOpeningPreviewFill.visible = false;
    }
    if (facadeOpeningPreviewLine) {
      facadeOpeningPreviewLine.geometry.dispose();
      facadeOpeningPreviewLine.geometry = new THREE.BufferGeometry();
      facadeOpeningPreviewLine.visible = false;
    }
    for (const marker of facadeOpeningPreviewMarkers) marker.visible = false;
  }
}

function updateFacadeOpeningCutCursor(clientX, clientY) {
  const row = state.facadeRows[state.facadeCutRow];
  if (!row) return;
  const points = Array.isArray(state.facadeOpeningCutPoints)
    ? state.facadeOpeningCutPoints
    : [];
  const hit = pickFacadeOpeningCutPointAt(clientX, clientY);
  if (!hit) {
    clearHoverHighlight();
    hideRulerCursor();
    updateFacadeOpeningCutPreview(row, points, null);
    return;
  }
  if (hit.hit) highlightHitFace(hit.hit);
  else clearHoverHighlight();
  positionRulerCursor(hit.worldPoint);
  rulerCursor.material = hit.kind === 'vertex'
    ? rulerVertexCursorMaterial
    : hit.kind === 'edge'
      ? rulerEdgeCursorMaterial
      : rulerSurfaceCursorMaterial;
  rulerCursor.visible = true;
  updateFacadeOpeningCutPreview(row, points, hit.point);
}

function updateFacadeTwoPlaneCutCursor(clientX, clientY) {
  const row = state.facadeRows[state.facadeCutRow];
  if (!row) return;
  const locked = Array.isArray(state.facadeTwoPlaneCutPlanes)
    ? state.facadeTwoPlaneCutPlanes
    : [];
  if (state.facadeCutStage === 'side') {
    const hit = pickFacadeCutPlaneAt(clientX, clientY);
    if (hit?.hit) highlightHitFace(hit.hit);
    else clearHoverHighlight();
    const rowPoint = facadeRowKeepSidePointFromClient(row, clientX, clientY);
    if (rowPoint) {
      positionRulerCursor(rowPoint);
      rulerCursor.material = rulerSurfaceCursorMaterial;
      rulerCursor.visible = true;
    } else {
      hideRulerCursor();
    }
    updateFacadeTwoPlaneCutPreview(row, [locked[0] || null, locked[1] || null]);
    return;
  }
  const hit = pickFacadeCutPlaneAt(clientX, clientY);
  if (!hit) {
    clearHoverHighlight();
    hideRulerCursor();
    updateFacadeTwoPlaneCutPreview(row, [locked[0] || null, locked[1] || null]);
    return;
  }
  highlightHitFace(hit.hit);
  positionRulerCursor(hit.point);
  rulerCursor.material = rulerSurfaceCursorMaterial;
  rulerCursor.visible = true;
  const entries = [locked[0] || null, locked[1] || null];
  if (state.facadeCutStage === 'first-plane') entries[0] = { point: hit.point, normal: hit.normal };
  else if (state.facadeCutStage === 'second-plane') entries[1] = { point: hit.point, normal: hit.normal };
  updateFacadeTwoPlaneCutPreview(row, entries);
}

function updateFacadeWallCutCursor(clientX, clientY) {
  if (!state.facadeCutMode) return;
  if (state.facadeCutKind === 'opening') {
    updateFacadeOpeningCutCursor(clientX, clientY);
    return;
  }
  if (state.facadeCutKind === 'two-plane') {
    updateFacadeTwoPlaneCutCursor(clientX, clientY);
    return;
  }
  const hit = pickFacadeCutPlaneAt(clientX, clientY);
  if (!hit) {
    if (state.facadeCutStage === 'plane' || state.facadeCutStage === 'side') {
      clearFacadeWallCutPreview();
    }
    clearHoverHighlight();
    hideRulerCursor();
    return;
  }
  highlightHitFace(hit.hit);
  positionRulerCursor(hit.point);
  rulerCursor.material = rulerSurfaceCursorMaterial;
  rulerCursor.visible = true;
  if (state.facadeCutStage === 'plane') {
    showFacadeWallCutPreview(hit.point, hit.normal);
  }
}

function startFacadeCutSession(rowIndex, kind, stage) {
  const row = state.facadeRows[rowIndex];
  if (!row) return false;
  clearFacadeManualWallPreview();
  hideFacadeManualHeightPanel();
  clearFacadeMarker();
  clearFacadeWallCutPreview();
  hideRulerCursor();
  state.facadeWallManualMode = false;
  state.facadeRoofMode = false;
  state.facadeBaseMode = false;
  state.facadeBlendeMode = false;
  state.facadeCapMode = false;
  state.facadeUnderMode = false;
  state.facadeDetailFrameMode = false;
  state.facadeDetailSpanMode = false;
  state.facadeDetailRunMode = false;
  state.facadeDetail4Mode = false;
  state.facadeTorblechMode = false;
  state.facadeTorblendeMode = false;
  state.facadeOuterCornerMode = false;
  state.facadeCornerStart = null;
  state.facadeCutMode = true;
  state.facadeCutKind = kind;
  state.facadeCutStage = stage;
  state.facadeCutRow = rowIndex;
  state.facadeCutPlane = null;
  state.facadeOpeningCutPoints = [];
  state.facadeTwoPlaneCutPlanes = [];
  state.facadeMode = true;
  state.facadeStage = 'first';
  state.facadeStart = null;
  document.body.classList.add('facade-mode');
  rulerGroup.visible = true;
  updateFacadeEditHandles();
  setFacadePanelOpen(false);
  updateFacadeHud();
  return true;
}

function startFacadeWallCut(rowIndex) {
  if (!state.facadeRows[rowIndex]) return;
  startFacadeCutSession(rowIndex, 'plane', 'plane');
}

function startFacadeOpeningCut(rowIndex) {
  const row = state.facadeRows[rowIndex];
  if (!row) return;
  if (!facadeRowSupportsOpeningCut(row)) {
    toast(t('facadeOpeningCutUnavailable'), 'warn', 3000);
    return;
  }
  startFacadeCutSession(rowIndex, 'opening', 'points');
}

function startFacadeTwoPlaneCut(rowIndex) {
  if (!state.facadeRows[rowIndex]) return;
  startFacadeCutSession(rowIndex, 'two-plane', 'first-plane');
}

function handleFacadeWallCutClick(clientX, clientY) {
  if (state.facadeCutKind === 'opening') {
    handleFacadeOpeningCutClick(clientX, clientY);
    return;
  }
  if (state.facadeCutKind === 'two-plane') {
    handleFacadeTwoPlaneCutClick(clientX, clientY);
    return;
  }
  const hit = pickFacadeCutPlaneAt(clientX, clientY);
  if (!hit) {
    toast(t('facadeWallCutNoHit'), 'info', 2400);
    return;
  }
  if (state.facadeCutStage === 'plane') {
    state.facadeCutPlane = {
      normal: hit.normal.clone(),
      point: hit.point.clone(),
    };
    state.facadeCutStage = 'side';
    setFacadeMarker(hit.point);
    showFacadeWallCutPreview(hit.point, hit.normal);
    updateFacadeHud();
    return;
  }

  const plane = state.facadeCutPlane;
  if (!plane) {
    state.facadeCutStage = 'plane';
    updateFacadeHud();
    return;
  }
  const signed = plane.normal.dot(hit.point.clone().sub(plane.point));
  if (Math.abs(signed) < 0.02) {
    toast(t('facadeWallCutNoSide'), 'info', 2400);
    return;
  }
  applyFacadeWallCut(state.facadeCutRow, {
    normal: plane.normal.clone().multiplyScalar(Math.sign(signed)),
    point: plane.point.clone(),
  });
}

function facadeWallCutPlaneData(plane) {
  return {
    normal: plane.normal.clone().normalize().toArray(),
    point: plane.point.clone().toArray(),
  };
}

function facadeWallCutPlaneIsDuplicate(list, candidate) {
  const normal = new THREE.Vector3().fromArray(candidate.normal).normalize();
  const point = new THREE.Vector3().fromArray(candidate.point);
  return list.some((value) => {
    if (!Array.isArray(value?.normal) || !Array.isArray(value?.point)) return false;
    const otherNormal = new THREE.Vector3().fromArray(value.normal);
    if (otherNormal.lengthSq() < 1e-8) return false;
    otherNormal.normalize();
    if (normal.dot(otherNormal) < 0.9999) return false;
    const otherPoint = new THREE.Vector3().fromArray(value.point);
    return Math.abs(normal.dot(otherPoint.sub(point))) < 1e-4;
  });
}

function applyFacadeWallCut(rowIndex, plane) {
  const row = state.facadeRows[rowIndex];
  if (!row) return;
  const before = cloneFacadeParams(row.params);
  const finalParams = cloneFacadeParams(row.params);
  const current = Array.isArray(finalParams.cutPlanes)
    ? finalParams.cutPlanes
    : (finalParams.cutPlane ? [finalParams.cutPlane] : []);
  const next = facadeWallCutPlaneData(plane);
  if (!facadeWallCutPlaneIsDuplicate(current, next)) current.push(next);
  finalParams.cutPlanes = current;
  delete finalParams.cutPlane;
  replaceFacadeManualCutRow(rowIndex, before);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeManualCutRow(rowIndex, finalParams);
  });
  state.facadeCutMode = true;
  state.facadeCutKind = 'plane';
  state.facadeCutStage = 'plane';
  state.facadeCutRow = rowIndex;
  state.facadeCutPlane = null;
  state.facadeOpeningCutPoints = [];
  state.facadeTwoPlaneCutPlanes = [];
  clearFacadeMarker();
  clearFacadeWallCutPreview();
  hideRulerCursor();
  updateFacadeHud();
  toast(`${t('facadeWallCutApplied')} · ${current.length}`, 'info', 2600);
}

function removeFacadeWallCuts(rowIndex) {
  const row = state.facadeRows[rowIndex];
  const hasCuts = (Array.isArray(row?.params?.cutPlanes)
    ? row.params.cutPlanes.length > 0
    : Boolean(row?.params?.cutPlane))
    || (Array.isArray(row?.params?.cutWedges) && row.params.cutWedges.length > 0);
  if (!row || !hasCuts) return;
  const before = cloneFacadeParams(row.params);
  const finalParams = cloneFacadeParams(row.params);
  delete finalParams.cutPlanes;
  delete finalParams.cutPlane;
  delete finalParams.cutWedges;
  replaceFacadeManualCutRow(rowIndex, before);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeManualCutRow(rowIndex, finalParams);
  });
  if (state.facadeCutMode) {
    clearFacadeWallCutPreview();
    hideRulerCursor();
  } else {
    updateFacadeEditHandles();
  }
  toast(t('facadeWallCutRemoved'), 'info', 2400);
}

function removeFacadeWallCut(rowIndex) {
  removeFacadeWallCuts(rowIndex);
}

function cancelFacadeWallCut() {
  if (!state.facadeCutMode) return;
  const rowIndex = state.facadeCutRow;
  state.facadeCutMode = false;
  state.facadeCutKind = 'plane';
  state.facadeCutStage = 'plane';
  state.facadeCutRow = null;
  state.facadeCutPlane = null;
  state.facadeOpeningCutPoints = [];
  state.facadeTwoPlaneCutPlanes = [];
  clearFacadeMarker();
  clearFacadeWallCutPreview();
  hideRulerCursor();
  const sheet = Number.isInteger(rowIndex)
    ? state.facadeSheets.find((item) => item.rowIndex === rowIndex)
    : null;
  if (sheet) {
    selectFacadeSheet(sheet);
    updateFacadeHud();
    return;
  }
  if (state.facadeMode) exitFacadeMode();
  else updateFacadeHud();
}

function handleFacadeClick(clientX, clientY, options = {}) {
  if (state.facadeCutMode) {
    handleFacadeWallCutClick(clientX, clientY);
    return;
  }
  if (state.facadeWallManualMode) {
    handleFacadeManualWallClick(clientX, clientY);
    return;
  }
  if (state.facadeRoofManualMode) {
    handleFacadeManualRoofClick(clientX, clientY);
    return;
  }
  if (state.facadeGatesMode) {
    handleFacadeGateClick(clientX, clientY);
    return;
  }

  if (state.facadeRoofMode) {
    const hit = pickFacadeRoofPoint(clientX, clientY);
    if (!hit) {
      const key = (state.facadePurlinTargets || []).length >= 4
        ? 'facadeRoofNoPurlin'
        : 'facadeRoofNoHit';
      toast(t(key), 'info', 2600);
      return;
    }
    if (state.facadeStage === 'first') {
      state.facadeStart = hit;
      state.facadeStage = 'second';
      setFacadeMarker(hit.point);
      updateFacadeHud();
      return;
    }
    const start = state.facadeStart;
    if (!start) {
      state.facadeStage = 'first';
      updateFacadeHud();
      return;
    }
    createFacadeRoof(start, hit);
    return;
  }

  if (state.facadeDetail4Mode) {
    if (options.altKey) {
      const existingSheet = pickFacadeSheetAt(clientX, clientY);
      if (existingSheet) {
        selectFacadeSheet(existingSheet);
        return;
      }
    }
    const hit = pickFacadeDetail4Point(clientX, clientY);
    if (!hit) {
      toast(t('facadeDetail4NoHit'), 'info', 2400);
      return;
    }
    createFacadeDetail4Row(hit);
    return;
  }

  if (state.facadeTorblechMode) {
    const hit = pickFacadeDetailFramePoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeTorblechNoHit'), 'info', 2400);
      return;
    }
    createFacadeTorblechRow(hit);
    return;
  }

  if (state.facadeTorblendeMode) {
    const hit = pickFacadeDetailFramePoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeTorblendeNoHit'), 'info', 2400);
      return;
    }
    createFacadeTorblendeRow(hit);
    return;
  }

  if (state.facadeOuterCornerMode) {
    const captured = new Map();
    const acceptCornerSheet = facadeCornerSheetAccept(captured);
    const sheet = pickFacadeSheetAt(
      clientX,
      clientY,
      acceptCornerSheet,
      { ignoreModelOcclusion: true },
    );
    if (!sheet) {
      toast(t('facadeCornerPickSheet'), 'info', 2600);
      return;
    }
    const wall = captured.get(sheet) || captureFacadeCornerWall(sheet);
    if (!wall) {
      toast(t('facadeCornerPickSheet'), 'info', 2600);
      return;
    }
    if (!state.facadeCornerStart) {
      state.facadeCornerStart = wall;
      state.facadeStage = 'second';
      const marker = new THREE.Vector3();
      sheet.mesh?.getWorldPosition?.(marker);
      setFacadeMarker(marker);
      updateFacadeCornerSheetHighlight(sheet);
      updateFacadeHud();
      return;
    }
    if (wall.row === state.facadeCornerStart.row) {
      toast(t('facadeCornerSameWall'), 'info', 2600);
      return;
    }
    createFacadeOuterCornerRow(state.facadeCornerStart, wall);
    state.facadeCornerStart = null;
    clearFacadeSheetOutline();
    resetFacadeRoofPlacement();
    return;
  }

  if (state.facadeDetailFrameMode) {
    const hit = pickFacadeDetailFramePoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeDetailNoHit'), 'info', 2400);
      return;
    }
    createFacadeDetailFrameRow(hit);
    return;
  }

  if (state.facadeDetailSpanMode) {
    if (options.altKey) {
      const existingSheet = pickFacadeSheetAt(clientX, clientY);
      if (existingSheet) {
        selectFacadeSheet(existingSheet);
        return;
      }
    }
    const hit = pickFacadeDetailSpanPoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeDetailSpanNoHit'), 'info', 2400);
      return;
    }
    if (state.facadeStage === 'first') {
      state.facadeStart = hit;
      state.facadeStage = 'second';
      setFacadeMarker(hit.point);
      updateFacadeHud();
      return;
    }
    const start = state.facadeStart;
    if (!start) {
      state.facadeStage = 'first';
      updateFacadeHud();
      return;
    }
    createFacadeDetailSpanRow(start, hit);
    return;
  }

  if (state.facadeDetailRunMode) {
    if (options.altKey) {
      const existingSheet = pickFacadeSheetAt(clientX, clientY);
      if (existingSheet) {
        selectFacadeSheet(existingSheet);
        return;
      }
    }
    const hit = pickFacadeDetailSpanPoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeDetailSpanNoHit'), 'info', 2400);
      return;
    }
    if (state.facadeStage === 'first') {
      state.facadeStart = hit;
      state.facadeStage = 'second';
      setFacadeMarker(hit.point);
      updateFacadeHud();
      return;
    }
    const start = state.facadeStart;
    if (!start) {
      state.facadeStage = 'first';
      updateFacadeHud();
      return;
    }
    createFacadeDetailRunRow(start, hit);
    return;
  }

  if (state.facadeCapMode) {
    if (options.altKey) {
      const existingSheet = pickFacadeSheetAt(clientX, clientY);
      if (existingSheet) {
        selectFacadeSheet(existingSheet);
        return;
      }
    }
    const hit = pickFacadeCapPoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeCapNoHit'), 'info', 2400);
      return;
    }
    if (state.facadeStage === 'first') {
      state.facadeStart = hit;
      state.facadeStage = 'second';
      setFacadeMarker(hit.point);
      updateFacadeHud();
      return;
    }
    const start = state.facadeStart;
    if (!start) {
      state.facadeStage = 'first';
      updateFacadeHud();
      return;
    }
    createFacadeCapRow(start, hit);
    return;
  }

  if (state.facadeUnderMode) {
    if (options.altKey) {
      const existingSheet = pickFacadeSheetAt(clientX, clientY);
      if (existingSheet) {
        selectFacadeSheet(existingSheet);
        return;
      }
    }
    const hit = pickFacadeUnderPoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeUnderNoHit'), 'info', 2400);
      return;
    }
    if (state.facadeStage === 'first') {
      state.facadeStart = hit;
      state.facadeStage = 'second';
      setFacadeMarker(hit.point);
      updateFacadeHud();
      return;
    }
    const start = state.facadeStart;
    if (!start) {
      state.facadeStage = 'first';
      updateFacadeHud();
      return;
    }
    createFacadeUnderRow(start, hit);
    return;
  }

  if (state.facadeBlendeMode) {
    if (options.altKey) {
      const existingSheet = pickFacadeSheetAt(clientX, clientY);
      if (existingSheet) {
        selectFacadeSheet(existingSheet);
        return;
      }
    }
    const hit = pickFacadeBlendePoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeBlendeNoHit'), 'info', 2200);
      return;
    }
    if (state.facadeStage === 'first') {
      state.facadeStart = hit;
      state.facadeStage = 'second';
      setFacadeMarker(hit.point);
      updateFacadeHud();
      return;
    }
    const start = state.facadeStart;
    if (!start) {
      state.facadeStage = 'first';
      updateFacadeHud();
      return;
    }
    createFacadeBlendeRow(start, hit);
    return;
  }

  const preferSheet = Boolean(options.altKey);

  if (preferSheet) {
    const existingSheet = pickFacadeSheetAt(clientX, clientY);
    if (existingSheet) {
      selectFacadeSheet(existingSheet);
      return;
    }
  }

  let hit = state.facadeBaseMode
    ? pickFacadeBasePoint(clientX, clientY)
    : pickFacadePoint(clientX, clientY);
  if (!hit && !state.facadeBaseMode && state.facadeStage === 'second' && state.facadeStart) {
    const ray = facadePointerRay(clientX, clientY);
    if (ray) {
      const start = state.facadeStart;
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        start.normal.clone().normalize(),
        start.point,
      );
      const point = ray.intersectPlane(plane, new THREE.Vector3());
      if (point) {
        hit = {
          point,
          normal: start.normal.clone(),
          element: start.element,
          kind: 'plane',
          hit: null,
        };
      }
    }
  }

  if (!hit) {
    const existingSheet = pickFacadeSheetAt(clientX, clientY);
    if (existingSheet) {
      selectFacadeSheet(existingSheet);
      return;
    }
    toast(t('facadeNoHit'), 'info', 2200);
    return;
  }

  if (state.facadeStage === 'first') {
    state.facadeStart = hit;
    state.facadeStage = 'second';
    setFacadeMarker(hit.point);
    updateFacadeHud();
    return;
  }

  const start = state.facadeStart;
  if (!start) {
    state.facadeStage = 'first';
    updateFacadeHud();
    return;
  }

  if (state.facadeBaseMode) {
    const best = facadeBaseCandidateFromHits(start, hit);
    if (!best) {
      toast(t('facadeBadRow'), 'info', 2600);
      return;
    }
    createFacadeBase(best);
    return;
  }

  const candidates = [];
  for (const source of [start, hit]) {
    const candidate = facadePlaneCandidate(source);
    if (!candidate) continue;
    if (candidates.some((existing) => (
      Math.abs(existing.plane.distanceToPoint(source.point)) < 0.01
      && Math.abs(existing.normal.dot(candidate.normal)) > 0.999
    ))) continue;

    const first = candidate.project(start.point);
    const second = candidate.project(hit.point);
    const raw = second.clone().sub(first);
    raw.y = 0;
    const length = raw.length();
    if (length < 0.2) continue;
    candidates.push({ ...candidate, first, second, raw, length });
  }

  const best = candidates
    .sort((a, b) => b.length - a.length || a.cameraDistance - b.cameraDistance)[0];

  if (!best) {
    toast(t('facadeBadRow'), 'info', 2600);
    return;
  }

  const normal = best.normal;
  const startPoint = best.first;
  const secondPoint = best.second;
  const raw = best.raw;
  const length = best.length;
  const direction = raw.clone().normalize();
  const axisZ = normal.clone();
  const axisY = new THREE.Vector3(0, 1, 0).addScaledVector(axisZ, -axisZ.y);
  if (axisY.lengthSq() < 1e-6) axisY.set(0, 1, 0);
  axisY.normalize();
  const axisX = new THREE.Vector3().crossVectors(axisY, axisZ).normalize();
  const originPoint = axisX.dot(raw) >= 0 ? startPoint.clone() : secondPoint.clone();

  const concreteY = findFacadeConcreteY(startPoint);
  const bottomProfile = buildFacadeBottomProfile(
    new THREE.Vector3(originPoint.x, 0, originPoint.z),
    axisX,
    length,
    state.facadeOffset,
  );
  const bottomY = bottomProfile?.length
    ? Math.min(...bottomProfile.map((point) => point.y))
    : concreteY + state.facadeOffset;
  const origin = new THREE.Vector3(originPoint.x, bottomY, originPoint.z)
    .addScaledVector(axisZ, FACADE_WALL_STANDOFF);

  const width = state.facadeBase?.width || state.facadeElement?.width || 1.0839;
  const effectiveWidth = state.facadeElement?.effectiveWidth || 1.035;
  const count = Math.max(1, Math.min(200, Math.ceil((length - width) / effectiveWidth) + 1));
  const params = {
    elementId: state.facadeElement?.id || 'wandtrapezblech',
    origin: origin.toArray(),
    axisX: axisX.toArray(),
    axisY: axisY.toArray(),
    axisZ: axisZ.toArray(),
    bottomY,
    offset: state.facadeOffset,
    color: facadeElementColor(state.facadeElement),
    width,
    height: state.facadeBase?.height || 1,
    effectiveWidth,
    count,
    length,
  };
  if (bottomProfile?.length) params.bottomProfile = bottomProfile;

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeRow(params);
    if (group) {
      placed = group.children.length;
      state.facadeRows.push({ group, params });
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    state.facadeStage = 'first';
    state.facadeStart = null;
    clearFacadeMarker();
    updateFacadeHud();
    toast(t('facadePlaced', { n: placed }), 'info', 2400);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
}

function facadeModelSlopeExtent(origin, axis) {
  const bounds = facadeModelBounds();
  let max = 0;
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        max = Math.max(max, new THREE.Vector3(x, y, z).sub(origin).dot(axis));
      }
    }
  }
  return Math.max(0, max);
}

function facadeRoofBeamProfile(pointA, pointB, widthAxis, halfRun = 12, section = null) {
  const beams = state.facadePurlinTargets || [];
  if (!beams.length) return null;

  const center = pointA.clone().add(pointB).multiplyScalar(0.5);
  const slopeAxis = new THREE.Vector3(-widthAxis.z, 0, widthAxis.x);
  let widthMin = pointA.dot(widthAxis);
  let widthMax = pointB.dot(widthAxis);
  if (widthMin > widthMax) [widthMin, widthMax] = [widthMax, widthMin];

  const bins = new Map();
  const bbox = new THREE.Box3();
  const size = new THREE.Vector3();

  const samples = state.facadePurlinSamples || [];
  if (samples.length) {
    for (const sample of samples) {
      if (Math.abs(sample.y - center.y) > 5) continue;
      if (section && Math.abs(sample.y - section.y) > section.band) continue;
      const width = (sample.x - center.x) * widthAxis.x + (sample.z - center.z) * widthAxis.z;
      if (width < widthMin - 0.4 || width > widthMax + 0.4) continue;
      const t = (sample.x - center.x) * slopeAxis.x + (sample.z - center.z) * slopeAxis.z;
      if (Math.abs(t) > halfRun) continue;
      const key = Math.round(t * 20) / 20;
      const current = bins.get(key);
      if (!current || sample.y > current.y) bins.set(key, { t: key, y: sample.y });
    }
    if (bins.size >= 3) return [...bins.values()].sort((a, b) => a.t - b.t);
    bins.clear();
  }

  for (const element of beams) {
    const object = element.object;
    if (!object) continue;
    bbox.setFromObject(object);
    if (bbox.isEmpty()) continue;
    bbox.getSize(size);
    if (size.y > 0.8) continue;

    const horizontal = [size.x, size.z].sort((a, b) => a - b);
    if (horizontal[1] < 1.2 || horizontal[0] > 0.8) continue;
    if (Math.abs(bbox.max.y - center.y) > 5) continue;
    if (section && Math.abs(bbox.max.y - section.y) > section.band) continue;

    const longAlongX = size.x >= size.z;
    const longDot = Math.abs(longAlongX ? widthAxis.x : widthAxis.z);
    if (longDot < 0.6) continue;

    let minWidth = Infinity;
    let maxWidth = -Infinity;
    for (const x of [bbox.min.x, bbox.max.x]) {
      for (const z of [bbox.min.z, bbox.max.z]) {
        const value = x * widthAxis.x + z * widthAxis.z;
        minWidth = Math.min(minWidth, value);
        maxWidth = Math.max(maxWidth, value);
      }
    }
    if (maxWidth < widthMin - 0.4 || minWidth > widthMax + 0.4) continue;

    const cx = (bbox.min.x + bbox.max.x) * 0.5;
    const cz = (bbox.min.z + bbox.max.z) * 0.5;
    const t = (cx - center.x) * slopeAxis.x + (cz - center.z) * slopeAxis.z;
    if (Math.abs(t) > halfRun) continue;

    const key = Math.round(t * 20) / 20;
    const current = bins.get(key);
    if (!current || bbox.max.y > current.y) bins.set(key, { t: key, y: bbox.max.y });
  }

  if (bins.size < 3) return null;
  return [...bins.values()].sort((a, b) => a.t - b.t);
}

function facadeRoofGlobalProfile(widthAxis, widthMin, widthMax, centerY, section = null) {
  const samples = state.facadePurlinSamples || [];
  if (!samples.length) return null;

  const slopeAxis = new THREE.Vector3(-widthAxis.z, 0, widthAxis.x);
  const bins = new Map();
  for (const sample of samples) {
    if (Math.abs(sample.y - centerY) > 12) continue;
    if (section && Math.abs(sample.y - section.y) > section.band) continue;
    const width = sample.x * widthAxis.x + sample.z * widthAxis.z;
    if (width < widthMin - 2 || width > widthMax + 2) continue;
    const t = sample.x * slopeAxis.x + sample.z * slopeAxis.z;
    const key = Math.round(t * 20) / 20;
    const current = bins.get(key);
    if (!current || sample.y > current.y) bins.set(key, { t: key, y: sample.y });
  }

  if (bins.size < 3) return null;
  return [...bins.values()].sort((a, b) => a.t - b.t);
}

function facadeRoofProfileSegment(profile, tClick) {
  if (!profile || profile.length < 3) return null;

  let start = 0;
  let best = Infinity;
  for (let index = 0; index < profile.length; index += 1) {
    const distance = Math.abs(profile[index].t - tClick);
    if (distance < best) {
      best = distance;
      start = index;
    }
  }

  const local = profile.filter((point) => Math.abs(point.t - profile[start].t) <= 2);
  const localLine = fitFacadeProfileLine(local);
  if (!localLine || !Number.isFinite(localLine.slope)) return null;
  if (Math.abs(localLine.slope) < 0.005) return null;

  const slope = localLine.slope;
  const intercept = localLine.intercept;
  const fits = (point) => Math.abs(point.y - (slope * point.t + intercept)) <= 0.12;
  const sameDirection = (dy) => Math.abs(dy) < 0.03 || Math.sign(dy) === Math.sign(slope);

  let left = start;
  while (left > 0) {
    const current = profile[left];
    const previous = profile[left - 1];
    if (current.t - previous.t > 2) break;
    if (!sameDirection(current.y - previous.y)) break;
    if (!fits(previous)) break;
    left -= 1;
  }

  let right = start;
  while (right < profile.length - 1) {
    const current = profile[right];
    const next = profile[right + 1];
    if (next.t - current.t > 2) break;
    if (!sameDirection(next.y - current.y)) break;
    if (!fits(next)) break;
    right += 1;
  }

  const segment = profile.slice(left, right + 1);
  if (segment.length < 3) return null;

  const maxY = Math.max(...segment.map((point) => point.y));
  const top = segment.filter((point) => point.y >= maxY - 0.03);
  const topMin = Math.min(...top.map((point) => point.t));
  const topMax = Math.max(...top.map((point) => point.t));
  let fitPoints = segment;
  if (top.length >= 2 && topMax - topMin >= 0.5) {
    const lower = segment.filter((point) => point.y < maxY - 0.03 || point.t < topMin - 0.01);
    if (lower.length >= 3) fitPoints = lower;
  }

  const fit = fitFacadeProfileLine(fitPoints);
  if (!fit || !Number.isFinite(fit.slope) || Math.abs(fit.slope) < 0.005) return null;
  return {
    slope: fit.slope,
    intercept: fit.intercept,
    tMin: segment[0].t,
    tMax: segment[segment.length - 1].t,
    count: segment.length,
  };
}

function facadeRoofProfileSpan(profile, tClick, preferredSign = 0) {
  if (!profile || profile.length < 2) return null;

  let start = 0;
  let bestDistance = Infinity;
  for (let index = 0; index < profile.length; index += 1) {
    const distance = Math.abs(profile[index].t - tClick);
    if (distance < bestDistance) {
      bestDistance = distance;
      start = index;
    }
  }

  let uphill = preferredSign > 0 ? 1 : preferredSign < 0 ? -1 : 0;
  if (!uphill) {
    const before = start > 0 ? profile[start].y - profile[start - 1].y : 0;
    const after = start < profile.length - 1 ? profile[start + 1].y - profile[start].y : 0;
    uphill = Math.abs(after) >= Math.abs(before)
      ? (after >= 0 ? 1 : -1)
      : (before >= 0 ? 1 : -1);
  }

  // Climb the clicked slope until the purlin tops stop rising. The flat part
  // at the top is the ridge (gable) or the crest (single slope). A real drop
  // after that plateau is the opposite slope of a gable.
  let high = start;
  let maxY = profile[start].y;
  let ridgeDrop = false;
  for (let index = start + uphill; index >= 0 && index < profile.length; index += uphill) {
    const previous = profile[index - uphill];
    const point = profile[index];
    if (Math.abs(point.t - previous.t) > 2) break;
    if (point.y >= maxY - 0.03) {
      maxY = Math.max(maxY, point.y);
      high = index;
      continue;
    }
    ridgeDrop = true;
    break;
  }

  // Follow the same slope down to its eave. A gap or a rising point means the
  // next roof section starts, so the sheet must stop here.
  let low = start;
  let minY = profile[start].y;
  for (let index = start - uphill; index >= 0 && index < profile.length; index -= uphill) {
    const previous = profile[index + uphill];
    const point = profile[index];
    if (Math.abs(point.t - previous.t) > 2) break;
    if (point.y <= minY + 0.03) {
      minY = Math.min(minY, point.y);
      low = index;
      continue;
    }
    break;
  }

  const lo = Math.min(low, high);
  const hi = Math.max(low, high);
  const points = profile.slice(lo, hi + 1);

  // A ridge purlin (or a flat crest) is horizontal and would pull the fitted
  // slope towards zero, so fit the sloping part only.
  const topY = Math.max(...points.map((point) => point.y));
  const sloping = points.filter((point) => point.y < topY - 0.03);
  const line = fitFacadeProfileLine(sloping.length >= 3 ? sloping : points);
  if (!line || !Number.isFinite(line.slope) || Math.abs(line.slope) < 0.005) return null;

  let opposite = null;
  if (ridgeDrop) {
    const beyond = profile.filter((point) => {
      const delta = (point.t - profile[high].t) * uphill;
      return delta > 0.05 && delta <= 4;
    });
    if (beyond.length >= 2) {
      const oppositeLine = fitFacadeProfileLine(beyond);
      if (oppositeLine && Number.isFinite(oppositeLine.slope)
        && Math.abs(oppositeLine.slope) >= 0.01
        && Math.sign(oppositeLine.slope) !== Math.sign(line.slope)) {
        const denominator = line.slope - oppositeLine.slope;
        if (Math.abs(denominator) > 1e-4) {
          const ridgeT = (oppositeLine.intercept - line.intercept) / denominator;
          if (Number.isFinite(ridgeT) && Math.abs(ridgeT - profile[high].t) <= 1.5) {
            opposite = { ridgeT, line: oppositeLine };
          }
        }
      }
    }
  }

  return {
    line,
    tLow: profile[low].t,
    tHigh: opposite ? opposite.ridgeT : profile[high].t,
    gable: Boolean(opposite),
  };
}

function facadeRoofLocalWidthAxis(startHit) {
  const purlins = state.facadePurlinTargets || [];
  const element = startHit?.element;
  if (element && purlins.includes(element) && element.object) {
    const bbox = new THREE.Box3().setFromObject(element.object);
    if (!bbox.isEmpty()) {
      const size = bbox.getSize(new THREE.Vector3());
      const horizontal = [size.x, size.z].sort((a, b) => a - b);
      if (horizontal[1] >= 1.2 && horizontal[0] <= 0.8) {
        return size.x >= size.z
          ? new THREE.Vector3(1, 0, 0)
          : new THREE.Vector3(0, 0, 1);
      }
    }
  }

  const axis = state.facadePurlinAxis;
  if (axis && Math.hypot(axis.x, axis.y) > 0.5) {
    return new THREE.Vector3(axis.x, 0, axis.y).normalize();
  }

  return null;
}

function facadeRoofCornerProjection(bbox, axis) {
  let min = Infinity;
  let max = -Infinity;
  for (const x of [bbox.min.x, bbox.max.x]) {
    for (const y of [bbox.min.y, bbox.max.y]) {
      for (const z of [bbox.min.z, bbox.max.z]) {
        const value = x * axis.x + y * axis.y + z * axis.z;
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
    }
  }
  return { min, max };
}

function facadeRoofBoxExtent(bbox, axis) {
  const { min, max } = facadeRoofCornerProjection(bbox, axis);
  return max - min;
}

function facadeRoofBlendeEdge(
  center, slopeAxis, widthAxis, widthMin, widthMax, tLow, roofY, slopeUp = 0,
) {
  const centerProjection = center.dot(slopeAxis);
  let best = null;

  for (const element of state.facadeWallTargets || []) {
    const bbox = new THREE.Box3().setFromObject(element.object);
    if (bbox.isEmpty()) continue;
    const size = bbox.getSize(new THREE.Vector3());
    if (size.y < 0.3 || size.y > 0.65) continue;
    if (facadeRoofBoxExtent(bbox, slopeAxis) > 0.25) continue;
    if (facadeRoofBoxExtent(bbox, widthAxis) < 1) continue;

    const width = facadeRoofCornerProjection(bbox, widthAxis);
    if (width.max < widthMin - 0.3 || width.min > widthMax + 0.3) continue;

    const t = facadeRoofCornerProjection(bbox, slopeAxis).min - centerProjection;
    if (t < tLow - 4 || t > tLow + 0.4) continue;

    // The eave trim follows the roof plane, so compare its top to the plane
    // height at its own position instead of the height at the clicked row.
    const planeY = roofY + slopeUp * (t - tLow);
    if (Math.abs(bbox.max.y - planeY) > 0.5) continue;
    if (best === null || t < best) best = t;
  }

  return best;
}

function facadeRoofRidgeCapCenter(profile, highT) {
  const near = profile.filter((point) => point.t >= highT - 1.5 && point.t <= highT + 3);
  if (!near.length) return null;

  const maxY = Math.max(...near.map((point) => point.y));
  const top = near.filter((point) => point.y >= maxY - 0.03);
  if (top.length < 2) return null;

  const beyond = profile.filter((point) => point.t > highT + 0.15 && point.t <= highT + 2.2);
  if (!beyond.length) return null;
  if (!beyond.some((point) => point.y < maxY - 0.05)) return null;

  const minT = Math.min(...top.map((point) => point.t));
  const maxT = Math.max(...top.map((point) => point.t));
  if (maxT - minT < 0.5) return null;

  const center = top.reduce((sum, point) => sum + point.t, 0) / top.length;
  if (center < highT - 0.6 || center > highT + 2.5) return null;
  return center;
}

function facadeRoofOppositeRidge(profile, slope, intercept, highT, uphillSign) {
  const candidates = profile.filter((point) => {
    const delta = (point.t - highT) * uphillSign;
    return delta > 0.05 && delta <= 4;
  });
  if (candidates.length < 2) return null;

  for (let start = 0; start < Math.min(2, candidates.length - 1); start += 1) {
    const fit = fitFacadeProfileLine(candidates.slice(start));
    if (!fit || !Number.isFinite(fit.slope) || Math.abs(fit.slope) < 0.01) continue;
    if (Math.sign(fit.slope) === Math.sign(slope)) continue;

    const denominator = slope - fit.slope;
    if (Math.abs(denominator) < 1e-4) continue;
    const ridgeT = (fit.intercept - intercept) / denominator;
    if (!Number.isFinite(ridgeT)) continue;
    if (ridgeT < highT - 0.6 || ridgeT > highT + 2.5) continue;
    return ridgeT;
  }

  return null;
}

function facadeRoofRearEnd(center, slopeAxis, widthAxis, widthMin, widthMax, highT, roofY, bounds) {
  const centerProjection = center.dot(slopeAxis);
  let best = null;

  for (const element of state.facadeWallTargets || []) {
    const bbox = new THREE.Box3().setFromObject(element.object);
    if (bbox.isEmpty()) continue;
    const size = bbox.getSize(new THREE.Vector3());
    if (size.y < 1.2) continue;
    if (facadeRoofBoxExtent(bbox, widthAxis) < 2) continue;
    if (facadeRoofBoxExtent(bbox, slopeAxis) > 0.8) continue;
    if (bbox.max.y < roofY - 1.5) continue;
    if (bbox.min.y > roofY + 1) continue;

    const width = facadeRoofCornerProjection(bbox, widthAxis);
    if (width.max < widthMin - 0.5 || width.min > widthMax + 0.5) continue;

    const t = facadeRoofCornerProjection(bbox, slopeAxis).max - centerProjection;
    if (t < highT - 0.2 || t > highT + 4) continue;
    if (best === null || t < best) best = t;
  }

  if (best !== null) return best;

  const farT = facadeRoofCornerProjection(bounds, slopeAxis).max - centerProjection;
  if (farT - highT >= 0.05 && farT - highT <= 1.5) return farT;
  return highT;
}

function createFacadeRoofPurlinSolution(startHit, endHit) {
  if ((state.facadePurlinTargets || []).length < 4) return null;

  const pointA = startHit.point.clone();
  const pointB = endHit.point.clone();
  const section = { y: (pointA.y + pointB.y) / 2, band: 1.8 };
  const raw = pointB.clone().sub(pointA);
  const flat = new THREE.Vector3(raw.x, 0, raw.z);
  if (flat.lengthSq() < 0.04) return null;

  let widthAxis = flat.clone().normalize();
  const localAxis = facadeRoofLocalWidthAxis(startHit);
  if (localAxis) {
    widthAxis.copy(localAxis);
    if (widthAxis.dot(flat) < 0) widthAxis.negate();
  }

  const initialProfile = facadeRoofBeamProfile(pointA, pointB, widthAxis, 12, section);
  if (!initialProfile) return null;
  const segment = facadeRoofProfileSegment(initialProfile, 0);

  const slopeAxis = new THREE.Vector3(-widthAxis.z, 0, widthAxis.x);
  const preferredSign = segment ? Math.sign(segment.slope) : 0;
  const firstSlopeH = slopeAxis.clone()
    .multiplyScalar(preferredSign || 1)
    .normalize();
  widthAxis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), firstSlopeH).normalize();
  if (widthAxis.dot(raw) < 0) widthAxis.negate();

  const center = pointA.clone().add(pointB).multiplyScalar(0.5);
  const centerWidth = center.dot(widthAxis);
  const widthA = pointA.dot(widthAxis);
  const widthB = pointB.dot(widthAxis);
  const widthMin = Math.min(widthA, widthB);
  const widthMax = Math.max(widthA, widthB);

  const slopeAxisFinal = new THREE.Vector3(-widthAxis.z, 0, widthAxis.x);
  let span = null;
  const globalProfile = facadeRoofGlobalProfile(widthAxis, widthMin, widthMax, center.y, section);
  if (globalProfile) {
    const tClick = center.x * slopeAxisFinal.x + center.z * slopeAxisFinal.z;
    span = facadeRoofProfileSpan(
      globalProfile.map((point) => ({ t: point.t - tClick, y: point.y })),
      0,
      preferredSign,
    );
  }

  if (!span) {
    const refinedProfile = facadeRoofBeamProfile(pointA, pointB, widthAxis, 12, section);
    if (refinedProfile) {
      const refinedSegment = facadeRoofProfileSegment(refinedProfile, 0);
      span = facadeRoofProfileSpan(
        refinedProfile,
        0,
        refinedSegment ? Math.sign(refinedSegment.slope) : preferredSign,
      );
    }
  }

  if (!span) return null;

  const line = span.line;
  const slope = line.slope;
  const uphillSign = Math.sign(slope);
  const slopeUp = Math.abs(slope);
  const slopeH = slopeAxisFinal.clone().multiplyScalar(uphillSign).normalize();
  const slopeDir = new THREE.Vector3(slopeH.x, slopeUp, slopeH.z).normalize();
  const width = Math.abs(raw.dot(widthAxis));
  if (width < 0.2) return null;

  const sMin = span.tLow * uphillSign;
  const sMax = span.tHigh * uphillSign;
  let sLow = Math.min(sMin, sMax);
  let sHigh = Math.max(sMin, sMax);
  let gable = span.gable;
  let endFound = span.gable;
  const yAt = (s) => slopeUp * s + line.intercept;
  const roofYLow = yAt(sLow);
  const roofYHigh = yAt(sHigh);

  let blendeFound = false;
  const blendeT = facadeRoofBlendeEdge(
    center, slopeH, widthAxis, widthMin, widthMax, sLow, roofYLow, slopeUp,
  );
  if (blendeT !== null && blendeT < sLow - 0.005) {
    sLow = blendeT;
    blendeFound = true;
  }

  if (!gable) {
    const rearT = facadeRoofRearEnd(
      center, slopeH, widthAxis, widthMin, widthMax, sHigh, roofYHigh, facadeModelBounds(),
    );
    if (rearT > sHigh + 0.005) {
      sHigh = rearT;
      endFound = true;
    } else if (rearT >= sHigh - 0.25) {
      // A wall or deck edge just below the last purlin is the real roof end.
      sHigh = Math.min(sHigh, rearT);
      endFound = true;
    }
  }

  if (!blendeFound) sLow -= 0.02;
  if (!endFound) sHigh += 0.04;
  if (sHigh <= sLow + 0.1) return null;

  const length = (sHigh - sLow) * Math.sqrt(1 + slopeUp * slopeUp);
  if (length < 0.3) return null;

  const leftPoint = widthA <= widthB ? pointA : pointB;
  const rightPoint = widthA <= widthB ? pointB : pointA;

  let axisX = widthAxis.clone();
  let axisY = slopeDir.clone();
  let axisZ = new THREE.Vector3().crossVectors(axisX, axisY).normalize();
  let origin = center.clone()
    .addScaledVector(slopeH, sLow)
    .addScaledVector(widthAxis, leftPoint.dot(widthAxis) - centerWidth);
  origin.y = yAt(sLow);

  if (axisZ.y < 0) {
    axisX.negate();
    axisZ.negate();
    origin = center.clone()
      .addScaledVector(slopeH, sLow)
      .addScaledVector(widthAxis, rightPoint.dot(widthAxis) - centerWidth);
    origin.y = yAt(sLow);
  }

  return { origin, axisX, axisY, axisZ, width, length, gable };
}

function facadeRoofNormalFromHits(startHit, endHit, eaveMid, widthDir, width, bottomY) {
  const normals = [];
  for (const hit of [startHit, endHit]) {
    if (!hit?.normal) continue;
    const normal = hit.normal.clone();
    if (normal.y < 0.2) continue;
    normals.push(normal);
  }

  if (normals.length) {
    if (normals.length === 2 && normals[0].dot(normals[1]) < 0.9) {
      normals.length = 1;
    }
    const normal = normals.reduce((sum, item) => sum.add(item), new THREE.Vector3());
    if (normal.lengthSq() > 1e-8) {
      normal.normalize();
      if (normal.y < 0) normal.negate();
      if (normal.y >= 0.2) return normal;
    }
  }

  const plane = buildFacadePurlinPlane(eaveMid, widthDir, width, bottomY);
  if (!plane) return null;
  const normal = new THREE.Vector3(-plane.slopeX, 1, -plane.slopeZ).normalize();
  return normal.y >= 0 ? normal : normal.negate();
}

function facadeRoofSlope(roofNormal, widthDir, eaveMid) {
  const slopeH = new THREE.Vector3().crossVectors(roofNormal, widthDir);
  if (slopeH.lengthSq() < 1e-8) return null;
  slopeH.y = 0;
  if (slopeH.lengthSq() < 1e-8) return null;
  slopeH.normalize();

  const center = facadeModelBounds().getCenter(new THREE.Vector3());
  if (slopeH.dot(center.clone().sub(eaveMid)) < 0) slopeH.negate();

  const slopeDir = slopeH.clone().addScaledVector(roofNormal, -slopeH.dot(roofNormal));
  if (slopeDir.lengthSq() < 1e-8) return null;
  slopeDir.normalize();
  if (slopeDir.y < 0) slopeDir.negate();
  return { slopeH, slopeDir };
}

function facadeRoofObjectsForSlope(startHit, endHit) {
  const objects = [];
  for (const hit of [startHit, endHit]) {
    const object = hit?.element?.object;
    if (object && !objects.includes(object)) objects.push(object);
  }
  if (!objects.length) {
    const targets = state.facadePurlinTargets?.length
      ? state.facadePurlinTargets
      : state.facadeTargets || [];
    for (const element of targets) {
      if (element?.object) objects.push(element.object);
    }
  }
  return objects;
}

function facadeRoofSupport(objects, origin, axis) {
  let min = 0;
  let max = 0;
  const point = new THREE.Vector3();

  for (const object of objects) {
    const bbox = new THREE.Box3().setFromObject(object);
    if (bbox.isEmpty()) continue;

    for (const x of [bbox.min.x, bbox.max.x]) {
      for (const y of [bbox.min.y, bbox.max.y]) {
        for (const z of [bbox.min.z, bbox.max.z]) {
          const t = point.set(x, y, z).sub(origin).dot(axis);
          if (t < min) min = t;
          if (t > max) max = t;
        }
      }
    }
  }

  return { min, max };
}

function facadeRoofEaveShift(origin, slopeH, slopeDir, objects) {
  const { min } = facadeRoofSupport(objects, origin, slopeH);
  const slopeDot = slopeDir.dot(slopeH);
  if (min > -0.01 || Math.abs(slopeDot) < 1e-6) return 0;
  return -min / slopeDot;
}

function facadeRoofFarLength(origin, slopeH, slopeDir, objects) {
  const { max } = facadeRoofSupport(objects, origin, slopeH);
  const slopeDot = slopeDir.dot(slopeH);
  if (max < 0.01 || Math.abs(slopeDot) < 1e-6) return 0;
  return max / slopeDot;
}

function facadeRoofHasGableFarSide(origin, slopeH, farLength, eaveY, farEdgeY, clickedObjects) {
  for (const element of state.facadePurlinTargets || []) {
    const object = element.object;
    if (!object || clickedObjects.includes(object)) continue;

    const bbox = new THREE.Box3().setFromObject(object);
    if (bbox.isEmpty()) continue;
    if (bbox.min.y < eaveY - 0.5) continue;
    if (bbox.max.y < farEdgeY - 0.35) continue;

    const center = bbox.getCenter(new THREE.Vector3());
    const t = center.sub(origin).dot(slopeH);
    if (t > farLength + 0.2) return true;
  }

  return false;
}

function facadeRoofRearWallLength(eaveMid, slopeH, slopeDir) {
  const targets = state.facadeWallTargets || [];
  let best = 0;

  for (const element of targets) {
    const object = element.object;
    if (!object) continue;
    const bbox = new THREE.Box3().setFromObject(object);
    if (bbox.isEmpty()) continue;
    const size = bbox.getSize(new THREE.Vector3());
    if (size.y < 0.5) continue;

    const center = bbox.getCenter(new THREE.Vector3());
    if (center.clone().sub(eaveMid).dot(slopeH) < 0.2) continue;

    const longX = size.x >= size.z;
    const longAxis = longX ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    if (Math.abs(longAxis.dot(slopeH)) > 0.6) continue;

    let near = Infinity;
    let far = -Infinity;
    for (const x of [bbox.min.x, bbox.max.x]) {
      for (const z of [bbox.min.z, bbox.max.z]) {
        const t = new THREE.Vector3(x, center.y, z).sub(eaveMid).dot(slopeH);
        near = Math.min(near, t);
        far = Math.max(far, t);
      }
    }
    if (far < 0.2) continue;

    const slopeDot = slopeH.dot(slopeDir);
    if (Math.abs(slopeDot) < 1e-6) continue;
    const length = near / slopeDot;
    if (Number.isFinite(length) && length > best) best = length;
  }

  return best;
}

function resetFacadeRoofPlacement() {
  state.facadeStage = 'first';
  state.facadeStart = null;
  clearFacadeMarker();
  updateFacadeHud();
}

function placeFacadeRoof(solution) {
  const info = state.facadeGeometries?.[state.facadeElement?.id] || null;
  const sheetWidth = info?.base?.width || state.facadeBase?.width || 1;
  const sheetHeight = info?.base?.height || state.facadeBase?.height || 1;
  const params = {
    kind: 'roof',
    elementId: state.facadeElement?.id || 'trapezblech',
    origin: solution.origin.toArray(),
    axisX: solution.axisX.toArray(),
    axisY: solution.axisY.toArray(),
    axisZ: solution.axisZ.toArray(),
    width: solution.width,
    length: solution.length,
    sheetWidth,
    sheetHeight,
    effectiveWidth: state.facadeElement?.effectiveWidth || sheetWidth,
    color: facadeElementColor(state.facadeElement),
    offset: 0,
    bottomY: solution.origin.y,
    gable: Boolean(solution.gable),
  };

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeRoof(params);
    if (group) {
      placed = group.children.length;
      state.facadeRows.push({ group, params });
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    toast(t('facadeRoofPlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeRoofBad'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

function createFacadeRoof(startHit, endHit) {
  const pointA = startHit.point.clone();
  const pointB = endHit.point.clone();
  const flat = new THREE.Vector3(pointB.x - pointA.x, 0, pointB.z - pointA.z);
  if (flat.lengthSq() < 0.04) {
    toast(t('facadeRoofBad'), 'warn', 2600);
    resetFacadeRoofPlacement();
    return;
  }

  const purlins = state.facadePurlinTargets || [];
  const purlinSolution = createFacadeRoofPurlinSolution(startHit, endHit);
  if (purlinSolution) {
    placeFacadeRoof(purlinSolution);
    return;
  }

  if (purlins.length >= 4) {
    toast(t('facadeRoofPurlinFailed'), 'warn', 3200);
    resetFacadeRoofPlacement();
    return;
  }

  const widthVector = pointB.clone().sub(pointA);
  const rawDir = widthVector.clone().normalize();
  const eaveMid = pointA.clone().add(pointB).multiplyScalar(0.5);
  const roofNormal = facadeRoofNormalFromHits(startHit, endHit, eaveMid, rawDir, widthVector.length(), Math.min(pointA.y, pointB.y) - 0.5);
  if (!roofNormal) {
    toast(t('facadeRoofBad'), 'warn', 2600);
    resetFacadeRoofPlacement();
    return;
  }

  const slope = facadeRoofSlope(roofNormal, rawDir, eaveMid);
  if (!slope) {
    toast(t('facadeRoofBad'), 'warn', 2600);
    resetFacadeRoofPlacement();
    return;
  }

  const { slopeH, slopeDir } = slope;
  const widthAxis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), slopeH);
  if (widthAxis.lengthSq() < 1e-8) {
    toast(t('facadeRoofBad'), 'warn', 2600);
    resetFacadeRoofPlacement();
    return;
  }
  widthAxis.normalize();
  if (widthAxis.dot(widthVector) < 0) widthAxis.negate();
  const width = Math.abs(widthVector.dot(widthAxis));
  if (width < 0.2) {
    toast(t('facadeRoofBad'), 'warn', 2600);
    resetFacadeRoofPlacement();
    return;
  }

  const roofObjects = facadeRoofObjectsForSlope(startHit, endHit);
  const eaveShift = facadeRoofEaveShift(eaveMid, slopeH, slopeDir, roofObjects);
  const eaveOrigin = eaveMid.clone().addScaledVector(slopeDir, -eaveShift);
  const bottomY = Math.min(pointA.y, pointB.y, eaveOrigin.y) - 0.5;
  const slopeLength = facadeModelSlopeExtent(eaveOrigin, slopeH) + 1;
  const gable = buildFacadePurlinGableProfile(eaveOrigin, slopeH, slopeLength, bottomY, widthAxis);

  let slopeVector = null;
  let isGable = false;
  if (gable?.length === 3) {
    const apex = gable[1];
    const ridgeMid = eaveOrigin.clone().addScaledVector(slopeH, apex.t);
    ridgeMid.y = apex.y;
    slopeVector = ridgeMid.clone().sub(eaveOrigin);
    isGable = true;
  } else {
    const rearLength = facadeRoofRearWallLength(eaveOrigin, slopeH, slopeDir);
    if (rearLength > 0.2) {
      slopeVector = slopeDir.clone().multiplyScalar(rearLength);
    } else {
      const farLength = facadeRoofFarLength(eaveOrigin, slopeH, slopeDir, roofObjects);
      if (farLength > 0.3) {
        slopeVector = slopeDir.clone().multiplyScalar(farLength);
        const farEdgeY = eaveOrigin.y + slopeVector.y;
        isGable = facadeRoofHasGableFarSide(eaveOrigin, slopeH, farLength, eaveOrigin.y, farEdgeY, roofObjects);
      }
    }
  }

  if (!slopeVector || slopeVector.length() < 0.3) {
    toast(t('facadeRoofBad'), 'warn', 2600);
    resetFacadeRoofPlacement();
    return;
  }

  const length = slopeVector.length();
  const axisY = slopeVector.clone().normalize();
  const axisX = widthAxis.clone();
  const axisZ = new THREE.Vector3().crossVectors(axisX, axisY);
  if (axisZ.lengthSq() < 1e-8) {
    toast(t('facadeRoofBad'), 'warn', 2600);
    resetFacadeRoofPlacement();
    return;
  }
  axisZ.normalize();

  // Keep the sheet's +Z on the visible side of the roof. Flipping X and Z
  // together preserves the right-handed basis and moves the width origin to
  // the opposite edge, so the covered span does not change.
  let widthOrigin = pointA;
  if (axisZ.dot(roofNormal) < 0) {
    axisX.negate();
    axisZ.negate();
    widthOrigin = pointB;
  }

  const originA = widthOrigin.clone().add(eaveOrigin).sub(eaveMid);
  placeFacadeRoof({
    origin: originA,
    axisX,
    axisY,
    axisZ,
    width,
    length,
    gable: isGable,
  });
}

function facadeBaseCandidateFromHits(startHit, endHit) {
  if (!startHit?.point || !endHit?.point) return null;

  const firstPoint = startHit.point.clone();
  const secondPoint = endHit.point.clone();
  const raw = secondPoint.clone().sub(firstPoint);
  raw.y = 0;
  const length = raw.length();
  if (length < 0.2) return null;
  const axisX = raw.clone().normalize();
  const midpoint = firstPoint.clone().add(secondPoint).multiplyScalar(0.5);
  const toCamera = camera.position.clone().sub(midpoint);

  const woodNormal = (hit) => {
    if (!hit || hit.concrete) return null;
    const normal = hit.normal?.clone();
    if (!normal) return null;
    normal.y = 0;
    if (normal.lengthSq() < 1e-8) return null;
    return normal.normalize();
  };

  let normal = woodNormal(startHit) || woodNormal(endHit);
  if (normal && Math.abs(normal.dot(axisX)) > 0.35) normal = null;
  if (!normal) normal = new THREE.Vector3(-axisX.z, 0, axisX.x).normalize();
  if (normal.dot(toCamera) < 0) normal.negate();

  let planePoint = null;
  if (!startHit.concrete) planePoint = startHit.point.clone();
  else if (!endHit.concrete) planePoint = endHit.point.clone();

  if (!planePoint) {
    const origin = midpoint.clone();
    origin.y += 0.3;
    const wallTargets = (state.facadeWallTargets || [])
      .filter((element) => element.object && isEffectivelyVisible(element.object))
      .map((element) => element.object);
    let bestWall = null;
    for (const direction of [normal.clone().negate(), normal.clone()]) {
      facadeRaycaster.set(origin, direction);
      facadeRaycaster.near = 0;
      facadeRaycaster.far = 0.9;
      const hits = facadeRaycaster.intersectObjects(wallTargets, true);
      for (const rawHit of hits) {
        if (!rawHit.face) continue;
        const resolved = resolveBatchedHit(rawHit);
        if (!resolved.object?.isMesh || !resolved.face) continue;
        const wallNormal = resolved.face.normal.clone()
          .applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld))
          .normalize();
        if (!Number.isFinite(wallNormal.x) || Math.abs(wallNormal.y) > 0.55) continue;
        wallNormal.y = 0;
        if (wallNormal.lengthSq() < 1e-8) continue;
        wallNormal.normalize();
        if (Math.abs(wallNormal.dot(axisX)) > 0.35) continue;
        if (wallNormal.dot(toCamera) < 0) wallNormal.negate();
        if (!bestWall || rawHit.distance < bestWall.distance) {
          bestWall = {
            distance: rawHit.distance,
            point: rawHit.point.clone(),
            normal: wallNormal,
          };
        }
        break;
      }
    }
    if (bestWall) {
      normal.copy(bestWall.normal);
      planePoint = bestWall.point;
    }
  }
  if (!planePoint) planePoint = midpoint.clone();

  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, planePoint);
  const project = (point) => point.clone()
    .addScaledVector(normal, -plane.distanceToPoint(point));
  const first = project(firstPoint);
  const second = project(secondPoint);
  return {
    normal,
    first,
    second,
    raw,
    length,
    cameraDistance: Math.abs(plane.distanceToPoint(camera.position)),
  };
}

function createFacadeCapRow(startHit, endHit) {
  if (!startHit?.point || !endHit?.point || !startHit.boardBox) return;
  const topY = Number(startHit.topY);
  const endTopY = Number(endHit.topY);
  if (!Number.isFinite(topY) || !Number.isFinite(endTopY)) return;
  if (Math.abs(topY - endTopY) > 0.2) {
    toast(t('facadeCapBad'), 'info', 2600);
    return;
  }

  const raw = endHit.point.clone().sub(startHit.point);
  raw.y = 0;
  if (raw.lengthSq() < 0.04) {
    toast(t('facadeBadRow'), 'info', 2600);
    return;
  }

  const axisX = startHit.longAxis?.clone?.() || new THREE.Vector3(1, 0, 0);
  if (axisX.lengthSq() < 1e-8) return;
  axisX.normalize();
  if (axisX.dot(raw) < 0) axisX.negate();
  const length = Math.abs(raw.dot(axisX));
  if (!(length >= 0.2)) {
    toast(t('facadeBadRow'), 'info', 2600);
    return;
  }

  const midpoint = startHit.point.clone().add(endHit.point).multiplyScalar(0.5);
  midpoint.y = 0;
  const perpendicular = new THREE.Vector3(-axisX.z, 0, axisX.x);
  const front = facadeFrontNormal();
  if (front && Math.abs(perpendicular.dot(front)) > 0.2) {
    if (perpendicular.dot(front) < 0) perpendicular.negate();
  } else {
    const toCamera = camera.position.clone().sub(midpoint);
    toCamera.y = 0;
    if (perpendicular.dot(toCamera) < 0) perpendicular.negate();
  }
  const axisZ = perpendicular.normalize();
  const axisY = new THREE.Vector3(0, 1, 0);
  // The profile is extruded along local X, which must form a right-handed
  // basis with up and the outward normal. Flip the run direction if needed;
  // the extrusion is symmetric along its length.
  const rightZ = new THREE.Vector3().crossVectors(axisX, axisY);
  if (rightZ.dot(axisZ) < 0) axisX.negate();

  const box = startHit.boardBox;
  let frontCoord = -Infinity;
  for (const x of [box.min.x, box.max.x]) {
    for (const z of [box.min.z, box.max.z]) {
      frontCoord = Math.max(frontCoord, x * axisZ.x + z * axisZ.z);
    }
  }
  const projectToFront = (point) => {
    const projected = point.clone();
    projected.y = 0;
    projected.addScaledVector(axisZ, frontCoord - (projected.x * axisZ.x + projected.z * axisZ.z));
    return projected;
  };
  const first = projectToFront(startHit.point);
  const second = projectToFront(endHit.point);
  const originPoint = axisX.dot(raw) >= 0 ? first : second;
  const capLift = Number(state.facadeElement?.capLift);
  const capInset = Number(state.facadeElement?.capInset);
  const capGap = Number.isFinite(capLift) ? capLift : FACADE_CAP_BOARD_GAP;
  const capInsetValue = Number.isFinite(capInset) ? capInset : 0;
  originPoint.addScaledVector(axisZ, FACADE_CAP_BOARD_GAP - capInsetValue);

  const info = state.facadeGeometries?.[state.facadeElement?.id] || null;
  const width = info?.base?.width || state.facadeElement?.width || 3.55;
  const height = info?.base?.height || state.facadeElement?.height || 0.13;
  const rowHeight = height;
  const bottomY = topY + capGap - rowHeight;
  const effectiveWidth = state.facadeElement?.effectiveWidth || width;
  const count = Math.max(1, Math.min(200, Math.ceil((length - width) / Math.max(effectiveWidth, 1e-6)) + 1));

  const params = {
    kind: 'blende',
    elementId: state.facadeElement?.id || 'bsh3',
    origin: new THREE.Vector3(originPoint.x, topY + capGap, originPoint.z).toArray(),
    axisX: axisX.toArray(),
    axisY: axisY.toArray(),
    axisZ: axisZ.toArray(),
    width,
    height,
    rowHeight,
    effectiveWidth,
    count,
    length,
    bottomY,
    offset: 0,
    color: facadeElementColor(state.facadeElement),
    strip: true,
    cap: true,
  };

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeCap(params);
    if (group) {
      placed = group.children.length;
      state.facadeRows.push({ group, params });
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    toast(t('facadeCapPlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

function createFacadeUnderRow(startHit, endHit) {
  if (!startHit?.point || !endHit?.point || !startHit.boardBox) return;
  const bottomY = Number(startHit.bottomY);
  const endBottomY = Number(endHit.bottomY);
  if (!Number.isFinite(bottomY) || !Number.isFinite(endBottomY)) return;
  if (Math.abs(bottomY - endBottomY) > 0.2) {
    toast(t('facadeUnderBad'), 'info', 2600);
    return;
  }

  const raw = endHit.point.clone().sub(startHit.point);
  raw.y = 0;
  if (raw.lengthSq() < 0.04) {
    toast(t('facadeBadRow'), 'info', 2600);
    return;
  }

  const axisX = startHit.longAxis?.clone?.() || new THREE.Vector3(1, 0, 0);
  if (axisX.lengthSq() < 1e-8) return;
  axisX.normalize();
  if (axisX.dot(raw) < 0) axisX.negate();
  const length = Math.abs(raw.dot(axisX));
  if (!(length >= 0.2)) {
    toast(t('facadeBadRow'), 'info', 2600);
    return;
  }

  const midpoint = startHit.point.clone().add(endHit.point).multiplyScalar(0.5);
  midpoint.y = 0;
  const perpendicular = new THREE.Vector3(-axisX.z, 0, axisX.x);
  const front = facadeFrontNormal();
  if (front && Math.abs(perpendicular.dot(front)) > 0.2) {
    if (perpendicular.dot(front) < 0) perpendicular.negate();
  } else {
    const toCamera = camera.position.clone().sub(midpoint);
    toCamera.y = 0;
    if (perpendicular.dot(toCamera) < 0) perpendicular.negate();
  }
  const axisZ = perpendicular.normalize();
  const axisY = new THREE.Vector3(0, 1, 0);
  const rightZ = new THREE.Vector3().crossVectors(axisX, axisY);
  if (rightZ.dot(axisZ) < 0) axisX.negate();

  const box = startHit.boardBox;
  let backCoord = Infinity;
  for (const x of [box.min.x, box.max.x]) {
    for (const z of [box.min.z, box.max.z]) {
      backCoord = Math.min(backCoord, x * axisZ.x + z * axisZ.z);
    }
  }
  const projectToBack = (point) => {
    const projected = point.clone();
    projected.y = 0;
    projected.addScaledVector(axisZ, backCoord - (projected.x * axisZ.x + projected.z * axisZ.z));
    return projected;
  };
  const first = projectToBack(startHit.point);
  const second = projectToBack(endHit.point);
  const originPoint = axisX.dot(raw) >= 0 ? first : second;
  originPoint.addScaledVector(axisZ, FACADE_UNDER_FORWARD_OFFSET);

  const info = state.facadeGeometries?.[state.facadeElement?.id] || null;
  const width = info?.base?.width || state.facadeElement?.width || 3.55;
  const height = info?.base?.height || state.facadeElement?.height || 0.0191;
  const rowHeight = height;
  const initialOffset = Number.isFinite(Number(state.facadeElement?.offset))
    ? Number(state.facadeElement.offset)
    : 0;
  const originY = bottomY + initialOffset;
  const effectiveWidth = state.facadeElement?.effectiveWidth || width;
  const count = Math.max(1, Math.min(200, Math.ceil((length - width) / Math.max(effectiveWidth, 1e-6)) + 1));

  const params = {
    kind: 'blende',
    elementId: state.facadeElement?.id || 'bsh2',
    origin: new THREE.Vector3(originPoint.x, originY, originPoint.z).toArray(),
    axisX: axisX.toArray(),
    axisY: axisY.toArray(),
    axisZ: axisZ.toArray(),
    width,
    height,
    rowHeight,
    effectiveWidth,
    count,
    length,
    bottomY: originY - rowHeight,
    offset: initialOffset,
    color: facadeElementColor(state.facadeElement),
    strip: true,
    cap: true,
    under: true,
  };

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeCap(params);
    if (group) {
      placed = group.children.length;
      state.facadeRows.push({ group, params });
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    toast(t('facadeUnderPlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

function facadeDetailRowParams({
  elementId, origin, axisX, axisY, axisZ, length, color, stretch = false,
  detailKey, detailLabel, swapLegs = false,
}) {
  const width = 1;
  const elementHeight = state.facadeElement?.id === elementId
    ? state.facadeElement?.height
    : null;
  const height = state.facadeGeometries?.[elementId]?.base?.height
    || elementHeight
    || (elementId === 'detail4' ? 0.061 : FACADE_DETAIL_WIDTH);
  const effectiveWidth = width;
  const resolvedKey = detailKey || (elementId === 'detail4' ? 'detail4' : 'detail1');
  const resolvedLabel = detailLabel
    || (elementId === 'detail4' ? 'Detail 4' : t('facadeDetailGroupName'));
  const count = stretch
    ? 1
    : Math.max(1, Math.min(200, Math.ceil((length - width) / effectiveWidth) + 1));
  return {
    kind: 'blende',
    elementId: elementId || 'detail1-blende',
    origin: origin.toArray(),
    axisX: axisX.toArray(),
    axisY: axisY.toArray(),
    axisZ: axisZ.toArray(),
    width,
    height,
    rowHeight: height,
    effectiveWidth,
    count,
    length,
    bottomY: origin.y,
    offset: 0,
    color,
    strip: true,
    cap: true,
    detail: true,
    detailKey: resolvedKey,
    detailLabel: resolvedLabel,
    ...(stretch ? { stretch: true } : {}),
    ...(swapLegs ? { swapLegs: true } : {}),
  };
}

function facadeBoxProjection(box, axis) {
  const point = new THREE.Vector3();
  let min = Infinity;
  let max = -Infinity;
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const value = point.set(x, y, z).dot(axis);
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
    }
  }
  return { min, max };
}

function facadeDetailRowSides(box, normal, widthAxis) {
  const keep = { skipLeft: false, skipRight: false };
  const targets = state.facadeDetailTargets || [];
  if (targets.length < 2) return keep;

  const front = facadeBoxProjection(box, normal).max;
  const selectedFrontRange = facadeBoxProjection(box, normal);
  const selectedThickness = selectedFrontRange.max - selectedFrontRange.min;
  const selectedWidth = facadeBoxProjection(box, widthAxis);
  const selectedMinY = box.min.y;
  const selectedMaxY = box.max.y;
  const selectedHeight = selectedMaxY - selectedMinY;
  const widths = [];

  for (const element of targets) {
    if (!element.object) continue;
    const targetBox = new THREE.Box3().setFromObject(element.object);
    if (targetBox.isEmpty()) continue;
    if (targetBox.max.y < selectedMinY - 0.25 || targetBox.min.y > selectedMaxY + 0.25) continue;

    const targetHeight = targetBox.max.y - targetBox.min.y;
    if (Math.abs(targetHeight - selectedHeight) > 0.3) continue;

    // Only boards on the same front plane and with the same thickness belong
    // to this garage row. Other vertical boards on the facade (posts, thinner
    // trims or the horizontal Blende) would otherwise widen the row extremes.
    const targetFrontRange = facadeBoxProjection(targetBox, normal);
    if (Math.abs(targetFrontRange.max - front) > 0.12) continue;
    const targetThickness = targetFrontRange.max - targetFrontRange.min;
    if (Math.abs(targetThickness - selectedThickness) > 0.03) continue;

    // A perpendicular corner board also has the same thickness and height, but
    // its narrow side faces the facade; it must not widen the row extremes.
    const targetWidthRange = facadeBoxProjection(targetBox, widthAxis);
    const targetWidthSize = targetWidthRange.max - targetWidthRange.min;
    if (!(targetWidthSize >= 0.2)) continue;
    widths.push(targetWidthRange);
  }

  if (widths.length < 2) return keep;
  const min = Math.min(...widths.map((entry) => entry.min));
  const max = Math.max(...widths.map((entry) => entry.max));

  // The outermost board of a garage row does not get a side trim on the
  // garage-edge side; its inner side and the top trim remain.
  return {
    skipLeft: selectedWidth.min <= min + 0.02,
    skipRight: selectedWidth.max >= max - 0.02,
  };
}

function facadeDetailHorizontalBlende(verticalBox, frontNormal, widthAxis = null, spanRange = null) {
  if (!verticalBox || verticalBox.isEmpty()) return null;
  const verticalFront = facadeBoxProjection(verticalBox, frontNormal).max;
  let best = null;
  for (const element of state.facadeBlendeTargets || []) {
    const box = new THREE.Box3().setFromObject(element.object);
    if (box.isEmpty()) continue;
    const rise = box.min.y - verticalBox.max.y;
    if (rise < -0.02 || rise > 0.2) continue;
    const front = facadeBoxProjection(box, frontNormal).max;
    if (Math.abs(front - verticalFront) > 0.15) continue;
    if (widthAxis && spanRange) {
      const width = facadeBoxProjection(box, widthAxis);
      if (width.min > spanRange.min + 0.03 || width.max < spanRange.max - 0.03) continue;
    } else if (
      box.max.x < verticalBox.min.x - 0.02 || box.min.x > verticalBox.max.x + 0.02
      || box.max.z < verticalBox.min.z - 0.02 || box.min.z > verticalBox.max.z + 0.02
    ) {
      continue;
    }
    const gap = Math.abs(rise) + Math.abs(front - verticalFront);
    if (!best || gap < best.gap) best = { element, box, gap };
  }
  return best;
}

function facadeDetailFrameExists(box) {
  if (!box || box.isEmpty()) return false;
  const area = box.clone().expandByScalar(0.02);
  for (const row of state.facadeRows) {
    if (!facadeRowHasVisibleSheet(row)) continue;
    const params = row.params;
    if (!params || params.elementId !== 'detail1-blende') continue;
    const origin = new THREE.Vector3().fromArray(params.origin || []);
    const axisX = new THREE.Vector3().fromArray(params.axisX || []);
    const length = Number.isFinite(Number(params.length)) ? Number(params.length) : 0;
    const end = origin.clone().addScaledVector(axisX, length);
    if (area.containsPoint(origin) || area.containsPoint(end)) return true;
  }
  return false;
}

function facadeDetailSpanExists(startBox, minWidth, maxWidth, widthAxis, frontNormal) {
  if (!startBox || startBox.isEmpty()) return false;
  const newMin = Math.min(minWidth, maxWidth);
  const newMax = Math.max(minWidth, maxWidth);
  const front = facadeBoxProjection(startBox, frontNormal).max;
  for (const row of state.facadeRows) {
    if (!facadeRowHasVisibleSheet(row)) continue;
    const params = row.params;
    if (!params || params.elementId !== 'detail1-span') continue;
    const origin = new THREE.Vector3().fromArray(params.origin || []);
    const axisX = new THREE.Vector3().fromArray(params.axisX || []);
    const length = Number.isFinite(Number(params.length)) ? Number(params.length) : 0;
    const end = origin.clone().addScaledVector(axisX, length);

    // Only a repeated span across the same opening is blocked. A span on the
    // other side of a shared board has a disjoint width interval and remains
    // available; frame rows are a different mode and never block the span.
    const first = origin.dot(widthAxis);
    const second = end.dot(widthAxis);
    const rowMin = Math.min(first, second);
    const rowMax = Math.max(first, second);
    if (Math.min(newMax, rowMax) - Math.max(newMin, rowMin) <= 0.005) continue;
    if (Math.abs(origin.dot(frontNormal) - front) > 0.25) continue;
    return true;
  }
  return false;
}

function facadeDetailFrameRows(hit, {
  elementId = 'detail1-blende',
  color = facadeElementColor(state.facadeElement),
} = {}) {
  const box = hit?.boardBox?.clone?.();
  if (!box || box.isEmpty()) return null;

  const normal = hit.normal?.clone();
  if (!normal) return null;
  normal.y = 0;
  if (normal.lengthSq() < 1e-8) return null;
  normal.normalize();

  const up = new THREE.Vector3(0, 1, 0);
  const widthAxis = new THREE.Vector3().crossVectors(up, normal).normalize();
  if (widthAxis.lengthSq() < 1e-8) return null;

  const widthRange = facadeBoxProjection(box, widthAxis);
  const frontRange = facadeBoxProjection(box, normal);
  const height = box.max.y - box.min.y;
  const thickness = frontRange.max - frontRange.min;
  const width = widthRange.max - widthRange.min;
  if (!(height >= 0.3) || !(thickness >= 0.02) || !(width >= 0.1)) return null;

  const center = box.getCenter(new THREE.Vector3());
  const pointAt = (widthCoord, y, frontCoord) => {
    const point = center.clone();
    point.addScaledVector(widthAxis, widthCoord - center.dot(widthAxis));
    point.addScaledVector(normal, frontCoord - center.dot(normal));
    point.y = y;
    return point;
  };

  const front = frontRange.max;
  const back = front - thickness;
  const left = widthRange.min;
  const right = widthRange.max;
  const rowSides = facadeDetailRowSides(box, normal, widthAxis);
  const rows = [];

  // Top: the 70 mm face lies on the front face, mirrored vertically so the
  // 7 mm hem is at the board top edge and the flat edge is at the bottom.
  {
    const axisX = widthAxis.clone();
    const axisY = up.clone();
    const axisZ = normal.clone();
    const origin = pointAt(left, box.max.y - FACADE_DETAIL_WIDTH, front);
    rows.push(facadeDetailRowParams({
      elementId, origin, axisX, axisY, axisZ, length: width, color,
    }));
  }

  if (!rowSides.skipLeft) {
    // Left side: mirrored side trim, its 7 mm hem at the rear board edge and
    // the 70 mm face running forward, flush to that rear edge.
    const axisX = up.clone();
    const axisY = normal.clone().negate();
    const axisZ = widthAxis.clone().negate();
    const origin = pointAt(left, box.min.y - FACADE_DETAIL_BELOW, back + FACADE_DETAIL_WIDTH)
      .addScaledVector(axisZ, -FACADE_DETAIL_SEAT);
    rows.push(facadeDetailRowParams({
      elementId, origin, axisX, axisY, axisZ, length: height + FACADE_DETAIL_BELOW, color,
    }));
  }

  if (!rowSides.skipRight) {
    // Right side: same mirrored side trim, from the top down to 10 mm below
    // the bottom. The hem is at the rear edge on this side too.
    const axisX = up.clone().negate();
    const axisY = normal.clone().negate();
    const axisZ = widthAxis.clone();
    const origin = pointAt(right, box.max.y, back + FACADE_DETAIL_WIDTH)
      .addScaledVector(axisZ, -FACADE_DETAIL_SEAT);
    rows.push(facadeDetailRowParams({
      elementId, origin, axisX, axisY, axisZ, length: height + FACADE_DETAIL_BELOW, color,
    }));
  }

  return rows;
}

function createFacadeDetailFrameRow(hit) {
  const box = hit?.boardBox?.clone?.();
  if (!box || box.isEmpty()) return;
  if (facadeDetailFrameExists(box)) {
    toast(t('facadeDetailAlreadyPlaced'), 'info', 2600);
    return;
  }

  const rows = facadeDetailFrameRows(hit, {
    elementId: state.facadeElement?.id || 'detail1-blende',
    color: facadeElementColor(state.facadeElement),
  });
  if (!rows?.length) {
    toast(t('facadeDetailNoHit'), 'info', 2400);
    return;
  }

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    for (const params of rows) {
      const group = buildFacadeCap(params);
      if (!group) continue;
      placed += group.children.length;
      state.facadeRows.push({ group, params });
    }
    if (placed > 0) {
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    toast(t('facadeDetailFramePlaced', { n: placed }), 'info', 3000);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

function facadeDetail4RowMatches(row, box, normal) {
  if (!box || box.isEmpty()) return false;
  const params = row?.params;
  if (!params || params.elementId !== 'detail4') return false;
  const origin = new THREE.Vector3().fromArray(params.origin || []);
  if (!box.clone().expandByScalar(0.03).containsPoint(origin)) return false;
  const axisZ = new THREE.Vector3().fromArray(params.axisZ || []);
  return axisZ.dot(normal) > 0.99;
}

function facadeDetail4Exists(box, normal) {
  return (state.facadeRows || [])
    .some((row) => facadeRowHasVisibleSheet(row) && facadeDetail4RowMatches(row, box, normal));
}

/**
 * Returns the outward normal of the closest existing facade row. In models
 * with several carports or gable walls the global model center cannot tell
 * which side of a given wall is outside, but the nearest trapezblech/wall row
 * already knows its own outward direction.
 */
function facadeDetail4OutwardHint(box, widthAxis) {
  const center = box.getCenter(new THREE.Vector3());
  const centerCoord = center.dot(widthAxis);
  let nearest = null;
  let upSlope = null;
  for (const row of state.facadeRows || []) {
    if (!facadeRowHasVisibleSheet(row)) continue;
    const params = row.params || {};
    if (params.elementId === 'detail4' || params.detail === true) continue;
    if (params.elementId === 'torblechkappe' || params.elementId === 'torblende-senkrecht') {
      continue;
    }
    const origin = new THREE.Vector3().fromArray(params.origin || []);
    if (!Number.isFinite(origin.x)) continue;
    const normal = new THREE.Vector3().fromArray(params.axisZ || []);
    normal.y = 0;
    if (normal.lengthSq() < 1e-6) continue;
    normal.normalize();
    if (Math.abs(normal.dot(widthAxis)) < 0.2) continue;
    const distance = Math.abs(centerCoord - origin.dot(widthAxis));
    if (!nearest || distance < nearest.distance) nearest = { distance, normal };

    // A single-pitch roof has a row only at its eave. A post on the up-slope
    // side of that row stands at the high side of the roof, so its outside is
    // the opposite of the eave normal.
    const slope = new THREE.Vector3().fromArray(params.axisY || []);
    slope.y = 0;
    if (slope.lengthSq() < 1e-6) continue;
    slope.normalize();
    const along = center.clone().sub(origin).dot(slope);
    if (along <= 0.1) continue;
    if (!upSlope || distance < upSlope.distance) {
      upSlope = { distance, normal: normal.clone().negate() };
    }
  }
  if (nearest && nearest.distance < 1.0) {
    return { normal: nearest.normal, upSlope: false };
  }
  if (upSlope && upSlope.distance < 30) {
    return { normal: upSlope.normal, upSlope: true };
  }
  return nearest ? { normal: nearest.normal, upSlope: false } : null;
}

function createFacadeDetail4Row(hit, options = {}) {
  const { record = true, silent = false, color = null, refresh = true } = options;
  const box = hit?.boardBox?.clone?.();
  if (!box || box.isEmpty()) return 0;
  const size = box.getSize(new THREE.Vector3());
  if (size.y < 1.0) {
    if (!silent) toast(t('facadeDetail4NoHit'), 'info', 2400);
    return 0;
  }
  if (Math.abs(hit.normal?.y || 0) > 0.55) {
    if (!silent) toast(t('facadeDetail4BadSide'), 'info', 2600);
    return 0;
  }

  const normal = hit.normal?.clone();
  if (!normal) return 0;
  normal.y = 0;
  if (normal.lengthSq() < 1e-8) return 0;
  normal.normalize();
  if (facadeDetail4Exists(box, normal)) {
    if (!silent) toast(t('facadeDetail4Already'), 'info', 2600);
    return 0;
  }

  const up = new THREE.Vector3(0, 1, 0);
  const down = new THREE.Vector3(0, -1, 0);
  const center = box.getCenter(new THREE.Vector3());
  const widthAxis = new THREE.Vector3().crossVectors(up, normal).normalize();
  if (widthAxis.lengthSq() < 1e-8) return 0;
  // The cover is asymmetric. Point its long overhang away from the inside of
  // the building so the two garage edges get mirrored runs instead of one
  // correct and one flipped. Ignore tiny projections from the model center or
  // camera; they are numerical noise and used to flip the run at random.
  const inward = facadeModelBounds().getCenter(new THREE.Vector3()).sub(center);
  inward.y = 0;
  let projection = inward.lengthSq() > 1e-6
    ? widthAxis.dot(inward.normalize())
    : 0;
  if (Math.abs(projection) < 0.05) {
    inward.copy(center).sub(camera.position);
    inward.y = 0;
    projection = inward.lengthSq() > 1e-8
      ? widthAxis.dot(inward.normalize())
      : 0;
  }
  const hint = facadeDetail4OutwardHint(box, widthAxis);
  const outwardHint = hint?.normal || null;
  let vertical = down;
  let topY = box.max.y;
  let mirror = projection > 0.05;
  if (outwardHint && Math.abs(widthAxis.dot(outwardHint)) > 0.05) {
    mirror = widthAxis.dot(outwardHint) < 0;
  }
  if (mirror) {
    // Mirroring the width must keep the basis right-handed, so the length
    // axis flips too. The profile is symmetric along its length, so the run
    // still covers the same post span.
    widthAxis.negate();
    vertical = up;
    topY = box.min.y - 0.01;
  }
  const widthRange = facadeBoxProjection(box, widthAxis);
  const frontRange = facadeBoxProjection(box, normal);
  const profileWidth = state.facadeGeometries?.detail4?.base?.height
    || state.facadeElement?.height || 0.061;
  const widthCenter = (widthRange.min + widthRange.max) / 2;
  // Detail 4 is a U-cover: the 61 mm web sits on the wood and the 10/30 mm
  // legs wrap the post. Its mesh origin is at the open end, so sink the whole
  // profile into the post until the 1 mm web is flush with the wood. The
  // remaining 1 mm keeps the outer face just proud, so it stays visible.
  // The side shift aligns the short leg with the face edge: 10 mm on a 40 mm
  // face, and the matching half-overhang on 48 mm and 60 mm faces.
  const woodOffset = 0.030;
  const faceWidth = widthRange.max - widthRange.min;
  const sideOffset = Math.abs(faceWidth - 0.04) <= 0.012
    ? 0.010
    : Math.max(0, (profileWidth - faceWidth) / 2);
  const origin = center.clone();
  origin.addScaledVector(
    widthAxis,
    (widthCenter - profileWidth / 2 + sideOffset) - center.dot(widthAxis),
  );
  origin.addScaledVector(
    normal,
    (frontRange.max + 0.001 - woodOffset) - center.dot(normal),
  );
  // The basis (vertical, widthAxis, normal) is right-handed, so the quaternion
  // is a pure rotation. Without a mirror the run starts at the post top and
  // reaches 10 mm below the bottom; with a mirror it starts 10 mm below and
  // grows upward.
  origin.y = topY;

  const params = facadeDetailRowParams({
    elementId: 'detail4',
    origin,
    axisX: vertical,
    axisY: widthAxis,
    axisZ: normal,
    length: size.y + 0.01,
    color: color || facadeElementColor(state.facadeElement),
    stretch: true,
    detailKey: 'detail4',
    detailLabel: 'Detail 4',
    swapLegs: hint?.upSlope === true,
  });

  let placed = 0;
  const place = () => {
    const group = buildFacadeCap(params);
    if (!group) return;
    placed = group.children.length;
    state.facadeRows.push({ group, params });
    state.facadeBaseHandleRow = null;
    state.facadeBlendeHandleRow = null;
    if (refresh) refreshFacadeSheets(true);
  };
  if (record) recordHistoryAction(t('historyFacade'), place);
  else place();

  if (!silent) {
    if (placed > 0) {
      toast(t('facadeDetail4Placed', { n: placed }), 'info', 2800);
    } else {
      toast(t('facadeBadRow'), 'warn', 2600);
    }
  }
  resetFacadeRoofPlacement();
  return placed;
}

function facadeTorblechParams(box, normal, point = null, element = state.facadeElement) {
  if (!box || box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  if (size.y < 0.3) return null;

  const dir = normal?.clone?.();
  if (!dir) return null;
  dir.y = 0;
  if (dir.lengthSq() < 1e-8) return null;
  dir.normalize();

  const up = new THREE.Vector3(0, 1, 0);
  const widthAxis = new THREE.Vector3().crossVectors(up, dir).normalize();
  if (widthAxis.lengthSq() < 1e-8) return null;
  const widthRange = facadeBoxProjection(box, widthAxis);
  const frontRange = facadeBoxProjection(box, dir);
  const width = widthRange.max - widthRange.min;
  if (!(width >= 0.1)) return null;

  const target = element || {};
  const id = target.id || 'torblechkappe';
  const base = state.facadeGeometries?.[id]?.base;
  const panelWidth = base?.width || target.width || 0.55;
  const panelHeight = base?.height || target.height || 0.38;
  const height = target.height || panelHeight;
  const concreteY = findFacadeTorblechConcreteY(point || box.getCenter(new THREE.Vector3()));
  const bottomY = concreteY + 0.001;
  const center = box.getCenter(new THREE.Vector3());
  const origin = center.clone();
  // The board width defines the cap width; the local X axis runs from the
  // right board edge to the left one, so the cap is centered exactly.
  origin.addScaledVector(widthAxis, widthRange.max - center.dot(widthAxis));
  // The mesh is depth-flipped at load, so its wide flat face is local z=0.
  // Sink it 1 mm into the rear of the Blende; the 12 mm return runs away from
  // the board.
  origin.addScaledVector(dir, (frontRange.min + 0.001) - center.dot(dir));
  origin.y = bottomY;

  return {
    kind: 'blende',
    elementId: id,
    origin: origin.toArray(),
    axisX: widthAxis.clone().negate().toArray(),
    axisY: up.toArray(),
    axisZ: dir.clone().negate().toArray(),
    width: panelWidth,
    height: panelHeight,
    rowHeight: height,
    effectiveWidth: panelWidth,
    count: 1,
    length: width,
    bottomY,
    offset: 0,
    color: facadeElementColor(target),
    strip: true,
    cap: true,
    stretch: true,
  };
}

function createFacadeTorblechRow(hit) {
  const params = facadeTorblechParams(hit?.boardBox, hit?.normal, hit?.point);
  if (!params) {
    toast(t('facadeTorblechNoHit'), 'info', 2400);
    return;
  }

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeCap(params);
    if (!group) return;
    placed = group.children.length;
    state.facadeRows.push({ group, params });
    state.facadeBaseHandleRow = null;
    state.facadeBlendeHandleRow = null;
    refreshFacadeSheets(true);
  });

  if (placed > 0) {
    toast(t('facadeTorblechPlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

async function autoPlaceTorblechkappe(element = state.facadeElement) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }

  let target = element?.detailMode === 'torblechkappe' ? element : null;
  if (!target) {
    await loadFacadeElements();
    target = (state.facadeElements || [])
      .find((item) => item.detailMode === 'torblechkappe') || null;
  }
  if (!target) {
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  try {
    await ensureFacadeElement(target);
  } catch (error) {
    console.error('Torblechkappe geometry failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }

  prepareFacadeTargets();
  // Reuse the Detail 1 board detector: it isolates vertical Blende boards and
  // resolves the side from the nearest saved facade row.
  const paramsList = [];
  for (const run of facadeDetailAutoRuns()) {
    for (const board of run.boards) {
      const params = facadeTorblechParams(
        board.box,
        run.frontNormal,
        board.box.getCenter(new THREE.Vector3()),
        target,
      );
      if (params) paramsList.push(params);
    }
  }

  let rows = 0;
  recordHistoryAction(t('historyFacade'), () => {
    // Auto is a full recompute: old Torblechkappe rows carry the previous
    // orientation and may sit on boards that no longer exist.
    for (let index = state.facadeRows.length - 1; index >= 0; index -= 1) {
      const row = state.facadeRows[index];
      if (row.params?.elementId !== 'torblechkappe') continue;
      state.facadeRows.splice(index, 1);
      facadeGroup.remove(row.group);
      disposeFacadeRowGroup(row.group);
    }
    for (const params of paramsList) {
      const group = buildFacadeCap(params);
      if (!group) continue;
      rows += group.children.length;
      state.facadeRows.push({ group, params });
    }
    if (rows > 0) {
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (rows > 0) {
    setFacadeOpen(false);
    toast(t('facadeTorblechAutoPlaced', { n: rows }), 'info', 3500);
  } else {
    toast(t('facadeTorblechAutoNothing'), 'warn', 3200);
  }
}

function facadeTorblendeParams(box, normal, element = state.facadeElement) {
  if (!box || box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  if (size.y < 0.3) return null;

  const dir = normal?.clone?.();
  if (!dir) return null;
  dir.y = 0;
  if (dir.lengthSq() < 1e-8) return null;
  dir.normalize();

  const up = new THREE.Vector3(0, 1, 0);
  const widthAxis = new THREE.Vector3().crossVectors(up, dir).normalize();
  if (widthAxis.lengthSq() < 1e-8) return null;
  const widthRange = facadeBoxProjection(box, widthAxis);
  const frontRange = facadeBoxProjection(box, dir);
  const boardWidth = widthRange.max - widthRange.min;
  if (!(boardWidth >= 0.1)) return null;

  const target = element || {};
  const id = target.id || 'torblende-senkrecht';
  const base = state.facadeGeometries?.[id]?.base;
  const panelWidth = base?.width || target.width || 0.555;
  const panelHeight = base?.height || target.height || 1;
  const depth = base?.depth || 0.08;
  const coverWidth = boardWidth + 0.005;
  // The profile is one board high plus a 10 mm skirt below the board.
  const coverHeight = size.y + 0.01;
  const bottomY = box.min.y - 0.01;
  const center = box.getCenter(new THREE.Vector3());
  const origin = center.clone();
  // The local +X axis runs from the left cover edge to the right one, so the
  // 555 mm profile overhangs a 550 mm Blende by 2.5 mm per side.
  origin.addScaledVector(widthAxis, (widthRange.min - 0.0025) - center.dot(widthAxis));
  // The U-web is the local max-z face. Keep it 2 mm proud of the front face;
  // the two legs run back around the sides of the Blende.
  origin.addScaledVector(dir, (frontRange.max + 0.002 - depth) - center.dot(dir));
  origin.y = bottomY;

  return {
    kind: 'blende',
    elementId: id,
    origin: origin.toArray(),
    axisX: widthAxis.toArray(),
    axisY: up.toArray(),
    axisZ: dir.toArray(),
    width: panelWidth,
    height: panelHeight,
    rowHeight: coverHeight,
    effectiveWidth: panelWidth,
    count: 1,
    length: coverWidth,
    bottomY,
    offset: 0,
    color: facadeElementColor(target),
    strip: true,
    cap: true,
    stretch: true,
  };
}

function captureFacadeCornerWall(sheet) {
  if (!sheet || !isFacadeSheetVisible(sheet) || !Number.isInteger(sheet.rowIndex)) return null;
  const row = state.facadeRows?.[sheet.rowIndex];
  const params = row?.params;
  if (!params) return null;
  const elementId = String(params.elementId || '');
  const isBlendeSide = elementId === 'bsh4' || elementId === 'bsh3';
  if (params.kind === 'roof' || params.kind === 'base') return null;
  if (params.detail === true || elementId.startsWith('detail')) return null;
  if (elementId !== 'wandtrapezblech' && !isBlendeSide) return null;
  if (params.kind === 'blende' && !isBlendeSide) return null;
  if (elementId === 'profil-aussenecke') return null;

  const axisY = new THREE.Vector3().fromArray(params.axisY || []);
  if (!(axisY.y >= 0.75)) return null;
  const normal = new THREE.Vector3().fromArray(params.axisZ || []);
  if (Math.abs(normal.y) > 0.45) return null;
  normal.y = 0;
  if (normal.lengthSq() < 1e-6) return null;
  normal.normalize();

  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3().crossVectors(up, normal).normalize();
  if (tangent.lengthSq() < 1e-6) return null;
  const origin = new THREE.Vector3().fromArray(params.origin || []);
  const length = Number(params.length);
  if (!Number.isFinite(length) || length < 0.2) return null;

  const box = new THREE.Box3().setFromObject(row.group);
  if (box.isEmpty()) return null;
  let front = -Infinity;
  const corner = new THREE.Vector3();
  const worldMin = new THREE.Vector3(Infinity, Infinity, Infinity);
  const worldMax = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  let sampledGeometry = false;
  row.group.updateWorldMatrix(true, true);
  row.group.traverse((child) => {
    if (!child.isMesh || !child.visible || child.userData?.facadeProxy) return;
    const geometry = child.geometry;
    if (!geometry?.attributes?.position) return;
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox;
    if (!bounds || bounds.isEmpty()) return;
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        for (const z of [bounds.min.z, bounds.max.z]) {
          corner.set(x, y, z).applyMatrix4(child.matrixWorld);
          front = Math.max(front, corner.dot(normal));
          worldMin.min(corner);
          worldMax.max(corner);
          sampledGeometry = true;
        }
      }
    }
  });
  if (!sampledGeometry) {
    for (let xi = 0; xi < 2; xi += 1) {
      for (let zi = 0; zi < 2; zi += 1) {
        corner.set(
          xi ? box.max.x : box.min.x,
          0,
          zi ? box.max.z : box.min.z,
        );
        front = Math.max(front, corner.dot(normal));
      }
    }
  }
  if (!Number.isFinite(front)) return null;
  const center = sampledGeometry
    ? worldMin.clone().add(worldMax).multiplyScalar(0.5)
    : box.getCenter(new THREE.Vector3());

  return {
    row,
    sheet,
    normal,
    tangent,
    origin,
    length,
    box,
    front,
    center,
  };
}

function facadeCornerWallTopAt(wall, t) {
  let best = null;
  for (const child of wall.row.group.children) {
    const sheet = child.userData?.facadeSheet;
    if (!sheet || child.visible === false || sheet.hidden === true) continue;
    if (!Number.isFinite(sheet.visibleWidth) || !Number.isFinite(sheet.leftOffset)) {
      continue;
    }
    const local = t - sheet.leftOffset;
    if (local < -0.05 || local > sheet.visibleWidth + 0.05) continue;
    const ratio = THREE.MathUtils.clamp(
      local / Math.max(sheet.visibleWidth, 1e-6),
      0,
      1,
    );
    const top = Number.isFinite(sheet.topLeft) && Number.isFinite(sheet.topRight)
      ? sheet.topLeft + (sheet.topRight - sheet.topLeft) * ratio
      : wall.box.max.y;
    const bottom = Number.isFinite(sheet.bottomY) ? sheet.bottomY : wall.box.min.y;
    const distance = Math.abs(local - sheet.visibleWidth / 2);
    if (!best || distance < best.distance) best = { top, bottom, distance };
  }
  return best || { top: wall.box.max.y, bottom: wall.box.min.y };
}

function createFacadeOuterCornerRow(startWall, endWall, options = {}) {
  const silent = options.silent === true;
  const commit = options.commit !== false;
  if (!startWall || !endWall || startWall.row === endWall.row) return null;
  if (!facadeRowHasVisibleSheet(startWall.row) || !facadeRowHasVisibleSheet(endWall.row)) {
    return null;
  }
  const nA = startWall.normal;
  const nB = endWall.normal;
  const det = nA.x * nB.z - nA.z * nB.x;
  if (Math.abs(det) < 0.05) {
    if (!silent) toast(t('facadeCornerNotSquare'), 'info', 2800);
    return null;
  }

  const x = (startWall.front * nB.z - endWall.front * nA.z) / det;
  const z = (nA.x * endWall.front - nB.x * startWall.front) / det;
  const corner = new THREE.Vector3(x, 0, z);

  const tA = (corner.x - startWall.origin.x) * startWall.tangent.x
    + (corner.z - startWall.origin.z) * startWall.tangent.z;
  const tB = (corner.x - endWall.origin.x) * endWall.tangent.x
    + (corner.z - endWall.origin.z) * endWall.tangent.z;
  const distA = Math.min(Math.abs(tA), Math.abs(tA - startWall.length));
  const distB = Math.min(Math.abs(tB), Math.abs(tB - endWall.length));
  if (distA > 0.8 || distB > 0.8) {
    if (!silent) toast(t('facadeCornerNotAtEnd'), 'info', 2800);
    return null;
  }

  const awayA = startWall.tangent.clone().normalize();
  if ((startWall.center.x - corner.x) * awayA.x
    + (startWall.center.z - corner.z) * awayA.z < 0) {
    awayA.negate();
  }
  const awayB = endWall.tangent.clone().normalize();
  if ((endWall.center.x - corner.x) * awayB.x
    + (endWall.center.z - corner.z) * awayB.z < 0) {
    awayB.negate();
  }

  const up = new THREE.Vector3(0, 1, 0);
  const crossAB = awayA.z * awayB.x - awayA.x * awayB.z;
  if (Math.abs(crossAB) < 0.05) {
    if (!silent) toast(t('facadeCornerNotSquare'), 'info', 2800);
    return null;
  }
  const wingX = crossAB > 0 ? awayA : awayB;
  const wingZ = crossAB > 0 ? awayB : awayA;
  const axisX = wingX.clone().normalize();
  const axisZ = axisX.clone().cross(up).normalize();
  if (!Number.isFinite(axisX.x) || !Number.isFinite(axisZ.x)) {
    if (!silent) toast(t('facadeCornerNotSquare'), 'info', 2800);
    return null;
  }
  const wingAngle = Math.atan2(
    wingX.z * wingZ.x - wingX.x * wingZ.z,
    wingX.dot(wingZ),
  );
  const cornerBendAngle = wingAngle - Math.PI / 2;

  const topA = facadeCornerWallTopAt(startWall, tA);
  const topB = facadeCornerWallTopAt(endWall, tB);
  const topY = Math.max(topA.top, topB.top);
  const bottomY = Math.min(topA.bottom, topB.bottom);
  const height = topY - bottomY;
  if (!(height >= 0.2)) {
    if (!silent) toast(t('facadeCornerNotAtEnd'), 'info', 2800);
    return null;
  }

  const element = options.element || state.facadeElement || {};
  const id = element.id || 'profil-aussenecke';
  const base = state.facadeGeometries?.[id]?.base;
  const panelWidth = base?.width || element.width || 0.1025;
  const panelHeight = base?.height || element.height || 1;
  const outward = nA.clone().add(nB);
  if (outward.lengthSq() < 1e-6) return null;
  outward.normalize();
  const cornerWorld = corner.clone().addScaledVector(outward, 0.0015);
  const origin = cornerWorld
    .addScaledVector(axisX, -0.0025)
    .addScaledVector(axisZ, -0.13);
  origin.y = bottomY;

  const params = {
    kind: 'blende',
    elementId: id,
    origin: origin.toArray(),
    axisX: axisX.toArray(),
    axisY: up.toArray(),
    axisZ: axisZ.toArray(),
    width: panelWidth,
    height: panelHeight,
    rowHeight: height,
    effectiveWidth: panelWidth,
    count: 1,
    length: panelWidth,
    bottomY,
    offset: 0,
    color: facadeElementColor(element),
    strip: true,
    cap: true,
    stretch: true,
  };
  if (Math.abs(cornerBendAngle) > 1e-6) params.cornerBendAngle = cornerBendAngle;

  if (!commit) return params;

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeCap(params);
    if (!group) return;
    placed = group.children.length;
    state.facadeRows.push({ group, params });
    state.facadeBaseHandleRow = null;
    state.facadeBlendeHandleRow = null;
    refreshFacadeSheets(true);
  });

  if (!silent) {
    if (placed > 0) {
      toast(t('facadeCornerPlaced', { n: placed }), 'info', 2600);
    } else {
      toast(t('facadeBadRow'), 'warn', 2600);
    }
  }
  return params;
}

function facadeCornerWallFromRow(row, rowIndex) {
  if (!facadeRowHasVisibleSheet(row)) return null;
  for (const mesh of row.group.children) {
    const sheet = mesh.userData?.facadeSheet;
    if (!sheet || mesh.userData?.facadeProxy) continue;
    sheet.rowIndex = rowIndex;
    const wall = captureFacadeCornerWall(sheet);
    if (wall) return wall;
  }
  return null;
}

function facadeCornerExists(params) {
  const [x, y, z] = params.origin;
  const [ax, ay, az] = params.axisX;
  return state.facadeRows.some((row) => {
    if (!facadeRowHasVisibleSheet(row)) return false;
    const existing = row.params;
    if (existing?.elementId !== 'profil-aussenecke') return false;
    if (!Array.isArray(existing.origin) || !Array.isArray(existing.axisX)) return false;
    const dx = existing.origin[0] - x;
    const dy = existing.origin[1] - y;
    const dz = existing.origin[2] - z;
    if (dx * dx + dy * dy + dz * dz > 0.0009) return false;
    return Math.abs(
      existing.axisX[0] * ax + existing.axisX[1] * ay + existing.axisX[2] * az,
    ) > 0.99;
  });
}

async function autoPlaceOuterCorner(element = state.facadeElement) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }

  let target = element?.detailMode === 'outer-corner' ? element : null;
  if (!target) {
    await loadFacadeElements();
    target = (state.facadeElements || [])
      .find((item) => item.detailMode === 'outer-corner') || null;
  }
  if (!target) {
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  try {
    await ensureFacadeElement(target);
  } catch (error) {
    console.error('Profil Außenecke geometry failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }

  refreshFacadeSheets(false);
  const candidates = [];
  state.facadeRows.forEach((row, rowIndex) => {
    if (!facadeRowHasVisibleSheet(row)) return;
    const elementId = row.params?.elementId;
    if (elementId !== 'wandtrapezblech' && elementId !== 'bsh3' && elementId !== 'bsh4') return;
    const wall = facadeCornerWallFromRow(row, rowIndex);
    if (wall) candidates.push({ wall, kind: elementId });
  });

  const paramsList = [];
  for (let left = 0; left < candidates.length; left += 1) {
    for (let right = left + 1; right < candidates.length; right += 1) {
      const a = candidates[left];
      const b = candidates[right];
      // A corner profile must run down to the curb, so at least one side has
      // to be a wall row. Two wooden caps would produce a short band-height
      // strip instead of a full corner.
      if (a.kind !== 'wandtrapezblech' && b.kind !== 'wandtrapezblech') continue;
      const params = createFacadeOuterCornerRow(a.wall, b.wall, {
        silent: true,
        commit: false,
        element: target,
      });
      if (!params) continue;
      if (facadeCornerExists(params)) continue;
      if (paramsList.some((item) => {
        const dx = item.origin[0] - params.origin[0];
        const dy = item.origin[1] - params.origin[1];
        const dz = item.origin[2] - params.origin[2];
        return dx * dx + dy * dy + dz * dz < 0.0009;
      })) continue;
      paramsList.push(params);
    }
  }

  if (!paramsList.length) {
    toast(t('facadeCornerAutoNothing'), 'info', 3200);
    return;
  }

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    for (const params of paramsList) {
      const group = buildFacadeCap(params);
      if (!group) continue;
      placed += group.children.length;
      state.facadeRows.push({ group, params });
    }
    if (placed > 0) {
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    setFacadeOpen(false);
    toast(t('facadeCornerAutoPlaced', { n: paramsList.length }), 'info', 3500);
  } else {
    toast(t('facadeCornerAutoNothing'), 'warn', 3200);
  }
}

function createFacadeTorblendeRow(hit) {
  const params = facadeTorblendeParams(hit?.boardBox, hit?.normal);
  if (!params) {
    toast(t('facadeTorblendeNoHit'), 'info', 2400);
    return;
  }

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeCap(params);
    if (!group) return;
    placed = group.children.length;
    state.facadeRows.push({ group, params });
    state.facadeBaseHandleRow = null;
    state.facadeBlendeHandleRow = null;
    refreshFacadeSheets(true);
  });

  if (placed > 0) {
    toast(t('facadeTorblendePlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

async function autoPlaceTorblende(element = state.facadeElement) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }

  let target = element?.detailMode === 'torblende-senkrecht' ? element : null;
  if (!target) {
    await loadFacadeElements();
    target = (state.facadeElements || [])
      .find((item) => item.detailMode === 'torblende-senkrecht') || null;
  }
  if (!target) {
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  try {
    await ensureFacadeElement(target);
  } catch (error) {
    console.error('Torblende Senkrecht geometry failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }

  prepareFacadeTargets();
  // Reuse the Detail 1 board detector: it isolates vertical Blende boards and
  // resolves the side from the nearest saved facade row.
  const paramsList = [];
  for (const run of facadeDetailAutoRuns()) {
    for (const board of run.boards) {
      const params = facadeTorblendeParams(board.box, run.frontNormal, target);
      if (params) paramsList.push(params);
    }
  }

  let rows = 0;
  recordHistoryAction(t('historyFacade'), () => {
    // Auto is a full recompute: old covers carry the previous offset and may
    // sit on boards that no longer exist.
    for (let index = state.facadeRows.length - 1; index >= 0; index -= 1) {
      const row = state.facadeRows[index];
      if (row.params?.elementId !== 'torblende-senkrecht') continue;
      state.facadeRows.splice(index, 1);
      facadeGroup.remove(row.group);
      disposeFacadeRowGroup(row.group);
    }
    for (const params of paramsList) {
      const group = buildFacadeCap(params);
      if (!group) continue;
      rows += group.children.length;
      state.facadeRows.push({ group, params });
    }
    if (rows > 0) {
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (rows > 0) {
    setFacadeOpen(false);
    toast(t('facadeTorblendeAutoPlaced', { n: rows }), 'info', 3500);
  } else {
    toast(t('facadeTorblendeAutoNothing'), 'warn', 3200);
  }
}

function facadeDetailSpanPlacement(
  verticalBox,
  frontNormal,
  widthAxis,
  minWidth,
  maxWidth,
  color,
  { stretch = false, fallback = false } = {},
) {
  // The piece goes on the bottom plane of the horizontal Blende above, at its
  // rear 70 mm; the hem sits at the rear edge and the face runs forward.
  const horizontal = facadeDetailHorizontalBlende(
    verticalBox,
    frontNormal,
    widthAxis,
    { min: minWidth, max: maxWidth },
  );

  let origin = null;
  if (horizontal) {
    const horizontalRange = facadeBoxProjection(horizontal.box, frontNormal);
    const center = horizontal.box.getCenter(new THREE.Vector3());
    origin = center.clone();
    origin.y = horizontal.box.min.y;
    origin.addScaledVector(widthAxis, maxWidth - center.dot(widthAxis));
    origin.addScaledVector(
      frontNormal,
      horizontalRange.min + FACADE_DETAIL_WIDTH - center.dot(frontNormal),
    );
  } else if (fallback) {
    // Without a horizontal Blende the detail hangs from the board top, its
    // face flush with the front of the vertical board.
    const frontRange = facadeBoxProjection(verticalBox, frontNormal);
    origin = verticalBox.getCenter(new THREE.Vector3());
    origin.y = verticalBox.max.y;
    origin.addScaledVector(widthAxis, maxWidth - origin.dot(widthAxis));
    origin.addScaledVector(
      frontNormal,
      frontRange.max - 0.001 - origin.dot(frontNormal),
    );
  } else {
    return null;
  }

  return {
    origin,
    axisX: widthAxis.clone().negate(),
    axisY: frontNormal.clone().negate(),
    axisZ: new THREE.Vector3(0, -1, 0),
    params: facadeDetailRowParams({
      elementId: 'detail1-span',
      origin,
      axisX: widthAxis.clone().negate(),
      axisY: frontNormal.clone().negate(),
      axisZ: new THREE.Vector3(0, -1, 0),
      length: Math.abs(maxWidth - minWidth),
      color,
      stretch,
    }),
  };
}

function createFacadeDetailSpanRow(startHit, endHit) {
  if (!startHit?.point || !endHit?.point || !startHit.boardBox || !endHit.boardBox) return;
  if (startHit.element === endHit.element) {
    toast(t('facadeDetailSpanBad'), 'info', 2600);
    return;
  }

  const verticalBox = startHit.boardBox.clone();
  const endBox = endHit.boardBox.clone();
  if (verticalBox.isEmpty() || endBox.isEmpty()) return;
  const size = verticalBox.getSize(new THREE.Vector3());
  const endSize = endBox.getSize(new THREE.Vector3());
  if (!(size.y >= 1.0) || !(endSize.y >= 1.0)) {
    toast(t('facadeDetailNoVertical'), 'info', 2600);
    return;
  }

  const longAxis = size.x >= size.z
    ? new THREE.Vector3(1, 0, 0)
    : new THREE.Vector3(0, 0, 1);
  const shortAxis = size.x >= size.z
    ? new THREE.Vector3(0, 0, 1)
    : new THREE.Vector3(1, 0, 0);
  const faceNormal = startHit.normal?.clone() || shortAxis.clone();
  let frontNormal = shortAxis.clone();
  if (Math.abs(faceNormal.dot(longAxis)) > 0.6) {
    const toCamera = camera.position.clone().sub(verticalBox.getCenter(new THREE.Vector3()));
    frontNormal.multiplyScalar(toCamera.dot(shortAxis) < 0 ? -1 : 1);
  } else {
    frontNormal.multiplyScalar(faceNormal.dot(shortAxis) < 0 ? -1 : 1);
  }
  if (frontNormal.lengthSq() < 1e-8) return;
  frontNormal.normalize();

  const verticalFront = facadeBoxProjection(verticalBox, frontNormal).max;
  const endFront = facadeBoxProjection(endBox, frontNormal).max;
  if (Math.abs(endFront - verticalFront) > 0.1) {
    toast(t('facadeDetailSpanBad'), 'info', 2600);
    return;
  }

  const up = new THREE.Vector3(0, 1, 0);
  const widthAxis = new THREE.Vector3().crossVectors(up, frontNormal).normalize();
  if (widthAxis.lengthSq() < 1e-8) return;

  const first = startHit.point.dot(widthAxis);
  const second = endHit.point.dot(widthAxis);
  const length = Math.abs(second - first);
  if (!(length >= 0.05)) {
    toast(t('facadeDetailSpanBad'), 'info', 2600);
    return;
  }
  const minWidth = Math.min(first, second);
  const maxWidth = Math.max(first, second);
  if (facadeDetailSpanExists(verticalBox, minWidth, maxWidth, widthAxis, frontNormal)) {
    toast(t('facadeDetailAlreadyPlaced'), 'info', 2600);
    return;
  }

  // The two picked points sit on two different vertical Blendes. Their
  // edge-to-edge distance is the piece length. The piece itself goes on the
  // bottom plane of the horizontal Blende above, at its rear 70 mm.
  const placement = facadeDetailSpanPlacement(
    verticalBox,
    frontNormal,
    widthAxis,
    minWidth,
    maxWidth,
    facadeElementColor(state.facadeElement),
    { stretch: true, fallback: true },
  );
  if (!placement) {
    toast(t('facadeDetailNoHorizontal'), 'info', 3000);
    return;
  }
  const { params } = placement;

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeCap(params);
    if (group) {
      placed = group.children.length;
      state.facadeRows.push({ group, params });
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    toast(t('facadeDetailSpanPlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

function facadeDetailRunBoards(startBox, endBox, frontNormal, widthAxis) {
  const startWidth = facadeBoxProjection(startBox, widthAxis);
  const endWidth = facadeBoxProjection(endBox, widthAxis);
  const minCenter = Math.min(
    (startWidth.min + startWidth.max) / 2,
    (endWidth.min + endWidth.max) / 2,
  ) - 0.02;
  const maxCenter = Math.max(
    (startWidth.min + startWidth.max) / 2,
    (endWidth.min + endWidth.max) / 2,
  ) + 0.02;

  const startFrontRange = facadeBoxProjection(startBox, frontNormal);
  const startFront = startFrontRange.max;
  const startThickness = startFrontRange.max - startFrontRange.min;
  const startHeight = startBox.max.y - startBox.min.y;
  const boxes = [];

  for (const element of state.facadeDetailTargets || []) {
    if (!element.object) continue;
    const box = new THREE.Box3().setFromObject(element.object);
    if (box.isEmpty()) continue;

    const height = box.max.y - box.min.y;
    if (Math.abs(height - startHeight) > 0.3) continue;
    if (box.max.y < startBox.min.y - 0.25 || box.min.y > startBox.max.y + 0.25) continue;

    const frontRange = facadeBoxProjection(box, frontNormal);
    if (Math.abs(frontRange.max - startFront) > 0.12) continue;
    const thickness = frontRange.max - frontRange.min;
    if (Math.abs(thickness - startThickness) > 0.03) continue;

    const width = facadeBoxProjection(box, widthAxis);
    if (!(width.max - width.min >= 0.2)) continue;
    const center = (width.min + width.max) / 2;
    if (center < minCenter || center > maxCenter) continue;
    boxes.push({ element, box, width });
  }

  boxes.sort((a, b) => a.width.min - b.width.min);
  return boxes;
}

function createFacadeDetailRunRow(startHit, endHit) {
  if (!startHit?.point || !endHit?.point || !startHit.boardBox || !endHit.boardBox) return;
  if (startHit.element === endHit.element) {
    toast(t('facadeDetailRunBad'), 'info', 2600);
    return;
  }

  const verticalBox = startHit.boardBox.clone();
  const endBox = endHit.boardBox.clone();
  if (verticalBox.isEmpty() || endBox.isEmpty()) return;
  const size = verticalBox.getSize(new THREE.Vector3());
  const endSize = endBox.getSize(new THREE.Vector3());
  if (!(size.y >= 1.0) || !(endSize.y >= 1.0)) {
    toast(t('facadeDetailNoVertical'), 'info', 2600);
    return;
  }

  const longAxis = size.x >= size.z
    ? new THREE.Vector3(1, 0, 0)
    : new THREE.Vector3(0, 0, 1);
  const shortAxis = size.x >= size.z
    ? new THREE.Vector3(0, 0, 1)
    : new THREE.Vector3(1, 0, 0);
  const faceNormal = startHit.normal?.clone() || shortAxis.clone();
  let frontNormal = shortAxis.clone();
  if (Math.abs(faceNormal.dot(longAxis)) > 0.6) {
    const toCamera = camera.position.clone().sub(verticalBox.getCenter(new THREE.Vector3()));
    frontNormal.multiplyScalar(toCamera.dot(shortAxis) < 0 ? -1 : 1);
  } else {
    frontNormal.multiplyScalar(faceNormal.dot(shortAxis) < 0 ? -1 : 1);
  }
  if (frontNormal.lengthSq() < 1e-8) return;
  frontNormal.normalize();

  const verticalFront = facadeBoxProjection(verticalBox, frontNormal).max;
  const endFront = facadeBoxProjection(endBox, frontNormal).max;
  if (Math.abs(endFront - verticalFront) > 0.1) {
    toast(t('facadeDetailRunBad'), 'info', 2600);
    return;
  }

  const up = new THREE.Vector3(0, 1, 0);
  const widthAxis = new THREE.Vector3().crossVectors(up, frontNormal).normalize();
  if (widthAxis.lengthSq() < 1e-8) return;

  const boards = facadeDetailRunBoards(verticalBox, endBox, frontNormal, widthAxis);
  const firstBoard = boards[0]?.element;
  const lastBoard = boards[boards.length - 1]?.element;
  const pickedEnds = boards.length >= 2 && (
    (firstBoard === startHit.element && lastBoard === endHit.element)
    || (firstBoard === endHit.element && lastBoard === startHit.element)
  );
  if (!pickedEnds) {
    toast(t('facadeDetailRunBad'), 'info', 2600);
    return;
  }

  const color = facadeElementColor(state.facadeElement);
  const rows = [];
  let skipped = 0;
  let duplicates = 0;

  for (let index = 1; index < boards.length; index += 1) {
    const left = boards[index - 1];
    const right = boards[index];
    const minWidth = left.width.max;
    const maxWidth = right.width.min;
    if (!(maxWidth - minWidth >= 0.05)) {
      skipped += 1;
      continue;
    }
    if (facadeDetailSpanExists(left.box, minWidth, maxWidth, widthAxis, frontNormal)) {
      duplicates += 1;
      continue;
    }
    const placement = facadeDetailSpanPlacement(
      left.box,
      frontNormal,
      widthAxis,
      minWidth,
      maxWidth,
      color,
      { stretch: true, fallback: true },
    );
    if (!placement) {
      skipped += 1;
      continue;
    }
    rows.push(placement.params);
  }

  if (!rows.length) {
    if (duplicates > 0 && skipped === 0) {
      toast(t('facadeDetailRunAlreadyPlaced'), 'info', 2800);
    } else {
      toast(t('facadeDetailRunFailed'), 'info', 3000);
    }
    resetFacadeRoofPlacement();
    return;
  }

  let placed = 0;
  let gapsPlaced = 0;
  recordHistoryAction(t('historyFacade'), () => {
    for (const params of rows) {
      const group = buildFacadeCap(params);
      if (!group) continue;
      placed += group.children.length;
      gapsPlaced += 1;
      state.facadeRows.push({ group, params });
    }
    if (placed > 0) {
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    const skippedTotal = skipped + duplicates;
    const message = skippedTotal > 0
      ? t('facadeDetailRunPartial', {
        gaps: gapsPlaced, n: placed, skipped: skippedTotal,
      })
      : t('facadeDetailRunPlaced', { gaps: gapsPlaced, n: placed });
    toast(message, 'info', 3000);
  } else {
    toast(t('facadeDetailRunFailed'), 'info', 3000);
  }
  resetFacadeRoofPlacement();
}

/**
 * Returns the local outward normal for a vertical Blende. The global model
 * center is wrong for some gables; the nearest saved wall/roof row already
 * knows which side of that plane is outside.
 */
function facadeDetail1FrontHint(box, shortAxis) {
  const center = box.getCenter(new THREE.Vector3());
  const centerCoord = center[shortAxis];
  let best = null;
  let upSlope = null;
  for (const row of state.facadeRows || []) {
    if (!facadeRowHasVisibleSheet(row)) continue;
    const params = row.params || {};
    if (params.detail === true || params.elementId === 'gates') continue;
    if (params.elementId === 'torblende-senkrecht') continue;
    const origin = new THREE.Vector3().fromArray(params.origin || []);
    if (!Number.isFinite(origin.x)) continue;
    const normal = new THREE.Vector3().fromArray(params.axisZ || []);
    normal.y = 0;
    if (normal.lengthSq() < 1e-6) continue;
    normal.normalize();
    const component = shortAxis === 'x' ? normal.x : normal.z;
    if (Math.abs(component) < 0.5) continue;
    const distance = Math.abs(centerCoord - origin[shortAxis]);
    if (!best || distance < best.distance) best = { distance, normal };

    // A single-pitch roof has a row only at its eave. A board up-slope from
    // that row stands on the high side, so its outside is the opposite of the
    // eave normal. This mirrors facadeDetail4OutwardHint; for gable slopes it
    // keeps each wall on its own downhill side.
    const slope = new THREE.Vector3().fromArray(params.axisY || []);
    slope.y = 0;
    if (slope.lengthSq() < 1e-6) continue;
    slope.normalize();
    const along = center.clone().sub(origin).dot(slope);
    if (along <= 0.1) continue;
    if (!upSlope || distance < upSlope.distance) {
      upSlope = { distance, normal: normal.clone().negate() };
    }
  }
  if (best && best.distance <= 1.5) return best.normal;
  if (upSlope && upSlope.distance < 30) return upSlope.normal;
  return null;
}

function facadeDetailAutoRuns() {
  const modelCenter = facadeModelBounds().getCenter(new THREE.Vector3());
  const up = new THREE.Vector3(0, 1, 0);
  const rows = [];

  for (const element of state.facadeDetailTargets || []) {
    if (!element.object) continue;
    const box = new THREE.Box3().setFromObject(element.object);
    if (box.isEmpty()) continue;
    const size = box.getSize(new THREE.Vector3());
    if (size.y < 1.0) continue;
    const horizontal = [size.x, size.z].sort((a, b) => a - b);
    if (horizontal[0] < 0.02 || horizontal[0] > 0.2) continue;
    // Auto placement targets board-like Blendes, not wide OSB panels.
    if (horizontal[1] < 0.3 || horizontal[1] > 0.9) continue;

    const shortAxis = size.x >= size.z ? 'z' : 'x';
    const center = box.getCenter(new THREE.Vector3());
    const hint = facadeDetail1FrontHint(box, shortAxis);
    let sign = hint
      ? Math.sign(shortAxis === 'x' ? hint.x : hint.z)
      : 0;
    if (!sign) {
      sign = center[shortAxis] - modelCenter[shortAxis] < 0 ? -1 : 1;
      if (Math.abs(center[shortAxis] - modelCenter[shortAxis]) < 1e-4) {
        sign = camera.position[shortAxis] - center[shortAxis] < 0 ? -1 : 1;
      }
    }
    const frontNormal = new THREE.Vector3();
    frontNormal[shortAxis] = sign;
    const widthAxis = new THREE.Vector3().crossVectors(up, frontNormal).normalize();
    if (widthAxis.lengthSq() < 1e-8) continue;

    const frontRange = facadeBoxProjection(box, frontNormal);
    const front = frontRange.max;
    const thickness = frontRange.max - frontRange.min;
    const height = size.y;
    const bottomY = box.min.y;
    let row = rows.find((candidate) => (
      candidate.frontNormal.dot(frontNormal) > 0.99
      && Math.abs(candidate.front - front) <= 0.12
      && Math.abs(candidate.thickness - thickness) <= 0.03
      && Math.abs(candidate.height - height) <= 0.3
      && Math.abs(candidate.bottomY - bottomY) <= 0.3
      && Math.abs(candidate.widthAxis.dot(widthAxis)) > 0.99
    ));
    if (!row) {
      row = {
        frontNormal, widthAxis, front, thickness, height, bottomY, boards: [],
      };
      rows.push(row);
    }
    row.boards.push({ element, box, width: facadeBoxProjection(box, widthAxis) });
  }

  const runs = [];
  for (const row of rows) {
    row.boards.sort((a, b) => a.width.min - b.width.min);
    let run = [];
    const flush = () => {
      if (run.length) runs.push({ ...row, boards: run });
      run = [];
    };
    for (const board of row.boards) {
      if (run.length) {
        const previous = run[run.length - 1];
        // Two separate structures on the same plane must not be joined into
        // one enormous Detail 1 run.
        if (board.width.min - previous.width.max > 6) flush();
      }
      run.push(board);
    }
    flush();
  }
  return runs;
}

async function autoPlaceDetail1(element = state.facadeElement) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }

  await loadFacadeElements();
  const elementsById = new Map(
    (state.facadeElements || []).map((item) => [item.id, item]),
  );
  const frameElement = elementsById.get('detail1-blende');
  const spanElement = elementsById.get('detail1-span');
  if (!frameElement || !spanElement) {
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  try {
    await ensureFacadeElement(frameElement);
    await ensureFacadeElement(spanElement);
  } catch (error) {
    console.error('Detail 1 geometry failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }

  prepareFacadeTargets();
  const runs = facadeDetailAutoRuns();
  const color = facadeElementColor(element);
  const paramsList = [];
  let gaps = 0;

  for (const run of runs) {
    for (const board of run.boards) {
      const hit = {
        point: board.box.getCenter(new THREE.Vector3()),
        normal: run.frontNormal.clone(),
        element: board.element,
        kind: 'surface',
        boardBox: board.box.clone(),
      };
      const rows = facadeDetailFrameRows(hit, {
        elementId: 'detail1-blende',
        color,
      });
      if (rows?.length) paramsList.push(...rows);
    }

    for (let index = 1; index < run.boards.length; index += 1) {
      const left = run.boards[index - 1];
      const right = run.boards[index];
      const minWidth = left.width.max;
      const maxWidth = right.width.min;
      if (!(maxWidth - minWidth >= 0.05)) continue;
      const placement = facadeDetailSpanPlacement(
        left.box,
        run.frontNormal,
        run.widthAxis,
        minWidth,
        maxWidth,
        color,
        { stretch: true, fallback: true },
      );
      if (placement?.params) {
        paramsList.push(placement.params);
        gaps += 1;
      }
    }
  }

  if (!paramsList.length) {
    const existing = state.facadeRows.some((row) => (
      facadeRowHasVisibleSheet(row)
      && row.params?.detail === true
      && row.params?.elementId !== 'gates'
    ));
    toast(
      existing ? t('facadeDetailAutoAlready') : t('facadeDetailAutoNothing'),
      'info',
      3200,
    );
    return;
  }

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    // Auto is a full recompute: old rows may have been placed on the wrong
    // gable side, so rebuild every Detail 1 row instead of skipping it.
    for (let index = state.facadeRows.length - 1; index >= 0; index -= 1) {
      const row = state.facadeRows[index];
      const id = row.params?.elementId;
      if (id !== 'detail1-blende' && id !== 'detail1-span') continue;
      state.facadeRows.splice(index, 1);
      facadeGroup.remove(row.group);
      disposeFacadeRowGroup(row.group);
    }
    for (const params of paramsList) {
      const group = buildFacadeCap(params);
      if (!group) continue;
      placed += group.children.length;
      state.facadeRows.push({ group, params });
    }
    if (placed > 0) {
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    setFacadeOpen(false);
    toast(t('facadeDetailAutoPlaced', {
      rows: paramsList.length,
      gaps,
    }), 'info', 3500);
  } else {
    toast(t('facadeDetailAutoNothing'), 'warn', 3200);
  }
}

async function autoPlaceDetail4(element = state.facadeElement) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }

  let target = element?.id === 'detail4' ? element : null;
  if (!target) {
    await loadFacadeElements();
    target = (state.facadeElements || []).find((item) => item.id === 'detail4') || null;
  }
  if (!target) {
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  try {
    await ensureFacadeElement(target);
  } catch (error) {
    console.error('Detail 4 geometry failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }

  prepareFacadeTargets();
  const modelCenter = facadeModelBounds().getCenter(new THREE.Vector3());
  const color = facadeElementColor(target);
  const hits = [];

  for (const post of state.facadeDetail4Targets || []) {
    const object = post.object;
    if (!object || !isEffectivelyVisible(object)) continue;
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) continue;
    const size = box.getSize(new THREE.Vector3());
    if (size.y < 1.0) continue;

    const small = Math.min(size.x, size.z);
    const large = Math.max(size.x, size.z);
    const is60x40 = Math.abs(small - 0.04) <= 0.006
      && Math.abs(large - 0.06) <= 0.008;
    const is68x48 = Math.abs(small - 0.048) <= 0.006
      && Math.abs(large - 0.068) <= 0.008;
    if (!is60x40 && !is68x48) continue;

    const center = box.getCenter(new THREE.Vector3());
    const inward = modelCenter.clone().sub(center);
    inward.y = 0;
    const longOnX = size.x >= size.z;
    // Detail 4 covers a 40 mm face, so its normal runs along the 60 mm axis.
    // Auto mounts it on the inside face; manual placement still follows the
    // face the user clicks.
    const normal = longOnX
      ? new THREE.Vector3(1, 0, 0)
      : new THREE.Vector3(0, 0, 1);
    let lateral = longOnX ? inward.x : inward.z;
    if (Math.abs(lateral) < 0.05) {
      const toCamera = camera.position.clone().sub(center);
      lateral = -(longOnX ? toCamera.x : toCamera.z);
    }
    if (lateral < 0) normal.negate();

    hits.push({
      point: center,
      normal,
      element: post,
      kind: 'surface',
      boardBox: box.clone(),
    });
  }

  if (!hits.length) {
    const existing = state.facadeRows
      .some((row) => facadeRowHasVisibleSheet(row) && row.params?.elementId === 'detail4');
    toast(
      existing ? t('facadeDetail4AutoAlready') : t('facadeDetail4AutoNothing'),
      'info',
      3200,
    );
    return;
  }

  let rows = 0;
  recordHistoryAction(t('historyFacade'), () => {
    // Auto is a full recompute: drop existing Detail 4 rows on the chosen
    // faces so rows saved by an older build get the corrected orientation too.
    // Match by bounds as well: duplicates from older builds can sit at another
    // offset, and they must not accumulate past the save limit. Rows on the
    // opposite post face are preserved.
    for (let index = state.facadeRows.length - 1; index >= 0; index -= 1) {
      const row = state.facadeRows[index];
      const matches = hits.some((hit) => facadeDetail4RowMatches(
        row, hit.boardBox, hit.normal,
      ));
      let overlaps = false;
      if (!matches) {
        const rowBox = new THREE.Box3().setFromObject(row.group);
        const axisZ = new THREE.Vector3().fromArray(row.params?.axisZ || []);
        overlaps = !rowBox.isEmpty() && hits.some((hit) => (
          axisZ.dot(hit.normal) > 0.5
          && hit.boardBox.clone().expandByScalar(0.25).intersectsBox(rowBox)
        ));
      }
      if (!matches && !overlaps) continue;
      state.facadeRows.splice(index, 1);
      facadeGroup.remove(row.group);
      disposeFacadeRowGroup(row.group);
    }
    for (const hit of hits) {
      const placed = createFacadeDetail4Row(hit, {
        record: false,
        silent: true,
        refresh: false,
        color,
      });
      if (placed > 0) rows += 1;
    }
    if (rows > 0) refreshFacadeSheets(true);
  });

  if (rows > 0) {
    setFacadeOpen(false);
    toast(t('facadeDetail4AutoPlaced', { n: rows }), 'info', 3500);
  } else {
    toast(t('facadeDetail4AutoAlready'), 'info', 3200);
  }
}

function createFacadeBlendeRow(startHit, endHit) {
  if (!startHit?.point || !endHit?.point) return;

  const normal = startHit.normal?.clone();
  if (!normal) return;
  normal.y = 0;
  if (normal.lengthSq() < 1e-8) return;
  normal.normalize();

  const endNormal = endHit.normal?.clone();
  if (endNormal) {
    endNormal.y = 0;
    if (endNormal.lengthSq() > 1e-8 && Math.abs(endNormal.normalize().dot(normal)) < 0.98) {
      toast(t('facadeBlendeBad'), 'info', 2600);
      return;
    }
  }

  const startPoint = startHit.point.clone();
  startPoint.y = 0;
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, startPoint);
  const endPoint = endHit.point.clone();
  endPoint.y = 0;
  if (Math.abs(plane.distanceToPoint(endPoint)) > 0.12) {
    toast(t('facadeBlendeBad'), 'info', 2600);
    return;
  }
  endPoint.addScaledVector(normal, -plane.distanceToPoint(endPoint));

  const raw = endPoint.clone().sub(startPoint);
  raw.y = 0;
  const length = raw.length();
  if (!(length >= 0.2)) {
    toast(t('facadeBadRow'), 'info', 2600);
    return;
  }

  const axisZ = normal.clone();
  const axisY = new THREE.Vector3(0, 1, 0).addScaledVector(axisZ, -axisZ.y);
  if (axisY.lengthSq() < 1e-6) axisY.set(0, 1, 0);
  axisY.normalize();
  const axisX = new THREE.Vector3().crossVectors(axisY, axisZ).normalize();
  const originPoint = axisX.dot(raw) >= 0 ? startPoint : endPoint;

  const boardBox = startHit.boardBox
    ? startHit.boardBox.clone()
    : new THREE.Box3().setFromObject(startHit.element.object);
  if (boardBox.isEmpty()) return;

  const strip = Boolean(state.facadeElement?.strip);
  const initialOffset = Number.isFinite(Number(state.facadeElement?.offset))
    ? Number(state.facadeElement.offset)
    : 0;
  const info = state.facadeGeometries?.[state.facadeElement?.id] || null;
  const width = info?.base?.width || state.facadeElement?.width || 1.1293;
  const height = info?.base?.height || state.facadeElement?.height || 1;
  const rowHeight = strip ? height : boardBox.max.y - boardBox.min.y;
  const bottomY = boardBox.min.y + initialOffset;
  if (!(rowHeight >= 0.05)) return;

  const effectiveWidth = state.facadeElement?.effectiveWidth || width;
  const count = Math.max(1, Math.min(200, Math.ceil((length - width) / Math.max(effectiveWidth, 1e-6)) + 1));

  const params = {
    kind: 'blende',
    elementId: state.facadeElement?.id || 'bsh4',
    origin: new THREE.Vector3(originPoint.x, bottomY, originPoint.z).toArray(),
    axisX: axisX.toArray(),
    axisY: axisY.toArray(),
    axisZ: axisZ.toArray(),
    width,
    height,
    rowHeight,
    effectiveWidth,
    count,
    length,
    bottomY,
    offset: initialOffset,
    color: facadeElementColor(state.facadeElement),
  };
  if (strip) params.strip = true;

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeBlende(params);
    if (group) {
      placed = group.children.length;
      state.facadeRows.push({ group, params });
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = strip ? null : state.facadeRows.length - 1;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    toast(t('facadeBlendePlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

function createFacadeBase(best) {
  const normal = best.normal.clone();
  if (normal.lengthSq() < 1e-8) return;
  normal.normalize();

  const startPoint = best.first.clone();
  const secondPoint = best.second.clone();
  const raw = best.raw.clone();
  const length = best.length;
  if (!(length >= 0.1)) return;

  const axisZ = normal.clone();
  const axisY = new THREE.Vector3(0, 1, 0).addScaledVector(axisZ, -axisZ.y);
  if (axisY.lengthSq() < 1e-6) axisY.set(0, 1, 0);
  axisY.normalize();
  const axisX = new THREE.Vector3().crossVectors(axisY, axisZ).normalize();
  const originPoint = axisX.dot(raw) >= 0 ? startPoint : secondPoint;

  const concreteY = findFacadeConcreteY(startPoint);
  const bottomProfile = buildFacadeBottomProfile(originPoint, axisX, length, 0);
  const seatOffset = Number.isFinite(Number(state.facadeElement?.seatOffset))
    ? Number(state.facadeElement.seatOffset)
    : 0;
  const curbBottomY = bottomProfile?.length
    ? Math.min(...bottomProfile.map((point) => point.y))
    : concreteY;
  const bottomY = curbBottomY + seatOffset;

  const params = {
    kind: 'base',
    elementId: state.facadeElement?.id || 'sockelprofil-giebelwand-standard',
    origin: new THREE.Vector3(originPoint.x, bottomY, originPoint.z).toArray(),
    axisX: axisX.toArray(),
    axisY: axisY.toArray(),
    axisZ: axisZ.toArray(),
    width: state.facadeElement?.width || state.facadeBase?.width || 4.5,
    height: state.facadeElement?.height || state.facadeBase?.height || 0.135,
    effectiveWidth: state.facadeElement?.effectiveWidth || 4.29,
    overlap: state.facadeElement?.overlap || 0.21,
    seatOffset,
    length,
    curbBottomY,
    bottomY,
    offset: 0,
    color: facadeElementColor(state.facadeElement),
  };
  if (bottomProfile?.length) params.bottomProfile = bottomProfile;

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeBase(params);
    if (group) {
      placed = group.children.length;
      state.facadeRows.push({ group, params });
      state.facadeBaseHandleRow = state.facadeRows.length - 1;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    toast(t('facadeBasePlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

function updateFacadeCursor(clientX, clientY) {
  if (!state.facadeMode) {
    hideRulerCursor();
    return;
  }

  if (state.facadeCutMode) {
    updateFacadeWallCutCursor(clientX, clientY);
    return;
  }

  if (state.facadeGatesMode) {
    const hit = pickFacadeGateWoodPoint(clientX, clientY);
    if (!hit) {
      hideRulerCursor();
      clearFacadeGatePreview();
      return;
    }
    highlightHitFace(hit.hit);
    positionRulerCursor(hit.point);
    rulerCursor.material = rulerSurfaceCursorMaterial;
    rulerCursor.visible = true;
    if (state.facadeGateFirst) updateFacadeGatePreview(state.facadeGateFirst, hit);
    else clearFacadeGatePreview();
    return;
  }

  if (state.facadeOuterCornerMode) {
    clearHoverHighlight();
    hideRulerCursor();
    const sheet = pickFacadeSheetAt(
      clientX,
      clientY,
      facadeCornerSheetAccept(),
      { ignoreModelOcclusion: true },
    );
    updateFacadeCornerSheetHighlight(sheet);
    return;
  }

  if (state.facadeRoofManualMode) {
    const hit = pickFacadeManualRoofPoint(clientX, clientY);
    if (!hit) {
      hideRulerCursor();
      updateFacadeManualRoofPointer(clientX, clientY, null);
      return;
    }
    highlightHitFace(hit.hit);
    positionRulerCursor(hit.point);
    rulerCursor.material = hit.kind === 'vertex'
      ? rulerVertexCursorMaterial
      : hit.kind === 'edge'
        ? rulerEdgeCursorMaterial
        : rulerSurfaceCursorMaterial;
    rulerCursor.visible = true;
    updateFacadeManualRoofPointer(clientX, clientY, hit);
    return;
  }

  const hit = state.facadeWallManualMode
    ? pickFacadeManualWallPoint(clientX, clientY)
    : state.facadeRoofMode
      ? pickFacadeRoofPoint(clientX, clientY)
      : state.facadeBaseMode
        ? pickFacadeBasePoint(clientX, clientY)
        : state.facadeDetailFrameMode
          ? pickFacadeDetailFramePoint(clientX, clientY)
          : state.facadeDetailSpanMode
            ? pickFacadeDetailSpanPoint(clientX, clientY)
            : state.facadeDetailRunMode
              ? pickFacadeDetailSpanPoint(clientX, clientY)
              : state.facadeDetail4Mode
                ? pickFacadeDetail4Point(clientX, clientY)
                : state.facadeBlendeMode
                  ? pickFacadeBlendePoint(clientX, clientY)
                : state.facadeCapMode
                  ? pickFacadeCapPoint(clientX, clientY)
                  : state.facadeUnderMode
                    ? pickFacadeUnderPoint(clientX, clientY)
                    : pickFacadePoint(clientX, clientY);
  if (!hit) {
    hideRulerCursor();
    if (state.facadeWallManualMode) {
      updateFacadeManualWallPointer(clientX, clientY, null);
    }
    return;
  }

  highlightHitFace(hit.hit || hit);
  positionRulerCursor(hit.point);
  rulerCursor.material = hit.kind === 'vertex'
    ? rulerVertexCursorMaterial
    : hit.kind === 'edge'
      ? rulerEdgeCursorMaterial
      : rulerSurfaceCursorMaterial;
  rulerCursor.visible = true;
  if (state.facadeWallManualMode) {
    updateFacadeManualWallPointer(clientX, clientY, hit);
  }
}

function setFacadeOpen(open) {
  if (state.facadeOpen === open) return;
  state.facadeOpen = open;
  document.body.classList.toggle('facade-open', open);
  dom.facadeOverlay.setAttribute('aria-hidden', String(!open));

  if (open) {
    setLangMenuOpen(false);
    requestAnimationFrame(() => dom.btnFacadeClose.focus({ preventScroll: true }));
  } else if (dom.facadeOverlay.contains(document.activeElement)) {
    dom.btnFacade.focus({ preventScroll: true });
  }
}

async function loadFacadeElements() {
  if (state.facadeElements.length) return;

  try {
    const response = await fetch('library/elements/elements.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Facade manifest is unavailable');
    const data = await response.json();
    state.facadeElements = Array.isArray(data.elements) && data.elements.length
      ? data.elements
      : [facadeDefaultElement];
  } catch (error) {
    console.warn('Facade manifest is unavailable; using the default element.', error);
    state.facadeElements = [facadeDefaultElement];
  }

  renderFacadeElements();
}

const facadePreviewCache = new Map();
const facadePreviewPending = new Map();
let facadePreviewQueue = Promise.resolve();

function showFacadePreviewImage(host, url) {
  host.replaceChildren();
  const image = new Image();
  image.alt = '';
  image.decoding = 'async';
  image.src = url;
  host.append(image);
}

function facadePreviewFallbackSvg() {
  return `
    <svg viewBox="0 0 120 70" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="facadePreviewMetal" x1="0" y1="0" x2="0" y2="1">
          <stop stop-color="#dfe9f4"/>
          <stop offset="1" stop-color="#8498ab"/>
        </linearGradient>
      </defs>
      <path d="M8 45 14 36h10l6 9h8l6-9h10l6 9h8l6-9h10l6 9h12v7H8Z" fill="url(#facadePreviewMetal)" opacity=".86"/>
      <path d="M8 45 14 36h10l6 9h8l6-9h10l6 9h8l6-9h10l6 9h12" stroke="#d3e7ff" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M8 52h96" stroke="#52677b" stroke-width="1" opacity=".55"/>
    </svg>`;
}

function showFacadePreviewFallback(host) {
  host.innerHTML = `<span class="facade-preview-fallback">${facadePreviewFallbackSvg()}</span>`;
}

async function renderFacadePreview(element) {
  if (!element?.obj) throw new Error('Facade element has no preview source');

  const response = await fetch(element.obj, { cache: 'force-cache' });
  if (!response.ok) throw new Error(`Facade preview is unavailable: ${response.status}`);

  const object = new OBJLoader().parse(await response.text());
  let source = null;
  object.traverse((child) => {
    if (!source && child.isMesh && child.geometry) source = child;
  });
  if (!source) throw new Error('Facade element has no mesh');

  source.updateMatrixWorld(true);
  const geometry = source.geometry.clone();
  geometry.applyMatrix4(source.matrixWorld);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box || box.isEmpty()) throw new Error('Facade element has no bounds');

  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  geometry.translate(-center.x, -center.y, -center.z);

  const stripHeight = 0.2;
  const heightScale = stripHeight / Math.max(size.y, 1e-5);
  const depthScale = THREE.MathUtils.clamp(0.1 / Math.max(size.z, 1e-5), 1.2, 3.6);
  geometry.scale(1, heightScale, depthScale);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  let edges = null;
  let edgeMaterial = null;
  let material = null;
  let envMap = null;
  let pmrem = null;
  let room = null;
  let url = null;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'low-power',
  });

  try {
    renderer.setPixelRatio(1);
    renderer.setSize(720, 405, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);

    const previewScene = new THREE.Scene();
    room = new RoomEnvironment();
    pmrem = new THREE.PMREMGenerator(renderer);
    envMap = pmrem.fromScene(room, 0.04).texture;
    previewScene.environment = envMap;
    previewScene.environmentIntensity = 0.8;

    const camera = new THREE.OrthographicCamera(-0.33, 0.33, 0.185625, -0.185625, 0.01, 20);
    camera.position.set(0.08, 2.4, 0.42);
    camera.lookAt(0, 0, 0);

    previewScene.add(new THREE.HemisphereLight(0xdcecff, 0x10151b, 0.35));

    const keyLight = new THREE.DirectionalLight(0xfff2df, 3.4);
    keyLight.position.set(-1.8, 4.2, 2.6);
    previewScene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x76b6ff, 1.6);
    rimLight.position.set(2.6, 1.4, -2.2);
    previewScene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xffffff, 0.2);
    fillLight.position.set(0, 3, 2);
    previewScene.add(fillLight);

    material = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#8195a8'),
      metalness: FACADE_METAL_METALNESS,
      roughness: facadeMetalRoughness(element),
      envMapIntensity: FACADE_METAL_ENV_INTENSITY,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    previewScene.add(new THREE.Mesh(geometry, material));

    edges = new THREE.EdgesGeometry(geometry, 30);
    edgeMaterial = new THREE.LineBasicMaterial({
      color: 0x9fe8ff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    previewScene.add(new THREE.LineSegments(edges, edgeMaterial));

    renderer.render(previewScene, camera);
    url = renderer.domElement.toDataURL('image/png');
  } finally {
    edges?.dispose();
    edgeMaterial?.dispose();
    material?.dispose();
    envMap?.dispose();
    pmrem?.dispose();
    room?.dispose?.();
    geometry.dispose();
    renderer.dispose();
    try { renderer.forceContextLoss?.(); } catch {}
  }

  if (!url) throw new Error('Facade preview render failed');
  return url;
}

function requestFacadePreview(element, host) {
  const key = `${element?.obj || element?.id || element?.name}:${facadeMetalRoughness(element)}`;
  if (!key) {
    showFacadePreviewFallback(host);
    return;
  }

  const cached = facadePreviewCache.get(key);
  if (cached) {
    showFacadePreviewImage(host, cached);
    return;
  }

  let promise = facadePreviewPending.get(key);
  if (!promise) {
    promise = facadePreviewQueue.then(() => renderFacadePreview(element));
    facadePreviewQueue = promise.catch(() => {});
    facadePreviewPending.set(key, promise);
  }

  promise
    .then((url) => {
      facadePreviewCache.set(key, url);
      facadePreviewPending.delete(key);
      if (host.isConnected) showFacadePreviewImage(host, url);
    })
    .catch((error) => {
      console.warn('Facade preview failed', error);
      facadePreviewPending.delete(key);
      if (host.isConnected) showFacadePreviewFallback(host);
    });
}

function renderFacadeElements() {
  dom.facadeGrid.replaceChildren();

  for (const element of state.facadeElements) {
    if (element.hidden === true) continue;
    const card = document.createElement('div');
    card.className = 'facade-card';
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-label', element.name);

    const preview = document.createElement('span');
    preview.className = 'facade-card-preview';
    preview.setAttribute('aria-hidden', 'true');
    const previewLoading = document.createElement('span');
    previewLoading.className = 'facade-preview-loading';
    preview.append(previewLoading);

    const name = document.createElement('span');
    name.className = 'facade-card-name';
    const nameText = document.createElement('span');
    nameText.className = 'facade-card-name-text';
    nameText.textContent = element.name;
    name.append(nameText);

    const meta = document.createElement('span');
    meta.className = 'facade-card-meta';
    meta.textContent = t('facadeElementMeta', {
      width: Math.round((element.width || 1.0839) * 1000),
      height: Math.round((element.height || 1) * 1000),
      effective: Math.round((element.effectiveWidth || 1) * 1000),
    });

    if (element.placement === 'detail' && element.detailMode !== 'gates') {
      const isSide4 = element.detailMode === 'side4';
      const isTorblech = element.detailMode === 'torblechkappe';
      const isTorblende = element.detailMode === 'torblende-senkrecht';
      const isOuterCorner = element.detailMode === 'outer-corner';
      const autoTitle = isOuterCorner
        ? t('facadeCornerAutoTitle')
        : (isTorblende
          ? t('facadeTorblendeAutoTitle')
          : (isTorblech
            ? t('facadeTorblechAutoTitle')
            : (isSide4 ? t('facadeDetail4AutoTitle') : t('facadeDetailAutoTitle'))));
      const auto = document.createElement('button');
      auto.type = 'button';
      auto.className = 'facade-auto-btn';
      auto.textContent = t('facadeDetailAutoButton');
      auto.title = autoTitle;
      auto.setAttribute('aria-label', `${autoTitle}: ${element.name}`);
      auto.addEventListener('click', (event) => {
        event.stopPropagation();
        if (isOuterCorner) {
          void autoPlaceOuterCorner(element);
          return;
        }
        if (isTorblende) {
          void autoPlaceTorblende(element);
          return;
        }
        if (isTorblech) {
          void autoPlaceTorblechkappe(element);
          return;
        }
        void (isSide4 ? autoPlaceDetail4(element) : autoPlaceDetail1(element));
      });
      auto.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
      });
      name.append(auto);
    }

    if (element.id === 'wandtrapezblech' || element.id === 'bsh4') {
      const manual = document.createElement('button');
      manual.type = 'button';
      manual.className = 'facade-manual-wall-btn';
      manual.textContent = t('facadeWallManualButton');
      manual.title = t('facadeWallManualTitle');
      manual.setAttribute('aria-label', `${t('facadeWallManualTitle')}: ${element.name}`);
      manual.addEventListener('click', (event) => {
        event.stopPropagation();
        void startFacadeManualWallMode(element);
      });
      manual.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
      });
      card.append(manual);
    }

    if (element.placement === 'roof') {
      const manual = document.createElement('button');
      manual.type = 'button';
      manual.className = 'facade-manual-wall-btn';
      manual.textContent = t('facadeRoofManualButton');
      manual.title = t('facadeRoofManualTitle');
      manual.setAttribute('aria-label', `${t('facadeRoofManualTitle')}: ${element.name}`);
      manual.addEventListener('click', (event) => {
        event.stopPropagation();
        void startFacadeManualRoofMode(element);
      });
      manual.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
      });
      card.append(manual);
    }

    const color = facadeElementColor(element);
    const colorButton = document.createElement('button');
    colorButton.type = 'button';
    colorButton.className = 'facade-card-color';
    colorButton.dataset.elementId = element.id;
    colorButton.dataset.color = color;
    colorButton.title = `${t('facadeColorTitle')}: ${element.name} · ${facadeColorLabel(color)}`;
    colorButton.setAttribute('aria-label', colorButton.title);
    const colorDot = document.createElement('span');
    colorDot.className = 'facade-card-color-dot';
    colorDot.style.background = color;
    colorButton.append(colorDot);
    colorButton.addEventListener('click', (event) => {
      event.stopPropagation();
      setFacadeColorOpen(true, null, element.id);
    });
    colorButton.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
    });

    card.append(preview, name, meta, colorButton);
    if (Array.isArray(element.materials) && element.materials.length) {
      const gateSwatches = document.createElement('div');
      gateSwatches.className = 'facade-card-gate-swatches';
      const gateColors = facadeGateElementColors(element.id);
      for (const material of element.materials) {
        const materialId = material.id || material.name;
        const color = gateColors[materialId] || material.color || '#c7d0da';
        const swatch = document.createElement('button');
        swatch.type = 'button';
        swatch.className = 'facade-gate-swatch';
        swatch.dataset.elementId = element.id;
        swatch.dataset.materialId = materialId;
        swatch.dataset.color = color;
        swatch.title = `${t('facadeGateMaterialTitle')}: ${material.name || materialId} · ${facadeColorLabel(color)}`;
        swatch.setAttribute('aria-label', swatch.title);
        const swatchDot = document.createElement('span');
        swatchDot.className = 'facade-gate-swatch-dot';
        swatchDot.style.background = color;
        swatch.append(swatchDot);
        swatch.addEventListener('click', (event) => {
          event.stopPropagation();
          setFacadeColorOpen(true, null, null, null, {
            elementId: element.id,
            materialId,
          });
        });
        swatch.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
        });
        gateSwatches.append(swatch);
      }
      card.append(gateSwatches);
    }
    card.addEventListener('click', () => selectFacadeElement(element));
    card.addEventListener('keydown', (event) => {
      if (event.target !== card) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectFacadeElement(element);
      }
    });

    dom.facadeGrid.append(card);
    requestFacadePreview(element, preview);
  }
}

function refreshFacadeElementColorButtons() {
  if (!dom.facadeGrid) return;
  dom.facadeGrid.querySelectorAll('.facade-card-color').forEach((button) => {
    const element = (state.facadeElements || [])
      .find((item) => item.id === button.dataset.elementId);
    if (!element) return;
    const color = facadeElementColor(element);
    button.dataset.color = color;
    button.title = `${t('facadeColorTitle')}: ${element.name} · ${facadeColorLabel(color)}`;
    button.setAttribute('aria-label', button.title);
    const dot = button.querySelector('.facade-card-color-dot');
    if (dot) dot.style.background = color;
  });
  refreshFacadeGateSwatches();
}

function refreshFacadeGateSwatches() {
  if (!dom.facadeGrid) return;
  dom.facadeGrid.querySelectorAll('.facade-gate-swatch').forEach((button) => {
    const elementId = button.dataset.elementId || 'gates';
    const materialId = button.dataset.materialId;
    const colors = facadeGateElementColors(elementId);
    const color = colors[materialId] || '#c7d0da';
    button.dataset.color = color;
    button.title = `${t('facadeGateMaterialTitle')}: ${materialId} · ${facadeColorLabel(color)}`;
    button.setAttribute('aria-label', button.title);
    const dot = button.querySelector('.facade-gate-swatch-dot');
    if (dot) dot.style.background = color;
  });
}

function selectFacadeElement(element) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }
  if (state.facadeChangeAdjust) commitFacadeChangeAdjust();
  state.facadeElement = element;

  if (element.placement === 'roof') {
    closeFacadeOffset();
    setFacadeOpen(false);
    state.facadeRoofMode = true;
    void enterFacadeMode();
    return;
  }

  if (element.placement === 'base') {
    closeFacadeOffset();
    setFacadeOpen(false);
    state.facadeRoofMode = false;
    state.facadeBaseMode = true;
    state.facadeBlendeMode = false;
    void enterFacadeMode();
    return;
  }

  if (element.placement === 'blende') {
    closeFacadeOffset();
    setFacadeOpen(false);
    state.facadeRoofMode = false;
    state.facadeBaseMode = false;
    state.facadeCapMode = false;
    state.facadeBlendeMode = true;
    void enterFacadeMode();
    return;
  }

  if (element.placement === 'cap') {
    closeFacadeOffset();
    setFacadeOpen(false);
    state.facadeRoofMode = false;
    state.facadeBaseMode = false;
    state.facadeBlendeMode = false;
    state.facadeCapMode = true;
    state.facadeUnderMode = false;
    void enterFacadeMode();
    return;
  }

  if (element.placement === 'under') {
    closeFacadeOffset();
    setFacadeOpen(false);
    state.facadeRoofMode = false;
    state.facadeBaseMode = false;
    state.facadeBlendeMode = false;
    state.facadeCapMode = false;
    state.facadeUnderMode = true;
    void enterFacadeMode();
    return;
  }

  if (element.placement === 'detail') {
    closeFacadeOffset();
    setFacadeOpen(false);
    state.facadeRoofMode = false;
    state.facadeBaseMode = false;
    state.facadeBlendeMode = false;
    state.facadeCapMode = false;
    state.facadeUnderMode = false;
    // enterFacadeMode loads the element geometry first and only then enables
    // the mode, so a fast first click cannot use the previous element.
    state.facadeDetailFrameMode = false;
    state.facadeDetailSpanMode = false;
    state.facadeDetailRunMode = false;
    state.facadeDetail4Mode = false;
    state.facadeTorblechMode = false;
    state.facadeTorblendeMode = false;
    state.facadeOuterCornerMode = false;
    state.facadeCornerStart = null;
    state.facadeGatesMode = false;
    state.facadeGateFirst = null;
    clearFacadeGatePreview();
    void enterFacadeMode();
    return;
  }

  state.facadeRoofMode = false;
  state.facadeBaseMode = false;
  state.facadeBlendeMode = false;
  state.facadeCapMode = false;
  state.facadeUnderMode = false;
  openFacadeOffset();
}

function openFacadeOffset() {
  let saved = 70;
  try {
    const stored = localStorage.getItem('daeFacadeOffset');
    if (stored !== null && stored !== '') {
      const value = Number(stored);
      if (Number.isFinite(value) && value >= 0 && value <= 2000) saved = value;
    }
  } catch {}
  dom.facadeOffsetInput.value = String(Math.round(saved));
  dom.facadeOffsetOverlay.hidden = false;
  requestAnimationFrame(() => dom.facadeOffsetInput.select());
}

function closeFacadeOffset() {
  dom.facadeOffsetOverlay.hidden = true;
}

function applyFacadeOffset() {
  const mm = Number(dom.facadeOffsetInput.value);
  if (!Number.isFinite(mm) || mm < 0 || mm > 2000) return;

  state.facadeOffset = mm / 1000;
  try { localStorage.setItem('daeFacadeOffset', String(mm)); } catch {}
  closeFacadeOffset();
  setFacadeOpen(false);
  enterFacadeMode();
}

async function openFacadeLibrary() {
  if (state.facadeMode) exitFacadeMode();
  setLibraryOpen(false);
  try {
    await loadFacadeElements();
    await ensureFacadeElement();
  } catch (error) {
    console.error('Facade library failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  setFacadeOpen(true);
}

function registerFacadeEvents() {
  syncFacadeRoughnessControl();
  dom.facadeRoughness?.addEventListener('input', () => {
    applyFacadeRoughness(dom.facadeRoughness.value);
  });
  dom.btnFacade.addEventListener('click', () => {
    if (state.facadeOpen) setFacadeOpen(false);
    else openFacadeLibrary();
  });
  dom.btnFacadeClose.addEventListener('click', () => setFacadeOpen(false));
  dom.facadeOverlay.addEventListener('click', (event) => {
    if (event.target === dom.facadeOverlay) setFacadeOpen(false);
  });

  dom.facadeOffsetForm.addEventListener('submit', (event) => {
    event.preventDefault();
    applyFacadeOffset();
  });
  dom.facadeOffsetCancel.addEventListener('click', closeFacadeOffset);
  dom.facadeOffsetOverlay.addEventListener('click', (event) => {
    if (event.target === dom.facadeOffsetOverlay) closeFacadeOffset();
  });

  dom.btnFacadeSheets.addEventListener('click', () => {
    setFacadePanelOpen(!state.facadePanelOpen);
  });
  dom.btnCloseFacadeElements.addEventListener('click', () => setFacadePanelOpen(false));
  dom.btnCollapseAllFacadeGroups.addEventListener('click', collapseAllFacadeGroups);
  dom.btnShowAllFacadeElements.addEventListener('click', showAllFacadeElements);
  dom.btnFacadePanelChip.addEventListener('click', () => setFacadePanelOpen(true));

  for (const [button, mode] of [
    [dom.btnFacadeModeMove, 'move'],
    [dom.btnFacadeModeResize, 'resize'],
    [dom.btnFacadeModeRotate, 'rotate'],
    [dom.btnFacadeModeCut, 'cut'],
  ]) {
    button?.addEventListener('click', (event) => {
      event.stopPropagation();
      setFacadeEditMode(mode);
    });
  }
  dom.btnFacadeModeOpeningCut?.addEventListener('click', (event) => {
    event.stopPropagation();
    startFacadeOpeningCut(state.facadeEditRow);
  });
  dom.btnFacadeModeTwoPlaneCut?.addEventListener('click', (event) => {
    event.stopPropagation();
    startFacadeTwoPlaneCut(state.facadeEditRow);
  });

  dom.btnFacadeColorClose.addEventListener('click', () => setFacadeColorOpen(false));
  dom.facadeColorOverlay.addEventListener('click', (event) => {
    if (event.target === dom.facadeColorOverlay) setFacadeColorOpen(false);
  });
  dom.btnFacadeCustomApply.addEventListener('click', () => applyFacadeColor(dom.facadeCustomColor.value));

  dom.facadeBaseAdjustDelta.addEventListener('input', () => {
    applyFacadeChangeAdjustDelta(dom.facadeBaseAdjustDelta.value);
  });
  dom.facadeBaseAdjustDelta.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      commitFacadeChangeAdjust();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancelFacadeChangeAdjust();
    }
  });
  dom.btnFacadeBaseAdjustClose.addEventListener('click', commitFacadeChangeAdjust);
  dom.btnFacadeHeightApply.addEventListener('click', confirmFacadeManualWall);
  dom.facadeHeightInput.addEventListener('input', () => {
    const millimetres = Number(dom.facadeHeightInput.value);
    if (Number.isFinite(millimetres)) {
      setFacadeManualWallHeight(millimetres / 1000, false);
    }
  });
  dom.facadeHeightInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      confirmFacadeManualWall();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancelFacadeManualWall();
    }
  });
  window.addEventListener('pointerdown', (event) => {
    if (!state.facadeChangeAdjust) return;
    if (dom.facadeBaseAdjust.contains(event.target)) return;
    commitFacadeChangeAdjust();
  }, true);
}

// ---- 92-facade-rotation.js ----
/* ---------- facade row rotation ---------- */

function facadeRowRotationQuaternion(rowOrParams) {
  const params = rowOrParams?.params || rowOrParams || {};
  const value = Array.isArray(params.rotation) ? params.rotation : null;
  if (!value || value.length !== 4) return new THREE.Quaternion();
  const quaternion = new THREE.Quaternion(
    Number(value[0]),
    Number(value[1]),
    Number(value[2]),
    Number(value[3]),
  );
  if (![quaternion.x, quaternion.y, quaternion.z, quaternion.w].every(Number.isFinite)) {
    return new THREE.Quaternion();
  }
  if (quaternion.lengthSq() < 1e-12) return new THREE.Quaternion();
  return quaternion.normalize();
}

function facadeClippedMeshPoints(mesh, { ignoreUserCut = false } = {}) {
  const position = mesh?.geometry?.attributes?.position;
  if (!position) return [];
  let planes = Array.isArray(mesh.material?.clippingPlanes)
    ? mesh.material.clippingPlanes
    : [];
  if (ignoreUserCut) planes = planes.filter((plane) => !plane.userCut);

  mesh.updateWorldMatrix(true, false);
  const matrix = mesh.matrixWorld;
  const index = mesh.geometry.index;
  const vertexCount = position.count;
  const points = new Array(vertexCount);
  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    points[vertex] = new THREE.Vector3(
      position.getX(vertex),
      position.getY(vertex),
      position.getZ(vertex),
    ).applyMatrix4(matrix);
  }

  const triangleCount = index
    ? Math.floor(index.count / 3)
    : Math.floor(vertexCount / 3);
  const result = [];
  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const offset = triangle * 3;
    let polygon = index
      ? [
        points[index.getX(offset)],
        points[index.getX(offset + 1)],
        points[index.getX(offset + 2)],
      ]
      : [points[offset], points[offset + 1], points[offset + 2]];

    for (const plane of planes) {
      if (!polygon.length) break;
      const clipped = [];
      for (let vertex = 0; vertex < polygon.length; vertex += 1) {
        const current = polygon[vertex];
        const previous = polygon[(vertex + polygon.length - 1) % polygon.length];
        const currentDistance = plane.distanceToPoint(current);
        const previousDistance = plane.distanceToPoint(previous);
        const currentInside = currentDistance >= -1e-6;
        const previousInside = previousDistance >= -1e-6;
        if (currentInside) {
          if (!previousInside) {
            const t = previousDistance / (previousDistance - currentDistance);
            clipped.push(previous.clone().lerp(current, t));
          }
          clipped.push(current);
        } else if (previousInside) {
          const t = previousDistance / (previousDistance - currentDistance);
          clipped.push(previous.clone().lerp(current, t));
        }
      }
      polygon = clipped;
    }
    for (const point of polygon) result.push(point);
  }
  return result;
}

function facadeRowVisibleBox(row) {
  const box = new THREE.Box3();
  const group = row?.group;
  if (!group) return box;

  const hiddenSheets = new Set(Array.isArray(row.params?.hiddenSheets)
    ? row.params.hiddenSheets
    : []);
  for (const child of group.children) {
    const sheet = child.userData?.facadeSheet;
    if (!sheet || child.userData.facadeProxy) continue;
    if (hiddenSheets.has(sheet.index)) continue;
    const points = facadeClippedMeshPoints(child, { ignoreUserCut: true });
    for (const point of points) box.expandByPoint(point);
  }
  if (box.isEmpty()) box.setFromObject(group);
  return box;
}

function facadeRowFrame(row) {
  const params = row?.params || {};
  const baseOrigin = new THREE.Vector3().fromArray(params.origin || []);
  const axisX = new THREE.Vector3().fromArray(params.axisX || [1, 0, 0]);
  const axisY = new THREE.Vector3().fromArray(params.axisY || [0, 1, 0]);
  const axisZ = new THREE.Vector3().fromArray(params.axisZ || [0, 0, 1]);
  if (axisX.lengthSq() < 1e-8) axisX.set(1, 0, 0);
  if (axisY.lengthSq() < 1e-8) axisY.set(0, 1, 0);
  if (axisZ.lengthSq() < 1e-8) axisZ.set(0, 0, 1);
  axisX.normalize();
  axisY.normalize();
  axisZ.normalize();

  const quaternion = facadeRowRotationQuaternion(row);
  const identity = new THREE.Quaternion();
  const rotated = quaternion.angleTo(identity) > 1e-6;
  const pivot = rotated
    ? (facadeRowStoredPivot(row?.params)
      || row?.group?.userData?.facadeRowPivot
      || facadeRowVisibleBox(row).getCenter(new THREE.Vector3())).clone()
    : baseOrigin.clone();

  const origin = rotated
    ? pivot.clone().add(baseOrigin.clone().sub(pivot).applyQuaternion(quaternion))
    : baseOrigin.clone();
  if (rotated) {
    axisX.applyQuaternion(quaternion);
    axisY.applyQuaternion(quaternion);
    axisZ.applyQuaternion(quaternion);
  }

  return {
    pivot,
    quaternion,
    origin,
    axisX,
    axisY,
    axisZ,
    centre: pivot,
  };
}

function facadeRowTransformPoint(row, point) {
  const frame = facadeRowFrame(row);
  return frame.pivot.clone()
    .add(point.clone().sub(frame.pivot).applyQuaternion(frame.quaternion));
}

function facadeRowTransformDirection(row, direction) {
  return direction.clone().applyQuaternion(facadeRowFrame(row).quaternion);
}

function facadeRowBasePoint(row, point) {
  const frame = facadeRowFrame(row);
  return frame.pivot.clone().add(
    point.clone().sub(frame.pivot).applyQuaternion(frame.quaternion.clone().invert()),
  );
}

function facadeRowBaseRay(row, clientX, clientY) {
  const ray = facadePointerRay(clientX, clientY);
  if (!ray) return null;
  const frame = facadeRowFrame(row);
  const inverse = frame.quaternion.clone().invert();
  return new THREE.Ray(
    facadeRowBasePoint(row, ray.origin),
    ray.direction.clone().applyQuaternion(inverse).normalize(),
  );
}

function applyFacadeRowRotationToObject(row, object) {
  if (!object) return object;
  const frame = facadeRowFrame(row);
  if (frame.quaternion.angleTo(new THREE.Quaternion()) < 1e-6) return object;
  const position = object.position.clone();
  object.position.copy(frame.pivot).add(
    position.sub(frame.pivot).applyQuaternion(frame.quaternion),
  );
  object.quaternion.premultiply(frame.quaternion);
  return object;
}

function facadeTranslateParamsCuts(params, delta) {
  const shiftPlane = (plane) => {
    if (!plane || !Array.isArray(plane.point) || plane.point.length !== 3) return plane;
    return {
      ...plane,
      point: [
        Number(plane.point[0]) + delta.x,
        Number(plane.point[1]) + delta.y,
        Number(plane.point[2]) + delta.z,
      ],
    };
  };
  if (Array.isArray(params.cutPlanes)) {
    params.cutPlanes = params.cutPlanes.map(shiftPlane);
  }
  if (params.cutPlane) params.cutPlane = shiftPlane(params.cutPlane);
}

function facadeRotateCutPlaneData(plane, pivot, quaternion) {
  if (!plane || !Array.isArray(plane.normal) || !Array.isArray(plane.point)) return plane;
  const normal = new THREE.Vector3().fromArray(plane.normal)
    .applyQuaternion(quaternion)
    .normalize();
  const point = new THREE.Vector3().fromArray(plane.point)
    .sub(pivot)
    .applyQuaternion(quaternion)
    .add(pivot);
  return { ...plane, normal: normal.toArray(), point: point.toArray() };
}

function facadeRotateParamsCuts(params, pivot, quaternion) {
  if (Array.isArray(params.cutPlanes)) {
    params.cutPlanes = params.cutPlanes.map((plane) => (
      facadeRotateCutPlaneData(plane, pivot, quaternion)
    ));
  }
  if (params.cutPlane) {
    params.cutPlane = facadeRotateCutPlaneData(params.cutPlane, pivot, quaternion);
  }
}

function facadeRowRotatePlane(plane, pivot, quaternion) {
  const normal = plane.normal.clone().applyQuaternion(quaternion).normalize();
  const point = plane.coplanarPoint(new THREE.Vector3())
    .sub(pivot)
    .applyQuaternion(quaternion)
    .add(pivot);
  const rotated = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
  if (plane.userCut) rotated.userCut = true;
  return rotated;
}

function applyFacadeRowRotation(group, params) {
  if (!group || !params) return;
  const quaternion = facadeRowRotationQuaternion(params);
  if (quaternion.angleTo(new THREE.Quaternion()) < 1e-6) return;

  const visibleBox = facadeRowVisibleBox({ group, params });
  const pivot = facadeRowStoredPivot(params)
    || (visibleBox.isEmpty()
      ? new THREE.Vector3()
      : visibleBox.getCenter(new THREE.Vector3()));
  if (!Number.isFinite(pivot.x) || !Number.isFinite(pivot.y) || !Number.isFinite(pivot.z)) {
    pivot.set(0, 0, 0);
  }
  group.userData.facadeRowPivot = pivot.clone();
  if (!visibleBox.isEmpty()) {
    group.userData.facadeRowBaseSize = visibleBox.getSize(new THREE.Vector3());
  }
  group.quaternion.copy(quaternion);
  group.position.copy(pivot).sub(pivot.clone().applyQuaternion(quaternion));

  group.traverse((child) => {
    const material = child.material;
    if (!material) return;
    const materials = Array.isArray(material) ? material : [material];
    for (const source of materials) {
      const planes = source.clippingPlanes;
      if (!Array.isArray(planes) || !planes.length) continue;
      const rotated = planes.map((plane) => (
        plane.userCut ? plane : facadeRowRotatePlane(plane, pivot, quaternion)
      ));
      if (rotated.every((plane, index) => plane === planes[index])) continue;

      if (!child.userData.ownsFacadeMaterial) {
        const clone = source.clone();
        clone.clippingPlanes = rotated;
        clone.clipShadows = true;
        if (Array.isArray(material)) {
          child.material = material.slice();
          child.material[material.indexOf(source)] = clone;
        } else {
          child.material = clone;
        }
        child.userData.ownsFacadeMaterial = true;
      } else {
        source.clippingPlanes = rotated;
      }
    }
  });
}

const FACADE_ROTATION_AXIS_COLORS = {
  x: new THREE.Color(0xff6b6b),
  y: new THREE.Color(0x7dff9a),
  z: new THREE.Color(0x6bb9ff),
};
const FACADE_ROTATION_AXIS_HOVER_COLORS = {
  x: new THREE.Color(0xffb3b3),
  y: new THREE.Color(0xb8ffd0),
  z: new THREE.Color(0xb3dfff),
};
let facadeRotationHandles = null;

function ensureFacadeRotationHandles() {
  if (facadeRotationHandles) return facadeRotationHandles;
  const points = [];
  for (let sample = 0; sample < 96; sample += 1) {
    const angle = (sample / 96) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0));
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const makeRing = (axis) => {
    const material = new THREE.LineBasicMaterial({
      color: FACADE_ROTATION_AXIS_COLORS[axis].clone(),
      transparent: true,
      opacity: 0.78,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.LineLoop(geometry, material);
    mesh.renderOrder = 1007;
    mesh.frustumCulled = false;
    mesh.userData.facadeRotationAxis = axis;
    mesh.userData.facadeRotationMaterial = material;
    facadeRotationHandleGroup.add(mesh);
    return mesh;
  };
  facadeRotationHandles = {
    x: makeRing('x'),
    y: makeRing('y'),
    z: makeRing('z'),
  };
  return facadeRotationHandles;
}

function facadeRowStoredPivot(params) {
  const value = params?.rotationPivot;
  if (!Array.isArray(value) || value.length !== 3) return null;
  const pivot = new THREE.Vector3().fromArray(value);
  if (![pivot.x, pivot.y, pivot.z].every(Number.isFinite)) return null;
  return pivot;
}

function facadeRowVisiblePivot(row) {
  const stored = facadeRowStoredPivot(row?.params);
  if (stored) return stored;
  const cached = row?.group?.userData?.facadeRowPivot;
  if (cached) return cached.clone();
  const box = facadeRowVisibleBox(row);
  const resolved = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
  if (row?.group) row.group.userData.facadeRowPivot = resolved.clone();
  return resolved;
}

function facadeRowRotationAxis(frame, axis) {
  if (axis === 'x') return frame.axisX;
  if (axis === 'y') return frame.axisY;
  return frame.axisZ;
}

function facadeRotationRingBasis(frame, axis) {
  if (axis === 'x') return [frame.axisY, frame.axisZ];
  if (axis === 'y') return [frame.axisZ, frame.axisX];
  return [frame.axisX, frame.axisY];
}

function updateFacadeRotationHandles(rowIndex = state.facadeRotationRow) {
  const handles = ensureFacadeRotationHandles();
  const index = Number.isInteger(rowIndex) ? rowIndex : -1;
  const row = state.facadeRows[index];
  if (!row || state.facadeEditMode !== 'rotate' || state.facadeCutMode) {
    hideFacadeRotationHandles();
    return false;
  }

  const frame = facadeRowFrame(row);
  const centre = facadeRowVisiblePivot(row);
  let size = row.group?.userData?.facadeRowBaseSize;
  if (!size || !(size.x > 0) || !(size.y > 0) || !(size.z > 0)) {
    const box = facadeRowVisibleBox(row);
    size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
    if (row.group) row.group.userData.facadeRowBaseSize = size.clone();
  }
  const radius = THREE.MathUtils.clamp(Math.max(size.x, size.y, size.z) * 0.08, 0.08, 0.7);
  const forward = new THREE.Vector3(0, 0, 1);

  for (const axis of ['x', 'y', 'z']) {
    const ring = handles[axis];
    ring.position.copy(centre);
    ring.quaternion.setFromUnitVectors(forward, facadeRowRotationAxis(frame, axis).clone().normalize());
    ring.scale.setScalar(radius);
    ring.userData.facadeRotationRadius = radius;
    ring.userData.facadeRotationCentre = centre.clone();
  }
  state.facadeRotationRow = index;
  facadeRotationHandleGroup.visible = true;
  return true;
}

function hideFacadeRotationHandles() {
  facadeRotationHandleGroup.visible = false;
  state.facadeRotationRow = null;
  state.facadeRotationHoverAxis = null;
}

function pickFacadeRotationRing(clientX, clientY) {
  if (!facadeRotationHandleGroup.visible || !facadeRotationHandles) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  let best = null;
  for (const axis of ['x', 'y', 'z']) {
    const ring = facadeRotationHandles[axis];
    const centre = ring.position;
    const radius = Number(ring.userData.facadeRotationRadius) || 1;
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(ring.quaternion).normalize();
    const toCamera = camera.position.clone().sub(centre).normalize();
    if (Math.abs(normal.dot(toCamera)) < 0.12) continue;
    const u = new THREE.Vector3(1, 0, 0).applyQuaternion(ring.quaternion);
    const v = new THREE.Vector3(0, 1, 0).applyQuaternion(ring.quaternion);
    for (let sample = 0; sample < 72; sample += 1) {
      const angle = (sample / 72) * Math.PI * 2;
      const point = centre.clone()
        .addScaledVector(u, Math.cos(angle) * radius)
        .addScaledVector(v, Math.sin(angle) * radius);
      const view = point.project(camera);
      const screenX = rect.left + (view.x * 0.5 + 0.5) * rect.width;
      const screenY = rect.top + (-view.y * 0.5 + 0.5) * rect.height;
      const distance = Math.hypot(clientX - screenX, clientY - screenY);
      if (distance > 14) continue;
      if (!best || distance < best.distance) best = { axis, distance };
    }
  }
  return best;
}

function updateFacadeRotationHover(clientX, clientY) {
  if (!facadeRotationHandleGroup.visible || state.facadeRotationDrag) return;
  const hit = pickFacadeRotationRing(clientX, clientY);
  state.facadeRotationHoverAxis = hit?.axis || null;
}

function updateFacadeRotationHandleAnimation(delta, time) {
  if (!facadeRotationHandleGroup.visible || !facadeRotationHandles) return;
  const dragAxis = state.facadeRotationDrag?.axis || null;
  for (const axis of ['x', 'y', 'z']) {
    const ring = facadeRotationHandles[axis];
    const material = ring.userData.facadeRotationMaterial;
    if (!material) continue;
    const radius = Number(ring.userData.facadeRotationRadius) || 1;
    const hovering = state.facadeRotationHoverAxis === axis;
    const dragging = dragAxis === axis;
    const targetScale = dragging
      ? radius * (1.06 + Math.sin(time * 10) * 0.012)
      : hovering
        ? radius * 1.04
        : radius;
    ring.scale.setScalar(THREE.MathUtils.damp(ring.scale.x, targetScale, 14, delta));
    material.opacity = THREE.MathUtils.damp(material.opacity, dragging || hovering ? 1 : 0.78, 14, delta);
    const targetColor = dragging || hovering
      ? FACADE_ROTATION_AXIS_HOVER_COLORS[axis]
      : FACADE_ROTATION_AXIS_COLORS[axis];
    material.color.lerp(targetColor, 1 - Math.exp(-14 * delta));
  }
}

function facadeRotationPointerAngle(drag, point) {
  const offset = point.clone().sub(drag.pivot);
  return Math.atan2(offset.dot(drag.v), offset.dot(drag.u));
}

function startFacadeRotationDrag(clientX, clientY) {
  const hit = pickFacadeRotationRing(clientX, clientY);
  if (!hit) return false;
  const rowIndex = state.facadeRotationRow;
  const row = state.facadeRows[rowIndex];
  if (!row) return false;

  const frame = facadeRowFrame(row);
  const pivot = facadeRowVisiblePivot(row);
  const axisWorld = facadeRowRotationAxis(frame, hit.axis).clone().normalize();
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(axisWorld, pivot);
  const ray = facadePointerRay(clientX, clientY);
  const point = ray?.intersectPlane(plane, new THREE.Vector3());
  if (!point) return false;
  const [u, v] = facadeRotationRingBasis(frame, hit.axis);
  const drag = {
    rowIndex,
    axis: hit.axis,
    axisWorld,
    pivot,
    plane,
    u: u.clone().normalize(),
    v: v.clone().normalize(),
    beforeParams: cloneFacadeParams(row.params),
    totalAngle: 0,
    lastAngle: 0,
    lastUpdate: 0,
  };
  drag.lastAngle = facadeRotationPointerAngle(drag, point);
  state.facadeRotationDrag = drag;
  state.facadeRotationHoverAxis = hit.axis;
  return true;
}

function updateFacadeRotationDrag(clientX, clientY, force = false) {
  const drag = state.facadeRotationDrag;
  if (!drag) return;
  const now = performance.now();
  if (!force && now - drag.lastUpdate < 40) return;
  const ray = facadePointerRay(clientX, clientY);
  const point = ray?.intersectPlane(drag.plane, new THREE.Vector3());
  if (!point) return;

  const angle = facadeRotationPointerAngle(drag, point);
  let delta = angle - drag.lastAngle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  if (Math.abs(delta) < 1e-5) return;
  drag.lastUpdate = now;
  drag.lastAngle = angle;
  drag.totalAngle += delta;

  const before = drag.beforeParams;
  const oldRotation = facadeRowRotationQuaternion(before);
  const step = new THREE.Quaternion().setFromAxisAngle(drag.axisWorld, drag.totalAngle);
  const nextRotation = step.clone().multiply(oldRotation);
  const nextParams = cloneFacadeParams(before);
  facadeRotateParamsCuts(nextParams, drag.pivot, step);
  nextParams.rotationPivot = drag.pivot.toArray();
  nextParams.rotation = nextRotation.toArray();
  replaceFacadeAnyRow(drag.rowIndex, nextParams);
  updateFacadeRotationHandles(drag.rowIndex);
}

function finishFacadeRotationDrag() {
  const drag = state.facadeRotationDrag;
  if (!drag) return;
  state.facadeRotationDrag = null;
  state.facadeRotationHoverAxis = null;
  const row = state.facadeRows[drag.rowIndex];
  if (!row) return;
  const finalParams = cloneFacadeParams(row.params);
  const before = cloneFacadeParams(drag.beforeParams);
  const unchanged = JSON.stringify(finalParams.rotation) === JSON.stringify(before.rotation)
    && JSON.stringify(finalParams.cutPlanes) === JSON.stringify(before.cutPlanes);
  if (unchanged) {
    updateFacadeRotationHandles(drag.rowIndex);
    return;
  }
  const historyEntry = recordFacadeDragHistory(drag.rowIndex, before, finalParams);
  const axisLabel = String(drag.axis || '').toUpperCase();
  openFacadeChangeAdjust({
    rowIndex: drag.rowIndex,
    beforeParams: before,
    value: THREE.MathUtils.radToDeg(drag.totalAngle),
    apply: (deltaDeg) => {
      const step = new THREE.Quaternion().setFromAxisAngle(
        drag.axisWorld,
        THREE.MathUtils.degToRad(Number(deltaDeg) || 0),
      );
      const oldRotation = facadeRowRotationQuaternion(before);
      const nextRotation = step.clone().multiply(oldRotation);
      const nextParams = cloneFacadeParams(before);
      facadeRotateParamsCuts(nextParams, drag.pivot, step);
      const reset = nextRotation.angleTo(new THREE.Quaternion()) < 1e-6;
      nextParams.rotation = nextRotation.toArray();
      if (reset) {
        delete nextParams.rotationPivot;
        if (!Array.isArray(before.rotation)) delete nextParams.rotation;
      } else {
        nextParams.rotationPivot = drag.pivot.toArray();
      }
      replaceFacadeAnyRow(drag.rowIndex, nextParams);
      updateFacadeRotationHandles(drag.rowIndex);
    },
    labelKey: 'facadeAdjustRotation',
    unitKey: 'facadeAngleUnit',
    metaLabelKey: 'facadeAdjustAxis',
    metaValue: () => axisLabel,
    historyEntry,
    step: 0.1,
    decimals: 2,
  });
  updateFacadeRotationHandles(drag.rowIndex);
}

function cancelFacadeRotationDrag(restore = true) {
  const drag = state.facadeRotationDrag;
  if (!drag) return;
  state.facadeRotationDrag = null;
  state.facadeRotationHoverAxis = null;
  if (restore && drag.beforeParams) {
    replaceFacadeAnyRow(drag.rowIndex, drag.beforeParams);
  }
  updateFacadeRotationHandles(drag.rowIndex);
}

function rotateFacadeRowByDelta(rowIndex, axis, angle, beforeParams = null) {
  const row = state.facadeRows[rowIndex];
  if (!row) return null;
  const frame = facadeRowFrame(row);
  const axisWorld = facadeRowRotationAxis(frame, axis).clone().normalize();
  const before = cloneFacadeParams(beforeParams || row.params);
  const oldRotation = facadeRowRotationQuaternion(before);
  const step = new THREE.Quaternion().setFromAxisAngle(axisWorld, angle);
  const pivot = facadeRowStoredPivot(before) || facadeRowVisiblePivot(row);
  facadeRotateParamsCuts(before, pivot, step);
  before.rotationPivot = pivot.toArray();
  before.rotation = step.clone().multiply(oldRotation).toArray();
  return replaceFacadeAnyRow(rowIndex, before);
}

function facadeRotationEulerDegrees(row) {
  const quaternion = facadeRowRotationQuaternion(row);
  const euler = new THREE.Euler().setFromQuaternion(quaternion, 'XYZ');
  return {
    x: THREE.MathUtils.radToDeg(euler.x),
    y: THREE.MathUtils.radToDeg(euler.y),
    z: THREE.MathUtils.radToDeg(euler.z),
  };
}

function facadeEulerQuaternion(eulerDegrees) {
  const x = Number.isFinite(Number(eulerDegrees?.x)) ? Number(eulerDegrees.x) : 0;
  const y = Number.isFinite(Number(eulerDegrees?.y)) ? Number(eulerDegrees.y) : 0;
  const z = Number.isFinite(Number(eulerDegrees?.z)) ? Number(eulerDegrees.z) : 0;
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(
    THREE.MathUtils.degToRad(x),
    THREE.MathUtils.degToRad(y),
    THREE.MathUtils.degToRad(z),
    'XYZ',
  ));
}

function setFacadeRowRotationEuler(rowIndex, eulerDegrees) {
  const row = state.facadeRows[rowIndex];
  if (!row) return null;
  const oldRotation = facadeRowRotationQuaternion(row);
  const newRotation = facadeEulerQuaternion(eulerDegrees);
  const delta = newRotation.clone().multiply(oldRotation.clone().invert());
  const pivot = facadeRowStoredPivot(row.params) || facadeRowVisiblePivot(row);
  const reset = newRotation.angleTo(new THREE.Quaternion()) < 1e-6;
  const nextParams = cloneFacadeParams(row.params);
  facadeRotateParamsCuts(nextParams, pivot, delta);
  nextParams.rotation = newRotation.toArray();
  if (reset) delete nextParams.rotationPivot;
  else nextParams.rotationPivot = pivot.toArray();
  return commitFacadeRowParams(rowIndex, nextParams);
}

function setFacadeDetailGroupRotation(entries, eulerDegrees) {
  const list = Array.isArray(entries) ? entries : [];
  if (!list.length) return;
  const quaternion = facadeEulerQuaternion(eulerDegrees);
  const reset = quaternion.angleTo(new THREE.Quaternion()) < 1e-6;
  const nextRows = list
    .filter((entry) => entry?.row && Number.isInteger(entry.rowIndex))
    .map((entry) => {
      const oldRotation = facadeRowRotationQuaternion(entry.row);
      const delta = quaternion.clone().multiply(oldRotation.clone().invert());
      const pivot = facadeRowStoredPivot(entry.row.params) || facadeRowVisiblePivot(entry.row);
      const nextParams = cloneFacadeParams(entry.row.params);
      facadeRotateParamsCuts(nextParams, pivot, delta);
      nextParams.rotation = quaternion.toArray();
      if (reset) delete nextParams.rotationPivot;
      else nextParams.rotationPivot = pivot.toArray();
      return { rowIndex: entry.rowIndex, params: nextParams };
    });
  if (!nextRows.length) return;
  recordHistoryAction(t('historyFacade'), () => {
    for (const item of nextRows) {
      replaceFacadeAnyRow(item.rowIndex, item.params);
    }
  });
}

// ---- 99-render-loop.js ----
/* ---------- render loop ---------- */

decoGroup.visible = window.innerWidth > 1180;
syncToolbar();
applyLanguage();
if (new URLSearchParams(location.search).has('debug')) {
  window.__holzDebug = { state, renderer, scene, modelHolder, stageGroup, gridHelper, camera, controls, selectElement, refreshSelectionUI, computeBeamMetrics, beamScreenBounds, beamBadgeNodes, sliceElementSection, minimumAreaRectangle, measureAxis, normalizeVector, perpendicularVector, analyzeElementBox, collectElementVertices, pickFacadePoint, pickFacadeBlendePoint, pickFacadeCapPoint, pickFacadeUnderPoint, pickFacadeDetailFramePoint, pickFacadeDetailSpanPoint, facadeFrontNormal, isFacadeBlendeTarget, isFacadeDetailTarget, pickFacadeBlendeSnap, pickFacadeRoofPoint, prepareFacadeTargets, facadeRoofGlobalProfile, pickFacadeManualRoofPoint, handleFacadeManualRoofClick, projectFacadeManualRoofSlopePoint, facadeManualRoofEaveFrame, facadeManualRoofFrame, confirmFacadeManualRoof, startFacadeManualRoofMode, facadeRoofHandleGroup, updateFacadeRoofHandle, startFacadeRoofDrag, updateFacadeRoofDrag, finishFacadeRoofDrag, startFacadeBaseDrag, updateFacadeBaseDrag, finishFacadeBaseDrag, facadeElevationHandleGroup, startFacadeElevationDrag, updateFacadeElevationDrag, finishFacadeElevationDrag, facadeRotationHandleGroup, updateFacadeRotationHandles, hideFacadeRotationHandles, pickFacadeRotationRing, startFacadeRotationDrag, updateFacadeRotationDrag, finishFacadeRotationDrag, cancelFacadeRotationDrag, setFacadeRowRotationEuler, facadeRotationEulerDegrees, setFacadeEditMode, setFacadeRoofGeometry, setFacadeRowWorldPosition, setFacadeRowLocalPosition, setFacadeRowSize, facadeRowLocalPosition, replaceFacadeAnyRow, handleFacadeClick, findFacadeConcreteY, findFacadeTorblechConcreteY, facadeTopAt, facadePurlinProfileHeight, trimFacadeProfileToRange, buildFacadeRow, buildFacadeBlende, buildFacadeBase, buildFacadeCap, buildFacadeRoof, buildFacadeAnyRow, facadeRowRotationQuaternion, facadeRowVisibleBox, facadeRowFrame, facadeRowBasePoint, facadeRowBaseRay, facadeRowTransformPoint, facadeRowTransformDirection, facadeRowRotatePlane, facadeClippedMeshPoints, undoHistory, buildFacadePurlinProfile, buildFacadePurlinPlane, buildFacadeWallTopProfile, buildFacadeRoofRayProfile, buildFacadePurlinGableProfile, buildFacadeTopClipPlanes, sharpenFacadePurlinProfile, trimFacadeGableProfile, facadeModelSlopeExtent, facadeRoofObjectsForSlope, facadeRoofSupport, facadeRoofEaveShift, facadeRoofFarLength, facadeRoofHasGableFarSide, facadeRoofBeamProfile, facadeRoofProfileSegment, facadeRoofProfileSpan, facadeRoofRidgeCapCenter, createFacadeRoofPurlinSolution, placeFacadeRoof, facadeRoofNormalFromHits, facadeRoofSlope, facadeRoofRearWallLength, createFacadeRoof, createFacadeCapRow, createFacadeUnderRow, createFacadeDetailFrameRow, createFacadeDetailSpanRow, createFacadeDetailRunRow, createFacadeDetail4Row, autoPlaceDetail1, autoPlaceDetail4, autoPlaceTorblechkappe, autoPlaceTorblende, createFacadeOuterCornerRow, autoPlaceOuterCorner, captureFacadeCornerWall, createFacadeBlendeRow, selectFacadeSheet, pickFacadeDetail4Point, setFacadeBlendeHeight, updateFacadeBlendeHandle, facadeBlendeHandleGroup, facadeBaseHandleGroup, facadeWallHandleGroup, updateFacadeWallHandle, startFacadeWallDrag, updateFacadeWallDrag, finishFacadeWallDrag, startFacadeWallCut, applyFacadeWallCut, removeFacadeWallCut, removeFacadeWallCuts, cancelFacadeWallCut, startFacadeOpeningCut, applyFacadeOpeningCut, removeFacadeOpeningCuts, facadeOpeningCutPolygons, facadeRowSupportsOpeningCut, normalizeFacadeOpeningPolygon, facadeApplyOpeningCutsToGeometry, startFacadeTwoPlaneCut, applyFacadeTwoPlaneCut, applyFacadeTwoPlaneExclusionCut, facadeTwoPlaneGableCutPlanes, facadeTwoPlaneCutNormals, facadeCutWedgePolygons, facadeCutWedgeLocalPolygon, facadeRowSupportsCutWedge, handleFacadeWallCutClick, pickFacadeOpeningCutPointAt, updateFacadeOpeningCutPreview, updateFacadeTwoPlaneCutPreview, facadeWallCutPlanes, pickFacadeCutPlaneAt, showFacadeWallCutPreview, clearFacadeWallCutPreview, updateFacadeWallCutCursor, refreshFacadeSheets, createFacadeSnapshot, restoreFacadeProject, captureFacadeThumbnail, clearFacadeRows, rebuildFacadeRows, refreshFacadeCurbBottoms, pickFacadeSheetAt, facadeGroup, getFacadeManualWallPreview: () => facadeManualWallPreview, startFacadeManualWallMode, confirmFacadeManualWall, makeRulerHeightResult, rulerCursor, keyLight, shadowCatcher, contactShadow, walkShadow, enterWalkMode, exitWalkMode, walkLook, updateWalk, buildWalkColliders, toggleWalkPerspective, requestWalkJump, walkGround, walkCharacterGroup, walkCarGroup, toggleWalkCar, updateWalkCar, ensureWalkCar, walkCarCollidesAt, walkCarBlocksPlayer, walkCollidesAt, walkSupportHeightAt, walkCarSupportHeightAt, setHdrPreset, setHdrEnabled, setCustomHdr, setDirectionalLightEnabled, setShadowsEnabled, setSsaoEnabled, HDR_PRESETS, THREE };
}

let lastViewKey = '';

function animate(now) {
  requestAnimationFrame(animate);
  const currentTime = typeof now === 'number' ? now : performance.now();
  const delta = Math.min((currentTime - lastFrameTime) / 1000, 0.05);
  lastFrameTime = currentTime;
  elapsedTime += delta;
  const time = elapsedTime;

  if (state.walkMode) {
    updateWalk(delta);
    renderFrame();
    return;
  }

  if (state.tween) {
    const progress = Math.min(1, (performance.now() - state.tween.start) / state.tween.duration);
    const eased = progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - Math.pow(-2 * progress + 2, 3) / 2;

    camera.position.lerpVectors(state.tween.fromPosition, state.tween.toPosition, eased);
    controls.target.lerpVectors(state.tween.fromTarget, state.tween.toTarget, eased);

    if (progress >= 1) state.tween = null;
  }

  if (state.zoomTargetDistance !== null && state.zoomStartedAt
    && performance.now() - state.zoomStartedAt > 1800) {
    clearZoomTracking();
  }

  if (state.hasModel && state.zoomTargetDistance !== null) {
    const anchor = state.zoomAnchor || controls.target;

    const current = camera.position.distanceTo(anchor);
    if (current > 1e-6) {
      const next = THREE.MathUtils.damp(current, state.zoomTargetDistance, 3.5, delta);
      const stepped = THREE.MathUtils.clamp(next, 1e-6, 1e9);
      const scale = stepped / current;

      // Scale the current camera/target offsets instead of restoring the
      // offsets captured before the gesture. Otherwise every frame undoes
      // any orbit or auto-rotation applied in the previous frame.
      camera.position.sub(anchor).multiplyScalar(scale).add(anchor);
      controls.target.sub(anchor).multiplyScalar(scale).add(anchor);

      if (Math.abs(stepped - state.zoomTargetDistance) < Math.max(0.00005, state.zoomTargetDistance * 0.0001)) {
        clearZoomTracking();
      }
    } else {
      clearZoomTracking();
    }
  }

  if (state.customOrbit) {
    updateCustomOrbit(delta);
  } else {
    controls.autoRotate = state.autoRotate && state.hasModel && !state.tween;
    controls.update(delta);
  }

  updateCameraClipPlanes();

  if (!state.hasModel) {
    decoGroup.rotation.y += delta * 0.11;
    decoGroup.rotation.x = 0.38 + Math.sin(time * 0.22) * 0.025;
    decoGroup.position.y = 2.15 + Math.sin(time * 0.42) * 0.08;
  }

  if (state.selectedElements.length || state.facadeSelected) {
    selectionEdgeMaterial.opacity = 0.78 + Math.sin(time * 4) * 0.2;
  }

  updateFacadeBlendeHandleAnimation(delta, time);
  updateFacadeBaseHandleAnimation(delta, time);
  updateFacadeWallHandleAnimation(delta, time);
  updateFacadeRoofHandleAnimation(delta, time);
  updateFacadeElevationHandleAnimation(delta, time);
  updateFacadeRotationHandleAnimation(delta, time);

  const viewKey = [
    camera.position.x, camera.position.y, camera.position.z,
    camera.quaternion.x, camera.quaternion.y, camera.quaternion.z, camera.quaternion.w,
    window.innerWidth, window.innerHeight,
  ].map((value) => value.toFixed(5)).join('|');

  if (viewKey !== lastViewKey) {
    lastViewKey = viewKey;
    updateFacadeMarkerScale();
    updateRulerLabels();
    updateBeamBadges();
  }

  renderFrame();
}

const app = {
  loadFiles: handleFiles,
  createFacadeSnapshot,
  restoreFacadeProject,
  captureFacadeThumbnail,
  setFacadeOpen,
  setLangMenuOpen,
  exitFacadeMode,
  ruler: { exitRulerMode },
};

initLibrary(app);

initGraphicsSettings().catch((error) => {
  console.warn('Graphics settings failed to initialize', error);
});

requestAnimationFrame(animate);
