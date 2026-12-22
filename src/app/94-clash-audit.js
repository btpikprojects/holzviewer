/* ---------- clash audit: duplicates & intersections ---------- */

const CLASH_DUPLICATE_TOLERANCE = 0.001; // 1 mm
const CLASH_TOLERANCE_MIN_MM = 0;
const CLASH_TOLERANCE_MAX_MM = 500;
const CLASH_ROW_LIMIT = 200;

const clashDuplicateOutline = new THREE.Group();
clashDuplicateOutline.name = 'Audit duplicate outline';
clashDuplicateOutline.visible = false;
clashDuplicateOutline.renderOrder = 1002;
scene.add(clashDuplicateOutline);

const clashDuplicateTint = new THREE.Group();
clashDuplicateTint.name = 'Audit duplicate tint';
clashDuplicateTint.visible = false;
clashDuplicateTint.renderOrder = 1001;
scene.add(clashDuplicateTint);

const clashDuplicateEdgeMaterial = new THREE.LineBasicMaterial({
  color: 0xb46bff,
  transparent: true,
  opacity: 0.95,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const clashDuplicateTintMaterial = new THREE.MeshBasicMaterial({
  color: 0xb46bff,
  transparent: true,
  opacity: 0.22,
  depthTest: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});

const clashIntersectionGroup = new THREE.Group();
clashIntersectionGroup.name = 'Audit intersections';
clashIntersectionGroup.visible = false;
scene.add(clashIntersectionGroup);

const clashIntersectionLineMaterial = new LineMaterial({
  color: 0xff3b30,
  linewidth: 2.6,
  transparent: true,
  opacity: 0.96,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});
clashIntersectionLineMaterial.resolution.set(window.innerWidth, window.innerHeight);

const clashIntersectionPointMaterial = new THREE.PointsMaterial({
  color: 0xff6a5c,
  size: 6,
  sizeAttenuation: false,
  transparent: true,
  opacity: 0.95,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const clashAudit = {
  cache: new WeakMap(),
  entries: [],
  duplicates: null,
  intersections: null,
  rawIntersectionPairs: null,
  refreshTimer: 0,
  pendingTimer: 0,
  pendingAnnounce: false,
  pendingMode: '',
  busy: false,
};

function clashElementTriangles(element) {
  if (clashAudit.cache.has(element)) return clashAudit.cache.get(element);
  const object = element?.object;
  if (!object) return null;
  object.updateWorldMatrix(true, true);

  const parts = [];
  let total = 0;
  object.traverse((mesh) => {
    if (!mesh.isMesh || mesh.visible === false || !mesh.geometry) return;
    const position = mesh.geometry.attributes?.position;
    if (!position || position.itemSize < 3) return;
    const index = mesh.geometry.index;
    const triCount = index
      ? Math.floor(index.count / 3)
      : Math.floor(position.count / 3);
    if (triCount < 1) return;

    const triangles = new Float64Array(triCount * 9);
    const m = mesh.matrixWorld.elements;
    const m0 = m[0]; const m1 = m[1]; const m2 = m[2];
    const m4 = m[4]; const m5 = m[5]; const m6 = m[6];
    const m8 = m[8]; const m9 = m[9]; const m10 = m[10];
    const m12 = m[12]; const m13 = m[13]; const m14 = m[14];
    const itemSize = position.itemSize;
    const posOffset = position.offset || 0;
    const posArray = position.isInterleavedBufferAttribute ? null : position.array;
    const indexArray = index && !index.isInterleavedBufferAttribute ? index.array : null;
    let out = 0;

    if (posArray && (!index || indexArray)) {
      for (let t = 0; t < triCount; t++) {
        for (let corner = 0; corner < 3; corner++) {
          const vi = index ? indexArray[t * 3 + corner] : t * 3 + corner;
          const p = posOffset + vi * itemSize;
          const x = posArray[p];
          const y = posArray[p + 1];
          const z = posArray[p + 2];
          triangles[out++] = m0 * x + m4 * y + m8 * z + m12;
          triangles[out++] = m1 * x + m5 * y + m9 * z + m13;
          triangles[out++] = m2 * x + m6 * y + m10 * z + m14;
        }
      }
    } else {
      for (let t = 0; t < triCount; t++) {
        for (let corner = 0; corner < 3; corner++) {
          const vi = index ? index.getX(t * 3 + corner) : t * 3 + corner;
          const x = position.getX(vi);
          const y = position.getY(vi);
          const z = position.getZ(vi);
          triangles[out++] = m0 * x + m4 * y + m8 * z + m12;
          triangles[out++] = m1 * x + m5 * y + m9 * z + m13;
          triangles[out++] = m2 * x + m6 * y + m10 * z + m14;
        }
      }
    }
    parts.push(triangles);
    total += triangles.length;
  });

  if (!total) {
    clashAudit.cache.set(element, null);
    return null;
  }
  let merged;
  if (parts.length === 1) {
    merged = parts[0];
  } else {
    merged = new Float64Array(total);
    let offset = 0;
    for (const part of parts) {
      merged.set(part, offset);
      offset += part.length;
    }
  }
  const prepared = prepareTriangleSet(merged);
  const result = prepared.count > 0 ? prepared : null;
  clashAudit.cache.set(element, result);
  return result;
}

function clashVisibleEntries() {
  const entries = [];
  const elements = state.elements || [];
  for (let i = 0; i < elements.length; i++) {
    const element = elements[i];
    if (!element || element.object?.visible === false) continue;
    const set = clashElementTriangles(element);
    if (set) entries.push({ element, set });
  }
  return entries;
}

function runClashDuplicates(entries) {
  const sets = entries.map((entry) => entry.set);
  const rawGroups = detectDuplicateGroups(sets, { tolerance: CLASH_DUPLICATE_TOLERANCE });
  const groups = rawGroups.map((indices) => {
    const elements = indices.map((index) => entries[index].element);
    return {
      indices,
      elements,
      groupLabels: Array.from(new Set(elements
        .map((element) => element.group?.label || '')
        .filter(Boolean))),
    };
  });
  const objectCount = groups.reduce((sum, group) => sum + group.elements.length, 0);
  const pairCount = groups.reduce(
    (sum, group) => sum + (group.elements.length * (group.elements.length - 1)) / 2,
    0,
  );
  return { groups, objectCount, pairCount };
}

function clashExcludeSet(groups, entryCount) {
  const exclude = new Set();
  for (const group of groups) {
    const indices = group.indices;
    for (let i = 0; i < indices.length; i++) {
      for (let j = i + 1; j < indices.length; j++) {
        const lo = Math.min(indices[i], indices[j]);
        const hi = Math.max(indices[i], indices[j]);
        exclude.add(lo * entryCount + hi);
      }
    }
  }
  return exclude;
}

function isClashOsbElement(element) {
  if (!element) return false;
  if (element.group?.key === 'osb' || /^osb$/i.test(element.group?.label || '')) return true;
  const name = String(element.name || '');
  return /^board(?:$|[^a-z])/i.test(name) || /\bosb\b/i.test(name);
}

function isClashWoodElement(element) {
  if (!element || isClashOsbElement(element)) return false;
  if (state.facadeConcreteTargets?.includes(element)) return false;
  if (state.facadeTorblechConcreteTargets?.includes(element)) return false;
  const name = String(element.name || '').trim();
  if (/^(door|window)$/i.test(name)) return false;
  if (/^3d\s*object\b/i.test(name)) return false;
  if (/shape$/i.test(name)) return false;
  return true;
}

function isClashOsbWoodPair(a, b) {
  return (isClashOsbElement(a) && isClashWoodElement(b))
    || (isClashOsbElement(b) && isClashWoodElement(a));
}

function runClashIntersections(entries, duplicates) {
  const sets = entries.map((entry) => entry.set);
  const exclude = clashExcludeSet(duplicates.groups, entries.length);
  const ignore = (a, b) => isClashOsbWoodPair(entries[a].element, entries[b].element);
  // Compute every strict crossing once with its depth; the millimetre
  // tolerance is then only a cheap filter so edits stay instant.
  const rawPairs = detectIntersections(sets, { tolerance: 0, exclude, ignore });
  const pairs = rawPairs.map((pair) => ({
    a: entries[pair.a].element,
    b: entries[pair.b].element,
    depth: pair.depth,
    segments: pair.segments,
    point: pair.point,
  }));
  pairs.sort((left, right) => right.depth - left.depth);
  return pairs;
}

function filterClashPairs(rawPairs, toleranceMm) {
  const tolerance = Math.max(0, toleranceMm) / 1000;
  if (tolerance <= 0) return rawPairs.slice();
  return rawPairs.filter((pair) => pair.depth > tolerance);
}

function clearClashOverlayGroup(group) {
  const geometries = new Set();
  for (const child of [...group.children]) {
    group.remove(child);
    if (child.geometry) geometries.add(child.geometry);
  }
  for (const geometry of geometries) geometry.dispose();
}

function clearDuplicateOverlay() {
  clearClashOverlayGroup(clashDuplicateOutline);
  clearClashOverlayGroup(clashDuplicateTint);
  clashDuplicateOutline.visible = false;
  clashDuplicateTint.visible = false;
}

function clearIntersectionOverlay() {
  clearClashOverlayGroup(clashIntersectionGroup);
  clashIntersectionGroup.visible = false;
}

function buildDuplicateOverlay(duplicates) {
  clearDuplicateOverlay();
  const seen = new Set();
  for (const group of duplicates?.groups || []) {
    for (const element of group.elements) {
      const object = element?.object;
      if (!object || seen.has(object) || object.visible === false) continue;
      seen.add(object);
      object.updateWorldMatrix(true, true);
      object.traverse((mesh) => {
        if (!mesh.isMesh || mesh.visible === false || !mesh.geometry) return;
        const tint = new THREE.Mesh(mesh.geometry, clashDuplicateTintMaterial);
        tint.matrixAutoUpdate = false;
        tint.matrix.copy(mesh.matrixWorld);
        tint.renderOrder = 1001;
        tint.frustumCulled = false;
        clashDuplicateTint.add(tint);

        const edges = new THREE.EdgesGeometry(mesh.geometry, 25);
        const position = edges.attributes.position;
        if (!position || position.count === 0) {
          edges.dispose();
          return;
        }
        const line = new THREE.LineSegments(edges, clashDuplicateEdgeMaterial);
        line.matrixAutoUpdate = false;
        line.matrix.copy(mesh.matrixWorld);
        line.renderOrder = 1002;
        line.frustumCulled = false;
        clashDuplicateOutline.add(line);
      });
    }
  }
  clashDuplicateOutline.visible = clashDuplicateOutline.children.length > 0;
  clashDuplicateTint.visible = clashDuplicateTint.children.length > 0;
}

function buildIntersectionOverlay(intersections) {
  clearIntersectionOverlay();
  const pairs = intersections?.pairs || [];
  if (!pairs.length) return;

  let segmentCount = 0;
  for (const pair of pairs) segmentCount += Math.floor(pair.segments.length / 6);
  const linePositions = new Float32Array(segmentCount * 6);
  const points = [];
  let offset = 0;
  for (const pair of pairs) {
    if (pair.segments.length) {
      linePositions.set(pair.segments, offset);
      offset += pair.segments.length;
    }
    if (pair.point) points.push(pair.point[0], pair.point[1], pair.point[2]);
  }

  if (segmentCount > 0) {
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(linePositions);
    const lines = new LineSegments2(geometry, clashIntersectionLineMaterial);
    lines.frustumCulled = false;
    lines.renderOrder = 1004;
    clashIntersectionGroup.add(lines);
  }
  if (points.length) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    const markers = new THREE.Points(geometry, clashIntersectionPointMaterial);
    markers.frustumCulled = false;
    markers.renderOrder = 1005;
    clashIntersectionGroup.add(markers);
  }
  clashIntersectionGroup.visible = clashIntersectionGroup.children.length > 0;
}

function clashElementLabel(element) {
  return element?.displayName || element?.name || '—';
}

function focusClashElements(elements) {
  const objects = (elements || [])
    .map((element) => element?.object)
    .filter(Boolean);
  if (!objects.length) return;
  focusObjects(objects, true);
}

function syncAuditPanelVisibility() {
  const open = state.auditDuplicatesOn === true || state.auditIntersectionsOn === true;
  dom.auditPanel.hidden = !open;
  dom.auditPanel.setAttribute('aria-hidden', String(!open));
  if (!open) {
    dom.auditDuplicatesSection.hidden = true;
    dom.auditIntersectionsSection.hidden = true;
  }
}

function renderAuditPanel() {
  syncAuditPanelVisibility();
  const open = state.auditDuplicatesOn === true || state.auditIntersectionsOn === true;
  if (!open) return;
  const busy = clashAudit.busy === true;

  dom.auditDuplicatesSection.hidden = state.auditDuplicatesOn !== true;
  dom.auditIntersectionsSection.hidden = state.auditIntersectionsOn !== true;

  if (state.auditDuplicatesOn) {
    const duplicates = clashAudit.duplicates;
    const groups = duplicates?.groups || [];
    dom.auditDuplicatesCount.textContent = INTEGER.format(groups.length);
    dom.auditDuplicatesMeta.textContent = busy
      ? t('auditChecking')
      : groups.length
        ? t('auditDuplicatesMeta', {
          groups: INTEGER.format(groups.length),
          objects: INTEGER.format(duplicates.objectCount),
        })
        : '';
    dom.auditDuplicatesEmpty.hidden = busy || groups.length > 0;
    const list = dom.auditDuplicatesList;
    list.replaceChildren();
    if (!busy) {
      for (const group of groups) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'audit-row';
        row.title = t('auditFocusTitle');

        const main = document.createElement('span');
        main.className = 'audit-row-main';
        const title = document.createElement('span');
        title.className = 'audit-row-title';
        title.textContent = `${group.elements.length} × ${clashElementLabel(group.elements[0])}`;
        main.append(title);

        const sub = document.createElement('span');
        sub.className = 'audit-row-sub';
        sub.textContent = group.groupLabels.join(' · ');

        row.append(main, sub);
        row.addEventListener('click', () => focusClashElements(group.elements));
        list.append(row);
      }
    }
  }

  if (state.auditIntersectionsOn) {
    const intersections = clashAudit.intersections;
    const pairs = intersections?.pairs || [];
    dom.auditIntersectionsCount.textContent = INTEGER.format(pairs.length);
    dom.auditIntersectionsMeta.textContent = busy
      ? t('auditChecking')
      : pairs.length
        ? t('auditIntersectionsMeta', { pairs: INTEGER.format(pairs.length) })
        : '';
    dom.auditIntersectionsEmpty.hidden = busy || pairs.length > 0;
    dom.auditToleranceLabel.textContent = t('auditToleranceLabel');
    dom.auditToleranceInput.title = t('auditToleranceHint');
    dom.auditToleranceInput.disabled = busy;
    if (document.activeElement !== dom.auditToleranceInput) {
      dom.auditToleranceInput.value = String(state.auditToleranceMm);
    }

    const list = dom.auditIntersectionsList;
    list.replaceChildren();
    if (!busy) {
      for (const pair of pairs.slice(0, CLASH_ROW_LIMIT)) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'audit-row';
        row.title = t('auditFocusTitle');

        const main = document.createElement('span');
        main.className = 'audit-row-main';
        const title = document.createElement('span');
        title.className = 'audit-row-title';
        title.textContent = `${clashElementLabel(pair.a)} ↔ ${clashElementLabel(pair.b)}`;
        const depth = document.createElement('span');
        depth.className = 'audit-row-depth';
        const mm = pair.depth * 1000;
        depth.textContent = t('auditDepth', {
          mm: INTEGER.format(mm >= 100 ? Math.round(mm) : Math.round(mm * 10) / 10),
        });
        main.append(title, depth);

        const sub = document.createElement('span');
        sub.className = 'audit-row-sub';
        const labels = [pair.a?.group?.label, pair.b?.group?.label].filter(Boolean);
        sub.textContent = labels.join(' ↔ ');

        row.append(main, sub);
        row.addEventListener('click', () => focusClashElements([pair.a, pair.b]));
        list.append(row);
      }
    }
    const truncated = !busy && pairs.length > CLASH_ROW_LIMIT;
    dom.auditIntersectionsNote.hidden = !truncated;
    dom.auditIntersectionsNote.textContent = truncated
      ? t('auditNoteShown', { shown: CLASH_ROW_LIMIT, total: INTEGER.format(pairs.length) })
      : '';
  }
}

function announceClashResult(mode) {
  if (mode === 'duplicates') {
    const duplicates = clashAudit.duplicates;
    const groups = duplicates?.groups.length || 0;
    toast(
      groups
        ? t('auditDuplicatesFound', {
          groups: INTEGER.format(groups),
          objects: INTEGER.format(duplicates.objectCount),
        })
        : t('auditDuplicatesNone'),
      'info',
      4200,
    );
  } else {
    const pairs = clashAudit.intersections?.pairs.length || 0;
    toast(
      pairs
        ? t('auditIntersectionsFound', { pairs: INTEGER.format(pairs) })
        : t('auditIntersectionsNone'),
      'info',
      4200,
    );
  }
}

function cancelClashPending() {
  if (clashAudit.pendingTimer) {
    clearTimeout(clashAudit.pendingTimer);
    clashAudit.pendingTimer = 0;
  }
  clashAudit.busy = false;
}

function refreshClashAudit({ announce = false, mode = '' } = {}) {
  if (!state.hasModel) {
    syncAuditPanelVisibility();
    return;
  }
  if (!state.auditDuplicatesOn && !state.auditIntersectionsOn) {
    clearDuplicateOverlay();
    clearIntersectionOverlay();
    renderAuditPanel();
    syncToolbar();
    return;
  }

  const entries = clashVisibleEntries();
  const duplicates = runClashDuplicates(entries);
  let rawPairs = null;
  let intersections = null;
  if (state.auditIntersectionsOn) {
    rawPairs = runClashIntersections(entries, duplicates);
    intersections = {
      pairs: filterClashPairs(rawPairs, state.auditToleranceMm),
      toleranceMm: state.auditToleranceMm,
    };
  }

  clashAudit.entries = entries;
  clashAudit.duplicates = duplicates;
  clashAudit.rawIntersectionPairs = rawPairs;
  clashAudit.intersections = intersections;

  if (state.auditDuplicatesOn) buildDuplicateOverlay(duplicates);
  else clearDuplicateOverlay();
  if (state.auditIntersectionsOn) buildIntersectionOverlay(intersections);
  else clearIntersectionOverlay();

  renderAuditPanel();
  syncToolbar();
  if (announce && mode) announceClashResult(mode);
}

function scheduleClashRefresh({ announce = false, mode = '', quiet = false } = {}) {
  cancelClashPending();
  clashAudit.pendingAnnounce = announce;
  clashAudit.pendingMode = mode;
  clashAudit.busy = true;
  renderAuditPanel();
  syncToolbar();
  if (!quiet) toast(t('auditChecking'), 'info', 1600);
  clashAudit.pendingTimer = setTimeout(() => {
    clashAudit.pendingTimer = 0;
    const announceNow = clashAudit.pendingAnnounce;
    const modeNow = clashAudit.pendingMode;
    clashAudit.pendingAnnounce = false;
    clashAudit.pendingMode = '';
    clashAudit.busy = false;
    if (!state.hasModel) {
      syncAuditPanelVisibility();
      return;
    }
    refreshClashAudit({ announce: announceNow, mode: modeNow });
  }, 40);
}

function toggleDuplicateAudit() {
  if (!state.hasModel) return;
  const next = !state.auditDuplicatesOn;
  state.auditDuplicatesOn = next;
  if (!next && !state.auditIntersectionsOn) {
    cancelClashPending();
    clearDuplicateOverlay();
    clearIntersectionOverlay();
    syncAuditPanelVisibility();
    syncToolbar();
    return;
  }
  if (!next) {
    // Intersections stay active: duplicates already ran for their exclusion set.
    cancelClashPending();
    clearDuplicateOverlay();
    renderAuditPanel();
    syncToolbar();
    return;
  }
  if (state.auditIntersectionsOn && clashAudit.duplicates && !clashAudit.busy) {
    buildDuplicateOverlay(clashAudit.duplicates);
    renderAuditPanel();
    syncToolbar();
    announceClashResult('duplicates');
    return;
  }
  scheduleClashRefresh({ announce: true, mode: 'duplicates' });
}

function toggleIntersectionAudit() {
  if (!state.hasModel) return;
  const next = !state.auditIntersectionsOn;
  state.auditIntersectionsOn = next;
  if (!next && !state.auditDuplicatesOn) {
    cancelClashPending();
    clearDuplicateOverlay();
    clearIntersectionOverlay();
    syncAuditPanelVisibility();
    syncToolbar();
    return;
  }
  if (!next) {
    cancelClashPending();
    clearIntersectionOverlay();
    renderAuditPanel();
    syncToolbar();
    return;
  }
  scheduleClashRefresh({ announce: true, mode: 'intersections' });
}

function closeClashAudit() {
  if (!state.auditDuplicatesOn && !state.auditIntersectionsOn) return;
  cancelClashPending();
  state.auditDuplicatesOn = false;
  state.auditIntersectionsOn = false;
  clearDuplicateOverlay();
  clearIntersectionOverlay();
  dom.auditDuplicatesList.replaceChildren();
  dom.auditIntersectionsList.replaceChildren();
  syncAuditPanelVisibility();
  syncToolbar();
}

function setAuditToleranceMm(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return false;
  const clamped = THREE.MathUtils.clamp(
    number,
    CLASH_TOLERANCE_MIN_MM,
    CLASH_TOLERANCE_MAX_MM,
  );
  const changed = clamped !== state.auditToleranceMm;
  state.auditToleranceMm = clamped;
  if (!state.auditIntersectionsOn || !changed) return true;
  if (!clashAudit.rawIntersectionPairs) {
    scheduleClashRefresh({ quiet: true });
    return true;
  }
  clashAudit.intersections = {
    pairs: filterClashPairs(clashAudit.rawIntersectionPairs, clamped),
    toleranceMm: clamped,
  };
  buildIntersectionOverlay(clashAudit.intersections);
  renderAuditPanel();
  return true;
}

function scheduleClashAuditRefresh() {
  if (!state.auditDuplicatesOn && !state.auditIntersectionsOn) return;
  if (clashAudit.refreshTimer) clearTimeout(clashAudit.refreshTimer);
  clashAudit.refreshTimer = setTimeout(() => {
    clashAudit.refreshTimer = 0;
    if (!state.auditDuplicatesOn && !state.auditIntersectionsOn) return;
    scheduleClashRefresh({ quiet: true });
  }, 60);
}

function resetClashAudit() {
  if (clashAudit.refreshTimer) {
    clearTimeout(clashAudit.refreshTimer);
    clashAudit.refreshTimer = 0;
  }
  cancelClashPending();
  state.auditDuplicatesOn = false;
  state.auditIntersectionsOn = false;
  clashAudit.entries = [];
  clashAudit.duplicates = null;
  clashAudit.intersections = null;
  clashAudit.rawIntersectionPairs = null;
  clashAudit.cache = new WeakMap();
  clearDuplicateOverlay();
  clearIntersectionOverlay();
  dom.auditDuplicatesList.replaceChildren();
  dom.auditIntersectionsList.replaceChildren();
  dom.auditDuplicatesSection.hidden = true;
  dom.auditIntersectionsSection.hidden = true;
  dom.auditToleranceInput.disabled = false;
  syncAuditPanelVisibility();
  syncToolbar();
}

function updateClashAuditLineResolution() {
  const width = Math.max(1, dom.canvas.clientWidth || window.innerWidth);
  const height = Math.max(1, dom.canvas.clientHeight || window.innerHeight);
  clashIntersectionLineMaterial.resolution.set(width, height);
}

function applyClashAuditLanguage() {
  if (dom.btnDuplicates) {
    const label = t('toolDuplicates');
    dom.btnDuplicates.dataset.label = label;
    dom.btnDuplicates.title = label;
    dom.btnDuplicates.setAttribute('aria-label', label.split(' · ')[0]);
  }
  if (dom.btnIntersections) {
    const label = t('toolIntersections');
    dom.btnIntersections.dataset.label = label;
    dom.btnIntersections.title = label;
    dom.btnIntersections.setAttribute('aria-label', label.split(' · ')[0]);
  }
  dom.auditEyebrow.textContent = t('auditEyebrow');
  dom.auditTitle.textContent = t('auditTitle');
  dom.btnAuditClose.setAttribute('aria-label', t('auditClose'));
  dom.btnAuditClose.title = t('auditClose');
  dom.auditDuplicatesTitle.textContent = t('auditDuplicatesTitle');
  dom.auditIntersectionsTitle.textContent = t('auditIntersectionsTitle');
  dom.auditDuplicatesEmpty.textContent = t('auditDuplicatesEmpty');
  dom.auditIntersectionsEmpty.textContent = t('auditIntersectionsEmpty');
  dom.auditToleranceLabel.textContent = t('auditToleranceLabel');
  dom.auditToleranceInput.title = t('auditToleranceHint');
  if (state.auditDuplicatesOn || state.auditIntersectionsOn) renderAuditPanel();
}

function getClashAuditSnapshot() {
  const duplicates = clashAudit.duplicates;
  const intersections = clashAudit.intersections;
  return {
    busy: clashAudit.busy === true,
    duplicatesOn: state.auditDuplicatesOn === true,
    intersectionsOn: state.auditIntersectionsOn === true,
    toleranceMm: state.auditToleranceMm,
    duplicateGroupCount: duplicates ? duplicates.groups.length : 0,
    duplicateObjectCount: duplicates ? duplicates.objectCount : 0,
    duplicateGroups: duplicates
      ? duplicates.groups.map((group) => group.elements.map((element) => element.displayName || element.name || ''))
      : [],
    intersectionCount: intersections ? intersections.pairs.length : 0,
    intersectionPairs: intersections
      ? intersections.pairs.slice(0, 50).map((pair) => ({
        a: clashElementLabel(pair.a),
        b: clashElementLabel(pair.b),
        depthMm: Math.round(pair.depth * 1e5) / 100,
        segments: Math.floor(pair.segments.length / 6),
        point: pair.point ? pair.point.map((value) => Math.round(value * 1000) / 1000) : null,
      }))
      : [],
    segmentCount: intersections
      ? intersections.pairs.reduce((sum, pair) => sum + Math.floor(pair.segments.length / 6), 0)
      : 0,
    overlay: {
      duplicateOutlines: clashDuplicateOutline.children.length,
      duplicateTints: clashDuplicateTint.children.length,
      intersectionLines: clashIntersectionGroup.children.filter((child) => !child.isPoints && child.isLineSegments2).length,
      intersectionPoints: clashIntersectionGroup.children.filter((child) => child.isPoints).length,
      duplicateVisible: clashDuplicateOutline.visible || clashDuplicateTint.visible,
      intersectionVisible: clashIntersectionGroup.visible,
    },
  };
}

if (dom.btnDuplicates) {
  dom.btnDuplicates.addEventListener('click', () => {
    toggleDuplicateAudit();
    dom.btnDuplicates.blur();
  });
}
if (dom.btnIntersections) {
  dom.btnIntersections.addEventListener('click', () => {
    toggleIntersectionAudit();
    dom.btnIntersections.blur();
  });
}
dom.btnAuditClose.addEventListener('click', () => closeClashAudit());
dom.auditToleranceInput.addEventListener('change', (event) => {
  const value = Number(event.target.value);
  if (!Number.isFinite(value) || event.target.value === '') {
    event.target.value = String(state.auditToleranceMm);
    return;
  }
  setAuditToleranceMm(value);
  event.target.value = String(state.auditToleranceMm);
});
