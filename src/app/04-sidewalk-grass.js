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
let sidewalkNextId = 1;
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
  const baseY = (a.y + b.y) * 0.5;
  if (Number.isFinite(baseY)) {
    a.y = baseY;
    b.y = baseY;
  }
  const numericId = Number(spec?.id);
  return {
    id: Number.isInteger(numericId) && numericId > 0 ? numericId : 0,
    visible: spec?.hidden !== true && spec?.visible !== false,
    a,
    b,
    width: Math.min(SIDEWALK_MAX_WIDTH, width),
    normal: new THREE.Vector3(nx / normalLength, 0, nz / normalLength),
    mesh: null,
  };
}

function sidewalkMetrics(spec) {
  const ax = spec.b.x - spec.a.x;
  const az = spec.b.z - spec.a.z;
  const length = Math.max(Math.hypot(ax, az), 1e-4);
  const ux = ax / length;
  const uz = az / length;
  const nx = avoidZero(spec.normal.x);
  const nz = avoidZero(spec.normal.z);
  const baseY = (spec.a.y + spec.b.y) * 0.5;
  return {
    length,
    width: spec.width,
    ux,
    uz,
    nx,
    nz,
    baseY,
    centerX: (spec.a.x + spec.b.x) * 0.5 + nx * spec.width * 0.5,
    centerZ: (spec.a.z + spec.b.z) * 0.5 + nz * spec.width * 0.5,
    angleDeg: Math.atan2(uz, ux) * (180 / Math.PI),
  };
}

function setSidewalkLength(spec, rawLength) {
  const length = Math.min(500, Math.max(0.2, Number(rawLength)));
  if (!Number.isFinite(length)) return false;
  const m = sidewalkMetrics(spec);
  const half = length * 0.5;
  const edgeMidX = m.centerX - m.nx * spec.width * 0.5;
  const edgeMidZ = m.centerZ - m.nz * spec.width * 0.5;
  spec.a.set(edgeMidX - m.ux * half, m.baseY, edgeMidZ - m.uz * half);
  spec.b.set(edgeMidX + m.ux * half, m.baseY, edgeMidZ + m.uz * half);
  return true;
}

function setSidewalkWidth(spec, rawWidth) {
  const width = Math.min(SIDEWALK_MAX_WIDTH, Math.max(SIDEWALK_MIN_WIDTH, Number(rawWidth)));
  if (!Number.isFinite(width)) return false;
  const m = sidewalkMetrics(spec);
  const half = m.length * 0.5;
  const edgeMidX = m.centerX - m.nx * width * 0.5;
  const edgeMidZ = m.centerZ - m.nz * width * 0.5;
  spec.a.set(edgeMidX - m.ux * half, m.baseY, edgeMidZ - m.uz * half);
  spec.b.set(edgeMidX + m.ux * half, m.baseY, edgeMidZ + m.uz * half);
  spec.width = width;
  return true;
}

function moveSidewalkCenter(spec, centerX, centerZ) {
  const x = Number(centerX);
  const z = Number(centerZ);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const m = sidewalkMetrics(spec);
  const dx = x - m.centerX;
  const dz = z - m.centerZ;
  spec.a.x += dx;
  spec.a.z += dz;
  spec.b.x += dx;
  spec.b.z += dz;
  return true;
}

function setSidewalkBaseY(spec, rawY) {
  const y = Number(rawY);
  if (!Number.isFinite(y)) return false;
  spec.a.y = y;
  spec.b.y = y;
  return true;
}

function setSidewalkAngle(spec, rawDegrees) {
  const degrees = Number(rawDegrees);
  if (!Number.isFinite(degrees)) return false;
  const m = sidewalkMetrics(spec);
  const angle = degrees * Math.PI / 180;
  const ux = Math.cos(angle);
  const uz = Math.sin(angle);
  let nx = -uz;
  let nz = ux;
  if (nx * m.nx + nz * m.nz < 0) {
    nx = -nx;
    nz = -nz;
  }
  const half = m.length * 0.5;
  const edgeMidX = m.centerX - nx * spec.width * 0.5;
  const edgeMidZ = m.centerZ - nz * spec.width * 0.5;
  spec.a.set(edgeMidX - ux * half, m.baseY, edgeMidZ - uz * half);
  spec.b.set(edgeMidX + ux * half, m.baseY, edgeMidZ + uz * half);
  spec.normal.set(nx, 0, nz);
  return true;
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
  const baseY = (a.y + b.y) * 0.5;
  const topA = new THREE.Vector3(a.x, baseY + SIDEWALK_TOP_LIFT, a.z);
  const topB = new THREE.Vector3(b.x, baseY + SIDEWALK_TOP_LIFT, b.z);
  const topC = new THREE.Vector3(
    b.x + nx * width,
    baseY + SIDEWALK_TOP_LIFT,
    b.z + nz * width,
  );
  const topD = new THREE.Vector3(
    a.x + nx * width,
    baseY + SIDEWALK_TOP_LIFT,
    a.z + nz * width,
  );
  return {
    length, ux, uz, nx, nz, baseY, topA, topB, topC, topD,
  };
}

function buildSidewalkGeometry(spec) {
  const frame = sidewalkTopCorners(spec);
  if (!frame) return null;
  const {
    length, ux, uz, nx, nz, baseY, topA, topB, topC, topD,
  } = frame;
  const { a, b, width } = spec;
  const bottomY = baseY + SIDEWALK_TOP_LIFT - SIDEWALK_THICKNESS;
  const bottomA = new THREE.Vector3(a.x, bottomY, a.z);
  const bottomB = new THREE.Vector3(b.x, bottomY, b.z);
  const bottomC = new THREE.Vector3(
    b.x + nx * width,
    bottomY,
    b.z + nz * width,
  );
  const bottomD = new THREE.Vector3(
    a.x + nx * width,
    bottomY,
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
  mesh.userData.sidewalkId = spec.id;
  mesh.visible = spec.visible !== false;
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

function notifySidewalksChanged() {
  sidewalkVersion += 1;
  if (typeof onSidewalksChanged === 'function') onSidewalksChanged();
  if (typeof updateWalkGrass === 'function') updateWalkGrass(true);
}

function rebuildSidewalkGroup() {
  while (sidewalkGroup.children.length) {
    disposeSidewalkObject(sidewalkGroup.children[0]);
  }
  for (const spec of sidewalkSpecs) {
    spec.mesh = buildSidewalkMesh(spec);
    if (spec.mesh) sidewalkGroup.add(spec.mesh);
  }
  if (typeof updateSidewalkWalkModeLift === 'function') updateSidewalkWalkModeLift();
}

function updateSidewalkMesh(spec) {
  if (!spec) return;
  if (!spec.mesh) {
    spec.mesh = buildSidewalkMesh(spec);
    if (spec.mesh) sidewalkGroup.add(spec.mesh);
  } else {
    const geometry = buildSidewalkGeometry(spec);
    if (geometry) {
      const previous = spec.mesh.geometry;
      spec.mesh.geometry = geometry;
      previous?.dispose?.();
    }
  }
  if (spec.mesh) {
    spec.mesh.userData.sidewalk = true;
    spec.mesh.userData.sidewalkId = spec.id;
    spec.mesh.visible = spec.visible !== false;
  }
  if (typeof updateSidewalkWalkModeLift === 'function') updateSidewalkWalkModeLift();
}

function updateSidewalkWalkModeLift() {
  const groundY = Number.isFinite(Number(state.groundY)) ? Number(state.groundY) : 0;
  const walkGroundY = groundY - 0.012;
  const targetTop = walkGroundY + 0.045;
  const active = state.walkMode === true;
  for (const spec of sidewalkSpecs) {
    if (!spec.mesh) continue;
    if (!active) {
      spec.mesh.position.y = 0;
      continue;
    }
    const baseY = (spec.a.y + spec.b.y) * 0.5;
    const topY = baseY + SIDEWALK_TOP_LIFT;
    spec.mesh.position.y = Math.max(0, targetTop - topY);
  }
}

function addSidewalkSpec(rawSpec) {
  const spec = normalizeSidewalkSpec(rawSpec);
  if (!spec) return null;
  spec.id = sidewalkNextId;
  sidewalkNextId += 1;
  spec.visible = spec.visible !== false;
  spec.mesh = buildSidewalkMesh(spec);
  sidewalkSpecs.push(spec);
  if (spec.mesh) sidewalkGroup.add(spec.mesh);
  if (typeof updateSidewalkWalkModeLift === 'function') updateSidewalkWalkModeLift();
  notifySidewalksChanged();
  return spec;
}

function removeSidewalkSpec(id) {
  const index = sidewalkSpecs.findIndex((spec) => spec.id === Number(id));
  if (index < 0) return false;
  const [spec] = sidewalkSpecs.splice(index, 1);
  if (spec.mesh) disposeSidewalkObject(spec.mesh);
  spec.mesh = null;
  notifySidewalksChanged();
  return true;
}

function sidewalkById(id) {
  const numeric = Number(id);
  return sidewalkSpecs.find((spec) => spec.id === numeric) || null;
}

function captureSidewalksForPayload() {
  return sidewalkSpecs.map((spec) => ({
    a: spec.a.toArray(),
    b: spec.b.toArray(),
    width: spec.width,
    normal: [spec.normal.x, 0, spec.normal.z],
    ...(spec.visible === false ? { hidden: true } : {}),
  }));
}

function restoreSidewalksFromPayload(list) {
  while (sidewalkGroup.children.length) {
    disposeSidewalkObject(sidewalkGroup.children[0]);
  }
  sidewalkSpecs.length = 0;
  sidewalkNextId = 1;
  for (const item of Array.isArray(list) ? list : []) {
    const spec = normalizeSidewalkSpec(item);
    if (!spec) continue;
    spec.id = sidewalkNextId;
    sidewalkNextId += 1;
    spec.mesh = buildSidewalkMesh(spec);
    sidewalkSpecs.push(spec);
    if (spec.mesh) sidewalkGroup.add(spec.mesh);
  }
  if (typeof updateSidewalkWalkModeLift === 'function') updateSidewalkWalkModeLift();
  notifySidewalksChanged();
  return sidewalkSpecs.length;
}

function resetSidewalksForModel() {
  if (state.sidewalkMode) exitSidewalkMode();
  clearSidewalkPreview();
  if (typeof clearSidewalkSelection === 'function') clearSidewalkSelection();
  while (sidewalkGroup.children.length) {
    disposeSidewalkObject(sidewalkGroup.children[0]);
  }
  sidewalkSpecs.length = 0;
  sidewalkNextId = 1;
  notifySidewalksChanged();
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

function pickSidewalkPointDetailed(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;
  sidewalkRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const ray = sidewalkRaycaster.ray;
  const groundY = Number.isFinite(Number(state.groundY)) ? Number(state.groundY) : 0;

  const targets = typeof elementPickTargets === 'function' ? elementPickTargets() : [];
  if (state.facadeRows?.length && typeof facadeGroup !== 'undefined') {
    targets.push(...facadeGroup.children);
  }
  if (targets.length) {
    const hits = sidewalkRaycaster.intersectObjects([...new Set(targets)], true);
    for (const rawHit of hits) {
      if (!rawHit.face) continue;
      const resolved = typeof resolveBatchedHit === 'function' ? resolveBatchedHit(rawHit) : rawHit;
      if (!resolved.object?.isMesh || !resolved.face) continue;
      if (typeof isEffectivelyVisible === 'function' && !isEffectivelyVisible(resolved.object)) continue;
      if (!rawHit.point) continue;
      if (rawHit.point.y < groundY - 0.5 || rawHit.point.y > groundY + 1.0) continue;
      const snapped = typeof snapRulerPointDetailed === 'function'
        ? snapRulerPointDetailed(resolved, clientX, clientY)
        : { point: rawHit.point.clone(), kind: 'surface' };
      const snapPoint = snapped.point || rawHit.point;
      const snapDy = snapPoint.y - groundY;
      const validSnap = snapped.kind !== 'surface' && snapDy >= -0.35 && snapDy <= 1.0;
      const point = (validSnap ? snapPoint : rawHit.point).clone();
      if (!Number.isFinite(point.x) || !Number.isFinite(point.z)) continue;
      return { point, kind: validSnap ? snapped.kind : 'surface', hit: resolved };
    }
  }
  if (Math.abs(ray.direction.y) > 1e-6) {
    const t = (groundY - ray.origin.y) / ray.direction.y;
    if (t >= 0 && t < 5000) {
      const point = ray.origin.clone().addScaledVector(ray.direction, t);
      if (Number.isFinite(point.x) && Number.isFinite(point.z)) {
        return { point, kind: 'ground', hit: null };
      }
    }
  }
  return null;
}

function pickSidewalkPoint(clientX, clientY) {
  return pickSidewalkPointDetailed(clientX, clientY)?.point || null;
}

function updateSidewalkSnapCursor(result) {
  if (!result?.point || typeof positionRulerCursor !== 'function') {
    if (typeof hideRulerCursor === 'function') hideRulerCursor();
    return;
  }
  positionRulerCursor(result.point);
  if (typeof rulerCursor !== 'undefined') {
    rulerCursor.material = result.kind === 'vertex'
      ? rulerVertexCursorMaterial
      : result.kind === 'edge'
        ? rulerEdgeCursorMaterial
        : rulerSurfaceCursorMaterial;
    rulerCursor.visible = true;
  }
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
  if (state.viewOnly) return;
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
  controls.enabled = true;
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
  if (typeof hideRulerCursor === 'function') hideRulerCursor();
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
  const result = pickSidewalkPointDetailed(clientX, clientY);
  const point = result?.point;
  updateSidewalkSnapCursor(result);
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
  const result = pickSidewalkPointDetailed(clientX, clientY);
  const point = result?.point;
  if (!point) return;
  updateSidewalkSnapCursor(result);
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
    let added = null;
    const createSidewalk = () => {
      added = addSidewalkSpec({
        a: place.a,
        b: place.b,
        width: place.width,
        normal: place.normal,
      });
    };
    if (typeof recordHistoryAction === 'function') {
      recordHistoryAction(t('historySidewalkAdd'), createSidewalk);
    } else {
      createSidewalk();
    }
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

const WALK_GRASS_COVER_CELL = 0.25;
const WALK_GRASS_MIN_STEP_SQ = 2.25;
const WALK_GRASS_MIN_INTERVAL_MS = 90;

const walkGrassLayerDefs = [
  {
    name: 'Walk grass scatter',
    tile: 40,
    grid: 160,
    blades: 5,
    seed: 0x2c9e4f17,
    widthMin: 0.72,
    widthRange: 0.5,
    heightMin: 0.08,
    heightRange: 0.095,
    innerFade: false,
    fadeStart: 14.5,
    fadeEnd: 19.5,
    stepSq: 1.44,
    intervalMs: 80,
  },
  {
    name: 'Walk grass scatter far',
    tile: 130,
    grid: 145,
    blades: 3,
    seed: 0x51a7e329,
    widthMin: 1.7,
    widthRange: 1.1,
    heightMin: 0.075,
    heightRange: 0.085,
    innerFade: true,
    innerStart: 12,
    innerEnd: 20,
    fadeStart: 39,
    fadeEnd: 47,
    stepSq: 6.25,
    intervalMs: 160,
  },
  {
    name: 'Walk grass scatter far',
    tile: 220,
    grid: 170,
    blades: 2,
    seed: 0x7f4a7c15,
    widthMin: 2.2,
    widthRange: 1.4,
    heightMin: 0.07,
    heightRange: 0.08,
    innerFade: true,
    innerStart: 36,
    innerEnd: 48,
    fadeStart: 88,
    fadeEnd: 108,
    stepSq: 36,
    intervalMs: 300,
  },
];

let walkGrassLayers = [];
let walkGrassMesh = null;
let walkGrassLastX = NaN;
let walkGrassLastZ = NaN;
let walkGrassLastAt = 0;
let walkGrassLastSidewalkVersion = -1;
let walkGroundCover = null;

function resetWalkGrassCover() {
  walkGroundCover = null;
}

function getWalkGrassLayers() {
  return walkGrassLayers;
}

function createWalkGrassBladeColor(r, g, b) {
  const color = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  return [color.r, color.g, color.b];
}

function createWalkGrassTuftGeometry(bladeCount = 5, seedValue = 0x2c9e4f17) {
  const positions = [];
  const colors = [];
  let seed = seedValue;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const palettes = [
    [[22, 44, 17], [44, 74, 27], [80, 110, 42]],
    [[26, 50, 19], [52, 84, 30], [92, 122, 48]],
    [[20, 40, 16], [38, 66, 24], [68, 98, 38]],
    [[30, 52, 20], [60, 88, 32], [104, 122, 54]],
  ];
  const linearPalettes = palettes.map((tone) => tone.map(([r, g, b]) => createWalkGrassBladeColor(r, g, b)));
  const pushVertex = (x, y, z, color) => {
    positions.push(x, y, z);
    colors.push(color[0], color[1], color[2]);
  };
  const blades = bladeCount;
  for (let blade = 0; blade < blades; blade += 1) {
    const angle = (blade / blades) * Math.PI * 2 + (random() - 0.5) * 0.7;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const px = -dz;
    const pz = dx;
    const twist = (random() - 0.5) * 0.5;
    const cos = Math.cos(twist);
    const sin = Math.sin(twist);
    const rx = px * cos - pz * sin;
    const rz = px * sin + pz * cos;
    const rootR = 0.025 + random() * 0.08;
    const rootX = dx * rootR;
    const rootZ = dz * rootR;
    const height = 0.6 + random() * 0.5;
    const lean = (0.1 + random() * 0.26) * height;
    const midY = height * (0.46 + random() * 0.12);
    const midX = rootX + dx * lean * 0.32 + (random() - 0.5) * 0.025;
    const midZ = rootZ + dz * lean * 0.32 + (random() - 0.5) * 0.025;
    const tipX = rootX + dx * lean + (random() - 0.5) * 0.05;
    const tipZ = rootZ + dz * lean + (random() - 0.5) * 0.05;
    const baseHalf = 0.009 + random() * 0.007;
    const midHalf = baseHalf * 0.62;
    const tipHalf = 0.0012;
    const tone = linearPalettes[Math.floor(random() * linearPalettes.length)];
    const bl = [rootX - rx * baseHalf, 0, rootZ - rz * baseHalf];
    const br = [rootX + rx * baseHalf, 0, rootZ + rz * baseHalf];
    const ml = [midX - rx * midHalf, midY, midZ - rz * midHalf];
    const mr = [midX + rx * midHalf, midY, midZ + rz * midHalf];
    const tl = [tipX - rx * tipHalf, height, tipZ - rz * tipHalf];
    const tr = [tipX + rx * tipHalf, height, tipZ + rz * tipHalf];
    pushVertex(bl[0], bl[1], bl[2], tone[0]);
    pushVertex(br[0], br[1], br[2], tone[0]);
    pushVertex(mr[0], mr[1], mr[2], tone[1]);
    pushVertex(bl[0], bl[1], bl[2], tone[0]);
    pushVertex(mr[0], mr[1], mr[2], tone[1]);
    pushVertex(ml[0], ml[1], ml[2], tone[1]);
    pushVertex(ml[0], ml[1], ml[2], tone[1]);
    pushVertex(mr[0], mr[1], mr[2], tone[1]);
    pushVertex(tr[0], tr[1], tr[2], tone[2]);
    pushVertex(ml[0], ml[1], ml[2], tone[1]);
    pushVertex(tr[0], tr[1], tr[2], tone[2]);
    pushVertex(tl[0], tl[1], tl[2], tone[2]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function buildWalkGroundCover() {
  walkGroundCover = { empty: true };
  const world = walkCollisionWorld;
  const groundY = Number.isFinite(Number(state.groundY)) ? Number(state.groundY) : 0;
  if (!world || !world.triangles || !world.triangles.length) return;
  const low = groundY - 0.45;
  const high = groundY + 1.35;
  const near = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const tri of world.triangles) {
    if (tri.maxY < low || tri.minY > high) continue;
    const area2 = (tri.bx - tri.ax) * (tri.cz - tri.az)
      - (tri.cx - tri.ax) * (tri.bz - tri.az);
    if (Math.abs(area2) < 1e-4) continue;
    near.push(tri);
    if (tri.minX < minX) minX = tri.minX;
    if (tri.maxX > maxX) maxX = tri.maxX;
    if (tri.minZ < minZ) minZ = tri.minZ;
    if (tri.maxZ > maxZ) maxZ = tri.maxZ;
  }
  if (!near.length) return;
  let cell = WALK_GRASS_COVER_CELL;
  const spanX = Math.max(maxX - minX, cell);
  const spanZ = Math.max(maxZ - minZ, cell);
  let width = Math.ceil(spanX / cell) + 1;
  let height = Math.ceil(spanZ / cell) + 1;
  const maxCells = 3000000;
  if (width * height > maxCells) {
    cell *= Math.sqrt((width * height) / maxCells);
    width = Math.ceil(spanX / cell) + 1;
    height = Math.ceil(spanZ / cell) + 1;
  }
  const mask = new Uint8Array(width * height);
  for (const tri of near) {
    const ix0 = Math.max(0, Math.floor((tri.minX - minX) / cell));
    const ix1 = Math.min(width - 1, Math.floor((tri.maxX - minX) / cell));
    const iz0 = Math.max(0, Math.floor((tri.minZ - minZ) / cell));
    const iz1 = Math.min(height - 1, Math.floor((tri.maxZ - minZ) / cell));
    const ax = tri.ax;
    const az = tri.az;
    const bx = tri.bx;
    const bz = tri.bz;
    const cx = tri.cx;
    const cz = tri.cz;
    const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(det) < 1e-12) continue;
    for (let iz = iz0; iz <= iz1; iz += 1) {
      const pz = minZ + (iz + 0.5) * cell;
      const row = iz * width;
      for (let ix = ix0; ix <= ix1; ix += 1) {
        const px = minX + (ix + 0.5) * cell;
        const u = ((px - ax) * (cz - az) - (cx - ax) * (pz - az)) / det;
        if (u < -0.001 || u > 1.001) continue;
        const v = ((bx - ax) * (pz - az) - (px - ax) * (bz - az)) / det;
        if (v < -0.001 || u + v > 1.001) continue;
        mask[row + ix] = 1;
      }
    }
  }
  walkGroundCover = {
    empty: false,
    minX,
    minZ,
    cell,
    width,
    height,
    mask,
  };
}

function walkGroundCoveredAt(x, z) {
  const cover = walkGroundCover;
  if (!cover || cover.empty) return false;
  const ix = Math.floor((x - cover.minX) / cover.cell);
  const iz = Math.floor((z - cover.minZ) / cover.cell);
  if (ix < 0 || iz < 0 || ix >= cover.width || iz >= cover.height) return false;
  return cover.mask[ix + iz * cover.width] === 1;
}

function initWalkGrass() {
  if (walkGrassLayers.length) return;
  const material = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const color = new THREE.Color();
  for (const def of walkGrassLayerDefs) {
    const count = def.grid * def.grid;
    const geometry = createWalkGrassTuftGeometry(def.blades, def.seed);
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.name = def.name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.visible = false;
    scene.add(mesh);

    const layer = {
      ...def,
      count,
      mesh,
      baseX: new Float32Array(count),
      baseZ: new Float32Array(count),
      cos: new Float32Array(count),
      sin: new Float32Array(count),
      width: new Float32Array(count),
      height: new Float32Array(count),
      lastX: NaN,
      lastZ: NaN,
      lastAt: 0,
      lastVersion: -1,
    };
    let seed = def.seed ^ 0x9e3779b9;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const cell = def.tile / def.grid;
    const half = def.tile / 2;
    let index = 0;
    for (let iz = 0; iz < def.grid; iz += 1) {
      for (let ix = 0; ix < def.grid; ix += 1) {
        layer.baseX[index] = (ix + 0.08 + 0.84 * random()) * cell - half;
        layer.baseZ[index] = (iz + 0.08 + 0.84 * random()) * cell - half;
        const yaw = random() * Math.PI * 2;
        layer.cos[index] = Math.cos(yaw);
        layer.sin[index] = Math.sin(yaw);
        layer.width[index] = def.widthMin + random() * def.widthRange;
        layer.height[index] = def.heightMin + random() * def.heightRange;
        const brightness = 0.78 + random() * 0.28;
        const warm = (random() - 0.5) * 0.06;
        color.setRGB(
          brightness * (1 + warm),
          brightness,
          brightness * (1 - warm),
        );
        mesh.setColorAt(index, color);
        index += 1;
      }
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    const matrixArray = mesh.instanceMatrix.array;
    for (let i = 0; i < count; i += 1) {
      matrixArray[i * 16 + 15] = 1;
    }
    mesh.instanceMatrix.needsUpdate = true;
    walkGrassLayers.push(layer);
  }
  walkGrassMesh = walkGrassLayers[0]?.mesh || null;
}

function writeHiddenGrassMatrix(matrixArray, offset, worldX, baseY, worldZ) {
  matrixArray[offset] = 0;
  matrixArray[offset + 1] = 0;
  matrixArray[offset + 2] = 0;
  matrixArray[offset + 3] = 0;
  matrixArray[offset + 4] = 0;
  matrixArray[offset + 5] = 0;
  matrixArray[offset + 6] = 0;
  matrixArray[offset + 7] = 0;
  matrixArray[offset + 8] = 0;
  matrixArray[offset + 9] = 0;
  matrixArray[offset + 10] = 0;
  matrixArray[offset + 11] = 0;
  matrixArray[offset + 12] = worldX;
  matrixArray[offset + 13] = baseY;
  matrixArray[offset + 14] = worldZ;
  matrixArray[offset + 15] = 1;
}

function updateWalkGrass(force = false) {
  if (!walkGrassLayers.length || !state.walkMode || state.walkGrass !== true) return;
  const now = performance.now();
  const centerX = camera.position.x;
  const centerZ = camera.position.z;
  const pendingLayers = [];
  for (const layer of walkGrassLayers) {
    const dxCenter = centerX - layer.lastX;
    const dzCenter = centerZ - layer.lastZ;
    const movedSq = dxCenter * dxCenter + dzCenter * dzCenter;
    const versionChanged = layer.lastVersion !== sidewalkVersion;
    if (!force && movedSq < layer.stepSq && !versionChanged) continue;
    if (!force && now - layer.lastAt < layer.intervalMs) continue;
    pendingLayers.push(layer);
  }
  if (!pendingLayers.length) return;
  for (const layer of pendingLayers) {
    layer.lastX = centerX;
    layer.lastZ = centerZ;
    layer.lastAt = now;
    layer.lastVersion = sidewalkVersion;
  }
  walkGrassLastX = centerX;
  walkGrassLastZ = centerZ;
  walkGrassLastAt = now;
  walkGrassLastSidewalkVersion = sidewalkVersion;
  if (!walkGroundCover) buildWalkGroundCover();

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

  for (const layer of pendingLayers) {
    const half = layer.tile / 2;
    const tile = layer.tile;
    const count = layer.count;
    const matrixArray = layer.mesh.instanceMatrix.array;
    for (let i = 0; i < count; i += 1) {
      let dx = layer.baseX[i] - centerX;
      dx = ((dx + half) % tile + tile) % tile - half;
      let dz = layer.baseZ[i] - centerZ;
      dz = ((dz + half) % tile + tile) % tile - half;
      const worldX = centerX + dx;
      const worldZ = centerZ + dz;
      const offset = i * 16;
      const dist = Math.sqrt(dx * dx + dz * dz);
      let fade = 1;
      if (layer.innerFade) {
        if (dist <= layer.innerStart) {
          writeHiddenGrassMatrix(matrixArray, offset, worldX, baseY, worldZ);
          continue;
        }
        if (dist < layer.innerEnd) {
          const t = (dist - layer.innerStart) / Math.max(layer.innerEnd - layer.innerStart, 1e-4);
          fade = t * t * (3 - 2 * t);
        }
      }
      if (dist > layer.fadeStart) {
        const t = Math.max(0, Math.min(1, (layer.fadeEnd - dist) / Math.max(layer.fadeEnd - layer.fadeStart, 1e-4)));
        fade *= t * t * (3 - 2 * t);
      }
      if (fade <= 0.015) {
        writeHiddenGrassMatrix(matrixArray, offset, worldX, baseY, worldZ);
        continue;
      }
      const blocked = (blockers.length > 0 && sidewalkBlockedBy(blockers, worldX, worldZ, 0.12))
        || walkGroundCoveredAt(worldX, worldZ);
      if (blocked) {
        writeHiddenGrassMatrix(matrixArray, offset, worldX, baseY, worldZ);
        continue;
      }
      const sx = layer.width[i] * (0.72 + 0.28 * fade);
      const sy = layer.height[i] * fade;
      const cosY = layer.cos[i];
      const sinY = layer.sin[i];
      matrixArray[offset] = cosY * sx;
      matrixArray[offset + 1] = 0;
      matrixArray[offset + 2] = -sinY * sx;
      matrixArray[offset + 3] = 0;
      matrixArray[offset + 4] = 0;
      matrixArray[offset + 5] = sy;
      matrixArray[offset + 6] = 0;
      matrixArray[offset + 7] = 0;
      matrixArray[offset + 8] = sinY * sx;
      matrixArray[offset + 9] = 0;
      matrixArray[offset + 10] = cosY * sx;
      matrixArray[offset + 11] = 0;
      matrixArray[offset + 12] = worldX;
      matrixArray[offset + 13] = baseY;
      matrixArray[offset + 14] = worldZ;
      matrixArray[offset + 15] = 1;
    }
    layer.mesh.instanceMatrix.needsUpdate = true;
  }
}

function enterWalkGrass() {
  if (!walkGrassLayers.length) initWalkGrass();
  if (!walkGrassLayers.length) return;
  for (const layer of walkGrassLayers) {
    layer.mesh.visible = true;
    layer.lastX = NaN;
    layer.lastZ = NaN;
    layer.lastAt = 0;
    layer.lastVersion = -1;
  }
  walkGrassLastX = NaN;
  walkGrassLastZ = NaN;
  walkGrassLastAt = 0;
  walkGrassLastSidewalkVersion = -1;
  updateWalkGrass(true);
}

function exitWalkGrass() {
  for (const layer of walkGrassLayers) layer.mesh.visible = false;
}

initWalkGrass();
