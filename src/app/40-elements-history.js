function elementMaterialNames(object) {
  const names = new Set();
  object.traverse((child) => {
    if (!child.material) return;
    const list = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of list) {
      if (!material) continue;
      const name = String(material.name || '').trim();
      names.add(name || 'Без материала');
    }
  });
  return Array.from(names);
}

function elementTriangles(object) {
  let triangles = 0;
  object.traverse((child) => {
    if (!child.isMesh || !child.geometry) return;
    const geometry = child.geometry;
    if (geometry.index) triangles += geometry.index.count / 3;
    else if (geometry.attributes.position) triangles += geometry.attributes.position.count / 3;
  });
  return Math.round(triangles);
}

function makeEyeControl() {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'eye-btn';

  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NAMESPACE, 'use');
  use.setAttribute('href', '#i-eye');
  svg.append(use);
  button.append(svg);

  return { button, use };
}

function makeFocusControl() {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'eye-btn focus-btn';

  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NAMESPACE, 'use');
  use.setAttribute('href', '#i-focus');
  svg.append(use);
  button.append(svg);

  return button;
}

function updateElementRow(element) {
  const visible = element.object.visible;
  element.row.classList.toggle('is-hidden', !visible);
  element.eye.classList.toggle('is-hidden', !visible);
  element.eyeUse.setAttribute('href', visible ? '#i-eye' : '#i-eye-off');
  element.eye.setAttribute('aria-pressed', String(visible));
  element.eye.setAttribute('aria-label', `${visible ? 'Скрыть' : 'Показать'} элемент ${element.displayName || element.name}`);
}

function setElementVisible(element, visible) {
  element.object.visible = visible;
  if (element.batchRefs) {
    for (const ref of element.batchRefs) {
      ref.batch.setVisibleAt(ref.instanceId, visible);
    }
  }
  updateElementRow(element);
  if (!visible && isElementSelected(element)) {
    state.selectedElements = state.selectedElements.filter((item) => item !== element);
    element.row.classList.remove('is-selected');
    updateSelectionBar();
    if (!state.selectedElements.length) clearSelectionOutline();
    rebuildBeamBadges();
  }
}

function syncGroupState(group) {
  const total = group.elements.length;
  let visible = 0;
  for (const element of group.elements) {
    if (element.object.visible) visible++;
  }

  const stateName = visible === 0 ? 'hidden' : visible === total ? 'visible' : 'mixed';
  group.el.classList.toggle('all-hidden', stateName === 'hidden');
  group.countEl.textContent = visible === total ? String(total) : `${visible}/${total}`;
  group.eye.classList.toggle('is-hidden', stateName === 'hidden');
  group.eye.classList.toggle('mixed', stateName === 'mixed');
  group.eyeUse.setAttribute(
    'href',
    stateName === 'hidden' ? '#i-eye-off' : stateName === 'mixed' ? '#i-eye-mixed' : '#i-eye',
  );
  group.eye.setAttribute('aria-pressed', String(stateName === 'visible'));
  group.eye.setAttribute(
    'aria-label',
    stateName === 'visible'
      ? `Скрыть группу ${group.label}`
      : `Показать группу ${group.label}`,
  );
}

function updatePanelMeta() {
  if (dom.elementsSearch.value.trim()) return;

  const sidewalkTotal = typeof sidewalkSpecs !== 'undefined' ? sidewalkSpecs.length : 0;
  const total = state.elements.length + sidewalkTotal;
  const types = state.elementGroups.length + (sidewalkTotal > 0 ? 1 : 0);
  const modelHidden = state.elements.reduce((count, element) => count + (element.object.visible ? 0 : 1), 0);
  const hidden = modelHidden + (typeof sidewalkHiddenCount === 'function' ? sidewalkHiddenCount() : 0);

  let text = `${types} ${countWord(types, 'type')} · ${total} ${countWord(total, 'element')}`;
  if (hidden > 0) text += ` · ${hidden} ${t('hiddenWord')}`;
  dom.elementsMeta.textContent = text;
}

function refreshContactShadowVisibility() {
  const total = state.elements.length;
  const hidden = state.elements.reduce((count, element) => count + (element.object.visible ? 0 : 1), 0);
  contactShadow.visible = !shadowsActive() && (total === 0 ? true : hidden < total);
}

function updateVisibilitySummary() {
  const modelHidden = state.elements.reduce((count, element) => count + (element.object.visible ? 0 : 1), 0);
  const hidden = modelHidden + (typeof sidewalkHiddenCount === 'function' ? sidewalkHiddenCount() : 0);

  refreshContactShadowVisibility();
  dom.btnShowAllElements.disabled = hidden === 0;
  dom.btnElements.classList.toggle('has-hidden', hidden > 0);
  updatePanelMeta();
  if (typeof scheduleClashAuditRefresh === 'function') scheduleClashAuditRefresh();
}

function setGroupCollapsed(group, collapsed) {
  group.collapsed = collapsed;
  group.el.classList.toggle('collapsed', collapsed);
  group.caret.setAttribute('aria-expanded', String(!collapsed));
  group.caret.setAttribute('aria-label', `${collapsed ? 'Развернуть' : 'Свернуть'} группу ${group.label}`);
}

function toggleGroup(group) {
  const allVisible = group.elements.every((element) => element.object.visible);
  const nextVisible = !allVisible;

  recordHistoryAction(allVisible ? t('historyHide') : t('historyShow'), () => {
    for (const element of group.elements) {
      setElementVisible(element, nextVisible);
    }
    syncGroupState(group);
    updateVisibilitySummary();
    refreshSelectionUI();
  });
}

function showAllElements() {
  recordHistoryAction(t('historyShowAll'), () => {
    for (const element of state.elements) {
      setElementVisible(element, true);
    }
    for (const group of state.elementGroups) {
      syncGroupState(group);
    }
    if (typeof setAllSidewalksVisible === 'function') setAllSidewalksVisible(true);
    updateVisibilitySummary();
  });
}

function captureHistoryState() {
  const elementIndex = new Map();
  state.elements.forEach((element, index) => elementIndex.set(element, index));

  return {
    visibility: Uint8Array.from(state.elements, (element) => (element.object.visible ? 1 : 0)),
    selected: state.selectedElements
      .map((element) => elementIndex.get(element))
      .filter((index) => Number.isInteger(index))
      .sort((a, b) => a - b),
    wireframe: state.wireframe,
    grid: state.grid,
    autoRotate: state.autoRotate,
    facade: state.facadeRows.map((row) => row.params),
    cameras: typeof cameraCaptureHistoryState === 'function' ? cameraCaptureHistoryState() : [],
    cameraSelected: state.cameraSelected || null,
    sidewalks: typeof captureSidewalksForPayload === 'function'
      ? captureSidewalksForPayload()
      : [],
    sidewalkSelected: state.selectedSidewalkId ?? null,
  };
}

function historyStatesEqual(a, b) {
  if (!a || !b) return false;
  if (a.wireframe !== b.wireframe || a.grid !== b.grid || a.autoRotate !== b.autoRotate) return false;
  if (JSON.stringify(a.facade) !== JSON.stringify(b.facade)) return false;
  if (JSON.stringify(a.cameras || []) !== JSON.stringify(b.cameras || [])) return false;
  if ((a.cameraSelected || null) !== (b.cameraSelected || null)) return false;
  if (JSON.stringify(a.sidewalks || []) !== JSON.stringify(b.sidewalks || [])) return false;
  if ((a.sidewalkSelected ?? null) !== (b.sidewalkSelected ?? null)) return false;
  if (a.selected.length !== b.selected.length) return false;
  for (let i = 0; i < a.selected.length; i++) {
    if (a.selected[i] !== b.selected[i]) return false;
  }
  if (a.visibility.length !== b.visibility.length) return false;
  for (let i = 0; i < a.visibility.length; i++) {
    if (a.visibility[i] !== b.visibility[i]) return false;
  }
  return true;
}

function applyHistoryState(snapshot) {
  if (!snapshot) return;

  for (let index = 0; index < state.elements.length; index++) {
    const element = state.elements[index];
    const visible = snapshot.visibility[index] === 1;
    element.object.visible = visible;
    if (element.batchRefs) {
      for (const ref of element.batchRefs) {
        ref.batch.setVisibleAt(ref.instanceId, visible);
      }
    }
    updateElementRow(element);
  }

  for (const group of state.elementGroups) {
    syncGroupState(group);
  }
  updateVisibilitySummary();

  if (state.wireframe !== snapshot.wireframe) {
    state.wireframe = snapshot.wireframe;
    for (const material of state.materials) {
      material.wireframe = state.wireframe;
      material.needsUpdate = true;
    }
  }

  state.grid = snapshot.grid;
  if (gridHelper) gridHelper.visible = state.grid;
  state.autoRotate = snapshot.autoRotate;

  state.selectedElements = snapshot.selected
    .map((index) => state.elements[index])
    .filter(Boolean);

  rebuildFacadeRows(snapshot.facade || []);
  if (typeof cameraApplyHistoryState === 'function') {
    cameraApplyHistoryState(snapshot.cameras || [], snapshot.cameraSelected || null);
  }
  if (typeof restoreSidewalksFromPayload === 'function') {
    state.selectedSidewalkId = null;
    state.sidewalkHoverHandle = null;
    restoreSidewalksFromPayload(snapshot.sidewalks || []);
    const restoredSelected = snapshot.sidewalkSelected ?? null;
    if (restoredSelected != null && typeof sidewalkById === 'function') {
      const spec = sidewalkById(restoredSelected);
      if (spec && spec.visible !== false) state.selectedSidewalkId = spec.id;
    }
    if (typeof updateSidewalkSelectionVisuals === 'function') updateSidewalkSelectionVisuals();
    if (typeof syncSidewalkPanelRows === 'function') syncSidewalkPanelRows();
  }
  syncToolbar();
  refreshSelectionUI();
}

function resetHistory() {
  state.historyUndo = [];
  state.historyRedo = [];
}

function recordHistoryAction(label, mutate, options = {}) {
  if (!state.hasModel && options?.force !== true) {
    mutate();
    return;
  }

  const before = captureHistoryState();
  mutate();
  const after = captureHistoryState();

  if (historyStatesEqual(before, after)) return;

  state.historyUndo.push({ label, before });
  if (state.historyUndo.length > state.historyLimit) state.historyUndo.shift();
  state.historyRedo = [];
}

function recordHistoryStateChange(label, beforeState) {
  if (!beforeState) return false;
  const after = captureHistoryState();
  if (historyStatesEqual(beforeState, after)) return false;
  state.historyUndo.push({ label, before: beforeState });
  if (state.historyUndo.length > state.historyLimit) state.historyUndo.shift();
  state.historyRedo = [];
  return true;
}

function undoHistory() {
  if (state.facadeChangeAdjust) {
    cancelFacadeChangeAdjust();
    return;
  }

  if (!state.historyUndo.length) {
    toast(t('historyEmpty'), 'info', 2000);
    return;
  }

  const entry = state.historyUndo.pop();
  state.historyRedo.push({ label: entry.label, before: captureHistoryState() });
  applyHistoryState(entry.before);
  toast(`${t('historyUndo')}: ${entry.label}`, 'info', 2000);
}

function redoHistory() {
  if (state.facadeChangeAdjust) return;

  if (!state.historyRedo.length) {
    toast(t('historyEmpty'), 'info', 2000);
    return;
  }

  const entry = state.historyRedo.pop();
  state.historyUndo.push({ label: entry.label, before: captureHistoryState() });
  applyHistoryState(entry.before);
  toast(`${t('historyRedo')}: ${entry.label}`, 'info', 2000);
}

function onElementsListClick(event) {
  const sidewalkGroupEl = event.target.closest?.('.sidewalk-group');
  if (sidewalkGroupEl) {
    if (typeof handleSidewalkPanelClick === 'function') {
      handleSidewalkPanelClick(event, sidewalkGroupEl);
    }
    return;
  }
  const shaderButton = event.target.closest?.('.group-shader-btn');
  if (shaderButton) {
    const groupEl = shaderButton.closest('.element-group');
    const group = groupEl ? state.elementGroups[Number(groupEl.dataset.group)] : null;
    if (!group) return;
    if (group.collapsed) setGroupCollapsed(group, false);
    group.shaderOpen = !group.shaderOpen;
    syncGroupShaderPanel(group);
    return;
  }
  if (event.target.closest?.('.group-shader-panel')) return;

  const eye = event.target.closest?.('.eye-btn');
  if (eye) {
    const item = eye.closest('.element-item');
    if (item) {
      const element = state.elements[Number(item.dataset.element)];
      if (element) {
        const visible = element.object.visible;
        recordHistoryAction(visible ? t('historyHide') : t('historyShow'), () => {
          setElementVisible(element, !visible);
          syncGroupState(element.group);
          updateVisibilitySummary();
          refreshSelectionUI();
        });
      }
      return;
    }

    const groupEl = eye.closest('.element-group');
    if (groupEl) {
      const group = state.elementGroups[Number(groupEl.dataset.group)];
      if (group) toggleGroup(group);
    }
    return;
  }

  const head = event.target.closest?.('.element-group-head');
  if (head) {
    const groupEl = head.closest('.element-group');
    if (!groupEl) return;
    const group = state.elementGroups[Number(groupEl.dataset.group)];
    if (!group) return;

    if (event.target.closest?.('.group-caret')) {
      setGroupCollapsed(group, !group.collapsed);
    } else {
      selectGroup(group, event.shiftKey);
    }
    return;
  }

  const item = event.target.closest?.('.element-item');
  if (!item) return;
  const element = state.elements[Number(item.dataset.element)];
  if (element && element.object.visible) selectElement(element, event.shiftKey);
}

const viewportRaycaster = new THREE.Raycaster();
const viewportPointer = new THREE.Vector2();

