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
