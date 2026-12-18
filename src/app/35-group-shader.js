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
  concrete: {
    kind: 'pbr',
    maps: {
      diffuse: 'assets/textures/pbr/concrete/diffuse.jpg?v=2',
      normal: 'assets/textures/pbr/concrete/normal.jpg?v=2',
      roughness: 'assets/textures/pbr/concrete/roughness.jpg?v=2',
    },
    roughness: 0.92,
    labelKey: 'groupShaderConcrete',
  },
  paving: {
    kind: 'pbr',
    maps: {
      diffuse: 'assets/textures/pbr/paving/diffuse.jpg?v=2',
      normal: 'assets/textures/pbr/paving/normal.jpg?v=2',
      roughness: 'assets/textures/pbr/paving/roughness.jpg?v=2',
    },
    roughness: 0.88,
    labelKey: 'groupShaderPaving',
  },
  curb: {
    kind: 'pbr',
    maps: {
      diffuse: 'assets/textures/pbr/curb/diffuse.jpg',
      normal: 'assets/textures/pbr/curb/normal.jpg',
      roughness: 'assets/textures/pbr/curb/roughness.jpg',
    },
    roughness: 0.85,
    labelKey: 'groupShaderCurb',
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
  addGroup('groupShaderReadyGroup', [
    'oak', 'pine', 'dark', 'weathered', 'concrete', 'paving', 'curb',
  ]);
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
