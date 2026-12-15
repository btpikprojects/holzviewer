/* ---------- group texture / shader overrides ---------- */

const WOOD_PALETTES = {
  oak: { dark: [94, 58, 32], mid: [165, 117, 71], light: [211, 171, 118] },
  pine: { dark: [150, 101, 55], mid: [214, 172, 114], light: [246, 218, 171] },
  walnut: { dark: [42, 25, 17], mid: [96, 59, 37], light: [145, 96, 60] },
  ash: { dark: [152, 134, 112], mid: [207, 194, 173], light: [243, 236, 223] },
};

const GROUP_WOOD_PRESETS = {
  oak: {
    kind: 'ready',
    palette: 'oak',
    file: 'assets/textures/wood/oak.jpg',
    roughness: 0.58,
    labelKey: 'groupShaderOak',
  },
  pine: {
    kind: 'ready',
    palette: 'pine',
    file: 'assets/textures/wood/pine.jpg',
    roughness: 0.62,
    labelKey: 'groupShaderPine',
  },
  walnut: {
    kind: 'ready',
    palette: 'walnut',
    file: 'assets/textures/wood/walnut.jpg',
    roughness: 0.52,
    labelKey: 'groupShaderWalnut',
  },
  ash: {
    kind: 'ready',
    palette: 'ash',
    file: 'assets/textures/wood/ash.jpg',
    roughness: 0.6,
    labelKey: 'groupShaderAsh',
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
};

function defaultGroupShaderState() {
  return {
    preset: 'original',
    scale: 1,
    contrast: 0.65,
    seed: 3,
    roughness: null,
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

function configureWoodTexture(texture) {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = Math.max(1, renderer?.capabilities?.getMaxAnisotropy?.() || 1);
}

const groupWoodTextureLoader = new THREE.TextureLoader();
const readyWoodTextures = new Map();
for (const [id, preset] of Object.entries(GROUP_WOOD_PRESETS)) {
  if (preset.kind !== 'ready') continue;
  const texture = groupWoodTextureLoader.load(preset.file);
  texture.name = `Group wood ${id}`;
  configureWoodTexture(texture);
  readyWoodTextures.set(id, texture);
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

function createGroupWoodTexture(presetId, preset, style) {
  const scale = THREE.MathUtils.clamp(
    Number.isFinite(Number(style.scale)) ? Number(style.scale) : 1,
    0.25,
    4,
  );
  if (preset.kind === 'procedural') {
    const canvas = createProceduralWoodCanvas(preset.palette, style);
    const texture = new THREE.CanvasTexture(canvas);
    texture.name = `Group wood ${presetId}`;
    configureWoodTexture(texture);
    texture.repeat.set(scale, scale);
    texture.needsUpdate = true;
    return {
      texture,
      previewUrl: canvas.toDataURL('image/jpeg', 0.78),
    };
  }
  const source = readyWoodTextures.get(presetId);
  if (!source) return null;
  const texture = source.clone();
  texture.name = `Group wood ${presetId}`;
  configureWoodTexture(texture);
  texture.repeat.set(scale, scale);
  texture.needsUpdate = true;
  return {
    texture,
    previewUrl: preset.file,
  };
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
    // Horizontal board: grain runs along its longest side.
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

function buildGroupTextureMaterial(base, texture, presetId, roughness) {
  const material = base.clone();
  material.name = `${base.name || 'Material'} · ${presetId}`;
  material.map = texture;
  if (material.color) material.color.set(0xffffff);
  for (const key of [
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
  if ('roughness' in material) material.roughness = roughness;
  if ('metalness' in material) material.metalness = 0;
  if ('envMapIntensity' in material) material.envMapIntensity = 0.86;
  if ('vertexColors' in material) material.vertexColors = false;
  if ('transparent' in material) {
    material.transparent = false;
    material.opacity = 1;
  }
  if ('alphaTest' in material) material.alphaTest = 0;
  material.wireframe = state.wireframe;
  material.userData.groupShaderOwned = true;
  material.userData.groupShaderBase = base;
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
    const built = createGroupWoodTexture(presetId, preset, style);
    if (built) {
      group.shaderTextures = [built.texture];
      group.shaderPreviewUrl = built.previewUrl;
      const roughness = Number.isFinite(Number(style.roughness))
        ? THREE.MathUtils.clamp(Number(style.roughness), 0, 1)
        : (preset.roughness ?? 0.58);
      const cache = new Map();
      const owned = [];
      const derivedFor = (base) => {
        if (!base) return base;
        if (cache.has(base)) return cache.get(base);
        const derived = buildGroupTextureMaterial(base, built.texture, presetId, roughness);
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
          ensureGroupMeshUv(child);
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
  };
  applyGroupShader(group);
}

function setGroupShaderScale(group, value) {
  if (!group) return;
  const current = group.shader || defaultGroupShaderState();
  if (current.preset === 'original') return;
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
  if (current.preset === 'original') return;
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

function reseedGroupShader(group) {
  if (!group) return;
  const current = group.shader || defaultGroupShaderState();
  if (current.preset === 'original') return;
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
  const isProcedural = preset?.kind === 'procedural';
  const isTexture = Boolean(preset);

  if (group.shaderSelect) group.shaderSelect.value = presetId;
  if (group.shaderPreviewWrap) group.shaderPreviewWrap.hidden = !isTexture;
  if (group.shaderPreview && isTexture) {
    const url = group.shaderPreviewUrl || preset.file || '';
    if (url && group.shaderPreview.getAttribute('src') !== url) {
      group.shaderPreview.src = url;
    }
  }
  if (group.shaderPreviewName) {
    group.shaderPreviewName.textContent = preset ? t(preset.labelKey) : '';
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
  if (group.shaderRoughnessRow) group.shaderRoughnessRow.hidden = !isTexture;
  if (group.shaderRoughness) {
    group.shaderRoughness.value = String(roughness);
    group.shaderRoughness.disabled = !isTexture;
  }
  if (group.shaderRoughnessValue) {
    group.shaderRoughnessValue.textContent = isTexture ? roughness.toFixed(2) : '—';
  }
  if (group.shaderReseed) group.shaderReseed.hidden = !isProcedural;
  if (group.shaderButton) {
    group.shaderButton.textContent = t('groupShader');
    group.shaderButton.classList.toggle('is-active', isTexture);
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
  addGroup('groupShaderReadyGroup', ['oak', 'pine', 'walnut', 'ash']);
  addGroup('groupShaderProceduralGroup', ['proc-oak', 'proc-pine', 'proc-walnut', 'proc-ash']);
  select.addEventListener('change', () => setGroupShaderPreset(group, select.value));
  const textureRow = createGroupShaderRow('groupShaderTexture', select);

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

  panel.append(previewWrap, textureRow, scaleRow, contrastRow, roughnessRow, actions);

  group.shaderPanel = panel;
  group.shaderSelect = select;
  group.shaderPreviewWrap = previewWrap;
  group.shaderPreview = preview;
  group.shaderPreviewName = previewName;
  group.shaderScaleRow = scaleRow;
  group.shaderScale = scale;
  group.shaderScaleValue = scaleValue;
  group.shaderContrastRow = contrastRow;
  group.shaderContrast = contrast;
  group.shaderContrastValue = contrastValue;
  group.shaderRoughnessRow = roughnessRow;
  group.shaderRoughness = roughness;
  group.shaderRoughnessValue = roughnessValue;
  group.shaderReseed = reseed;
  group.shader = defaultGroupShaderState();
  group.shaderOpen = false;
  group.shaderMaterials = [];
  group.shaderTextures = [];
  return panel;
}
