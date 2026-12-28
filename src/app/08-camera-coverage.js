/* ---------- camera field-of-view / coverage preview (occlusion-aware) ---------- */

const cameraCoverageGroup = new THREE.Group();
cameraCoverageGroup.name = 'Camera coverage';
cameraCoverageGroup.visible = false;
scene.add(cameraCoverageGroup);

const cameraCoverageOverlays = new Map();
const cameraCoverageDirtyIds = new Set();
const cameraCoverageRaycaster = new THREE.Raycaster();
const cameraCoverageGroundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let cameraCoverageSignature = '';

const cameraCoverageFillMaterial = new THREE.MeshBasicMaterial({
  color: 0xd7ff63,
  transparent: true,
  opacity: 0.045,
  side: THREE.DoubleSide,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});
const cameraCoverageSideMaterial = new THREE.MeshBasicMaterial({
  color: 0xd7ff63,
  transparent: true,
  opacity: 0.02,
  side: THREE.DoubleSide,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});
const cameraCoverageLineMaterial = new THREE.LineBasicMaterial({
  color: 0xd7ff63,
  transparent: true,
  opacity: 0.72,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

function cameraCoverageRadius() {
  const base = state.hasModel ? Math.max(Number(state.radius) || 1, 1) : 6;
  return THREE.MathUtils.clamp(base * 1.8, 10, 160);
}

function cameraCoverageLocalRay(optics, nx, ny) {
  const ray = projectCameraRay(optics, nx, ny);
  if (!ray) return new THREE.Vector3(0, 0, 1);
  return new THREE.Vector3(ray.x, ray.y, ray.z);
}

function cameraCoverageObstacleMeshes(record) {
  const meshes = new Set(cameraCollectSurfaceMeshes());
  for (const other of state.cameras) {
    if (!other?.group || other.id === record.id) continue;
    other.group.traverseVisible((child) => {
      if (child.isMesh && !child.userData.cameraPickProxy) meshes.add(child);
    });
  }
  return Array.from(meshes);
}

function cameraCoverageCastDistance(originWorld, worldDir, targets, radius) {
  let best = radius;
  cameraCoverageRaycaster.set(originWorld, worldDir);
  cameraCoverageRaycaster.near = 0.015;
  cameraCoverageRaycaster.far = radius;
  const hits = cameraCoverageRaycaster.intersectObjects(targets, false);
  if (hits.length) {
    const distance = hits[0].distance - 0.006;
    if (distance > 0.015 && distance < best) best = distance;
  }
  const groundY = state.hasModel ? state.groundY : 0;
  if (worldDir.y < -1e-6) {
    const distance = (groundY - originWorld.y) / worldDir.y;
    if (distance > 0.015 && distance < best) best = Math.max(0.015, distance - 0.006);
  }
  return best;
}

function cameraCoverageCreateCaster(record, radius) {
  record.group.updateMatrixWorld(true);
  record.lensNode.updateWorldMatrix(true, false);
  const origin = record.lensNode.getWorldPosition(new THREE.Vector3());
  const quaternion = record.lensNode.getWorldQuaternion(new THREE.Quaternion());
  const targets = cameraCoverageObstacleMeshes(record);
  return {
    origin,
    quaternion,
    castLocal(localDir) {
      const worldDir = localDir.clone().applyQuaternion(quaternion).normalize();
      return cameraCoverageCastDistance(origin, worldDir, targets, radius);
    },
  };
}

function cameraCoverageAngularGeometry(optics, radius, caster) {
  const cylindrical = optics.projection === 'cylindrical';
  const nxSegments = cylindrical ? 24 : 20;
  const nySegments = 12;
  const gridColumns = cylindrical ? [4, 8, 12, 16, 20] : [5, 10, 15];
  const gridRows = [3, 6, 9];
  const points = [];
  const fillPositions = [];

  for (let j = 0; j <= nySegments; j += 1) {
    const ny = (j / nySegments) * 2 - 1;
    for (let i = 0; i <= nxSegments; i += 1) {
      const nx = (i / nxSegments) * 2 - 1;
      const dir = cameraCoverageLocalRay(optics, nx, ny);
      const distance = caster.castLocal(dir);
      points.push(dir.multiplyScalar(distance));
    }
  }
  const at = (i, j) => points[j * (nxSegments + 1) + i];
  for (let j = 0; j < nySegments; j += 1) {
    for (let i = 0; i < nxSegments; i += 1) {
      const a = at(i, j);
      const b = at(i + 1, j);
      const c = at(i, j + 1);
      const d = at(i + 1, j + 1);
      fillPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      fillPositions.push(b.x, b.y, b.z, d.x, d.y, d.z, c.x, c.y, c.z);
    }
  }

  const linePositions = [];
  const pushSegment = (a, b) => {
    linePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  };
  const boundary = [];
  for (let i = 0; i <= nxSegments; i += 1) boundary.push(at(i, 0));
  for (let j = 1; j <= nySegments; j += 1) boundary.push(at(nxSegments, j));
  for (let i = nxSegments - 1; i >= 0; i -= 1) boundary.push(at(i, nySegments));
  for (let j = nySegments - 1; j >= 0; j -= 1) boundary.push(at(0, j));
  for (let i = 0; i < boundary.length; i += 1) {
    pushSegment(boundary[i], boundary[(i + 1) % boundary.length]);
  }

  for (const column of gridColumns) {
    for (let j = 0; j < nySegments; j += 1) {
      pushSegment(at(column, j), at(column, j + 1));
    }
  }
  for (const row of gridRows) {
    for (let i = 0; i < nxSegments; i += 1) {
      pushSegment(at(i, row), at(i + 1, row));
    }
  }

  // Rays start at the lens origin and stop at the first collision (or at the
  // configured coverage radius when nothing blocks them).
  const origin = new THREE.Vector3(0, 0, 0);
  pushSegment(origin, at(nxSegments >> 1, nySegments >> 1));
  for (const [i, j] of [[0, 0], [nxSegments, 0], [nxSegments, nySegments], [0, nySegments]]) {
    pushSegment(origin, at(i, j));
  }
  if (cylindrical) {
    for (const i of [0, ...gridColumns, nxSegments]) {
      pushSegment(origin, at(i, nySegments >> 1));
    }
  }

  const sidePositions = [];
  const sideBoundary = boundary.slice(0, boundary.length - 1);
  for (let i = 0; i < sideBoundary.length; i += 1) {
    const a = sideBoundary[i];
    const b = sideBoundary[(i + 1) % sideBoundary.length];
    sidePositions.push(origin.x, origin.y, origin.z, a.x, a.y, a.z, b.x, b.y, b.z);
  }

  return { fillPositions, sidePositions, linePositions };
}

function cameraCoverageHemisphereGeometry(radius, caster) {
  const thetaSegments = 8;
  const phiSegments = 32;
  const halfPi = Math.PI * 0.5;
  const points = [];
  const fillPositions = [];
  const poleDir = new THREE.Vector3(0, 0, 1);
  const poleDistance = caster.castLocal(poleDir);
  const polePoint = poleDir.clone().multiplyScalar(poleDistance);

  for (let t = 0; t <= thetaSegments; t += 1) {
    const theta = (t / thetaSegments) * halfPi;
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);
    for (let p = 0; p <= phiSegments; p += 1) {
      if (t === 0) {
        points.push(polePoint.clone());
        continue;
      }
      const phi = (p / phiSegments) * Math.PI * 2;
      const dir = new THREE.Vector3(
        Math.sin(phi) * sinTheta,
        Math.cos(phi) * sinTheta,
        cosTheta,
      );
      const distance = caster.castLocal(dir);
      points.push(dir.multiplyScalar(distance));
    }
  }
  const at = (t, p) => points[t * (phiSegments + 1) + p];
  for (let t = 0; t < thetaSegments; t += 1) {
    for (let p = 0; p < phiSegments; p += 1) {
      const a = at(t, p);
      const b = at(t + 1, p);
      const c = at(t, p + 1);
      const d = at(t + 1, p + 1);
      fillPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      fillPositions.push(b.x, b.y, b.z, d.x, d.y, d.z, c.x, c.y, c.z);
    }
  }

  const linePositions = [];
  const pushSegment = (a, b) => {
    linePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  };

  // Rim circle and an inner range ring, both clipped by collisions.
  const rim = [];
  for (let p = 0; p < phiSegments; p += 1) rim.push(at(thetaSegments, p));
  for (let p = 0; p < rim.length; p += 1) {
    pushSegment(rim[p], rim[(p + 1) % rim.length]);
  }
  const innerRing = [];
  const innerTheta = 5;
  for (let p = 0; p < phiSegments; p += 1) innerRing.push(at(innerTheta, p));
  for (let p = 0; p < innerRing.length; p += 1) {
    pushSegment(innerRing[p], innerRing[(p + 1) % innerRing.length]);
  }

  // Meridian lines across the hemisphere.
  for (let m = 0; m < 12; m += 1) {
    const p = Math.round((m / 12) * phiSegments);
    for (let t = 0; t < thetaSegments; t += 1) {
      pushSegment(at(t, p), at(t + 1, p));
    }
  }

  // Rays from the lens origin to the axis and rim collision points.
  const origin = new THREE.Vector3(0, 0, 0);
  pushSegment(origin, at(0, 0));
  for (let m = 0; m < 8; m += 1) {
    const p = Math.round((m / 8) * phiSegments) % phiSegments;
    pushSegment(origin, at(thetaSegments, p));
  }

  return { fillPositions, sidePositions: [], linePositions };
}

function cameraCoverageGeometryBuffer(positions) {
  if (!positions.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

function disposeCameraCoverageOverlay(overlay) {
  overlay.traverse((child) => {
    if (child.isMesh || child.isLineSegments) child.geometry?.dispose?.();
  });
  overlay.removeFromParent();
}

function clearCameraCoverageOverlays() {
  for (const overlay of cameraCoverageOverlays.values()) disposeCameraCoverageOverlay(overlay);
  cameraCoverageOverlays.clear();
  cameraCoverageDirtyIds.clear();
  cameraCoverageSignature = '';
  cameraCoverageGroup.visible = false;
}

function buildCameraCoverageOverlay(record, radius) {
  const item = getCameraItem(record.itemId);
  if (!item?.optics || !record.lensNode) return null;
  const caster = cameraCoverageCreateCaster(record, radius);
  const data = item.optics.projection === 'fisheye'
    ? cameraCoverageHemisphereGeometry(radius, caster)
    : cameraCoverageAngularGeometry(item.optics, radius, caster);

  const overlay = new THREE.Group();
  overlay.name = `Coverage ${record.id}`;
  overlay.userData.cameraId = record.id;
  overlay.userData.radius = radius;
  overlay.position.copy(caster.origin);
  overlay.quaternion.copy(caster.quaternion);

  const fillGeometry = cameraCoverageGeometryBuffer(data.fillPositions);
  if (fillGeometry) {
    const fill = new THREE.Mesh(fillGeometry, cameraCoverageFillMaterial);
    fill.renderOrder = 1008;
    fill.frustumCulled = false;
    overlay.add(fill);
  }
  const sideGeometry = cameraCoverageGeometryBuffer(data.sidePositions);
  if (sideGeometry) {
    const side = new THREE.Mesh(sideGeometry, cameraCoverageSideMaterial);
    side.renderOrder = 1007;
    side.frustumCulled = false;
    overlay.add(side);
  }
  const lineGeometry = cameraCoverageGeometryBuffer(data.linePositions);
  if (lineGeometry) {
    const lines = new THREE.LineSegments(lineGeometry, cameraCoverageLineMaterial);
    lines.renderOrder = 1009;
    lines.frustumCulled = false;
    overlay.add(lines);
  }
  cameraCoverageGroup.add(overlay);
  return overlay;
}

function markCameraCoverageDirty(id) {
  if (!state.cameraCoverage) return;
  if (id) cameraCoverageDirtyIds.add(id);
  else cameraCoverageDirtyIds.clear();
}

function cameraCoverageLensPose(record) {
  record.group.updateMatrixWorld(true);
  record.lensNode.updateWorldMatrix(true, false);
  return {
    position: record.lensNode.getWorldPosition(new THREE.Vector3()),
    quaternion: record.lensNode.getWorldQuaternion(new THREE.Quaternion()),
  };
}

function cameraCoverageUpdateDirtyOverlays() {
  if (!state.cameraCoverage || !cameraCoverageDirtyIds.size) return;
  const radius = cameraCoverageRadius();
  for (const id of Array.from(cameraCoverageDirtyIds)) {
    cameraCoverageDirtyIds.delete(id);
    const index = state.cameras.findIndex((record) => record.id === id);
    const record = index >= 0 ? state.cameras[index] : null;
    const previous = cameraCoverageOverlays.get(id);
    if (!record || record.kind !== 'camera' || !record.lensNode || !getCameraItem(record.itemId)?.optics) {
      if (previous) {
        disposeCameraCoverageOverlay(previous);
        cameraCoverageOverlays.delete(id);
      }
      continue;
    }
    if (previous) disposeCameraCoverageOverlay(previous);
    const next = buildCameraCoverageOverlay(record, radius);
    if (next) cameraCoverageOverlays.set(id, next);
    else cameraCoverageOverlays.delete(id);
  }
}

function syncCameraCoverageTransforms() {
  for (const [id, overlay] of cameraCoverageOverlays) {
    const record = cameraRecordById(id);
    if (!record?.lensNode) continue;
    const pose = cameraCoverageLensPose(record);
    if (overlay.position.distanceToSquared(pose.position) > 1e-10
      || 1 - Math.abs(overlay.quaternion.dot(pose.quaternion)) > 1e-10) {
      cameraCoverageDirtyIds.add(id);
    }
  }
}

function updateCameraCoverageUi() {
  const cameraCount = state.cameras.filter((record) => record.kind === 'camera').length;
  const active = Boolean(state.cameraCoverage && cameraCount > 0);
  if (dom.cameraCoverageHud) {
    dom.cameraCoverageHud.hidden = !active;
    if (active) {
      const radius = `${Math.round(cameraCoverageRadius())} ${t('cameraCoverageUnit')}`;
      dom.cameraCoverageText.textContent = t('cameraCoverageLegend', { radius, n: cameraCount });
      dom.cameraCoverageClose?.setAttribute('aria-label', t('cameraCoverageClose'));
    }
  }
  if (dom.btnCameraCoverage) {
    const on = Boolean(state.cameraCoverage);
    dom.btnCameraCoverage.classList.toggle('active', on);
    dom.btnCameraCoverage.setAttribute('aria-pressed', String(on));
    dom.btnCameraCoverage.title = t('cameraCoverageTitle');
    dom.btnCameraCoverage.setAttribute('aria-label', t('cameraCoverageTitle'));
  }
}

function updateCameraCoverageOverlays() {
  const cameras = state.cameras.filter((record) => (
    record.kind === 'camera' && record.lensNode && getCameraItem(record.itemId)?.optics
  ));
  if (state.cameraCoverage && !cameras.length) {
    state.cameraCoverage = false;
    document.body.classList.remove('camera-coverage-on');
  }
  if (!state.cameraCoverage) {
    clearCameraCoverageOverlays();
    updateCameraCoverageUi();
    return;
  }

  const radius = cameraCoverageRadius();
  const signature = `${radius}|${cameras.map((record) => `${record.id}:${record.itemId}`).join('|')}`;
  if (signature !== cameraCoverageSignature) {
    clearCameraCoverageOverlays();
    cameraCoverageSignature = signature;
    for (const record of cameras) {
      const overlay = buildCameraCoverageOverlay(record, radius);
      if (overlay) cameraCoverageOverlays.set(record.id, overlay);
    }
    cameraCoverageGroup.visible = cameraCoverageOverlays.size > 0;
  } else {
    cameraCoverageDirtyIds.clear();
    for (const record of cameras) cameraCoverageDirtyIds.add(record.id);
    cameraCoverageUpdateDirtyOverlays();
    cameraCoverageGroup.visible = cameraCoverageOverlays.size > 0;
  }
  updateCameraCoverageUi();
}

function updateCameraCoverageTransforms() {
  if (!state.cameraCoverage || !cameraCoverageOverlays.size) return;
  if (state.cameraViewOpen) return;
  syncCameraCoverageTransforms();
  cameraCoverageUpdateDirtyOverlays();
}

function setCameraCoverage(enabled) {
  const next = Boolean(enabled);
  if (next && !state.cameras.some((record) => record.kind === 'camera' && record.lensNode)) {
    toast(t('cameraCoverageEmpty'), 'info', 2600);
    state.cameraCoverage = false;
    document.body.classList.remove('camera-coverage-on');
    clearCameraCoverageOverlays();
    updateCameraCoverageUi();
    return false;
  }
  state.cameraCoverage = next;
  document.body.classList.toggle('camera-coverage-on', next);
  updateCameraCoverageOverlays();
  return true;
}

function toggleCameraCoverage() {
  if (state.viewOnly) return false;
  return setCameraCoverage(!state.cameraCoverage);
}
