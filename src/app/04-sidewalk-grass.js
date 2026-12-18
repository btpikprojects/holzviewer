/* ---------- procedural sidewalks and walk-mode grass scatter ---------- */

const SIDEWALK_TILE_METERS = 2.0;
const SIDEWALK_CURB_TILE_METERS = 1.2;
const SIDEWALK_TOP_LIFT = 0.03;
const SIDEWALK_THICKNESS = 0.06;
const SIDEWALK_MIN_WIDTH = 0.2;
const SIDEWALK_MAX_WIDTH = 100;

const sidewalkTextureLoader = new THREE.TextureLoader();
const sidewalkTextureCache = new Map();

function loadSidewalkMap(path, colorSpace = THREE.NoColorSpace) {
  if (sidewalkTextureCache.has(path)) return sidewalkTextureCache.get(path);
  const texture = sidewalkTextureLoader.load(path);
  texture.colorSpace = colorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = Math.max(1, renderer?.capabilities?.getMaxAnisotropy?.() || 1);
  sidewalkTextureCache.set(path, texture);
  return texture;
}

const sidewalkMaterials = {
  top: new THREE.MeshStandardMaterial({
    name: 'Procedural sidewalk top',
    map: loadSidewalkMap('assets/textures/pbr/paving/diffuse.jpg?v=2', THREE.SRGBColorSpace),
    normalMap: loadSidewalkMap('assets/textures/pbr/paving/normal.jpg?v=2'),
    roughnessMap: loadSidewalkMap('assets/textures/pbr/paving/roughness.jpg?v=2'),
    normalScale: new THREE.Vector2(0.9, 0.9),
    color: 0xffffff,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.5,
    side: THREE.DoubleSide,
  }),
  side: new THREE.MeshStandardMaterial({
    name: 'Procedural sidewalk curb',
    map: loadSidewalkMap('assets/textures/pbr/curb/diffuse.jpg', THREE.SRGBColorSpace),
    normalMap: loadSidewalkMap('assets/textures/pbr/curb/normal.jpg'),
    roughnessMap: loadSidewalkMap('assets/textures/pbr/curb/roughness.jpg'),
    color: 0xffffff,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.4,
    side: THREE.DoubleSide,
  }),
};

const sidewalkGroup = new THREE.Group();
sidewalkGroup.name = 'Procedural sidewalks';
scene.add(sidewalkGroup);

const sidewalkPreviewGroup = new THREE.Group();
sidewalkPreviewGroup.name = 'Sidewalk placement preview';
sidewalkPreviewGroup.renderOrder = 4;
scene.add(sidewalkPreviewGroup);

const sidewalkSpecs = [];
let sidewalkVersion = 0;
let sidewalkPlacement = null;
let sidewalkPreviewMesh = null;
let sidewalkPreviewOutline = null;
let sidewalkPreviewMarkerA = null;
let sidewalkPreviewMarkerB = null;

const sidewalkMarkerGeometry = new THREE.SphereGeometry(0.055, 14, 10);
const sidewalkMarkerMaterial = new THREE.MeshBasicMaterial({
  color: 0xd7ff63,
  depthTest: false,
  depthWrite: false,
  transparent: true,
  opacity: 0.96,
  toneMapped: false,
});

function ensureSidewalkMarkers() {
  if (sidewalkPreviewMarkerA) return;
  sidewalkPreviewMarkerA = new THREE.Mesh(sidewalkMarkerGeometry, sidewalkMarkerMaterial);
  sidewalkPreviewMarkerB = new THREE.Mesh(sidewalkMarkerGeometry, sidewalkMarkerMaterial);
  for (const marker of [sidewalkPreviewMarkerA, sidewalkPreviewMarkerB]) {
    marker.visible = false;
    marker.renderOrder = 1006;
    sidewalkPreviewGroup.add(marker);
  }
}

const sidewalkOutlineMaterial = new THREE.LineBasicMaterial({
  color: 0xd7ff63,
  depthTest: false,
  depthWrite: false,
  transparent: true,
  opacity: 0.92,
  toneMapped: false,
});

function disposeSidewalkObject(object) {
  if (!object) return;
  object.removeFromParent();
  object.traverse?.((child) => {
    child.geometry?.dispose?.();
  });
}

function avoidZero(value) {
  return Math.abs(value) < 1e-6 ? 0 : value;
}

function normalizeSidewalkSpec(spec) {
  const a = spec?.a?.isVector3 ? spec.a.clone() : new THREE.Vector3().fromArray(spec?.a || []);
  const b = spec?.b?.isVector3 ? spec.b.clone() : new THREE.Vector3().fromArray(spec?.b || []);
  let nx = spec?.normal?.isVector3 ? spec.normal.x : Number(spec?.normal?.[0]);
  let nz = spec?.normal?.isVector3 ? spec.normal.z : Number(spec?.normal?.[2]);
  if (!Number.isFinite(nx) || !Number.isFinite(nz) || Math.hypot(nx, nz) < 1e-6) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    nx = -dz / len;
    nz = dx / len;
  }
  const normalLength = Math.hypot(nx, nz) || 1;
  const width = Number(spec?.width);
  if (!Number.isFinite(width) || width < 0.05) return null;
  return {
    a,
    b,
    width: Math.min(SIDEWALK_MAX_WIDTH, width),
    normal: new THREE.Vector3(nx / normalLength, 0, nz / normalLength),
  };
}

function sidewalkTopCorners(spec) {
  const { a, b, normal, width } = spec;
  const ax = b.x - a.x;
  const az = b.z - a.z;
  const length = Math.hypot(ax, az);
  if (!(length > 1e-4)) return null;
  const ux = ax / length;
  const uz = az / length;
  const nx = avoidZero(normal.x);
  const nz = avoidZero(normal.z);
  const topA = new THREE.Vector3(a.x, a.y + SIDEWALK_TOP_LIFT, a.z);
  const topB = new THREE.Vector3(b.x, b.y + SIDEWALK_TOP_LIFT, b.z);
  const topC = new THREE.Vector3(
    b.x + nx * width,
    b.y + SIDEWALK_TOP_LIFT,
    b.z + nz * width,
  );
  const topD = new THREE.Vector3(
    a.x + nx * width,
    a.y + SIDEWALK_TOP_LIFT,
    a.z + nz * width,
  );
  return {
    length, ux, uz, nx, nz, topA, topB, topC, topD,
  };
}

function buildSidewalkGeometry(spec) {
  const frame = sidewalkTopCorners(spec);
  if (!frame) return null;
  const {
    length, ux, uz, nx, nz, topA, topB, topC, topD,
  } = frame;
  const { a, b, width } = spec;
  const bottomA = new THREE.Vector3(a.x, a.y + SIDEWALK_TOP_LIFT - SIDEWALK_THICKNESS, a.z);
  const bottomB = new THREE.Vector3(b.x, b.y + SIDEWALK_TOP_LIFT - SIDEWALK_THICKNESS, b.z);
  const bottomC = new THREE.Vector3(
    b.x + nx * width,
    b.y + SIDEWALK_TOP_LIFT - SIDEWALK_THICKNESS,
    b.z + nz * width,
  );
  const bottomD = new THREE.Vector3(
    a.x + nx * width,
    a.y + SIDEWALK_TOP_LIFT - SIDEWALK_THICKNESS,
    a.z + nz * width,
  );

  const positions = [];
  const uvs = [];
  const pushVertex = (point, u, v) => {
    positions.push(point.x, point.y, point.z);
    uvs.push(u, v);
  };
  const pushQuad = (p0, p1, p2, p3, uv0, uv1, uv2, uv3) => {
    pushVertex(p0, uv0[0], uv0[1]);
    pushVertex(p1, uv1[0], uv1[1]);
    pushVertex(p2, uv2[0], uv2[1]);
    pushVertex(p0, uv0[0], uv0[1]);
    pushVertex(p2, uv2[0], uv2[1]);
    pushVertex(p3, uv3[0], uv3[1]);
  };

  const uLength = length / SIDEWALK_TILE_METERS;
  const vWidth = width / SIDEWALK_TILE_METERS;
  const upward = (uz * nx - ux * nz) >= 0;
  if (upward) {
    pushQuad(
      topA, topB, topC, topD,
      [0, 0], [uLength, 0], [uLength, vWidth], [0, vWidth],
    );
  } else {
    pushQuad(
      topA, topD, topC, topB,
      [0, 0], [0, vWidth], [uLength, vWidth], [uLength, 0],
    );
  }
  const topVertexCount = 6;

  const sideU = length / SIDEWALK_CURB_TILE_METERS;
  const sideV = SIDEWALK_THICKNESS / SIDEWALK_CURB_TILE_METERS;
  const sideW = width / SIDEWALK_CURB_TILE_METERS;
  pushQuad(bottomA, topA, topB, bottomB, [0, 0], [0, sideV], [sideU, sideV], [sideU, 0]);
  pushQuad(bottomB, topB, topC, bottomC, [0, 0], [0, sideV], [sideW, sideV], [sideW, 0]);
  pushQuad(bottomC, topC, topD, bottomD, [0, 0], [0, sideV], [sideU, sideV], [sideU, 0]);
  pushQuad(bottomD, topD, topA, bottomA, [0, 0], [0, sideV], [sideW, sideV], [sideW, 0]);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.addGroup(0, topVertexCount, 0);
  geometry.addGroup(topVertexCount, positions.length / 3 - topVertexCount, 1);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function buildSidewalkMesh(spec) {
  const geometry = buildSidewalkGeometry(spec);
  if (!geometry) return null;
  const mesh = new THREE.Mesh(geometry, [sidewalkMaterials.top, sidewalkMaterials.side]);
  mesh.name = 'Procedural sidewalk';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.userData.sidewalk = true;
  return mesh;
}

function clearSidewalkPreviewObject() {
  if (sidewalkPreviewMesh) {
    disposeSidewalkObject(sidewalkPreviewMesh);
    sidewalkPreviewMesh = null;
  }
  if (sidewalkPreviewOutline) {
    disposeSidewalkObject(sidewalkPreviewOutline);
    sidewalkPreviewOutline = null;
  }
}

function clearSidewalkPreview() {
  clearSidewalkPreviewObject();
  if (sidewalkPreviewMarkerA) sidewalkPreviewMarkerA.visible = false;
  if (sidewalkPreviewMarkerB) sidewalkPreviewMarkerB.visible = false;
}

function updateSidewalkPreviewOutline(points) {
  if (sidewalkPreviewOutline) {
    disposeSidewalkObject(sidewalkPreviewOutline);
    sidewalkPreviewOutline = null;
  }
  if (!points || points.length < 2) return;
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  sidewalkPreviewOutline = new THREE.Line(geometry, sidewalkOutlineMaterial);
  sidewalkPreviewOutline.frustumCulled = false;
  sidewalkPreviewOutline.renderOrder = 1005;
  sidewalkPreviewGroup.add(sidewalkPreviewOutline);
}

function updateSidewalkPreviewMesh(spec) {
  clearSidewalkPreviewObject();
  if (!spec) return;
  const mesh = buildSidewalkMesh(spec);
  if (!mesh) return;
  mesh.renderOrder = 2;
  sidewalkPreviewGroup.add(mesh);
  sidewalkPreviewMesh = mesh;
  const frame = sidewalkTopCorners(spec);
  if (frame) {
    updateSidewalkPreviewOutline([
      frame.topA.clone().add(new THREE.Vector3(0, 0.006, 0)),
      frame.topB.clone().add(new THREE.Vector3(0, 0.006, 0)),
      frame.topC.clone().add(new THREE.Vector3(0, 0.006, 0)),
      frame.topD.clone().add(new THREE.Vector3(0, 0.006, 0)),
      frame.topA.clone().add(new THREE.Vector3(0, 0.006, 0)),
    ]);
  }
}

function updateSidewalkMarkers(pointA, pointB) {
  ensureSidewalkMarkers();
  if (pointA) {
    sidewalkPreviewMarkerA.position.copy(pointA);
    sidewalkPreviewMarkerA.position.y += 0.06;
    sidewalkPreviewMarkerA.visible = true;
  } else {
    sidewalkPreviewMarkerA.visible = false;
  }
  if (pointB) {
    sidewalkPreviewMarkerB.position.copy(pointB);
    sidewalkPreviewMarkerB.position.y += 0.06;
    sidewalkPreviewMarkerB.visible = true;
  } else {
    sidewalkPreviewMarkerB.visible = false;
  }
}

function rebuildSidewalkGroup() {
  while (sidewalkGroup.children.length) {
    disposeSidewalkObject(sidewalkGroup.children[0]);
  }
  for (const spec of sidewalkSpecs) {
    const mesh = buildSidewalkMesh(spec);
    if (mesh) sidewalkGroup.add(mesh);
  }
  sidewalkVersion += 1;
  if (typeof updateWalkGrass === 'function') updateWalkGrass(true);
}

function addSidewalkSpec(rawSpec) {
  const spec = normalizeSidewalkSpec(rawSpec);
  if (!spec) return false;
  sidewalkSpecs.push(spec);
  const mesh = buildSidewalkMesh(spec);
  if (mesh) sidewalkGroup.add(mesh);
  sidewalkVersion += 1;
  if (typeof updateWalkGrass === 'function') updateWalkGrass(true);
  return true;
}

function captureSidewalksForPayload() {
  return sidewalkSpecs.map((spec) => ({
    a: spec.a.toArray(),
    b: spec.b.toArray(),
    width: spec.width,
    normal: [spec.normal.x, 0, spec.normal.z],
  }));
}

function restoreSidewalksFromPayload(list) {
  while (sidewalkGroup.children.length) {
    disposeSidewalkObject(sidewalkGroup.children[0]);
  }
  sidewalkSpecs.length = 0;
  for (const item of Array.isArray(list) ? list : []) {
    const spec = normalizeSidewalkSpec(item);
    if (spec) sidewalkSpecs.push(spec);
  }
  rebuildSidewalkGroup();
  return sidewalkSpecs.length;
}

function resetSidewalksForModel() {
  if (state.sidewalkMode) exitSidewalkMode();
  clearSidewalkPreview();
  while (sidewalkGroup.children.length) {
    disposeSidewalkObject(sidewalkGroup.children[0]);
  }
  sidewalkSpecs.length = 0;
  sidewalkVersion += 1;
}

function sidewalkBlockedBy(blockers, x, z, margin = 0.05) {
  for (const spec of blockers) {
    const dx = x - spec.ax;
    const dz = z - spec.az;
    const along = dx * spec.ux + dz * spec.uz;
    const across = dx * spec.nx + dz * spec.nz;
    if (along >= -margin && along <= spec.length + margin
      && across >= -margin && across <= spec.width + margin) {
      return true;
    }
  }
  return false;
}

const sidewalkRaycaster = new THREE.Raycaster();

function pickSidewalkPoint(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;
  sidewalkRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const ray = sidewalkRaycaster.ray;
  const groundY = Number.isFinite(Number(state.groundY)) ? Number(state.groundY) : 0;

  let point = null;
  const targets = typeof elementPickTargets === 'function' ? elementPickTargets() : [];
  if (targets.length) {
    const hits = sidewalkRaycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      if (!hit.point) continue;
      if (hit.point.y < groundY - 0.5 || hit.point.y > groundY + 0.9) continue;
      point = hit.point.clone();
      break;
    }
  }
  if (!point && Math.abs(ray.direction.y) > 1e-6) {
    const t = (groundY - ray.origin.y) / ray.direction.y;
    if (t >= 0 && t < 5000) {
      point = ray.origin.clone().addScaledVector(ray.direction, t);
    }
  }
  if (!point) return null;
  if (!Number.isFinite(point.x) || !Number.isFinite(point.z)) return null;
  return point;
}

function updateSidewalkHud() {
  if (!dom.sidewalkHud || !state.sidewalkMode) return;
  const place = sidewalkPlacement;
  let text = t('sidewalkFirst');
  let meta = t('sidewalkMetaFirst');
  if (place?.stage === 'second') {
    text = t('sidewalkSecond');
    meta = t('sidewalkMetaSecond');
  } else if (place?.stage === 'width') {
    text = t('sidewalkWidth');
    meta = t('sidewalkMetaWidth', { w: (place.width || 0).toFixed(2) });
  }
  dom.sidewalkHudText.textContent = text;
  dom.sidewalkHudMeta.textContent = meta;
}

function enterSidewalkMode() {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }
  if (state.sidewalkMode) {
    exitSidewalkMode();
    return;
  }
  if (state.walkMode) exitWalkMode();
  if (state.facadeMode) exitFacadeMode();
  if (state.rulerMode) exitRulerMode();
  if (state.cameraPlacement) cancelCameraPlacement();
  if (state.hideMode) setHideMode(false, false);
  clearSelection();
  if (typeof clearFacadeSelection === 'function') clearFacadeSelection();
  if (state.panelOpen) setPanelOpen(false, false);
  state.autoRotate = false;
  controls.enabled = false;
  controls.autoRotate = false;
  state.sidewalkMode = true;
  state.sidewalkStage = 'first';
  sidewalkPlacement = {
    stage: 'first',
    a: null,
    b: null,
    width: 0,
    side: 1,
    normal: new THREE.Vector3(0, 0, 1),
    hover: null,
  };
  clearSidewalkPreview();
  document.body.classList.add('sidewalk-mode');
  dom.canvas.style.cursor = 'crosshair';
  dom.sidewalkHud.setAttribute('aria-hidden', 'false');
  syncToolbar();
  updateSidewalkHud();
}

function exitSidewalkMode() {
  if (!state.sidewalkMode) return;
  state.sidewalkMode = false;
  state.sidewalkStage = 'first';
  sidewalkPlacement = null;
  clearSidewalkPreview();
  controls.enabled = true;
  document.body.classList.remove('sidewalk-mode');
  dom.canvas.style.cursor = '';
  dom.sidewalkHud.setAttribute('aria-hidden', 'true');
  syncToolbar();
}

function cancelSidewalkPlacement() {
  if (!state.sidewalkMode) return;
  if (sidewalkPlacement && sidewalkPlacement.stage !== 'first') {
    sidewalkPlacement = {
      stage: 'first',
      a: null,
      b: null,
      width: 0,
      side: 1,
      normal: new THREE.Vector3(0, 0, 1),
      hover: null,
    };
    state.sidewalkStage = 'first';
    clearSidewalkPreview();
    updateSidewalkHud();
    return;
  }
  exitSidewalkMode();
}

function toggleSidewalkMode() {
  if (state.sidewalkMode) exitSidewalkMode();
  else enterSidewalkMode();
}

function applySidewalkWidthPoint(place, point) {
  if (!place || !place.a || !place.b) return;
  const ax = place.b.x - place.a.x;
  const az = place.b.z - place.a.z;
  const length = Math.hypot(ax, az);
  if (!(length > 1e-4)) return;
  const ux = ax / length;
  const uz = az / length;
  const n0x = -uz;
  const n0z = ux;
  const offset = (point.x - place.a.x) * n0x + (point.z - place.a.z) * n0z;
  if (Math.abs(offset) > 0.02) place.side = offset >= 0 ? 1 : -1;
  const side = place.side || 1;
  const normal = new THREE.Vector3(n0x * side, 0, n0z * side);
  const width = Math.min(SIDEWALK_MAX_WIDTH, Math.abs(offset));
  place.width = width;
  place.normal.copy(normal);
  updateSidewalkMarkers(place.a, place.b);
  if (width >= 0.03) {
    updateSidewalkPreviewMesh({
      a: place.a,
      b: place.b,
      width: Math.max(width, SIDEWALK_MIN_WIDTH),
      normal,
    });
  } else {
    clearSidewalkPreviewObject();
  }
  updateSidewalkHud();
}

function updateSidewalkPointer(clientX, clientY) {
  if (!state.sidewalkMode || !sidewalkPlacement) return;
  const point = pickSidewalkPoint(clientX, clientY);
  const place = sidewalkPlacement;
  if (!point) return;
  place.hover = point;
  if (place.stage === 'first') {
    updateSidewalkMarkers(point, null);
    clearSidewalkPreviewObject();
    return;
  }
  if (place.stage === 'second') {
    updateSidewalkMarkers(place.a, point);
    clearSidewalkPreviewObject();
    updateSidewalkPreviewOutline([
      place.a.clone().add(new THREE.Vector3(0, 0.06, 0)),
      point.clone().add(new THREE.Vector3(0, 0.06, 0)),
    ]);
    return;
  }
  if (place.stage === 'width' && place.a && place.b) {
    applySidewalkWidthPoint(place, point);
  }
}

function handleSidewalkClick(clientX, clientY) {
  if (!state.sidewalkMode || !sidewalkPlacement) return;
  const point = pickSidewalkPoint(clientX, clientY);
  if (!point) return;
  const place = sidewalkPlacement;
  if (place.stage === 'first') {
    place.a = point.clone();
    place.stage = 'second';
    state.sidewalkStage = 'second';
    updateSidewalkMarkers(place.a, null);
    clearSidewalkPreviewObject();
    updateSidewalkHud();
    return;
  }
  if (place.stage === 'second') {
    const dx = point.x - place.a.x;
    const dz = point.z - place.a.z;
    if (Math.hypot(dx, dz) < 0.2) {
      toast(t('sidewalkTooShort'), 'warn', 2600);
      return;
    }
    place.b = point.clone();
    place.stage = 'width';
    place.width = 0;
    state.sidewalkStage = 'width';
    updateSidewalkMarkers(place.a, place.b);
    clearSidewalkPreviewObject();
    updateSidewalkHud();
    return;
  }
  if (place.stage === 'width') {
    applySidewalkWidthPoint(place, point);
    if (!place.a || !place.b || place.width < SIDEWALK_MIN_WIDTH) {
      toast(t('sidewalkTooNarrow'), 'warn', 2600);
      return;
    }
    const added = addSidewalkSpec({
      a: place.a,
      b: place.b,
      width: place.width,
      normal: place.normal,
    });
    if (!added) return;
    toast(t('sidewalkPlaced', { w: place.width.toFixed(2) }), 'info', 2600);
    sidewalkPlacement = {
      stage: 'first',
      a: null,
      b: null,
      width: 0,
      side: 1,
      normal: new THREE.Vector3(0, 0, 1),
      hover: null,
    };
    state.sidewalkStage = 'first';
    clearSidewalkPreview();
    updateSidewalkHud();
  }
}

/* ---------- walk-mode grass scatter ---------- */

const WALK_GRASS_TILE = 40;
const WALK_GRASS_GRID = 72;
const WALK_GRASS_COUNT = WALK_GRASS_GRID * WALK_GRASS_GRID;
const WALK_GRASS_EDGE_FADE = 0.18;

const walkGrassBaseX = new Float32Array(WALK_GRASS_COUNT);
const walkGrassBaseZ = new Float32Array(WALK_GRASS_COUNT);
const walkGrassYaw = new Float32Array(WALK_GRASS_COUNT);
const walkGrassWidth = new Float32Array(WALK_GRASS_COUNT);
const walkGrassHeight = new Float32Array(WALK_GRASS_COUNT);
const walkGrassDummy = new THREE.Object3D();
let walkGrassMesh = null;
let walkGrassLastX = NaN;
let walkGrassLastZ = NaN;
let walkGrassLastAt = 0;
let walkGrassLastSidewalkVersion = -1;

function createWalkGrassTuftGeometry() {
  const positions = [];
  const colors = [];
  const baseColor = [0.022, 0.052, 0.014];
  const midColor = [0.058, 0.135, 0.032];
  const tipColor = [0.11, 0.235, 0.052];
  const push = (point, color) => {
    positions.push(point[0], point[1], point[2]);
    colors.push(color[0], color[1], color[2]);
  };
  const blades = 6;
  for (let blade = 0; blade < blades; blade += 1) {
    const angle = (blade / blades) * Math.PI * 2 + (blade % 2) * 0.35;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const px = -dz;
    const pz = dx;
    const rootR = 0.03 + (blade % 3) * 0.022;
    const rootX = dx * rootR;
    const rootZ = dz * rootR;
    const height = 0.72 + ((blade * 37) % 11) / 11 * 0.5;
    const lean = (0.1 + (blade % 2) * 0.05) * height;
    const midLean = lean * 0.38;
    const baseHalf = 0.026;
    const midHalf = 0.017;
    const midY = 0.55 * height;
    const midX = rootX + dx * midLean;
    const midZ = rootZ + dz * midLean;
    const bl = [rootX - px * baseHalf, 0, rootZ - pz * baseHalf];
    const br = [rootX + px * baseHalf, 0, rootZ + pz * baseHalf];
    const ml = [midX - px * midHalf, midY, midZ - pz * midHalf];
    const mr = [midX + px * midHalf, midY, midZ + pz * midHalf];
    const tip = [rootX + dx * lean, height, rootZ + dz * lean];
    push(bl, baseColor);
    push(br, baseColor);
    push(mr, midColor);
    push(bl, baseColor);
    push(mr, midColor);
    push(ml, midColor);
    push(ml, midColor);
    push(mr, midColor);
    push(tip, tipColor);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function initWalkGrass() {
  const geometry = createWalkGrassTuftGeometry();
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0,
    vertexColors: true,
    side: THREE.DoubleSide,
    envMapIntensity: 0.18,
  });
  walkGrassMesh = new THREE.InstancedMesh(geometry, material, WALK_GRASS_COUNT);
  walkGrassMesh.name = 'Walk grass scatter';
  walkGrassMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  walkGrassMesh.frustumCulled = false;
  walkGrassMesh.castShadow = false;
  walkGrassMesh.receiveShadow = false;
  walkGrassMesh.visible = false;
  scene.add(walkGrassMesh);

  let seed = 0x51a7e329;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const cell = WALK_GRASS_TILE / WALK_GRASS_GRID;
  const half = WALK_GRASS_TILE / 2;
  const color = new THREE.Color();
  let index = 0;
  for (let iz = 0; iz < WALK_GRASS_GRID; iz += 1) {
    for (let ix = 0; ix < WALK_GRASS_GRID; ix += 1) {
      walkGrassBaseX[index] = (ix + 0.12 + 0.76 * random()) * cell - half;
      walkGrassBaseZ[index] = (iz + 0.12 + 0.76 * random()) * cell - half;
      walkGrassYaw[index] = random() * Math.PI * 2;
      walkGrassWidth[index] = 0.55 + random() * 0.45;
      walkGrassHeight[index] = 0.14 + random() * 0.22;
      const lightness = 0.72 + random() * 0.28;
      const tint = random();
      color.setRGB(
        lightness * (0.86 + tint * 0.14),
        lightness,
        lightness * (0.82 + (1 - tint) * 0.12),
      );
      walkGrassMesh.setColorAt(index, color);
      index += 1;
    }
  }
  if (walkGrassMesh.instanceColor) walkGrassMesh.instanceColor.needsUpdate = true;
  // Hide all instances until the first walk-mode update.
  walkGrassDummy.scale.set(0, 0, 0);
  walkGrassDummy.updateMatrix();
  for (let i = 0; i < WALK_GRASS_COUNT; i += 1) {
    walkGrassMesh.setMatrixAt(i, walkGrassDummy.matrix);
  }
  walkGrassMesh.instanceMatrix.needsUpdate = true;
}

function updateWalkGrass(force = false) {
  if (!walkGrassMesh || !state.walkMode || state.walkGrass !== true) return;
  const now = performance.now();
  const centerX = camera.position.x;
  const centerZ = camera.position.z;
  const dxCenter = centerX - walkGrassLastX;
  const dzCenter = centerZ - walkGrassLastZ;
  const movedSq = dxCenter * dxCenter + dzCenter * dzCenter;
  const versionChanged = walkGrassLastSidewalkVersion !== sidewalkVersion;
  if (!force && movedSq < 0.09 && !versionChanged) return;
  if (!force && now - walkGrassLastAt < 45) return;
  walkGrassLastX = centerX;
  walkGrassLastZ = centerZ;
  walkGrassLastAt = now;
  walkGrassLastSidewalkVersion = sidewalkVersion;

  const half = WALK_GRASS_TILE / 2;
  const fadeStart = half * (1 - WALK_GRASS_EDGE_FADE);
  const fadeSpan = Math.max(half - fadeStart, 1e-4);
  const baseY = (Number.isFinite(Number(state.groundY)) ? Number(state.groundY) : 0) - 0.008;
  const blockers = sidewalkSpecs.map((spec) => {
    const ax = spec.b.x - spec.a.x;
    const az = spec.b.z - spec.a.z;
    const length = Math.max(Math.hypot(ax, az), 1e-4);
    return {
      ax: spec.a.x,
      az: spec.a.z,
      ux: ax / length,
      uz: az / length,
      nx: spec.normal.x,
      nz: spec.normal.z,
      length,
      width: spec.width,
    };
  });

  for (let i = 0; i < WALK_GRASS_COUNT; i += 1) {
    let dx = walkGrassBaseX[i] - centerX;
    dx = ((dx + half) % WALK_GRASS_TILE + WALK_GRASS_TILE) % WALK_GRASS_TILE - half;
    let dz = walkGrassBaseZ[i] - centerZ;
    dz = ((dz + half) % WALK_GRASS_TILE + WALK_GRASS_TILE) % WALK_GRASS_TILE - half;
    const worldX = centerX + dx;
    const worldZ = centerZ + dz;
    const edge = Math.max(Math.abs(dx), Math.abs(dz));
    let fade = 1;
    if (edge > fadeStart) {
      fade = Math.max(0, Math.min(1, (half - edge) / fadeSpan));
      fade = fade * fade * (3 - 2 * fade);
    }
    const blocked = blockers.length > 0 && sidewalkBlockedBy(blockers, worldX, worldZ, 0.12);
    if (blocked || fade <= 0.01) {
      walkGrassDummy.scale.set(0, 0, 0);
    } else {
      walkGrassDummy.scale.set(
        walkGrassWidth[i] * (0.72 + 0.28 * fade),
        walkGrassHeight[i] * fade,
        walkGrassWidth[i] * (0.72 + 0.28 * fade),
      );
    }
    walkGrassDummy.position.set(worldX, baseY, worldZ);
    walkGrassDummy.rotation.set(0, walkGrassYaw[i], 0);
    walkGrassDummy.updateMatrix();
    walkGrassMesh.setMatrixAt(i, walkGrassDummy.matrix);
  }
  walkGrassMesh.instanceMatrix.needsUpdate = true;
}

function enterWalkGrass() {
  if (!walkGrassMesh) initWalkGrass();
  if (!walkGrassMesh) return;
  walkGrassMesh.visible = true;
  walkGrassLastX = NaN;
  walkGrassLastZ = NaN;
  walkGrassLastAt = 0;
  walkGrassLastSidewalkVersion = -1;
  updateWalkGrass(true);
}

function exitWalkGrass() {
  if (!walkGrassMesh) return;
  walkGrassMesh.visible = false;
}

initWalkGrass();
