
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
  if (state.sidewalkMode) exitSidewalkMode();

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
