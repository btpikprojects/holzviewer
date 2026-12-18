function clearSelectionOutline() {
  const geometries = new Set();
  for (const child of [...selectionOutline.children]) {
    selectionOutline.remove(child);
    if (child.geometry) geometries.add(child.geometry);
  }
  for (const geometry of geometries) geometry.dispose();

  for (const child of [...selectionTint.children]) {
    selectionTint.remove(child);
  }

  selectionOutline.visible = false;
  selectionTint.visible = false;
}

function buildSelectionOutline(elements) {
  clearSelectionOutline();

  for (const element of elements) {
    const object = element.object;
    if (!object || !object.visible) continue;

    object.updateWorldMatrix(true, true);
    object.traverse((mesh) => {
      if (!mesh.isMesh || !mesh.geometry || !mesh.visible) return;

      const tint = new THREE.Mesh(mesh.geometry, selectionTintMaterial);
      tint.matrixAutoUpdate = false;
      tint.matrix.copy(mesh.matrixWorld);
      tint.renderOrder = 998;
      tint.frustumCulled = false;
      selectionTint.add(tint);

      const edges = new THREE.EdgesGeometry(mesh.geometry, 25);
      const position = edges.attributes.position;
      if (!position || position.count === 0) {
        edges.dispose();
        return;
      }

      const line = new THREE.LineSegments(edges, selectionEdgeMaterial);
      line.matrixAutoUpdate = false;
      line.matrix.copy(mesh.matrixWorld);
      line.renderOrder = 999;
      line.frustumCulled = false;
      selectionOutline.add(line);
    });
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
  for (const element of state.elements) {
    element.row.classList.toggle('is-selected', isElementSelected(element));
  }

  for (const group of state.elementGroups) {
    let selected = 0;
    for (const element of group.elements) {
      if (isElementSelected(element)) selected++;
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

