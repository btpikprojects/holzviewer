function makeElementDescriptor(object, fallbackName) {
  const name = String(object.name || '').trim() || fallbackName;
  return {
    object,
    name,
    nameLower: name.toLocaleLowerCase('ru'),
    triangles: elementTriangles(object),
  };
}

function collectObjGroups(root) {
  const candidates = root.children.length ? Array.from(root.children) : [root];
  const groups = new Map();
  let fallbackIndex = 0;

  for (const child of candidates) {
    if (!child || !child.isObject3D) continue;

    const materialNames = elementMaterialNames(child);
    materialNames.sort((a, b) => ELEMENT_COLLATOR.compare(a, b));
    const typeLabel = materialNames.length ? materialNames.join(' · ') : 'Без материала';
    const typeKey = materialNames.length ? JSON.stringify(materialNames) : '__none__';

    if (!groups.has(typeKey)) {
      groups.set(typeKey, {
        key: typeKey,
        label: typeLabel,
        color: groupColor(typeLabel),
        elements: [],
        collapsed: true,
      });
    }

    groups.get(typeKey).elements.push(makeElementDescriptor(child, `Элемент ${++fallbackIndex}`));
  }

  const sortedGroups = Array.from(groups.values());
  sortedGroups.sort((a, b) => {
    const aSpecial = a.key === '__none__';
    const bSpecial = b.key === '__none__';
    if (aSpecial !== bSpecial) return aSpecial ? 1 : -1;
    return ELEMENT_COLLATOR.compare(a.label, b.label);
  });
  for (const group of sortedGroups) {
    group.elements.sort((a, b) => ELEMENT_COLLATOR.compare(a.name, b.name));
  }
  return sortedGroups;
}

function daeTypeName(name) {
  const raw = String(name || '').trim();
  if (!raw) return '';

  const parts = raw.split(/\s+/);
  if (parts.length % 2 === 0) {
    const half = parts.length / 2;
    const first = parts.slice(0, half).join(' ');
    const second = parts.slice(half).join(' ');
    if (first.toLocaleLowerCase() === second.toLocaleLowerCase()) return first;
  }
  return raw;
}

function collectDaeGroups(root) {
  const isRenderable = (object) => Boolean(object && (object.isMesh || object.isLine || object.isPoints));
  const meshCache = new WeakMap();

  const hasMesh = (object) => {
    if (!object || !object.isObject3D) return false;
    if (meshCache.has(object)) return meshCache.get(object);

    let found = isRenderable(object);
    if (!found) {
      for (const child of object.children) {
        if (hasMesh(child)) {
          found = true;
          break;
        }
      }
    }
    meshCache.set(object, found);
    return found;
  };

  const isLeafElement = (node) => {
    if (!node || !node.isGroup || !node.children.length) return false;

    let hasDirectMesh = false;
    let hasNestedMeshGroup = false;

    for (const child of node.children) {
      if (isRenderable(child)) hasDirectMesh = true;
      else if (child.isGroup && hasMesh(child)) hasNestedMeshGroup = true;
    }
    return hasDirectMesh && !hasNestedMeshGroup;
  };

  const collectElements = (node, output) => {
    for (const child of node.children) {
      if (isRenderable(child)) {
        output.push(child);
      } else if (child.isGroup && hasMesh(child)) {
        if (isLeafElement(child)) output.push(child);
        else collectElements(child, output);
      }
    }
  };

  let typeRoot = root;
  while (typeRoot.children.length === 1) {
    const child = typeRoot.children[0];
    if (!child.isGroup || !child.children.length || !hasMesh(child)) break;
    typeRoot = child;
  }

  const groups = [];
  let fallbackIndex = 0;

  const addGroup = (rawLabel, objects) => {
    if (!objects.length) return;
    const label = daeTypeName(rawLabel) || `Группа ${groups.length + 1}`;
    const elements = objects.map((object) => makeElementDescriptor(object, `Элемент ${++fallbackIndex}`));
    elements.sort((a, b) => ELEMENT_COLLATOR.compare(a.name, b.name));
    groups.push({
      key: `dae:${groups.length}`,
      label,
      color: groupColor(label),
      elements,
      collapsed: true,
    });
  };

  const typeNodes = typeRoot.children.filter((child) => child.isGroup && hasMesh(child));
  const directMeshes = typeRoot.children.filter(isRenderable);
  const allLeaves = typeNodes.length > 1 && typeNodes.every(isLeafElement);

  if (allLeaves) {
    const objects = [...typeNodes, ...directMeshes];
    addGroup(typeRoot.name, objects);
  } else if (typeNodes.length) {
    for (const typeNode of typeNodes) {
      const elements = [];
      collectElements(typeNode, elements);
      addGroup(typeNode.name, elements);
    }
    if (directMeshes.length) addGroup(typeRoot.name, directMeshes);
  } else {
    const elements = [];
    collectElements(typeRoot, elements);
    if (elements.length) addGroup(typeRoot.name, elements);
  }

  if (!groups.length) {
    const elements = [];
    root.traverse((object) => {
      if (isRenderable(object)) elements.push(object);
    });
    addGroup(root.name || 'Модель', elements);
  }

  return groups;
}

function buildElementsPanel(root, panelMode = 'obj') {
  exitFacadeMode();
  clearFacadeRows();
  resetHistory();
  clearSelection();
  dom.elementsList.replaceChildren();
  dom.elementsSearch.value = '';
  dom.elementsList.classList.remove('searching');
  dom.elementsEmpty.hidden = true;

  state.elements = [];
  state.elementGroups = [];
  resetMeshBaseMaterials();
  rememberMeshBaseMaterials(root);

  let panelGroups = panelMode === 'dae' ? collectDaeGroups(root) : collectObjGroups(root);
  dom.elementsGroupNote.textContent = panelMode === 'dae' ? t('byDae') : t('byMaterial');

  const osbElements = [];
  panelGroups = panelGroups.filter((group) => {
    const remaining = [];
    for (const element of group.elements) {
      if (/^board(?:$|[^a-z])/i.test(element.name)) osbElements.push(element);
      else remaining.push(element);
    }
    group.elements = remaining;
    return remaining.length > 0;
  });
  if (osbElements.length) {
    panelGroups.unshift({
      key: 'osb',
      label: 'OSB',
      color: groupColor('OSB'),
      elements: osbElements,
      collapsed: true,
    });
  }

  const seenNames = new Map();
  for (const group of panelGroups) {
    for (const element of group.elements) {
      const seen = seenNames.get(element.name) || 0;
      seenNames.set(element.name, seen + 1);
      element.displayName = seen === 0 ? element.name : `${element.name} · ${seen + 1}`;
    }
  }

  const fragment = document.createDocumentFragment();

  panelGroups.forEach((group, groupIndex) => {
    const groupEl = document.createElement('div');
    groupEl.className = 'element-group';
    groupEl.dataset.group = String(groupIndex);
    groupEl.setAttribute('role', 'listitem');

    const head = document.createElement('div');
    head.className = 'element-group-head';

    const caret = document.createElement('button');
    caret.type = 'button';
    caret.className = 'group-caret';
    caret.setAttribute('aria-expanded', 'true');
    caret.setAttribute('aria-label', `Свернуть группу ${group.label}`);
    const caretSvg = document.createElementNS(SVG_NAMESPACE, 'svg');
    caretSvg.setAttribute('viewBox', '0 0 24 24');
    caretSvg.setAttribute('aria-hidden', 'true');
    const caretUse = document.createElementNS(SVG_NAMESPACE, 'use');
    caretUse.setAttribute('href', '#i-chevron');
    caretSvg.append(caretUse);
    caret.append(caretSvg);

    const dot = document.createElement('span');
    dot.className = 'group-dot';
    dot.style.background = group.color;
    dot.style.color = group.color;

    const groupName = document.createElement('span');
    groupName.className = 'group-name';
    groupName.textContent = group.label;
    groupName.title = group.label;

    const count = document.createElement('span');
    count.className = 'group-count';
    count.textContent = String(group.elements.length);

    const groupEye = makeEyeControl();
    groupEye.button.classList.add('group-eye');

    const shaderButton = document.createElement('button');
    shaderButton.type = 'button';
    shaderButton.className = 'group-shader-btn';
    shaderButton.textContent = t('groupShader');
    shaderButton.title = `${t('groupShaderHint')}: ${group.label}`;
    shaderButton.setAttribute('aria-label', `${t('groupShaderHint')}: ${group.label}`);
    shaderButton.setAttribute('aria-expanded', 'false');

    head.append(caret, dot, groupName, count, shaderButton, groupEye.button);

    const items = document.createElement('div');
    items.className = 'element-items';
    items.setAttribute('role', 'list');

    const groupState = {
      ...group,
      el: groupEl,
      caret,
      countEl: count,
      eye: groupEye.button,
      eyeUse: groupEye.use,
      itemsEl: items,
      shaderButton,
    };
    const shaderPanel = createGroupShaderPanel(groupState);
    groupState.shaderButton = shaderButton;

    group.elements.forEach((element) => {
      const index = state.elements.length;
      const row = document.createElement('div');
      row.className = 'element-item';
      row.dataset.element = String(index);
      row.setAttribute('role', 'listitem');

      const name = document.createElement('span');
      name.className = 'element-name';
      name.textContent = element.displayName || element.name;
      name.title = element.displayName || element.name;

      const triangles = document.createElement('span');
      triangles.className = 'element-tris';
      triangles.textContent = formatTriangles(element.triangles);
      triangles.title = `${INTEGER.format(element.triangles)} треугольников`;

      const focus = makeFocusControl();
      focus.classList.add('item-focus');
      focus.setAttribute('aria-label', `${t('focusElement')}: ${name.textContent}`);
      focus.title = t('focusElement');
      focus.addEventListener('click', (event) => {
        event.stopPropagation();
        focusObjects([element.object]);
      });

      const eye = makeEyeControl();
      eye.button.classList.add('item-eye');
      eye.use.setAttribute('href', '#i-eye');

      row.append(name, triangles, focus, eye.button);
      items.append(row);

      element.row = row;
      element.eye = eye.button;
      element.eyeUse = eye.use;
      element.group = groupState;
      state.elements.push(element);
    });

    groupEl.append(head, shaderPanel, items);
    fragment.append(groupEl);
    if (groupState.collapsed) setGroupCollapsed(groupState, true);
    syncGroupShaderUi(groupState);
    state.elementGroups.push(groupState);
  });

  dom.elementsList.append(fragment);
  dom.elementsCount.textContent = INTEGER.format(state.elements.length);
  dom.elementsEmpty.hidden = state.elements.length > 0;
  dom.elementsEmpty.textContent = state.elements.length ? t('none') : t('noElements');

  state.elementByObject = new WeakMap();
  for (const element of state.elements) {
    element.object.visible = true;
    state.elementByObject.set(element.object, element);
    updateElementRow(element);
  }
  for (const group of state.elementGroups) {
    syncGroupState(group);
  }
  updateVisibilitySummary();

  const complex = state.elementGroups.length > 1 || state.elements.length > 8;
  const autoOpen = !state.panelTouched && window.innerWidth > 900 && complex;
  setPanelOpen(autoOpen ? true : state.panelOpen, false);
  if (typeof renderSidewalkPanelGroup === 'function') renderSidewalkPanelGroup();
  prepareFacadeTargets();
}

function isBatchableMesh(mesh) {
  if (!mesh || !mesh.isMesh || mesh.isSkinnedMesh || mesh.isInstancedMesh) return false;
  if (!mesh.geometry || !mesh.geometry.attributes.position) return false;
  if (Array.isArray(mesh.material) || !mesh.material) return false;
  if (mesh.geometry.morphAttributes && Object.keys(mesh.geometry.morphAttributes).length) return false;

  const drawCount = mesh.geometry.drawRange?.count ?? Infinity;
  if (Number.isFinite(drawCount) && drawCount < mesh.geometry.attributes.position.count) return false;

  return true;
}

function elementBatchMeshes(element) {
  const meshes = [];
  let batchable = true;

  element.object.traverse((child) => {
    if (!child.isMesh) return;
    if (!isBatchableMesh(child)) {
      batchable = false;
      return;
    }
    meshes.push(child);
  });

  return batchable && meshes.length ? meshes : null;
}

function batchLayoutKey(mesh) {
  const geometry = mesh.geometry;
  const attributes = Object.keys(geometry.attributes).sort().map((name) => {
    const attribute = geometry.attributes[name];
    const arrayType = attribute.isInterleavedBufferAttribute
      ? 'interleaved'
      : attribute.array?.constructor?.name || 'unknown';
    return `${name}:${attribute.itemSize}:${attribute.normalized ? 1 : 0}:${arrayType}`;
  }).join(',');

  return `${mesh.material.uuid}|${geometry.index ? 'indexed' : 'plain'}|${attributes}`;
}

function buildBatchedModel() {
  const groups = new Map();
  const batchedElements = [];
  const unbatchedElements = [];

  for (const element of state.elements) {
    element.batchRefs = [];
    const meshes = elementBatchMeshes(element);

    if (!meshes) {
      unbatchedElements.push(element);
      continue;
    }

    batchedElements.push(element);
    for (const mesh of meshes) {
      const key = batchLayoutKey(mesh);
      let group = groups.get(key);
      if (!group) {
        group = { material: mesh.material, meshes: [] };
        groups.set(key, group);
      }
      group.meshes.push({ mesh, element });
    }
  }

  state.batches = [];
  state.unbatchedElements = unbatchedElements;
  state.elementByBatch = new WeakMap();
  state.batchSources = new WeakMap();

  if (!batchedElements.length) return;

  modelHolder.updateMatrixWorld(true);

  for (const group of groups.values()) {
    let vertexCount = 0;
    let indexCount = 0;

    for (const item of group.meshes) {
      const geometry = item.mesh.geometry;
      geometry.computeBoundingSphere();
      vertexCount += geometry.attributes.position.count;
      if (geometry.index) indexCount += geometry.index.count;
    }

    const batch = new THREE.BatchedMesh(group.meshes.length, vertexCount, indexCount, group.material);
    batch.name = `Batch: ${group.material.name || 'material'}`;
    batch.perObjectFrustumCulled = true;
    batch.sortObjects = Boolean(group.material.transparent);
    batch.castShadow = shadowsActive();
    batch.receiveShadow = shadowsActive();

    state.batches.push(batch);
    modelHolder.add(batch);

    const elements = new Array(group.meshes.length);
    const sources = new Array(group.meshes.length);

    for (const { mesh, element } of group.meshes) {
      const geometryId = batch.addGeometry(mesh.geometry);
      const instanceId = batch.addInstance(geometryId);
      elements[instanceId] = element;
      sources[instanceId] = { mesh, element };
      element.batchRefs.push({ batch, instanceId });
    }

    state.elementByBatch.set(batch, elements);
    state.batchSources.set(batch, sources);
  }

  for (const element of batchedElements) {
    modelSources.attach(element.object);
  }
  modelSources.updateMatrixWorld(true);

  for (const batch of state.batches) {
    const sources = state.batchSources.get(batch);
    for (let index = 0; index < sources.length; index++) {
      batch.setMatrixAt(index, sources[index].mesh.matrixWorld);
    }
    batch.computeBoundingSphere();
  }
}

function resetBatchedModel() {
  for (const batch of state.batches) {
    batch.removeFromParent();
    batch.dispose();
  }

  for (const element of state.elements) {
    element.batchRefs = [];
    if (element.object.parent === modelSources) {
      modelHolder.attach(element.object);
    }
  }

  state.batches = [];
  state.unbatchedElements = state.elements.slice();
  state.batchSources = null;
  state.elementByBatch = null;
}

function collectMaterialTextures(material, textures) {
  if (!material) return;
  for (const key of Object.keys(material)) {
    const value = material[key];
    if (value && value.isTexture) textures.add(value);
  }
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
    collectMaterialTextures(material, textures);
    material.dispose();
  }
  for (const texture of textures) texture.dispose();

  root.removeFromParent();
}

function clearModel() {
  if (typeof resetClashAudit === 'function') resetClashAudit();
  disposeAllGroupShaderResources();
  const batchTextures = new Set();
  for (const batch of state.batches) {
    const material = batch.material;
    batch.removeFromParent();
    batch.dispose();
    collectMaterialTextures(material, batchTextures);
    material?.dispose?.();
  }
  for (const texture of batchTextures) texture.dispose();
  state.batches = [];

  while (modelHolder.children.length) {
    disposeObject(modelHolder.children[0]);
  }

  while (modelSources.children.length) {
    const child = modelSources.children[0];
    child.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
    });
    child.removeFromParent();
  }

  state.batches = [];
  state.unbatchedElements = [];
  state.batchSources = null;
  state.elementByBatch = null;
}

function updateStage(radius) {
  const discScale = radius * 8;
  stageDisc.scale.setScalar(discScale);
  stageDisc.position.y = -radius * 0.0025;

  const footprintX = Math.max(state.size.x, radius * 0.16);
  const footprintZ = Math.max(state.size.z, radius * 0.16);
  contactShadow.scale.set(footprintX * 1.62, footprintZ * 1.62, 1);
  contactShadow.position.set(footprintX * 0.08, -radius * 0.001, footprintZ * 0.22);

  const catcherSize = Math.max(radius * 4, 1);
  shadowCatcher.scale.set(catcherSize, catcherSize, 1);
  shadowCatcher.position.set(0, -radius * 0.0005, 0);

  if (gridHelper) {
    gridHelper.removeFromParent();
    gridHelper.geometry.dispose();
    gridHelper.material.dispose();
    gridHelper = null;
  }

  gridHelper = new THREE.GridHelper(radius * 14, 70, 0x53617a, 0x2b3442);
  gridHelper.material.transparent = true;
  gridHelper.material.opacity = 0.55;
  gridHelper.material.depthWrite = false;
  gridHelper.renderOrder = 2;
  gridHelper.position.y = -radius * 0.0004;
  gridHelper.visible = state.grid;
  stageGroup.add(gridHelper);
  stageGroup.visible = true;
  refreshShadowDecorations();
}

function updateLights(radius, height) {
  const center = new THREE.Vector3(0, height * 0.45, 0);
  keyTarget.position.copy(center);

  keyLight.position.set(
    center.x - radius * 1.8,
    center.y + radius * 2.1,
    center.z + radius * 1.9,
  );
  fillLight.position.set(radius * 3.1, center.y + radius * 1.4, radius * 2.1);
  fillLight.intensity = 0.8;

  rimLight.position.set(-radius * 2.8, center.y + radius * 2.1, -radius * 3.3);
  rimLight.intensity = 1.45;

  hemiLight.intensity = 0.34;
  updateShadowCamera();
}

function computeFit() {
  const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
  const tanVertical = Math.tan(halfFov);
  const tanHorizontal = tanVertical * camera.aspect;

  const target = new THREE.Vector3(0, state.height * 0.5, 0);
  const direction = new THREE.Vector3(1, 0.68, 1.15).normalize();
  const elevation = Math.asin(direction.y);
  const horizontal = Math.cos(elevation);
  const startYaw = Math.atan2(direction.x, direction.z);

  const halfX = Math.max(state.size.x * 0.5, 0.0001);
  const halfY = Math.max(state.height * 0.5, 0.0001);
  const halfZ = Math.max(state.size.z * 0.5, 0.0001);
  const up = new THREE.Vector3(0, 1, 0);
  const rel = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const cameraUp = new THREE.Vector3();

  let distance = 0;
  const steps = 32;

  for (let i = 0; i < steps; i++) {
    const yaw = startYaw + (i / steps) * Math.PI * 2;
    dir.set(Math.sin(yaw) * horizontal, Math.sin(elevation), Math.cos(yaw) * horizontal);
    forward.copy(dir).negate();
    right.crossVectors(forward, up).normalize();
    cameraUp.crossVectors(right, forward).normalize();

    for (const x of [-halfX, halfX]) {
      for (const y of [-halfY, halfY]) {
        for (const z of [-halfZ, halfZ]) {
          rel.set(x, y, z);
          const required = rel.dot(dir) + Math.max(
            Math.abs(rel.dot(right)) / tanHorizontal,
            Math.abs(rel.dot(cameraUp)) / tanVertical,
          );
          if (required > distance) distance = required;
        }
      }
    }
  }

  distance = Math.max(distance, state.radius * 0.1) * 1.18;
  if (camera.aspect < 0.8) distance *= 1.2;
  const position = target.clone().addScaledVector(direction, distance);

  return { position, target, distance };
}

function applyCameraLimits() {
  camera.near = Math.max(state.radius * 0.0015, 0.00005);
  camera.far = Math.max(state.radius * 160, 20);
  camera.updateProjectionMatrix();

  controls.minDistance = 0.000001;
  controls.maxDistance = 1e9;
  controls.maxTargetRadius = 1e9;
}

function clearZoomTracking() {
  state.zoomTargetDistance = null;
  state.zoomAnchor = null;
  state.zoomStartCameraOffset = null;
  state.zoomStartTargetOffset = null;
  state.zoomStartDistance = 0;
  state.zoomStartedAt = 0;
}

function updateCameraClipPlanes() {
  if (!state.hasModel) return;

  const distance = camera.position.distanceTo(controls.target);
  // A near plane kept proportional to the orbit distance preserves depth
  // precision at any zoom level, so flush facade sheets stop bleeding through
  // each other when the camera is far away.
  const near = Math.max(distance * 0.01, 0.000001);
  const far = Math.max(distance * 10, state.radius * 200, 100);

  const nearChanged = Math.abs(camera.near - near) > Math.max(near * 0.01, 1e-9);
  const farChanged = Math.abs(camera.far - far) > Math.max(far * 0.01, 1e-6);
  if (nearChanged || farChanged) {
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
  }
}

function flyTo(position, target, duration = 950) {
  clearZoomTracking();
  state.pivotTween = null;
  state.customOrbit = null;
  if (REDUCED_MOTION || duration <= 0) {
    camera.position.copy(position);
    controls.target.copy(target);
    controls.update();
    state.tween = null;
    return;
  }

  state.tween = {
    fromPosition: camera.position.clone(),
    toPosition: position.clone(),
    fromTarget: controls.target.clone(),
    toTarget: target.clone(),
    start: performance.now(),
    duration,
  };
}

function focusObjects(objects, animate = true) {
  const list = (Array.isArray(objects) ? objects : [objects]).filter(Boolean);
  if (!list.length) return;

  const box = new THREE.Box3();
  for (const object of list) box.expandByObject(object);
  if (box.isEmpty()) return;

  const target = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const direction = camera.position.clone().sub(controls.target);
  if (direction.lengthSq() < 1e-8) direction.set(1, 0.68, 1.15);
  direction.normalize();

  const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
  const tanVertical = Math.tan(halfFov);
  const tanHorizontal = tanVertical * camera.aspect;
  const up = new THREE.Vector3(0, 1, 0);
  const forward = direction.clone().negate();
  const right = new THREE.Vector3().crossVectors(forward, up);
  if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
  right.normalize();
  const cameraUp = new THREE.Vector3().crossVectors(right, forward).normalize();

  const half = size.clone().multiplyScalar(0.5);
  const rel = new THREE.Vector3();
  let distance = 0;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        rel.set(half.x * sx, half.y * sy, half.z * sz);
        const required = rel.dot(direction) + Math.max(
          Math.abs(rel.dot(right)) / tanHorizontal,
          Math.abs(rel.dot(cameraUp)) / tanVertical,
        );
        if (required > distance) distance = required;
      }
    }
  }

  distance = Math.max(distance * 1.2, 0.8);
  if (camera.aspect < 0.8) distance *= 1.15;
  const position = target.clone().addScaledVector(direction, distance);
  applyCameraLimits();
  state.userInteracted = false;
  flyTo(position, target, animate ? 620 : 0);
}

function resetView(animate = true) {
  if (!state.hasModel) return;
  const fit = computeFit();
  applyCameraLimits();
  state.userInteracted = false;
  flyTo(fit.position, fit.target, animate ? 900 : 0);
}

function syncToolbar() {
  dom.btnRotate.classList.toggle('active', state.autoRotate);
  dom.btnWire.classList.toggle('active', state.wireframe);
  dom.btnGrid.classList.toggle('active', state.grid);
  dom.btnElements.classList.toggle('active', state.panelOpen);
  dom.btnHideMode.classList.toggle('active', state.hideMode);
  dom.btnRuler.classList.toggle('active', state.rulerMode);
  dom.btnRuler.setAttribute('aria-pressed', String(state.rulerMode));
  dom.btnWalk.classList.toggle('active', state.walkMode);
  dom.btnWalk.setAttribute('aria-pressed', String(state.walkMode));
  if (dom.btnSidewalk) {
    dom.btnSidewalk.classList.toggle('active', state.sidewalkMode === true);
    dom.btnSidewalk.setAttribute('aria-pressed', String(state.sidewalkMode === true));
  }
  dom.btnRotate.setAttribute('aria-pressed', String(state.autoRotate));
  dom.btnWire.setAttribute('aria-pressed', String(state.wireframe));
  dom.btnGrid.setAttribute('aria-pressed', String(state.grid));
  dom.btnElements.setAttribute('aria-pressed', String(state.panelOpen));
  dom.btnHideMode.setAttribute('aria-pressed', String(state.hideMode));
  if (dom.btnDuplicates) {
    dom.btnDuplicates.classList.toggle('active', state.auditDuplicatesOn === true);
    dom.btnDuplicates.setAttribute('aria-pressed', String(state.auditDuplicatesOn === true));
  }
  if (dom.btnIntersections) {
    dom.btnIntersections.classList.toggle('active', state.auditIntersectionsOn === true);
    dom.btnIntersections.setAttribute('aria-pressed', String(state.auditIntersectionsOn === true));
  }
}

function detectFloorLevel(object) {
  object.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(object);
  if (bounds.isEmpty()) return 0;

  const height = bounds.max.y - bounds.min.y;
  if (height <= 1e-9) return bounds.min.y;

  const lowLimit = bounds.min.y + height * 0.3;
  const bucketSize = Math.max(height * 0.002, 1e-5);
  const buckets = new Map();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  object.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;
    const position = mesh.geometry.attributes.position;
    const index = mesh.geometry.index;
    const triangles = index ? index.count / 3 : position.count / 3;

    for (let t = 0; t < triangles; t++) {
      const ia = index ? index.getX(t * 3) : t * 3;
      const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      a.fromBufferAttribute(position, ia).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(position, ib).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(position, ic).applyMatrix4(mesh.matrixWorld);

      ab.subVectors(b, a);
      ac.subVectors(c, a);
      cross.crossVectors(ab, ac);
      const doubleArea = cross.length();
      if (doubleArea < 1e-9) continue;
      if (cross.y / doubleArea < 0.75) continue;

      const centerY = (a.y + b.y + c.y) / 3;
      if (centerY > lowLimit) continue;

      const key = Math.round(centerY / bucketSize);
      buckets.set(key, (buckets.get(key) || 0) + doubleArea * 0.5);
    }
  });

  let bestKey = null;
  let bestArea = 0;
  for (const [key, area] of buckets) {
    if (area > bestArea) {
      bestArea = area;
      bestKey = key;
    }
  }

  if (bestKey === null) return bounds.min.y;
  const footprint = Math.max((bounds.max.x - bounds.min.x) * (bounds.max.z - bounds.min.z), 1e-6);
  if (bestArea < footprint * 0.02) return bounds.min.y;
  return bestKey * bucketSize;
}

function commitModel(object, modelFile, info, urls, materialMode, materials, panelMode = 'obj') {
  const previousUrls = state.objectUrls;

  clearModel();
  resetCameraRigForNewModel();
  if (typeof resetSidewalksForModel === 'function') resetSidewalksForModel();
  modelHolder.add(object);
  state.materials = materials;
  state.modelType = panelMode;

  state.objectUrls = urls;
  for (const url of previousUrls) URL.revokeObjectURL(url);

  state.hasModel = true;
  state.fileName = modelFile.name;
  state.libraryProject = state.pendingLibraryProject || null;
  state.pendingLibraryProject = null;
  state.radius = info.radius;
  state.height = info.height;
  state.size.copy(info.size);
  state.groundY = detectFloorLevel(object);
  state.userInteracted = false;

  const heavy = info.triangles > 1500000 || info.meshes > 2500;
  state.maxPixelRatio = heavy ? 1.25 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, state.maxPixelRatio));
  renderer.setSize(dom.canvas.clientWidth || window.innerWidth, dom.canvas.clientHeight || window.innerHeight, false);
  resizeGraphicsComposer();
  if (heavy) state.autoRotate = false;

  updateStage(info.radius);
  updateLights(info.radius, info.height);
  applyCameraLimits();

  scene.fog.near = info.radius * 4.2;
  scene.fog.far = info.radius * 18;

  const fit = computeFit();
  const introDistance = fit.distance * 1.16;
  camera.position.copy(fit.target).addScaledVector(
    fit.position.clone().sub(fit.target).normalize(),
    introDistance,
  );
  controls.target.copy(fit.target);
  controls.update();
  flyTo(fit.position, fit.target, 1050);

  updateFileHeading();
  state.fileSize = modelFile.size;
  state.materialModeKey = materialMode.includes('DAE') ? 'materialsDae' : materialMode.includes('MTL') ? 'materialsMtl' : 'studioMaterial';
  state.meshCount = info.meshes;
  updateFileSub();
  dom.statTris.textContent = INTEGER.format(info.triangles);
  dom.statVerts.textContent = INTEGER.format(info.vertices);
  dom.statMeshes.textContent = INTEGER.format(info.meshes);
  dom.meshWord.textContent = countWord(info.meshes, 'mesh');
  dom.dimensions.textContent =
    `${formatDimension(info.size.x)} × ${formatDimension(info.size.y)} × ${formatDimension(info.size.z)}`;

  decoGroup.visible = false;
  document.body.classList.add('has-model');
  dom.emptyState.setAttribute('aria-hidden', 'true');
  for (const button of [
    dom.btnElements, dom.btnHideMode, dom.btnReset, dom.btnRotate, dom.btnWire,
    dom.btnGrid, dom.btnRuler, dom.btnWalk, dom.btnShot, dom.btnSidewalk,
    dom.btnDuplicates, dom.btnIntersections,
  ]) {
    if (button) button.disabled = false;
  }
  syncToolbar();
  buildElementsPanel(object, panelMode);
  try {
    buildBatchedModel();
  } catch (error) {
    console.warn('Batching failed; using standard rendering.', error);
    resetBatchedModel();
  }
  applyModelShadowFlags(object);
  for (const batch of state.batches) {
    batch.castShadow = shadowsActive();
    batch.receiveShadow = shadowsActive();
  }
  refreshShadowDecorations();
  scheduleWalkAssetsPreload();
}

function createAssetManager(files, urls, blobUrls) {
  const filesByName = new Map();

  for (const file of files) {
    const key = file.name.toLowerCase();
    if (!filesByName.has(key)) filesByName.set(key, file);
  }

  const manager = new THREE.LoadingManager();
  manager.addHandler(/\.tga$/i, new TGALoader(manager));

  manager.setURLModifier((url) => {
    if (!url || url.startsWith('blob:') || url.startsWith('data:')) return url;
    let decoded = url;
    try {
      decoded = decodeURIComponent(url);
    } catch {
      // Keep the original URL if decoding fails.
    }
    const path = decoded.split(/[?#]/)[0];
    const name = baseName(path);
    const file = filesByName.get(name);
    if (file) {
      if (!blobUrls.has(file)) {
        const blobUrl = URL.createObjectURL(file);
        blobUrls.set(file, blobUrl);
        urls.push(blobUrl);
      }
      return blobUrls.get(file);
    }
    if (IMAGE_FILE.test(name)) {
      state.missingTextures.add(path.split(/[\\/]/).pop());
      return MISSING_TEXTURE;
    }
    return url;
  });

  manager.onError = (url) => {
    if (typeof url === 'string' && !url.startsWith('data:')) {
      state.missingTextures.add(url.split(/[?#]/)[0].split(/[\\/]/).pop());
    }
  };

  return manager;
}

async function loadObjModel(objFile, files) {
  state.loading = true;
  state.missingTextures = new Set();
  const urls = [];
  const blobUrls = new Map();
  const manager = createAssetManager(files, urls, blobUrls);

  showLoader(objFile);
  setLoaderStatus('Чтение файла');

  let objText = '';
  try {
    objText = await readTextFile(objFile, (progress) => {
      setRing(progress, false);
    });

    setRing(100, false);
    setRing(0, true);
    setLoaderStatus('Разбор геометрии');
    await nextPaint();

    const header = objText.slice(0, 65536);
    const mtlReference = header.match(/^\s*mtllib\s+(.+?)\s*$/mi);
    const mtlFiles = files.filter((file) => /\.mtl$/i.test(file.name));
    let mtlFile = null;

    if (mtlReference) {
      const wanted = baseName(mtlReference[1].trim());
      mtlFile = mtlFiles.find((file) => file.name.toLowerCase() === wanted) || null;
    }
    if (!mtlFile && mtlFiles.length) mtlFile = mtlFiles[0];

    let materialCreator = null;
    let overrides = new Map();
    let materialMode = 'студийный материал';

    if (mtlFile) {
      setLoaderStatus('Материалы и текстуры');
      try {
        const mtlText = await mtlFile.text();
        overrides = parsePbrOverrides(mtlText);
        const mtlLoader = new MTLLoader(manager);
        materialCreator = mtlLoader.parse(mtlText, '');
        materialCreator.preload();
        materialMode = 'материалы MTL';
      } catch (error) {
        console.warn('Не удалось разобрать MTL:', error);
        materialCreator = null;
        materialMode = 'студийный материал';
      }
    }

    setLoaderStatus('Сборка модели');
    await nextPaint();

    const objLoader = new OBJLoader(manager);
    if (materialCreator) objLoader.setMaterials(materialCreator);

    const object = objLoader.parse(objText);
    objText = '';

    prepareMeshes(object);

    const nextMaterials = materialCreator
      ? applyMtlMaterials(object, overrides)
      : applyClay(object);

    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    if (bounds.isEmpty()) {
      throw new Error('В файле не найдено геометрии');
    }

    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    object.position.x -= center.x;
    object.position.y -= bounds.min.y;
    object.position.z -= center.z;
    object.updateMatrixWorld(true);

    const finalBounds = new THREE.Box3().setFromObject(object);
    if (finalBounds.isEmpty()) {
      throw new Error('В файле не найдено геометрии');
    }
    const sphere = finalBounds.getBoundingSphere(new THREE.Sphere());
    const stats = countStats(object);
    if (stats.meshes === 0) {
      throw new Error('В файле не найдено полигональных мешей');
    }

    setLoaderStatus('Подготовка сцены');

    const info = {
      ...stats,
      size,
      radius: Math.max(sphere.radius, 0.0001),
      height: Math.max(size.y, 0.0001),
    };

    commitModel(object, objFile, info, urls, materialMode, nextMaterials, 'obj');
    state.currentModelFile = objFile;
    state.currentFiles = files.slice();

    const missingCount = state.missingTextures.size;
    const mtlProblem = !materialCreator && Boolean(mtlReference || mtlFile);
    state.materialsIncomplete = missingCount > 0 || mtlProblem;
    dom.fileWarning.hidden = !state.materialsIncomplete;
    if (missingCount > 0) {
      dom.fileWarningText.textContent = `Не хватает текстур: ${missingCount}`;
    } else if (mtlProblem) {
      dom.fileWarningText.textContent = mtlFile ? 'MTL не удалось прочитать' : 'MTL и текстуры не выбраны';
    }

    hideLoader();

    const warnings = [];
    if (!materialCreator && mtlReference && !mtlFile) {
      warnings.push('В наборе нет MTL — включён нейтральный студийный материал.');
    }
    if (!materialCreator && mtlFile) {
      warnings.push('MTL не удалось разобрать — включён нейтральный материал.');
    }
    if (missingCount > 0) {
      const names = Array.from(state.missingTextures);
      const shown = names.slice(0, 3).join(', ');
      const tail = names.length > 3 ? ` и ещё ${names.length - 3}` : '';
      warnings.push(`В наборе нет текстур: ${shown}${tail}. Откройте папку целиком или добавьте файлы.`);
    }
    if (warnings.length) {
      toast(warnings.join(' '), 'warn', 7800);
    }
    return true;
  } catch (error) {
    console.error(error);
    hideLoader();
    for (const url of urls) URL.revokeObjectURL(url);
    toast(
      `Не удалось открыть модель. ${error && error.message ? error.message : 'Проверьте, что файл является корректным OBJ.'}`,
      'error',
      8000,
    );
    return false;
  } finally {
    state.loading = false;
  }
}

async function loadDaeModel(daeFile, files) {
  state.loading = true;
  state.missingTextures = new Set();
  const urls = [];
  const blobUrls = new Map();
  const manager = createAssetManager(files, urls, blobUrls);

  showLoader(daeFile);
  setLoaderStatus('Чтение DAE');

  try {
    const daeText = await readTextFile(daeFile, (progress) => {
      setRing(progress, false);
    });

    setRing(100, false);
    setRing(0, true);
    setLoaderStatus('Разбор COLLADA');
    await nextPaint();

    const collada = new ColladaLoader(manager).parse(daeText, '');
    if (!collada || !collada.scene) {
      throw new Error('В DAE не найдена сцена');
    }

    const object = new THREE.Group();
    object.name = daeFile.name;
    object.add(collada.scene);
    object.updateMatrixWorld(true);

    prepareMeshes(object);

    setLoaderStatus('Материалы и текстуры');
    await nextPaint();
    const nextMaterials = applyMtlMaterials(object, new Map());

    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    if (bounds.isEmpty()) {
      throw new Error('В DAE не найдено геометрии');
    }

    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    object.position.x -= center.x;
    object.position.y -= bounds.min.y;
    object.position.z -= center.z;
    object.updateMatrixWorld(true);

    const finalBounds = new THREE.Box3().setFromObject(object);
    if (finalBounds.isEmpty()) {
      throw new Error('В DAE не найдено геометрии');
    }

    const sphere = finalBounds.getBoundingSphere(new THREE.Sphere());
    const stats = countStats(object);
    if (stats.meshes === 0) {
      throw new Error('В DAE не найдено полигональных мешей');
    }

    setLoaderStatus('Подготовка сцены');

    const info = {
      ...stats,
      size,
      radius: Math.max(sphere.radius, 0.0001),
      height: Math.max(size.y, 0.0001),
    };

    commitModel(object, daeFile, info, urls, 'материалы DAE', nextMaterials, 'dae');
    state.currentModelFile = daeFile;
    state.currentFiles = files.slice();

    const missingCount = state.missingTextures.size;
    state.materialsIncomplete = missingCount > 0;
    dom.fileWarning.hidden = !state.materialsIncomplete;
    if (missingCount > 0) {
      dom.fileWarningText.textContent = `Не хватает текстур: ${missingCount}`;
    }

    hideLoader();

    if (missingCount > 0) {
      const names = Array.from(state.missingTextures);
      const shown = names.slice(0, 3).join(', ');
      const tail = names.length > 3 ? ` и ещё ${names.length - 3}` : '';
      toast(`В наборе нет текстур: ${shown}${tail}. Откройте папку целиком или добавьте файлы.`, 'warn', 7800);
    }
    return true;
  } catch (error) {
    console.error(error);
    hideLoader();
    for (const url of urls) URL.revokeObjectURL(url);
    toast(
      `Не удалось открыть модель. ${error && error.message ? error.message : 'Проверьте, что файл является корректным DAE.'}`,
      'error',
      8000,
    );
    return false;
  } finally {
    state.loading = false;
  }
}

async function loadModel(modelFile, files) {
  if (/\.dae$/i.test(modelFile.name)) {
    return loadDaeModel(modelFile, files);
  }
  return loadObjModel(modelFile, files);
}

function isSupportedFile(file) {
  return SUPPORTED_FILE.test(file.name);
}

async function collectDroppedFiles(dataTransfer) {
  const entries = [];
  if (dataTransfer.items) {
    for (const item of Array.from(dataTransfer.items)) {
      if (item.kind !== 'file') continue;
      const entry = item.webkitGetAsEntry?.();
      if (entry) entries.push(entry);
    }
  }

  if (entries.length) {
    const collected = [];
    try {
      for (const entry of entries) {
        await walkEntry(entry, collected);
      }
    } catch (error) {
      console.warn('?? ??????? ????????? ????? ???????????? ??????:', error);
    }
    if (collected.length) return collected;
  }

  return Array.from(dataTransfer.files || []);
}

async function walkEntry(entry, collected) {
  if (collected.length >= 600) return;

  if (entry.isFile) {
    if (!isSupportedFile(entry)) return;
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
    if (isSupportedFile(file)) collected.push(file);
    return;
  }

  if (!entry.isDirectory) return;

  const reader = entry.createReader();
  while (collected.length < 600) {
    const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    if (!batch.length) break;
    for (const child of batch) {
      await walkEntry(child, collected);
      if (collected.length >= 600) break;
    }
  }
}

function mergeFileSets(baseFiles, extraFiles) {
  const byName = new Map();
  for (const file of [...(baseFiles || []), ...(extraFiles || [])]) {
    byName.set(file.name.toLowerCase(), file);
  }
  return Array.from(byName.values());
}

async function handleFiles(rawFiles, context = {}) {
  if (state.viewOnly && !context.libraryProject) {
    toast(t('viewOnlyBlocked'), 'warn', 3600);
    return false;
  }
  if (state.loading) {
    toast('Подождите, предыдущая модель ещё открывается.', 'info', 3000);
    return;
  }

  if (state.walkMode) exitWalkMode();
  if (state.rulerMode) exitRulerMode();
  if (state.sidewalkMode) exitSidewalkMode();
  if (state.cameraPlacement) cancelCameraPlacement();
  if (state.cameraLibraryOpen) setCameraLibraryOpen(false);
  if (state.cameraViewOpen) setCameraViewOpen(false);

  const files = Array.from(rawFiles || []).filter(isSupportedFile);
  if (!files.length) {
    toast('Не найдено поддерживаемых файлов. Нужен .dae и текстуры.', 'warn', 6000);
    return;
  }

  const sortedModels = files
    .filter((file) => /\.(dae|obj)$/i.test(file.name))
    .sort((a, b) => {
      const depthA = (a.webkitRelativePath || '').split(/[\\/]/).length;
      const depthB = (b.webkitRelativePath || '').split(/[\\/]/).length;
      if (depthA !== depthB) return depthA - depthB;
      return b.size - a.size;
    });

  const daeModels = sortedModels.filter((file) => /\.dae$/i.test(file.name));
  const models = daeModels.length ? daeModels : sortedModels;

  if (!models.length) {
    if (state.hasModel && state.currentModelFile && state.currentFiles) {
      const merged = mergeFileSets(state.currentFiles, files);
      return (await loadModel(state.currentModelFile, merged)) === true;
    }
    toast('Нужен файл .dae. Можно перетащить его вместе с текстурами или выбрать папку целиком.', 'warn', 6000);
    return false;
  }

  state.pendingLibraryProject = context.libraryProject || null;
  const loaded = await loadModel(models[0], files);
  state.pendingLibraryProject = null;
  if (!loaded) return false;

  if (!context.facade) return true;

  showLoader({ name: t('facadeLoadingTitle'), size: 0 });
  setLoaderStatus(t('facadeLoadingMetal'));
  setRing(8, true);
  try {
    await restoreFacadeProject(context.facade, {
      onProgress: ({ loaded, total }) => {
        if (!total) return;
        setRing(8 + 92 * Math.min(loaded / total, 1), false);
        setLoaderStatus(t('facadeLoadingMetalProgress', { n: loaded, total }));
      },
    });
  } catch (error) {
    console.warn('Could not restore the saved facade', error);
    toast(t('facadeRestoreFailed'), 'warn', 4200);
  } finally {
    hideLoader();
  }
  return true;
}

function downloadPreview() {
  if (!state.hasModel) return;

  try {
    renderFrame();
    const source = renderer.domElement;
    const width = source.width;
    const height = source.height;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');

    const background = context.createLinearGradient(0, 0, 0, height);
    background.addColorStop(0, '#172030');
    background.addColorStop(0.55, '#0b0f16');
    background.addColorStop(1, '#06070a');
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);

    const glow = context.createRadialGradient(
      width * 0.52, height * 0.22, 0,
      width * 0.52, height * 0.22, Math.max(width, height) * 0.72,
    );
    glow.addColorStop(0, 'rgba(104, 137, 220, .16)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);

    context.drawImage(source, 0, 0);

    const vignette = context.createRadialGradient(
      width / 2, height / 2, Math.min(width, height) * 0.32,
      width / 2, height / 2, Math.max(width, height) * 0.78,
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, .55)');
    context.fillStyle = vignette;
    context.fillRect(0, 0, width, height);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement('a');
      const name = state.fileName.replace(/\.obj$/i, '').replace(/[^\wа-яё-]+/gi, '_') || 'model';
      link.href = URL.createObjectURL(blob);
      link.download = `${name}-preview.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1500);
      toast('Превью сохранено в PNG.', 'info', 3200);
    }, 'image/png');
  } catch (error) {
    console.error(error);
    toast('Не удалось сохранить превью.', 'error', 4000);
  }
}

function onResize() {
  const width = Math.max(1, dom.canvas.clientWidth || window.innerWidth);
  const height = Math.max(1, dom.canvas.clientHeight || window.innerHeight);

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, state.maxPixelRatio));
  renderer.setSize(width, height, false);
  rulerLineMaterial.resolution.set(width, height);
  rulerDimMaterial.resolution.set(width, height);
  rulerPreviewMaterial.resolution.set(width, height);
  rulerGuideMaterial.resolution.set(width, height);
  if (typeof updateClashAuditLineResolution === 'function') updateClashAuditLineResolution();

  decoGroup.visible = !state.hasModel && width > 1180;

  if (state.hasModel && !state.userInteracted && !state.tween) {
    const fit = computeFit();
    camera.position.copy(fit.position);
    controls.target.copy(fit.target);
    controls.update();
  }
  resizeGraphicsComposer();
}

