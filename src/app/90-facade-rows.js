/* ---------- facade mode ---------- */

const facadeRaycaster = new THREE.Raycaster();
let facadeCornerHoverSheet = null;
const facadeDown = new THREE.Vector3(0, -1, 0);
const facadeUp = new THREE.Vector3(0, 1, 0);
const facadePickMaterial = new THREE.MeshBasicMaterial({
  visible: false,
  side: THREE.DoubleSide,
});

const facadeDefaultElement = {
  id: 'wandtrapezblech',
  name: 'Wandtrapezblech',
  obj: 'library/elements/wandtrapezblech.obj',
  width: 1.0839,
  height: 1.0,
  effectiveWidth: 1.035,
  overlap: 0.0489,
  color: '#c7d0da',
};

const FACADE_DEFAULT_GATE_MATERIALS = [
  { id: 'Elements', name: 'Elements', color: '#383e42' },
  { id: 'Elements_White', name: 'Elements_White', color: '#c7d0da' },
  { id: 'Gates', name: 'Gates', color: '#c7d0da' },
  { id: 'Keyhole', name: 'Keyhole', color: '#ffffff' },
];

function facadeGateMaterialDefinitions(elementId = 'gates') {
  const element = (state.facadeElements || []).find((item) => item.id === elementId);
  if (Array.isArray(element?.materials) && element.materials.length) return element.materials;
  return FACADE_DEFAULT_GATE_MATERIALS;
}

function facadeGateElementColors(elementId = 'gates') {
  const colors = {};
  for (const material of facadeGateMaterialDefinitions(elementId)) {
    const id = material.id || material.name;
    colors[id] = /^#[0-9a-f]{6}$/i.test(material.color || '')
      ? material.color.toLowerCase()
      : '#c7d0da';
  }
  const stored = state.facadeGateColors?.[elementId];
  if (stored && typeof stored === 'object') {
    for (const [id, color] of Object.entries(stored)) {
      if (/^#[0-9a-f]{6}$/i.test(color || '')) colors[id] = color.toLowerCase();
    }
  }
  return colors;
}

function facadeGateRowColors(row) {
  const elementId = row?.params?.elementId || 'gates';
  return {
    ...facadeGateElementColors(elementId),
    ...(row?.params?.gateColors && typeof row.params.gateColors === 'object'
      ? row.params.gateColors
      : {}),
  };
}

function isFacadeRowVisible(row) {
  if (!row || row.params?.hidden === true) return false;
  if (row.group && row.group.visible === false) return false;
  return true;
}

function facadeRowForSheet(sheet) {
  if (!sheet) return null;
  if (sheet.row) return sheet.row;
  if (Number.isInteger(sheet.rowIndex) && state.facadeRows?.[sheet.rowIndex]) {
    return state.facadeRows[sheet.rowIndex];
  }
  const parent = sheet.mesh?.parent || null;
  if (parent) {
    return (state.facadeRows || []).find((row) => row?.group === parent) || null;
  }
  return null;
}

function isFacadeSheetVisible(sheet) {
  if (!sheet || sheet.hidden === true) return false;
  const row = facadeRowForSheet(sheet);
  if (row) {
    if (!isFacadeRowVisible(row)) return false;
    if (Array.isArray(row.params?.hiddenSheets)
      && row.params.hiddenSheets.includes(sheet.index)) return false;
  }
  const mesh = sheet.mesh;
  if (mesh) {
    if (mesh.visible === false) return false;
    let node = mesh.parent;
    while (node && node !== facadeGroup) {
      if (node.visible === false) return false;
      node = node.parent;
    }
  }
  return true;
}

function facadeRowHasVisibleSheet(row) {
  if (!isFacadeRowVisible(row)) return false;
  const children = row.group?.children;
  if (!Array.isArray(children) || !children.length) return true;
  let hasSheet = false;
  for (const child of children) {
    const sheet = child?.userData?.facadeSheet;
    if (!sheet || child.userData?.facadeProxy) continue;
    hasSheet = true;
    if (isFacadeSheetVisible(sheet)) return true;
  }
  return !hasSheet;
}

function facadeModelBounds() {
  return new THREE.Box3().setFromObject(modelHolder);
}

function measureFacadeElement(element) {
  const object = element.object;
  if (!object) return null;
  object.updateWorldMatrix(true, true);
  const bbox = new THREE.Box3().setFromObject(object);
  if (bbox.isEmpty()) return null;
  const size = bbox.getSize(new THREE.Vector3());

  let verticalArea = 0;
  let topArea = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  object.traverse((child) => {
    if (!child.isMesh || !child.geometry?.attributes?.position) return;
    const position = child.geometry.attributes.position;
    const index = child.geometry.index;
    const total = Math.floor((index ? index.count : position.count) / 3);
    for (let triangle = 0; triangle < total; triangle += 1) {
      const ia = index ? index.getX(triangle * 3) : triangle * 3;
      const ib = index ? index.getX(triangle * 3 + 1) : triangle * 3 + 1;
      const ic = index ? index.getX(triangle * 3 + 2) : triangle * 3 + 2;
      a.fromBufferAttribute(position, ia).applyMatrix4(child.matrixWorld);
      b.fromBufferAttribute(position, ib).applyMatrix4(child.matrixWorld);
      c.fromBufferAttribute(position, ic).applyMatrix4(child.matrixWorld);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      cross.crossVectors(ab, ac);
      const doubleArea = cross.length();
      if (doubleArea < 1e-9) continue;
      const area = doubleArea * 0.5;
      const normalY = cross.y / doubleArea;
      if (normalY >= 0.55) topArea += area;
      else if (Math.abs(normalY) < 0.55) verticalArea += area;
    }
  });

  return {
    element,
    bbox,
    size,
    verticalArea,
    topArea,
    maxY: bbox.max.y,
  };
}

function isFacadeBlendeTarget(element) {
  const object = element?.object;
  if (!object || !isEffectivelyVisible(object)) return false;

  const bbox = new THREE.Box3().setFromObject(object);
  if (bbox.isEmpty()) return false;
  const size = bbox.getSize(new THREE.Vector3());
  if (size.y < 0.08 || size.y > 0.8) return false;

  // A Blende 440x120 is a long, shallow board. The short horizontal side is
  // its depth; the long side is the face the sheets are mounted on. The lower
  // height bound also accepts 120 mm boards, which some models use above the
  // vertical boards.
  const horizontal = [size.x, size.z].sort((a, b) => a - b);
  return horizontal[0] <= 0.25 && horizontal[1] >= 1;
}

function isFacadeDetailTarget(element) {
  const object = element?.object;
  if (!object || !isEffectivelyVisible(object)) return false;
  if (state.facadeConcreteTargets?.includes(element)) return false;

  const bbox = new THREE.Box3().setFromObject(object);
  if (bbox.isEmpty()) return false;
  const size = bbox.getSize(new THREE.Vector3());
  if (size.y < 1.0) return false;

  // A vertical board such as the 550 x 80 mm Blende: one narrow horizontal
  // side and one wide side. Walls and large panels are excluded by the upper
  // bound; the 70 mm Detail 1 wrap is meant for board-sized members.
  const horizontal = [size.x, size.z].sort((a, b) => a - b);
  return horizontal[0] >= 0.02 && horizontal[0] <= 0.2
    && horizontal[1] >= 0.3 && horizontal[1] <= 2.5;
}

function isFacadeDetail4Target(element) {
  const object = element?.object;
  if (!object || !isEffectivelyVisible(object)) return false;
  if (state.facadeConcreteTargets?.includes(element)) return false;

  const bbox = new THREE.Box3().setFromObject(object);
  if (bbox.isEmpty()) return false;
  const size = bbox.getSize(new THREE.Vector3());
  if (size.y < 1.0) return false;

  // A 60x40 (or 68x48) garage post: both horizontal sides are narrow.
  const horizontal = [size.x, size.z].sort((a, b) => a - b);
  return horizontal[0] >= 0.02 && horizontal[0] <= 0.2
    && horizontal[1] >= 0.02 && horizontal[1] <= 0.2;
}

function prepareFacadeTargets() {
  const concretePattern = /beton|concrete|platte|floor/i;
  // Torblechkappe also accepts floor/slab layers whose names are not English or
  // German, for example the Lithuanian `SS Grindys` / `Pamatas` layers in Essen.
  const torblechConcretePattern = /beton|concrete|platte|plate|floor|decke|boden|slab|grind|pamat|estrich|fundament/i;
  const topPattern = /dach|roof|wand|koppelpfett|pfett|purlin|rafter|sparren|balken|beam|trГ¤ger|traeger|joist/i;
  const wallPattern = /wand|wall/i;
  const purlinPattern = /koppelpfett|pfett|purlin|rafter|sparren|balken|beam|trГ¤ger|traeger|joist/i;

  state.facadeConcreteTargets = state.elements.filter((element) =>
    concretePattern.test(element.group?.label || '') || concretePattern.test(element.name));
  state.facadePurlinTargets = state.elements.filter((element) =>
    purlinPattern.test(element.group?.label || ''));
  state.facadeTargets = state.elements.filter((element) =>
    topPattern.test(element.group?.label || ''));
  state.facadeWallTargets = state.elements.filter((element) =>
    wallPattern.test(element.group?.label || ''));

  const knownWalls = state.facadeWallTargets.length > 0;
  // A handful of named beams is not enough to trust the name heuristic; in
  // that case the geometric fallback below adds every beam-like element.
  const knownRoof = state.facadePurlinTargets.length >= 4;
  const knownConcrete = state.facadeConcreteTargets.length > 0;
  const unknownTargets = !knownWalls || !knownRoof || !knownConcrete;
  const measured = unknownTargets
    ? state.elements
      .filter((element) => !state.facadeConcreteTargets.includes(element))
      .map(measureFacadeElement)
      .filter(Boolean)
    : [];

  if (!knownConcrete) {
    const concreteCandidates = measured
      .filter((item) => item.maxY <= state.groundY + 1.5 && item.size.y < 1.5 && item.topArea >= 1.0)
      .sort((a, b) => b.topArea - a.topArea);
    state.facadeConcreteTargets = concreteCandidates.map((item) => item.element);
  }

  // Torblechkappe alone gets the broader list, so base rows, walls, curbs and
  // every other facade tool keep using the unmodified concrete targets.
  const concreteSet = new Set(state.facadeConcreteTargets);
  state.facadeTorblechConcreteTargets = state.elements.filter((element) =>
    concreteSet.has(element)
    || torblechConcretePattern.test(element.group?.label || '')
    || torblechConcretePattern.test(element.name));

  if (!knownWalls) {
    const candidates = measured
      .filter((item) => item.size.y >= 1.2 && item.verticalArea >= 2.0)
      .sort((a, b) => b.verticalArea - a.verticalArea);
    state.facadeWallTargets = candidates.map((item) => item.element);
  }

  if (!knownRoof) {
    const wallSet = new Set(state.facadeWallTargets);
    const candidates = measured
      .filter((item) => !wallSet.has(item.element))
      .filter((item) => item.maxY > state.groundY + 1.0 && item.topArea >= 0.1)
      .sort((a, b) => b.topArea - a.topArea);
    const beams = new Set(state.facadePurlinTargets);
    for (const item of candidates) beams.add(item.element);
    state.facadePurlinTargets = [...beams];
  }

  if (!state.facadeTargets.length) {
    state.facadeTargets = state.elements.filter((element) =>
      !state.facadeConcreteTargets.includes(element));
  }
  if (!state.facadeWallTargets.length) {
    const wallSet = new Set(state.facadeWallTargets);
    state.facadeWallTargets = state.facadeTargets.filter((element) => !wallSet.has(element));
  }

  for (const element of [
    ...state.facadeTargets,
    ...state.facadeWallTargets,
    ...state.facadeConcreteTargets,
    ...state.facadeTorblechConcreteTargets,
    ...state.facadePurlinTargets,
  ]) {
    element.object?.updateWorldMatrix(true, true);
  }

  state.facadeBlendeTargets = state.elements.filter(isFacadeBlendeTarget);
  state.facadeDetailTargets = state.elements.filter(isFacadeDetailTarget);
  state.facadeDetail4Targets = state.elements.filter(isFacadeDetail4Target);

  state.facadePurlinTopY = null;
  if (state.facadePurlinTargets.length) {
    const box = new THREE.Box3();
    for (const element of state.facadePurlinTargets) {
      box.expandByObject(element.object);
    }
    if (!box.isEmpty()) state.facadePurlinTopY = box.max.y;
  }

  state.facadePurlinSamples = collectFacadeTopSamples(state.facadePurlinTargets);
  state.facadeWallSamples = collectFacadeTopSamples(state.facadeWallTargets);
  state.facadePurlinAxis = computeFacadePurlinAxis();
}

function computeFacadePurlinAxis() {
  const targets = state.facadePurlinTargets || [];
  if (!targets.length) return null;

  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  let xWeight = 0;
  let zWeight = 0;

  for (const element of targets) {
    if (!element.object) continue;
    box.setFromObject(element.object);
    if (box.isEmpty()) continue;
    box.getSize(size);
    if (size.x >= size.z * 1.2) xWeight += size.x;
    else if (size.z >= size.x * 1.2) zWeight += size.z;
  }

  if (xWeight || zWeight) {
    return xWeight >= zWeight ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  }
  return null;
}

function facadeRaycast(origin, direction, elements) {
  if (!elements.length) return [];
  facadeRaycaster.set(origin, direction);
  facadeRaycaster.near = 0;
  facadeRaycaster.far = 1e6;
  return facadeRaycaster.intersectObjects(elements.map((element) => element.object), true);
}

function facadeElementForHit(hit) {
  if (hit.batchId !== undefined && state.elementByBatch) {
    const element = state.elementByBatch.get(hit.object)?.[hit.batchId];
    if (element) return element;
  }

  let node = hit.object;
  while (node && node !== modelHolder && node !== modelSources) {
    const element = state.elementByObject?.get(node);
    if (element) return element;
    node = node.parent;
  }
  return null;
}

function facadePointerRay(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;
  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  return facadeRaycaster.ray.clone();
}

function pickFacadePoint(clientX, clientY, options = {}) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  const pointer = new THREE.Vector2(x, y);
  facadeRaycaster.setFromCamera(pointer, camera);

  const hitFrom = (targets) => {
    if (!targets.length) return null;
    const hits = facadeRaycaster.intersectObjects(targets, true);
    for (const rawHit of hits) {
      if (!rawHit.face) continue;
      const element = facadeElementForHit(rawHit);
      if (element && state.facadeConcreteTargets?.includes(element)) continue;

      const resolved = resolveBatchedHit(rawHit);
      if (!resolved.object?.isMesh || !resolved.face) continue;

      const normal = resolved.face.normal.clone();
      normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
      if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) continue;
      if (Math.abs(normal.y) > 0.55) continue;

      const point = rawHit.point.clone();
      if (normal.dot(camera.position.clone().sub(point)) < 0) normal.negate();

      const snapped = snapRulerPointDetailed(resolved, clientX, clientY);
      return { point: snapped.point, normal, element, kind: snapped.kind, hit: resolved };
    }
    return null;
  };

  // Manual wall placement can start on any visible non-concrete element,
  // including beams and boards in front of a wall, not only wall groups.
  if (options?.anyElementFirst === true) {
    const anyHit = hitFrom(elementPickTargets());
    if (anyHit) return anyHit;
  }

  const wallTargets = (state.facadeWallTargets || [])
    .filter((element) => element.object && isEffectivelyVisible(element.object))
    .map((element) => element.object);
  const wallHit = hitFrom(wallTargets);
  if (wallHit) return wallHit;

  // Fallback for models whose wall groups are not recognizable by name/geometry.
  return hitFrom(elementPickTargets());
}

function pickFacadeBasePoint(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const wallTargets = (state.facadeWallTargets || [])
    .filter((element) => element.object && isEffectivelyVisible(element.object))
    .map((element) => element.object);
  const concreteTargets = (state.facadeConcreteTargets || [])
    .filter((element) => element.object && isEffectivelyVisible(element.object))
    .map((element) => element.object);
  const targets = [...new Set([...wallTargets, ...concreteTargets])];
  if (!targets.length) return null;

  const hits = facadeRaycaster.intersectObjects(targets, true);
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const element = facadeElementForHit(rawHit);
    const isConcrete = Boolean(element && state.facadeConcreteTargets?.includes(element));
    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;

    const normal = resolved.face.normal.clone();
    normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
    if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) continue;
    if (!isConcrete && Math.abs(normal.y) > 0.55) continue;

    const point = rawHit.point.clone();
    if (normal.dot(camera.position.clone().sub(point)) < 0) normal.negate();

    const snapped = snapFacadeEdgePoint(resolved, clientX, clientY);
    const snapOffset = Math.abs(snapped.point.clone().sub(rawHit.point).dot(normal));
    const snapDistance = snapped.point.distanceTo(rawHit.point);
    const useSnap = snapOffset <= 0.35 && snapDistance <= 0.75;
    return {
      point: useSnap ? snapped.point : rawHit.point.clone(),
      normal,
      element,
      kind: useSnap ? snapped.kind : (isConcrete ? 'concrete' : 'surface'),
      hit: resolved,
      concrete: isConcrete,
    };
  }

  return null;
}

function pickFacadeBlendePoint(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  // BSH1/BSH4 can be placed on any visible timber, not only Blende-shaped
  // boards: every non-concrete model element is a candidate.
  const targets = elementPickTargets();
  if (!targets.length) return null;

  const hits = facadeRaycaster.intersectObjects([...new Set(targets)], true);
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const element = facadeElementForHit(rawHit);
    if (!element || state.facadeConcreteTargets?.includes(element)) continue;

    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;

    const bbox = new THREE.Box3().setFromObject(element.object);
    if (bbox.isEmpty()) continue;
    const size = bbox.getSize(new THREE.Vector3());

    const normal = resolved.face.normal.clone();
    normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
    if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) continue;
    if (Math.abs(normal.y) > 0.55) continue;
    normal.y = 0;
    if (normal.lengthSq() < 1e-8) continue;
    normal.normalize();

    // Only the long front/back faces are usable; the small end caps would
    // start a row across the board instead of along it.
    const board = facadeTopCapBoardFrame(resolved.object);
    const longAxis = board?.axis?.clone?.()
      || (size.x >= size.z ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1));
    longAxis.y = 0;
    if (longAxis.lengthSq() < 1e-8) continue;
    longAxis.normalize();
    if (Math.abs(normal.dot(longAxis)) > 0.35) continue;

    const point = rawHit.point.clone();
    if (normal.dot(camera.position.clone().sub(point)) < 0) normal.negate();

    const snapped = snapFacadeEdgePoint(resolved, clientX, clientY);
    const snapOffset = Math.abs(snapped.point.clone().sub(rawHit.point).dot(normal));
    const snapDistance = snapped.point.distanceTo(rawHit.point);
    const useSnap = snapOffset <= 0.35 && snapDistance <= 0.75;
    return {
      point: useSnap ? snapped.point : rawHit.point.clone(),
      normal,
      element,
      kind: useSnap ? snapped.kind : 'surface',
      hit: resolved,
      boardBox: bbox,
    };
  }

  return null;
}

function pickFacadeDetailPoint(clientX, clientY, targets, broadFaceOnly = false) {
  if (!state.hasModel) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const objects = (targets || [])
    .filter((element) => element.object && isEffectivelyVisible(element.object))
    .map((element) => element.object);
  if (!objects.length) return null;

  const hits = facadeRaycaster.intersectObjects([...new Set(objects)], true);
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const element = facadeElementForHit(rawHit);
    if (!element || !targets?.includes(element)) continue;
    if (state.facadeConcreteTargets?.includes(element)) continue;

    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;

    const bbox = new THREE.Box3().setFromObject(element.object);
    if (bbox.isEmpty()) continue;

    const normal = resolved.face.normal.clone();
    normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
    if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) continue;
    if (broadFaceOnly) {
      if (Math.abs(normal.y) > 0.55) continue;
      normal.y = 0;
      if (normal.lengthSq() < 1e-8) continue;
      normal.normalize();
      // Only the wide front/back faces can define the wrap frame. The narrow
      // side faces would make the top run cross the board instead of span it.
      const size = bbox.getSize(new THREE.Vector3());
      const longAxis = size.x >= size.z
        ? new THREE.Vector3(1, 0, 0)
        : new THREE.Vector3(0, 0, 1);
      if (Math.abs(normal.dot(longAxis)) > 0.35) continue;
    }

    const point = rawHit.point.clone();
    if (normal.dot(camera.position.clone().sub(point)) < 0) normal.negate();

    const snapped = snapFacadeEdgePoint(resolved, clientX, clientY);
    const snapOffset = Math.abs(snapped.point.clone().sub(rawHit.point).dot(normal));
    const snapDistance = snapped.point.distanceTo(rawHit.point);
    const useSnap = snapOffset <= 0.35 && snapDistance <= 0.75;
    return {
      point: useSnap ? snapped.point : rawHit.point.clone(),
      normal,
      element,
      kind: useSnap ? snapped.kind : 'surface',
      hit: resolved,
      boardBox: bbox,
    };
  }

  return null;
}

function pickFacadeDetailFramePoint(clientX, clientY) {
  return pickFacadeDetailPoint(clientX, clientY, state.facadeDetailTargets, true);
}

function pickFacadeDetailSpanPoint(clientX, clientY) {
  return pickFacadeDetailPoint(clientX, clientY, state.facadeDetailTargets, false);
}

function pickFacadeDetail4Point(clientX, clientY) {
  return pickFacadeDetailPoint(clientX, clientY, state.facadeDetail4Targets, false);
}

function pickFacadeGateWoodPoint(clientX, clientY) {
  if (!state.hasModel) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const targets = elementPickTargets();
  if (!targets.length) return null;

  const hits = facadeRaycaster.intersectObjects(targets, true);
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const element = facadeElementForHit(rawHit);
    if (!element || !element.object) continue;
    if (!element.object.visible || !isEffectivelyVisible(element.object)) continue;
    if (state.facadeConcreteTargets?.includes(element)) continue;

    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;

    const bbox = new THREE.Box3().setFromObject(element.object);
    if (bbox.isEmpty()) continue;

    const normal = resolved.face.normal.clone();
    normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
    if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) continue;
    if (Math.abs(normal.y) > 0.55) continue;
    normal.y = 0;
    if (normal.lengthSq() < 1e-8) continue;
    normal.normalize();

    const point = rawHit.point.clone();
    if (normal.dot(camera.position.clone().sub(point)) < 0) normal.negate();

    return {
      point,
      normal,
      element,
      hit: resolved,
      boardBox: bbox,
    };
  }

  return null;
}

function pickFacadeBaseSnap(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const targets = [
    ...(state.facadeWallTargets || []),
    ...(state.facadeConcreteTargets || []),
    ...(state.facadePurlinTargets || []),
  ]
    .filter((element) => element.object && isEffectivelyVisible(element.object))
    .map((element) => element.object);
  if (!targets.length) return null;

  const hits = facadeRaycaster.intersectObjects([...new Set(targets)], true);
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;
    const snapped = snapFacadeEdgePoint(resolved, clientX, clientY);
    if (snapped.kind !== 'vertex' && snapped.kind !== 'edge') return null;
    return {
      point: snapped.point,
      kind: snapped.kind,
      element: facadeElementForHit(rawHit),
      hit: resolved,
    };
  }
  return null;
}

function pickFacadeBlendeSnap(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const candidates = [
    ...(state.facadeWallTargets || []),
    ...(state.facadePurlinTargets || []),
  ];
  if (!candidates.length) {
    candidates.push(...(state.facadeTargets || []).filter(
      (element) => !state.facadeConcreteTargets?.includes(element),
    ));
  }
  const targets = candidates
    .filter((element) => element.object && isEffectivelyVisible(element.object))
    .map((element) => element.object);
  if (!targets.length) return null;

  const hits = facadeRaycaster.intersectObjects([...new Set(targets)], true);
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;
    const snapped = snapFacadeEdgePoint(resolved, clientX, clientY);
    if (snapped.kind !== 'vertex' && snapped.kind !== 'edge') return null;
    return {
      point: snapped.point,
      kind: snapped.kind,
      element: facadeElementForHit(rawHit),
      hit: resolved,
    };
  }
  return null;
}

function pickFacadeBoardEdgePoint(clientX, clientY, edge = 'top') {
  if (!state.hasModel) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  const element = pickElementAt(clientX, clientY);
  if (!element || state.facadeConcreteTargets?.includes(element)) return null;

  const bbox = new THREE.Box3().setFromObject(element.object);
  if (bbox.isEmpty()) return null;
  const size = bbox.getSize(new THREE.Vector3());
  const edgeY = edge === 'bottom' ? bbox.min.y : bbox.max.y;
  if (size.y < 0.01) return null;
  if (Math.max(size.x, size.z) < 0.25) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  facadeRaycaster.near = 0;
  facadeRaycaster.far = 1e6;
  const hits = facadeRaycaster.intersectObject(element.object, true);

  let hitPoint = null;
  let normal = new THREE.Vector3(0, 1, 0);
  let resolvedHit = null;
  let kind = 'surface';
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;
    hitPoint = rawHit.point.clone();
    resolvedHit = resolved;
    normal = resolved.face.normal.clone();
    normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
    if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) {
      normal.set(0, 1, 0);
    } else if (normal.dot(camera.position.clone().sub(hitPoint)) < 0) {
      normal.negate();
    }
    break;
  }
  if (!hitPoint) hitPoint = pickScenePointAt(clientX, clientY);
  if (!hitPoint) return null;

  // Any point on the timber is accepted: the cap always sits on its top (or
  // bottom) edge, so tall posts and beams no longer have to be clicked within
  // a narrow band near the edge.
  if (resolvedHit) {
    const snapped = snapFacadeEdgePoint(resolvedHit, clientX, clientY);
    const snapOffset = Math.abs(snapped.point.clone().sub(hitPoint).dot(normal));
    const snapDistance = snapped.point.distanceTo(hitPoint);
    const snappedNearEdge = edge === 'bottom'
      ? snapped.point.y <= edgeY + 0.35
      : snapped.point.y >= edgeY - 0.35;
    if (snapOffset <= 0.35 && snapDistance <= 0.75 && snappedNearEdge) {
      hitPoint = snapped.point.clone();
      kind = snapped.kind;
    }
  }

  // True board direction from the timber itself (world-aligned bounding boxes
  // are wrong for rotated boards), plus the side of the board that was clicked
  // so cap profiles can point that way.
  const board = facadeTopCapBoardFrame(resolvedHit?.object || element.object);
  const longAxis = board?.axis?.clone?.()
    || (size.x >= size.z ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1));
  longAxis.y = 0;
  if (longAxis.lengthSq() < 1e-8) return null;
  longAxis.normalize();
  const perpendicular = new THREE.Vector3(-longAxis.z, 0, longAxis.x);
  // The clicked face decides the side: a click on the front/back face points
  // the profile that way. A top-face click is ambiguous and keeps the caller's
  // default.
  const horizontalNormal = normal.clone();
  horizontalNormal.y = 0;
  let sideDirection = null;
  if (horizontalNormal.lengthSq() > 0.25) {
    horizontalNormal.normalize();
    sideDirection = perpendicular.dot(horizontalNormal) < 0
      ? perpendicular.clone().negate()
      : perpendicular.clone();
  }

  return {
    point: hitPoint,
    normal,
    element,
    kind,
    edge,
    edgeY,
    hit: resolvedHit,
    boardBox: bbox,
    topY: bbox.max.y,
    bottomY: bbox.min.y,
    longAxis,
    sideDirection,
  };
}

function pickFacadeCapPoint(clientX, clientY) {
  return pickFacadeBoardEdgePoint(clientX, clientY, 'top');
}

function pickFacadeUnderPoint(clientX, clientY) {
  return pickFacadeBoardEdgePoint(clientX, clientY, 'bottom');
}

function facadeFrontNormal() {
  const sum = new THREE.Vector3();
  for (const row of state.facadeRows || []) {
    if (!facadeRowHasVisibleSheet(row)) continue;
    const params = row.params || {};
    if (params.kind && params.kind !== 'wall') continue;
    const normal = new THREE.Vector3().fromArray(params.axisZ || []);
    normal.y = 0;
    if (normal.lengthSq() < 1e-8) continue;
    normal.normalize();
    const weight = Number.isFinite(Number(params.length)) ? Number(params.length) : 1;
    sum.addScaledVector(normal, Math.max(weight, 0.1));
  }
  if (sum.lengthSq() < 1e-8) return null;
  return sum.normalize();
}

function pickFacadeRoofPoint(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const purlinOnly = (state.facadePurlinTargets || []).length >= 4;
  const targets = purlinOnly
    ? elementPickTargets()
    : [...new Set([
      ...(state.facadePurlinTargets || []),
      ...(state.facadeTargets || []),
    ])]
      .filter((element) => element?.object && isEffectivelyVisible(element.object))
      .map((element) => element.object);
  if (!targets.length) return null;

  const hits = facadeRaycaster.intersectObjects(targets, true);
  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const element = facadeElementForHit(rawHit);
    if (purlinOnly && (!element || !state.facadePurlinTargets?.includes(element))) {
      // The first visible surface is OSB, a wall, bracing, or concrete. Do not
      // look through it for a purlin behind.
      return null;
    }
    if (element && state.facadeConcreteTargets?.includes(element)) continue;

    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;

    const isBeam = Boolean(element && state.facadePurlinTargets?.includes(element));
    const normal = resolved.face.normal.clone();
    normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
    if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) continue;
    if (!isBeam && normal.y < 0.2) continue;
    if (normal.dot(camera.position.clone().sub(rawHit.point)) < 0) normal.negate();

    const snapped = snapRulerPointDetailed(resolved, clientX, clientY);
    // Reject a snap that jumped to another surface (for example a wall corner
    // below the roof) or moved too far in world space at a zoomed-out view.
    const snapOffset = Math.abs(snapped.point.clone().sub(rawHit.point).dot(normal));
    const snapDistance = snapped.point.distanceTo(rawHit.point);
    const useSnap = snapOffset <= 0.35 && snapDistance <= 0.75;
    const point = useSnap ? snapped.point : rawHit.point.clone();
    return {
      point,
      normal,
      element,
      kind: useSnap ? snapped.kind : 'surface',
      hit: resolved,
      beam: isBeam,
    };
  }

  return null;
}

function facadeConcreteHitY(point, light = false) {
  const targets = state.facadeConcreteTargets || [];
  if (!targets.length) return null;

  const offsets = [[0, 0]];
  const radii = light ? [0.1] : [0.05, 0.1, 0.2, 0.3];
  const directions = light
    ? [[1, 0], [-1, 0], [0, 1], [0, -1]]
    : [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [1, 1], [1, -1], [-1, 1], [-1, -1],
    ];
  for (const radius of radii) {
    for (const [x, z] of directions) {
      const length = Math.hypot(x, z);
      offsets.push([x / length * radius, z / length * radius]);
    }
  }

  const origin = new THREE.Vector3();
  for (const [dx, dz] of offsets) {
    origin.set(point.x + dx, point.y + 0.01, point.z + dz);
    const hits = facadeRaycast(origin, facadeDown, targets);
    if (hits.length) return hits[0].point.y;
  }

  const bounds = facadeModelBounds();
  for (const [dx, dz] of offsets) {
    origin.set(point.x + dx, bounds.max.y + 1, point.z + dz);
    const fallback = facadeRaycast(origin, facadeDown, targets);
    if (fallback.length) return fallback[0].point.y;
  }

  return null;
}

function findFacadeConcreteY(point, light = false) {
  return facadeConcreteHitY(point, light) ?? state.groundY;
}

function facadeTorblechConcreteHitY(point) {
  const targets = state.facadeTorblechConcreteTargets || [];
  if (!targets.length) return null;

  const offsets = [[0, 0]];
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    offsets.push([dx * 0.1, dz * 0.1]);
  }

  const origin = new THREE.Vector3();
  for (const [dx, dz] of offsets) {
    origin.set(point.x + dx, point.y + 0.01, point.z + dz);
    const hits = facadeRaycast(origin, facadeDown, targets);
    if (hits.length) return hits[0].point.y;
  }

  // A gap or overhang can hide the concrete from the point itself. Keep the
  // highest concrete surface that still lies below the board point; a slab
  // above the reference point is never a valid floor.
  const bounds = facadeModelBounds();
  for (const [dx, dz] of offsets) {
    origin.set(point.x + dx, bounds.max.y + 1, point.z + dz);
    const fallback = facadeRaycast(origin, facadeDown, targets)
      .find((hit) => hit.point.y <= point.y + 0.01);
    if (fallback) return fallback.point.y;
  }

  return null;
}

function findFacadeTorblechConcreteY(point) {
  return facadeTorblechConcreteHitY(point) ?? findFacadeConcreteY(point);
}

function buildFacadeBottomProfile(origin, axisX, length, offset) {
  if (!(state.facadeConcreteTargets || []).length || !(length >= 0.2)) return null;

  const sampleY = facadeModelBounds().max.y + 1;
  const count = Math.max(2, Math.min(400, Math.ceil(length / 0.25) + 1));
  const step = length / (count - 1);
  const samples = [];
  const point = new THREE.Vector3();

  for (let index = 0; index < count; index += 1) {
    const t = index * step;
    point.set(
      origin.x + axisX.x * t,
      sampleY,
      origin.z + axisX.z * t,
    );
    const hit = facadeConcreteHitY(point, true);
    samples.push({ t, y: hit === null ? null : hit + offset });
  }

  // A row may end slightly outside the curb/slab. Do not drop the sheet to
  // the ground there: continue the nearest curb level to the row end.
  const fallback = state.groundY + offset;
  for (let index = 0; index < samples.length; index += 1) {
    if (samples[index].y !== null) continue;
    let left = null;
    let right = null;
    for (let probe = index - 1; probe >= 0; probe -= 1) {
      if (samples[probe].y !== null) { left = samples[probe].y; break; }
    }
    for (let probe = index + 1; probe < samples.length; probe += 1) {
      if (samples[probe].y !== null) { right = samples[probe].y; break; }
    }
    samples[index].y = left ?? right ?? fallback;
  }

  for (let index = 0; index < samples.length - 1; index += 1) {
    if (samples[index].y >= samples[index + 1].y - 0.1) break;
    samples[index].y = samples[index + 1].y;
  }
  for (let index = samples.length - 1; index > 0; index -= 1) {
    if (samples[index].y >= samples[index - 1].y - 0.1) break;
    samples[index].y = samples[index - 1].y;
  }

  const stepped = [];
  for (let index = 0; index < samples.length; index += 1) {
    const sample = samples[index];
    if (index > 0) {
      const previous = samples[index - 1];
      const dt = sample.t - previous.t;
      const dy = sample.y - previous.y;
      if (Math.abs(dy) > 0.1 && dt <= 1) {
        const stepT = refineFacadeCurbStep(
          origin, axisX, sampleY, previous.t, sample.t, previous.y, sample.y, offset,
        );
        if (stepped.length && Math.abs(stepped[stepped.length - 1].t - previous.t) < 1e-9) {
          stepped.pop();
        }
        stepped.push({ t: Math.max(previous.t, stepT - 0.001), y: previous.y });
        stepped.push({ t: Math.min(sample.t, stepT + 0.001), y: sample.y });
        continue;
      }
    }
    stepped.push(sample);
  }

  const kept = [stepped[0]];
  for (let index = 1; index < stepped.length; index += 1) {
    const previous = kept[kept.length - 1];
    const sample = stepped[index];
    if (Math.abs(sample.y - previous.y) <= 0.005) continue;
    const before = stepped[index - 1];
    if (before.t > previous.t + 1e-6) kept.push(before);
    kept.push(sample);
  }

  const last = stepped[stepped.length - 1];
  if (last.t > kept[kept.length - 1].t + 1e-6) kept.push(last);
  else kept[kept.length - 1] = last;

  return kept.length >= 2 ? kept : null;
}

function facadeHorizontalDistanceToRow(x, z, row) {
  if (!Array.isArray(row?.origin) || !Array.isArray(row?.axisX)) return Infinity;
  const span = Number(row.axisX[0]) ** 2 + Number(row.axisX[2]) ** 2;
  const length = Number(row.length);
  if (!(span > 1e-8) || !Number.isFinite(length) || length < 0.2) return Infinity;
  let t = ((x - row.origin[0]) * row.axisX[0]
    + (z - row.origin[2]) * row.axisX[2]) / span;
  t = THREE.MathUtils.clamp(t, 0, length);
  return Math.hypot(
    x - (row.origin[0] + row.axisX[0] * t),
    z - (row.origin[2] + row.axisX[2] * t),
  );
}

// Projects saved before the curb sampling fix stored the lower concrete slab
// under some wall rows. Re-sample the raw curb geometry once on restore and
// lift only the rows that sit below their local curb; rows already at or above
// the curb are left alone.
function refreshFacadeCurbBottoms(rows) {
  if (!Array.isArray(rows) || !rows.length) return rows;
  if (!(state.facadeConcreteTargets || []).length) return rows;

  const walls = [];
  for (const row of rows) {
    if (!row || row.elementId !== 'wandtrapezblech' || row.kind) continue;
    const origin = new THREE.Vector3().fromArray(row.origin || []);
    const axisX = new THREE.Vector3().fromArray(row.axisX || []);
    const length = Number(row.length);
    if (!Number.isFinite(length) || length < 0.2 || axisX.lengthSq() < 1e-8) continue;
    axisX.normalize();
    const offset = Number.isFinite(Number(row.offset))
      ? Number(row.offset)
      : state.facadeOffset;
    const profile = buildFacadeBottomProfile(
      new THREE.Vector3(origin.x, 0, origin.z), axisX, length, offset,
    );
    if (!profile?.length) continue;
    const bottom = Math.min(...profile.map((point) => point.y));
    const current = Number(row.bottomY);
    if (Number.isFinite(current) && bottom > current + 0.002) {
      row.bottomProfile = profile;
      row.bottomY = bottom;
      row.origin = [origin.x, bottom, origin.z];
    }
    walls.push(row);
  }

  for (const row of rows) {
    if (!row || row.elementId !== 'profil-aussenecke' || row.kind !== 'blende') continue;
    const origin = new THREE.Vector3().fromArray(row.origin || []);
    let target = Infinity;
    for (const wall of walls) {
      if (facadeHorizontalDistanceToRow(origin.x, origin.z, wall) > 1.0) continue;
      const bottom = Number(wall.bottomY);
      if (Number.isFinite(bottom)) target = Math.min(target, bottom);
    }
    if (!Number.isFinite(target)) continue;
    const current = Number(row.bottomY);
    const rowHeight = Number(row.rowHeight);
    if (!Number.isFinite(current) || !Number.isFinite(rowHeight)) continue;
    if (target <= current + 0.002 || rowHeight - (target - current) < 0.2) continue;
    const delta = target - current;
    row.bottomY = target;
    row.origin = [origin.x, origin.y + delta, origin.z];
    row.rowHeight = rowHeight - delta;
  }

  return rows;
}

function refineFacadeCurbStep(
  origin, axisX, sampleY, tBefore, tAfter, yBefore, yAfter, offset,
) {
  if (!(tAfter > tBefore + 1e-6)) return (tBefore + tAfter) / 2;

  let low = tBefore;
  let high = tAfter;
  const point = new THREE.Vector3();

  for (let iteration = 0; iteration < 12; iteration += 1) {
    const middle = (low + high) / 2;
    point.set(
      origin.x + axisX.x * middle,
      sampleY,
      origin.z + axisX.z * middle,
    );
    const hit = facadeConcreteHitY(point, true);
    if (hit === null) {
      high = middle;
      continue;
    }
    const y = hit + offset;
    if (Math.abs(y - yBefore) <= Math.abs(y - yAfter)) low = middle;
    else high = middle;
  }

  return (low + high) / 2;
}

function facadeBottomAt(profile, t, fallback) {
  if (!profile?.length) return fallback;
  if (t <= profile[0].t) return profile[0].y;
  const last = profile[profile.length - 1];
  if (t >= last.t) return last.y;

  let low = 0;
  let high = profile.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (profile[middle].t <= t) low = middle;
    else high = middle;
  }

  const start = profile[low];
  const end = profile[high];
  const span = end.t - start.t;
  if (span <= 1e-6) return end.y;
  return start.y + (end.y - start.y) * ((t - start.t) / span);
}

function facadeBottomSegments(profile, startT, endT, fallback) {
  const points = [{ t: startT, y: facadeBottomAt(profile, startT, fallback) }];
  for (const point of profile || []) {
    if (point.t > startT + 1e-6 && point.t < endT - 1e-6) points.push(point);
  }
  points.push({ t: endT, y: facadeBottomAt(profile, endT, fallback) });

  const segments = [];
  let segmentStart = points[0].t;
  let segmentStartY = points[0].y;
  let previous = points[0];

  for (let index = 1; index < points.length; index += 1) {
    const next = points[index];
    const dt = next.t - previous.t;
    const dy = next.y - previous.y;
    if (dt > 1e-6 && Math.abs(dy) > 0.1 && dt <= 1) {
      if (previous.t > segmentStart + 1e-6) {
        segments.push({
          start: segmentStart,
          end: previous.t,
          yStart: segmentStartY,
          yEnd: previous.y,
        });
      }
      segmentStart = previous.t;
      segmentStartY = next.y;
    }
    previous = next;
  }

  if (endT > segmentStart + 1e-6) {
    segments.push({
      start: segmentStart,
      end: endT,
      yStart: segmentStartY,
      yEnd: facadeBottomAt(profile, endT, fallback),
    });
  }

  return segments;
}

function buildFacadeBottomClipPlane(origin, axisX, axisY, startT, endT, yStart, yEnd) {
  if (Math.abs(yEnd - yStart) < 1e-4) {
    return new THREE.Plane(new THREE.Vector3(0, 1, 0), -yStart);
  }

  const dt = endT - startT;
  const dy = yEnd - yStart;
  const normal = new THREE.Vector3()
    .addScaledVector(axisX, dy)
    .addScaledVector(axisY, -dt)
    .normalize();
  const point = new THREE.Vector3(
    origin.x + axisX.x * startT,
    yStart,
    origin.z + axisX.z * startT,
  );
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
  const probe = point.clone().addScaledVector(new THREE.Vector3(0, 1, 0), 0.01);
  if (plane.distanceToPoint(probe) < 0) plane.negate();
  return plane;
}

function collectFacadeTopSamples(targets = state.facadePurlinTargets) {
  const list = targets || [];
  const samples = [];
  if (!list.length) return samples;

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const edgeA = new THREE.Vector3();
  const edgeB = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const center = new THREE.Vector3();

  for (const element of list) {
    const object = element.object;
    if (!object) continue;
    object.updateWorldMatrix(true, true);

    object.traverse((child) => {
      if (!child.isMesh || !child.geometry?.attributes?.position) return;
      const geometry = child.geometry;
      const position = geometry.attributes.position;
      const index = geometry.index;
      const triangleCount = Math.floor((index ? index.count : position.count) / 3);

      for (let triangle = 0; triangle < triangleCount; triangle += 1) {
        const ia = index ? index.getX(triangle * 3) : triangle * 3;
        const ib = index ? index.getX(triangle * 3 + 1) : triangle * 3 + 1;
        const ic = index ? index.getX(triangle * 3 + 2) : triangle * 3 + 2;

        a.fromBufferAttribute(position, ia).applyMatrix4(child.matrixWorld);
        b.fromBufferAttribute(position, ib).applyMatrix4(child.matrixWorld);
        c.fromBufferAttribute(position, ic).applyMatrix4(child.matrixWorld);
        edgeA.subVectors(b, a);
        edgeB.subVectors(c, a);
        normal.crossVectors(edgeA, edgeB);
        if (normal.lengthSq() < 1e-12) continue;
        normal.normalize();
        if (normal.y < 0.55) continue;

        center.copy(a).add(b).add(c).multiplyScalar(1 / 3);
        samples.push({ x: center.x, y: center.y, z: center.z });
      }
    });
  }

  return samples;
}

function buildFacadePurlinPlane(origin, axisX, length, bottomY) {
  const samples = state.facadePurlinSamples || [];
  if (!samples.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();

  const maxPerp = 8;
  const margin = 0.5;
  const points = [];
  let meanX = 0;
  let meanY = 0;
  let meanZ = 0;

  for (const sample of samples) {
    if (sample.y < bottomY + 0.5) continue;

    const dx = sample.x - origin.x;
    const dz = sample.z - origin.z;
    const t = dx * axis.x + dz * axis.y;
    if (t < -margin || t > length + margin) continue;

    const perp = Math.abs(dx * axis.y - dz * axis.x);
    if (perp > maxPerp) continue;

    points.push(sample);
    meanX += sample.x;
    meanY += sample.y;
    meanZ += sample.z;
  }

  if (points.length < 4) return null;
  meanX /= points.length;
  meanY /= points.length;
  meanZ /= points.length;

  let sumXX = 0;
  let sumZZ = 0;
  let sumXZ = 0;
  let sumXY = 0;
  let sumZY = 0;

  for (const point of points) {
    const dx = point.x - meanX;
    const dy = point.y - meanY;
    const dz = point.z - meanZ;
    sumXX += dx * dx;
    sumZZ += dz * dz;
    sumXZ += dx * dz;
    sumXY += dx * dy;
    sumZY += dz * dy;
  }

  const determinant = sumXX * sumZZ - sumXZ * sumXZ;
  let slopeX = 0;
  let slopeZ = 0;

  if (Math.abs(determinant) > Math.max(1e-8, sumXX * sumZZ * 1e-7)) {
    slopeX = (sumXY * sumZZ - sumZY * sumXZ) / determinant;
    slopeZ = (sumZY * sumXX - sumXY * sumXZ) / determinant;
  } else if (sumZZ > 1e-8) {
    slopeZ = sumZY / sumZZ;
  } else if (sumXX > 1e-8) {
    slopeX = sumXY / sumXX;
  }

  const intercept = meanY - slopeX * meanX - slopeZ * meanZ;
  const midX = origin.x + axisX.x * (length * 0.5);
  const midZ = origin.z + axisX.z * (length * 0.5);
  const flatY = slopeX * midX + slopeZ * midZ + intercept;

  let residualSum = 0;
  for (const point of points) {
    const predicted = slopeX * point.x + slopeZ * point.z + intercept;
    const residual = point.y - predicted;
    residualSum += residual * residual;
  }
  const rms = Math.sqrt(residualSum / points.length);

  return {
    slopeX,
    slopeZ,
    intercept,
    flatY,
    samples: points.length,
    rms,
  };
}

function buildFacadeWallTopProfile(origin, axisX, length, bottomY, margin = 2.5, axisZ = null) {
  const samples = state.facadeWallSamples || [];
  if (!samples.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();
  const normal = axisZ
    ? new THREE.Vector2(axisZ.x, axisZ.z).normalize()
    : new THREE.Vector2(-axis.y, axis.x);

  const binSize = 0.25;
  const bins = new Map();
  const planeTolerance = 0.35;

  for (const sample of samples) {
    if (sample.y < bottomY + 0.5) continue;

    const dx = sample.x - origin.x;
    const dz = sample.z - origin.z;
    const t = dx * axis.x + dz * axis.y;
    if (t < -margin || t > length + margin) continue;

    const perp = Math.abs(dx * normal.x + dz * normal.y);
    if (perp > planeTolerance) continue;

    const bin = Math.floor(t / binSize);
    const current = bins.get(bin);
    if (!current || sample.y > current.y) bins.set(bin, { t, y: sample.y });
  }

  if (!bins.size) return null;

  return [...bins.values()].sort((a, b) => a.t - b.t);
}

function buildFacadePurlinGableProfile(origin, axisX, length, bottomY, axisZ = null, tolerance = 0.35) {
  const targets = state.facadePurlinTargets || [];
  if (!targets.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();
  const normal = axisZ
    ? new THREE.Vector2(axisZ.x, axisZ.z).normalize()
    : new THREE.Vector2(-axis.y, axis.x);
  const plane = origin.x * normal.x + origin.z * normal.y;
  const points = [];
  const bbox = new THREE.Box3();

  for (const element of targets) {
    const object = element.object;
    if (!object) continue;
    bbox.setFromObject(object);
    if (bbox.isEmpty()) continue;

    const size = bbox.getSize(new THREE.Vector3());
    const horizontal = [size.x, size.z].sort((a, b) => a - b);
    if (horizontal[1] < 2 || horizontal[0] > 0.8 || size.y > 0.8) continue;

    const longAlongX = size.x >= size.z;
    const longDot = Math.abs(longAlongX ? normal.x : normal.y);
    if (longDot < 0.7) continue;

    let minN = Infinity;
    let maxN = -Infinity;
    for (const x of [bbox.min.x, bbox.max.x]) {
      for (const z of [bbox.min.z, bbox.max.z]) {
        const n = x * normal.x + z * normal.y;
        minN = Math.min(minN, n);
        maxN = Math.max(maxN, n);
      }
    }
    if (plane < minN - tolerance || plane > maxN + tolerance) continue;
    if (bbox.max.y <= bottomY + 0.3) continue;

    const center = bbox.getCenter(new THREE.Vector3());
    const t = (center.x - origin.x) * axis.x + (center.z - origin.z) * axis.y;
    if (t < -0.5 || t > length + 0.5) continue;
    points.push({ t, y: bbox.max.y });
  }

  if (points.length < 4) return null;

  const byT = new Map();
  for (const point of points) {
    const key = Math.round(point.t * 10) / 10;
    const current = byT.get(key);
    if (!current || point.y > current.y) byT.set(key, { t: key, y: point.y });
  }
  const unique = [...byT.values()].sort((a, b) => a.t - b.t);
  if (unique.length < 4) return null;

  const maxY = Math.max(...unique.map((point) => point.y));
  const topPoints = unique.filter((point) => point.y >= maxY - 0.02);
  const ridgeT = topPoints.reduce((sum, point) => sum + point.t, 0) / topPoints.length;
  const left = unique.filter((point) => point.t < ridgeT - 1e-3);
  const right = unique.filter((point) => point.t > ridgeT + 1e-3);
  if (left.length < 2 || right.length < 2) return null;

  const leftLine = fitFacadeProfileLine(left);
  const rightLine = fitFacadeProfileLine(right);
  if (!leftLine || !rightLine) return null;
  if (leftLine.slope <= 0.005 || rightLine.slope >= -0.005) return null;

  const denominator = leftLine.slope - rightLine.slope;
  if (Math.abs(denominator) < 1e-4) return null;
  const apexT = (rightLine.intercept - leftLine.intercept) / denominator;
  const apexY = leftLine.slope * apexT + leftLine.intercept;
  if (!Number.isFinite(apexT) || !Number.isFinite(apexY)) return null;
  if (apexT < 0 || apexT > length) return null;
  if (apexY < maxY - 0.15 || apexY > maxY + 0.15) return null;

  return [
    { t: 0, y: leftLine.intercept },
    { t: apexT, y: apexY },
    { t: length, y: rightLine.slope * length + rightLine.intercept },
  ];
}

function buildFacadePurlinBboxProfile(origin, axisX, length, bottomY, axisZ = null, tolerance = 0.35, useBottom = false) {
  const targets = state.facadePurlinTargets || [];
  if (!targets.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();
  const normal = axisZ
    ? new THREE.Vector2(axisZ.x, axisZ.z).normalize()
    : new THREE.Vector2(-axis.y, axis.x);
  const plane = origin.x * normal.x + origin.z * normal.y;
  const points = new Map();
  const bbox = new THREE.Box3();

  for (const element of targets) {
    const object = element.object;
    if (!object) continue;
    bbox.setFromObject(object);
    if (bbox.isEmpty()) continue;

    const size = bbox.getSize(new THREE.Vector3());
    const horizontal = [size.x, size.z].sort((a, b) => a - b);
    if (horizontal[1] < 2 || horizontal[0] > 0.8 || size.y > 0.8) continue;

    const longAlongX = size.x >= size.z;
    const longDot = Math.abs(longAlongX ? normal.x : normal.y);
    if (longDot < 0.7) continue;

    let minN = Infinity;
    let maxN = -Infinity;
    let minT = Infinity;
    let maxT = -Infinity;
    for (const x of [bbox.min.x, bbox.max.x]) {
      for (const z of [bbox.min.z, bbox.max.z]) {
        const n = x * normal.x + z * normal.y;
        const t = (x - origin.x) * axis.x + (z - origin.z) * axis.y;
        minN = Math.min(minN, n);
        maxN = Math.max(maxN, n);
        minT = Math.min(minT, t);
        maxT = Math.max(maxT, t);
      }
    }

    if (plane < minN - tolerance || plane > maxN + tolerance) continue;
    if (maxT < 0 || minT > length) continue;
    if (bbox.max.y <= bottomY + 0.3) continue;

    const t = (Math.max(0, minT) + Math.min(length, maxT)) / 2;
    const key = Math.round(t * 20) / 20;
    const y = useBottom ? bbox.min.y : bbox.max.y;
    const current = points.get(key);
    if (!current || y > current.y) points.set(key, { t, y });
  }

  if (points.size < 2) return null;
  return [...points.values()].sort((a, b) => a.t - b.t);
}

function buildFacadeRoofRayProfile(origin, axisX, length, bottomY, axisZ = null) {
  const targets = state.facadePurlinTargets || [];
  if (!targets.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();
  const bounds = facadeModelBounds();
  const originPoint = new THREE.Vector3();
  const points = [];
  const step = 0.25;

  for (let t = 0; t <= length + 0.001; t += step) {
    const x = origin.x + axis.x * t;
    const z = origin.z + axis.y * t;
    originPoint.set(x, bounds.max.y + 1, z);
    const hits = facadeRaycast(originPoint, facadeDown, targets);
    if (!hits.length) continue;
    const y = hits[0].point.y;
    if (y <= bottomY + 0.2) continue;
    points.push({ t: Math.min(t, length), y });
  }

  return points.length >= 2 ? points : null;
}

function buildFacadePurlinProfile(origin, axisX, length, bottomY, margin = 2.5, wallProfile = null, axisZ = null) {
  const samples = state.facadePurlinSamples || [];
  if (!samples.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();
  const normal = axisZ
    ? new THREE.Vector2(axisZ.x, axisZ.z).normalize()
    : new THREE.Vector2(-axis.y, axis.x);

  const binSize = 0.25;
  const candidates = [];
  const planeCounts = new Map();

  for (const sample of samples) {
    if (sample.y < bottomY + 0.4) continue;

    const dx = sample.x - origin.x;
    const dz = sample.z - origin.z;
    const t = dx * axis.x + dz * axis.y;
    if (t < -margin || t > length + margin) continue;

    const perp = Math.abs(dx * normal.x + dz * normal.y);
    if (perp < 0.05 || perp > 25) continue;

    const planeKey = Math.round(perp * 2) / 2;
    planeCounts.set(planeKey, (planeCounts.get(planeKey) || 0) + 1);
    candidates.push({ t, y: sample.y, perp });
  }

  if (!candidates.length) return null;

  const nearestPlane = [...planeCounts.entries()]
    .filter(([, count]) => count >= 3)
    .sort((a, b) => a[0] - b[0])[0]?.[0]
    ?? [...planeCounts.entries()].sort((a, b) => a[0] - b[0])[0]?.[0];

  const bins = new Map();
  for (const candidate of candidates) {
    if (Math.abs(candidate.perp - nearestPlane) > 3.0) continue;
    const bin = Math.floor(candidate.t / binSize);
    const current = bins.get(bin);
    if (!current || candidate.y > current.y) {
      bins.set(bin, { t: candidate.t, y: candidate.y });
    }
  }

  if (!bins.size) return null;

  return [...bins.values()].sort((a, b) => a.t - b.t);
}

function facadeProfileEnvelope(profile, halfWindow = 1.5) {
  if (!profile?.length) return null;

  return profile.map((point) => {
    let maxY = -Infinity;
    for (const other of profile) {
      if (Math.abs(other.t - point.t) <= halfWindow) maxY = Math.max(maxY, other.y);
    }
    return { t: point.t, y: maxY };
  });
}

function fitFacadeProfileLine(points) {
  if (points.length < 2) return null;
  let sumT = 0;
  let sumY = 0;
  let sumTT = 0;
  let sumTY = 0;

  for (const point of points) {
    sumT += point.t;
    sumY += point.y;
    sumTT += point.t * point.t;
    sumTY += point.t * point.y;
  }

  const count = points.length;
  const denominator = count * sumTT - sumT * sumT;
  if (Math.abs(denominator) < 1e-9) return null;

  const slope = (count * sumTY - sumT * sumY) / denominator;
  const intercept = (sumY - slope * sumT) / count;
  return { slope, intercept };
}

function sharpenFacadePurlinProfile(profile) {
  if (!profile || profile.length < 4) return profile;

  let maxY = -Infinity;
  let minY = Infinity;
  let maxIndex = 0;
  profile.forEach((point, index) => {
    minY = Math.min(minY, point.y);
    if (point.y > maxY) {
      maxY = point.y;
      maxIndex = index;
    }
  });

  const band = Math.max(0.03, (maxY - minY) * 0.08);
  let plateauStart = maxIndex;
  let plateauEnd = maxIndex;
  while (plateauStart > 0 && profile[plateauStart - 1].y >= maxY - band) plateauStart -= 1;
  while (plateauEnd < profile.length - 1 && profile[plateauEnd + 1].y >= maxY - band) plateauEnd += 1;

  const leftPoints = profile.slice(0, plateauStart);
  const rightPoints = profile.slice(plateauEnd + 1);
  if (leftPoints.length < 2 || rightPoints.length < 2) return profile;

  const leftLine = fitFacadeProfileLine(leftPoints);
  const rightLine = fitFacadeProfileLine(rightPoints);
  if (!leftLine || !rightLine) return profile;
  if (leftLine.slope <= 0.01 || rightLine.slope >= -0.01) return profile;

  const denominator = leftLine.slope - rightLine.slope;
  if (Math.abs(denominator) < 1e-5) return profile;

  const ridgeT = (rightLine.intercept - leftLine.intercept) / denominator;
  const ridgeY = leftLine.slope * ridgeT + leftLine.intercept;
  const first = profile[0];
  const last = profile[profile.length - 1];

  if (ridgeT <= first.t || ridgeT >= last.t) return profile;
  if (ridgeY < maxY - 0.25 || ridgeY > maxY + 0.35) return profile;

  return [
    { t: first.t, y: leftLine.slope * first.t + leftLine.intercept },
    { t: ridgeT, y: ridgeY },
    { t: last.t, y: rightLine.slope * last.t + rightLine.intercept },
  ];
}

function trimFacadeProfileToRange(profile, length) {
  if (!profile?.length || !(length > 0)) return profile;

  const inside = profile
    .filter((point) => point.t >= -1e-4 && point.t <= length + 1e-4)
    .map((point) => ({ t: THREE.MathUtils.clamp(point.t, 0, length), y: point.y }));
  if (!inside.length) return null;

  if (inside[0].t > 1e-4) {
    const first = inside[0];
    const second = inside[1];
    const slope = second
      ? (second.y - first.y) / Math.max(second.t - first.t, 1e-6)
      : 0;
    inside.unshift({ t: 0, y: first.y + slope * (0 - first.t) });
  }

  const last = inside[inside.length - 1];
  if (last.t < length - 1e-4) {
    const previous = inside[inside.length - 2];
    const slope = previous
      ? (last.y - previous.y) / Math.max(last.t - previous.t, 1e-6)
      : 0;
    inside.push({ t: length, y: last.y + slope * (length - last.t) });
  }
  return inside;
}

function buildFacadeTopClipPlanes(profile, startT, endT, origin, axisX, axisY) {
  const planes = [];
  if (!profile?.length) return planes;

  const planePoint = new THREE.Vector3();
  const bottomProbe = new THREE.Vector3();

  for (let index = 1; index < profile.length; index += 1) {
    const previous = profile[index - 1];
    const next = profile[index];
    const dt = next.t - previous.t;
    if (dt <= 1e-6 || next.t < startT || previous.t > endT) continue;

    const dy = next.y - previous.y;
    const normal = new THREE.Vector3()
      .addScaledVector(axisX, dy)
      .addScaledVector(axisY, -dt)
      .normalize();
    const t = THREE.MathUtils.clamp(startT, previous.t, next.t);
    const y = previous.y + (t - previous.t) * (dy / dt);
    planePoint.set(
      origin.x + axisX.x * t,
      y,
      origin.z + axisX.z * t,
    );
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, planePoint);
    bottomProbe.set(planePoint.x, y - 0.01, planePoint.z);
    if (plane.distanceToPoint(bottomProbe) < 0) plane.negate();
    planes.push(plane);
  }

  if (!planes.length && Number.isFinite(profile[0].y)) {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(origin.x, profile[0].y, origin.z),
    );
    planes.push(plane);
  }

  return planes;
}

function trimFacadeGableProfile(profile) {
  if (!profile || profile.length < 3) return profile;

  let peakIndex = 0;
  for (let index = 1; index < profile.length; index += 1) {
    if (profile[index].y > profile[peakIndex].y) peakIndex = index;
  }

  if (peakIndex === 0 || peakIndex === profile.length - 1) return profile;

  const peak = profile[peakIndex];
  const threshold = peak.y - 0.3;

  let left = profile[0];
  for (let index = peakIndex - 1; index >= 0; index -= 1) {
    left = profile[index];
    if (left.y <= threshold) break;
  }

  let right = profile[profile.length - 1];
  for (let index = peakIndex + 1; index < profile.length; index += 1) {
    right = profile[index];
    if (right.y <= threshold) break;
  }

  if (peak.y <= Math.max(left.y, right.y) + 0.3) return profile;

  return [left, peak, right];
}

function combineFacadeGableProfiles(wallProfile, purlinProfile) {
  if (!wallProfile?.length) return purlinProfile;
  if (!purlinProfile?.length) return wallProfile;

  const wallPeak = wallProfile.reduce((best, point) => point.y > best.y ? point : best, wallProfile[0]);
  const purlinPeak = purlinProfile.reduce((best, point) => point.y > best.y ? point : best, purlinProfile[0]);
  const rise = purlinPeak.y - wallPeak.y;

  if (rise <= 0.02 || rise > 0.5) return wallProfile;
  if (wallPeak.t <= wallProfile[0].t || wallPeak.t >= wallProfile[wallProfile.length - 1].t) {
    return wallProfile;
  }

  return [
    wallProfile[0],
    { t: wallPeak.t, y: purlinPeak.y },
    wallProfile[wallProfile.length - 1],
  ];
}

function facadePurlinProfileHeight(profile, t) {
  if (!profile?.length) return null;

  if (t <= profile[0].t) return profile[0].y;
  if (t >= profile[profile.length - 1].t) return profile[profile.length - 1].y;

  for (let index = 1; index < profile.length; index += 1) {
    const previous = profile[index - 1];
    const next = profile[index];
    if (t <= next.t) {
      const factor = (t - previous.t) / Math.max(next.t - previous.t, 1e-6);
      return previous.y + (next.y - previous.y) * factor;
    }
  }

  return profile[profile.length - 1].y;
}

function facadePurlinPlaneHeight(plane, x, z) {
  if (!plane) return null;
  if (Number.isFinite(plane.slopeX) && Number.isFinite(plane.slopeZ)) {
    return plane.slopeX * x + plane.slopeZ * z + plane.intercept;
  }
  return plane.flatY;
}

function facadePurlinTopForT(context, t) {
  if (!context) return null;
  if (context.plane) {
    const x = context.origin.x + context.axisX.x * t;
    const z = context.origin.z + context.axisX.z * t;
    return facadePurlinPlaneHeight(context.plane, x, z);
  }
  if (!context.profile?.length) return null;
  return facadePurlinProfileHeight(context.profile, t);
}

function facadePurlinTopAt(x, z, bounds, context = null) {
  if (!context) return state.facadePurlinTopY ?? null;
  if (context.plane) return facadePurlinPlaneHeight(context.plane, x, z);
  if (!context.profile?.length) return null;

  const dx = x - context.origin.x;
  const dz = z - context.origin.z;
  const t = dx * context.axisX.x + dz * context.axisX.z;
  return facadePurlinProfileHeight(context.profile, t);
}

function facadeTopAt(x, z, bottomY, normal, bounds, purlinContext = null) {
  const purlinTop = facadePurlinTopAt(x, z, bounds, purlinContext);
  if (purlinTop !== null) return purlinTop;

  const targets = state.facadeWallTargets || [];
  if (!targets.length) return bounds.max.y;

  const origin = new THREE.Vector3(x, bounds.max.y + 1, z);
  let hits = facadeRaycast(origin, facadeDown, targets);
  if (!hits.length) {
    hits = facadeRaycast(origin, facadeDown, state.facadeTargets || []);
  }

  let top = hits.length ? hits[0].point.y : null;
  if (top === null) top = bounds.max.y;
  return top;
}

const FACADE_MARKER_PIXELS = 12;

function updateFacadeMarkerScale() {
  const marker = state.facadeMarker;
  if (!marker) return;

  const distance = camera.position.distanceTo(marker.position);
  const worldPerPixel = (2 * Math.max(distance, 1e-6) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
    / Math.max(window.innerHeight, 1);
  marker.scale.setScalar(worldPerPixel * (FACADE_MARKER_PIXELS / 2));
}

function setFacadeMarker(point) {
  clearFacadeMarker();
  const geometry = new THREE.SphereGeometry(1, 16, 12);
  const material = new THREE.MeshBasicMaterial({
    color: 0xd7ff63,
    depthTest: false,
    transparent: true,
    opacity: 0.95,
  });
  const marker = new THREE.Mesh(geometry, material);
  marker.position.copy(point);
  marker.renderOrder = 1005;
  marker.frustumCulled = false;
  scene.add(marker);
  state.facadeMarker = marker;
  updateFacadeMarkerScale();
}

function clearFacadeMarker() {
  if (!state.facadeMarker) return;
  state.facadeMarker.removeFromParent();
  state.facadeMarker.geometry.dispose();
  state.facadeMarker.material.dispose();
  state.facadeMarker = null;
}

function updateFacadeModePanel() {
  if (!dom.facadeModePanel) return;
  const rowIndex = state.facadeEditRow;
  const row = Number.isInteger(rowIndex) ? state.facadeRows[rowIndex] : null;
  const placementActive = state.facadeMode
    || state.facadeCutMode
    || state.facadeWallManualMode
    || state.facadeRoofManualMode;
  const visible = Boolean(row) && !placementActive;
  dom.facadeModePanel.hidden = !visible;
  if (!visible) return;

  dom.facadeModeTitle.textContent = `${t('facadeModeTitle')} ${rowIndex + 1}`;
  const buttons = [
    ['move', dom.btnFacadeModeMove, 'facadeModeMove', 'facadeModeMoveTitle'],
    ['resize', dom.btnFacadeModeResize, 'facadeModeResize', 'facadeModeResizeTitle'],
    ['rotate', dom.btnFacadeModeRotate, 'facadeModeRotate', 'facadeModeRotateTitle'],
    ['cut', dom.btnFacadeModeCut, 'facadeModeCut', 'facadeModeCutTitle'],
  ];
  for (const [mode, button, label, title] of buttons) {
    if (!button) continue;
    button.querySelector('.facade-mode-label').textContent = t(label);
    button.title = t(title);
    button.setAttribute('aria-pressed', String(state.facadeEditMode === mode));
    button.classList.toggle('active', state.facadeEditMode === mode);
  }
  if (dom.btnFacadeModeCut) {
    const canCut = Boolean(row);
    dom.btnFacadeModeCut.disabled = !canCut;
    dom.btnFacadeModeCut.title = canCut
      ? t('facadeModeCutTitle')
      : t('facadeModeCutUnavailable');
  }
  if (dom.btnFacadeModeOpeningCut) {
    const label = dom.btnFacadeModeOpeningCut.querySelector('.facade-mode-label');
    if (label) label.textContent = t('facadeOpeningCutButton');
    const supported = Boolean(row) && facadeRowSupportsOpeningCut(row);
    dom.btnFacadeModeOpeningCut.disabled = !supported;
    dom.btnFacadeModeOpeningCut.title = supported
      ? t('facadeOpeningCutTitle')
      : t('facadeOpeningCutUnavailable');
    const active = Boolean(state.facadeCutMode && state.facadeCutKind === 'opening');
    dom.btnFacadeModeOpeningCut.setAttribute('aria-pressed', String(active));
    dom.btnFacadeModeOpeningCut.classList.toggle('active', active);
  }
  if (dom.btnFacadeModeTwoPlaneCut) {
    const label = dom.btnFacadeModeTwoPlaneCut.querySelector('.facade-mode-label');
    if (label) label.textContent = t('facadeTwoPlaneCutButton');
    dom.btnFacadeModeTwoPlaneCut.disabled = !row;
    dom.btnFacadeModeTwoPlaneCut.title = t('facadeTwoPlaneCutTitle');
    const active = Boolean(state.facadeCutMode && state.facadeCutKind === 'two-plane');
    dom.btnFacadeModeTwoPlaneCut.setAttribute('aria-pressed', String(active));
    dom.btnFacadeModeTwoPlaneCut.classList.toggle('active', active);
  }
}

function updateFacadeHud() {
  if (!dom.facadeHudText || !dom.facadeHudMeta) return;
  updateFacadeModePanel();
  if (dom.btnFacadeCapFlip) dom.btnFacadeCapFlip.hidden = true;

  if (state.facadeCutMode) {
    if (state.facadeCutKind === 'opening') {
      const count = Array.isArray(state.facadeOpeningCutPoints)
        ? state.facadeOpeningCutPoints.length
        : 0;
      dom.facadeHudText.textContent = t('facadeOpeningCutHint', { n: count });
      dom.facadeHudMeta.textContent = t('facadeOpeningCutMeta');
    } else if (state.facadeCutKind === 'two-plane') {
      dom.facadeHudText.textContent = state.facadeCutStage === 'first-plane'
        ? t('facadeTwoPlaneCutHintFirst')
        : (state.facadeCutStage === 'second-plane'
          ? t('facadeTwoPlaneCutHintSecond')
          : t('facadeTwoPlaneCutHintSide'));
      dom.facadeHudMeta.textContent = t('facadeTwoPlaneCutMeta');
    } else {
      dom.facadeHudText.textContent = state.facadeCutStage === 'side'
        ? t('facadeWallCutHintSide')
        : t('facadeWallCutHintPlane');
      dom.facadeHudMeta.textContent = t('facadeWallCutMeta');
    }
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeTopCapManualMode) {
    dom.facadeHudText.textContent = state.facadeTopCapManualStage === 'second'
      ? t('facadeTopCapManualHintSecond')
      : t('facadeTopCapManualHintFirst');
    dom.facadeHudMeta.textContent = t('facadeTopCapManualMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeSheetTrimMode) {
    const pair = state.facadeElement?.sheetPair || 'roof-wall';
    const pending = state.facadeSheetTrimPending;
    if (pair === 'roof-wall') {
      dom.facadeHudText.textContent = pending
        ? t('facadeSheetTrimWallSecond')
        : t('facadeSheetTrimRoofFirst');
    } else {
      dom.facadeHudText.textContent = pending
        ? t('facadeSheetTrimRidgeSecond')
        : t('facadeSheetTrimRidgeFirst');
    }
    dom.facadeHudMeta.textContent = t('facadeSheetTrimMeta');
    if (dom.btnFacadeCapFlip) {
      dom.btnFacadeCapFlip.hidden = false;
      dom.btnFacadeCapFlip.textContent = t('facadeCapFlip');
      dom.btnFacadeCapFlip.title = t('facadeCapFlipHint');
      dom.btnFacadeCapFlip.setAttribute('aria-pressed', String(state.facadeCapFlip === true));
      dom.btnFacadeCapFlip.classList.toggle('is-active', state.facadeCapFlip === true);
    }
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeWallManualMode) {
    const stage = state.facadeWallManualStage;
    dom.facadeHudText.textContent = stage === 'height'
      ? t('facadeWallManualHintHeight')
      : (stage === 'second'
        ? t('facadeWallManualHintSecond')
        : t('facadeWallManualHintFirst'));
    dom.facadeHudMeta.textContent = stage === 'height'
      ? `${Math.round(state.facadeWallManualHeight * 1000)} ${t('facadeOffsetUnit')} · ${t('facadeWallManualMeta')}`
      : t('facadeWallManualMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeRoofManualMode) {
    const stage = state.facadeRoofManualStage;
    dom.facadeHudText.textContent = stage === 'eave-first'
      ? t('facadeRoofManualHintFirst')
      : stage === 'eave-second'
        ? t('facadeRoofManualHintSecond')
        : t('facadeRoofManualHintSlope');
    dom.facadeHudMeta.textContent = t('facadeRoofManualMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeRoofMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeRoofHintSecond')
      : t('facadeRoofHintFirst');
    dom.facadeHudMeta.textContent = t('facadeRoofHintMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeGatesMode) {
    dom.facadeHudText.textContent = state.facadeGateFirst
      ? t('facadeGatesHintSecond')
      : t('facadeGatesHintFirst');
    dom.facadeHudMeta.textContent = t('facadeGatesMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeOuterCornerMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeCornerHintSecond')
      : t('facadeCornerHintFirst');
    dom.facadeHudMeta.textContent = state.facadeStage === 'second'
      ? t('facadeCornerMetaSecond')
      : t('facadeCornerMetaFirst');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeTorblendeMode) {
    dom.facadeHudText.textContent = t('facadeTorblendeHint');
    dom.facadeHudMeta.textContent = t('facadeTorblendeMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeTorblechMode) {
    dom.facadeHudText.textContent = t('facadeTorblechHint');
    dom.facadeHudMeta.textContent = t('facadeTorblechMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeDetailFrameMode) {
    dom.facadeHudText.textContent = t('facadeDetailFrameHint');
    dom.facadeHudMeta.textContent = t('facadeDetailFrameMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeDetailSpanMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeDetailSpanHintSecond')
      : t('facadeDetailSpanHintFirst');
    dom.facadeHudMeta.textContent = t('facadeDetailSpanMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeDetailRunMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeDetailRunHintSecond')
      : t('facadeDetailRunHintFirst');
    dom.facadeHudMeta.textContent = t('facadeDetailRunMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeDetail4Mode) {
    dom.facadeHudText.textContent = t('facadeDetail4Hint');
    dom.facadeHudMeta.textContent = t('facadeDetail4Meta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeUnderMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeUnderHintSecond')
      : t('facadeUnderHintFirst');
    dom.facadeHudMeta.textContent = t('facadeUnderHintMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeCapMode) {
    if (state.facadeElement?.capAuto === true) {
      dom.facadeHudText.textContent = t('facadeTopCapHintFirst');
      dom.facadeHudMeta.textContent = t('facadeTopCapHintMeta');
    } else {
      dom.facadeHudText.textContent = state.facadeStage === 'second'
        ? t('facadeCapHintSecond')
        : t('facadeCapHintFirst');
      dom.facadeHudMeta.textContent = t('facadeCapHintMeta');
    }
    if (dom.btnFacadeCapFlip && state.facadeElement?.capFlip === true) {
      dom.btnFacadeCapFlip.hidden = false;
      dom.btnFacadeCapFlip.textContent = t('facadeCapFlip');
      dom.btnFacadeCapFlip.title = t('facadeCapFlipHint');
      dom.btnFacadeCapFlip.setAttribute('aria-pressed', String(state.facadeCapFlip === true));
      dom.btnFacadeCapFlip.classList.toggle('is-active', state.facadeCapFlip === true);
    }
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeBlendeMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeBlendeHintSecond')
      : t('facadeBlendeHintFirst');
    dom.facadeHudMeta.textContent = state.facadeElement?.strip
      ? t('facadeBlendeStripHintMeta')
      : t('facadeBlendeHintMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  if (state.facadeBaseMode) {
    dom.facadeHudText.textContent = state.facadeStage === 'second'
      ? t('facadeBaseHintSecond')
      : t('facadeBaseHintFirst');
    dom.facadeHudMeta.textContent = t('facadeBaseHintMeta');
    dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
    return;
  }

  dom.facadeHudText.textContent = state.facadeStage === 'second'
    ? t('facadeHintSecond')
    : t('facadeHintFirst');
  dom.facadeHudMeta.textContent = t('facadeHintMeta', {
    offset: Math.round(state.facadeOffset * 1000),
  });
  dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
}

const FACADE_GROUP_LABEL = 'wandtrapezblezh';
const FACADE_DETAIL_TYPE_KEY = 'detail1';

function clearFacadeSheetOutline() {
  facadeCornerHoverSheet = null;
  for (const child of [...facadeSelectionGroup.children]) {
    facadeSelectionGroup.remove(child);
    child.geometry?.dispose?.();
    if (child.userData?.ownsFacadeMaterial) child.material?.dispose?.();
  }
  facadeSelectionGroup.visible = false;
}

function setFacadePanelOpen(open) {
  if (open && state.facadeCutMode) return;
  const count = state.facadeSheets.length;
  const next = Boolean(open && count);
  const showChip = !next && count > 0;

  state.facadePanelOpen = next;
  dom.facadeElementsPanel.classList.toggle('open', next);
  dom.facadeElementsPanel.setAttribute('aria-hidden', String(!next));
  dom.btnFacadeSheets.textContent = next ? t('facadeSheetsHide') : t('facadeSheets');
  dom.btnFacadeSheets.disabled = count === 0;

  dom.facadeChipCount.textContent = String(count);
  dom.btnFacadePanelChip.classList.toggle('visible', showChip);
  dom.btnFacadePanelChip.setAttribute('aria-hidden', String(!showChip));
  dom.btnFacadePanelChip.setAttribute('aria-label', `${t('facadeElementsTitle')} В· ${count}`);
}

function facadeTrashIcon() {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NAMESPACE, 'use');
  use.setAttribute('href', '#i-trash');
  svg.append(use);
  return svg;
}

function setFacadeEyeState(control, visible, label) {
  if (!control) return;
  control.use.setAttribute('href', visible ? '#i-eye' : '#i-eye-off');
  control.button.classList.toggle('is-hidden', !visible);
  control.button.setAttribute('aria-pressed', String(visible));
  control.button.setAttribute('aria-label', `${visible ? t('historyHide') : t('historyShow')} ${label}`);
}

function createFacadeCoordinateField(label, value, step, unit, onCommit) {
  const field = document.createElement('label');
  field.className = 'facade-coord-field';
  const name = document.createElement('span');
  name.textContent = label;
  const input = document.createElement('input');
  input.type = 'number';
  input.step = String(step);
  input.value = value;
  input.setAttribute('aria-label', `${label}, ${unit}`);
  const suffix = document.createElement('span');
  suffix.className = 'facade-coord-unit';
  suffix.textContent = unit;
  input.addEventListener('change', onCommit);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    onCommit();
    input.blur();
  });
  field.append(name, input, suffix);
  return { field, input };
}

function formatFacadeRotationAngle(value) {
  const rounded = Math.round(value * 100) / 100;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function createFacadeRotationSettings(row, rowIndex, applyEuler = null) {
  const commitRotation = (euler) => {
    if (typeof applyEuler === 'function') applyEuler(euler);
    else setFacadeRowRotationEuler(rowIndex, euler);
  };
  const wrapper = document.createElement('div');
  wrapper.className = 'facade-rotation-settings';
  const heading = document.createElement('span');
  heading.className = 'facade-coord-heading';
  heading.textContent = t('facadeRotationTitle');
  wrapper.append(heading);

  const fields = document.createElement('div');
  fields.className = 'facade-rotation-fields';
  const euler = facadeRotationEulerDegrees(row);
  const makeField = (axis, label) => {
    const field = document.createElement('label');
    field.className = 'facade-rotation-field';
    const name = document.createElement('span');
    name.textContent = label;
    const input = document.createElement('input');
    input.type = 'number';
    input.step = '1';
    input.value = formatFacadeRotationAngle(euler[axis]);
    input.setAttribute('aria-label', `${t('facadeRotationTitle')} ${label}`);
    const unit = document.createElement('span');
    unit.className = 'facade-coord-unit';
    unit.textContent = '°';
    field.append(name, input, unit);
    return { field, input };
  };
  const xField = makeField('x', 'X');
  const yField = makeField('y', 'Y');
  const zField = makeField('z', 'Z');
  const applyRotation = () => {
    const x = Number(xField.input.value);
    const y = Number(yField.input.value);
    const z = Number(zField.input.value);
    if (![x, y, z].every(Number.isFinite)) {
      renderFacadeSheetPanel(false);
      return;
    }
    commitRotation({ x, y, z });
  };
  for (const field of [xField, yField, zField]) {
    field.input.addEventListener('change', applyRotation);
    field.input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      event.stopPropagation();
      applyRotation();
      field.input.blur();
    });
  }
  fields.append(xField.field, yField.field, zField.field);

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'facade-rotation-reset';
  reset.textContent = t('facadeRotationReset');
  reset.addEventListener('click', (event) => {
    event.stopPropagation();
    commitRotation({ x: 0, y: 0, z: 0 });
  });

  const hint = document.createElement('span');
  hint.className = 'facade-rotation-hint';
  hint.textContent = t('facadeRotationHint');
  wrapper.append(fields, reset, hint);
  return wrapper;
}

function createFacadeCoordinateSettings(row, rowIndex) {
  const details = document.createElement('details');
  details.className = 'facade-coords';
  details.open = state.facadeCoordsOpen === true;
  details.addEventListener('toggle', () => {
    state.facadeCoordsOpen = details.open;
  });
  const summary = document.createElement('summary');
  summary.textContent = t('facadeCoordsTitle');
  details.append(summary);

  const origin = facadeRowFrame(row).origin;
  const local = facadeRowLocalPosition(row) || new THREE.Vector3();
  const worldRow = document.createElement('div');
  worldRow.className = 'facade-coord-row';
  const worldTitle = document.createElement('span');
  worldTitle.className = 'facade-coord-heading';
  worldTitle.textContent = t('facadeCoordsWorld');
  worldRow.append(worldTitle);
  const worldX = createFacadeCoordinateField('X', origin.x.toFixed(3), '0.001', 'м', () => {});
  const worldY = createFacadeCoordinateField('Y', origin.y.toFixed(3), '0.001', 'м', () => {});
  const worldZ = createFacadeCoordinateField('Z', origin.z.toFixed(3), '0.001', 'м', () => {});
  const applyWorld = () => {
    const x = Number(worldX.input.value);
    const y = Number(worldY.input.value);
    const z = Number(worldZ.input.value);
    if (![x, y, z].every(Number.isFinite)) {
      renderFacadeSheetPanel(false);
      return;
    }
    setFacadeRowWorldPosition(rowIndex, new THREE.Vector3(x, y, z));
  };
  for (const field of [worldX, worldY, worldZ]) {
    field.input.onchange = applyWorld;
  }
  worldRow.append(worldX.field, worldY.field, worldZ.field);

  const localRow = document.createElement('div');
  localRow.className = 'facade-coord-row';
  const localTitle = document.createElement('span');
  localTitle.className = 'facade-coord-heading';
  localTitle.textContent = t('facadeCoordsLocal');
  localRow.append(localTitle);
  const localX = createFacadeCoordinateField('X', String(Math.round(local.x * 1000)), '1', 'мм', () => {});
  const localY = createFacadeCoordinateField('Y', String(Math.round(local.y * 1000)), '1', 'мм', () => {});
  const localZ = createFacadeCoordinateField('Z', String(Math.round(local.z * 1000)), '1', 'мм', () => {});
  const applyLocal = () => {
    const x = Number(localX.input.value) / 1000;
    const y = Number(localY.input.value) / 1000;
    const z = Number(localZ.input.value) / 1000;
    if (![x, y, z].every(Number.isFinite)) {
      renderFacadeSheetPanel(false);
      return;
    }
    setFacadeRowLocalPosition(rowIndex, new THREE.Vector3(x, y, z));
  };
  for (const field of [localX, localY, localZ]) {
    field.input.onchange = applyLocal;
  }
  localRow.append(localX.field, localY.field, localZ.field);

  const sizeRow = document.createElement('div');
  sizeRow.className = 'facade-coord-row';
  const sizeTitle = document.createElement('span');
  sizeTitle.className = 'facade-coord-heading';
  sizeTitle.textContent = t('facadeSizeLength') + ' / ' + t('facadeSizeWidth');
  sizeRow.append(sizeTitle);
  const lengthValue = row.params?.elementId === 'profil-aussenecke'
    ? (Number.isFinite(Number(row.params.rowHeight)) ? Number(row.params.rowHeight) : 0)
    : (Number.isFinite(Number(row.params.length)) ? Number(row.params.length) : 0);
  const widthValue = Number.isFinite(Number(row.params.width)) ? Number(row.params.width) : 0;
  const lengthField = createFacadeCoordinateField(t('facadeSizeLength'), lengthValue.toFixed(3), '0.001', t('facadeSizeUnit'), () => {});
  const widthField = createFacadeCoordinateField(t('facadeSizeWidth'), widthValue.toFixed(3), '0.001', t('facadeSizeUnit'), () => {});
  const applySize = () => {
    const length = Number(lengthField.input.value);
    const width = Number(widthField.input.value);
    if (!Number.isFinite(length) || !Number.isFinite(width) || length <= 0 || width <= 0) {
      renderFacadeSheetPanel(false);
      return;
    }
    setFacadeRowSize(rowIndex, { length, width });
  };
  lengthField.input.onchange = applySize;
  widthField.input.onchange = applySize;
  sizeRow.append(lengthField.field, widthField.field);

  details.append(worldRow, localRow, sizeRow);
  if (state.facadeEditMode === 'rotate' && state.facadeEditRow === rowIndex) {
    details.append(createFacadeRotationSettings(row, rowIndex));
  }
  return details;
}

function renderFacadeSheetPanel(openPanel = false) {
  dom.facadeGroups.replaceChildren();
  dom.facadeElementsCount.textContent = String(state.facadeSheets.length);
  dom.facadeElementsMeta.textContent = t('facadeElementsMeta', {
    n: state.facadeSheets.length,
    rows: state.facadeRows.length,
  });

  const sheetsByRow = new Map();
  for (const sheet of state.facadeSheets) {
    if (!sheetsByRow.has(sheet.row)) sheetsByRow.set(sheet.row, []);
    sheetsByRow.get(sheet.row).push(sheet);
  }

  const typeGroups = new Map();

  state.facadeRows.forEach((row, rowIndex) => {
    const sheets = sheetsByRow.get(row) || [];
    if (!sheets.length) return;

    const rowParams = state.facadeRows[rowIndex]?.params || {};
    const rowElement = state.facadeElements.find((element) => element.id === rowParams.elementId);
    const typeKey = facadeRowTypeKey(row);
    let typeGroup = typeGroups.get(typeKey);

    if (!typeGroup) {
      const typeName = typeKey === FACADE_DETAIL_TYPE_KEY
        ? t('facadeDetailGroupName')
        : (rowElement?.name || typeKey);
      const typeColor = (rowParams.color || state.facadeColor).toLowerCase();
      const typeEl = document.createElement('div');
      typeEl.className = 'facade-type-group';
      typeEl.dataset.type = typeKey;

      const typeHead = document.createElement('div');
      typeHead.className = 'facade-type-group-head';
      typeHead.setAttribute('role', 'button');
      typeHead.setAttribute('tabindex', '0');

      const typeCaret = document.createElement('button');
      typeCaret.type = 'button';
      typeCaret.className = 'facade-type-caret';
      typeCaret.setAttribute('aria-label', typeName);
      const typeCaretSvg = document.createElementNS(SVG_NAMESPACE, 'svg');
      typeCaretSvg.setAttribute('viewBox', '0 0 24 24');
      typeCaretSvg.setAttribute('aria-hidden', 'true');
      const typeCaretUse = document.createElementNS(SVG_NAMESPACE, 'use');
      typeCaretUse.setAttribute('href', '#i-chevron');
      typeCaretSvg.append(typeCaretUse);
      typeCaret.append(typeCaretSvg);

      const typeDot = document.createElement('span');
      typeDot.className = 'facade-elements-dot';
      typeDot.setAttribute('aria-hidden', 'true');
      typeDot.style.background = typeColor;
      typeDot.style.boxShadow = `0 0 8px ${typeColor}80`;

      const typeNameEl = document.createElement('span');
      typeNameEl.className = 'facade-type-group-name';
      typeNameEl.textContent = typeName;

      const typeCountEl = document.createElement('span');
      typeCountEl.className = 'facade-type-group-count';

      const typeEye = makeEyeControl();
      typeEye.button.classList.add('facade-type-eye');

      const typeDelete = document.createElement('button');
      typeDelete.type = 'button';
      typeDelete.className = 'facade-group-delete facade-type-delete';
      typeDelete.setAttribute('aria-label', `${t('facadeDeleteGroup')}: ${typeName}`);
      typeDelete.title = `${t('facadeDeleteGroup')}: ${typeName}`;
      typeDelete.append(facadeTrashIcon());
      typeDelete.addEventListener('click', (event) => {
        event.stopPropagation();
        deleteFacadeTypeGroup(typeKey, typeName);
      });
      typeDelete.addEventListener('keydown', (event) => event.stopPropagation());

      typeHead.append(typeCaret, typeDot, typeNameEl, typeCountEl, typeEye.button, typeDelete);

      const typeBody = document.createElement('div');
      typeBody.className = 'facade-type-group-body';
      typeEl.append(typeHead, typeBody);

      const collapsed = state.facadeCollapsedTypes.has(typeKey);
      typeEl.classList.toggle('collapsed', collapsed);
      typeHead.setAttribute('aria-expanded', String(!collapsed));
      typeCaret.setAttribute('aria-label', collapsed
        ? `${t('historyShow')} ${typeName}`
        : `${t('historyHide')} ${typeName}`);

      const toggleType = () => {
        const isCollapsed = state.facadeCollapsedTypes.has(typeKey);
        if (isCollapsed) state.facadeCollapsedTypes.delete(typeKey);
        else state.facadeCollapsedTypes.add(typeKey);
        typeEl.classList.toggle('collapsed', !isCollapsed);
        typeHead.setAttribute('aria-expanded', String(isCollapsed));
        typeCaret.setAttribute('aria-label', isCollapsed
          ? `${t('historyShow')} ${typeName}`
          : `${t('historyHide')} ${typeName}`);
        updateFacadeCollapseAllButton();
      };
      typeHead.addEventListener('click', (event) => {
        if (event.target.closest('.eye-btn')) return;
        toggleType();
      });
      typeHead.addEventListener('keydown', (event) => {
        if (event.target !== typeHead) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          toggleType();
        }
      });
      typeEye.button.addEventListener('click', (event) => {
        event.stopPropagation();
        const allHidden = typeGroup.rows.length > 0
          && typeGroup.rows.every((item) => item.row.params?.hidden === true);
        setFacadeTypeHidden(typeKey, !allHidden);
      });

      typeGroup = {
        key: typeKey,
        name: typeName,
        el: typeEl,
        head: typeHead,
        body: typeBody,
        caret: typeCaret,
        countEl: typeCountEl,
        eye: typeEye,
        rows: [],
      };
      typeGroups.set(typeKey, typeGroup);
      dom.facadeGroups.append(typeEl);
    }

    typeGroup.rows.push({ row, rowIndex, sheets });

    if (rowParams.detail === true) {
      typeGroup.detailRows = typeGroup.detailRows || [];
      typeGroup.detailRows.push({ row, rowIndex, sheets });
      return;
    }

    const group = document.createElement('div');
    group.className = 'facade-elements-group';
    const expanded = state.facadeExpandedRows.has(rowIndex);
    group.classList.toggle('collapsed', !expanded);
    group.classList.toggle('is-hidden', rowParams.hidden === true);

    const head = document.createElement('div');
    head.className = 'facade-elements-group-head';
    head.dataset.rowIndex = String(rowIndex);
    head.classList.toggle(
      'is-selected',
      state.facadeRowSelection === true && state.facadeSelected?.rowIndex === rowIndex,
    );
    head.setAttribute('role', 'button');
    head.setAttribute('tabindex', '0');
    head.setAttribute('aria-expanded', String(expanded));

    const caret = document.createElement('button');
    caret.type = 'button';
    caret.className = 'facade-group-caret';
    caret.setAttribute('aria-label', expanded ? t('historyHide') : t('historyShow'));
    const caretSvg = document.createElementNS(SVG_NAMESPACE, 'svg');
    caretSvg.setAttribute('viewBox', '0 0 24 24');
    caretSvg.setAttribute('aria-hidden', 'true');
    const caretUse = document.createElementNS(SVG_NAMESPACE, 'use');
    caretUse.setAttribute('href', '#i-chevron');
    caretSvg.append(caretUse);
    caret.append(caretSvg);

    const dot = document.createElement('span');
    dot.className = 'facade-elements-dot';
    dot.setAttribute('aria-hidden', 'true');

    const name = document.createElement('span');
    name.className = 'facade-elements-group-name';
    const specialKind = rowParams.kind;
    if (specialKind === 'roof' || specialKind === 'base' || specialKind === 'blende') {
      const fallback = specialKind === 'roof'
        ? 'facadeRoofGroup'
        : specialKind === 'base'
          ? 'facadeBaseGroup'
          : 'facadeBlendeGroup';
      name.textContent = rowElement?.name || t(fallback);
    } else {
      name.textContent = `${FACADE_GROUP_LABEL} ${rowIndex + 1}`;
    }

    const count = document.createElement('span');
    count.className = 'facade-elements-group-count';
    count.textContent = String(sheets.length);

    const rowFocus = makeFocusControl();
    rowFocus.classList.add('facade-row-focus');
    rowFocus.setAttribute('aria-label', `${t('focusElement')}: ${name.textContent}`);
    rowFocus.title = t('focusElement');
    rowFocus.addEventListener('click', (event) => {
      event.stopPropagation();
      focusObjects([row.group]);
    });
    rowFocus.addEventListener('keydown', (event) => event.stopPropagation());

    const rowEye = makeEyeControl();
    rowEye.button.classList.add('facade-row-eye');
    setFacadeEyeState(rowEye, rowParams.hidden !== true, name.textContent);
    rowEye.button.addEventListener('click', (event) => {
      event.stopPropagation();
      setFacadeRowHidden(rowIndex, rowParams.hidden !== true);
    });

    const cutPlaneCount = Array.isArray(rowParams.cutPlanes)
      ? rowParams.cutPlanes.length
      : (rowParams.cutPlane ? 1 : 0);
    const cutWedgeCount = Array.isArray(rowParams.cutWedges)
      ? rowParams.cutWedges.length * 2
      : 0;
    const cutCount = cutPlaneCount + cutWedgeCount;
    const openingCount = Array.isArray(rowParams.openingCuts)
      ? rowParams.openingCuts.length
      : 0;
    const supportsOpeningCut = facadeRowSupportsOpeningCut(row);
    let rowCut = null;
    if (rowParams.manualWall === true || rowParams.manualRoof === true) {
      rowCut = document.createElement('button');
      rowCut.type = 'button';
      rowCut.className = 'facade-row-cut';
      rowCut.setAttribute('aria-label', `${t('facadeWallCutButton')}: ${name.textContent}`);
      rowCut.title = t('facadeWallCutButton');
      rowCut.append(document.createTextNode(t('facadeWallCutButton')));
      if (cutCount) {
        const badge = document.createElement('span');
        badge.className = 'facade-row-cut-count';
        badge.textContent = `×${cutCount}`;
        rowCut.append(badge);
      }
      rowCut.addEventListener('click', (event) => {
        event.stopPropagation();
        startFacadeWallCut(rowIndex);
      });
      rowCut.addEventListener('keydown', (event) => event.stopPropagation());
    }
    let rowOpeningCut = null;
    if (supportsOpeningCut) {
      rowOpeningCut = document.createElement('button');
      rowOpeningCut.type = 'button';
      rowOpeningCut.className = 'facade-row-opening-cut';
      rowOpeningCut.setAttribute('aria-label', `${t('facadeOpeningCutButton')}: ${name.textContent}`);
      rowOpeningCut.title = t('facadeOpeningCutTitle');
      rowOpeningCut.append(document.createTextNode(t('facadeOpeningCutShortButton')));
      if (openingCount) {
        const badge = document.createElement('span');
        badge.className = 'facade-row-cut-count';
        badge.textContent = `×${openingCount}`;
        rowOpeningCut.append(badge);
      }
      rowOpeningCut.addEventListener('click', (event) => {
        event.stopPropagation();
        startFacadeOpeningCut(rowIndex);
      });
      rowOpeningCut.addEventListener('keydown', (event) => event.stopPropagation());
    }

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'facade-group-delete';
    remove.setAttribute('aria-label', `${t('facadeDeleteRow')}: ${name.textContent}`);
    remove.append(facadeTrashIcon());
    remove.addEventListener('click', (event) => {
      event.stopPropagation();
      deleteFacadeRow(rowIndex);
    });
    remove.addEventListener('keydown', (event) => event.stopPropagation());

    head.append(caret, dot, name, count, rowFocus);
    if (rowCut) head.append(rowCut);
    if (rowOpeningCut) head.append(rowOpeningCut);
    head.append(rowEye.button, remove);

    const toggle = () => {
      if (state.facadeExpandedRows.has(rowIndex)) state.facadeExpandedRows.delete(rowIndex);
      else state.facadeExpandedRows.add(rowIndex);
      renderFacadeSheetPanel(false);
    };
    const selectAndFocus = () => {
      if (!selectFacadeRow(rowIndex)) return;
      focusObjects([row.group]);
    };
    caret.addEventListener('click', (event) => {
      event.stopPropagation();
      toggle();
    });
    caret.addEventListener('keydown', (event) => event.stopPropagation());
    head.addEventListener('click', (event) => {
      if (event.target.closest?.('.facade-group-caret')) return;
      selectAndFocus();
    });
    head.addEventListener('keydown', (event) => {
      if (event.target !== head) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectAndFocus();
      }
    });

    const rowColor = (rowParams.color || state.facadeColor).toLowerCase();
    const settings = document.createElement('div');
    settings.className = 'facade-group-settings';
    settings.addEventListener('click', (event) => event.stopPropagation());

    const offsetRow = document.createElement('label');
    offsetRow.className = 'facade-setting-row';
    const offsetLabel = document.createElement('span');
    offsetLabel.className = 'facade-setting-label';
    const offsetLabelText = rowParams.under
      ? t('facadePanelUnderOffsetLabel')
      : rowParams.kind === 'blende'
        ? t('facadePanelBlendeOffsetLabel')
        : t('facadePanelOffsetLabel');
    offsetLabel.textContent = offsetLabelText;
    const offsetNumber = document.createElement('span');
    offsetNumber.className = 'facade-number';
    const offsetInput = document.createElement('input');
    offsetInput.type = 'number';
    offsetInput.min = rowParams.kind === 'blende' ? '-2000' : '0';
    offsetInput.max = '2000';
    offsetInput.step = '5';
    offsetInput.value = String(Math.round((rowParams.offset ?? state.facadeOffset) * 1000));
    offsetInput.setAttribute('aria-label', `${offsetLabelText}, ${t('facadeOffsetUnit')}`);
    const offsetUnit = document.createElement('span');
    offsetUnit.textContent = t('facadeOffsetUnit');
    offsetNumber.append(offsetInput, offsetUnit);
    offsetRow.append(offsetLabel, offsetNumber);
    offsetInput.addEventListener('change', () => applyFacadeRowOffset(rowIndex, offsetInput.value));
    offsetInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      applyFacadeRowOffset(rowIndex, offsetInput.value);
      offsetInput.blur();
    });

    const colorButton = document.createElement('button');
    colorButton.type = 'button';
    colorButton.className = 'facade-color-btn';
    const colorDot = document.createElement('span');
    colorDot.className = 'facade-color-dot';
    colorDot.style.background = rowColor;
    const colorLabel = document.createElement('span');
    colorLabel.className = 'facade-setting-label';
    colorLabel.textContent = t('facadeColorLabel');
    const colorName = document.createElement('span');
    colorName.className = 'facade-color-name';
    colorName.textContent = facadeColorLabel(rowColor);
    colorButton.append(colorDot, colorLabel, colorName);
    colorButton.addEventListener('click', (event) => {
      event.stopPropagation();
      setFacadeColorOpen(true, rowIndex);
    });

    if (rowIndex >= 0) {
      const cutActions = document.createElement('div');
      cutActions.className = 'facade-cut-actions';
      const cutButton = document.createElement('button');
      cutButton.type = 'button';
      cutButton.className = 'facade-color-btn facade-cut-btn';
      const cutLabel = document.createElement('span');
      cutLabel.className = 'facade-setting-label';
      cutLabel.textContent = t('facadeWallCutButton');
      const cutState = document.createElement('span');
      cutState.className = 'facade-color-name';
      cutState.textContent = cutCount ? `× ${cutCount}` : '';
      cutButton.append(cutLabel, cutState);
      cutButton.addEventListener('click', (event) => {
        event.stopPropagation();
        startFacadeWallCut(rowIndex);
      });
      cutActions.append(cutButton);
      if (cutCount) {
        const cutClear = document.createElement('button');
        cutClear.type = 'button';
        cutClear.className = 'facade-cut-clear';
        cutClear.textContent = t('facadeWallCutRemoveAll');
        cutClear.addEventListener('click', (event) => {
          event.stopPropagation();
          removeFacadeWallCuts(rowIndex);
        });
        cutActions.append(cutClear);
      }
      settings.append(cutActions);

      if (supportsOpeningCut) {
        const openingActions = document.createElement('div');
        openingActions.className = 'facade-cut-actions';
        const openingButton = document.createElement('button');
        openingButton.type = 'button';
        openingButton.className = 'facade-color-btn facade-cut-btn facade-opening-cut-btn';
        const openingLabel = document.createElement('span');
        openingLabel.className = 'facade-setting-label';
        openingLabel.textContent = t('facadeOpeningCutButton');
        const openingState = document.createElement('span');
        openingState.className = 'facade-color-name';
        openingState.textContent = openingCount ? `× ${openingCount}` : '';
        openingButton.append(openingLabel, openingState);
        openingButton.addEventListener('click', (event) => {
          event.stopPropagation();
          startFacadeOpeningCut(rowIndex);
        });
        openingActions.append(openingButton);
        if (openingCount) {
          const openingClear = document.createElement('button');
          openingClear.type = 'button';
          openingClear.className = 'facade-cut-clear';
          openingClear.textContent = t('facadeOpeningCutRemoveAll');
          openingClear.addEventListener('click', (event) => {
            event.stopPropagation();
            removeFacadeOpeningCuts(rowIndex);
          });
          openingActions.append(openingClear);
        }
        settings.append(openingActions);
      }

      const twoPlaneActions = document.createElement('div');
      twoPlaneActions.className = 'facade-cut-actions';
      const twoPlaneButton = document.createElement('button');
      twoPlaneButton.type = 'button';
      twoPlaneButton.className = 'facade-color-btn facade-cut-btn facade-two-plane-cut-btn';
      const twoPlaneLabel = document.createElement('span');
      twoPlaneLabel.className = 'facade-setting-label';
      twoPlaneLabel.textContent = t('facadeTwoPlaneCutButton');
      twoPlaneButton.append(twoPlaneLabel);
      twoPlaneButton.title = t('facadeTwoPlaneCutTitle');
      twoPlaneButton.addEventListener('click', (event) => {
        event.stopPropagation();
        startFacadeTwoPlaneCut(rowIndex);
      });
      twoPlaneActions.append(twoPlaneButton);
      settings.append(twoPlaneActions);
    }

    const isGatesRow = rowParams.elementId === 'gates';
    if (isGatesRow) {
      const gateColors = facadeGateRowColors(row);
      for (const material of facadeGateMaterialDefinitions(rowParams.elementId)) {
        const materialId = material.id || material.name;
        const materialColor = gateColors[materialId] || '#c7d0da';
        const materialButton = document.createElement('button');
        materialButton.type = 'button';
        materialButton.className = 'facade-color-btn facade-gate-material-btn';
        materialButton.dataset.material = materialId;
        const materialDot = document.createElement('span');
        materialDot.className = 'facade-color-dot';
        materialDot.style.background = materialColor;
        const materialLabel = document.createElement('span');
        materialLabel.className = 'facade-setting-label';
        materialLabel.textContent = material.name || materialId;
        const materialName = document.createElement('span');
        materialName.className = 'facade-color-name';
        materialName.textContent = facadeColorLabel(materialColor);
        materialButton.append(materialDot, materialLabel, materialName);
        materialButton.title = `${t('facadeGateMaterialTitle')}: ${materialLabel.textContent} · ${facadeColorLabel(materialColor)}`;
        materialButton.addEventListener('click', (event) => {
          event.stopPropagation();
          setFacadeColorOpen(true, rowIndex, null, null, { rowIndex, materialId });
        });
        settings.append(materialButton);
      }
    }
    if (!isGatesRow) settings.append(colorButton);

    const capElement = (state.facadeElements || []).find((item) => item.id === rowParams.elementId);
    if (rowParams.kind === 'blende' && rowParams.cap === true && capElement?.capFlip === true) {
      const flipButton = document.createElement('button');
      flipButton.type = 'button';
      flipButton.className = 'facade-color-btn facade-flip-btn';
      flipButton.title = t('facadeCapFlipHint');
      const flipDot = document.createElement('span');
      flipDot.className = 'facade-color-dot';
      flipDot.style.background = 'transparent';
      flipDot.style.border = '1px dashed var(--muted)';
      const flipLabel = document.createElement('span');
      flipLabel.className = 'facade-setting-label';
      flipLabel.textContent = t('facadeCapFlip');
      const flipState = document.createElement('span');
      flipState.className = 'facade-color-name';
      flipState.textContent = rowParams.flipCap === true ? t('facadeCapFlipOn') : t('facadeCapFlipOff');
      flipButton.append(flipDot, flipLabel, flipState);
      flipButton.addEventListener('click', (event) => {
        event.stopPropagation();
        const before = cloneFacadeParams(row.params);
        const next = cloneFacadeParams(row.params);
        next.flipCap = before.flipCap !== true;
        replaceFacadeAnyRow(rowIndex, before);
        recordHistoryAction(t('historyFacade'), () => {
          replaceFacadeAnyRow(rowIndex, next);
        });
      });
      settings.append(flipButton);
    }

    settings.append(createFacadeCoordinateSettings(row, rowIndex));
    if (rowParams.kind !== 'base' && (!rowParams.cap || rowParams.under)) {
      settings.prepend(offsetRow);
    }
    dot.style.background = rowColor;
    dot.style.boxShadow = `0 0 8px ${rowColor}80`;

    const list = document.createElement('div');
    list.className = 'facade-sheet-list';

    for (const sheet of sheets) {
      const sheetRow = document.createElement('div');
      sheetRow.className = 'facade-sheet-row';
      sheetRow.classList.toggle('is-hidden', sheet.hidden === true);

      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'facade-sheet-item';
      item.dataset.rowIndex = String(rowIndex);
      const rowSelected = state.facadeRowSelection === true
        && state.facadeSelected?.rowIndex === rowIndex;
      item.classList.toggle('is-selected', rowSelected || state.facadeSelected === sheet);
      item.classList.toggle('is-hidden', sheet.hidden === true);

      const sheetName = document.createElement('span');
      sheetName.className = 'facade-sheet-name';
      sheetName.textContent = sheet.name;

      const length = document.createElement('span');
      length.className = 'facade-sheet-length';
      length.textContent = formatFacadeSheetLength(sheet.length);

      item.append(sheetName, length);
      item.addEventListener('click', () => selectFacadeSheet(sheet));

      const sheetFocus = makeFocusControl();
      sheetFocus.classList.add('facade-sheet-focus');
      sheetFocus.setAttribute('aria-label', `${t('focusElement')}: ${sheet.name}`);
      sheetFocus.title = t('focusElement');
      sheetFocus.addEventListener('click', (event) => {
        event.stopPropagation();
        focusObjects([sheet.mesh]);
      });

      const sheetEye = makeEyeControl();
      sheetEye.button.classList.add('facade-sheet-eye');
      setFacadeEyeState(sheetEye, sheet.hidden !== true, sheet.name);
      sheetEye.button.addEventListener('click', (event) => {
        event.stopPropagation();
        setFacadeSheetHidden(row, sheet, sheet.hidden !== true);
      });

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'facade-sheet-delete';
      remove.setAttribute('aria-label', `${t('facadeDeleteSheet')}: ${sheet.name}`);
      remove.append(facadeTrashIcon());
      remove.addEventListener('click', (event) => {
        event.stopPropagation();
        deleteFacadeSheet(sheet);
      });

      sheetRow.append(item, sheetFocus, sheetEye.button, remove);
      list.append(sheetRow);
    }

    group.append(head, settings, list);
    typeGroup.body.append(group);
  });

  for (const typeGroup of typeGroups.values()) {
    if (typeGroup.detailRows?.length) {
      renderFacadeDetailGroups(typeGroup.body, typeGroup.detailRows);
    }
  }

  for (const typeGroup of typeGroups.values()) {
    const sheetCount = typeGroup.rows
      .reduce((total, item) => total + item.sheets.length, 0);
    const hiddenRows = typeGroup.rows
      .filter((item) => item.row.params?.hidden === true).length;
    const allHidden = typeGroup.rows.length > 0 && hiddenRows === typeGroup.rows.length;
    const mixed = hiddenRows > 0 && !allHidden;

    typeGroup.countEl.textContent = String(sheetCount);
    typeGroup.el.classList.toggle('is-hidden', allHidden);
    typeGroup.eye.button.classList.toggle('is-hidden', allHidden);
    typeGroup.eye.button.classList.toggle('mixed', mixed);
    typeGroup.eye.use.setAttribute(
      'href',
      allHidden ? '#i-eye-off' : mixed ? '#i-eye-mixed' : '#i-eye',
    );
    typeGroup.eye.button.setAttribute('aria-pressed', String(!allHidden));
    typeGroup.eye.button.setAttribute(
      'aria-label',
      `${allHidden ? t('historyShow') : t('historyHide')} ${typeGroup.name}`,
    );
    typeGroup.head.setAttribute('aria-label', `${typeGroup.name}, ${sheetCount}`);
  }

  if (openPanel && state.facadeSheets.length) setFacadePanelOpen(true);
  else setFacadePanelOpen(state.facadePanelOpen);
  updateFacadeCollapseAllButton();
}

function facadeDetailLengthLabel(length) {
  return formatFacadeSheetLength(length).replace(/^L = /, '');
}

function facadeDetailKey(row) {
  return row?.params?.detailKey || 'detail1';
}

function facadeDetailLabel(row) {
  return row?.params?.detailLabel || t('facadeDetailGroupName');
}

function facadeDetailExpandKey(row) {
  const length = Number(row?.params?.length) || 0;
  return `detail:${facadeDetailKey(row)}:${Math.round(length * 1000)}`;
}

function renderFacadeDetailGroups(host, entries) {
  const groups = new Map();
  for (const entry of entries) {
    const length = Number(entry.row.params?.length) || 0;
    const key = Math.round(length * 1000);
    if (!groups.has(key)) groups.set(key, { length, entries: [] });
    groups.get(key).entries.push(entry);
  }

  const ordered = [...groups.values()].sort((a, b) => a.length - b.length);
  for (const groupData of ordered) {
    const { length, entries: groupEntries } = groupData;
    const expandKey = facadeDetailExpandKey(groupEntries[0].row);
    const expanded = state.facadeExpandedRows.has(expandKey);
    const lengthLabel = facadeDetailLengthLabel(length);
    const groupLabel = facadeDetailLabel(groupEntries[0].row);
    const pieceCount = groupEntries
      .reduce((total, entry) => total + entry.sheets.length, 0);
    const group = document.createElement('div');
    group.className = 'facade-elements-group';
    group.classList.toggle('collapsed', !expanded);

    const head = document.createElement('div');
    head.className = 'facade-elements-group-head';
    head.dataset.rowIndex = String(groupEntries[0].rowIndex);
    head.setAttribute('role', 'button');
    head.setAttribute('tabindex', '0');
    head.setAttribute('aria-expanded', String(expanded));
    head.setAttribute(
      'aria-label',
      `${groupLabel}, ${lengthLabel}, ${pieceCount}`,
    );

    const caret = document.createElement('button');
    caret.type = 'button';
    caret.className = 'facade-group-caret';
    caret.setAttribute('aria-label', expanded ? t('historyHide') : t('historyShow'));
    const caretSvg = document.createElementNS(SVG_NAMESPACE, 'svg');
    caretSvg.setAttribute('viewBox', '0 0 24 24');
    caretSvg.setAttribute('aria-hidden', 'true');
    const caretUse = document.createElementNS(SVG_NAMESPACE, 'use');
    caretUse.setAttribute('href', '#i-chevron');
    caretSvg.append(caretUse);
    caret.append(caretSvg);

    const dot = document.createElement('span');
    dot.className = 'facade-elements-dot';
    dot.setAttribute('aria-hidden', 'true');
    const color = (groupEntries[0].row.params?.color || state.facadeColor).toLowerCase();
    dot.style.background = color;
    dot.style.boxShadow = `0 0 8px ${color}80`;

    const name = document.createElement('span');
    name.className = 'facade-elements-group-name';
    name.textContent = groupLabel;

    const lengthEl = document.createElement('span');
    lengthEl.className = 'facade-sheet-length';
    lengthEl.textContent = lengthLabel;

    const count = document.createElement('span');
    count.className = 'facade-elements-group-count';
    count.textContent = String(pieceCount);

    const groupFocus = makeFocusControl();
    groupFocus.classList.add('facade-row-focus');
    groupFocus.setAttribute('aria-label', `${t('focusElement')}: ${groupLabel} ${lengthLabel}`);
    groupFocus.title = t('focusElement');
    groupFocus.addEventListener('click', (event) => {
      event.stopPropagation();
      focusObjects(groupEntries.map((entry) => entry.row.group));
    });
    groupFocus.addEventListener('keydown', (event) => event.stopPropagation());

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'facade-group-delete';
    remove.setAttribute('aria-label', `${t('facadeDetailDeleteGroup')} ${lengthLabel}`);
    remove.append(facadeTrashIcon());
    remove.addEventListener('click', (event) => {
      event.stopPropagation();
      deleteFacadeDetailGroup(groupEntries);
    });
    remove.addEventListener('keydown', (event) => event.stopPropagation());

    head.append(caret, dot, name, lengthEl, count, groupFocus, remove);

    const toggle = () => {
      if (state.facadeExpandedRows.has(expandKey)) state.facadeExpandedRows.delete(expandKey);
      else state.facadeExpandedRows.add(expandKey);
      renderFacadeSheetPanel(false);
    };
    const selectAndFocus = () => {
      const visible = [];
      for (const entry of groupEntries) {
        const sheet = entry.sheets.find((item) => isFacadeSheetVisible(item));
        if (sheet) visible.push({ entry, sheet });
      }
      if (!visible.length) return;
      selectFacadeSheet(visible[0].sheet);
      focusObjects(groupEntries.map((entry) => entry.row.group));
    };
    caret.addEventListener('click', (event) => {
      event.stopPropagation();
      toggle();
    });
    caret.addEventListener('keydown', (event) => event.stopPropagation());
    head.addEventListener('click', (event) => {
      if (event.target.closest?.('.facade-group-caret')) return;
      selectAndFocus();
    });
    head.addEventListener('keydown', (event) => {
      if (event.target !== head) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectAndFocus();
      }
    });

    const list = document.createElement('div');
    list.className = 'facade-sheet-list';
    for (const entry of groupEntries) {
      const sheetRow = document.createElement('div');
      sheetRow.className = 'facade-sheet-row';
      sheetRow.classList.toggle('is-hidden', entry.row.params?.hidden === true);

      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'facade-sheet-item';
      item.dataset.rowIndex = String(entry.rowIndex);
      item.classList.toggle('is-selected', state.facadeSelected?.row === entry.row);
      const itemLength = document.createElement('span');
      itemLength.className = 'facade-sheet-length';
      itemLength.textContent = lengthLabel;
      item.append(itemLength);
      item.addEventListener('click', () => {
        state.facadeExpandedRows.add(expandKey);
        const sheet = entry.sheets[0];
        if (sheet) selectFacadeSheet(sheet);
      });

      const sheetFocus = makeFocusControl();
      sheetFocus.classList.add('facade-sheet-focus');
      sheetFocus.setAttribute('aria-label', `${t('focusElement')}: ${groupLabel} ${lengthLabel}`);
      sheetFocus.title = t('focusElement');
      sheetFocus.addEventListener('click', (event) => {
        event.stopPropagation();
        focusObjects([entry.row.group]);
      });

      const eye = makeEyeControl();
      eye.button.classList.add('facade-sheet-eye');
      setFacadeEyeState(
        eye,
        entry.row.params?.hidden !== true,
        `${groupLabel} ${lengthLabel}`,
      );
      eye.button.addEventListener('click', (event) => {
        event.stopPropagation();
        setFacadeRowHidden(entry.rowIndex, entry.row.params?.hidden !== true);
      });

      const sheetRemove = document.createElement('button');
      sheetRemove.type = 'button';
      sheetRemove.className = 'facade-sheet-delete';
      sheetRemove.setAttribute('aria-label', `${t('facadeDeleteRow')} ${lengthLabel}`);
      sheetRemove.append(facadeTrashIcon());
      sheetRemove.addEventListener('click', (event) => {
        event.stopPropagation();
        deleteFacadeRow(entry.rowIndex);
      });

      sheetRow.append(item, sheetFocus, eye.button, sheetRemove);
      list.append(sheetRow);
    }

    if (state.facadeEditMode === 'rotate') {
      const rotationSettings = document.createElement('div');
      rotationSettings.className = 'facade-group-settings facade-detail-rotation';
      rotationSettings.addEventListener('click', (event) => event.stopPropagation());
      rotationSettings.append(createFacadeRotationSettings(
        groupEntries[0].row,
        groupEntries[0].rowIndex,
        (euler) => setFacadeDetailGroupRotation(groupEntries, euler),
      ));
      group.append(head, rotationSettings, list);
    } else {
      group.append(head, list);
    }
    host.append(group);
  }
}

function deleteFacadeTypeGroup(typeKey, name) {
  const targets = new Set(
    state.facadeRows.filter((row) => facadeRowTypeKey(row) === typeKey),
  );
  if (!targets.size) return;
  recordHistoryAction(t('historyFacadeDeleteRow'), () => {
    if (state.facadeColorOpen) setFacadeColorOpen(false);
    const panelScroll = dom.facadeGroups.scrollTop;
    const paramsList = state.facadeRows
      .filter((row) => !targets.has(row))
      .map((row) => row.params);
    rebuildFacadeRows(paramsList, { openPanel: true });
    requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
  });
  toast(t('facadeGroupDeleted', { name }), 'info', 6500, {
    label: t('undo'),
    onClick: undoHistory,
  });
}

function deleteFacadeDetailGroup(entries) {
  if (!entries?.length) return;
  const targets = new Set(entries.map((entry) => entry.row));
  recordHistoryAction(t('historyFacadeDeleteRow'), () => {
    const paramsList = state.facadeRows
      .filter((row) => !targets.has(row))
      .map((row) => row.params);
    const panelScroll = dom.facadeGroups.scrollTop;
    rebuildFacadeRows(paramsList, { openPanel: true });
    requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
  });
  toast(t('facadeDetailGroupDeleted'), 'info', 6500, {
    label: t('undo'),
    onClick: undoHistory,
  });
}

function facadeRowTypeKey(row) {
  const params = row?.params || {};
  if (params.detail === true) return facadeDetailKey(row);
  return params.elementId || params.kind || 'wall';
}

function applyFacadeVisibility() {
  for (const row of state.facadeRows) {
    const rowHidden = row.params?.hidden === true;
    row.group.visible = !rowHidden;
    const hiddenSheets = new Set(Array.isArray(row.params?.hiddenSheets)
      ? row.params.hiddenSheets
      : []);
    for (const mesh of row.group.children) {
      const sheet = mesh.userData?.facadeSheet;
      if (!sheet) continue;
      sheet.hidden = hiddenSheets.has(sheet.index);
      mesh.visible = !sheet.hidden;
    }
  }
  updateFacadeShowAllButton();
}

function rerenderFacadePanel() {
  const scroll = dom.facadeGroups.scrollTop;
  renderFacadeSheetPanel(false);
  requestAnimationFrame(() => { dom.facadeGroups.scrollTop = scroll; });
}

function invalidateFacadeRotationHandles() {
  if (!Number.isInteger(state.facadeRotationRow)) return;
  const row = state.facadeRows[state.facadeRotationRow];
  if (row?.group) {
    delete row.group.userData.facadeRowPivot;
    delete row.group.userData.facadeRowBaseSize;
  }
  updateFacadeRotationHandles(state.facadeRotationRow);
}

function facadeHasHiddenSheets() {
  return (state.facadeRows || []).some((row) => (
    row?.params?.hidden === true
    || (Array.isArray(row?.params?.hiddenSheets) && row.params.hiddenSheets.length > 0)
  ));
}

function updateFacadeShowAllButton() {
  if (!dom.btnShowAllFacadeElements) return;
  dom.btnShowAllFacadeElements.disabled = !facadeHasHiddenSheets();
}

function showAllFacadeElements() {
  let changed = false;
  for (const row of state.facadeRows || []) {
    if (!row?.params) continue;
    const hidden = row.params.hidden === true;
    const hiddenSheets = Array.isArray(row.params.hiddenSheets) ? row.params.hiddenSheets : [];
    if (!hidden && !hiddenSheets.length) continue;
    row.params = {
      ...row.params,
      hidden: false,
      hiddenSheets: [],
    };
    changed = true;
  }
  if (!changed) return;
  applyFacadeVisibility();
  invalidateFacadeRotationHandles();
  rerenderFacadePanel();
  updateFacadeShowAllButton();
}

function facadeHasExpandedGroups() {
  const typeKeys = new Set((state.facadeRows || []).map((row) => facadeRowTypeKey(row)));
  const anyTypeOpen = [...typeKeys].some((key) => !state.facadeCollapsedTypes.has(key));
  return anyTypeOpen || state.facadeExpandedRows.size > 0;
}

function updateFacadeCollapseAllButton() {
  if (!dom.btnCollapseAllFacadeGroups) return;
  dom.btnCollapseAllFacadeGroups.disabled = !state.facadeRows?.length
    || !facadeHasExpandedGroups();
}

function collapseAllFacadeGroups() {
  if (!state.facadeRows?.length) return;
  state.facadeCollapsedTypes = new Set(state.facadeRows.map((row) => facadeRowTypeKey(row)));
  state.facadeExpandedRows = new Set();
  renderFacadeSheetPanel(false);
  updateFacadeCollapseAllButton();
}

function setFacadeSheetHidden(row, sheet, hidden) {
  if (!row?.params || !sheet) return;
  const hiddenSheets = new Set(Array.isArray(row.params.hiddenSheets)
    ? row.params.hiddenSheets
    : []);
  if (hidden) hiddenSheets.add(sheet.index);
  else hiddenSheets.delete(sheet.index);
  row.params = {
    ...row.params,
    hiddenSheets: [...hiddenSheets].sort((a, b) => a - b),
  };
  if (hidden && state.facadeSelected === sheet) clearFacadeSelection();
  applyFacadeVisibility();
  invalidateFacadeRotationHandles();
  rerenderFacadePanel();
}

function setFacadeRowHidden(rowIndex, hidden) {
  const row = state.facadeRows[rowIndex];
  if (!row?.params) return;
  row.params = { ...row.params, hidden: Boolean(hidden) };
  if (hidden && state.facadeSelected?.row === row) clearFacadeSelection();
  applyFacadeVisibility();
  invalidateFacadeRotationHandles();
  rerenderFacadePanel();
}

function setFacadeTypeHidden(typeKey, hidden) {
  let changed = false;
  state.facadeRows.forEach((row) => {
    if (!row?.params || facadeRowTypeKey(row) !== typeKey) return;
    row.params = { ...row.params, hidden: Boolean(hidden) };
    changed = true;
  });
  if (!changed) return;
  if (hidden && state.facadeSelected && facadeRowTypeKey(state.facadeSelected.row) === typeKey) {
    clearFacadeSelection();
  }
  applyFacadeVisibility();
  invalidateFacadeRotationHandles();
  rerenderFacadePanel();
}

function facadeSheetLengthLocalAxis(params) {
  return params?.kind === 'base' || params?.kind === 'blende'
    ? new THREE.Vector3(1, 0, 0)
    : new THREE.Vector3(0, 1, 0);
}

function facadeSheetVisibleLength(mesh, localAxis, fallback) {
  const points = facadeClippedMeshPoints(mesh);
  if (!points.length) return fallback;
  const axis = localAxis.clone().transformDirection(mesh.matrixWorld).normalize();
  let min = Infinity;
  let max = -Infinity;
  for (const point of points) {
    const value = point.dot(axis);
    if (value < min) min = value;
    if (value > max) max = value;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return 0;
  return Math.max(0, max - min);
}

function refreshFacadeSheets(openPanel = false, preserveSelection = null) {
  state.facadeSheets = [];

  state.facadeRows.forEach((row, rowIndex) => {
    if (!row.depthLayerApplied) {
      row.depthLayerApplied = true;
      applyFacadeDepthLayer(row.group);
    }
    const hiddenSheets = new Set(Array.isArray(row.params?.hiddenSheets)
      ? row.params.hiddenSheets
      : []);
    const cutPlanes = Array.isArray(row.params?.cutPlanes)
      ? row.params.cutPlanes
      : (row.params?.cutPlane ? [row.params.cutPlane] : []);
    const cutWedges = Array.isArray(row.params?.cutWedges) ? row.params.cutWedges : [];
    const lengthAxis = cutPlanes.length || cutWedges.length
      ? facadeSheetLengthLocalAxis(row.params)
      : null;
    let sheetIndex = 0;
    for (const mesh of row.group.children) {
      const sheet = mesh.userData.facadeSheet;
      if (!sheet || mesh.userData.facadeProxy) continue;
      if (lengthAxis) {
        sheet.length = facadeSheetVisibleLength(mesh, lengthAxis, sheet.length);
      }
      sheet.row = row;
      sheet.rowIndex = rowIndex;
      sheet.hidden = hiddenSheets.has(sheet.index);
      sheet.name = `${t('facadeSheetName')} ${sheetIndex + 1}`;
      sheetIndex += 1;
      state.facadeSheets.push(sheet);
    }
  });

  if (preserveSelection) {
    const sheet = state.facadeSheets.find((item) => (
      item.rowIndex === preserveSelection.rowIndex && item.index === preserveSelection.index
    ));
    if (sheet && isFacadeSheetVisible(sheet)) {
      state.facadeSelected = sheet;
      state.facadeRowSelection = state.facadeRowSelection
        && sheet.rowIndex === preserveSelection.rowIndex;
      refreshFacadeSelectionOutline();
    } else {
      state.facadeSelected = null;
      state.facadeRowSelection = false;
      clearFacadeSheetOutline();
    }
  } else if (state.facadeSelected && (
    !state.facadeSheets.includes(state.facadeSelected)
    || !isFacadeSheetVisible(state.facadeSelected)
  )) {
    state.facadeSelected = null;
    state.facadeRowSelection = false;
    clearFacadeSheetOutline();
  }

  applyFacadeVisibility();
  renderFacadeSheetPanel(openPanel);
  updateFacadeBaseHandle();
  updateFacadeBlendeHandle();
  updateFacadeWallHandle();
  updateFacadeRoofHandle();
  refreshFacadeShadowFlags();
  updateFacadeEditHandles();
}

function facadeSheetIndex(row, sheet) {
  if (Number.isInteger(sheet?.index)) return sheet.index;
  const effective = Number(row?.params?.effectiveWidth) || 1;
  return Math.round((Number(sheet?.leftOffset) || 0) / effective);
}

function removeRowExpansion(rowIndex) {
  const next = new Set();
  for (const index of state.facadeExpandedRows) {
    if (index === rowIndex) continue;
    next.add(index > rowIndex ? index - 1 : index);
  }
  state.facadeExpandedRows = next;
}

function deleteFacadeRow(rowIndex, {
  label = t('historyFacadeDeleteRow'),
  message = t('facadeRowDeleted'),
} = {}) {
  const row = state.facadeRows[rowIndex];
  if (!row) return;

  recordHistoryAction(label, () => {
    if (state.facadeColorOpen) setFacadeColorOpen(false);
    removeRowExpansion(rowIndex);
    const paramsList = state.facadeRows
      .filter((_, index) => index !== rowIndex)
      .map((item) => item.params);
    const panelScroll = dom.facadeGroups.scrollTop;
    rebuildFacadeRows(paramsList, { openPanel: true });
    requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
  });

  toast(message, 'info', 6500, { label: t('undo'), onClick: undoHistory });
}

function deleteFacadeSheet(sheet) {
  if (!sheet) return;

  const rowIndex = state.facadeRows.findIndex((row) => row === sheet.row);
  if (rowIndex < 0) return;

  const row = state.facadeRows[rowIndex];
  const index = facadeSheetIndex(row, sheet);
  if (!Number.isInteger(index) || index < 0) return;

  const remaining = state.facadeSheets.filter(
    (item) => item.row === row && item !== sheet,
  ).length;

  if (!remaining) {
    deleteFacadeRow(rowIndex, {
      label: t('historyFacadeDeleteSheet'),
      message: t('facadeRowDeleted'),
    });
    return;
  }

  const skip = new Set(Array.isArray(row.params.skip) ? row.params.skip : []);
  skip.add(index);

  recordHistoryAction(t('historyFacadeDeleteSheet'), () => {
    const paramsList = state.facadeRows.map((item, itemIndex) => (
      itemIndex === rowIndex
        ? { ...item.params, skip: [...skip].sort((a, b) => a - b) }
        : item.params
    ));
    const panelScroll = dom.facadeGroups.scrollTop;
    rebuildFacadeRows(paramsList, { openPanel: true });
    requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
  });

  toast(t('facadeSheetDeleted'), 'info', 6500, { label: t('undo'), onClick: undoHistory });
}
