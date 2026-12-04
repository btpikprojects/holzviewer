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

