const selectionEdgeCache = new WeakMap();

/**
 * Cached local-space edge vertices for a geometry (EdgesGeometry with the same
 * 25° threshold as before). Reused across selections so repeated clicks never
 * rebuild edges for the same meshes.
 */
function selectionEdgePositions(geometry) {
  const cached = selectionEdgeCache.get(geometry);
  if (cached) return cached;
  const edges = new THREE.EdgesGeometry(geometry, 25);
  const position = edges.attributes?.position;
  const data = position && position.count > 0
    ? new Float32Array(position.array)
    : new Float32Array(0);
  edges.dispose();
  selectionEdgeCache.set(geometry, data);
  return data;
}

function meshTintData(mesh) {
  const geometry = mesh.geometry;
  const position = geometry?.attributes?.position;
  if (!position) return null;
  const index = geometry.index;
  const triCount = index
    ? Math.floor(index.count / 3)
    : Math.floor(position.count / 3);
  if (triCount < 1) return null;
  const fast = Boolean(
    position.array
    && !position.isInterleavedBufferAttribute
    && !position.isInstancedBufferAttribute
    && (!index || (index.array && !index.isInterleavedBufferAttribute)),
  );
  return { position, index, triCount, fast };
}

function writeTintTriangles(data, matrix, target, offset) {
  const m = matrix.elements;
  const m0 = m[0]; const m1 = m[1]; const m2 = m[2];
  const m4 = m[4]; const m5 = m[5]; const m6 = m[6];
  const m8 = m[8]; const m9 = m[9]; const m10 = m[10];
  const m12 = m[12]; const m13 = m[13]; const m14 = m[14];
  const { position, index, triCount, fast } = data;
  let out = offset;
  if (fast) {
    const arr = position.array;
    const itemSize = position.itemSize;
    const posOffset = position.offset || 0;
    const indices = index ? index.array : null;
    for (let t = 0; t < triCount; t++) {
      for (let corner = 0; corner < 3; corner++) {
        const vi = indices ? indices[t * 3 + corner] : t * 3 + corner;
        const p = posOffset + vi * itemSize;
        const x = arr[p]; const y = arr[p + 1]; const z = arr[p + 2];
        target[out++] = m0 * x + m4 * y + m8 * z + m12;
        target[out++] = m1 * x + m5 * y + m9 * z + m13;
        target[out++] = m2 * x + m6 * y + m10 * z + m14;
      }
    }
  } else {
    for (let t = 0; t < triCount; t++) {
      for (let corner = 0; corner < 3; corner++) {
        const vi = index ? index.getX(t * 3 + corner) : t * 3 + corner;
        const x = position.getX(vi); const y = position.getY(vi); const z = position.getZ(vi);
        target[out++] = m0 * x + m4 * y + m8 * z + m12;
        target[out++] = m1 * x + m5 * y + m9 * z + m13;
        target[out++] = m2 * x + m6 * y + m10 * z + m14;
      }
    }
  }
  return out;
}

function writeTransformedEdges(edges, matrix, target, offset) {
  const m = matrix.elements;
  const m0 = m[0]; const m1 = m[1]; const m2 = m[2];
  const m4 = m[4]; const m5 = m[5]; const m6 = m[6];
  const m8 = m[8]; const m9 = m[9]; const m10 = m[10];
  const m12 = m[12]; const m13 = m[13]; const m14 = m[14];
  let out = offset;
  for (let i = 0; i < edges.length; i += 3) {
    const x = edges[i]; const y = edges[i + 1]; const z = edges[i + 2];
    target[out++] = m0 * x + m4 * y + m8 * z + m12;
    target[out++] = m1 * x + m5 * y + m9 * z + m13;
    target[out++] = m2 * x + m6 * y + m10 * z + m14;
  }
  return out;
}

function clearSelectionOutline() {
  const geometries = new Set();
  for (const child of [...selectionOutline.children]) {
    selectionOutline.remove(child);
    if (child.geometry) geometries.add(child.geometry);
  }
  for (const child of [...selectionTint.children]) {
    selectionTint.remove(child);
    if (child.geometry) geometries.add(child.geometry);
  }
  for (const geometry of geometries) geometry.dispose();

  selectionOutline.visible = false;
  selectionTint.visible = false;
}

/**
 * Builds the selection overlay as two merged draw calls: one LineSegments with
 * every selected edge and one Mesh with every selected triangle. Selecting
 * hundreds or thousands of elements no longer creates thousands of per-mesh
 * objects every click.
 */
function buildSelectionOutline(elements) {
  clearSelectionOutline();
  if (!elements?.length) return;

  const meshes = [];
  let edgeVertexCount = 0;
  let tintTriangleCount = 0;
  const seen = new Set();

  for (const element of elements) {
    const object = element?.object;
    if (!object || !object.visible || seen.has(object)) continue;
    seen.add(object);
    object.updateWorldMatrix(true, true);
    object.traverse((mesh) => {
      if (!mesh.isMesh || !mesh.geometry || mesh.visible === false) return;
      const tintData = meshTintData(mesh);
      if (!tintData) return;
      const edges = selectionEdgePositions(mesh.geometry);
      meshes.push({ mesh, tintData, edges });
      edgeVertexCount += Math.floor(edges.length / 3);
      tintTriangleCount += tintData.triCount;
    });
  }
  if (!meshes.length) return;

  if (edgeVertexCount > 0) {
    const edgePositions = new Float32Array(edgeVertexCount * 3);
    let offset = 0;
    for (const item of meshes) {
      if (!item.edges.length) continue;
      offset = writeTransformedEdges(item.edges, item.mesh.matrixWorld, edgePositions, offset);
    }
    const edgeGeometry = new THREE.BufferGeometry();
    edgeGeometry.setAttribute('position', new THREE.BufferAttribute(edgePositions, 3));
    const line = new THREE.LineSegments(edgeGeometry, selectionEdgeMaterial);
    line.renderOrder = 999;
    line.frustumCulled = false;
    selectionOutline.add(line);
  }

  if (tintTriangleCount > 0) {
    const tintPositions = new Float32Array(tintTriangleCount * 9);
    let offset = 0;
    for (const item of meshes) {
      offset = writeTintTriangles(item.tintData, item.mesh.matrixWorld, tintPositions, offset);
    }
    const tintGeometry = new THREE.BufferGeometry();
    tintGeometry.setAttribute('position', new THREE.BufferAttribute(tintPositions, 3));
    const tint = new THREE.Mesh(tintGeometry, selectionTintMaterial);
    tint.renderOrder = 998;
    tint.frustumCulled = false;
    selectionTint.add(tint);
  }

  selectionOutline.visible = selectionOutline.children.length > 0;
  selectionTint.visible = selectionTint.children.length > 0;
}

function isElementSelected(element) {
  return state.selectedElements.includes(element);
}

function selectionLabel() {
  const list = state.selectedElements;
  if (!list.length) return '';
  if (list.length === 1) return list[0].displayName || list[0].name;
  return `${list.length} ${t('selected')}`;
}

function updateSelectionBar() {
  const label = selectionLabel();
  if (!label) {
    dom.selectionBar.classList.remove('visible');
    dom.selectionBar.setAttribute('aria-hidden', 'true');
    dom.selectionName.textContent = '';
    dom.selectionName.title = '';
    document.body.classList.remove('has-selection');
    return;
  }

  dom.selectionName.textContent = label;
  dom.selectionName.title = label;
  dom.selectionBar.classList.add('visible');
  dom.selectionBar.setAttribute('aria-hidden', 'false');
  document.body.classList.add('has-selection');
}

function refreshSelectionUI() {
  const selectedSet = new Set(state.selectedElements);
  for (const element of state.elements) {
    element.row.classList.toggle('is-selected', selectedSet.has(element));
  }

  for (const group of state.elementGroups) {
    let selected = 0;
    for (const element of group.elements) {
      if (selectedSet.has(element)) selected++;
    }
    group.el.classList.toggle('has-selected', selected > 0);
    group.el.classList.toggle('all-selected', selected === group.elements.length && selected > 0);
  }

  buildSelectionOutline(state.selectedElements);
  updateSelectionBar();
  rebuildBeamBadges();
  if (typeof syncSidewalkPanelSelection === 'function') syncSidewalkPanelSelection();
}

function revealElementInPanel(element) {
  if (!element || !element.row || !element.group) return;

  if (!state.panelOpen && window.innerWidth > 900 && !state.panelTouched) setPanelOpen(true, false);
  if (!state.panelOpen) return;

  if (dom.elementsSearch.value.trim() && element.row.classList.contains('search-hidden')) {
    dom.elementsSearch.value = '';
    applyElementSearch();
  }

  if (element.group.collapsed) setGroupCollapsed(element.group, false);

  const scrollToRow = () => {
    const list = dom.elementsList;
    if (!list || !element.row.isConnected) return;
    const rowRect = element.row.getBoundingClientRect();
    if (rowRect.height <= 0) return;
    const listRect = list.getBoundingClientRect();
    const target = list.scrollTop + rowRect.top - listRect.top - (list.clientHeight - rowRect.height) / 2;
    const maxScroll = Math.max(0, list.scrollHeight - list.clientHeight);
    list.scrollTop = THREE.MathUtils.clamp(target, 0, maxScroll);
  };

  scrollToRow();
  requestAnimationFrame(scrollToRow);
}

function selectElement(element, additive = false) {
  if (!element || !element.object.visible) return;
  clearFacadeSelection();
  if (typeof clearSidewalkSelection === 'function') clearSidewalkSelection();

  if (additive) {
    if (isElementSelected(element)) {
      state.selectedElements = state.selectedElements.filter((item) => item !== element);
    } else {
      state.selectedElements = [...state.selectedElements, element];
    }
  } else {
    state.selectedElements = [element];
  }
  refreshSelectionUI();
  revealElementInPanel(element);
}

function selectGroup(group, additive = false) {
  const candidates = group.elements.filter((element) => element.object.visible);
  if (!candidates.length) return;
  if (typeof clearSidewalkSelection === 'function') clearSidewalkSelection();

  if (additive) {
    const next = new Set(state.selectedElements);
    for (const element of candidates) next.add(element);
    state.selectedElements = Array.from(next);
  } else {
    state.selectedElements = candidates.slice();
  }
  refreshSelectionUI();
  revealElementInPanel(candidates[0]);
}

function clearSelection() {
  state.selectedElements = [];
  if (typeof clearSidewalkSelection === 'function') clearSidewalkSelection();
  refreshSelectionUI();
}

function setHideMode(enabled, announce = true) {
  if (enabled && state.facadeMode) exitFacadeMode();
  if (enabled && state.sidewalkMode) exitSidewalkMode();
  state.hideMode = enabled;
  dom.canvas.classList.toggle('hide-mode', enabled);
  dom.canvas.style.cursor = enabled ? 'crosshair' : '';
  if (enabled) clearSelection();
  syncToolbar();

  if (announce && state.hasModel) {
    toast(
      enabled ? t('modeOn') : t('modeOff'),
      'info',
      3000,
    );
  }
}

function hideElementsInViewport(elements) {
  const list = (elements || []).filter((element) => element && element.object.visible);
  if (!list.length) return;

  const groups = new Set(list.map((element) => element.group));

  recordHistoryAction(t('historyHide'), () => {
    state.selectedElements = [];
    clearSelection();

    for (const element of list) {
      setElementVisible(element, false);
    }
    for (const group of groups) syncGroupState(group);
    updateVisibilitySummary();
  });

  const text = list.length === 1
    ? t('hiddenOne', { name: list[0].displayName || list[0].name })
    : t('hiddenMany', { n: list.length });

  toast(text, 'info', 6500, { label: t('undo'), onClick: undoHistory });
}

function hideElementInViewport(element) {
  hideElementsInViewport([element]);
}

function applyElementSearch() {
  const query = dom.elementsSearch.value.trim().toLocaleLowerCase('ru');
  dom.elementsList.classList.toggle('searching', Boolean(query));

  let matches = 0;
  for (const group of state.elementGroups) {
    const groupMatches = Boolean(query) && group.label.toLocaleLowerCase('ru').includes(query);
    let groupMatchesCount = 0;

    for (const element of group.elements) {
      const matchesElement = !query || groupMatches || element.nameLower.includes(query);
      element.row.classList.toggle('search-hidden', !matchesElement);
      if (matchesElement) groupMatchesCount++;
    }

    group.el.classList.toggle('search-hidden', groupMatchesCount === 0);
    matches += groupMatchesCount;
  }

  const sidewalkMatches = typeof applySidewalkPanelSearch === 'function'
    ? applySidewalkPanelSearch(query)
    : 0;
  matches += sidewalkMatches;

  dom.elementsEmpty.hidden = matches > 0;
  if (query) {
    const total = state.elements.length + (typeof sidewalkSpecs !== 'undefined' ? sidewalkSpecs.length : 0);
    dom.elementsMeta.textContent = `${matches} ${t('of')} ${total}`;
  } else {
    updatePanelMeta();
  }
}

function setPanelOpen(open, touched = true) {
  state.panelOpen = open;
  if (touched) state.panelTouched = true;

  dom.elementsPanel.classList.toggle('open', open);
  dom.elementsPanel.setAttribute('aria-hidden', String(!open));
  if (!open) dom.elementsSearch.blur();
  syncToolbar();
}

function toggleElementsPanel() {
  if (!state.hasModel) return;
  setPanelOpen(!state.panelOpen, true);
}

