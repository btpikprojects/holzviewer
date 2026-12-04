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

