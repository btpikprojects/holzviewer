/* ---------- sidewalk selection, editing and elements-panel group ---------- */

const sidewalkSelectionOutline = new THREE.LineSegments(
  new THREE.BufferGeometry(),
  new THREE.LineBasicMaterial({
    color: 0xd7ff63,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 0.95,
    toneMapped: false,
  }),
);
sidewalkSelectionOutline.frustumCulled = false;
sidewalkSelectionOutline.renderOrder = 1005;
sidewalkSelectionOutline.visible = false;
scene.add(sidewalkSelectionOutline);

const sidewalkHandleGroup = new THREE.Group();
sidewalkHandleGroup.name = 'Sidewalk edit handles';
sidewalkHandleGroup.visible = false;
scene.add(sidewalkHandleGroup);

let sidewalkStartHandle = null;
let sidewalkEndHandle = null;
let sidewalkWidthHandle = null;
let sidewalkMoveXHandle = null;
let sidewalkMoveYHandle = null;
let sidewalkMoveZHandle = null;

function ensureSidewalkHandleArrows() {
  if (sidewalkStartHandle) return;
  const makeArrow = (type, color = null) => {
    const arrow = typeof createFacadeHandleArrow === 'function'
      ? createFacadeHandleArrow()
      : new THREE.Group();
    if (arrow.userData) {
      delete arrow.userData.facadeBlendeHandle;
      arrow.userData.sidewalkHandle = type;
      const fill = arrow.userData.fillMaterial;
      if (fill) {
        if (color != null) {
          const tint = new THREE.Color(color);
          fill.color.copy(tint);
          fill.emissive.copy(tint).multiplyScalar(0.35);
        }
        arrow.userData.sidewalkIdleColor = fill.color.clone();
      }
    }
    arrow.visible = false;
    sidewalkHandleGroup.add(arrow);
    return arrow;
  };
  sidewalkStartHandle = makeArrow('start');
  sidewalkEndHandle = makeArrow('end');
  sidewalkWidthHandle = makeArrow('width');
  sidewalkMoveXHandle = makeArrow('move-x', 0xff6259);
  sidewalkMoveYHandle = makeArrow('move-y', 0x73df6c);
  sidewalkMoveZHandle = makeArrow('move-z', 0x5aa8ff);
}

function getSidewalkHandles() {
  return {
    start: sidewalkStartHandle,
    end: sidewalkEndHandle,
    width: sidewalkWidthHandle,
    moveX: sidewalkMoveXHandle,
    moveY: sidewalkMoveYHandle,
    moveZ: sidewalkMoveZHandle,
  };
}

function allSidewalkHandles() {
  return [
    sidewalkStartHandle,
    sidewalkEndHandle,
    sidewalkWidthHandle,
    sidewalkMoveXHandle,
    sidewalkMoveYHandle,
    sidewalkMoveZHandle,
  ];
}

let sidewalkPanelGroup = null;
let sidewalkFieldEditBefore = null;

function commitSidewalkFieldHistory() {
  if (!sidewalkFieldEditBefore) return;
  const before = sidewalkFieldEditBefore;
  sidewalkFieldEditBefore = null;
  if (typeof recordHistoryStateChange === 'function') {
    recordHistoryStateChange(t('historySidewalkEdit'), before);
  }
}

function sidewalkDisplayName(spec) {
  return t('sidewalkItem', { n: spec.id });
}

function sidewalkEditAllowed() {
  return Boolean(
    state.hasModel
    && !state.viewOnly
    && !state.walkMode
    && !state.facadeMode
    && !state.rulerMode
    && !state.sidewalkMode
    && !state.hideMode
    && !state.cameraPlacement
  );
}

function selectedSidewalkSpec() {
  if (state.selectedSidewalkId == null) return null;
  return sidewalkById(state.selectedSidewalkId);
}

function hideSidewalkEditor() {
  if (!dom.sidewalkEditor) return;
  dom.sidewalkEditor.hidden = true;
  dom.sidewalkEditor.setAttribute('aria-hidden', 'true');
}

function hideSidewalkSelectionVisuals() {
  sidewalkSelectionOutline.visible = false;
  sidewalkHandleGroup.visible = false;
  for (const handle of allSidewalkHandles()) {
    if (handle) handle.visible = false;
  }
  if (state.sidewalkHoverHandle != null) {
    state.sidewalkHoverHandle = null;
    if (!state.sidewalkMode && !state.walkMode && !state.facadeMode && !state.rulerMode) {
      dom.canvas.style.cursor = '';
    }
  }
  hideSidewalkEditor();
}

function setSidewalkInputValue(input, value) {
  if (!input) return;
  if (document.activeElement === input) return;
  const next = String(value);
  if (input.value !== next) input.value = next;
}

function updateSidewalkEditor() {
  if (!dom.sidewalkEditor) return;
  const spec = selectedSidewalkSpec();
  if (!spec || spec.visible === false || !sidewalkEditAllowed()) {
    hideSidewalkEditor();
    return;
  }
  dom.sidewalkEditor.hidden = false;
  dom.sidewalkEditor.setAttribute('aria-hidden', 'false');
  dom.sidewalkEditorTitle.textContent = sidewalkDisplayName(spec);
  const m = sidewalkMetrics(spec);
  const angle = ((m.angleDeg % 360) + 360) % 360;
  setSidewalkInputValue(dom.sidewalkEditLength, m.length.toFixed(2));
  setSidewalkInputValue(dom.sidewalkEditWidth, m.width.toFixed(2));
  setSidewalkInputValue(dom.sidewalkEditX, m.centerX.toFixed(2));
  setSidewalkInputValue(dom.sidewalkEditY, m.baseY.toFixed(2));
  setSidewalkInputValue(dom.sidewalkEditZ, m.centerZ.toFixed(2));
  setSidewalkInputValue(dom.sidewalkEditAngle, angle.toFixed(1));
}

function updateSidewalkOutlineGeometry(spec) {
  const frame = sidewalkTopCorners(spec);
  if (!frame) {
    sidewalkSelectionOutline.visible = false;
    return;
  }
  const { topA, topB, topC, topD, baseY } = frame;
  const bottomY = baseY + SIDEWALK_TOP_LIFT - SIDEWALK_THICKNESS;
  const bottomA = new THREE.Vector3(spec.a.x, bottomY, spec.a.z);
  const bottomB = new THREE.Vector3(spec.b.x, bottomY, spec.b.z);
  const bottomC = new THREE.Vector3(
    spec.b.x + frame.nx * spec.width,
    bottomY,
    spec.b.z + frame.nz * spec.width,
  );
  const bottomD = new THREE.Vector3(
    spec.a.x + frame.nx * spec.width,
    bottomY,
    spec.a.z + frame.nz * spec.width,
  );
  const points = [];
  const edge = (from, to) => {
    points.push(from.x, from.y, from.z, to.x, to.y, to.z);
  };
  edge(topA, topB);
  edge(topB, topC);
  edge(topC, topD);
  edge(topD, topA);
  edge(bottomA, bottomB);
  edge(bottomB, bottomC);
  edge(bottomC, bottomD);
  edge(bottomD, bottomA);
  edge(topA, bottomA);
  edge(topB, bottomB);
  edge(topC, bottomC);
  edge(topD, bottomD);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const previous = sidewalkSelectionOutline.geometry;
  sidewalkSelectionOutline.geometry = geometry;
  previous?.dispose?.();
  sidewalkSelectionOutline.visible = true;
}

function updateSidewalkHandleAnimation(delta = 0, time = 0) {
  if (!sidewalkHandleGroup.visible) return;
  const white = new THREE.Color(0xffffff);
  const step = Math.max(delta || 0, 0);
  for (const handle of allSidewalkHandles()) {
    if (!handle?.visible) continue;
    const type = handle.userData.sidewalkHandle;
    const dragging = state.sidewalkDrag?.type === type;
    const hovering = state.sidewalkHoverHandle === type || dragging;
    const distance = camera.position.distanceTo(handle.position);
    const baseScale = THREE.MathUtils.clamp(distance / 12, 0.55, 3.5);
    let factor = hovering ? 1.16 : 1;
    if (dragging) factor = 1.28 + Math.sin(time * 10) * 0.06;
    const targetScale = baseScale * factor;
    const scale = step > 0
      ? THREE.MathUtils.damp(handle.scale.x, targetScale, 14, step)
      : targetScale;
    handle.scale.setScalar(scale);
    const fill = handle.userData.fillMaterial;
    if (!fill) continue;
    const idle = handle.userData.sidewalkIdleColor || fill.color;
    const targetColor = dragging
      ? idle.clone().lerp(white, 0.45)
      : hovering
        ? idle.clone().lerp(white, 0.28)
        : idle;
    if (step > 0) fill.color.lerp(targetColor, 1 - Math.exp(-14 * step));
    else fill.color.copy(targetColor);
    const targetEmissive = dragging ? 0.9 : hovering ? 0.65 : 0.35;
    fill.emissiveIntensity = step > 0
      ? THREE.MathUtils.damp(fill.emissiveIntensity, targetEmissive, 14, step)
      : targetEmissive;
  }
}

function updateSidewalkHandleScale() {
  updateSidewalkHandleAnimation(0, 0);
}

function clearSidewalkHandleHover() {
  if (state.sidewalkHoverHandle == null) return;
  state.sidewalkHoverHandle = null;
  if (state.selectedSidewalkId != null && sidewalkEditAllowed()) {
    dom.canvas.style.cursor = '';
  }
}

function updateSidewalkHover(clientX, clientY) {
  if (!sidewalkHandleGroup.visible || state.sidewalkDrag || !sidewalkEditAllowed()) {
    clearSidewalkHandleHover();
    return;
  }
  const hit = pickSidewalkHandleAt(clientX, clientY);
  if (hit === state.sidewalkHoverHandle) {
    if (hit) dom.canvas.style.cursor = 'pointer';
    return;
  }
  state.sidewalkHoverHandle = hit || null;
  dom.canvas.style.cursor = hit ? 'pointer' : '';
}

function updateSidewalkSelectionVisuals() {
  const spec = selectedSidewalkSpec();
  if (!spec || spec.visible === false || !sidewalkEditAllowed()) {
    hideSidewalkSelectionVisuals();
    return;
  }
  updateSidewalkOutlineGeometry(spec);
  ensureSidewalkHandleArrows();
  const frame = sidewalkTopCorners(spec);
  if (frame) {
    const m = sidewalkMetrics(spec);
    const handleY = frame.baseY + SIDEWALK_TOP_LIFT + 0.07;
    const arrowHalf = 0.12;
    const up = new THREE.Vector3(0, 1, 0);
    const placeArrow = (handle, x, y, z, dx, dz) => {
      handle.position.set(x, y, z);
      const direction = Math.abs(dx) + Math.abs(dz) < 1e-8
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(dx, 0, dz).normalize();
      handle.quaternion.setFromUnitVectors(up, direction);
      handle.visible = true;
    };
    placeArrow(
      sidewalkStartHandle,
      spec.a.x - m.ux * arrowHalf,
      handleY,
      spec.a.z - m.uz * arrowHalf,
      -m.ux,
      -m.uz,
    );
    placeArrow(
      sidewalkEndHandle,
      spec.b.x + m.ux * arrowHalf,
      handleY,
      spec.b.z + m.uz * arrowHalf,
      m.ux,
      m.uz,
    );
    const edgeMidX = (spec.a.x + spec.b.x) * 0.5;
    const edgeMidZ = (spec.a.z + spec.b.z) * 0.5;
    placeArrow(
      sidewalkWidthHandle,
      edgeMidX + m.nx * (spec.width + arrowHalf),
      handleY,
      edgeMidZ + m.nz * (spec.width + arrowHalf),
      m.nx,
      m.nz,
    );
    placeArrow(sidewalkMoveXHandle, m.centerX + arrowHalf, handleY, m.centerZ, 1, 0);
    placeArrow(sidewalkMoveYHandle, m.centerX, handleY + arrowHalf, m.centerZ, 0, 0);
    placeArrow(sidewalkMoveZHandle, m.centerX, handleY, m.centerZ + arrowHalf, 0, 1);
    sidewalkHandleGroup.visible = true;
    updateSidewalkHandleScale();
  }
  updateSidewalkEditor();
}

function clearSidewalkSelection() {
  if (state.sidewalkDrag) cancelSidewalkDrag();
  const hadSelection = state.selectedSidewalkId != null;
  state.selectedSidewalkId = null;
  hideSidewalkSelectionVisuals();
  if (hadSelection) syncSidewalkPanelRows();
}

function selectSidewalk(id) {
  if (state.viewOnly) return;
  const spec = sidewalkById(id);
  if (!spec || spec.visible === false) return;
  clearFacadeSelection();
  const hadElements = state.selectedElements.length > 0;
  state.selectedElements = [];
  state.selectedSidewalkId = spec.id;
  if (hadElements) refreshSelectionUI();
  else syncSidewalkPanelRows();
  updateSidewalkSelectionVisuals();
  revealSidewalkRow(spec);
}

function applySidewalkEditorField(field, rawValue) {
  const spec = selectedSidewalkSpec();
  if (!spec) return;
  if (rawValue == null || rawValue === '') return;
  const value = Number(rawValue);
  if (!Number.isFinite(value)) return;
  let changed = false;
  if (field === 'length') {
    changed = setSidewalkLength(spec, value);
  } else if (field === 'width') {
    changed = setSidewalkWidth(spec, value);
  } else if (field === 'x') {
    const m = sidewalkMetrics(spec);
    changed = moveSidewalkCenter(spec, value, m.centerZ);
  } else if (field === 'z') {
    const m = sidewalkMetrics(spec);
    changed = moveSidewalkCenter(spec, m.centerX, value);
  } else if (field === 'y') {
    changed = setSidewalkBaseY(spec, value);
  } else if (field === 'angle') {
    changed = setSidewalkAngle(spec, value);
  }
  if (!changed) return;
  commitSidewalkGeometryChange(spec);
}

function commitSidewalkGeometryChange(spec) {
  if (!spec) return;
  updateSidewalkMesh(spec);
  sidewalkVersion += 1;
  if (typeof updateWalkGrass === 'function') updateWalkGrass(true);
  updateSidewalkSelectionVisuals();
  syncSidewalkPanelRows();
}

function deleteSelectedSidewalk() {
  const spec = selectedSidewalkSpec();
  if (!spec) return;
  const id = spec.id;
  let removed = false;
  const remove = () => {
    clearSidewalkSelection();
    removed = removeSidewalkSpec(id);
  };
  if (typeof recordHistoryAction === 'function') {
    recordHistoryAction(t('historySidewalkDelete'), remove);
  } else {
    remove();
  }
  if (removed) {
    toast(t('sidewalkDeleted'), 'info', 2200);
  }
}

function setSidewalkGroupCollapsed(collapsed) {
  if (!sidewalkPanelGroup) return;
  sidewalkPanelGroup.collapsed = collapsed;
  sidewalkPanelGroup.el.classList.toggle('collapsed', collapsed);
  sidewalkPanelGroup.caret.setAttribute('aria-expanded', String(!collapsed));
  sidewalkPanelGroup.caret.setAttribute(
    'aria-label',
    `${collapsed ? 'Развернуть' : 'Свернуть'} группу ${sidewalkPanelGroup.label}`,
  );
}

function syncSidewalkPanelRows() {
  if (!sidewalkPanelGroup) return;
  let visible = 0;
  const query = dom.elementsSearch?.value.trim().toLocaleLowerCase('ru') || '';
  const groupLabel = t('sidewalkGroup').toLocaleLowerCase('ru');
  const groupMatches = Boolean(query) && groupLabel.includes(query);
  let searchMatches = 0;
  for (const spec of sidewalkSpecs) {
    const refs = sidewalkPanelGroup.rows.get(spec.id);
    if (!refs) continue;
    const m = sidewalkMetrics(spec);
    const displayName = sidewalkDisplayName(spec);
    refs.name.textContent = displayName;
    refs.name.title = displayName;
    const sizeLabel = t('sidewalkSize', { l: m.length.toFixed(1), w: m.width.toFixed(1) });
    refs.meta.textContent = sizeLabel;
    refs.meta.title = sizeLabel;
    const isVisible = spec.visible !== false;
    if (isVisible) visible += 1;
    refs.row.classList.toggle('is-hidden', !isVisible);
    refs.row.classList.toggle('is-selected', state.selectedSidewalkId === spec.id);
    refs.eye.classList.toggle('is-hidden', !isVisible);
    refs.eyeUse.setAttribute('href', isVisible ? '#i-eye' : '#i-eye-off');
    refs.eye.setAttribute('aria-pressed', String(isVisible));
    refs.eye.setAttribute('aria-label', `${isVisible ? 'Скрыть' : 'Показать'} ${displayName}`);
    if (query) {
      const matches = groupMatches || displayName.toLocaleLowerCase('ru').includes(query);
      refs.row.classList.toggle('search-hidden', !matches);
      if (matches) searchMatches += 1;
    } else {
      refs.row.classList.remove('search-hidden');
      searchMatches += 1;
    }
  }
  const total = sidewalkSpecs.length;
  const stateName = visible === 0 ? 'hidden' : visible === total ? 'visible' : 'mixed';
  sidewalkPanelGroup.countEl.textContent = visible === total ? String(total) : `${visible}/${total}`;
  sidewalkPanelGroup.el.classList.toggle('all-hidden', stateName === 'hidden');
  sidewalkPanelGroup.el.classList.toggle('has-selected', state.selectedSidewalkId != null);
  sidewalkPanelGroup.eye.classList.toggle('is-hidden', stateName === 'hidden');
  sidewalkPanelGroup.eye.classList.toggle('mixed', stateName === 'mixed');
  sidewalkPanelGroup.eyeUse.setAttribute(
    'href',
    stateName === 'hidden' ? '#i-eye-off' : stateName === 'mixed' ? '#i-eye-mixed' : '#i-eye',
  );
  sidewalkPanelGroup.eye.setAttribute('aria-pressed', String(stateName === 'visible'));
  sidewalkPanelGroup.eye.setAttribute(
    'aria-label',
    stateName === 'visible'
      ? `Скрыть группу ${sidewalkPanelGroup.label}`
      : `Показать группу ${sidewalkPanelGroup.label}`,
  );
  if (query) {
    sidewalkPanelGroup.el.classList.toggle('search-hidden', searchMatches === 0);
  } else {
    sidewalkPanelGroup.el.classList.remove('search-hidden');
  }
}

function syncSidewalkPanelSelection() {
  syncSidewalkPanelRows();
}

function renderSidewalkPanelGroup() {
  const list = dom.elementsList;
  if (!list) return;
  const previous = sidewalkPanelGroup;
  const wasCollapsed = previous?.collapsed === true;
  if (previous?.el?.isConnected) previous.el.remove();
  sidewalkPanelGroup = null;
  if (!sidewalkSpecs.length) return;

  const groupEl = document.createElement('div');
  groupEl.className = 'element-group sidewalk-group';
  groupEl.dataset.sidewalkGroup = 'true';
  groupEl.setAttribute('role', 'listitem');

  const head = document.createElement('div');
  head.className = 'element-group-head';

  const caret = document.createElement('button');
  caret.type = 'button';
  caret.className = 'group-caret';
  caret.setAttribute('aria-expanded', 'true');
  caret.setAttribute('aria-label', `Свернуть группу ${t('sidewalkGroup')}`);
  const caretSvg = document.createElementNS(SVG_NAMESPACE, 'svg');
  caretSvg.setAttribute('viewBox', '0 0 24 24');
  caretSvg.setAttribute('aria-hidden', 'true');
  const caretUse = document.createElementNS(SVG_NAMESPACE, 'use');
  caretUse.setAttribute('href', '#i-chevron');
  caretSvg.append(caretUse);
  caret.append(caretSvg);

  const dot = document.createElement('span');
  dot.className = 'group-dot';
  dot.style.background = '#d7ff63';
  dot.style.color = '#d7ff63';

  const groupName = document.createElement('span');
  groupName.className = 'group-name';
  groupName.textContent = t('sidewalkGroup');
  groupName.title = t('sidewalkGroup');

  const count = document.createElement('span');
  count.className = 'group-count';
  count.textContent = String(sidewalkSpecs.length);

  const groupEye = makeEyeControl();
  groupEye.button.classList.add('group-eye');
  head.append(caret, dot, groupName, count, groupEye.button);

  const items = document.createElement('div');
  items.className = 'element-items';
  items.setAttribute('role', 'list');

  const rows = new Map();
  for (const spec of sidewalkSpecs) {
    const row = document.createElement('div');
    row.className = 'element-item';
    row.dataset.sidewalkId = String(spec.id);
    row.setAttribute('role', 'listitem');

    const name = document.createElement('span');
    name.className = 'element-name';

    const meta = document.createElement('span');
    meta.className = 'element-tris';

    const focus = makeFocusControl();
    focus.classList.add('item-focus');
    focus.title = t('focusElement');
    focus.setAttribute('aria-label', `${t('focusElement')}: ${sidewalkDisplayName(spec)}`);

    const eye = makeEyeControl();
    eye.button.classList.add('item-eye');
    eye.use.setAttribute('href', '#i-eye');

    row.append(name, meta, focus, eye.button);
    items.append(row);
    rows.set(spec.id, {
      row, name, meta, focus, eye: eye.button, eyeUse: eye.use,
    });
  }

  groupEl.append(head, items);
  list.append(groupEl);
  sidewalkPanelGroup = {
    el: groupEl,
    caret,
    countEl: count,
    eye: groupEye.button,
    eyeUse: groupEye.use,
    itemsEl: items,
    rows,
    collapsed: false,
    label: t('sidewalkGroup'),
  };
  setSidewalkGroupCollapsed(wasCollapsed);
  syncSidewalkPanelRows();
}

function handleSidewalkPanelClick(event, groupEl) {
  if (groupEl !== sidewalkPanelGroup?.el) return true;
  const focus = event.target.closest?.('.focus-btn');
  if (focus) {
    const item = focus.closest('.element-item');
    const spec = item ? sidewalkById(item.dataset.sidewalkId) : null;
    if (spec?.mesh) focusObjects([spec.mesh]);
    return true;
  }
  const eye = event.target.closest?.('.eye-btn');
  if (eye) {
    const item = eye.closest('.element-item');
    if (item) {
      const spec = sidewalkById(item.dataset.sidewalkId);
      if (spec) {
        const next = spec.visible === false;
        recordHistoryAction(next ? t('historyShow') : t('historyHide'), () => {
          toggleSidewalkVisible(spec.id);
        });
      }
    } else {
      const allVisible = sidewalkSpecs.every((spec) => spec.visible !== false);
      recordHistoryAction(allVisible ? t('historyHide') : t('historyShow'), () => {
        setAllSidewalksVisible(!allVisible);
      });
    }
    return true;
  }
  const head = event.target.closest?.('.element-group-head');
  if (head) {
    setSidewalkGroupCollapsed(!sidewalkPanelGroup.collapsed);
    return true;
  }
  const item = event.target.closest?.('.element-item');
  if (item) {
    const spec = sidewalkById(item.dataset.sidewalkId);
    if (spec && spec.visible !== false) selectSidewalk(spec.id);
    return true;
  }
  return true;
}

function toggleSidewalkVisible(id) {
  const spec = sidewalkById(id);
  if (!spec) return;
  const next = spec.visible === false;
  spec.visible = next;
  if (spec.mesh) spec.mesh.visible = next;
  if (!next && state.selectedSidewalkId === spec.id) clearSidewalkSelection();
  syncSidewalkPanelRows();
  updateSidewalkSelectionVisuals();
  if (typeof updateVisibilitySummary === 'function') updateVisibilitySummary();
}

function setAllSidewalksVisible(visible) {
  for (const spec of sidewalkSpecs) {
    spec.visible = Boolean(visible);
    if (spec.mesh) spec.mesh.visible = spec.visible;
  }
  if (!visible && state.selectedSidewalkId != null) clearSidewalkSelection();
  syncSidewalkPanelRows();
  updateSidewalkSelectionVisuals();
  if (typeof updateVisibilitySummary === 'function') updateVisibilitySummary();
}

function sidewalkHiddenCount() {
  let hidden = 0;
  for (const spec of sidewalkSpecs) {
    if (spec.visible === false) hidden += 1;
  }
  return hidden;
}

function applySidewalkPanelSearch(query) {
  if (!sidewalkPanelGroup) return 0;
  const normalized = String(query || '').trim().toLocaleLowerCase('ru');
  const groupLabel = t('sidewalkGroup').toLocaleLowerCase('ru');
  const groupMatches = Boolean(normalized) && groupLabel.includes(normalized);
  let matches = 0;
  for (const spec of sidewalkSpecs) {
    const refs = sidewalkPanelGroup.rows.get(spec.id);
    if (!refs) continue;
    const specMatches = !normalized
      || groupMatches
      || sidewalkDisplayName(spec).toLocaleLowerCase('ru').includes(normalized);
    refs.row.classList.toggle('search-hidden', !specMatches);
    if (specMatches) matches += 1;
  }
  sidewalkPanelGroup.el.classList.toggle('search-hidden', Boolean(normalized) && matches === 0);
  return matches;
}

function revealSidewalkRow(spec) {
  if (!spec) return;
  if (!state.panelOpen && window.innerWidth > 900 && !state.panelTouched) setPanelOpen(true, false);
  if (!state.panelOpen) return;
  if (sidewalkPanelGroup?.collapsed) setSidewalkGroupCollapsed(false);
  const row = sidewalkPanelGroup?.rows?.get(spec.id)?.row;
  if (!row) return;
  if (dom.elementsSearch?.value.trim() && row.classList.contains('search-hidden')) {
    dom.elementsSearch.value = '';
    applyElementSearch();
  }
  const scrollToRow = () => {
    const list = dom.elementsList;
    if (!list || !row.isConnected) return;
    const rowRect = row.getBoundingClientRect();
    if (rowRect.height <= 0) return;
    const listRect = list.getBoundingClientRect();
    const target = list.scrollTop + rowRect.top - listRect.top - (list.clientHeight - rowRect.height) / 2;
    const maxScroll = Math.max(0, list.scrollHeight - list.clientHeight);
    list.scrollTop = THREE.MathUtils.clamp(target, 0, maxScroll);
  };
  scrollToRow();
  requestAnimationFrame(scrollToRow);
}

function refreshSidewalkPanelLanguage() {
  renderSidewalkPanelGroup();
  updateSidewalkEditor();
  if (state.selectedSidewalkId != null) updateSidewalkSelectionVisuals();
}

function onSidewalksChanged() {
  if (state.selectedSidewalkId != null) {
    const spec = sidewalkById(state.selectedSidewalkId);
    if (!spec || spec.visible === false) clearSidewalkSelection();
  }
  renderSidewalkPanelGroup();
  updateSidewalkSelectionVisuals();
  if (typeof updatePanelMeta === 'function') updatePanelMeta();
  if (typeof updateVisibilitySummary === 'function') updateVisibilitySummary();
}

const sidewalkDragRaycaster = new THREE.Raycaster();
const sidewalkDragPointer = new THREE.Vector2();
const sidewalkDragPlane = new THREE.Plane();
const sidewalkDragUp = new THREE.Vector3(0, 1, 0);

function setSidewalkDragRay(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return false;
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return false;
  sidewalkDragPointer.set(x, y);
  sidewalkDragRaycaster.setFromCamera(sidewalkDragPointer, camera);
  return true;
}

function intersectSidewalkDragGround(clientX, clientY, baseY) {
  if (!setSidewalkDragRay(clientX, clientY)) return null;
  sidewalkDragPlane.set(sidewalkDragUp, -baseY);
  return sidewalkDragRaycaster.ray.intersectPlane(sidewalkDragPlane, new THREE.Vector3());
}

function pickSidewalkHandleAt(clientX, clientY) {
  if (!sidewalkHandleGroup.visible || !setSidewalkDragRay(clientX, clientY)) return null;
  const handles = sidewalkHandleGroup.children.filter((child) => child.visible);
  if (!handles.length) return null;
  const hits = sidewalkDragRaycaster.intersectObjects(handles, true);
  for (const hit of hits) {
    let node = hit.object;
    while (node && node !== sidewalkHandleGroup) {
      if (node.userData?.sidewalkHandle) return node.userData.sidewalkHandle;
      node = node.parent;
    }
  }
  return null;
}

function pickSidewalkSpecAt(clientX, clientY) {
  if (!sidewalkGroup.children.length || !setSidewalkDragRay(clientX, clientY)) return null;
  const meshes = sidewalkGroup.children.filter((child) => child.visible);
  if (!meshes.length) return null;
  const hits = sidewalkDragRaycaster.intersectObjects(meshes, false);
  for (const hit of hits) {
    const spec = sidewalkById(hit.object?.userData?.sidewalkId);
    if (spec) return spec;
  }
  return null;
}

function snapshotSidewalkSpec(spec) {
  return {
    a: spec.a.clone(),
    b: spec.b.clone(),
    width: spec.width,
    normal: spec.normal.clone(),
  };
}

function restoreSidewalkSnapshot(spec, snapshot) {
  if (!spec || !snapshot) return;
  spec.a.copy(snapshot.a);
  spec.b.copy(snapshot.b);
  spec.width = snapshot.width;
  spec.normal.copy(snapshot.normal);
}

function sidewalkAxisParamAtRay(origin, axisDir) {
  if (!setSidewalkDragRay(sidewalkDragClientX, sidewalkDragClientY)) return null;
  const ray = sidewalkDragRaycaster.ray;
  const direction = ray.direction;
  const w0 = origin.clone().sub(ray.origin);
  const b = axisDir.dot(direction);
  const denominator = 1 - b * b;
  if (Math.abs(denominator) < 1e-6) return null;
  const d = axisDir.dot(w0);
  const e = direction.dot(w0);
  return (b * e - d) / denominator;
}

let sidewalkDragClientX = 0;
let sidewalkDragClientY = 0;

function startSidewalkEditDrag(clientX, clientY) {
  if (!sidewalkEditAllowed()) return false;
  const selected = selectedSidewalkSpec();
  if (!selected || !sidewalkHandleGroup.visible) return false;
  const handle = pickSidewalkHandleAt(clientX, clientY);
  if (!handle) return false;
  const m = sidewalkMetrics(selected);
  const drag = {
    type: handle,
    id: selected.id,
    startClientX: clientX,
    startClientY: clientY,
    moved: false,
    origin: snapshotSidewalkSpec(selected),
    beforeHistory: typeof captureHistoryState === 'function' ? captureHistoryState() : null,
    axisDir: null,
    axisOrigin: null,
    axisT0: null,
  };
  if (handle === 'move-x' || handle === 'move-y' || handle === 'move-z') {
    const axis = handle.slice(-1);
    drag.axisDir = axis === 'x'
      ? new THREE.Vector3(1, 0, 0)
      : axis === 'y'
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(0, 0, 1);
    drag.axisOrigin = new THREE.Vector3(
      m.centerX,
      m.baseY + SIDEWALK_TOP_LIFT + 0.07,
      m.centerZ,
    );
    sidewalkDragClientX = clientX;
    sidewalkDragClientY = clientY;
    drag.axisT0 = sidewalkAxisParamAtRay(drag.axisOrigin, drag.axisDir);
  }
  state.sidewalkDrag = drag;
  state.sidewalkHoverHandle = handle;
  dom.canvas.style.cursor = handle.startsWith('move-') ? 'move' : 'crosshair';
  return true;
}

function updateSidewalkDrag(clientX, clientY) {
  const drag = state.sidewalkDrag;
  if (!drag) return;
  if (!drag.moved) {
    if (Math.hypot(clientX - drag.startClientX, clientY - drag.startClientY) > 3) {
      drag.moved = true;
    } else {
      return;
    }
  }
  const spec = sidewalkById(drag.id);
  if (!spec) {
    cancelSidewalkDrag();
    return;
  }
  if (drag.type === 'move-x' || drag.type === 'move-y' || drag.type === 'move-z') {
    if (!drag.axisDir || !drag.axisOrigin || drag.axisT0 == null) return;
    sidewalkDragClientX = clientX;
    sidewalkDragClientY = clientY;
    const t = sidewalkAxisParamAtRay(drag.axisOrigin, drag.axisDir);
    if (t == null) return;
    const delta = t - drag.axisT0;
    spec.a.copy(drag.origin.a);
    spec.b.copy(drag.origin.b);
    spec.width = drag.origin.width;
    spec.normal.copy(drag.origin.normal);
    if (drag.type === 'move-x') {
      spec.a.x += delta;
      spec.b.x += delta;
    } else if (drag.type === 'move-y') {
      spec.a.y += delta;
      spec.b.y += delta;
    } else {
      spec.a.z += delta;
      spec.b.z += delta;
    }
  } else if (drag.type === 'start' || drag.type === 'end') {
    const result = pickSidewalkPointDetailed(clientX, clientY);
    updateSidewalkSnapCursor(result);
    if (!result?.point) return;
    const movingStart = drag.type === 'start';
    const anchor = movingStart ? drag.origin.b : drag.origin.a;
    const dx = (movingStart ? anchor.x - result.point.x : result.point.x - anchor.x);
    const dz = (movingStart ? anchor.z - result.point.z : result.point.z - anchor.z);
    const length = Math.hypot(dx, dz);
    if (length < 0.2) return;
    const baseY = (anchor.y + result.point.y) * 0.5;
    if (movingStart) {
      spec.a.set(result.point.x, baseY, result.point.z);
      spec.b.set(anchor.x, baseY, anchor.z);
    } else {
      spec.a.set(anchor.x, baseY, anchor.z);
      spec.b.set(result.point.x, baseY, result.point.z);
    }
    const ux = dx / length;
    const uz = dz / length;
    let nx = -uz;
    let nz = ux;
    if (nx * drag.origin.normal.x + nz * drag.origin.normal.z < 0) {
      nx = -nx;
      nz = -nz;
    }
    spec.normal.set(nx, 0, nz);
    spec.width = drag.origin.width;
  } else if (drag.type === 'width') {
    const result = pickSidewalkPointDetailed(clientX, clientY);
    updateSidewalkSnapCursor(result);
    if (!result?.point) return;
    const originA = drag.origin.a;
    const originB = drag.origin.b;
    const normal = drag.origin.normal;
    const offset = (result.point.x - originA.x) * normal.x
      + (result.point.z - originA.z) * normal.z;
    spec.a.copy(originA);
    spec.b.copy(originB);
    spec.normal.copy(normal);
    spec.width = Math.min(SIDEWALK_MAX_WIDTH, Math.max(SIDEWALK_MIN_WIDTH, offset));
  }
  commitSidewalkGeometryChange(spec);
}

function finishSidewalkDrag(clientX, clientY) {
  const drag = state.sidewalkDrag;
  if (!drag) return;
  if (drag.moved) updateSidewalkDrag(clientX, clientY);
  if (drag.moved && drag.beforeHistory && typeof recordHistoryStateChange === 'function') {
    const label = drag.type.startsWith('move-')
      ? t('historySidewalkMove')
      : t('historySidewalkEdit');
    recordHistoryStateChange(label, drag.beforeHistory);
  }
  state.sidewalkDrag = null;
  state.sidewalkHoverHandle = null;
  if (typeof hideRulerCursor === 'function') hideRulerCursor();
  dom.canvas.style.cursor = '';
  updateSidewalkEditor();
  syncSidewalkPanelRows();
}

function cancelSidewalkDrag() {
  const drag = state.sidewalkDrag;
  if (!drag) return;
  state.sidewalkDrag = null;
  state.sidewalkHoverHandle = null;
  if (typeof hideRulerCursor === 'function') hideRulerCursor();
  dom.canvas.style.cursor = '';
  if (!drag.origin) return;
  const spec = sidewalkById(drag.id);
  if (!spec) return;
  restoreSidewalkSnapshot(spec, drag.origin);
  commitSidewalkGeometryChange(spec);
}

function registerSidewalkEditorEvents() {
  const fields = [
    [dom.sidewalkEditLength, 'length'],
    [dom.sidewalkEditWidth, 'width'],
    [dom.sidewalkEditX, 'x'],
    [dom.sidewalkEditY, 'y'],
    [dom.sidewalkEditZ, 'z'],
    [dom.sidewalkEditAngle, 'angle'],
  ];
  for (const [input, field] of fields) {
    if (!input) continue;
    input.addEventListener('focus', () => {
      sidewalkFieldEditBefore = selectedSidewalkSpec() && typeof captureHistoryState === 'function'
        ? captureHistoryState()
        : null;
    });
    input.addEventListener('input', () => applySidewalkEditorField(field, input.value));
    input.addEventListener('change', () => {
      updateSidewalkEditor();
      commitSidewalkFieldHistory();
    });
    input.addEventListener('blur', () => commitSidewalkFieldHistory());
    input.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey
        && (event.code === 'KeyZ' || event.code === 'KeyY')) {
        event.preventDefault();
        event.stopPropagation();
        commitSidewalkFieldHistory();
        input.blur();
        if (event.code === 'KeyY' || event.shiftKey) redoHistory();
        else undoHistory();
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        input.blur();
      }
      event.stopPropagation();
    });
  }
  if (dom.btnSidewalkEditorDelete) {
    dom.btnSidewalkEditorDelete.addEventListener('click', deleteSelectedSidewalk);
  }
  if (dom.btnSidewalkEditorClose) {
    dom.btnSidewalkEditorClose.addEventListener('click', clearSidewalkSelection);
  }
}

registerSidewalkEditorEvents();
