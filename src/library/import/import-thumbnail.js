import * as THREE from '../../core/three.js';
import {
  ColladaLoader,
  MTLLoader,
  OBJLoader,
  RoomEnvironment,
  TGALoader,
} from '../../core/three.js';

const THUMBNAIL_WIDTH = 800;
const THUMBNAIL_HEIGHT = 500;
const JPEG_QUALITY = 0.85;
const ASSET_WAIT_MS = 15000;
const PLACEHOLDER_FONT = '"Manrope Variable", "Segoe UI", system-ui, sans-serif';
const IMAGE_NAME = /\.(?:png|jpe?g|webp|bmp|gif|tga|avif)$/i;
const EXTERNAL_URL = /^(?:[a-z][a-z0-9+.-]*:)?\/\//i;

let missingTextureUrl = null;

/**
 * Draws a static card image for a project: dark gradient, subtle grid, accent
 * marks and the project name. Used whenever the 3D preview is not available.
 */
export async function createPlaceholderThumbnail(projectName, { width = 800, height = 500 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));

  const context = canvas.getContext('2d');
  if (!context) throw new Error('A 2D canvas is required to draw the placeholder thumbnail.');

  drawPlaceholder(context, canvas.width, canvas.height, projectName);
  return canvasToJpeg(canvas);
}

/**
 * Renders the main model into a 640×360 JPEG with an isolated WebGL renderer.
 * Any error or timeout disposes the render session and returns the placeholder,
 * so the import never fails because of the preview.
 */
export async function createProjectThumbnail({
  files = [],
  mainModel = null,
  projectName = '',
  timeoutMs = 20000,
} = {}) {
  const label = String(projectName || mainModel?.name || '').trim() || 'Project';
  if (!mainModel) return createPlaceholderThumbnail(label);

  const limit = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 20000;
  let session = null;
  let timer = null;

  try {
    session = createRenderSession({ files: Array.from(files || []), mainModel });
    return await Promise.race([
      session.promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('The 3D thumbnail render timed out.')), limit);
      }),
    ]);
  } catch (error) {
    console.warn('Thumbnail render failed', error);
    return await createPlaceholderThumbnail(label);
  } finally {
    if (timer !== null) clearTimeout(timer);
    session?.dispose();
  }
}

function drawPlaceholder(context, width, height, projectName) {
  const label = String(projectName ?? '').trim() || 'Project';
  const unit = Math.min(width, height);

  const background = context.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, '#172030');
  background.addColorStop(0.55, '#0b0f16');
  background.addColorStop(1, '#06070a');
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  const glow = context.createRadialGradient(
    width * 0.5, height * 0.34, 0,
    width * 0.5, height * 0.34, Math.max(width, height) * 0.72,
  );
  glow.addColorStop(0, 'rgba(104, 137, 220, .2)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  const step = Math.max(8, Math.round(unit / 9));
  context.lineWidth = 1;
  context.strokeStyle = 'rgba(148, 163, 184, .08)';
  context.beginPath();
  for (let x = step; x < width; x += step) {
    context.moveTo(x + 0.5, 0);
    context.lineTo(x + 0.5, height);
  }
  for (let y = step; y < height; y += step) {
    context.moveTo(0, y + 0.5);
    context.lineTo(width, y + 0.5);
  }
  context.stroke();

  const text = fitLabel(context, label, width * 0.8, unit);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#f3f6fb';
  context.fillText(text, width / 2, height / 2);

  const barWidth = Math.round(width * 0.16);
  const barHeight = Math.max(2, Math.round(unit * 0.012));
  context.fillStyle = '#d7ff63';
  context.fillRect(
    Math.round(width / 2 - barWidth / 2),
    Math.round(height / 2 + unit * 0.12),
    barWidth,
    barHeight,
  );

  drawCornerMarks(context, width, height, unit);

  const vignette = context.createRadialGradient(
    width / 2, height / 2, Math.min(width, height) * 0.34,
    width / 2, height / 2, Math.max(width, height) * 0.78,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, .5)');
  context.fillStyle = vignette;
  context.fillRect(0, 0, width, height);
}

function fitLabel(context, label, maxWidth, unit) {
  let fontSize = Math.round(unit * 0.17);
  const minFontSize = Math.max(10, Math.round(unit * 0.06));
  const applyFont = () => {
    context.font = `600 ${fontSize}px ${PLACEHOLDER_FONT}`;
  };

  applyFont();
  while (fontSize > minFontSize && context.measureText(label).width > maxWidth) {
    fontSize -= 1;
    applyFont();
  }
  if (context.measureText(label).width <= maxWidth) return label;

  let text = label;
  while (text.length > 1 && context.measureText(`${text}…`).width > maxWidth) {
    text = text.slice(0, -1);
  }
  return `${text}…`;
}

function drawCornerMarks(context, width, height, unit) {
  const inset = Math.round(unit * 0.06);
  const length = Math.round(unit * 0.08);
  const left = inset;
  const right = width - inset;
  const top = inset;
  const bottom = height - inset;

  context.strokeStyle = 'rgba(215, 255, 99, .55)';
  context.lineWidth = Math.max(1, Math.round(unit * 0.006));
  context.beginPath();
  context.moveTo(left, top + length);
  context.lineTo(left, top);
  context.lineTo(left + length, top);
  context.moveTo(right - length, top);
  context.lineTo(right, top);
  context.lineTo(right, top + length);
  context.moveTo(right, bottom - length);
  context.lineTo(right, bottom);
  context.lineTo(right - length, bottom);
  context.moveTo(left + length, bottom);
  context.lineTo(left, bottom);
  context.lineTo(left, bottom - length);
  context.stroke();
}

function canvasToJpeg(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The thumbnail canvas could not be encoded as JPEG.'));
    }, 'image/jpeg', JPEG_QUALITY);
  });
}

/**
 * Recreates the viewer's dark radial backdrop behind the transparent model
 * render, including the blue and green ambient glows from the page CSS.
 */
function createStudioBackground(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('A 2D canvas is required to draw the thumbnail background.');

  context.save();
  context.translate(width * 0.5, height * 0.34);
  context.scale(width * (1200 / 1280), height * (820 / 800));
  const backdrop = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  backdrop.addColorStop(0, '#29323e');
  backdrop.addColorStop(0.5, '#19212c');
  backdrop.addColorStop(1, '#080b10');
  context.fillStyle = backdrop;
  context.fillRect(-10, -10, 20, 20);
  context.restore();

  drawRadialGlow(context, width * 0.5, height * 0.52, width * 0.42, height * 0.32, [
    [0, 'rgba(176, 196, 224, .08)'],
    [1, 'rgba(176, 196, 224, 0)'],
  ]);
  drawRadialGlow(context, width * 0.57, height * 0.26, width * 0.35, height * 0.27, [
    [0, 'rgba(96, 132, 205, .08)'],
    [1, 'rgba(96, 132, 205, 0)'],
  ]);
  drawRadialGlow(context, width * 0.34, height * 0.34, width * 0.3, height * 0.22, [
    [0, 'rgba(190, 230, 120, .04)'],
    [1, 'rgba(190, 230, 120, 0)'],
  ]);

  const vignette = context.createRadialGradient(
    width / 2, height * 0.48, Math.min(width, height) * 0.2,
    width / 2, height * 0.48, Math.max(width, height) * 0.8,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, .2)');
  context.fillStyle = vignette;
  context.fillRect(0, 0, width, height);

  return canvas;
}

function drawRadialGlow(context, x, y, radiusX, radiusY, stops) {
  context.save();
  context.translate(x, y);
  context.scale(radiusX, radiusY);
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  context.fillStyle = gradient;
  context.fillRect(-10, -10, 20, 20);
  context.restore();
}

function baseName(path) {
  const parts = String(path ?? '').split(/[\\/]/);
  return parts[parts.length - 1] || '';
}

/**
 * Minimal copy of the viewer asset manager: model references are resolved by
 * file basename through blob URLs, so nothing is fetched from the network.
 */
function createAssetManager(files, session) {
  const filesByName = new Map();
  for (const file of files) {
    const key = baseName(file?.name || file?.webkitRelativePath || '').toLowerCase();
    if (key && !filesByName.has(key)) filesByName.set(key, file);
  }

  const manager = new THREE.LoadingManager();
  manager.addHandler(/\.tga$/i, new TGALoader(manager));

  manager.setURLModifier((url) => {
    if (!url || url.startsWith('blob:') || url.startsWith('data:')) return url;
    if (session.closed) return missingTexture();
    if (EXTERNAL_URL.test(url)) return missingTexture();

    let decoded = url;
    try {
      decoded = decodeURIComponent(url);
    } catch {
      // Keep the raw value when it is not valid percent-encoding.
    }

    const path = decoded.split(/[?#]/)[0];
    const name = baseName(path).toLowerCase();
    const file = filesByName.get(name);
    if (!file) return IMAGE_NAME.test(name) ? missingTexture() : url;

    let objectUrl = session.blobUrls.get(file);
    if (!objectUrl) {
      objectUrl = URL.createObjectURL(file);
      session.blobUrls.set(file, objectUrl);
      session.objectUrls.push(objectUrl);
    }
    return objectUrl;
  });

  manager.onError = () => {};
  return manager;
}

function missingTexture() {
  if (missingTextureUrl) return missingTextureUrl;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#7c8189';
    context.fillRect(0, 0, 2, 2);
  }
  missingTextureUrl = canvas.toDataURL('image/png');
  return missingTextureUrl;
}

function trackPendingLoads(manager) {
  let pending = 0;
  const start = manager.itemStart.bind(manager);
  const end = manager.itemEnd.bind(manager);
  const fail = manager.itemError.bind(manager);

  manager.itemStart = (url) => {
    pending += 1;
    start(url);
  };
  manager.itemEnd = (url) => {
    pending = Math.max(0, pending - 1);
    end(url);
  };
  // Loaders report a failed load with itemError followed by itemEnd, so only
  // itemEnd may decrement; otherwise one broken texture would end the wait
  // while other textures are still loading.
  manager.itemError = (url) => {
    fail(url);
  };

  return () => pending;
}

async function waitForPendingLoads(getPending, throwIfClosed) {
  const deadline = performance.now() + ASSET_WAIT_MS;
  while (getPending() > 0) {
    throwIfClosed();
    if (performance.now() > deadline) {
      throw new Error('The model textures did not finish loading.');
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

function createRenderSession({ files, mainModel }) {
  const session = {
    objectUrls: [],
    blobUrls: new Map(),
    closed: false,
    manager: null,
    pending: null,
    renderer: null,
    renderTarget: null,
    room: null,
    pmrem: null,
    root: null,
  };
  session.manager = createAssetManager(files, session);
  session.pending = trackPendingLoads(session.manager);

  const throwIfClosed = () => {
    if (session.closed) throw new Error('The 3D thumbnail render was disposed.');
  };

  const promise = (async () => {
    const object = await loadModelObject({ mainModel, files, manager: session.manager });
    throwIfClosed();
    await waitForPendingLoads(session.pending, throwIfClosed);
    throwIfClosed();

    session.root = object;
    prepareObject(object);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      alpha: true,
    });
    session.renderer = renderer;
    renderer.setPixelRatio(1);
    renderer.setSize(THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const renderTarget = pmrem.fromScene(room, 0.04);
    session.pmrem = pmrem;
    session.room = room;
    session.renderTarget = renderTarget;
    scene.environment = renderTarget.texture;
    scene.environmentIntensity = 0.45;

    const { camera, radius } = frameObject(object);

    const keyTarget = new THREE.Object3D();
    keyTarget.position.set(0, 0, 0);
    scene.add(keyTarget);

    scene.add(new THREE.HemisphereLight(0xaec6ff, 0x090a0d, 0.4));

    const keyLight = new THREE.DirectionalLight(0xfff2e2, 2.0);
    keyLight.target = keyTarget;
    keyLight.position.set(-radius * 1.8, radius * 2.1, radius * 1.9);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x7fa8ff, 0.9);
    fillLight.position.set(radius * 3.1, radius * 1.4, radius * 2.1);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xbfe3ff, 1.5);
    rimLight.position.set(-radius * 2.8, radius * 2.1, -radius * 3.3);
    scene.add(rimLight);

    scene.add(object);
    renderer.render(scene, camera);
    throwIfClosed();

    const canvas = createStudioBackground(THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('A 2D canvas is required to compose the thumbnail.');
    context.drawImage(renderer.domElement, 0, 0);

    return await canvasToJpeg(canvas);
  })();

  const dispose = () => {
    if (session.closed) return;
    session.closed = true;

    if (session.root) {
      disposeObject(session.root);
      session.root = null;
    }
    session.renderTarget?.dispose();
    session.renderTarget = null;
    session.room?.dispose?.();
    session.room = null;
    session.pmrem?.dispose();
    session.pmrem = null;

    if (session.renderer) {
      session.renderer.dispose();
      session.renderer.forceContextLoss?.();
      session.renderer = null;
    }

    for (const url of session.objectUrls.splice(0)) URL.revokeObjectURL(url);
    session.blobUrls.clear();
  };

  return { promise, dispose };
}

async function loadModelObject({ mainModel, files, manager }) {
  const name = String(mainModel?.name || mainModel?.webkitRelativePath || '');
  const text = await readText(mainModel);

  if (/\.dae$/i.test(name) || /<COLLADA/i.test(text.slice(0, 512))) {
    const collada = new ColladaLoader(manager).parse(text, '');
    if (!collada?.scene) throw new Error('The DAE file has no scene.');

    const group = new THREE.Group();
    group.add(collada.scene);
    return group;
  }

  if (/\.obj$/i.test(name) || /^\s*(?:mtllib|usemtl|o|v|f)\s/mi.test(text.slice(0, 4096))) {
    const loader = new OBJLoader(manager);
    const materials = await loadMtlMaterials({ objText: text, files, manager });
    if (materials) loader.setMaterials(materials);
    return loader.parse(text);
  }

  throw new Error('Only .dae and .obj models can be rendered.');
}

async function loadMtlMaterials({ objText, files, manager }) {
  const mtlFiles = files.filter((file) => /\.mtl$/i.test(String(file?.name || '')));
  if (!mtlFiles.length) return null;

  const reference = objText.slice(0, 65536).match(/^\s*mtllib\s+(.+?)\s*$/mi);
  const wanted = reference ? baseName(reference[1].trim()).toLowerCase() : '';
  const mtlFile = mtlFiles.find((file) => String(file.name).toLowerCase() === wanted) || mtlFiles[0];

  try {
    const creator = new MTLLoader(manager).parse(await readText(mtlFile), '');
    creator.preload();
    return creator;
  } catch {
    return null;
  }
}

function readText(file) {
  if (typeof file?.text === 'function') return file.text();
  return new Response(file).text();
}

function prepareObject(root) {
  const converted = new Map();

  root.traverse((child) => {
    if (!child.isMesh) return;

    const geometry = child.geometry;
    if (geometry && !geometry.attributes.normal) geometry.computeVertexNormals();

    const isArray = Array.isArray(child.material);
    const materials = isArray ? child.material : [child.material];
    const prepared = materials.map((material) => convertMaterial(material, converted));
    child.material = isArray ? prepared : prepared[0];
  });
}

/**
 * Loader materials are Phong based; the preview uses the same PBR conversion as
 * the viewer so the environment light and the shadows stay consistent.
 */
function convertMaterial(material, converted) {
  if (converted.has(material)) return converted.get(material);

  let result = material;
  if (!material) {
    result = new THREE.MeshStandardMaterial({
      name: 'Thumbnail fallback',
      color: new THREE.Color('#b4b9c5'),
      roughness: 0.5,
      metalness: 0.03,
      side: THREE.DoubleSide,
    });
  } else if (material.isMeshPhongMaterial) {
    result = new THREE.MeshStandardMaterial({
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
      roughness: roughnessFromShininess(material.shininess),
      metalness: 0,
      vertexColors: material.vertexColors,
      envMapIntensity: 0.75,
    });

    for (const key of ['map', 'emissiveMap']) {
      const texture = result[key];
      if (texture) texture.colorSpace = THREE.SRGBColorSpace;
    }

    material.specularMap?.dispose();
    material.dispose();
  } else {
    material.side = THREE.DoubleSide;
    if (material.isMeshStandardMaterial) material.envMapIntensity = 0.85;
  }

  converted.set(material, result);
  return result;
}

function roughnessFromShininess(shininess = 30) {
  return THREE.MathUtils.clamp(Math.sqrt(2 / (Math.max(1, shininess) + 2)), 0.28, 0.96);
}

function frameObject(object) {
  object.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(object);
  if (bounds.isEmpty()) throw new Error('The model has no geometry to render.');

  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const radius = Math.max(size.length() / 2, 1e-4);

  object.position.sub(center);
  object.updateMatrixWorld(true);

  const camera = new THREE.PerspectiveCamera(32, THUMBNAIL_WIDTH / THUMBNAIL_HEIGHT, 0.1, 100);
  const halfVertical = THREE.MathUtils.degToRad(camera.fov) / 2;
  const tanVertical = Math.tan(halfVertical);
  const tanHorizontal = tanVertical * camera.aspect;

  const direction = size.x >= size.z
    ? new THREE.Vector3(0.55, 0.62, 1).normalize()
    : new THREE.Vector3(1, 0.62, 0.55).normalize();
  const forward = direction.clone().negate();
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
  const cameraUp = new THREE.Vector3().crossVectors(right, forward).normalize();

  const halfX = Math.max(size.x / 2, 1e-6);
  const halfY = Math.max(size.y / 2, 1e-6);
  const halfZ = Math.max(size.z / 2, 1e-6);
  const corner = new THREE.Vector3();
  const corners = [];
  let distance = 0;

  for (const x of [-halfX, halfX]) {
    for (const y of [-halfY, halfY]) {
      for (const z of [-halfZ, halfZ]) {
        corner.set(x, y, z);
        corners.push(corner.clone());
        const required = corner.dot(direction) + Math.max(
          Math.abs(corner.dot(right)) / tanHorizontal,
          Math.abs(corner.dot(cameraUp)) / tanVertical,
        );
        if (required > distance) distance = required;
      }
    }
  }

  distance = Math.max(distance, radius * 0.1) * 1.06;
  camera.near = Math.max(distance * 0.01, 1e-6);
  camera.far = distance + radius * 2;
  camera.position.copy(direction).multiplyScalar(distance);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();

  // Tighten the frame in screen space: the bounding-box fit is conservative for
  // long, thin buildings and leaves too much empty backdrop.
  const targetExtent = 0.88;
  for (let pass = 0; pass < 3; pass += 1) {
    camera.updateMatrixWorld();
    let extent = 0;
    for (const point of corners) {
      const projected = point.clone().project(camera);
      extent = Math.max(extent, Math.abs(projected.x), Math.abs(projected.y));
    }
    if (!Number.isFinite(extent) || extent <= 0) break;

    const factor = extent / targetExtent;
    if (Math.abs(factor - 1) < 0.03) break;

    camera.position.multiplyScalar(factor);
    const nextDistance = camera.position.length();
    camera.near = Math.max(nextDistance * 0.01, 1e-6);
    camera.far = nextDistance + radius * 2;
    camera.updateProjectionMatrix();
  }

  return { camera, radius };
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
    for (const key of Object.keys(material)) {
      const value = material[key];
      if (value && value.isTexture) textures.add(value);
    }
    material.dispose();
  }
  for (const texture of textures) texture.dispose();

  root.removeFromParent();
}
