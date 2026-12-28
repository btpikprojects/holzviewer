import { createFacadePayload, normalizeFacadePayload } from './library/facade-payload.js';

// The wall sheet geometry starts at its back face. Keep only a small
// ventilation gap from the wood; the corrugation adds its own depth.
const FACADE_WALL_STANDOFF = 0.005;
const FACADE_MAX_ROW_SIZE = 500;
const FACADE_CAP_BOARD_GAP = 0.001;
const FACADE_UNDER_FORWARD_OFFSET = 0.009;
const FACADE_DETAIL_WIDTH = 0.071;
const FACADE_DETAIL_BELOW = 0.01;
// The OBJ keeps its 70 mm face 1 mm above local Z=0. Placing local Z=0 on the
// board face leaves that 1 mm as an anti-z-fight gap, so no extra seat shift.
const FACADE_DETAIL_SEAT = 0;
// Facade parts sit only 1-5 mm in front of the wood, which is below the depth
// buffer resolution once the camera is far away. Bias facade depth slightly
// toward the viewer so the metal wins those near-ties without increasing the
// physical gap to the wood.
const FACADE_DEPTH_BIAS_FACTOR = -1;
const FACADE_DEPTH_BIAS_UNITS = -2;
// Rows that sit flush against each other are coplanar within a few millimetres,
// which the depth buffer cannot separate at distance. Every row gets its own
// polygon offset layer (in depth-buffer units, so it works at any distance)
// instead of every facade material sharing one bias.
const FACADE_DEPTH_LAYERS = 8;
const FACADE_DEPTH_LAYER_STEP = 2;
let facadeDepthLayer = 0;

function applyFacadeDepthLayer(group) {
  if (!group) return;
  const layer = facadeDepthLayer % FACADE_DEPTH_LAYERS;
  facadeDepthLayer += 1;
  const units = FACADE_DEPTH_BIAS_UNITS - layer * FACADE_DEPTH_LAYER_STEP;
  const seen = new Set();
  group.traverse((child) => {
    const materials = Array.isArray(child.material)
      ? child.material
      : (child.material ? [child.material] : []);
    for (const material of materials) {
      if (!material || seen.has(material)) continue;
      seen.add(material);
      material.polygonOffset = true;
      material.polygonOffsetFactor = FACADE_DEPTH_BIAS_FACTOR;
      material.polygonOffsetUnits = units;
    }
  });
}
const FACADE_BLENDE_MIN_WIDTH = 0.2;
const FACADE_BLENDE_MAX_WIDTH = FACADE_MAX_ROW_SIZE;

function createFacadeMaterial(options = {}) {
  return new THREE.MeshStandardMaterial({
    metalness: FACADE_METAL_METALNESS,
    roughness: FACADE_METAL_ROUGHNESS,
    envMapIntensity: FACADE_METAL_ENV_INTENSITY,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: FACADE_DEPTH_BIAS_FACTOR,
    polygonOffsetUnits: FACADE_DEPTH_BIAS_UNITS,
    ...options,
  });
}

function bendFacadeCornerGeometry(geometry, angle) {
  if (!geometry || !Number.isFinite(angle) || Math.abs(angle) < 1e-6) return;
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  if (!bounds || bounds.isEmpty()) return;
  const width = bounds.max.x - bounds.min.x;
  const depth = bounds.max.z - bounds.min.z;
  if (!(width > 0) || !(depth > 0)) return;

  // Profil Außenecke is a 90° sheet with a 2.5 mm wall thickness. Bend the
  // second wing around the inner corner so both plates follow the wall planes.
  const thickness = Math.min(0.0025, width * 0.25, depth * 0.25);
  const pivotX = bounds.min.x + thickness;
  const pivotZ = bounds.max.z - thickness;
  const wingLimit = pivotZ - depth * 0.1;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const position = geometry.attributes?.position;
  if (!position) return;

  for (let index = 0; index < position.count; index += 1) {
    const z = position.getZ(index);
    if (z >= wingLimit) continue;
    const x = position.getX(index);
    const dx = x - pivotX;
    const dz = z - pivotZ;
    position.setX(index, pivotX + dx * cos + dz * sin);
    position.setZ(index, pivotZ - dx * sin + dz * cos);
  }
  position.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.computeVertexNormals();
}

// Facade profiles are painted sheet metal. Keep a glossy powder-coat look with
// strong environment reflections; elements may override roughness in the
// manifest through their `roughness` field. The metal constants and the saved
// roughness value live in 00-core-scene.js so early UI setup can use them.

function facadeMetalRoughness(element) {
  if (Number.isFinite(state.facadeRoughness)) return state.facadeRoughness;
  const value = Number(element?.roughness);
  return Number.isFinite(value)
    ? THREE.MathUtils.clamp(value, 0, 1)
    : FACADE_METAL_ROUGHNESS;
}

function syncFacadeRoughnessControl() {
  const value = facadeMetalRoughness(state.facadeElement);
  if (dom.facadeRoughnessLabel) {
    dom.facadeRoughnessLabel.textContent = t('facadeRoughnessLabel');
  }
  if (dom.facadeRoughness) {
    dom.facadeRoughness.value = String(value);
    dom.facadeRoughness.title = t('facadeRoughnessTitle');
    dom.facadeRoughness.setAttribute('aria-valuetext', value.toFixed(2));
  }
  if (dom.facadeRoughnessValue) dom.facadeRoughnessValue.textContent = value.toFixed(2);
}

function applyFacadeRoughness(value) {
  const next = THREE.MathUtils.clamp(Number(value) || 0, 0, 1);
  state.facadeRoughness = next;
  try { localStorage.setItem(FACADE_ROUGHNESS_STORAGE, String(next)); } catch {}
  for (const info of Object.values(state.facadeGeometries || {})) {
    if (info?.material) info.material.roughness = next;
  }
  for (const row of state.facadeRows || []) {
    const materials = new Set();
    if (row.group?.userData?.rowMaterial) materials.add(row.group.userData.rowMaterial);
    row.group?.traverse?.((child) => {
      if (!child.material) return;
      if (Array.isArray(child.material)) child.material.forEach((material) => materials.add(material));
      else materials.add(child.material);
    });
    for (const material of materials) material.roughness = next;
  }
  syncFacadeRoughnessControl();
}

function appendFacadeSheetOutline(sheet) {
  if (!isFacadeSheetVisible(sheet)) return;
  const mesh = sheet.mesh;
  if (!mesh?.geometry) return;

  mesh.updateWorldMatrix(true, false);
  const edges = new THREE.EdgesGeometry(mesh.geometry, 25);
  if (!edges.attributes.position?.count) {
    edges.dispose();
    return;
  }

  const clippingPlanes = mesh.material?.clippingPlanes;
  const lineMaterial = clippingPlanes?.length ? selectionEdgeMaterial.clone() : selectionEdgeMaterial;
  if (clippingPlanes?.length) {
    lineMaterial.clippingPlanes = clippingPlanes;
    lineMaterial.clipShadows = true;
  }

  const line = new THREE.LineSegments(edges, lineMaterial);
  line.matrixAutoUpdate = false;
  line.matrix.copy(mesh.matrixWorld);
  line.renderOrder = 1004;
  line.frustumCulled = false;
  line.raycast = () => {};
  line.userData.ownsFacadeMaterial = Boolean(clippingPlanes?.length);
  facadeSelectionGroup.add(line);
  facadeSelectionGroup.visible = true;
}

function buildFacadeSheetOutline(sheet) {
  clearFacadeSheetOutline();
  appendFacadeSheetOutline(sheet);
}

function buildFacadeRowOutline(row) {
  clearFacadeSheetOutline();
  if (!row) return;
  for (const sheet of state.facadeSheets) {
    if (sheet.row !== row) continue;
    appendFacadeSheetOutline(sheet);
  }
}

function refreshFacadeSelectionOutline() {
  const sheet = state.facadeSelected;
  if (!sheet) {
    clearFacadeSheetOutline();
    return;
  }
  if (state.facadeRowSelection) buildFacadeRowOutline(sheet.row);
  else buildFacadeSheetOutline(sheet);
}

function facadeCornerSheetAccept(captured = new Map()) {
  return (candidate) => {
    if (!isFacadeSheetVisible(candidate)) return false;
    if (!captured.has(candidate)) {
      captured.set(candidate, captureFacadeCornerWall(candidate));
    }
    return Boolean(captured.get(candidate));
  };
}

function updateFacadeCornerSheetHighlight(sheet) {
  const target = sheet || state.facadeCornerStart?.sheet || null;
  if (target === facadeCornerHoverSheet) return;
  if (target) {
    buildFacadeSheetOutline(target);
    facadeCornerHoverSheet = target;
  } else {
    clearFacadeSheetOutline();
  }
}

function facadeRowAllowsBlendeHandles(row) {
  const params = row?.params;
  if (!params || params.kind !== 'blende') return false;
  if (!params.strip) return true;
  if (params.centeredTopCap === true) return true;
  const element = (state.facadeElements || []).find((item) => item.id === params.elementId);
  return element?.rowResize === true;
}

function selectFacadeSheet(sheet, options = {}) {
  if (state.viewOnly) return;
  if (state.facadeCutMode) return;
  if (!sheet || !isFacadeSheetVisible(sheet) || !sheet.mesh?.parent) return;
  if (typeof clearSidewalkSelection === 'function') clearSidewalkSelection();

  let rowSelection = options.row === true;
  if (options.fromScene === true && !rowSelection) {
    // First click selects the whole row; clicking a row that is already
    // selected as a row narrows down to the individual sheet under the cursor.
    const sameRow = Number.isInteger(sheet.rowIndex)
      && state.facadeSelected?.rowIndex === sheet.rowIndex;
    rowSelection = !(sameRow && state.facadeRowSelection === true);
  }

  if (state.facadeMode) {
    state.facadeStage = 'first';
    state.facadeStart = null;
    clearFacadeMarker();
    updateFacadeHud();
  }

  state.facadeSelected = sheet;
  state.facadeRowSelection = rowSelection;
  if (sheet.row?.params?.kind === 'base') {
    state.facadeBaseHandleRow = sheet.rowIndex;
  } else {
    state.facadeBaseHandleRow = null;
  }
  state.facadeBlendeHandleRow = facadeRowAllowsBlendeHandles(sheet.row)
    ? sheet.rowIndex
    : null;
  state.facadeWallHandleRow = sheet.row?.params?.manualWall === true
    ? sheet.rowIndex
    : null;
  state.facadeRoofHandleRow = sheet.row?.params?.manualRoof === true
    ? sheet.rowIndex
    : null;
  state.facadeEditRow = Number.isInteger(sheet.rowIndex) ? sheet.rowIndex : null;
  updateFacadeEditHandles();
  if (sheet.row?.params?.detail === true) {
    state.facadeCollapsedTypes.delete(facadeDetailKey(sheet.row));
    state.facadeExpandedRows.add(facadeDetailExpandKey(sheet.row));
  } else if (Number.isInteger(sheet.rowIndex)) {
    state.facadeExpandedRows.add(sheet.rowIndex);
  }
  clearSelection();
  refreshFacadeSelectionOutline();
  renderFacadeSheetPanel(false);
  setFacadePanelOpen(true);

  requestAnimationFrame(() => {
    dom.facadeGroups
      .querySelector('.facade-sheet-item.is-selected')
      ?.scrollIntoView({ block: 'nearest' });
  });
}

function selectFacadeRow(rowIndex) {
  const row = state.facadeRows?.[rowIndex];
  if (!row) return false;
  const sheet = state.facadeSheets.find((item) => (
    item.row === row && isFacadeSheetVisible(item)
  ));
  if (!sheet) return false;
  selectFacadeSheet(sheet, { row: true });
  return true;
}

let facadeContextTarget = null;

function facadeRowMenuName(rowIndex) {
  const row = state.facadeRows?.[rowIndex];
  if (!row) return '';
  const params = row.params || {};
  const element = (state.facadeElements || []).find((item) => item.id === params.elementId);
  if (element?.name) return element.name;
  if (params.kind === 'roof') return t('facadeRoofGroup');
  if (params.kind === 'base') return t('facadeBaseGroup');
  if (params.kind === 'blende') return t('facadeBlendeGroup');
  return `${FACADE_GROUP_LABEL} ${rowIndex + 1}`;
}

function syncFacadeContextMenuLabels() {
  if (dom.facadeContextColorLabel) dom.facadeContextColorLabel.textContent = t('facadeContextColor');
  if (dom.facadeContextMoveLabel) dom.facadeContextMoveLabel.textContent = t('facadeContextMove');
  if (dom.facadeContextResizeLabel) dom.facadeContextResizeLabel.textContent = t('facadeContextResize');
  if (dom.facadeContextCutLabel) dom.facadeContextCutLabel.textContent = t('facadeContextCut');
  if (dom.facadeContextDeleteLabel) dom.facadeContextDeleteLabel.textContent = t('facadeContextDelete');
  dom.facadeContextMenu?.setAttribute('aria-label', t('facadeContextTitle'));
}

function openFacadeContextMenu(clientX, clientY, rowIndex) {
  if (state.viewOnly) return false;
  const row = state.facadeRows?.[rowIndex];
  if (!row || !dom.facadeContextMenu) return false;
  facadeContextTarget = { rowIndex };
  syncFacadeContextMenuLabels();
  if (dom.facadeContextTitle) dom.facadeContextTitle.textContent = facadeRowMenuName(rowIndex);
  if (dom.facadeContextColorDot) {
    dom.facadeContextColorDot.style.background =
      (row.params?.color || state.facadeColor || '#c7d0da').toLowerCase();
  }
  dom.facadeContextMenu.hidden = false;
  dom.facadeContextMenu.setAttribute('aria-hidden', 'false');
  const rect = dom.facadeContextMenu.getBoundingClientRect();
  const pad = 10;
  const x = Math.min(Math.max(pad, clientX), Math.max(pad, window.innerWidth - rect.width - pad));
  const y = Math.min(Math.max(pad, clientY), Math.max(pad, window.innerHeight - rect.height - pad));
  dom.facadeContextMenu.style.left = `${Math.round(x)}px`;
  dom.facadeContextMenu.style.top = `${Math.round(y)}px`;
  return true;
}

function closeFacadeContextMenu() {
  facadeContextTarget = null;
  if (!dom.facadeContextMenu) return;
  dom.facadeContextMenu.hidden = true;
  dom.facadeContextMenu.setAttribute('aria-hidden', 'true');
}

function runFacadeContextAction(action) {
  const target = facadeContextTarget;
  closeFacadeContextMenu();
  if (!target) return;
  const { rowIndex } = target;
  if (!state.facadeRows?.[rowIndex]) return;
  if (action !== 'delete') selectFacadeRow(rowIndex);
  if (action === 'color') {
    const row = state.facadeRows[rowIndex];
    if (row?.params?.elementId === 'gates') {
      // Gate rows carry four materials; the context action colors Gates.
      setFacadeColorOpen(true, rowIndex, null, null, { rowIndex, materialId: 'Gates' });
    } else {
      setFacadeColorOpen(true, rowIndex);
    }
    return;
  }
  if (action === 'move' || action === 'resize') {
    if (state.facadeEditRow !== rowIndex) {
      state.facadeEditRow = rowIndex;
      updateFacadeModePanel();
    }
    setFacadeEditMode(action);
    return;
  }
  if (action === 'cut') {
    startFacadeWallCut(rowIndex);
    return;
  }
  if (action === 'delete') deleteFacadeRow(rowIndex);
}

function handleFacadeContextMenuAt(clientX, clientY, rowIndex = null) {
  if (state.viewOnly) return false;
  if (Number.isInteger(rowIndex)) return openFacadeContextMenu(clientX, clientY, rowIndex);
  if (!state.facadeRows?.length) return false;
  const sheet = pickFacadeSheetAt(clientX, clientY);
  if (!sheet) {
    closeFacadeContextMenu();
    return false;
  }
  return openFacadeContextMenu(clientX, clientY, sheet.rowIndex);
}

const FACADE_COLORS = [
  { id: 'epoxy', labelKey: 'facadeColorEpoxy', color: '#4a5158' },
  { id: 'white', labelKey: 'facadeColorWhite', color: '#ffffff' },
  ...RAL_CLASSIC_COLORS,
];
let facadeColorQuery = '';

function facadeColorOptionLabel(option) {
  return option.labelKey ? t(option.labelKey) : option.label;
}

function facadeColorMatchesQuery(option, query) {
  if (!query) return true;
  const label = facadeColorOptionLabel(option);
  return `${label} ${option.name || ''} ${option.id || ''}`.toLowerCase().includes(query);
}

// Colors chosen on a library card live only for this session. Existing rows
// keep their own color; only rows created later read this value.
function facadeElementColor(element, fallback = state.facadeColor || '#c7d0da') {
  const target = typeof element === 'string' ? { id: element } : (element || {});
  const id = typeof target.id === 'string' ? target.id : '';
  const chosen = id ? state.facadeElementColors?.[id] : null;
  if (/^#[0-9a-f]{6}$/i.test(chosen || '')) return chosen.toLowerCase();
  if (/^#[0-9a-f]{6}$/i.test(target.color || '')) return target.color.toLowerCase();
  return fallback;
}

function facadeColorLabel(color) {
  const value = String(color || '').toLowerCase();
  const option = FACADE_COLORS.find((item) => item.color.toLowerCase() === value);
  if (!option) return t('facadeColorCustom');
  return option.labelKey ? t(option.labelKey) : option.label;
}

function facadeRowColor(rowIndex) {
  const row = state.facadeRows[rowIndex];
  return (row?.params?.color || state.facadeColor || '#c7d0da').toLowerCase();
}

function activeFacadeColor() {
  if (state.facadeColorGate) {
    const gate = state.facadeColorGate;
    if (Number.isInteger(gate.rowIndex) && state.facadeRows[gate.rowIndex]) {
      return facadeGateRowColors(state.facadeRows[gate.rowIndex])[gate.materialId] || '#c7d0da';
    }
    if (typeof gate.elementId === 'string') {
      return facadeGateElementColors(gate.elementId)[gate.materialId] || '#c7d0da';
    }
  }
  if (state.facadeColorGroup) {
    return state.facadeColorGroup.shader?.color || GROUP_COLOR_DEFAULT;
  }
  if (Number.isInteger(state.facadeColorTarget)) {
    return facadeRowColor(state.facadeColorTarget);
  }
  if (state.facadeColorElement) {
    return facadeElementColor(state.facadeColorElement);
  }
  return state.facadeColor;
}

function markFacadeColorOptions() {
  if (!dom.facadeColorGrid) return;
  const active = activeFacadeColor();
  dom.facadeColorGrid.querySelectorAll('.facade-color-swatch').forEach((button) => {
    button.classList.toggle('is-selected', button.dataset.color.toLowerCase() === active);
  });
}

function renderFacadeColorOptions() {
  if (!dom.facadeColorGrid) return;
  const query = facadeColorQuery.trim().toLowerCase();
  const options = FACADE_COLORS.filter((option) => facadeColorMatchesQuery(option, query));
  dom.facadeColorGrid.replaceChildren();

  for (const option of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'facade-color-swatch';
    button.dataset.color = option.color;
    const labelText = facadeColorOptionLabel(option);
    button.title = option.name ? `${labelText} — ${option.name}` : labelText;
    button.setAttribute('aria-label', option.name ? `${labelText} — ${option.name}` : labelText);

    const dot = document.createElement('span');
    dot.className = 'facade-color-swatch-dot';
    dot.style.background = option.color;

    const label = document.createElement('span');
    label.textContent = labelText;

    button.append(dot, label);
    button.addEventListener('click', () => applyFacadeColor(option.color));
    dom.facadeColorGrid.append(button);
  }

  if (!options.length) {
    const empty = document.createElement('p');
    empty.className = 'facade-color-empty';
    empty.textContent = t('facadeColorEmpty');
    dom.facadeColorGrid.append(empty);
  }

  markFacadeColorOptions();
}

function setFacadeColorOpen(open, rowIndex = null, elementId = null, group = null, gate = null) {
  state.facadeColorOpen = Boolean(open);
  state.facadeColorGate = state.facadeColorOpen && gate ? gate : null;
  const hasGate = Boolean(state.facadeColorGate);
  state.facadeColorGroup = state.facadeColorOpen && !hasGate && group ? group : null;
  const hasGroup = Boolean(state.facadeColorGroup);
  state.facadeColorTarget = state.facadeColorOpen && !hasGate && !hasGroup && Number.isInteger(rowIndex)
    ? rowIndex
    : null;
  state.facadeColorElement = state.facadeColorOpen
    && !hasGate
    && !hasGroup
    && state.facadeColorTarget === null
    && typeof elementId === 'string'
    ? elementId
    : null;
  dom.facadeColorOverlay.hidden = !state.facadeColorOpen;
  dom.facadeColorOverlay.setAttribute('aria-hidden', String(!state.facadeColorOpen));
  if (state.facadeColorOpen) {
    facadeColorQuery = '';
    if (dom.facadeColorSearch) dom.facadeColorSearch.value = '';
    const element = state.facadeColorElement
      ? (state.facadeElements || []).find((item) => item.id === state.facadeColorElement)
      : null;
    if (hasGate) {
      const gateTarget = state.facadeColorGate;
      const row = Number.isInteger(gateTarget.rowIndex)
        ? state.facadeRows[gateTarget.rowIndex]
        : null;
      const gateElementId = row?.params?.elementId || gateTarget.elementId || 'gates';
      const gateElement = (state.facadeElements || [])
        .find((item) => item.id === gateElementId);
      dom.facadeColorEyebrow.textContent = 'ParkPlan Studio · RAL';
      dom.facadeColorTitle.textContent = t('facadeGateMaterialTitle');
      dom.facadeColorSubtitle.textContent = gateElement
        ? `${gateElement.name}: ${gateTarget.materialId}`
        : gateTarget.materialId;
    } else {
      dom.facadeColorEyebrow.textContent = hasGroup ? 'ParkPlan Studio · RAL' : 'ParkPlan Studio · Metal';
      dom.facadeColorTitle.textContent = hasGroup
        ? t('groupShaderColorTitle')
        : t('facadeColorTitle');
      dom.facadeColorSubtitle.textContent = hasGroup
        ? (state.facadeColorGroup.label || t('groupShaderColorTitle'))
        : (element ? element.name : t('facadeColorSubtitle'));
    }
    renderFacadeColorOptions();
    dom.facadeCustomColor.value = activeFacadeColor();
  } else {
    dom.facadeColorEyebrow.textContent = 'ParkPlan Studio · Metal';
    dom.facadeColorTitle.textContent = t('facadeColorTitle');
    dom.facadeColorSubtitle.textContent = t('facadeColorSubtitle');
  }
}

function applyFacadeColor(color) {
  if (!/^#[0-9a-f]{6}$/i.test(color || '')) return;

  const value = color.toLowerCase();
  const rowIndex = state.facadeColorTarget;
  const elementId = state.facadeColorElement;
  const group = state.facadeColorGroup;
  const gate = state.facadeColorGate;
  if (gate) {
    const materialId = gate.materialId;
    if (Number.isInteger(gate.rowIndex) && state.facadeRows[gate.rowIndex]) {
      const row = state.facadeRows[gate.rowIndex];
      const colors = { ...facadeGateRowColors(row), [materialId]: value };
      row.params = {
        ...row.params,
        gateColors: colors,
        color: colors.Gates || colors.Elements || row.params.color,
      };
      const panelScroll = dom.facadeGroups.scrollTop;
      rebuildFacadeRows(state.facadeRows.map((item) => item.params));
      requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
    } else if (typeof gate.elementId === 'string') {
      state.facadeGateColors = {
        ...(state.facadeGateColors || {}),
        [gate.elementId]: {
          ...facadeGateElementColors(gate.elementId),
          ...(state.facadeGateColors?.[gate.elementId] || {}),
          [materialId]: value,
        },
      };
      refreshFacadeGateSwatches();
    }
  } else if (group) {
    if (group.shader?.preset !== 'color') setGroupShaderPreset(group, 'color');
    setGroupShaderColor(group, value);
  } else if (elementId && !Number.isInteger(rowIndex)) {
    state.facadeElementColors = {
      ...(state.facadeElementColors || {}),
      [elementId]: value,
    };
    refreshFacadeElementColorButtons();
  } else if (Number.isInteger(rowIndex) && state.facadeRows[rowIndex]) {
    state.facadeRows[rowIndex].params = {
      ...state.facadeRows[rowIndex].params,
      color: value,
    };
    state.facadeColor = value;
    try { localStorage.setItem('daeFacadeColor', value); } catch {}
    const panelScroll = dom.facadeGroups.scrollTop;
    rebuildFacadeRows(state.facadeRows.map((row) => row.params));
    requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
  } else {
    state.facadeColor = value;
    try { localStorage.setItem('daeFacadeColor', value); } catch {}
  }

  setFacadeColorOpen(false);
}

function applyFacadeRowOffset(rowIndex, rawValue) {
  const row = state.facadeRows[rowIndex];
  if (!row || !row.params) return;

  const raw = Number(rawValue);
  if (!Number.isFinite(raw)) return;

  const mm = Math.round(THREE.MathUtils.clamp(
    raw,
    row.params?.kind === 'blende' ? -2000 : 0,
    2000,
  ));
  const nextOffset = mm / 1000;
  const previousOffset = Number.isFinite(row.params.offset)
    ? row.params.offset
    : nextOffset;
  if (Math.abs(nextOffset - previousOffset) < 1e-9) return;

  const nextParams = {
    ...row.params,
    origin: Array.isArray(row.params.origin) ? [...row.params.origin] : row.params.origin,
  };
  const concreteY = Number.isFinite(nextParams.bottomY)
    ? nextParams.bottomY - previousOffset
    : null;
  const delta = nextOffset - previousOffset;

  nextParams.offset = nextOffset;
  if (concreteY !== null) nextParams.bottomY = concreteY + nextOffset;
  if (Array.isArray(nextParams.origin)) nextParams.origin[1] += delta;
  if (Array.isArray(nextParams.bottomProfile)) {
    nextParams.bottomProfile = nextParams.bottomProfile.map((point) => ({
      ...point,
      y: point.y + delta,
    }));
  }

  if (row.params.kind === 'blende') {
    const panelScroll = dom.facadeGroups.scrollTop;
    replaceFacadeBlendeRow(rowIndex, nextParams);
    requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
    updateFacadeHud();
    return;
  }

  state.facadeRows[rowIndex] = { ...row, params: nextParams };
  const panelScroll = dom.facadeGroups.scrollTop;
  rebuildFacadeRows(state.facadeRows.map((item) => item.params));
  requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
  updateFacadeHud();
}

function clearFacadeSelection() {
  hideFacadeBaseHandles();
  hideFacadeBlendeHandles();
  hideFacadeWallHandles();
  hideFacadeRoofHandles();
  hideFacadeElevationHandles();
  hideFacadeRotationHandles();
  state.facadeEditRow = null;
  state.facadeRowSelection = false;
  updateFacadeModePanel();
  if (!state.facadeSelected && !facadeSelectionGroup.children.length) return;
  state.facadeSelected = null;
  clearFacadeSheetOutline();
  renderFacadeSheetPanel(false);
}

function pickFacadeSheetAt(clientX, clientY, accept = null, options = {}) {
  if (!state.facadeRows.length) return null;

  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const ignoreModelOcclusion = options?.ignoreModelOcclusion === true;

  const pickAt = (x, y) => {
    const pointer = new THREE.Vector2(x, y);
    facadeRaycaster.setFromCamera(pointer, camera);
    const hits = facadeRaycaster.intersectObject(facadeGroup, true);
    if (!hits.length) return null;

    // A model element closer to the camera (a wooden board in front of the
    // metal sheet) owns the click. Without this check the sheet behind it is
    // picked even though the user is looking straight at the wood.
    const modelTargets = ignoreModelOcclusion ? [] : elementPickTargets();
    const occluder = modelTargets.length
      ? (facadeRaycaster.intersectObjects(modelTargets, true)[0]?.distance ?? Infinity)
      : Infinity;
    const seen = new Set();

    for (const hit of hits) {
      if (hit.distance > occluder + 0.001) continue;
      let node = hit.object;
      while (node) {
        const sheet = node.userData?.facadeSheet;
        if (sheet) break;
        node = node.parent;
      }
      const sheet = node?.userData?.facadeSheet;
      if (!sheet || seen.has(sheet)) continue;
      if (!isFacadeSheetVisible(sheet)) continue;
      if (accept && !accept(sheet)) continue;
      // The GPU clips cut sheets but their triangles still cover the cut-away
      // area for raycasting, so a hit on the clipped side of a cut plane must
      // not select the sheet and must not block what stands behind it.
      const clippingPlanes = node.material?.clippingPlanes;
      if (clippingPlanes?.length) {
        let clippedAway = false;
        for (const plane of clippingPlanes) {
          if (plane.distanceToPoint(hit.point) < -1e-4) {
            clippedAway = true;
            break;
          }
        }
        if (clippedAway) continue;
      }
      seen.add(sheet);
      return sheet;
    }
    return null;
  };

  const toNdc = (px, py) => {
    const x = ((px - rect.left) / rect.width) * 2 - 1;
    const y = -((py - rect.top) / rect.height) * 2 + 1;
    return x >= -1 && x <= 1 && y >= -1 && y <= 1 ? [x, y] : null;
  };

  const center = toNdc(clientX, clientY);
  if (!center) return null;

  const direct = pickAt(center[0], center[1]);
  if (direct) return direct;

  for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [4, 0], [-4, 0], [0, 4], [0, -4]]) {
    const point = toNdc(clientX + dx, clientY + dy);
    if (!point) continue;
    const sheet = pickAt(point[0], point[1]);
    if (sheet) return sheet;
  }

  return null;
}

function disposeFacadeRowGroup(group) {
  group.removeFromParent();
  group.traverse((object) => {
    if (object.geometry) object.geometry.dispose();
    if (object.userData?.ownsFacadeMaterial) {
      if (Array.isArray(object.material)) object.material.forEach((material) => material?.dispose?.());
      else object.material?.dispose?.();
    }
  });
  group.userData.rowMaterial?.dispose?.();
}

function clearFacadeRows() {
  for (const row of state.facadeRows) {
    disposeFacadeRowGroup(row.group);
  }
  facadeDepthLayer = 0;
  state.facadeRows = [];
  state.facadeSelected = null;
  state.facadeSheets = [];
  state.facadeExpandedRows = new Set();
  state.facadeBaseHandleRow = null;
  state.facadeBaseDrag = null;
  state.facadeBlendeHandleRow = null;
  state.facadeBlendeDrag = null;
  closeFacadeChangeAdjustUi();
  clearFacadeSheetOutline();
  updateFacadeBaseHandle();
  hideFacadeBlendeHandles();
  hideFacadeRotationHandles();
  renderFacadeSheetPanel(false);
  setFacadePanelOpen(false);
  updateFacadeShowAllButton();
  updateFacadeCollapseAllButton();
}

function normalizeFacadeOpeningPolygon(points) {
  if (!Array.isArray(points) || points.length !== 4) return null;
  const parsed = [];
  for (const point of points) {
    const x = Array.isArray(point) ? Number(point[0]) : Number(point?.x);
    const y = Array.isArray(point) ? Number(point[1]) : Number(point?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    parsed.push(new THREE.Vector2(x, y));
  }
  for (let i = 0; i < parsed.length; i += 1) {
    for (let j = i + 1; j < parsed.length; j += 1) {
      if (parsed[i].distanceToSquared(parsed[j]) < 1e-8) return null;
    }
  }
  const centroid = new THREE.Vector2();
  for (const point of parsed) centroid.add(point);
  centroid.multiplyScalar(1 / parsed.length);
  parsed.sort((a, b) => (
    Math.atan2(a.y - centroid.y, a.x - centroid.x)
      - Math.atan2(b.y - centroid.y, b.x - centroid.x)
  ));
  let area2 = 0;
  for (let i = 0; i < parsed.length; i += 1) {
    const a = parsed[i];
    const b = parsed[(i + 1) % parsed.length];
    area2 += a.x * b.y - b.x * a.y;
  }
  if (Math.abs(area2) < 2e-4) return null;
  if (area2 < 0) parsed.reverse();
  for (let i = 0; i < parsed.length; i += 1) {
    const a = parsed[i];
    const b = parsed[(i + 1) % parsed.length];
    const c = parsed[(i + 2) % parsed.length];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross < -1e-6) return null;
  }
  return parsed;
}

function normalizeFacadeCutWedgePolygon(points) {
  if (!Array.isArray(points) || points.length < 3 || points.length > 16) return null;
  const parsed = [];
  for (const point of points) {
    const x = Array.isArray(point) ? Number(point[0]) : Number(point?.x);
    const y = Array.isArray(point) ? Number(point[1]) : Number(point?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    parsed.push(new THREE.Vector2(x, y));
  }
  const cleaned = [];
  for (const point of parsed) {
    const previous = cleaned[cleaned.length - 1];
    if (!previous || previous.distanceToSquared(point) > 1e-8) cleaned.push(point);
  }
  if (cleaned.length > 1 && cleaned[0].distanceToSquared(cleaned[cleaned.length - 1]) <= 1e-8) {
    cleaned.pop();
  }
  if (cleaned.length < 3) return null;
  const centroid = new THREE.Vector2();
  for (const point of cleaned) centroid.add(point);
  centroid.multiplyScalar(1 / cleaned.length);
  cleaned.sort((a, b) => (
    Math.atan2(a.y - centroid.y, a.x - centroid.x)
      - Math.atan2(b.y - centroid.y, b.x - centroid.x)
  ));
  let area2 = 0;
  for (let index = 0; index < cleaned.length; index += 1) {
    const a = cleaned[index];
    const b = cleaned[(index + 1) % cleaned.length];
    area2 += a.x * b.y - b.x * a.y;
  }
  if (Math.abs(area2) < 1e-6) return null;
  if (area2 < 0) cleaned.reverse();
  for (let index = 0; index < cleaned.length; index += 1) {
    const a = cleaned[index];
    const b = cleaned[(index + 1) % cleaned.length];
    const c = cleaned[(index + 2) % cleaned.length];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross < -1e-4) return null;
  }
  return cleaned;
}

function facadeCutWedgePolygons(params) {
  const values = Array.isArray(params?.cutWedges) ? params.cutWedges : [];
  const polygons = [];
  for (const value of values) {
    const polygon = normalizeFacadeCutWedgePolygon(value?.points);
    if (polygon) polygons.push(polygon);
  }
  return polygons;
}

function facadeClipCutPolygonHalfPlane(poly, a, b, c) {
  if (!poly.length) return [];
  if (Math.hypot(a, b) < 1e-10) return c >= 0 ? poly : [];
  const result = [];
  const eps = 1e-9;
  for (let index = 0; index < poly.length; index += 1) {
    const current = poly[index];
    const previous = poly[(index + poly.length - 1) % poly.length];
    const currentDistance = a * current.x + b * current.y + c;
    const previousDistance = a * previous.x + b * previous.y + c;
    const currentInside = currentDistance >= -eps;
    const previousInside = previousDistance >= -eps;
    if (currentInside) {
      if (!previousInside) {
        const t = previousDistance / (previousDistance - currentDistance);
        result.push(previous.clone().lerp(current, t));
      }
      result.push(current);
    } else if (previousInside) {
      const t = previousDistance / (previousDistance - currentDistance);
      result.push(previous.clone().lerp(current, t));
    }
  }
  return result;
}

function facadeCutWedgeLocalPolygon(row, wedgePlanes) {
  if (!row?.params || !Array.isArray(wedgePlanes) || wedgePlanes.length !== 2) return null;
  const origin = new THREE.Vector3().fromArray(row.params.origin || []);
  const axisX = new THREE.Vector3().fromArray(row.params.axisX || [1, 0, 0]);
  const axisY = new THREE.Vector3().fromArray(row.params.axisY || [0, 1, 0]);
  if (axisX.lengthSq() < 1e-8 || axisY.lengthSq() < 1e-8) return null;
  axisX.normalize();
  axisY.normalize();
  const p0 = facadeRowTransformPoint(row, origin.clone());
  const px = facadeRowTransformPoint(row, origin.clone().add(axisX));
  const py = facadeRowTransformPoint(row, origin.clone().add(axisY));
  const bound = 1000;
  let polygon = [
    new THREE.Vector2(-bound, -bound),
    new THREE.Vector2(bound, -bound),
    new THREE.Vector2(bound, bound),
    new THREE.Vector2(-bound, bound),
  ];
  for (const plane of wedgePlanes) {
    if (!plane?.normal || !plane?.point) return null;
    const normal = plane.normal.clone();
    if (normal.lengthSq() < 1e-8) return null;
    normal.normalize();
    const point = plane.point.clone();
    const d0 = normal.dot(p0.clone().sub(point));
    const dx = normal.dot(px.clone().sub(point));
    const dy = normal.dot(py.clone().sub(point));
    polygon = facadeClipCutPolygonHalfPlane(polygon, dx - d0, dy - d0, d0);
    if (polygon.length < 3) return null;
  }
  return normalizeFacadeCutWedgePolygon(polygon);
}

function facadeRowSupportsCutWedge(row) {
  const params = row?.params || {};
  if (params.elementId === 'gates') return false;
  if (params.kind === 'base' || params.kind === 'blende') return false;
  return true;
}

function facadeOpeningCutPolygons(params) {
  const values = Array.isArray(params?.openingCuts) ? params.openingCuts : [];
  const polygons = [];
  for (const value of values) {
    const polygon = normalizeFacadeOpeningPolygon(value?.points);
    if (polygon) polygons.push(polygon);
  }
  return polygons;
}

function facadeOpeningVertexLerp(a, b, t) {
  const vertex = {
    p: [
      a.p[0] + (b.p[0] - a.p[0]) * t,
      a.p[1] + (b.p[1] - a.p[1]) * t,
      a.p[2] + (b.p[2] - a.p[2]) * t,
    ],
  };
  if (a.n && b.n) {
    vertex.n = [
      a.n[0] + (b.n[0] - a.n[0]) * t,
      a.n[1] + (b.n[1] - a.n[1]) * t,
      a.n[2] + (b.n[2] - a.n[2]) * t,
    ];
  }
  if (a.uv && b.uv) {
    vertex.uv = [
      a.uv[0] + (b.uv[0] - a.uv[0]) * t,
      a.uv[1] + (b.uv[1] - a.uv[1]) * t,
    ];
  }
  return vertex;
}

function facadeClipOpeningPiece(piece, ax, ay, bx, by, sign) {
  if (piece.length < 3) return [];
  const result = [];
  const eps = 1e-9;
  const distance = (vertex) => (
    sign * ((bx - ax) * (vertex.p[1] - ay) - (by - ay) * (vertex.p[0] - ax))
  );
  for (let index = 0; index < piece.length; index += 1) {
    const current = piece[index];
    const previous = piece[(index + piece.length - 1) % piece.length];
    const currentDistance = distance(current);
    const previousDistance = distance(previous);
    const currentInside = currentDistance >= -eps;
    const previousInside = previousDistance >= -eps;
    if (currentInside) {
      if (!previousInside) {
        const t = previousDistance / (previousDistance - currentDistance);
        result.push(facadeOpeningVertexLerp(previous, current, t));
      }
      result.push(current);
    } else if (previousInside) {
      const t = previousDistance / (previousDistance - currentDistance);
      result.push(facadeOpeningVertexLerp(previous, current, t));
    }
  }
  return result;
}

function facadeSubtractOpeningPolygon(polygons, hole) {
  const result = [];
  const edges = hole.map((point, index) => [point, hole[(index + 1) % hole.length]]);
  for (const polygon of polygons) {
    let remaining = [polygon];
    for (const [a, b] of edges) {
      const next = [];
      for (const piece of remaining) {
        const outside = facadeClipOpeningPiece(piece, a.x, a.y, b.x, b.y, -1);
        if (outside.length >= 3) result.push(outside);
        const inside = facadeClipOpeningPiece(piece, a.x, a.y, b.x, b.y, 1);
        if (inside.length >= 3) next.push(inside);
      }
      remaining = next;
      if (!remaining.length) break;
    }
  }
  return result;
}

function facadeOpeningPolygonBounds(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Subtracts convex opening polygons from a sheet's XY projection while
 * preserving every other triangle, its normals and its UVs.
 */
function facadeApplyOpeningCutsToGeometry(geometry, holes, { offsetX = 0, yScale = 1 } = {}) {
  if (!geometry || !Array.isArray(holes) || !holes.length) return geometry;
  const position = geometry.attributes?.position;
  if (!position) return geometry;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const localHoles = [];
  for (const hole of holes) {
    const local = hole.map((point) => ({
      x: point.x - offsetX,
      y: point.y / Math.max(yScale, 1e-8),
    }));
    const bounds = facadeOpeningPolygonBounds(local);
    if (bounds.maxX < box.min.x || bounds.minX > box.max.x) continue;
    if (bounds.maxY < box.min.y || bounds.minY > box.max.y) continue;
    localHoles.push({ points: local, bounds });
  }
  if (!localHoles.length) return geometry;

  const normalAttr = geometry.attributes.normal || null;
  const uvAttr = geometry.attributes.uv || null;
  const index = geometry.index;
  const triangleCount = index ? index.count : position.count;
  const outPos = [];
  const outNorm = [];
  const outUv = [];
  const vertexRecord = (vertexIndex) => {
    const vertex = {
      p: [
        position.getX(vertexIndex),
        position.getY(vertexIndex),
        position.getZ(vertexIndex),
      ],
    };
    if (normalAttr) {
      vertex.n = [
        normalAttr.getX(vertexIndex),
        normalAttr.getY(vertexIndex),
        normalAttr.getZ(vertexIndex),
      ];
    }
    if (uvAttr) {
      vertex.uv = [uvAttr.getX(vertexIndex), uvAttr.getY(vertexIndex)];
    }
    return vertex;
  };
  const pushVertex = (vertex) => {
    outPos.push(vertex.p[0], vertex.p[1], vertex.p[2]);
    if (normalAttr && vertex.n) {
      const length = Math.hypot(vertex.n[0], vertex.n[1], vertex.n[2]);
      if (length > 1e-8) outNorm.push(vertex.n[0] / length, vertex.n[1] / length, vertex.n[2] / length);
      else outNorm.push(vertex.n[0], vertex.n[1], vertex.n[2]);
    }
    if (uvAttr && vertex.uv) outUv.push(vertex.uv[0], vertex.uv[1]);
  };

  let changed = false;
  for (let triangle = 0; triangle + 2 < triangleCount; triangle += 3) {
    const ia = index ? index.getX(triangle) : triangle;
    const ib = index ? index.getX(triangle + 1) : triangle + 1;
    const ic = index ? index.getX(triangle + 2) : triangle + 2;
    const ax = position.getX(ia);
    const ay = position.getY(ia);
    const bx = position.getX(ib);
    const by = position.getY(ib);
    const cx = position.getX(ic);
    const cy = position.getY(ic);
    const triMinX = Math.min(ax, bx, cx);
    const triMaxX = Math.max(ax, bx, cx);
    const triMinY = Math.min(ay, by, cy);
    const triMaxY = Math.max(ay, by, cy);
    const overlapping = localHoles.filter((hole) => (
      hole.bounds.maxX >= triMinX && hole.bounds.minX <= triMaxX
      && hole.bounds.maxY >= triMinY && hole.bounds.minY <= triMaxY
    ));
    if (!overlapping.length) {
      for (const vertexIndex of [ia, ib, ic]) pushVertex(vertexRecord(vertexIndex));
      continue;
    }
    changed = true;
    let polygons = [[vertexRecord(ia), vertexRecord(ib), vertexRecord(ic)]];
    for (const hole of overlapping) {
      polygons = facadeSubtractOpeningPolygon(polygons, hole.points);
      if (!polygons.length) break;
    }
    for (const polygon of polygons) {
      for (let i = 1; i + 1 < polygon.length; i += 1) {
        const a = polygon[0];
        const b = polygon[i];
        const c = polygon[i + 1];
        const area2 = Math.abs(
          (b.p[0] - a.p[0]) * (c.p[1] - a.p[1])
            - (b.p[1] - a.p[1]) * (c.p[0] - a.p[0]),
        );
        if (area2 < 1e-12) continue;
        pushVertex(a);
        pushVertex(b);
        pushVertex(c);
      }
    }
  }
  if (!changed) return geometry;

  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  if (normalAttr) result.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
  if (uvAttr) result.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  result.computeBoundingBox();
  result.computeBoundingSphere();
  return result;
}

function facadeRowSupportsOpeningCut(row) {
  const params = row?.params || {};
  if (params.elementId === 'wandtrapezblech') return true;
  return params.kind === 'roof' && params.elementId === 'trapezblech';
}

function buildFacadeRow(params) {
  const info = state.facadeGeometries?.[params.elementId] || null;
  const base = info?.geometry || state.facadeGeometry;
  if (!base) return null;

  const origin = new THREE.Vector3().fromArray(params.origin);
  const axisX = new THREE.Vector3().fromArray(params.axisX);
  const axisY = new THREE.Vector3().fromArray(params.axisY);
  const axisZ = new THREE.Vector3().fromArray(params.axisZ);
  const bounds = facadeModelBounds();
  const cutBottomY = Number.isFinite(state.groundY) ? state.groundY : bounds.min.y;
  const baseWidth = info?.base?.width || state.facadeBase.width;
  const baseHeight = info?.base?.height || state.facadeBase.height;
  const basis = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);
  const group = new THREE.Group();
  group.name = 'Facade row';

  const rowLength = Number.isFinite(params.length)
    ? params.length
    : (params.count - 1) * params.effectiveWidth + params.width;

  let bottomProfile = Array.isArray(params.bottomProfile) && params.bottomProfile.length >= 2
    ? params.bottomProfile
    : null;
  if (!bottomProfile) {
    bottomProfile = buildFacadeBottomProfile(
      origin,
      axisX,
      rowLength,
      params.offset ?? state.facadeOffset,
    );
    if (bottomProfile?.length) params.bottomProfile = bottomProfile;
  }
  const rowBottomY = bottomProfile?.length
    ? Math.min(...bottomProfile.map((point) => point.y))
    : params.bottomY;
  params.bottomY = rowBottomY;
  origin.y = rowBottomY;
  const manualHeight = params.manualWall === true
    && Number.isFinite(Number(params.manualHeight))
    && Number(params.manualHeight) > 0
    ? Number(params.manualHeight)
    : null;
  const wallCutPlanes = facadeWallCutPlanes(params);
  const openingCuts = params.elementId === 'wandtrapezblech'
    ? facadeOpeningCutPolygons(params)
    : [];
  const cutWedges = facadeCutWedgePolygons(params);
  const sheetCutouts = [...openingCuts, ...cutWedges];

  const wallProfile = buildFacadeWallTopProfile(
    origin, axisX, rowLength, cutBottomY, 2.5, axisZ,
  );

  const purlinPlane = buildFacadePurlinPlane(
    origin, axisX, rowLength, cutBottomY,
  );
  const purlinPlaneReliable = Boolean(
    purlinPlane
    && purlinPlane.samples >= 6
    && Number.isFinite(purlinPlane.rms)
    && purlinPlane.rms <= 0.05,
  );

  let cutProfile = null;
  let cutPlane = purlinPlaneReliable ? purlinPlane : null;

  if (!cutPlane) {
    const gableProfile = buildFacadePurlinGableProfile(
      origin, axisX, rowLength, cutBottomY, axisZ,
    );
    if (gableProfile) {
      cutProfile = gableProfile;
    } else {
    const purlinTopProfile = buildFacadePurlinBboxProfile(
      origin, axisX, rowLength, cutBottomY, axisZ, 0.35, false,
    );
    if (purlinTopProfile?.length >= 2) {
      const rawMax = Math.max(...purlinTopProfile.map((point) => point.y));
      const sharpened = sharpenFacadePurlinProfile(purlinTopProfile) || purlinTopProfile;
      cutProfile = sharpened.map((point) => ({
        t: point.t,
        y: Math.min(point.y, rawMax),
      }));
    } else {
      const roofRayProfile = buildFacadeRoofRayProfile(
        origin, axisX, rowLength, cutBottomY, axisZ,
      );
      const roofProfileRaw = roofRayProfile || buildFacadePurlinProfile(
        origin, axisX, rowLength, cutBottomY, 2.5, null, axisZ,
      );
      const roofProfile = sharpenFacadePurlinProfile(roofProfileRaw);
      const roofInRow = (roofProfile || [])
        .filter((point) => point.t >= -0.25 && point.t <= rowLength + 0.25);
      const roofBase = roofInRow.length >= 2 ? roofInRow : (roofProfile || []);

      if (roofBase.length >= 2) {
        const roofLine = fitFacadeProfileLine(roofBase);
        const roofVariation = roofLine ? Math.abs(roofLine.slope) * rowLength : 0;
        const roofIsGable = roofProfile?.length === 3
          && roofProfile[1].y > Math.max(roofProfile[0].y, roofProfile[2].y) + 0.2;

        if (roofIsGable) {
          cutProfile = roofProfile;
        } else if (roofVariation > 0.03) {
          cutProfile = roofBase;
        } else {
          const values = roofBase.map((point) => point.y).sort((a, b) => a - b);
          cutPlane = { flatY: values[Math.floor(values.length * 0.85)] };
        }
      } else if (wallProfile?.length >= 2) {
        const wallLine = fitFacadeProfileLine(wallProfile);
        const wallVariation = wallLine ? Math.abs(wallLine.slope) * rowLength : 0;
        if (wallVariation > 0.03) {
          cutProfile = wallProfile;
        } else {
          const values = wallProfile.map((point) => point.y).sort((a, b) => a - b);
          cutPlane = { flatY: values[Math.floor(values.length * 0.85)] };
        }
      } else if (roofProfile?.length) {
        cutProfile = roofProfile;
      }

      if (!cutPlane && !cutProfile) {
        if (Number.isFinite(state.facadePurlinTopY)) {
          cutPlane = { flatY: state.facadePurlinTopY };
        } else {
          cutProfile = [
            { t: 0, y: bounds.max.y },
            { t: rowLength, y: bounds.max.y },
          ];
        }
      }
    }
    }
  }

  const purlinContext = {
    origin: origin.clone(),
    axisX: axisX.clone(),
    plane: cutPlane,
    profile: cutPlane
      ? null
      : (trimFacadeProfileToRange(cutProfile, rowLength) || cutProfile),
  };

  if (manualHeight !== null) {
    const startY = facadeBottomAt(bottomProfile, 0, rowBottomY);
    const endY = facadeBottomAt(bottomProfile, rowLength, rowBottomY);
    purlinContext.plane = null;
    purlinContext.profile = [
      { t: 0, y: startY + manualHeight },
      { t: rowLength, y: endY + manualHeight },
    ];
  }

  const useTopClip = Boolean(!purlinContext.plane && purlinContext.profile?.length);
  const topClipHeight = 100;
  const rowMaterial = info?.material
    ? info.material.clone()
    : (state.facadeMaterial
      ? state.facadeMaterial.clone()
      : createFacadeMaterial({ color: params.color || state.facadeColor }));
  rowMaterial.color.set(params.color || state.facadeColor);
  group.userData.rowMaterial = rowMaterial;

  const skipped = new Set(Array.isArray(params.skip) ? params.skip : []);
  let lastVisibleIndex = -1;
  for (let index = params.count - 1; index >= 0; index -= 1) {
    if (!skipped.has(index)) {
      lastVisibleIndex = index;
      break;
    }
  }

  for (let index = 0; index < params.count; index++) {
    if (skipped.has(index)) continue;
    const leftOffset = index * params.effectiveWidth;
    const remaining = rowLength - leftOffset;
    if (remaining <= 0.015) continue;

    const clipped = remaining < params.width - 0.001 && index === lastVisibleIndex;
    const visibleWidth = clipped
      ? Math.max(0, Math.min(params.width, remaining))
      : params.width;
    const visibleStartT = leftOffset;
    const visibleEndT = leftOffset + visibleWidth;

    const sheetContext = purlinContext;
    const columnLeftPoint = new THREE.Vector3(
      origin.x + axisX.x * visibleStartT,
      rowBottomY,
      origin.z + axisX.z * visibleStartT,
    );
    const columnRightPoint = new THREE.Vector3(
      origin.x + axisX.x * visibleEndT,
      rowBottomY,
      origin.z + axisX.z * visibleEndT,
    );
    const columnTopLeft = facadeTopAt(
      columnLeftPoint.x, columnLeftPoint.z, rowBottomY, axisZ, bounds, sheetContext,
    );
    const columnTopRight = facadeTopAt(
      columnRightPoint.x, columnRightPoint.z, rowBottomY, axisZ, bounds, sheetContext,
    );
    if (columnTopLeft === null || columnTopRight === null) continue;

    const segments = facadeBottomSegments(bottomProfile, visibleStartT, visibleEndT, rowBottomY);

    for (const segment of segments) {
      const segmentWidth = segment.end - segment.start;
      if (segmentWidth <= 0.015) continue;

      const segmentLeftPoint = new THREE.Vector3(
        origin.x + axisX.x * segment.start,
        rowBottomY,
        origin.z + axisX.z * segment.start,
      );
      const segmentRightPoint = new THREE.Vector3(
        origin.x + axisX.x * segment.end,
        rowBottomY,
        origin.z + axisX.z * segment.end,
      );
      const topLeft = facadeTopAt(
        segmentLeftPoint.x, segmentLeftPoint.z, rowBottomY, axisZ, bounds, sheetContext,
      );
      const topRight = facadeTopAt(
        segmentRightPoint.x, segmentRightPoint.z, rowBottomY, axisZ, bounds, sheetContext,
      );
      if (topLeft === null || topRight === null) continue;

      const topPlanes = useTopClip
        ? buildFacadeTopClipPlanes(
          sheetContext.profile, segment.start, segment.end, origin, axisX, axisY,
        )
        : [];
      const tallCut = topPlanes.length > 0;

      const geometry = base.clone();
      const position = geometry.attributes.position;

      for (let vertex = 0; vertex < position.count; vertex++) {
        const x = THREE.MathUtils.clamp(position.getX(vertex) / baseWidth, 0, 1);
        const y = THREE.MathUtils.clamp(position.getY(vertex) / baseHeight, 0, 1);
        if (tallCut) {
          position.setY(vertex, y * topClipHeight);
          continue;
        }
        const t = THREE.MathUtils.clamp(leftOffset + x * params.width, 0, rowLength);
        const purlinTop = facadePurlinTopForT(sheetContext, t);
        const topY = purlinTop !== null
          ? purlinTop
          : columnTopLeft + (columnTopRight - columnTopLeft)
            * ((t - visibleStartT) / Math.max(visibleEndT - visibleStartT, 1e-6));
        position.setY(vertex, y * Math.max(0.08, topY - rowBottomY));
      }

      position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();

      let sheetGeometry = geometry;
      if (sheetCutouts.length) {
        sheetGeometry = facadeApplyOpeningCutsToGeometry(geometry, sheetCutouts, {
          offsetX: leftOffset,
          yScale: 1,
        });
        if (sheetGeometry !== geometry) geometry.dispose();
        if (!sheetGeometry.attributes?.position?.count) {
          sheetGeometry.dispose();
          continue;
        }
      }

      let visibleTop = -Infinity;
      let highLocalX = 0;

      const considerTopAt = (localX) => {
        const t = segment.start + localX;
        const purlinTop = facadePurlinTopForT(sheetContext, t);
        const top = purlinTop !== null
          ? purlinTop
          : topLeft + (topRight - topLeft) * (localX / Math.max(segmentWidth, 1e-6));
        if (top > visibleTop) {
          visibleTop = top;
          highLocalX = localX;
        }
      };

      considerTopAt(0);
      considerTopAt(segmentWidth);
      if (sheetContext?.profile?.length) {
        for (const point of sheetContext.profile) {
          if (point.t > segment.start && point.t < segment.end) {
            considerTopAt(point.t - segment.start);
          }
        }
      }

      const clippingPlanes = [];
      if (clipped) {
        clippingPlanes.push(new THREE.Plane().setFromNormalAndCoplanarPoint(
          axisX.clone().negate(),
          origin.clone().addScaledVector(axisX, rowLength),
        ));
      }
      if (segment.start > visibleStartT + 1e-6) {
        clippingPlanes.push(new THREE.Plane().setFromNormalAndCoplanarPoint(
          axisX.clone(),
          origin.clone().addScaledVector(axisX, segment.start),
        ));
      }
      if (segment.end < visibleEndT - 1e-6) {
        clippingPlanes.push(new THREE.Plane().setFromNormalAndCoplanarPoint(
          axisX.clone().negate(),
          origin.clone().addScaledVector(axisX, segment.end),
        ));
      }
      const bottomAboveRow = Math.max(
        Math.abs(segment.yStart - rowBottomY),
        Math.abs(segment.yEnd - rowBottomY),
      );
      if (bottomAboveRow > 0.001) {
        clippingPlanes.push(buildFacadeBottomClipPlane(
          origin, axisX, axisY, segment.start, segment.end, segment.yStart, segment.yEnd,
        ));
      }
      if (topPlanes.length) clippingPlanes.push(...topPlanes);
      if (wallCutPlanes.length) clippingPlanes.push(...wallCutPlanes);

      let material = rowMaterial;
      let ownsMaterial = false;
      if (clippingPlanes.length) {
        material = rowMaterial.clone();
        material.clippingPlanes = clippingPlanes;
        material.clipShadows = true;
        ownsMaterial = true;
      }

      const sheetBottom = Math.min(segment.yStart, segment.yEnd);
      const sheetData = {
        mesh: null,
        index,
        length: Math.max(0, visibleTop - sheetBottom),
        bottomY: sheetBottom,
        topLeft,
        topRight,
        visibleTop,
        highLocalX,
        visibleWidth: segmentWidth,
        origin: origin.clone(),
        axisX: axisX.clone(),
        leftOffset: segment.start,
        width: params.width,
      };

      const mesh = new THREE.Mesh(sheetGeometry, material);
      mesh.position.copy(origin).addScaledVector(axisX, leftOffset);
      mesh.quaternion.setFromRotationMatrix(basis);
      mesh.userData.ownsFacadeMaterial = ownsMaterial;
      sheetData.mesh = mesh;
      mesh.userData.facadeSheet = sheetData;
      group.add(mesh);

      if (tallCut) {
        mesh.raycast = () => {};

        const proxyGeometry = base.clone();
        const proxyPosition = proxyGeometry.attributes.position;
        for (let vertex = 0; vertex < proxyPosition.count; vertex++) {
          const x = THREE.MathUtils.clamp(proxyPosition.getX(vertex) / baseWidth, 0, 1);
          const y = THREE.MathUtils.clamp(proxyPosition.getY(vertex) / baseHeight, 0, 1);
          const t = THREE.MathUtils.clamp(leftOffset + x * params.width, 0, rowLength);
          const purlinTop = facadePurlinTopForT(sheetContext, t);
          const topY = purlinTop !== null
            ? purlinTop
            : columnTopLeft + (columnTopRight - columnTopLeft)
              * ((t - visibleStartT) / Math.max(visibleEndT - visibleStartT, 1e-6));
          proxyPosition.setY(vertex, y * Math.max(0.08, topY - rowBottomY));
        }
        proxyPosition.needsUpdate = true;
        proxyGeometry.computeVertexNormals();
        proxyGeometry.computeBoundingBox();
        proxyGeometry.computeBoundingSphere();

        let proxyFinalGeometry = proxyGeometry;
        if (sheetCutouts.length) {
          proxyFinalGeometry = facadeApplyOpeningCutsToGeometry(proxyGeometry, sheetCutouts, {
            offsetX: leftOffset,
            yScale: 1,
          });
          if (proxyFinalGeometry !== proxyGeometry) proxyGeometry.dispose();
        }

        if (proxyFinalGeometry.attributes?.position?.count) {
          const proxyMaterial = clippingPlanes.length ? facadePickMaterial.clone() : facadePickMaterial;
          if (clippingPlanes.length) {
            proxyMaterial.clippingPlanes = clippingPlanes;
            proxyMaterial.clipShadows = true;
          }

          const proxy = new THREE.Mesh(proxyFinalGeometry, proxyMaterial);
          proxy.position.copy(mesh.position);
          proxy.quaternion.copy(mesh.quaternion);
          proxy.userData.facadeSheet = sheetData;
          proxy.userData.facadeProxy = true;
          proxy.userData.ownsFacadeMaterial = clippingPlanes.length > 0;
          group.add(proxy);
        } else {
          proxyFinalGeometry.dispose();
        }
      }
    }
  }

  if (!group.children.length) {
    group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.userData?.ownsFacadeMaterial) object.material?.dispose?.();
    });
    group.userData.rowMaterial?.dispose?.();
    return null;
  }

  facadeGroup.add(group);
  return group;
}

/**
 * Lays 4.5 m base profiles along the curb, flush to the wood. Neighbouring
 * pieces overlap by 210 mm and the last piece is cut at the run end.
 */
function buildFacadeBase(params) {
  const info = state.facadeGeometries?.[params.elementId] || null;
  const base = info?.geometry || state.facadeGeometry;
  if (!base) return null;

  const origin = new THREE.Vector3().fromArray(params.origin);
  const axisX = new THREE.Vector3().fromArray(params.axisX).normalize();
  const axisY = new THREE.Vector3().fromArray(params.axisY).normalize();
  const axisZ = new THREE.Vector3().fromArray(params.axisZ).normalize();
  const pieceLength = Number(params.width) || info?.base?.width || state.facadeBase?.width || 4.5;
  const pieceHeight = Number(params.height) || info?.base?.height || state.facadeBase?.height || 0.135;
  const seatOffset = Number.isFinite(Number(params.seatOffset))
    ? Number(params.seatOffset)
    : (Number(info?.base?.seatOffset) || 0);
  const configuredOverlap = Number.isFinite(Number(params.overlap))
    ? Number(params.overlap)
    : (Number(info?.overlap) || 0.21);
  const overlap = THREE.MathUtils.clamp(configuredOverlap, 0, pieceLength * 0.5);
  const step = Math.max(0.05, pieceLength - overlap);
  const rowLength = Number.isFinite(params.length) ? params.length : 0;
  if (rowLength < 0.05) return null;

  let bottomProfile = Array.isArray(params.bottomProfile) && params.bottomProfile.length >= 2
    ? params.bottomProfile
    : null;
  if (!bottomProfile) {
    bottomProfile = buildFacadeBottomProfile(origin, axisX, rowLength, params.offset || 0);
    if (bottomProfile?.length) params.bottomProfile = bottomProfile;
  }
  const curbBottomY = bottomProfile?.length
    ? Math.min(...bottomProfile.map((point) => point.y))
    : (Number.isFinite(Number(params.curbBottomY))
      ? Number(params.curbBottomY)
      : (Number.isFinite(Number(params.bottomY)) ? Number(params.bottomY) - seatOffset : 0));
  params.curbBottomY = curbBottomY;
  params.bottomY = curbBottomY + seatOffset;
  const segments = facadeBottomSegments(bottomProfile, 0, rowLength, curbBottomY);
  if (!segments.length) return null;

  const material = info?.material
    ? info.material.clone()
    : (state.facadeMaterial
      ? state.facadeMaterial.clone()
      : createFacadeMaterial({ color: params.color || state.facadeColor }));
  material.color.set(params.color || state.facadeColor);
  const rowCutPlanes = facadeWallCutPlanes(params);

  const group = new THREE.Group();
  group.name = 'Facade base';
  group.userData.rowMaterial = material;
  const basis = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);
  let pieceIndex = 0;

  for (const segment of segments) {
    let cursor = segment.start;
    const segmentSpan = Math.max(segment.end - segment.start, 1e-6);
    const levelAt = (t) => segment.yStart
      + (segment.yEnd - segment.yStart)
        * THREE.MathUtils.clamp((t - segment.start) / segmentSpan, 0, 1);
    while (cursor + 0.05 < segment.end) {
      const visible = Math.min(pieceLength, segment.end - cursor);
      if (visible < 0.05) break;

      const baseY = levelAt(cursor) + seatOffset;
      const endY = levelAt(cursor + visible) + seatOffset;
      const rise = endY - baseY;

      // The profile is a straight extrusion, so its end can be cut by moving
      // the outer ring of vertices. Rotating 180 degrees keeps the winding and
      // puts the mounting face on local Z=0, flush with the wood.
      const geometry = base.clone();
      geometry.rotateY(Math.PI);
      geometry.computeBoundingBox();
      geometry.translate(
        -geometry.boundingBox.min.x,
        0,
        -geometry.boundingBox.min.z,
      );

      const position = geometry.attributes.position;
      for (let vertex = 0; vertex < position.count; vertex += 1) {
        position.setX(vertex, Math.min(position.getX(vertex), visible));
      }
      if (Math.abs(rise) > 1e-6) {
        for (let vertex = 0; vertex < position.count; vertex += 1) {
          const share = position.getX(vertex) / visible;
          position.setY(vertex, position.getY(vertex) + rise * share);
        }
        geometry.computeVertexNormals();
      }
      position.needsUpdate = true;
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.copy(origin).addScaledVector(axisX, cursor);
      mesh.position.y = baseY;
      mesh.quaternion.setFromRotationMatrix(basis);
      if (rowCutPlanes.length) {
        const cutMaterial = material.clone();
        cutMaterial.clippingPlanes = rowCutPlanes;
        cutMaterial.clipShadows = true;
        mesh.material = cutMaterial;
        mesh.userData.ownsFacadeMaterial = true;
      }

      const sheetData = {
        mesh: null,
        index: pieceIndex,
        length: visible,
        bottomY: Math.min(baseY, endY),
        origin: origin.clone(),
        axisX: axisX.clone(),
        leftOffset: cursor,
        width: visible,
        visibleWidth: visible,
        visibleTop: baseY + pieceHeight + Math.max(0, rise),
        topLeft: baseY + pieceHeight,
        topRight: endY + pieceHeight,
      };
      mesh.userData.facadeSheet = sheetData;
      sheetData.mesh = mesh;
      group.add(mesh);
      pieceIndex += 1;
      cursor += step;
    }
  }

  if (!group.children.length) {
    group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
    });
    group.userData.rowMaterial?.dispose?.();
    return null;
  }

  facadeGroup.add(group);
  return group;
}

let facadeBaseHandles = null;

/**
 * Covers the front face of a 440x120 Blende with BSH4 panels. The row height
 * comes from the board, columns step by the sheet's effective width, and the
 * last sheet is clipped at the run end.
 */
function buildFacadeBlende(params) {
  const info = state.facadeGeometries?.[params.elementId] || null;
  const base = info?.geometry || state.facadeGeometry;
  if (!base) return null;

  const origin = new THREE.Vector3().fromArray(params.origin);
  const axisX = new THREE.Vector3().fromArray(params.axisX).normalize();
  const axisY = new THREE.Vector3().fromArray(params.axisY).normalize();
  const axisZ = new THREE.Vector3().fromArray(params.axisZ).normalize();
  const basis = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);

  const rowLength = Number(params.length) || 0;
  const panelWidth = Number(params.width) || info?.base?.width || 1.1293;
  const panelHeight = Number(params.height) || info?.base?.height || 1;
  const rowHeight = Number(params.rowHeight) || panelHeight;
  const effectiveWidth = Number(params.effectiveWidth) || panelWidth;
  if (rowLength < 0.05 || rowHeight < 0.001) return null;

  const count = Math.max(1, Math.min(200, Number.isInteger(params.count)
    ? params.count
    : Math.ceil((rowLength - panelWidth) / Math.max(effectiveWidth, 1e-6)) + 1));
  const yScale = rowHeight / Math.max(panelHeight, 1e-6);

  const material = info?.material
    ? info.material.clone()
    : (state.facadeMaterial
      ? state.facadeMaterial.clone()
      : createFacadeMaterial({ color: params.color || state.facadeColor }));
  material.color.set(params.color || state.facadeColor);

  const group = new THREE.Group();
  group.name = 'Facade blende';
  group.userData.rowMaterial = material;

  const skipped = new Set(Array.isArray(params.skip) ? params.skip : []);
  const rowCutPlanes = facadeWallCutPlanes(params);
  for (let index = 0; index < count; index += 1) {
    if (skipped.has(index)) continue;
    const leftOffset = index * effectiveWidth;
    const remaining = rowLength - leftOffset;
    if (remaining <= 0.015) continue;

    const clipped = remaining < panelWidth - 0.001;
    const visibleWidth = clipped ? Math.min(panelWidth, remaining) : panelWidth;

    const geometry = base.clone();
    geometry.scale(1, yScale, 1);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const clippingPlanes = [];
    if (clipped) {
      clippingPlanes.push(new THREE.Plane().setFromNormalAndCoplanarPoint(
        axisX.clone().negate(),
        origin.clone().addScaledVector(axisX, rowLength),
      ));
    }
    if (rowCutPlanes.length) clippingPlanes.push(...rowCutPlanes);

    let sheetMaterial = material;
    let ownsMaterial = false;
    if (clippingPlanes.length) {
      sheetMaterial = material.clone();
      sheetMaterial.clippingPlanes = clippingPlanes;
      sheetMaterial.clipShadows = true;
      ownsMaterial = true;
    }

    const mesh = new THREE.Mesh(geometry, sheetMaterial);
    mesh.position.copy(origin).addScaledVector(axisX, leftOffset);
    mesh.quaternion.setFromRotationMatrix(basis);
    mesh.userData.ownsFacadeMaterial = ownsMaterial;

    const sheetData = {
      mesh: null,
      index,
      length: visibleWidth,
      bottomY: origin.y,
      visibleTop: origin.y + rowHeight,
      topLeft: origin.y + rowHeight,
      topRight: origin.y + rowHeight,
      visibleWidth,
      origin: origin.clone(),
      axisX: axisX.clone(),
      leftOffset,
      width: panelWidth,
    };
    mesh.userData.facadeSheet = sheetData;
    sheetData.mesh = mesh;
    group.add(mesh);
  }

  if (!group.children.length) {
    group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.userData?.ownsFacadeMaterial) object.material?.dispose?.();
    });
    group.userData.rowMaterial?.dispose?.();
    return null;
  }

  facadeGroup.add(group);
  return group;
}

function buildFacadeGates(params) {
  const elementId = params.elementId || 'gates';
  const info = state.facadeGeometries?.[elementId] || state.facadeGeometries?.gates || null;
  const base = info?.geometry;
  if (!base || !info?.base) return null;

  const origin = new THREE.Vector3().fromArray(params.origin || [0, 0, 0]);
  const axisX = new THREE.Vector3().fromArray(params.axisX || [1, 0, 0]);
  const axisY = new THREE.Vector3().fromArray(params.axisY || [0, 1, 0]);
  const axisZ = new THREE.Vector3().fromArray(params.axisZ || [0, 0, 1]);
  if (!axisX.lengthSq() || !axisY.lengthSq() || !axisZ.lengthSq()) return null;
  axisX.normalize();
  axisY.normalize();
  axisZ.normalize();
  const basis = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);

  const baseWidth = info.base.width || 2.9;
  const baseHeight = info.base.height || 3.4;
  const targetWidth = Number(params.length) || Number(params.width) || baseWidth;
  const targetHeight = Number(params.rowHeight) || Number(params.height) || baseHeight;
  if (!(targetWidth > 0.05) || !(targetHeight > 0.05)) return null;

  const geometry = base.clone();
  geometry.scale(targetWidth / baseWidth, targetHeight / baseHeight, 1);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const colors = facadeGateRowColors({ params });
  const definitions = Array.isArray(info.materials) && info.materials.length
    ? info.materials
    : facadeGateMaterialDefinitions(elementId);
  const element = (state.facadeElements || []).find((item) => item.id === elementId)
    || { name: 'Ворота', roughness: 0.45 };
  const roughness = facadeMetalRoughness(element);
  const definitionById = new Map();
  for (const definition of definitions) {
    if (definition?.id) definitionById.set(definition.id, definition);
    if (definition?.name) definitionById.set(definition.name, definition);
  }
  const materialNames = Array.isArray(info.materialNames) && info.materialNames.length
    ? info.materialNames
    : definitions.map((definition, index) => definition.id || definition.name || `Material ${index + 1}`);
  const materials = materialNames.map((name, index) => {
    const definition = definitionById.get(name) || definitions[index] || { id: name, name };
    const materialId = definition.id || definition.name || name;
    const color = colors[materialId]
      || colors[name]
      || definition.color
      || params.color
      || state.facadeColor
      || '#c7d0da';
    const textureKey = definition.id || definition.name || name;
    const texture = definition.texture
      ? (info.textures?.[textureKey] || info.textures?.[name] || info.textures?.__default__ || null)
      : null;
    const material = createFacadeMaterial({
      name: `${element.name || 'Gates'} · ${name}`,
      color: new THREE.Color(color),
      map: texture || null,
      roughness,
      side: THREE.DoubleSide,
    });
    if (texture) material.needsUpdate = true;
    material.userData.facadeGateMaterial = materialId;
    return material;
  });

  const group = new THREE.Group();
  group.name = 'Facade gates';
  group.userData.gateMaterials = materials;
  const mesh = new THREE.Mesh(geometry, materials);
  mesh.position.copy(origin);
  mesh.quaternion.setFromRotationMatrix(basis);
  mesh.userData.ownsFacadeMaterial = true;
  const sheetData = {
    mesh: null,
    index: 0,
    length: targetWidth,
    bottomY: origin.y,
    visibleTop: origin.y + targetHeight,
    topLeft: origin.y + targetHeight,
    topRight: origin.y + targetHeight,
    visibleWidth: targetWidth,
    origin: origin.clone(),
    axisX: axisX.clone(),
    leftOffset: 0,
    width: targetWidth,
  };
  mesh.userData.facadeSheet = sheetData;
  sheetData.mesh = mesh;
  group.add(mesh);
  facadeGroup.add(group);
  return group;
}

/**
 * Caps the top edge of a board with BSH3. The geometry is anchored at the
 * profile top (local Y=0), so the mesh sits on the board top and hangs down.
 */
function buildFacadeCap(params) {
  const info = state.facadeGeometries?.[params.elementId] || null;
  const base = info?.geometry || state.facadeGeometry;
  if (!base) return null;

  const origin = new THREE.Vector3().fromArray(params.origin);
  const axisX = new THREE.Vector3().fromArray(params.axisX).normalize();
  const axisY = new THREE.Vector3().fromArray(params.axisY).normalize();
  const axisZ = new THREE.Vector3().fromArray(params.axisZ).normalize();
  const basis = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);

  const rowLength = Number(params.length) || 0;
  const panelWidth = Number(params.width) || info?.base?.width || 3.55;
  const panelHeight = Number(params.height) || info?.base?.height || 0.13;
  const rowHeight = Number(params.rowHeight) || panelHeight;
  const effectiveWidth = Number(params.effectiveWidth) || panelWidth;
  if (rowLength < 0.05 || rowHeight < 0.001) return null;

  const stretched = params.stretch === true;
  const count = stretched
    ? 1
    : Math.max(1, Math.min(200, Number.isInteger(params.count)
      ? params.count
      : Math.ceil((rowLength - panelWidth) / Math.max(effectiveWidth, 1e-6)) + 1));
  const yScale = rowHeight / Math.max(panelHeight, 1e-6);
  const basePanelWidth = Number(info?.base?.width) || panelWidth;
  const xScale = stretched
    ? rowLength / Math.max(panelWidth, 1e-6)
    : panelWidth / Math.max(basePanelWidth, 1e-6);

  const material = info?.material
    ? info.material.clone()
    : (state.facadeMaterial
      ? state.facadeMaterial.clone()
      : createFacadeMaterial({ color: params.color || state.facadeColor }));
  material.color.set(params.color || state.facadeColor);
  const rowCutPlanes = facadeWallCutPlanes(params);

  const group = new THREE.Group();
  group.name = 'Facade cap';
  group.userData.rowMaterial = material;

  const skipped = new Set(Array.isArray(params.skip) ? params.skip : []);
  const minimumRemaining = params.detail === true ? 0.005 : 0.015;
  for (let index = 0; index < count; index += 1) {
    if (skipped.has(index)) continue;
    const leftOffset = index * effectiveWidth;
    const remaining = rowLength - leftOffset;
    if (remaining <= minimumRemaining) continue;

    const clipped = !stretched && remaining < panelWidth - 0.001;
    const visibleWidth = stretched
      ? rowLength
      : (clipped ? Math.min(panelWidth, remaining) : panelWidth);

    const geometry = base.clone();
    geometry.scale(xScale, yScale, 1);
    const bendPos = Number(params.capBendPos) || 0;
    const bendNeg = Number(params.capBendNeg) || 0;
    if (bendPos || bendNeg) {
      // Bending each wing around the ridge line changes its pitch without
      // stretching the profile (a scale would blow the faces up). A flipped
      // row swaps the world sides of the two wings, so swap their bends too.
      const flip = params.flipCap === true;
      const anglePos = flip ? -bendNeg : bendPos;
      const angleNeg = flip ? -bendPos : bendNeg;
      const position = geometry.attributes?.position;
      if (position) {
        for (let vertex = 0; vertex < position.count; vertex += 1) {
          const z = position.getZ(vertex);
          if (Math.abs(z) < 1e-9) continue;
          const angle = z > 0 ? anglePos : angleNeg;
          if (!angle) continue;
          const y = position.getY(vertex);
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          position.setY(vertex, y * cos - z * sin);
          position.setZ(vertex, y * sin + z * cos);
        }
        position.needsUpdate = true;
        geometry.computeVertexNormals();
      }
    }
    if (Number.isFinite(Number(params.cornerBendAngle))
      && Math.abs(Number(params.cornerBendAngle)) > 1e-6) {
      bendFacadeCornerGeometry(geometry, Number(params.cornerBendAngle));
    }
    if (params.swapLegs === true) {
      // Swap the 10 mm and 30 mm legs in place: the short edge becomes 30 mm
      // and the long edge becomes 10 mm. The web, the overhang and the whole
      // profile stay exactly where they were.
      geometry.computeBoundingBox();
      const bounds = geometry.boundingBox;
      const depth = bounds.max.z - bounds.min.z;
      const shortEdge = bounds.min.y + 0.002;
      const longEdge = bounds.max.y - 0.002;
      const shortBottom = bounds.min.z + depth * (2 / 3);
      const legLimit = bounds.min.z + depth * 0.9;
      const position = geometry.attributes?.position;
      if (position) {
        for (let vertex = 0; vertex < position.count; vertex += 1) {
          const y = position.getY(vertex);
          const z = position.getZ(vertex);
          if (z >= legLimit) continue;
          if (y <= shortEdge) position.setZ(vertex, bounds.min.z);
          else if (y >= longEdge) position.setZ(vertex, shortBottom);
        }
        position.needsUpdate = true;
        geometry.computeVertexNormals();
      }
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const clippingPlanes = [];
    if (clipped) {
      clippingPlanes.push(new THREE.Plane().setFromNormalAndCoplanarPoint(
        axisX.clone().negate(),
        origin.clone().addScaledVector(axisX, rowLength),
      ));
    }
    if (rowCutPlanes.length) clippingPlanes.push(...rowCutPlanes);

    let sheetMaterial = material;
    let ownsMaterial = false;
    if (clippingPlanes.length) {
      sheetMaterial = material.clone();
      sheetMaterial.clippingPlanes = clippingPlanes;
      sheetMaterial.clipShadows = true;
      ownsMaterial = true;
    }

    const mesh = new THREE.Mesh(geometry, sheetMaterial);
    mesh.position.copy(origin).addScaledVector(axisX, leftOffset);
    mesh.quaternion.setFromRotationMatrix(basis);
    if (params.flipCap === true) {
      // A half turn around the local up axis points the profile to the other
      // side of the board; the profile is symmetric along its run.
      mesh.quaternion.multiply(
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI),
      );
    }
    mesh.userData.ownsFacadeMaterial = ownsMaterial;

    const sheetData = {
      mesh: null,
      index,
      length: visibleWidth,
      bottomY: origin.y - rowHeight,
      visibleTop: origin.y,
      topLeft: origin.y,
      topRight: origin.y,
      visibleWidth,
      origin: origin.clone(),
      axisX: axisX.clone(),
      leftOffset,
      width: stretched ? rowLength : panelWidth,
    };
    mesh.userData.facadeSheet = sheetData;
    sheetData.mesh = mesh;
    group.add(mesh);
  }

  if (!group.children.length) {
    group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.userData?.ownsFacadeMaterial) object.material?.dispose?.();
    });
    group.userData.rowMaterial?.dispose?.();
    return null;
  }

  facadeGroup.add(group);
  return group;
}

function ensureFacadeBaseHandles() {
  if (facadeBaseHandles) return facadeBaseHandles;
  const makeArrow = () => {
    const arrow = createFacadeHandleArrow();
    facadeBaseHandleGroup.add(arrow);
    return arrow;
  };
  facadeBaseHandles = { start: makeArrow(), end: makeArrow() };
  return facadeBaseHandles;
}

function updateFacadeBaseHandle(rowIndex = state.facadeBaseHandleRow) {
  const handles = ensureFacadeBaseHandles();
  if (state.facadeEditMode !== 'resize' || state.facadeCutMode) {
    facadeBaseHandleGroup.visible = false;
    state.facadeBaseHoverSide = null;
    return false;
  }
  const index = Number.isInteger(rowIndex) ? rowIndex : -1;
  const row = state.facadeRows[index];
  if (!row || !facadeRowHasVisibleSheet(row) || row.params?.kind !== 'base') {
    facadeBaseHandleGroup.visible = false;
    state.facadeBaseHandleRow = null;
    state.facadeBaseHoverSide = null;
    return false;
  }

  const pieces = row.group.children
    .filter((child) => child.userData.facadeSheet && !child.userData.facadeProxy)
    .sort((a, b) => a.userData.facadeSheet.leftOffset - b.userData.facadeSheet.leftOffset);
  if (!pieces.length) {
    facadeBaseHandleGroup.visible = false;
    state.facadeBaseHandleRow = null;
    state.facadeBaseHoverSide = null;
    return false;
  }

  const first = pieces[0].userData.facadeSheet;
  const last = pieces[pieces.length - 1].userData.facadeSheet;
  const origin = new THREE.Vector3().fromArray(row.params.origin);
  const axisX = new THREE.Vector3().fromArray(row.params.axisX).normalize();
  const axisZ = new THREE.Vector3().fromArray(row.params.axisZ).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const arrowHalf = 0.12;

  handles.start.position.copy(origin)
    .addScaledVector(axisX, -arrowHalf)
    .addScaledVector(axisZ, 0.02);
  handles.start.position.y = first.bottomY + 0.07;
  handles.start.quaternion.setFromUnitVectors(up, axisX.clone().negate());

  handles.end.position.copy(origin)
    .addScaledVector(axisX, last.leftOffset + last.length + arrowHalf)
    .addScaledVector(axisZ, 0.02);
  handles.end.position.y = last.bottomY + 0.07;
  handles.end.quaternion.setFromUnitVectors(up, axisX);

  applyFacadeRowRotationToObject(row, handles.start);
  applyFacadeRowRotationToObject(row, handles.end);
  handles.start.userData.facadeBaseHandle = { rowIndex: index, side: 'start' };
  handles.end.userData.facadeBaseHandle = { rowIndex: index, side: 'end' };
  if (state.facadeBaseHandleRow !== index) state.facadeBaseHoverSide = null;
  state.facadeBaseHandleRow = index;
  facadeBaseHandleGroup.visible = true;
  return true;
}

function hideFacadeBaseHandles() {
  facadeBaseHandleGroup.visible = false;
  state.facadeBaseHandleRow = null;
  state.facadeBaseHoverSide = null;
}

function pickFacadeBaseHandle(clientX, clientY) {
  if (!facadeBaseHandleGroup.visible || !facadeBaseHandles) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x >= -1 && x <= 1 && y >= -1 && y <= 1) {
    facadeBaseHandleGroup.updateWorldMatrix(true, true);
    facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
    facadeRaycaster.near = 0;
    facadeRaycaster.far = 1e6;
    const hits = facadeRaycaster.intersectObjects(
      [facadeBaseHandles.start, facadeBaseHandles.end],
      true,
    );
    for (const hit of hits) {
      let node = hit.object;
      while (node && node.parent !== facadeBaseHandleGroup) node = node.parent;
      const data = node?.userData?.facadeBaseHandle;
      if (data && typeof data === 'object') return { side: data.side, distance: 0 };
    }
  }

  let best = null;
  for (const side of ['start', 'end']) {
    const handle = facadeBaseHandles[side];
    const point = handle.position.clone().project(camera);
    const screenX = rect.left + (point.x * 0.5 + 0.5) * rect.width;
    const screenY = rect.top + (-point.y * 0.5 + 0.5) * rect.height;
    const distance = Math.hypot(clientX - screenX, clientY - screenY);
    if (distance > 16) continue;
    if (!best || distance < best.distance) best = { side, distance };
  }
  return best;
}

let facadeWallHandles = null;

function ensureFacadeWallHandles() {
  if (facadeWallHandles) return facadeWallHandles;
  const makeArrow = () => {
    const arrow = createFacadeHandleArrow();
    facadeWallHandleGroup.add(arrow);
    return arrow;
  };
  facadeWallHandles = {
    start: makeArrow(),
    end: makeArrow(),
    normal: makeArrow(),
    top: makeArrow(),
    bottom: makeArrow(),
  };
  return facadeWallHandles;
}

function facadeWallRowFrame(row) {
  const params = row?.params;
  if (params?.manualWall !== true) return null;
  const origin = new THREE.Vector3().fromArray(params.origin || []);
  const axisX = new THREE.Vector3().fromArray(params.axisX || []);
  const axisZ = new THREE.Vector3().fromArray(params.axisZ || []);
  const length = Number(params.length);
  const height = Number(params.manualHeight);
  if (axisX.lengthSq() < 1e-8 || axisZ.lengthSq() < 1e-8) return null;
  if (!(length >= 0.5) || !(height >= 0.2)) return null;
  axisX.normalize();
  axisZ.normalize();
  const bottomAt = (t) => facadeBottomAt(
    params.bottomProfile,
    t,
    Number.isFinite(Number(params.bottomY)) ? Number(params.bottomY) : 0,
  );
  return { origin, axisX, axisZ, length, height, bottomAt };
}

function updateFacadeWallHandle(rowIndex = state.facadeWallHandleRow) {
  const handles = ensureFacadeWallHandles();
  if (state.facadeEditMode !== 'resize' || state.facadeCutMode) {
    facadeWallHandleGroup.visible = false;
    state.facadeWallHoverSide = null;
    return false;
  }
  const index = Number.isInteger(rowIndex) ? rowIndex : -1;
  const row = state.facadeRows[index];
  const frame = facadeRowHasVisibleSheet(row) ? facadeWallRowFrame(row) : null;
  if (!frame) {
    facadeWallHandleGroup.visible = false;
    state.facadeWallHandleRow = null;
    state.facadeWallHoverSide = null;
    return false;
  }

  const up = new THREE.Vector3(0, 1, 0);
  const arrowHalf = 0.12;
  const midT = frame.length / 2;
  const midBottom = frame.bottomAt(midT);
  const startY = frame.bottomAt(0) + frame.height / 2;
  const endY = frame.bottomAt(frame.length) + frame.height / 2;
  const midY = midBottom + frame.height / 2;

  handles.start.position.copy(frame.origin)
    .addScaledVector(frame.axisX, -arrowHalf)
    .addScaledVector(frame.axisZ, 0.02);
  handles.start.position.y = startY;
  handles.start.quaternion.setFromUnitVectors(up, frame.axisX.clone().negate());

  handles.end.position.copy(frame.origin)
    .addScaledVector(frame.axisX, frame.length + arrowHalf)
    .addScaledVector(frame.axisZ, 0.02);
  handles.end.position.y = endY;
  handles.end.quaternion.setFromUnitVectors(up, frame.axisX.clone());

  const normalPoint = frame.origin.clone()
    .addScaledVector(frame.axisX, midT)
    .addScaledVector(frame.axisZ, 0.02);
  normalPoint.y = midY;
  handles.normal.position.copy(normalPoint);
  handles.normal.quaternion.setFromUnitVectors(up, frame.axisZ.clone());

  const topPoint = frame.origin.clone().addScaledVector(frame.axisX, midT);
  topPoint.y = midBottom + frame.height + 0.06;
  handles.top.position.copy(topPoint);
  handles.top.quaternion.setFromUnitVectors(up, up.clone());
  const bottomPoint = frame.origin.clone().addScaledVector(frame.axisX, midT);
  bottomPoint.y = midBottom - 0.06;
  handles.bottom.position.copy(bottomPoint);
  handles.bottom.quaternion.setFromUnitVectors(up, up.clone().negate());

  for (const side of ['start', 'end', 'normal', 'top', 'bottom']) {
    applyFacadeRowRotationToObject(row, handles[side]);
    handles[side].userData.facadeWallHandle = { rowIndex: index, side };
  }
  if (state.facadeWallHandleRow !== index) state.facadeWallHoverSide = null;
  state.facadeWallHandleRow = index;
  facadeWallHandleGroup.visible = true;
  return true;
}

function hideFacadeWallHandles() {
  facadeWallHandleGroup.visible = false;
  state.facadeWallHandleRow = null;
  state.facadeWallHoverSide = null;
}

function pickFacadeWallHandle(clientX, clientY) {
  if (!facadeWallHandleGroup.visible || !facadeWallHandles) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x >= -1 && x <= 1 && y >= -1 && y <= 1) {
    facadeWallHandleGroup.updateWorldMatrix(true, true);
    facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
    facadeRaycaster.near = 0;
    facadeRaycaster.far = 1e6;
    const hits = facadeRaycaster.intersectObjects(
      Object.values(facadeWallHandles),
      true,
    );
    for (const hit of hits) {
      let node = hit.object;
      while (node && node.parent !== facadeWallHandleGroup) node = node.parent;
      const data = node?.userData?.facadeWallHandle;
      if (data && typeof data === 'object') return { side: data.side, distance: 0 };
    }
  }

  let best = null;
  for (const side of ['start', 'end', 'normal', 'top', 'bottom']) {
    const handle = facadeWallHandles[side];
    const point = handle.position.clone().project(camera);
    const screenX = rect.left + (point.x * 0.5 + 0.5) * rect.width;
    const screenY = rect.top + (-point.y * 0.5 + 0.5) * rect.height;
    const distance = Math.hypot(clientX - screenX, clientY - screenY);
    if (distance > 16) continue;
    if (!best || distance < best.distance) best = { side, distance };
  }
  return best;
}

function updateFacadeWallHover(clientX, clientY) {
  if (!facadeWallHandleGroup.visible || state.facadeWallDrag) return;
  const hit = pickFacadeWallHandle(clientX, clientY);
  state.facadeWallHoverSide = hit?.side || null;
}

function updateFacadeWallHandleAnimation(delta, time) {
  if (!facadeWallHandleGroup.visible || !facadeWallHandles) return;
  const dragSide = state.facadeWallDrag?.side || null;
  for (const side of ['start', 'end', 'normal', 'top', 'bottom']) {
    const handle = facadeWallHandles[side];
    const fill = handle.userData.fillMaterial;
    if (!fill) continue;
    const hovering = state.facadeWallHoverSide === side;
    const dragging = dragSide === side;
    let targetScale = hovering ? 1.16 : 1;
    if (dragging) targetScale = 1.28 + Math.sin(time * 10) * 0.06;
    const scale = THREE.MathUtils.damp(handle.scale.x, targetScale, 14, delta);
    handle.scale.setScalar(scale);
    const color = dragging
      ? FACADE_HANDLE_ARROW_COLORS.drag
      : hovering
        ? FACADE_HANDLE_ARROW_COLORS.hover
        : FACADE_HANDLE_ARROW_COLORS.idle;
    fill.color.lerp(color, 1 - Math.exp(-14 * delta));
    fill.emissiveIntensity = THREE.MathUtils.damp(
      fill.emissiveIntensity,
      dragging ? 0.9 : hovering ? 0.6 : 0.35,
      14,
      delta,
    );
  }
}

let facadeRoofHandles = null;

function ensureFacadeRoofHandles() {
  if (facadeRoofHandles) return facadeRoofHandles;
  const makeArrow = () => {
    const arrow = createFacadeHandleArrow();
    facadeRoofHandleGroup.add(arrow);
    return arrow;
  };
  facadeRoofHandles = {
    start: makeArrow(),
    end: makeArrow(),
    eave: makeArrow(),
    ridge: makeArrow(),
    normal: makeArrow(),
  };
  return facadeRoofHandles;
}

function facadeRoofRowFrame(row) {
  const params = row?.params;
  if (params?.manualRoof !== true) return null;
  const origin = new THREE.Vector3().fromArray(params.origin || []);
  const axisX = new THREE.Vector3().fromArray(params.axisX || []);
  const axisY = new THREE.Vector3().fromArray(params.axisY || []);
  const axisZ = new THREE.Vector3().fromArray(params.axisZ || []);
  const width = Number(params.width);
  const length = Number(params.length);
  if (axisX.lengthSq() < 1e-8 || axisY.lengthSq() < 1e-8 || axisZ.lengthSq() < 1e-8) {
    return null;
  }
  if (!(width >= 0.25) || !(length >= 0.25)) return null;
  return {
    origin,
    axisX: axisX.normalize(),
    axisY: axisY.normalize(),
    axisZ: axisZ.normalize(),
    width,
    length,
  };
}

function updateFacadeRoofHandle(rowIndex = state.facadeRoofHandleRow) {
  const handles = ensureFacadeRoofHandles();
  if (state.facadeEditMode !== 'resize' || state.facadeCutMode) {
    facadeRoofHandleGroup.visible = false;
    state.facadeRoofHoverSide = null;
    return false;
  }
  const index = Number.isInteger(rowIndex) ? rowIndex : -1;
  const row = state.facadeRows[index];
  const frame = facadeRowHasVisibleSheet(row) ? facadeRoofRowFrame(row) : null;
  if (!frame) {
    facadeRoofHandleGroup.visible = false;
    state.facadeRoofHandleRow = null;
    state.facadeRoofHoverSide = null;
    return false;
  }
  const up = new THREE.Vector3(0, 1, 0);
  const arrowHalf = 0.12;
  const mid = frame.origin.clone()
    .addScaledVector(frame.axisX, frame.width / 2)
    .addScaledVector(frame.axisY, frame.length / 2);

  handles.start.position.copy(frame.origin)
    .addScaledVector(frame.axisX, -arrowHalf);
  handles.start.quaternion.setFromUnitVectors(up, frame.axisX.clone().negate());
  handles.end.position.copy(frame.origin)
    .addScaledVector(frame.axisX, frame.width + arrowHalf);
  handles.end.quaternion.setFromUnitVectors(up, frame.axisX.clone());

  const midEave = frame.origin.clone().addScaledVector(frame.axisX, frame.width / 2);
  handles.eave.position.copy(midEave).addScaledVector(frame.axisY, -arrowHalf);
  handles.eave.quaternion.setFromUnitVectors(up, frame.axisY.clone().negate());
  handles.ridge.position.copy(midEave)
    .addScaledVector(frame.axisY, frame.length + arrowHalf);
  handles.ridge.quaternion.setFromUnitVectors(up, frame.axisY.clone());

  handles.normal.position.copy(mid).addScaledVector(frame.axisZ, 0.02);
  handles.normal.quaternion.setFromUnitVectors(up, frame.axisZ.clone());

  for (const side of ['start', 'end', 'eave', 'ridge', 'normal']) {
    applyFacadeRowRotationToObject(state.facadeRows[index], handles[side]);
    handles[side].userData.facadeRoofHandle = { rowIndex: index, side };
  }
  if (state.facadeRoofHandleRow !== index) state.facadeRoofHoverSide = null;
  state.facadeRoofHandleRow = index;
  facadeRoofHandleGroup.visible = true;
  return true;
}

function hideFacadeRoofHandles() {
  facadeRoofHandleGroup.visible = false;
  state.facadeRoofHandleRow = null;
  state.facadeRoofHoverSide = null;
}

function pickFacadeRoofHandle(clientX, clientY) {
  if (!facadeRoofHandleGroup.visible || !facadeRoofHandles) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  let best = null;
  for (const side of ['start', 'end', 'eave', 'ridge', 'normal']) {
    const handle = facadeRoofHandles[side];
    const point = handle.position.clone().project(camera);
    const screenX = rect.left + (point.x * 0.5 + 0.5) * rect.width;
    const screenY = rect.top + (-point.y * 0.5 + 0.5) * rect.height;
    const distance = Math.hypot(clientX - screenX, clientY - screenY);
    if (distance > 16) continue;
    if (!best || distance < best.distance) best = { side, distance };
  }
  return best;
}

function updateFacadeRoofHover(clientX, clientY) {
  if (!facadeRoofHandleGroup.visible || state.facadeRoofDrag) return;
  const hit = pickFacadeRoofHandle(clientX, clientY);
  state.facadeRoofHoverSide = hit?.side || null;
}

function updateFacadeRoofHandleAnimation(delta, time) {
  if (!facadeRoofHandleGroup.visible || !facadeRoofHandles) return;
  const dragSide = state.facadeRoofDrag?.side || null;
  for (const side of ['start', 'end', 'eave', 'ridge', 'normal']) {
    const handle = facadeRoofHandles[side];
    const fill = handle.userData.fillMaterial;
    if (!fill) continue;
    const hovering = state.facadeRoofHoverSide === side;
    const dragging = dragSide === side;
    let targetScale = hovering ? 1.16 : 1;
    if (dragging) targetScale = 1.28 + Math.sin(time * 10) * 0.06;
    const scale = THREE.MathUtils.damp(handle.scale.x, targetScale, 14, delta);
    handle.scale.setScalar(scale);
    const color = dragging
      ? FACADE_HANDLE_ARROW_COLORS.drag
      : hovering
        ? FACADE_HANDLE_ARROW_COLORS.hover
        : FACADE_HANDLE_ARROW_COLORS.idle;
    fill.color.lerp(color, 1 - Math.exp(-14 * delta));
    fill.emissiveIntensity = THREE.MathUtils.damp(
      fill.emissiveIntensity,
      dragging ? 0.9 : hovering ? 0.6 : 0.35,
      14,
      delta,
    );
  }
}

let facadeElevationHandles = null;

function ensureFacadeElevationHandles() {
  if (facadeElevationHandles) return facadeElevationHandles;
  const makeArrow = () => {
    const arrow = createFacadeHandleArrow();
    const fill = arrow.userData.fillMaterial;
    if (fill) {
      fill.color.set(0x67ffb0);
      fill.emissive.set(0x00552a);
      fill.emissiveIntensity = 0.35;
    }
    facadeElevationHandleGroup.add(arrow);
    return arrow;
  };
  facadeElevationHandles = { up: makeArrow(), down: makeArrow() };
  return facadeElevationHandles;
}

function updateFacadeElevationHandle(rowIndex = state.facadeElevationRow) {
  const handles = ensureFacadeElevationHandles();
  const index = Number.isInteger(rowIndex) ? rowIndex : -1;
  const row = state.facadeRows[index];
  if (!row || state.facadeEditMode !== 'move' || state.facadeCutMode) {
    facadeElevationHandleGroup.visible = false;
    state.facadeElevationRow = null;
    state.facadeElevationHoverSide = null;
    return false;
  }
  const box = facadeRowVisibleBox(row);
  if (box.isEmpty()) {
    facadeElevationHandleGroup.visible = false;
    return false;
  }
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const offset = Math.max(0.18, Math.min(0.7, size.y * 0.28 + 0.12));
  const up = new THREE.Vector3(0, 1, 0);
  handles.up.position.set(center.x, box.max.y + 0.15, center.z);
  handles.up.quaternion.setFromUnitVectors(up, up.clone());
  handles.down.position.set(center.x, box.min.y - 0.15, center.z);
  handles.down.quaternion.setFromUnitVectors(up, up.clone().negate());
  handles.up.userData.facadeElevationHandle = { rowIndex: index, side: 'up' };
  handles.down.userData.facadeElevationHandle = { rowIndex: index, side: 'down' };
  state.facadeElevationRow = index;
  facadeElevationHandleGroup.visible = true;
  return true;
}

function hideFacadeElevationHandles() {
  facadeElevationHandleGroup.visible = false;
  state.facadeElevationRow = null;
  state.facadeElevationHoverSide = null;
}

function pickFacadeElevationHandle(clientX, clientY) {
  if (!facadeElevationHandleGroup.visible || !facadeElevationHandles) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  let best = null;
  for (const side of ['up', 'down']) {
    const handle = facadeElevationHandles[side];
    const point = handle.position.clone().project(camera);
    const screenX = rect.left + (point.x * 0.5 + 0.5) * rect.width;
    const screenY = rect.top + (-point.y * 0.5 + 0.5) * rect.height;
    const distance = Math.hypot(clientX - screenX, clientY - screenY);
    if (distance > 16) continue;
    if (!best || distance < best.distance) best = { side, distance };
  }
  return best;
}

function updateFacadeElevationHover(clientX, clientY) {
  if (!facadeElevationHandleGroup.visible || state.facadeElevationDrag) return;
  const hit = pickFacadeElevationHandle(clientX, clientY);
  state.facadeElevationHoverSide = hit?.side || null;
}

function updateFacadeElevationHandleAnimation(delta, time) {
  if (!facadeElevationHandleGroup.visible || !facadeElevationHandles) return;
  const dragSide = state.facadeElevationDrag?.side || null;
  for (const side of ['up', 'down']) {
    const handle = facadeElevationHandles[side];
    const fill = handle.userData.fillMaterial;
    if (!fill) continue;
    const hovering = state.facadeElevationHoverSide === side;
    const dragging = dragSide === side;
    const targetScale = dragging
      ? 1.28 + Math.sin(time * 10) * 0.06
      : hovering
        ? 1.16
        : 1;
    const scale = THREE.MathUtils.damp(handle.scale.x, targetScale, 14, delta);
    handle.scale.setScalar(scale);
    fill.color.lerp(
      dragging ? new THREE.Color(0x9dffd0) : hovering ? new THREE.Color(0x86ffc4) : new THREE.Color(0x67ffb0),
      1 - Math.exp(-14 * delta),
    );
  }
}

function updateFacadeEditHandles() {
  if (!Number.isInteger(state.facadeEditRow)
    || !state.facadeRows[state.facadeEditRow]
    || !facadeRowHasVisibleSheet(state.facadeRows[state.facadeEditRow])) {
    hideFacadeElevationHandles();
    hideFacadeRotationHandles();
    if (state.facadeEditMode === 'move' || state.facadeEditMode === 'rotate' || state.facadeCutMode) {
      hideFacadeBaseHandles();
      hideFacadeBlendeHandles();
      hideFacadeWallHandles();
      hideFacadeRoofHandles();
    } else {
      updateFacadeBaseHandle();
      updateFacadeBlendeHandle();
      updateFacadeWallHandle();
      updateFacadeRoofHandle();
    }
    updateFacadeModePanel();
    return;
  }
  if (state.facadeCutMode) {
    facadeBaseHandleGroup.visible = false;
    facadeBlendeHandleGroup.visible = false;
    facadeWallHandleGroup.visible = false;
    facadeRoofHandleGroup.visible = false;
    hideFacadeElevationHandles();
    hideFacadeRotationHandles();
    updateFacadeModePanel();
    return;
  }
  if (state.facadeEditMode === 'rotate') {
    facadeBaseHandleGroup.visible = false;
    facadeBlendeHandleGroup.visible = false;
    facadeWallHandleGroup.visible = false;
    facadeRoofHandleGroup.visible = false;
    hideFacadeElevationHandles();
    updateFacadeRotationHandles(state.facadeEditRow);
  } else if (state.facadeEditMode === 'move') {
    hideFacadeRotationHandles();
    facadeBaseHandleGroup.visible = false;
    facadeBlendeHandleGroup.visible = false;
    facadeWallHandleGroup.visible = false;
    facadeRoofHandleGroup.visible = false;
    updateFacadeElevationHandle(state.facadeEditRow);
  } else {
    hideFacadeRotationHandles();
    hideFacadeElevationHandles();
    updateFacadeBaseHandle();
    updateFacadeBlendeHandle();
    updateFacadeWallHandle();
    updateFacadeRoofHandle();
  }
  updateFacadeModePanel();
}

function setFacadeEditMode(mode) {
  if (!['move', 'resize', 'rotate', 'cut'].includes(mode)) return;
  if (mode === 'cut') {
    const row = state.facadeRows[state.facadeEditRow];
    if (!row) return;
    startFacadeWallCut(state.facadeEditRow);
    return;
  }
  state.facadeEditMode = mode;
  updateFacadeEditHandles();
  rerenderFacadePanel();
}

function startFacadeElevationDrag(clientX, clientY) {
  const hit = pickFacadeElevationHandle(clientX, clientY);
  if (!hit) return false;
  const rowIndex = state.facadeElevationRow;
  const row = state.facadeRows[rowIndex];
  if (!row) return false;
  const box = facadeRowVisibleBox(row);
  if (box.isEmpty()) return false;
  const center = box.getCenter(new THREE.Vector3());
  const toCamera = camera.position.clone().sub(center);
  toCamera.y = 0;
  if (toCamera.lengthSq() < 1e-6) toCamera.set(0, 0, 1);
  toCamera.normalize();
  const rect = dom.canvas.getBoundingClientRect();
  const worldPerPixel = rect.height
    ? (2 * camera.position.distanceTo(center)
      * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / rect.height
    : 0.01;
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(toCamera, center);
  const startRay = facadePointerRay(clientX, clientY);
  const startPoint = startRay?.intersectPlane(plane, new THREE.Vector3()) || null;
  state.facadeElevationDrag = {
    rowIndex,
    side: hit.side,
    beforeParams: cloneFacadeParams(row.params),
    origin: new THREE.Vector3().fromArray(row.params.origin || []),
    center,
    planeNormal: toCamera,
    startPoint,
    startClientY: clientY,
    worldPerPixel: Number.isFinite(worldPerPixel) ? worldPerPixel : 0.01,
    lastUpdate: 0,
  };
  state.facadeElevationHoverSide = hit.side;
  return true;
}

function updateFacadeElevationDrag(clientX, clientY, force = false) {
  const drag = state.facadeElevationDrag;
  if (!drag) return;
  const now = performance.now();
  if (!force && now - drag.lastUpdate < 40) return;
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
    drag.planeNormal,
    drag.center,
  );
  const ray = facadePointerRay(clientX, clientY);
  const target = ray?.intersectPlane(plane, new THREE.Vector3());
  const referenceY = Number.isFinite(drag.startPoint?.y) ? drag.startPoint.y : drag.origin.y;
  let deltaY = target ? target.y - referenceY : null;
  if (deltaY === null || !Number.isFinite(deltaY)) {
    deltaY = (drag.startClientY - clientY) * drag.worldPerPixel;
  }
  if (!Number.isFinite(deltaY) || Math.abs(deltaY) < 1e-5) return;
  drag.lastUpdate = now;
  replaceFacadeAnyRow(
    drag.rowIndex,
    shiftFacadeRowParams(drag.beforeParams, new THREE.Vector3(0, deltaY, 0)),
  );
  updateFacadeElevationHandle(drag.rowIndex);
}

function finishFacadeElevationDrag() {
  const drag = state.facadeElevationDrag;
  if (!drag) return;
  state.facadeElevationDrag = null;
  state.facadeElevationHoverSide = null;
  const row = state.facadeRows[drag.rowIndex];
  if (!row) return;
  const before = cloneFacadeParams(drag.beforeParams);
  const finalParams = cloneFacadeParams(row.params);
  const deltaY = Number(finalParams.origin[1]) - Number(before.origin[1]);
  const unchanged = Math.abs(deltaY) < 0.002
    && JSON.stringify(finalParams.bottomProfile) === JSON.stringify(before.bottomProfile);
  if (unchanged) {
    updateFacadeElevationHandle(drag.rowIndex);
    return;
  }
  const historyEntry = recordFacadeDragHistory(drag.rowIndex, before, finalParams);
  openFacadeChangeAdjust({
    rowIndex: drag.rowIndex,
    beforeParams: before,
    value: deltaY * 1000,
    apply: (deltaMm) => {
      replaceFacadeAnyRow(
        drag.rowIndex,
        shiftFacadeRowParams(before, new THREE.Vector3(0, deltaMm / 1000, 0)),
      );
    },
    labelKey: 'facadeAdjustMove',
    unitKey: 'facadeOffsetUnit',
    metaLabelKey: 'facadeAdjustPositionY',
    metaUnitKey: 'facadeOffsetUnit',
    metaValue: (currentRow) => String(Math.round(facadeRowFrame(currentRow).origin.y * 1000)),
    historyEntry,
  });
  updateFacadeElevationHandle(drag.rowIndex);
}

function cancelFacadeElevationDrag(restore = true) {
  const drag = state.facadeElevationDrag;
  if (!drag) return;
  state.facadeElevationDrag = null;
  state.facadeElevationHoverSide = null;
  if (restore && drag.beforeParams) {
    replaceFacadeAnyRow(drag.rowIndex, drag.beforeParams);
  }
  updateFacadeElevationHandle(drag.rowIndex);
}

function facadeWallCount(length, width, effectiveWidth) {
  return Math.max(1, Math.min(200, Math.ceil((length - width) / effectiveWidth) + 1));
}

function replaceFacadeWallRow(rowIndex, params) {
  const row = state.facadeRows[rowIndex];
  if (!row || params?.manualWall !== true) return null;
  return replaceFacadeAnyRow(rowIndex, params);
}

function setFacadeWallGeometry(rowIndex, {
  origin = null,
  length = null,
  startY = null,
  endY = null,
  normalOffset = null,
  height = null,
  bottomShift = null,
} = {}) {
  const row = state.facadeRows[rowIndex];
  if (!row || row.params?.manualWall !== true) return null;
  const params = cloneFacadeParams(row.params);
  const axisZ = new THREE.Vector3().fromArray(params.axisZ).normalize();
  const nextOrigin = origin
    ? (origin.isVector3 ? origin.clone() : new THREE.Vector3().fromArray(origin))
    : new THREE.Vector3().fromArray(params.origin);
  if (normalOffset !== null && Number.isFinite(Number(normalOffset))) {
    nextOrigin.addScaledVector(axisZ, Number(normalOffset));
  }
  if (length !== null && Number.isFinite(Number(length))) {
    params.length = Number(length);
  }
  if (height !== null && Number.isFinite(Number(height))) {
    params.manualHeight = THREE.MathUtils.clamp(Number(height), 0.2, 20);
  }
  if (bottomShift !== null && Number.isFinite(Number(bottomShift))) {
    const currentHeight = THREE.MathUtils.clamp(Number(params.manualHeight) || 0.2, 0.2, 20);
    const shift = THREE.MathUtils.clamp(Number(bottomShift), -20, currentHeight - 0.2);
    params.manualHeight = currentHeight - shift;
    if (Array.isArray(params.bottomProfile)) {
      params.bottomProfile = params.bottomProfile.map((point) => ({
        ...point,
        y: point.y + shift,
      }));
    }
  }
  if (startY !== null && Number.isFinite(Number(startY))) {
    const endValue = endY !== null && Number.isFinite(Number(endY))
      ? Number(endY)
      : facadeBottomAt(params.bottomProfile, params.length, params.bottomY);
    params.bottomProfile = [
      { t: 0, y: Number(startY) },
      { t: params.length, y: endValue },
    ];
  }
  const width = Number(params.width) || 1.0839;
  const effectiveWidth = Number(params.effectiveWidth) || 1.035;
  params.count = facadeWallCount(params.length, width, effectiveWidth);
  const minY = params.bottomProfile?.length
    ? Math.min(...params.bottomProfile.map((point) => point.y))
    : Number(params.bottomY) || 0;
  params.bottomY = minY;
  nextOrigin.y = minY;
  params.origin = nextOrigin.toArray();
  return replaceFacadeWallRow(rowIndex, params);
}

function replaceFacadeRoofRow(rowIndex, params) {
  const row = state.facadeRows[rowIndex];
  if (!row || params?.manualRoof !== true) return null;
  return replaceFacadeAnyRow(rowIndex, params);
}

function setFacadeRoofGeometry(rowIndex, {
  origin = null,
  width = null,
  length = null,
  normalOffset = null,
} = {}) {
  const row = state.facadeRows[rowIndex];
  if (!row || row.params?.manualRoof !== true) return null;
  const params = cloneFacadeParams(row.params);
  const axisZ = new THREE.Vector3().fromArray(params.axisZ).normalize();
  const nextOrigin = origin
    ? (origin.isVector3 ? origin.clone() : new THREE.Vector3().fromArray(origin))
    : new THREE.Vector3().fromArray(params.origin);
  if (normalOffset !== null && Number.isFinite(Number(normalOffset))) {
    const offset = Number(normalOffset);
    nextOrigin.addScaledVector(axisZ, offset);
    params.manualOffset = THREE.MathUtils.clamp(
      (Number(params.manualOffset) || 0) + offset,
      -2,
      2,
    );
  }
  if (width !== null && Number.isFinite(Number(width))) {
    params.width = THREE.MathUtils.clamp(Number(width), 0.25, FACADE_MAX_ROW_SIZE);
  }
  if (length !== null && Number.isFinite(Number(length))) {
    params.length = THREE.MathUtils.clamp(Number(length), 0.25, FACADE_MAX_ROW_SIZE);
  }
  params.origin = nextOrigin.toArray();
  params.bottomY = nextOrigin.y;
  return replaceFacadeRoofRow(rowIndex, params);
}

function startFacadeRoofDrag(clientX, clientY) {
  const hit = pickFacadeRoofHandle(clientX, clientY);
  if (!hit) return false;
  const rowIndex = state.facadeRoofHandleRow;
  const row = state.facadeRows[rowIndex];
  const frame = facadeRoofRowFrame(row);
  if (!frame) return false;
  const rect = dom.canvas.getBoundingClientRect();
  const worldPerPixel = rect.height
    ? (2 * camera.position.distanceTo(frame.origin)
      * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / rect.height
    : 0;
  state.facadeRoofDrag = {
    rowIndex,
    side: hit.side,
    beforeParams: cloneFacadeParams(row.params),
    origin: frame.origin.clone(),
    axisX: frame.axisX.clone(),
    axisY: frame.axisY.clone(),
    axisZ: frame.axisZ.clone(),
    width: frame.width,
    length: frame.length,
    startClientY: clientY,
    worldPerPixel: Number.isFinite(worldPerPixel) ? worldPerPixel : 0.01,
    lastUpdate: 0,
  };
  state.facadeRoofHoverSide = hit.side;
  return true;
}

function updateFacadeRoofDrag(clientX, clientY, force = false) {
  const drag = state.facadeRoofDrag;
  if (!drag) return;
  const row = state.facadeRows[drag.rowIndex];
  if (!row || row.params?.manualRoof !== true) return;
  const now = performance.now();
  if (!force && now - drag.lastUpdate < 40) return;

  const snap = pickFacadeBaseSnap(clientX, clientY);
  const baseRay = facadeRowBaseRay(row, clientX, clientY);
  const snapBase = snap ? facadeRowBasePoint(row, snap.point) : null;
  if (snap) {
    positionRulerCursor(snap.point);
    rulerCursor.material = snap.kind === 'vertex'
      ? rulerVertexCursorMaterial
      : rulerEdgeCursorMaterial;
    rulerCursor.visible = true;
  } else {
    rulerCursor.visible = false;
  }

  if (drag.side === 'normal') {
    let offset = snapBase
      ? (snapBase.x - drag.origin.x) * drag.axisZ.x
        + (snapBase.y - drag.origin.y) * drag.axisZ.y
        + (snapBase.z - drag.origin.z) * drag.axisZ.z
      : facadeAxisPointerOffset(clientX, clientY, drag.origin, drag.axisZ, baseRay);
    if (offset === null || !Number.isFinite(offset)) {
      offset = (drag.startClientY - clientY) * drag.worldPerPixel;
    }
    const clamped = THREE.MathUtils.clamp(offset, -2, 2);
    if (Math.abs(clamped) < 1e-4) return;
    drag.lastUpdate = now;
    setFacadeRoofGeometry(drag.rowIndex, { normalOffset: clamped });
    drag.origin.addScaledVector(drag.axisZ, clamped);
    return;
  }

  let target = snapBase || null;
  if (!target) {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(drag.axisZ, drag.origin);
    target = baseRay?.intersectPlane(plane, new THREE.Vector3());
  }
  if (!target) return;
  drag.lastUpdate = now;

  if (drag.side === 'start' || drag.side === 'end') {
    const t = (target.x - drag.origin.x) * drag.axisX.x
      + (target.z - drag.origin.z) * drag.axisX.z;
    if (drag.side === 'end') {
      setFacadeRoofGeometry(drag.rowIndex, { width: t });
    } else {
      const endT = drag.width;
      const startT = THREE.MathUtils.clamp(t, endT - FACADE_MAX_ROW_SIZE, endT - 0.25);
      const nextOrigin = drag.origin.clone().addScaledVector(drag.axisX, startT);
      setFacadeRoofGeometry(drag.rowIndex, {
        origin: nextOrigin,
        width: endT - startT,
      });
      drag.origin.copy(nextOrigin);
      drag.width = endT - startT;
    }
    return;
  }

  const t = (target.x - drag.origin.x) * drag.axisY.x
    + (target.y - drag.origin.y) * drag.axisY.y
    + (target.z - drag.origin.z) * drag.axisY.z;
  if (drag.side === 'ridge') {
    setFacadeRoofGeometry(drag.rowIndex, { length: t });
  } else if (drag.side === 'eave') {
    const shift = THREE.MathUtils.clamp(t, -FACADE_MAX_ROW_SIZE, drag.length - 0.25);
    const nextOrigin = drag.origin.clone().addScaledVector(drag.axisY, shift);
    setFacadeRoofGeometry(drag.rowIndex, {
      origin: nextOrigin,
      length: drag.length - shift,
    });
    drag.origin.copy(nextOrigin);
    drag.length -= shift;
  }
}

function finishFacadeRoofDrag() {
  const drag = state.facadeRoofDrag;
  if (!drag) return;
  state.facadeRoofDrag = null;
  state.facadeRoofHoverSide = null;
  rulerCursor.visible = false;
  const row = state.facadeRows[drag.rowIndex];
  if (!row || row.params?.manualRoof !== true) return;
  const finalParams = cloneFacadeParams(row.params);
  const before = cloneFacadeParams(drag.beforeParams);
  const unchanged = Math.abs(finalParams.width - before.width) < 0.002
    && Math.abs(finalParams.length - before.length) < 0.002
    && Math.abs(finalParams.manualOffset - before.manualOffset) < 0.002
    && JSON.stringify(finalParams.origin) === JSON.stringify(before.origin);
  if (unchanged) {
    updateFacadeRoofHandle(drag.rowIndex);
    return;
  }
  const historyEntry = recordFacadeDragHistory(drag.rowIndex, before, finalParams);
  const side = drag.side;
  const beforeOrigin = new THREE.Vector3().fromArray(before.origin || []);
  const axisZ = new THREE.Vector3().fromArray(before.axisZ || [0, 0, 1]).normalize();
  const finalOrigin = new THREE.Vector3().fromArray(finalParams.origin || []);
  const offsetMeta = (currentRow) => String(Math.round(
    new THREE.Vector3().fromArray(currentRow.params.origin || [])
      .sub(beforeOrigin)
      .dot(axisZ) * 1000,
  ));
  let value;
  if (side === 'start' || side === 'end') {
    value = (finalParams.width - before.width) * 1000;
  } else if (side === 'eave' || side === 'ridge') {
    value = (finalParams.length - before.length) * 1000;
  } else {
    value = finalOrigin.clone().sub(beforeOrigin).dot(axisZ) * 1000;
  }
  const options = {
    rowIndex: drag.rowIndex,
    beforeParams: before,
    value,
    apply: (deltaMm) => {
      replaceFacadeAnyRow(
        drag.rowIndex,
        facadeRoofAdjustedParams(before, side, deltaMm / 1000),
      );
    },
    unitKey: 'facadeOffsetUnit',
    historyEntry,
  };
  if (side === 'start' || side === 'end') {
    Object.assign(options, {
      labelKey: 'facadeAdjustWidth',
      metaLabelKey: 'facadeAdjustWidthRow',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round((currentRow.params.width || 0) * 1000)),
    });
  } else if (side === 'eave' || side === 'ridge') {
    Object.assign(options, {
      labelKey: 'facadeBaseAdjustDelta',
      metaLabelKey: 'facadeBaseAdjustLength',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round((currentRow.params.length || 0) * 1000)),
    });
  } else {
    Object.assign(options, {
      labelKey: 'facadeAdjustOffset',
      metaLabelKey: 'facadeAdjustOffset',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: offsetMeta,
    });
  }
  openFacadeChangeAdjust(options);
  updateFacadeRoofHandle(drag.rowIndex);
}

function cancelFacadeRoofDrag(restore = true) {
  const drag = state.facadeRoofDrag;
  if (!drag) return;
  state.facadeRoofDrag = null;
  state.facadeRoofHoverSide = null;
  rulerCursor.visible = false;
  if (restore && drag.beforeParams) {
    replaceFacadeRoofRow(drag.rowIndex, drag.beforeParams);
  }
  updateFacadeRoofHandle(drag.rowIndex);
}

function facadeAxisPointerOffset(clientX, clientY, point, axis, rayOverride = null) {
  const ray = rayOverride || facadePointerRay(clientX, clientY);
  if (!ray) return null;
  const direction = ray.direction.clone().normalize();
  const unitAxis = axis.clone().normalize();
  const w0 = ray.origin.clone().sub(point);
  const b = direction.dot(unitAxis);
  const d = direction.dot(w0);
  const e = unitAxis.dot(w0);
  const denominator = 1 - b * b;
  if (Math.abs(denominator) < 0.08) return null;
  return (e - b * d) / denominator;
}

function startFacadeWallDrag(clientX, clientY) {
  const hit = pickFacadeWallHandle(clientX, clientY);
  if (!hit) return false;
  const rowIndex = state.facadeWallHandleRow;
  const row = state.facadeRows[rowIndex];
  const frame = facadeWallRowFrame(row);
  if (!frame) return false;
  const distance = camera.position.distanceTo(frame.origin);
  const worldPerPixel = (2 * Math.max(distance, 1e-6)
    * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
    / Math.max(window.innerHeight, 1);
  state.facadeWallDrag = {
    rowIndex,
    side: hit.side,
    beforeParams: cloneFacadeParams(row.params),
    origin: frame.origin.clone(),
    axisX: frame.axisX.clone(),
    axisZ: frame.axisZ.clone(),
    length: frame.length,
    startY: frame.bottomAt(0),
    endY: frame.bottomAt(frame.length),
    startClientY: clientY,
    worldPerPixel,
    lastUpdate: 0,
  };
  state.facadeWallHoverSide = hit.side;
  return true;
}

function updateFacadeWallDrag(clientX, clientY, force = false) {
  const drag = state.facadeWallDrag;
  if (!drag) return;
  const row = state.facadeRows[drag.rowIndex];
  if (!row || row.params?.manualWall !== true) return;

  const normalSide = drag.side === 'normal';
  const snap = pickFacadeBaseSnap(clientX, clientY);
  const baseRay = facadeRowBaseRay(row, clientX, clientY);
  const snapBase = snap ? facadeRowBasePoint(row, snap.point) : null;
  let target = null;
  if (snap) {
    target = snapBase;
    positionRulerCursor(snap.point);
    rulerCursor.material = snap.kind === 'vertex'
      ? rulerVertexCursorMaterial
      : rulerEdgeCursorMaterial;
  } else if (!normalSide) {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(drag.axisZ, drag.origin);
    target = baseRay?.intersectPlane(plane, new THREE.Vector3());
    if (!target) return;
    rulerCursor.visible = false;
  }

  const now = performance.now();
  if (!force && now - drag.lastUpdate < 40) return;

  if (normalSide) {
    let offset = snapBase
      ? (snapBase.x - drag.origin.x) * drag.axisZ.x
        + (snapBase.z - drag.origin.z) * drag.axisZ.z
      : facadeAxisPointerOffset(clientX, clientY, drag.origin, drag.axisZ, baseRay);
    if (offset === null || !Number.isFinite(offset)) {
      offset = (drag.startClientY - clientY) * drag.worldPerPixel;
    }
    const clamped = THREE.MathUtils.clamp(offset, -5, 5);
    if (Math.abs(clamped) < 1e-4) return;
    drag.lastUpdate = now;
    setFacadeWallGeometry(drag.rowIndex, { normalOffset: clamped });
    drag.origin.addScaledVector(drag.axisZ, clamped);
    return;
  }

  if (!target) return;

  if (drag.side === 'top' || drag.side === 'bottom') {
    const bottomMid = facadeBottomAt(
      row.params.bottomProfile,
      drag.length / 2,
      Number(row.params.bottomY) || 0,
    );
    drag.lastUpdate = now;
    if (drag.side === 'top') {
      setFacadeWallGeometry(drag.rowIndex, {
        height: target.y - bottomMid,
      });
    } else {
      setFacadeWallGeometry(drag.rowIndex, {
        bottomShift: target.y - bottomMid,
      });
    }
    return;
  }

  const rawT = (target.x - drag.origin.x) * drag.axisX.x
    + (target.z - drag.origin.z) * drag.axisX.z;
  if (!Number.isFinite(rawT)) return;
  const slope = (drag.endY - drag.startY) / Math.max(drag.length, 1e-6);
  let nextLength = drag.length;
  let nextStartY = drag.startY;
  let nextEndY = drag.endY;
  let nextOrigin = drag.origin.clone();

  if (drag.side === 'start') {
    const newT = THREE.MathUtils.clamp(rawT, -200, drag.length - 0.5);
    nextLength = drag.length - newT;
    nextStartY = drag.startY + slope * newT;
    nextEndY = drag.endY;
    nextOrigin.addScaledVector(drag.axisX, newT);
  } else {
    nextLength = THREE.MathUtils.clamp(rawT, 0.5, 200);
    nextStartY = drag.startY;
    nextEndY = drag.startY + slope * nextLength;
  }

  if (Math.abs(nextLength - row.params.length) < 0.002
    && Math.abs(nextStartY - (row.params.bottomProfile?.[0]?.y ?? nextStartY)) < 0.002
    && Math.abs(nextEndY
      - (row.params.bottomProfile?.[row.params.bottomProfile.length - 1]?.y ?? nextEndY)) < 0.002) {
    return;
  }
  drag.lastUpdate = now;
  setFacadeWallGeometry(drag.rowIndex, {
    origin: nextOrigin,
    length: nextLength,
    startY: nextStartY,
    endY: nextEndY,
  });
}

function finishFacadeWallDrag() {
  const drag = state.facadeWallDrag;
  if (!drag) return;
  state.facadeWallDrag = null;
  state.facadeWallHoverSide = null;
  rulerCursor.visible = false;
  const row = state.facadeRows[drag.rowIndex];
  if (!row || row.params?.manualWall !== true) return;
  const finalParams = cloneFacadeParams(row.params);
  const before = cloneFacadeParams(drag.beforeParams);
  const unchanged = Math.abs(finalParams.length - before.length) < 0.002
    && Math.abs(finalParams.manualHeight - before.manualHeight) < 0.002
    && JSON.stringify(finalParams.origin) === JSON.stringify(before.origin)
    && JSON.stringify(finalParams.bottomProfile) === JSON.stringify(before.bottomProfile);
  if (unchanged) {
    updateFacadeWallHandle(drag.rowIndex);
    return;
  }
  const historyEntry = recordFacadeDragHistory(drag.rowIndex, before, finalParams);
  const side = drag.side;
  const beforeOrigin = new THREE.Vector3().fromArray(before.origin || []);
  const axisZ = new THREE.Vector3().fromArray(before.axisZ || [0, 0, 1]).normalize();
  const finalOrigin = new THREE.Vector3().fromArray(finalParams.origin || []);
  const isLength = side === 'start' || side === 'end';
  const isHeight = side === 'top' || side === 'bottom';
  let value;
  if (isLength) {
    value = (finalParams.length - before.length) * 1000;
  } else if (isHeight) {
    value = (Number(finalParams.manualHeight) - Number(before.manualHeight)) * 1000;
  } else {
    value = finalOrigin.clone().sub(beforeOrigin).dot(axisZ) * 1000;
  }
  const options = {
    rowIndex: drag.rowIndex,
    beforeParams: before,
    value,
    apply: (deltaMm) => {
      replaceFacadeAnyRow(
        drag.rowIndex,
        facadeWallAdjustedParams(before, side, deltaMm / 1000),
      );
    },
    unitKey: 'facadeOffsetUnit',
    historyEntry,
  };
  if (isLength) {
    Object.assign(options, {
      labelKey: 'facadeBaseAdjustDelta',
      metaLabelKey: 'facadeBaseAdjustLength',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round((currentRow.params.length || 0) * 1000)),
    });
  } else if (isHeight) {
    Object.assign(options, {
      labelKey: 'facadeAdjustHeight',
      metaLabelKey: 'facadeAdjustHeightRow',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round((currentRow.params.manualHeight || 0) * 1000)),
    });
  } else {
    Object.assign(options, {
      labelKey: 'facadeAdjustOffset',
      metaLabelKey: 'facadeAdjustOffset',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round(
        new THREE.Vector3().fromArray(currentRow.params.origin || [])
          .sub(beforeOrigin)
          .dot(axisZ) * 1000,
      )),
    });
  }
  openFacadeChangeAdjust(options);
  updateFacadeWallHandle(drag.rowIndex);
}

function cancelFacadeWallDrag(restore = true) {
  const drag = state.facadeWallDrag;
  if (!drag) return;
  state.facadeWallDrag = null;
  state.facadeWallHoverSide = null;
  rulerCursor.visible = false;
  if (restore && drag.beforeParams) {
    replaceFacadeWallRow(drag.rowIndex, drag.beforeParams);
  }
  updateFacadeWallHandle(drag.rowIndex);
}

function cloneFacadeParams(params) {
  return JSON.parse(JSON.stringify(params));
}

const FACADE_HANDLE_ARROW_COLORS = {
  idle: new THREE.Color(0xff9a2f),
  hover: new THREE.Color(0xffb347),
  drag: new THREE.Color(0xffd166),
};

let facadeBlendeHandles = null;

function createFacadeHandleArrow() {
  const group = new THREE.Group();
  group.userData.facadeBlendeHandle = true;

  const fillMaterial = new THREE.MeshStandardMaterial({
    color: FACADE_HANDLE_ARROW_COLORS.idle.clone(),
    emissive: new THREE.Color(0x8a2f00),
    emissiveIntensity: 0.35,
    metalness: 0.15,
    roughness: 0.38,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const outlineMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const shaftGeometry = new THREE.CylinderGeometry(0.032, 0.032, 0.15, 10);
  const headGeometry = new THREE.ConeGeometry(0.072, 0.095, 12);
  const parts = [
    { geometry: shaftGeometry, y: -0.045 },
    { geometry: headGeometry, y: 0.0775 },
  ];

  for (const part of parts) {
    const outline = new THREE.Mesh(part.geometry, outlineMaterial);
    outline.position.y = part.y;
    outline.scale.set(1.35, 1.12, 1.35);
    outline.renderOrder = 1005;
    outline.frustumCulled = false;
    group.add(outline);

    const fill = new THREE.Mesh(part.geometry, fillMaterial);
    fill.position.y = part.y;
    fill.renderOrder = 1006;
    fill.frustumCulled = false;
    group.add(fill);
  }

  group.userData.fillMaterial = fillMaterial;
  group.userData.outlineMaterial = outlineMaterial;
  return group;
}

function ensureFacadeBlendeHandles() {
  if (facadeBlendeHandles) return facadeBlendeHandles;
  const makeArrow = (flip) => {
    const arrow = createFacadeHandleArrow();
    if (flip) arrow.rotation.z = Math.PI;
    facadeBlendeHandleGroup.add(arrow);
    return arrow;
  };
  facadeBlendeHandles = {
    top: makeArrow(false),
    bottom: makeArrow(true),
    start: makeArrow(false),
    end: makeArrow(false),
  };
  return facadeBlendeHandles;
}

function updateFacadeBlendeHandleAnimation(delta, time) {
  if (!facadeBlendeHandleGroup.visible || !facadeBlendeHandles) return;
  const dragSide = state.facadeBlendeDrag?.side || null;
  for (const side of ['top', 'bottom', 'start', 'end']) {
    const handle = facadeBlendeHandles[side];
    const fill = handle.userData.fillMaterial;
    if (!fill) continue;

    const hovering = state.facadeBlendeHoverSide === side;
    const dragging = dragSide === side;
    let targetScale = hovering ? 1.16 : 1;
    if (dragging) targetScale = 1.28 + Math.sin(time * 10) * 0.06;

    const scale = THREE.MathUtils.damp(handle.scale.x, targetScale, 14, delta);
    handle.scale.setScalar(scale);

    const color = dragging
      ? FACADE_HANDLE_ARROW_COLORS.drag
      : hovering
        ? FACADE_HANDLE_ARROW_COLORS.hover
        : FACADE_HANDLE_ARROW_COLORS.idle;
    fill.color.lerp(color, 1 - Math.exp(-14 * delta));
    fill.emissiveIntensity = THREE.MathUtils.damp(
      fill.emissiveIntensity,
      dragging ? 0.9 : hovering ? 0.6 : 0.35,
      14,
      delta,
    );
  }
}

function updateFacadeBlendeHover(clientX, clientY) {
  if (!facadeBlendeHandleGroup.visible) {
    state.facadeBlendeHoverSide = null;
    return;
  }
  if (state.facadeBlendeDrag) {
    state.facadeBlendeHoverSide = state.facadeBlendeDrag.side;
    return;
  }
  const hit = pickFacadeBlendeHandle(clientX, clientY);
  state.facadeBlendeHoverSide = hit?.side || null;
}

function updateFacadeBaseHandleAnimation(delta, time) {
  if (!facadeBaseHandleGroup.visible || !facadeBaseHandles) return;
  const dragSide = state.facadeBaseDrag?.side || null;
  for (const side of ['start', 'end']) {
    const handle = facadeBaseHandles[side];
    const fill = handle.userData.fillMaterial;
    if (!fill) continue;

    const hovering = state.facadeBaseHoverSide === side;
    const dragging = dragSide === side;
    let targetScale = hovering ? 1.16 : 1;
    if (dragging) targetScale = 1.28 + Math.sin(time * 10) * 0.06;

    const scale = THREE.MathUtils.damp(handle.scale.x, targetScale, 14, delta);
    handle.scale.setScalar(scale);

    const color = dragging
      ? FACADE_HANDLE_ARROW_COLORS.drag
      : hovering
        ? FACADE_HANDLE_ARROW_COLORS.hover
        : FACADE_HANDLE_ARROW_COLORS.idle;
    fill.color.lerp(color, 1 - Math.exp(-14 * delta));
    fill.emissiveIntensity = THREE.MathUtils.damp(
      fill.emissiveIntensity,
      dragging ? 0.9 : hovering ? 0.6 : 0.35,
      14,
      delta,
    );
  }
}

function updateFacadeBaseHover(clientX, clientY) {
  if (!facadeBaseHandleGroup.visible) {
    state.facadeBaseHoverSide = null;
    return;
  }
  if (state.facadeBaseDrag) {
    state.facadeBaseHoverSide = state.facadeBaseDrag.side;
    return;
  }
  const hit = pickFacadeBaseHandle(clientX, clientY);
  state.facadeBaseHoverSide = hit?.side || null;
}

function updateFacadeBlendeHandle(rowIndex = state.facadeBlendeHandleRow) {
  const handles = ensureFacadeBlendeHandles();
  if (state.facadeEditMode !== 'resize' || state.facadeCutMode) {
    facadeBlendeHandleGroup.visible = false;
    state.facadeBlendeHoverSide = null;
    return false;
  }
  const index = Number.isInteger(rowIndex) ? rowIndex : -1;
  const row = state.facadeRows[index];
  if (!row || !facadeRowHasVisibleSheet(row) || !facadeRowAllowsBlendeHandles(row)) {
    facadeBlendeHandleGroup.visible = false;
    state.facadeBlendeHandleRow = null;
    state.facadeBlendeHoverSide = null;
    return false;
  }

  const origin = new THREE.Vector3().fromArray(row.params.origin);
  const axisX = new THREE.Vector3().fromArray(row.params.axisX).normalize();
  const axisZ = new THREE.Vector3().fromArray(row.params.axisZ).normalize();
  const bottomY = Number(row.params.bottomY);
  const rowHeight = Number(row.params.rowHeight);
  const length = Number(row.params.length);
  if (!Number.isFinite(bottomY) || !(rowHeight >= 0.05) || !(length >= 0.05)) {
    facadeBlendeHandleGroup.visible = false;
    state.facadeBlendeHandleRow = null;
    state.facadeBlendeHoverSide = null;
    return false;
  }

  const axisY = new THREE.Vector3().fromArray(row.params.axisY || [0, 1, 0]).normalize();
  const middle = origin.clone()
    .addScaledVector(axisX, length / 2)
    .addScaledVector(axisZ, 0.02);
  const gap = 0.12;
  const up = new THREE.Vector3(0, 1, 0);
  const isOuterCorner = row.params?.elementId === 'profil-aussenecke';
  const topAnchored = row.params?.cap === true && !isOuterCorner;

  // Top-anchored cap rows only need one offset handle: the hanging edge.
  // Profil Außenecke resizes its vertical length with the top/bottom handles.
  handles.top.visible = !topAnchored;
  handles.bottom.visible = true;
  handles.start.visible = !isOuterCorner;
  handles.end.visible = !isOuterCorner;
  if (topAnchored) handles.top.position.copy(middle);
  else {
    handles.top.position.copy(middle).addScaledVector(axisY, rowHeight + gap);
    handles.top.quaternion.setFromUnitVectors(up, axisY.clone());
  }
  handles.bottom.position.copy(middle)
    .addScaledVector(axisY, (topAnchored ? -rowHeight : 0) - gap);
  handles.bottom.quaternion.setFromUnitVectors(up, axisY.clone().negate());

  const midOffset = topAnchored ? -rowHeight / 2 : rowHeight / 2;
  handles.start.position.copy(origin)
    .addScaledVector(axisX, -gap)
    .addScaledVector(axisY, midOffset)
    .addScaledVector(axisZ, 0.02);
  handles.start.quaternion.setFromUnitVectors(up, axisX.clone().negate());

  handles.end.position.copy(origin)
    .addScaledVector(axisX, length + gap)
    .addScaledVector(axisY, midOffset)
    .addScaledVector(axisZ, 0.02);
  handles.end.quaternion.setFromUnitVectors(up, axisX.clone());

  for (const side of ['top', 'bottom', 'start', 'end']) {
    applyFacadeRowRotationToObject(row, handles[side]);
    handles[side].userData.facadeBlendeHandle = { rowIndex: index, side };
  }
  if (state.facadeBlendeHandleRow !== index) state.facadeBlendeHoverSide = null;
  state.facadeBlendeHandleRow = index;
  facadeBlendeHandleGroup.visible = true;
  return true;
}

function hideFacadeBlendeHandles() {
  facadeBlendeHandleGroup.visible = false;
  state.facadeBlendeHandleRow = null;
  state.facadeBlendeHoverSide = null;
}

function pickFacadeBlendeHandle(clientX, clientY) {
  if (!facadeBlendeHandleGroup.visible || !facadeBlendeHandles) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x >= -1 && x <= 1 && y >= -1 && y <= 1) {
    facadeBlendeHandleGroup.updateWorldMatrix(true, true);
    facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
    facadeRaycaster.near = 0;
    facadeRaycaster.far = 1e6;
    const hits = facadeRaycaster.intersectObjects(
      [facadeBlendeHandles.top, facadeBlendeHandles.bottom, facadeBlendeHandles.start, facadeBlendeHandles.end]
        .filter((handle) => handle.visible !== false),
      true,
    );
    for (const hit of hits) {
      let node = hit.object;
      while (node && node.parent !== facadeBlendeHandleGroup) node = node.parent;
      const data = node?.userData?.facadeBlendeHandle;
      if (data && typeof data === 'object') return { side: data.side, distance: 0 };
    }
  }

  let best = null;
  for (const side of ['top', 'bottom', 'start', 'end']) {
    const handle = facadeBlendeHandles[side];
    if (handle.visible === false) continue;
    const point = handle.position.clone().project(camera);
    const screenX = rect.left + (point.x * 0.5 + 0.5) * rect.width;
    const screenY = rect.top + (-point.y * 0.5 + 0.5) * rect.height;
    const distance = Math.hypot(clientX - screenX, clientY - screenY);
    if (distance > 16) continue;
    if (!best || distance < best.distance) best = { side, distance };
  }
  return best;
}

function replaceFacadeBlendeRow(rowIndex, params) {
  const row = state.facadeRows[rowIndex];
  if (!row || params?.kind !== 'blende') return null;
  return replaceFacadeAnyRow(rowIndex, params);
}

function setFacadeBlendeHeight(rowIndex, bottomY, rowHeight) {
  const row = state.facadeRows[rowIndex];
  if (!row || row.params?.kind !== 'blende') return null;
  const nextBottom = THREE.MathUtils.clamp(Number(bottomY) || 0, -50, 50);
  const nextHeight = THREE.MathUtils.clamp(Number(rowHeight) || 0, 0.05, 20);
  const params = cloneFacadeParams(row.params);
  params.bottomY = nextBottom;
  params.rowHeight = nextHeight;
  if (Array.isArray(params.origin)) {
    // Top-anchored rows (cap profiles) keep their origin on the mounting top
    // edge while the hanging profile height changes. Profil Außenecke stays
    // bottom-anchored while its vertical length changes.
    const topAnchored = params.cap === true && params.elementId !== 'profil-aussenecke';
    params.origin[1] = topAnchored
      ? nextBottom + nextHeight
      : nextBottom;
  }
  return replaceFacadeBlendeRow(rowIndex, params);
}

function facadeBlendeWidthParams(params, origin, length) {
  const next = cloneFacadeParams(params);
  const nextLength = THREE.MathUtils.clamp(
    Number(length) || 0,
    FACADE_BLENDE_MIN_WIDTH,
    FACADE_BLENDE_MAX_WIDTH,
  );
  next.length = nextLength;
  if (origin) {
    next.origin = (origin.isVector3 ? origin.clone() : new THREE.Vector3().fromArray(origin)).toArray();
  }
  const panelWidth = Number(next.width) || 1.1293;
  const effectiveWidth = Number(next.effectiveWidth) || panelWidth;
  next.count = Math.max(1, Math.min(200,
    Math.ceil((nextLength - panelWidth) / Math.max(effectiveWidth, 1e-6)) + 1));
  return next;
}

function startFacadeBlendeDrag(clientX, clientY) {
  const hit = pickFacadeBlendeHandle(clientX, clientY);
  if (!hit) return false;
  const rowIndex = state.facadeBlendeHandleRow;
  const row = state.facadeRows[rowIndex];
  if (!row || row.params?.kind !== 'blende') return false;
  state.facadeBlendeDrag = {
    rowIndex,
    side: hit.side,
    beforeParams: cloneFacadeParams(row.params),
    lastUpdate: 0,
  };
  state.facadeBlendeHoverSide = hit.side;
  return true;
}

function updateFacadeBlendeDrag(clientX, clientY, force = false) {
  const drag = state.facadeBlendeDrag;
  if (!drag) return;
  const row = state.facadeRows[drag.rowIndex];
  if (!row || row.params?.kind !== 'blende') return;

  if (drag.side === 'start' || drag.side === 'end') {
    const before = drag.beforeParams || row.params;
    const referenceOrigin = new THREE.Vector3().fromArray(before.origin);
    const axisX = new THREE.Vector3().fromArray(before.axisX || [1, 0, 0]).normalize();
    const axisZ = new THREE.Vector3().fromArray(before.axisZ || [0, 0, 1]).normalize();
    const startLength = Number(before.length) || 0;
    const snap = pickFacadeBlendeSnap(clientX, clientY);
    const baseRay = facadeRowBaseRay(row, clientX, clientY);
    let rawT = null;
    if (snap) {
      const snapBase = facadeRowBasePoint(row, snap.point);
      rawT = snapBase.clone().sub(referenceOrigin).dot(axisX);
      positionRulerCursor(snap.point);
      rulerCursor.material = snap.kind === 'vertex'
        ? rulerVertexCursorMaterial
        : rulerEdgeCursorMaterial;
    } else {
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(axisZ, referenceOrigin);
      const point = baseRay?.intersectPlane(plane, new THREE.Vector3());
      if (!point) return;
      rawT = point.clone().sub(referenceOrigin).dot(axisX);
      rulerCursor.visible = false;
    }
    if (!Number.isFinite(rawT)) return;

    let nextOrigin = referenceOrigin;
    let nextLength = startLength;
    if (drag.side === 'start') {
      const startT = THREE.MathUtils.clamp(
        rawT,
        startLength - FACADE_BLENDE_MAX_WIDTH,
        startLength - FACADE_BLENDE_MIN_WIDTH,
      );
      nextOrigin = referenceOrigin.clone().addScaledVector(axisX, startT);
      nextLength = startLength - startT;
    } else {
      nextLength = THREE.MathUtils.clamp(
        rawT,
        FACADE_BLENDE_MIN_WIDTH,
        FACADE_BLENDE_MAX_WIDTH,
      );
    }

    const now = performance.now();
    if (!force && now - drag.lastUpdate < 40) return;
    const currentOrigin = new THREE.Vector3().fromArray(row.params.origin || []);
    if (Math.abs(nextLength - Number(row.params.length)) < 0.002
      && nextOrigin.distanceToSquared(currentOrigin) < 1e-8) return;
    drag.lastUpdate = now;
    replaceFacadeBlendeRow(
      drag.rowIndex,
      facadeBlendeAdjustedParams(before, drag.side, nextLength - startLength),
    );
    return;
  }

  const origin = new THREE.Vector3().fromArray(row.params.origin);
  const axisZ = new THREE.Vector3().fromArray(row.params.axisZ).normalize();
  const isOuterCorner = row.params?.elementId === 'profil-aussenecke';

  if (row.params?.cap === true && !isOuterCorner) {
    // Cap rows have a single handle: it slides the profile away from the face
    // along its mounting normal instead of changing the height.
    const before = drag.beforeParams || row.params;
    const axisY = new THREE.Vector3().fromArray(before.axisY || [0, 1, 0]).normalize();
    const originBefore = new THREE.Vector3().fromArray(before.origin || [0, 0, 0]);
    const baseRay = facadeRowBaseRay(row, clientX, clientY);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(axisZ, originBefore);
    const point = baseRay?.intersectPlane(plane, new THREE.Vector3());
    if (!point) return;
    const delta = point.dot(axisY) - originBefore.dot(axisY);
    const now = performance.now();
    if (!force && now - drag.lastUpdate < 40) return;
    if (Math.abs(delta) < 0.002) return;
    drag.lastUpdate = now;
    const next = cloneFacadeParams(before);
    next.origin = originBefore.clone().addScaledVector(axisY, delta).toArray();
    next.bottomY = (Number(before.bottomY) || 0) + delta * axisY.y;
    next.offset = (Number(before.offset) || 0) + delta;
    replaceFacadeAnyRow(drag.rowIndex, next);
    return;
  }

  const bottomY = Number(row.params.bottomY);
  const rowHeight = Number(row.params.rowHeight);
  const topY = bottomY + rowHeight;
  if (!Number.isFinite(bottomY) || !Number.isFinite(rowHeight)) return;

  const snap = pickFacadeBlendeSnap(clientX, clientY);
  const baseRay = facadeRowBaseRay(row, clientX, clientY);
  const snapBase = snap ? facadeRowBasePoint(row, snap.point) : null;
  let targetY = null;
  if (snap) {
    targetY = snapBase?.y ?? null;
    positionRulerCursor(snap.point);
    rulerCursor.material = snap.kind === 'vertex'
      ? rulerVertexCursorMaterial
      : rulerEdgeCursorMaterial;
  } else {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(axisZ, origin);
    const point = baseRay?.intersectPlane(plane, new THREE.Vector3());
    if (!point) return;
    targetY = point.y;
    rulerCursor.visible = false;
  }
  if (!Number.isFinite(targetY)) return;

  let nextBottom = bottomY;
  let nextHeight = rowHeight;
  if (drag.side === 'top') {
    const nextTop = THREE.MathUtils.clamp(targetY, bottomY + 0.05, bottomY + 20);
    nextHeight = nextTop - bottomY;
  } else {
    nextBottom = THREE.MathUtils.clamp(targetY, topY - 20, topY - 0.05);
    nextHeight = topY - nextBottom;
  }

  const now = performance.now();
  if (!force && now - drag.lastUpdate < 40) return;
  if (Math.abs(nextHeight - rowHeight) < 0.002
    && Math.abs(nextBottom - bottomY) < 0.002) return;
  drag.lastUpdate = now;
  setFacadeBlendeHeight(drag.rowIndex, nextBottom, nextHeight);
}

function finishFacadeBlendeDrag() {
  const drag = state.facadeBlendeDrag;
  if (!drag) return;
  state.facadeBlendeDrag = null;
  state.facadeBlendeHoverSide = null;
  rulerCursor.visible = false;
  const row = state.facadeRows[drag.rowIndex];
  if (!row || row.params?.kind !== 'blende') return;

  const before = cloneFacadeParams(drag.beforeParams);
  const isWidth = drag.side === 'start' || drag.side === 'end';
  const isOuterCorner = row.params?.elementId === 'profil-aussenecke';
  const isCapOffset = !isWidth && row.params?.cap === true && !isOuterCorner;
  const unchanged = isWidth
    ? Math.abs(row.params.length - before.length) < 0.002
    : isCapOffset
      ? Math.abs((row.params.offset || 0) - (before.offset || 0)) < 0.002
      : Math.abs(row.params.rowHeight - before.rowHeight) < 0.002
        && Math.abs(row.params.bottomY - before.bottomY) < 0.002;
  if (unchanged) {
    updateFacadeBlendeHandle(drag.rowIndex);
    return;
  }

  const finalParams = cloneFacadeParams(row.params);
  const historyEntry = recordFacadeDragHistory(drag.rowIndex, before, finalParams);
  const side = drag.side;
  if (isWidth) {
    openFacadeChangeAdjust({
      rowIndex: drag.rowIndex,
      beforeParams: before,
      value: (finalParams.length - before.length) * 1000,
      apply: (deltaMm) => {
        replaceFacadeAnyRow(
          drag.rowIndex,
          facadeBlendeAdjustedParams(before, side, deltaMm / 1000),
        );
      },
      labelKey: 'facadeAdjustWidth',
      unitKey: 'facadeOffsetUnit',
      metaLabelKey: 'facadeAdjustWidthRow',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round((currentRow.params.length || 0) * 1000)),
      historyEntry,
    });
  } else if (isCapOffset) {
    openFacadeChangeAdjust({
      rowIndex: drag.rowIndex,
      beforeParams: before,
      value: ((row.params.offset || 0) - (before.offset || 0)) * 1000,
      apply: (deltaMm) => {
        const axisY = new THREE.Vector3().fromArray(before.axisY || [0, 1, 0]).normalize();
        const originBefore = new THREE.Vector3().fromArray(before.origin || [0, 0, 0]);
        const next = cloneFacadeParams(before);
        next.origin = originBefore.clone().addScaledVector(axisY, deltaMm / 1000).toArray();
        next.bottomY = (Number(before.bottomY) || 0) + (deltaMm / 1000) * axisY.y;
        next.offset = (Number(before.offset) || 0) + deltaMm / 1000;
        replaceFacadeAnyRow(drag.rowIndex, next);
      },
      labelKey: 'facadeAdjustOffset',
      unitKey: 'facadeOffsetUnit',
      metaLabelKey: 'facadeAdjustHeightRow',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round((currentRow.params.offset || 0) * 1000)),
      historyEntry,
    });
  } else {
    openFacadeChangeAdjust({
      rowIndex: drag.rowIndex,
      beforeParams: before,
      value: (finalParams.rowHeight - before.rowHeight) * 1000,
      apply: (deltaMm) => {
        replaceFacadeAnyRow(
          drag.rowIndex,
          facadeBlendeAdjustedParams(before, side, deltaMm / 1000),
        );
      },
      labelKey: isOuterCorner ? 'facadeBaseAdjustLength' : 'facadeAdjustHeight',
      unitKey: 'facadeOffsetUnit',
      metaLabelKey: isOuterCorner ? 'facadeBaseAdjustLength' : 'facadeAdjustHeightRow',
      metaUnitKey: 'facadeOffsetUnit',
      metaValue: (currentRow) => String(Math.round((currentRow.params.rowHeight || 0) * 1000)),
      historyEntry,
    });
  }
  updateFacadeBlendeHandle(drag.rowIndex);
}

function cancelFacadeBlendeDrag(restore = true) {
  const drag = state.facadeBlendeDrag;
  if (!drag) return;
  state.facadeBlendeDrag = null;
  state.facadeBlendeHoverSide = null;
  rulerCursor.visible = false;
  if (restore && drag.beforeParams) {
    replaceFacadeBlendeRow(drag.rowIndex, drag.beforeParams);
  }
  updateFacadeBlendeHandle(drag.rowIndex);
}

function trimFacadeBaseProfile(profile, length) {
  if (!Array.isArray(profile) || !profile.length) return null;
  const kept = profile.filter((point) => point.t < length - 1e-6);
  const fallback = profile[0].y;
  kept.push({ t: length, y: facadeBottomAt(profile, length, fallback) });
  return kept.length >= 2 ? kept : null;
}

function nearestFacadeBaseStep(profile, t, tolerance) {
  if (!Array.isArray(profile) || profile.length < 2) return null;
  let best = null;
  for (let index = 1; index < profile.length; index += 1) {
    const previous = profile[index - 1];
    const point = profile[index];
    if (Math.abs(point.y - previous.y) <= 0.1) continue;
    const distance = Math.abs(point.t - t);
    if (distance > tolerance) continue;
    if (!best || distance < best.distance) best = { t: point.t, distance };
  }
  return best ? best.t : null;
}

function replaceFacadeBaseRow(rowIndex, params) {
  const row = state.facadeRows[rowIndex];
  if (!row || params?.kind !== 'base') return null;
  return replaceFacadeAnyRow(rowIndex, params);
}

function setFacadeBaseLength(rowIndex, length, { profile = null, origin = null } = {}) {
  const row = state.facadeRows[rowIndex];
  if (!row || row.params?.kind !== 'base') return null;
  const nextLength = THREE.MathUtils.clamp(Number(length) || 0, 0.5, 200);
  const params = cloneFacadeParams(row.params);
  params.length = nextLength;
  const nextOrigin = origin
    ? (origin.isVector3 ? origin.clone() : new THREE.Vector3().fromArray(origin))
    : new THREE.Vector3().fromArray(params.origin);
  params.origin = nextOrigin.toArray();
  const axisX = new THREE.Vector3().fromArray(params.axisX).normalize();
  const sampled = profile || buildFacadeBottomProfile(nextOrigin, axisX, nextLength, 0);
  if (sampled?.length) params.bottomProfile = trimFacadeBaseProfile(sampled, nextLength);
  else delete params.bottomProfile;
  return replaceFacadeBaseRow(rowIndex, params);
}

function startFacadeBaseDrag(clientX, clientY) {
  const hit = pickFacadeBaseHandle(clientX, clientY);
  if (!hit) return false;
  const rowIndex = state.facadeBaseHandleRow;
  const row = state.facadeRows[rowIndex];
  if (!row || row.params?.kind !== 'base') return false;
  const origin = new THREE.Vector3().fromArray(row.params.origin);
  const axisX = new THREE.Vector3().fromArray(row.params.axisX).normalize();
  const axisZ = new THREE.Vector3().fromArray(row.params.axisZ).normalize();
  const probeLength = Math.max(row.params.length + 5, 15);
  state.facadeBaseDrag = {
    rowIndex,
    side: hit.side,
    beforeParams: cloneFacadeParams(row.params),
    startLength: row.params.length,
    length: row.params.length,
    referenceOrigin: origin.toArray(),
    referenceAxisX: axisX.toArray(),
    referenceAxisZ: axisZ.toArray(),
    profile: hit.side === 'end'
      ? buildFacadeBottomProfile(origin, axisX, probeLength, 0)
      : null,
    lastUpdate: 0,
    lastRawT: null,
  };
  state.facadeBaseHoverSide = hit.side;
  return true;
}

function updateFacadeBaseDrag(clientX, clientY, force = false) {
  const drag = state.facadeBaseDrag;
  if (!drag) return;
  const row = state.facadeRows[drag.rowIndex];
  if (!row || row.params?.kind !== 'base') return;

  const referenceOrigin = new THREE.Vector3().fromArray(drag.referenceOrigin);
  const axisX = new THREE.Vector3().fromArray(drag.referenceAxisX);
  const axisZ = new THREE.Vector3().fromArray(drag.referenceAxisZ);

  const snap = pickFacadeBaseSnap(clientX, clientY);
  const baseRay = facadeRowBaseRay(row, clientX, clientY);
  let rawT = null;
  if (snap) {
    const snapBase = facadeRowBasePoint(row, snap.point);
    rawT = snapBase.clone().sub(referenceOrigin).dot(axisX);
    positionRulerCursor(snap.point);
    rulerCursor.material = snap.kind === 'vertex'
      ? rulerVertexCursorMaterial
      : rulerEdgeCursorMaterial;
  } else {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(axisZ, referenceOrigin);
    const point = baseRay?.intersectPlane(plane, new THREE.Vector3());
    if (!point) return;
    rawT = point.clone().sub(referenceOrigin).dot(axisX);
    rulerCursor.visible = false;
  }
  if (!Number.isFinite(rawT)) return;
  let nextLength = drag.length;
  let nextOrigin = null;

  if (drag.side === 'end') {
    let endT = THREE.MathUtils.clamp(rawT, 0.5, 200);
    const movingOut = drag.lastRawT === null
      ? rawT > drag.length
      : rawT > drag.lastRawT + 0.001;
    const step = nearestFacadeBaseStep(drag.profile, endT, 0.2);
    if (step !== null && (!movingOut || rawT <= step)) endT = step;
    nextLength = endT;
  } else {
    const startT = THREE.MathUtils.clamp(rawT, drag.startLength - 200, drag.startLength - 0.5);
    nextOrigin = referenceOrigin.clone().addScaledVector(axisX, startT);
    nextLength = drag.startLength - startT;
  }

  const now = performance.now();
  drag.lastRawT = rawT;
  if (!force && now - drag.lastUpdate < 40) return;
  if (Math.abs(nextLength - drag.length) < 0.002 && !nextOrigin) return;
  drag.lastUpdate = now;
  drag.length = nextLength;
  if (drag.side === 'start') {
    setFacadeBaseLength(drag.rowIndex, nextLength, { origin: nextOrigin });
  } else {
    setFacadeBaseLength(drag.rowIndex, nextLength, { profile: drag.profile });
  }
}

function finishFacadeBaseDrag() {
  const drag = state.facadeBaseDrag;
  if (!drag) return;
  state.facadeBaseDrag = null;
  state.facadeBaseHoverSide = null;
  rulerCursor.visible = false;
  const row = state.facadeRows[drag.rowIndex];
  if (!row) return;
  const before = cloneFacadeParams(drag.beforeParams);
  const finalParams = cloneFacadeParams(row.params);
  if (Math.abs(finalParams.length - before.length) < 0.002) {
    updateFacadeBaseHandle(drag.rowIndex);
    return;
  }
  const historyEntry = recordFacadeDragHistory(drag.rowIndex, before, finalParams);
  const side = drag.side;
  openFacadeChangeAdjust({
    rowIndex: drag.rowIndex,
    beforeParams: before,
    value: (finalParams.length - before.length) * 1000,
    apply: (deltaMm) => {
      replaceFacadeAnyRow(
        drag.rowIndex,
        facadeBaseAdjustedParams(before, side, deltaMm / 1000),
      );
    },
    labelKey: 'facadeBaseAdjustDelta',
    unitKey: 'facadeOffsetUnit',
    metaLabelKey: 'facadeBaseAdjustLength',
    metaUnitKey: 'facadeOffsetUnit',
    metaValue: (currentRow) => String(Math.round((currentRow.params.length || 0) * 1000)),
    historyEntry,
  });
  updateFacadeBaseHandle(drag.rowIndex);
}

function cancelFacadeBaseDrag(restore = true) {
  const drag = state.facadeBaseDrag;
  if (!drag) return;
  state.facadeBaseDrag = null;
  state.facadeBaseHoverSide = null;
  rulerCursor.visible = false;
  if (restore && drag.beforeParams) {
    replaceFacadeBaseRow(drag.rowIndex, drag.beforeParams);
  }
  updateFacadeBaseHandle(drag.rowIndex);
}

function removeFacadeHistoryEntry(entry) {
  if (!entry) return;
  const index = state.historyUndo.indexOf(entry);
  if (index >= 0) state.historyUndo.splice(index, 1);
  if (Array.isArray(entry.facadeRedoBefore)) {
    state.historyRedo = entry.facadeRedoBefore.slice();
  }
}

function recordFacadeDragHistory(rowIndex, beforeParams, finalParams) {
  const redoBefore = state.historyRedo.slice();
  const lastBefore = state.historyUndo[state.historyUndo.length - 1];
  replaceFacadeAnyRow(rowIndex, beforeParams);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeAnyRow(rowIndex, finalParams);
  });
  const lastAfter = state.historyUndo[state.historyUndo.length - 1];
  if (lastAfter && lastAfter !== lastBefore) {
    lastAfter.facadeRedoBefore = redoBefore;
    return lastAfter;
  }
  return null;
}

function formatFacadeAdjustValue(value, decimals = 0) {
  const scale = 10 ** decimals;
  const rounded = Math.round(Number(value) * scale) / scale;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function updateFacadeChangeAdjustDisplay() {
  const adjust = state.facadeChangeAdjust;
  if (!adjust) return;
  const row = state.facadeRows[adjust.rowIndex];
  if (dom.facadeBaseAdjustLengthLabel) {
    dom.facadeBaseAdjustLengthLabel.textContent = adjust.metaLabelKey
      ? t(adjust.metaLabelKey)
      : '';
  }
  if (dom.facadeBaseAdjustLength) {
    dom.facadeBaseAdjustLength.textContent = adjust.metaValue && row
      ? String(adjust.metaValue(row))
      : '';
  }
  if (dom.facadeBaseAdjustLengthUnit) {
    dom.facadeBaseAdjustLengthUnit.textContent = adjust.metaUnitKey
      ? t(adjust.metaUnitKey)
      : '';
  }
}

function openFacadeChangeAdjust({
  rowIndex,
  beforeParams,
  value,
  apply,
  titleKey = 'facadeAdjustTitle',
  labelKey,
  unitKey,
  metaLabelKey = null,
  metaUnitKey = null,
  metaValue = null,
  historyEntry = null,
  step = 1,
  decimals = 0,
}) {
  const row = state.facadeRows[rowIndex];
  if (!row) return;
  state.facadeChangeAdjust = {
    rowIndex,
    beforeParams: cloneFacadeParams(beforeParams),
    value: Number(value) || 0,
    apply,
    historyEntry,
    metaLabelKey,
    metaUnitKey,
    metaValue,
    decimals,
  };
  if (dom.facadeBaseAdjustTitle) dom.facadeBaseAdjustTitle.textContent = t(titleKey);
  if (dom.facadeBaseAdjustDeltaLabel) dom.facadeBaseAdjustDeltaLabel.textContent = t(labelKey);
  if (dom.facadeBaseAdjustUnit) dom.facadeBaseAdjustUnit.textContent = t(unitKey);
  if (dom.btnFacadeBaseAdjustClose) {
    dom.btnFacadeBaseAdjustClose.setAttribute('aria-label', t('facadeBaseAdjustClose'));
  }
  if (dom.facadeBaseAdjustDelta) {
    dom.facadeBaseAdjustDelta.step = String(step);
    dom.facadeBaseAdjustDelta.value = formatFacadeAdjustValue(value, decimals);
  }
  dom.facadeBaseAdjust.hidden = false;
  updateFacadeChangeAdjustDisplay();
  requestAnimationFrame(() => {
    dom.facadeBaseAdjustDelta?.focus();
    dom.facadeBaseAdjustDelta?.select();
  });
}

function applyFacadeChangeAdjustDelta(value) {
  const adjust = state.facadeChangeAdjust;
  if (!adjust) return;
  const number = Number(value);
  if (!Number.isFinite(number)) return;
  adjust.value = number;
  adjust.apply(number);
  updateFacadeChangeAdjustDisplay();
}

function closeFacadeChangeAdjustUi() {
  state.facadeChangeAdjust = null;
  if (dom.facadeBaseAdjust) dom.facadeBaseAdjust.hidden = true;
  if (dom.facadeBaseAdjustDelta) dom.facadeBaseAdjustDelta.blur();
}

function commitFacadeChangeAdjust() {
  const adjust = state.facadeChangeAdjust;
  if (!adjust) return;
  const row = state.facadeRows[adjust.rowIndex];
  if (!row) {
    removeFacadeHistoryEntry(adjust.historyEntry);
    closeFacadeChangeAdjustUi();
    return;
  }
  const finalParams = cloneFacadeParams(row.params);
  const unchanged = JSON.stringify(finalParams) === JSON.stringify(adjust.beforeParams);
  closeFacadeChangeAdjustUi();
  if (unchanged) {
    removeFacadeHistoryEntry(adjust.historyEntry);
    replaceFacadeAnyRow(adjust.rowIndex, adjust.beforeParams);
    return;
  }
  if (!adjust.historyEntry) {
    replaceFacadeAnyRow(adjust.rowIndex, adjust.beforeParams);
    recordHistoryAction(t('historyFacade'), () => {
      replaceFacadeAnyRow(adjust.rowIndex, finalParams);
    });
  }
}

function cancelFacadeChangeAdjust() {
  const adjust = state.facadeChangeAdjust;
  if (!adjust) return;
  closeFacadeChangeAdjustUi();
  if (state.facadeRows[adjust.rowIndex]) {
    replaceFacadeAnyRow(adjust.rowIndex, adjust.beforeParams);
  }
  removeFacadeHistoryEntry(adjust.historyEntry);
}

function facadeTranslateAdjustedCuts(next, beforeParams, delta) {
  if (delta.lengthSq() < 1e-12) return;
  const quaternion = facadeRowRotationQuaternion(beforeParams);
  facadeTranslateParamsCuts(next, delta.clone().applyQuaternion(quaternion));
}

function facadeWallAdjustedParams(beforeParams, side, deltaMeters) {
  const before = cloneFacadeParams(beforeParams);
  if (side === 'normal') {
    const next = cloneFacadeParams(before);
    const axisZ = new THREE.Vector3().fromArray(before.axisZ || [0, 0, 1]).normalize();
    const origin = new THREE.Vector3().fromArray(before.origin || [])
      .addScaledVector(axisZ, deltaMeters);
    const minY = Array.isArray(before.bottomProfile) && before.bottomProfile.length
      ? Math.min(...before.bottomProfile.map((point) => Number(point.y)))
      : (Number(before.bottomY) || 0);
    origin.y = minY;
    next.origin = origin.toArray();
    next.bottomY = minY;
    return next;
  }
  const next = cloneFacadeParams(before);
  const beforeOrigin = new THREE.Vector3().fromArray(before.origin || []);
  const origin = beforeOrigin.clone();
  if (side === 'top' || side === 'bottom') {
    const currentHeight = THREE.MathUtils.clamp(Number(before.manualHeight) || 0.2, 0.2, 20);
    const height = THREE.MathUtils.clamp(currentHeight + deltaMeters, 0.2, 20);
    next.manualHeight = height;
    if (side === 'bottom') {
      const shift = -(height - currentHeight);
      if (Array.isArray(next.bottomProfile)) {
        next.bottomProfile = next.bottomProfile.map((point) => ({
          ...point,
          y: point.y + shift,
        }));
      }
      const minY = next.bottomProfile?.length
        ? Math.min(...next.bottomProfile.map((point) => point.y))
        : (Number(before.bottomY) || 0) + shift;
      next.bottomY = minY;
      origin.y = minY;
      next.origin = origin.toArray();
      facadeTranslateAdjustedCuts(next, before, origin.clone().sub(beforeOrigin));
    }
    return next;
  }
  const axisX = new THREE.Vector3().fromArray(before.axisX || [1, 0, 0]).normalize();
  const beforeLength = Number(before.length) || 0;
  const width = Number(before.width) || 1.0839;
  const effectiveWidth = Number(before.effectiveWidth) || 1.035;
  const length = THREE.MathUtils.clamp(beforeLength + deltaMeters, 0.5, 200);
  const actual = length - beforeLength;
  const startY = facadeBottomAt(before.bottomProfile, 0, Number(before.bottomY) || 0);
  const endY = facadeBottomAt(before.bottomProfile, beforeLength, Number(before.bottomY) || 0);
  const slope = (endY - startY) / Math.max(beforeLength, 1e-6);
  let nextStartY = startY;
  let nextEndY = endY;
  if (side === 'start') {
    const newT = -actual;
    nextStartY = startY + slope * newT;
    nextEndY = endY;
    origin.addScaledVector(axisX, newT);
  } else {
    nextStartY = startY;
    nextEndY = startY + slope * length;
  }
  next.length = length;
  next.bottomProfile = [
    { t: 0, y: nextStartY },
    { t: length, y: nextEndY },
  ];
  next.bottomY = Math.min(nextStartY, nextEndY);
  origin.y = next.bottomY;
  next.origin = origin.toArray();
  next.count = facadeWallCount(length, width, effectiveWidth);
  facadeTranslateAdjustedCuts(next, before, origin.clone().sub(beforeOrigin));
  return next;
}

function facadeRoofAdjustedParams(beforeParams, side, deltaMeters) {
  const before = cloneFacadeParams(beforeParams);
  const origin = new THREE.Vector3().fromArray(before.origin || []);
  const axisX = new THREE.Vector3().fromArray(before.axisX || [1, 0, 0]).normalize();
  const axisY = new THREE.Vector3().fromArray(before.axisY || [0, 1, 0]).normalize();
  const axisZ = new THREE.Vector3().fromArray(before.axisZ || [0, 0, 1]).normalize();
  if (side === 'normal') {
    const next = cloneFacadeParams(before);
    const nextOrigin = origin.clone().addScaledVector(axisZ, deltaMeters);
    next.origin = nextOrigin.toArray();
    next.bottomY = nextOrigin.y;
    next.manualOffset = THREE.MathUtils.clamp(
      (Number(before.manualOffset) || 0) + deltaMeters,
      -2,
      2,
    );
    return next;
  }
  const next = cloneFacadeParams(before);
  const nextOrigin = origin.clone();
  if (side === 'start' || side === 'end') {
    const beforeWidth = Number(before.width) || 0;
    const width = THREE.MathUtils.clamp(beforeWidth + deltaMeters, 0.25, FACADE_MAX_ROW_SIZE);
    const actual = width - beforeWidth;
    if (side === 'start') nextOrigin.addScaledVector(axisX, -actual);
    next.width = width;
  } else {
    const beforeLength = Number(before.length) || 0;
    const length = THREE.MathUtils.clamp(beforeLength + deltaMeters, 0.25, FACADE_MAX_ROW_SIZE);
    const actual = length - beforeLength;
    if (side === 'eave') nextOrigin.addScaledVector(axisY, -actual);
    next.length = length;
  }
  next.origin = nextOrigin.toArray();
  next.bottomY = nextOrigin.y;
  facadeTranslateAdjustedCuts(next, before, nextOrigin.clone().sub(origin));
  return next;
}

function facadeBlendeAdjustedParams(beforeParams, side, deltaMeters) {
  const before = cloneFacadeParams(beforeParams);
  if (side === 'start' || side === 'end') {
    const beforeOrigin = new THREE.Vector3().fromArray(before.origin || []);
    const axisX = new THREE.Vector3().fromArray(before.axisX || [1, 0, 0]).normalize();
    const beforeLength = Number(before.length) || 0;
    const length = THREE.MathUtils.clamp(
      beforeLength + deltaMeters,
      FACADE_BLENDE_MIN_WIDTH,
      FACADE_BLENDE_MAX_WIDTH,
    );
    const actual = length - beforeLength;
    const origin = beforeOrigin.clone();
    if (side === 'start') origin.addScaledVector(axisX, -actual);
    const next = facadeBlendeWidthParams(before, origin, length);
    facadeTranslateAdjustedCuts(next, before, origin.clone().sub(beforeOrigin));
    return next;
  }
  const next = cloneFacadeParams(before);
  const bottomY = Number(before.bottomY) || 0;
  const rowHeight = Number(before.rowHeight) || 0;
  const height = THREE.MathUtils.clamp(rowHeight + deltaMeters, 0.05, 20);
  const actual = height - rowHeight;
  const nextBottom = side === 'bottom' ? bottomY - actual : bottomY;
  next.rowHeight = height;
  next.bottomY = nextBottom;
  if (!Array.isArray(next.origin)) next.origin = [0, 0, 0];
  // Top-anchored rows (cap profiles) keep their origin on the mounting top
  // edge while the hanging profile height changes. Profil Außenecke is a
  // bottom-anchored vertical profile, so its length resizes from the bottom.
  const topAnchored = next.cap === true && next.elementId !== 'profil-aussenecke';
  next.origin[1] = topAnchored ? nextBottom + height : nextBottom;
  facadeTranslateAdjustedCuts(
    next,
    before,
    new THREE.Vector3(0, nextBottom - bottomY, 0),
  );
  return next;
}

function facadeBaseAdjustedParams(beforeParams, side, deltaMeters) {
  const before = cloneFacadeParams(beforeParams);
  const next = cloneFacadeParams(before);
  const beforeOrigin = new THREE.Vector3().fromArray(before.origin || []);
  const axisX = new THREE.Vector3().fromArray(before.axisX || [1, 0, 0]).normalize();
  const beforeLength = Number(before.length) || 0;
  const length = THREE.MathUtils.clamp(beforeLength + deltaMeters, 0.5, 200);
  const actual = length - beforeLength;
  const origin = beforeOrigin.clone();
  if (side === 'start') origin.addScaledVector(axisX, -actual);
  next.length = length;
  next.origin = origin.toArray();
  const probeLength = side === 'end'
    ? Math.max(beforeLength + 5, 15)
    : length;
  const profile = trimFacadeBaseProfile(
    buildFacadeBottomProfile(origin, axisX, probeLength, 0),
    length,
  );
  if (profile) next.bottomProfile = profile;
  else delete next.bottomProfile;
  if (side === 'start') {
    facadeTranslateAdjustedCuts(next, before, origin.clone().sub(beforeOrigin));
  }
  return next;
}

function buildFacadeRoof(params) {
  const info = state.facadeGeometries?.[params.elementId] || null;
  const base = info?.geometry || state.facadeGeometry;
  if (!base) return null;

  const origin = new THREE.Vector3().fromArray(params.origin);
  const axisX = new THREE.Vector3().fromArray(params.axisX).normalize();
  const axisY = new THREE.Vector3().fromArray(params.axisY).normalize();
  const axisZ = new THREE.Vector3().fromArray(params.axisZ).normalize();
  const basis = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);
  const group = new THREE.Group();
  group.name = 'Facade roof';

  const roofWidth = Number(params.width) || 0;
  const roofLength = Number(params.length) || 0;
  if (roofWidth < 0.05 || roofLength < 0.05) return null;

  const sheetWidth = Number(params.sheetWidth) || info?.base?.width || 1.08;
  const sheetHeight = Number(params.sheetHeight) || info?.base?.height || 1;
  const effectiveWidth = Number(params.effectiveWidth) || sheetWidth;
  const columns = Math.max(1, Math.ceil((roofWidth - sheetWidth) / Math.max(effectiveWidth, 1e-6)) + 1);
  const lengthScale = roofLength / Math.max(sheetHeight, 1e-6);

  const material = info?.material
    ? info.material.clone()
    : (state.facadeMaterial
      ? state.facadeMaterial.clone()
      : createFacadeMaterial({ color: params.color || state.facadeColor }));
  material.color.set(params.color || state.facadeColor);
  group.userData.rowMaterial = material;

  const clipWidth = new THREE.Plane().setFromNormalAndCoplanarPoint(
    axisX.clone().negate(),
    origin.clone().addScaledVector(axisX, roofWidth),
  );
  const rowCutPlanes = facadeWallCutPlanes(params);
  const openingCuts = params.elementId === 'trapezblech'
    ? facadeOpeningCutPolygons(params)
    : [];
  const cutWedges = facadeCutWedgePolygons(params);
  const sheetCutouts = [...openingCuts, ...cutWedges];
  const skipped = new Set(Array.isArray(params.skip) ? params.skip : []);

  for (let column = 0; column < columns; column += 1) {
    if (skipped.has(column)) continue;
    const left = column * effectiveWidth;
    const remainingWidth = roofWidth - left;
    if (remainingWidth <= 0.015) continue;

    let geometry = base.clone();
    if (sheetCutouts.length) {
      const opened = facadeApplyOpeningCutsToGeometry(geometry, sheetCutouts, {
        offsetX: left,
        yScale: lengthScale,
      });
      if (opened !== geometry) geometry.dispose();
      geometry = opened;
      if (!geometry.attributes?.position?.count) {
        geometry.dispose();
        continue;
      }
    }
    const clippingPlanes = [...rowCutPlanes];
    if (remainingWidth < sheetWidth - 0.001) {
      clippingPlanes.push(clipWidth);
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(origin).addScaledVector(axisX, left);
    mesh.quaternion.setFromRotationMatrix(basis);
    mesh.scale.set(1, lengthScale, 1);

    if (clippingPlanes.length) {
      const clippedMaterial = material.clone();
      clippedMaterial.clippingPlanes = clippingPlanes;
      clippedMaterial.clipShadows = true;
      mesh.material = clippedMaterial;
      mesh.userData.ownsFacadeMaterial = true;
    }

    const visibleWidth = Math.min(sheetWidth, remainingWidth);
    const sheet = {
      mesh,
      index: column,
      length: roofLength,
      bottomY: origin.y,
      visibleTop: origin.y + roofLength * axisY.y,
      visibleWidth,
      origin: origin.clone(),
      axisX: axisX.clone(),
      leftOffset: left,
      width: sheetWidth,
      rowOffset: 0,
    };
    mesh.userData.facadeSheet = sheet;
    group.add(mesh);
  }

  if (!group.children.length) {
    group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.userData?.ownsFacadeMaterial) object.material?.dispose?.();
    });
    return null;
  }

  facadeGroup.add(group);
  return group;
}

function buildFacadeAnyRow(params) {
  const group = params.elementId === 'gates'
    ? buildFacadeGates(params)
    : params.kind === 'roof'
      ? buildFacadeRoof(params)
      : params.kind === 'base'
        ? buildFacadeBase(params)
        : params.kind === 'blende'
          ? (params.cap ? buildFacadeCap(params) : buildFacadeBlende(params))
          : buildFacadeRow(params);
  if (!group) return null;
  applyFacadeRowRotation(group, params);
  return group;
}

function replaceFacadeAnyRow(rowIndex, params) {
  const row = state.facadeRows[rowIndex];
  if (!row) return null;
  const selected = state.facadeSelected?.row === row
    ? { rowIndex, index: state.facadeSelected.index }
    : null;
  const nextParams = cloneFacadeParams(params);
  const group = buildFacadeAnyRow(nextParams);
  if (!group) return null;
  disposeFacadeRowGroup(row.group);
  state.facadeRows[rowIndex] = { group, params: nextParams };
  refreshFacadeSheets(false, selected);
  updateFacadeEditHandles();
  return group;
}

function shiftFacadeRowParams(params, delta) {
  const nextParams = cloneFacadeParams(params);
  const origin = new THREE.Vector3().fromArray(nextParams.origin || []);
  origin.add(delta);
  nextParams.origin = origin.toArray();
  if (Array.isArray(nextParams.bottomProfile)) {
    nextParams.bottomProfile = nextParams.bottomProfile.map((point) => ({
      ...point,
      y: point.y + delta.y,
    }));
  }
  if (Number.isFinite(Number(nextParams.bottomY))) {
    nextParams.bottomY = Number(nextParams.bottomY) + delta.y;
  }
  if (Number.isFinite(Number(nextParams.curbBottomY))) {
    nextParams.curbBottomY = Number(nextParams.curbBottomY) + delta.y;
  }
  if (Array.isArray(nextParams.rotationPivot) && nextParams.rotationPivot.length === 3) {
    nextParams.rotationPivot = [
      Number(nextParams.rotationPivot[0]) + delta.x,
      Number(nextParams.rotationPivot[1]) + delta.y,
      Number(nextParams.rotationPivot[2]) + delta.z,
    ];
  }
  const shiftCutPlane = (plane) => {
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
  if (Array.isArray(nextParams.cutPlanes)) {
    nextParams.cutPlanes = nextParams.cutPlanes.map(shiftCutPlane);
  }
  if (nextParams.cutPlane) nextParams.cutPlane = shiftCutPlane(nextParams.cutPlane);
  return nextParams;
}

function setFacadeRowWorldPosition(rowIndex, worldPosition) {
  const row = state.facadeRows[rowIndex];
  if (!row || !worldPosition) return null;
  const frame = facadeRowFrame(row);
  const delta = worldPosition.clone().sub(frame.origin);
  return commitFacadeRowParams(rowIndex, shiftFacadeRowParams(row.params, delta));
}

function facadeLocalReferencePoint() {
  const bounds = facadeModelBounds();
  const center = bounds.getCenter(new THREE.Vector3());
  if (Number.isFinite(Number(state.groundY))) center.y = Number(state.groundY);
  return center;
}

function facadeRowLocalPosition(row) {
  if (!row) return null;
  const frame = facadeRowFrame(row);
  const reference = facadeLocalReferencePoint();
  const offset = frame.origin.clone().sub(reference);
  return new THREE.Vector3(
    offset.dot(frame.axisX),
    offset.dot(frame.axisY),
    offset.dot(frame.axisZ),
  );
}

function setFacadeRowLocalPosition(rowIndex, localPosition) {
  const row = state.facadeRows[rowIndex];
  if (!row || !localPosition) return null;
  const reference = facadeLocalReferencePoint();
  const frame = facadeRowFrame(row);
  const world = reference.clone()
    .addScaledVector(frame.axisX, localPosition.x)
    .addScaledVector(frame.axisY, localPosition.y)
    .addScaledVector(frame.axisZ, localPosition.z);
  return setFacadeRowWorldPosition(rowIndex, world);
}

function facadeRowResizedParams(params, { length = null, width = null } = {}) {
  const nextParams = cloneFacadeParams(params);
  if (nextParams.elementId === 'profil-aussenecke') {
    // This vertical corner profile keeps its cross-section fixed; the row
    // length is its vertical extent (rowHeight), anchored at the bottom.
    if (length !== null && Number.isFinite(Number(length))) {
      nextParams.rowHeight = THREE.MathUtils.clamp(Number(length), 0.05, 20);
      if (Array.isArray(nextParams.origin)) {
        const bottomY = Number(nextParams.bottomY);
        if (Number.isFinite(bottomY)) nextParams.origin[1] = bottomY;
      }
    }
    if (width !== null && Number.isFinite(Number(width))) {
      nextParams.width = THREE.MathUtils.clamp(Number(width), 0.05, FACADE_MAX_ROW_SIZE);
    }
    return nextParams;
  }
  if (length !== null && Number.isFinite(Number(length))) {
    nextParams.length = THREE.MathUtils.clamp(Number(length), 0.05, FACADE_MAX_ROW_SIZE);
  }
  if (width !== null && Number.isFinite(Number(width))) {
    nextParams.width = THREE.MathUtils.clamp(Number(width), 0.05, FACADE_MAX_ROW_SIZE);
  }
  if (nextParams.kind !== 'roof' && nextParams.kind !== 'base'
    && Number.isFinite(Number(nextParams.length)) && Number.isFinite(Number(nextParams.width))) {
    if (nextParams.centeredTopCap === true) {
      // The cap pitch is the sheet width minus its overlap; editing the
      // width in the panel must move the sheets with it.
      const element = (state.facadeElements || []).find((item) => item.id === nextParams.elementId);
      const overlap = Number(element?.overlap);
      nextParams.effectiveWidth = Math.max(
        0.05,
        nextParams.width - (Number.isFinite(overlap) ? overlap : 0.1),
      );
    }
    const effectiveWidth = Number(nextParams.effectiveWidth) || Number(nextParams.width);
    if (nextParams.stretch === true) {
      nextParams.count = 1;
    } else if (Number.isFinite(effectiveWidth) && effectiveWidth > 0) {
      nextParams.count = Math.max(1, Math.min(200,
        Math.ceil((nextParams.length - nextParams.width) / effectiveWidth) + 1));
    }
  }
  return nextParams;
}

function commitFacadeRowParams(rowIndex, finalParams) {
  const row = state.facadeRows[rowIndex];
  if (!row || !finalParams) return null;
  const before = cloneFacadeParams(row.params);
  if (JSON.stringify(before) === JSON.stringify(finalParams)) {
    updateFacadeEditHandles();
    return null;
  }
  replaceFacadeAnyRow(rowIndex, before);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeAnyRow(rowIndex, finalParams);
  });
  updateFacadeEditHandles();
  return finalParams;
}

function setFacadeRowSize(rowIndex, { length = null, width = null } = {}) {
  const row = state.facadeRows[rowIndex];
  if (!row) return null;
  return commitFacadeRowParams(rowIndex, facadeRowResizedParams(row.params, { length, width }));
}

function rebuildFacadeRows(paramsList, { openPanel = true } = {}) {
  const expandedRows = new Set(state.facadeExpandedRows);
  clearFacadeRows();
  state.facadeExpandedRows = expandedRows;
  if (!state.facadeGeometry) return;

  for (const params of paramsList || []) {
    const group = buildFacadeAnyRow(params);
    if (group) state.facadeRows.push({ group, params });
  }

  refreshFacadeSheets(openPanel && state.facadeRows.length > 0);
}

function facadeSaveRows() {
  const postAreas = [];
  for (const element of state.elements || []) {
    const object = element.object;
    if (!object) continue;
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) continue;
    const size = box.getSize(new THREE.Vector3());
    if (size.y < 1.0) continue;
    const small = Math.min(size.x, size.z);
    const large = Math.max(size.x, size.z);
    const is60x40 = Math.abs(small - 0.04) <= 0.006
      && Math.abs(large - 0.06) <= 0.008;
    const is68x48 = Math.abs(small - 0.048) <= 0.006
      && Math.abs(large - 0.068) <= 0.008;
    if (!is60x40 && !is68x48) continue;
    postAreas.push(box.clone().expandByScalar(0.25));
  }
  if (!postAreas.length) return state.facadeRows.map((row) => row.params);

  const entries = state.facadeRows.map((row, index) => ({ row, index }));
  const keep = new Set();
  const seen = new Set();
  const rowBoxes = new WeakMap();
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const { row, index } = entries[i];
    if (row.params?.elementId !== 'detail4') {
      keep.add(index);
      continue;
    }
    let box = rowBoxes.get(row.group);
    if (!box) {
      box = new THREE.Box3().setFromObject(row.group);
      rowBoxes.set(row.group, box);
    }
    const area = postAreas.findIndex((post) => post.intersectsBox(box));
    if (area < 0) {
      keep.add(index);
      continue;
    }
    const axisZ = row.params?.axisZ || [];
    const facing = axisZ.map((value) => Math.round(Number(value) * 10)).join(',');
    const key = `${area}:${facing}`;
    if (seen.has(key)) continue;
    seen.add(key);
    keep.add(index);
  }
  return entries
    .filter(({ index }) => keep.has(index))
    .sort((a, b) => a.index - b.index)
    .map(({ row }) => row.params);
}

function captureFacadeModelState() {
  const hiddenElements = [];
  for (const element of state.elements || []) {
    if (!element?.object || element.object.visible !== false) continue;
    hiddenElements.push({
      group: element.group?.key || '',
      groupLabel: element.group?.label || '',
      name: element.name || '',
      displayName: element.displayName || element.name || '',
    });
  }
  const groups = [];
  for (const group of state.elementGroups || []) {
    const shader = group?.shader;
    const preset = typeof shader?.preset === 'string' ? shader.preset : 'original';
    if (preset === 'original') continue;
    groups.push({
      key: group.key || '',
      label: group.label || '',
      shader: {
        preset,
        scale: Number.isFinite(Number(shader.scale)) ? Number(shader.scale) : 1,
        contrast: Number.isFinite(Number(shader.contrast)) ? Number(shader.contrast) : 0.65,
        seed: Number.isFinite(Number(shader.seed)) ? Number(shader.seed) : 3,
        roughness: shader.roughness == null || !Number.isFinite(Number(shader.roughness))
          ? null
          : Number(shader.roughness),
        color: /^#[0-9a-f]{6}$/i.test(shader.color || '') ? shader.color.toLowerCase() : '#b08968',
        imperfection: Number.isFinite(Number(shader.imperfection))
          ? Number(shader.imperfection)
          : 0,
      },
    });
  }
  if (!hiddenElements.length && !groups.length) return null;
  return { groups, hiddenElements };
}

function applyFacadeModelState(model) {
  if (!model) return;
  const groups = state.elementGroups || [];
  const byKey = new Map();
  const byLabel = new Map();
  for (const group of groups) {
    if (group?.key) byKey.set(group.key, group);
    if (group?.label && !byLabel.has(group.label)) byLabel.set(group.label, group);
  }

  let shadersChanged = false;
  for (const saved of model.groups || []) {
    const group = byKey.get(saved.key) || byLabel.get(saved.label);
    if (!group) continue;
    group.shader = { ...defaultGroupShaderState(), ...saved.shader };
    applyGroupShader(group, { rebuild: false });
    shadersChanged = true;
  }
  if (shadersChanged) rebuildModelBatchesForMaterials();

  const hidden = new Set();
  for (const saved of model.hiddenElements || []) {
    const group = byKey.get(saved.group) || byLabel.get(saved.groupLabel);
    const candidates = group ? (group.elements || []) : (state.elements || []);
    for (const element of candidates) {
      const label = element.displayName || element.name || '';
      if ((saved.displayName && label === saved.displayName)
        || (saved.name && element.name === saved.name)) {
        hidden.add(element);
      }
    }
  }
  if (!hidden.size) return;
  for (const element of hidden) {
    setElementVisible(element, false);
  }
  for (const group of groups) syncGroupState(group);
  updateVisibilitySummary();
  if (typeof refreshSelectionUI === 'function') refreshSelectionUI();
}

function legacyFacadeRowWorld(params) {
  const rotation = facadeRowRotationQuaternion(params);
  const origin = new THREE.Vector3().fromArray(params.origin || [0, 0, 0]);
  if (Array.isArray(params.rotationPivot) && params.rotationPivot.length === 3) {
    const pivot = new THREE.Vector3().fromArray(params.rotationPivot);
    origin.sub(pivot).applyQuaternion(rotation).add(pivot);
  }
  const axis = (values, fallback) => new THREE.Vector3()
    .fromArray(Array.isArray(values) ? values : fallback)
    .applyQuaternion(rotation)
    .normalize();
  return {
    origin,
    axisX: axis(params.axisX, [1, 0, 0]),
    axisY: axis(params.axisY, [0, 1, 0]),
    axisZ: axis(params.axisZ, [0, 0, 1]),
  };
}

// Older saved projects did not serialize Firsthaube capBendPos/capBendNeg.
// Recover the wing bends from the saved roof rows so those projects open with
// the cap fitted to both pitches instead of the raw 45-degree profile.
function recoverLegacyFirsthaubeBends(rows) {
  const firsthaubes = rows.filter((row) => (
    row.elementId === 'firsthaube'
    && row.kind === 'blende'
    && row.capBendPos == null
    && row.capBendNeg == null
  ));
  if (!firsthaubes.length) return;
  const roofs = rows
    .filter((row) => row.kind === 'roof' && row.elementId === 'trapezblech')
    .map((row) => ({ row, ...legacyFacadeRowWorld(row) }));
  if (!roofs.length) return;
  const depth = Number(state.facadeGeometries?.trapezblech?.base?.depth) || 0;

  for (const fiParams of firsthaubes) {
    const fi = legacyFacadeRowWorld(fiParams);
    let bestPositive = null;
    let bestNegative = null;
    for (const roof of roofs) {
      const normal = roof.axisZ;
      if (!(normal.y > 0.2)) continue;
      if (Math.abs(normal.dot(fi.axisX)) > 0.35) continue;
      const alongY = normal.dot(fi.axisY);
      const alongZ = normal.dot(fi.axisZ);
      if (!(alongY > 0.15) || Math.abs(alongZ) < 1e-4) continue;
      const planeOffset = roof.origin.dot(normal) + depth;
      const dist = Math.abs(fi.origin.dot(normal) - planeOffset);
      if (dist > 0.15) continue;
      const local = fi.origin.clone().sub(roof.origin);
      const alongX = local.dot(roof.axisX);
      if (alongX < -0.75 || alongX > Number(roof.row.width) + 0.75) continue;
      const alongSlope = local.dot(roof.axisY);
      if (alongSlope < -0.75 || alongSlope > Number(roof.row.length) + 0.75) continue;
      const candidate = { alongY, alongZ, dist };
      if (alongZ >= 0) {
        if (!bestPositive || dist < bestPositive.dist) bestPositive = candidate;
      } else if (!bestNegative || dist < bestNegative.dist) {
        bestNegative = candidate;
      }
    }
    if (bestPositive && bestNegative) {
      fiParams.capBendPos = Math.atan(Math.abs(bestPositive.alongZ) / bestPositive.alongY)
        - Math.PI / 4;
      fiParams.capBendNeg = Math.PI / 4
        - Math.atan(Math.abs(bestNegative.alongZ) / bestNegative.alongY);
      fiParams.centeredTopCap = true;
      fiParams.sheetTrim = true;
    }
  }
}

function createFacadeSnapshot() {
  const sidewalks = captureSidewalksForPayload();
  if (!state.facadeRows.length && !sidewalks.length) return null;
  return createFacadePayload({
    rows: facadeSaveRows(),
    color: state.facadeColor,
    offset: state.facadeOffset,
    model: captureFacadeModelState(),
    sidewalks,
  });
}

async function restoreFacadeProject(facade, options = {}) {
  let payload = null;
  try {
    payload = normalizeFacadePayload(facade);
  } catch (error) {
    console.warn('Could not read the saved facade', error);
    toast(t('facadeRestoreFailed'), 'warn', 4200);
    return { rows: 0, sheets: 0, skipped: 0 };
  }

  await loadFacadeElements();
  const elementsById = new Map((state.facadeElements || []).map((element) => [element.id, element]));
  const neededIds = [...new Set(payload.rows.map((row) => row.elementId))]
    .filter((id) => elementsById.has(id));
  const total = neededIds.length;
  const loadedElements = new Set();
  const validRows = [];
  let skipped = 0;

  for (const row of payload.rows) {
    const element = elementsById.get(row.elementId);
    if (!element) {
      skipped += 1;
      continue;
    }
    if (!loadedElements.has(element.id)) {
      options.onProgress?.({ loaded: loadedElements.size, total, elementId: element.id });
      try {
        await ensureFacadeElement(element);
        loadedElements.add(element.id);
        options.onProgress?.({ loaded: loadedElements.size, total, elementId: element.id });
      } catch (error) {
        console.warn('Could not load a facade element', error);
        skipped += 1;
        continue;
      }
    }
    validRows.push(row);
  }

  const restoredSidewalks = restoreSidewalksFromPayload(payload.sidewalks || []);
  if (!validRows.length) {
    if (payload.rows.length) toast(t('facadeRestorePartial'), 'warn', 4200);
    return { rows: 0, sheets: 0, skipped, sidewalks: restoredSidewalks };
  }

  if (!(state.facadeConcreteTargets || []).length) prepareFacadeTargets();
  applyFacadeModelState(payload.model);
  recoverLegacyFirsthaubeBends(validRows);
  if (payload.preserveBottoms !== true) refreshFacadeCurbBottoms(validRows);

  state.facadeColor = payload.color;
  state.facadeOffset = payload.offset;
  rebuildFacadeRows(validRows, { openPanel: false });
  const sheets = state.facadeSheets.length;
  toast(t('facadeRestored', { n: sheets }), 'info', 2400);
  if (skipped > 0) toast(t('facadeRestorePartial'), 'warn', 4200);
  return { rows: validRows.length, sheets, skipped };
}

async function captureFacadeThumbnail({ projectName = '' } = {}) {
  if (!state.hasModel) {
    throw new Error('A model is required to capture a facade thumbnail.');
  }

  const width = 800;
  const height = 500;
  const saved = {
    aspect: camera.aspect,
    position: camera.position.clone(),
    quaternion: camera.quaternion.clone(),
    target: controls.target.clone(),
    pixelRatio: renderer.getPixelRatio(),
    stageVisible: stageGroup.visible,
    gridVisible: gridHelper ? gridHelper.visible : null,
    decoVisible: decoGroup.visible,
    hoverVisible: hoverHighlightGroup.visible,
    selectionVisible: facadeSelectionGroup.visible,
    markerVisible: state.facadeMarker ? state.facadeMarker.visible : null,
    elementSelectionVisible: selectionOutline.visible,
    elementTintVisible: selectionTint.visible,
    walkGroundVisible: walkGround.visible,
    walkShadowVisible: walkShadow.visible,
    rulerGroupVisible: rulerGroup.visible,
    rulerCursorVisible: rulerCursor.visible,
    rulerPreviewVisible: rulerPreviewGroup.visible,
    rulerGuideVisible: rulerGuideGroup.visible,
  };

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('A 2D canvas is required to capture a facade thumbnail.');

  try {
    stageGroup.visible = false;
    decoGroup.visible = false;
    hoverHighlightGroup.visible = false;
    facadeSelectionGroup.visible = false;
    selectionOutline.visible = false;
    selectionTint.visible = false;
    walkGround.visible = false;
    walkShadow.visible = false;
    rulerGroup.visible = false;
    rulerCursor.visible = false;
    rulerPreviewGroup.visible = false;
    rulerGuideGroup.visible = false;
    if (gridHelper) gridHelper.visible = false;
    if (state.facadeMarker) state.facadeMarker.visible = false;

    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    resizeGraphicsComposer();
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const fit = computeFit();
    camera.position.copy(fit.position);
    controls.target.copy(fit.target);
    camera.lookAt(fit.target);
    controls.update();
    renderFrame();

    drawThumbnailBackground(context, width, height);
    context.drawImage(renderer.domElement, 0, 0, width, height);
    drawThumbnailVignette(context, width, height);
  } finally {
    camera.aspect = saved.aspect;
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    controls.target.copy(saved.target);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(saved.pixelRatio);
    onResize();
    stageGroup.visible = saved.stageVisible;
    decoGroup.visible = saved.decoVisible;
    hoverHighlightGroup.visible = saved.hoverVisible;
    facadeSelectionGroup.visible = saved.selectionVisible;
    selectionOutline.visible = saved.elementSelectionVisible;
    selectionTint.visible = saved.elementTintVisible;
    walkGround.visible = saved.walkGroundVisible;
    walkShadow.visible = saved.walkShadowVisible;
    rulerGroup.visible = saved.rulerGroupVisible;
    rulerCursor.visible = saved.rulerCursorVisible;
    rulerPreviewGroup.visible = saved.rulerPreviewVisible;
    rulerGuideGroup.visible = saved.rulerGuideVisible;
    if (gridHelper && saved.gridVisible !== null) gridHelper.visible = saved.gridVisible;
    if (state.facadeMarker && saved.markerVisible !== null) state.facadeMarker.visible = saved.markerVisible;
    controls.update();
  }

  return canvasToJpeg(canvas, projectName);
}

function drawThumbnailBackground(context, width, height) {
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
}

function drawThumbnailVignette(context, width, height) {
  const vignette = context.createRadialGradient(
    width / 2, height / 2, Math.min(width, height) * 0.32,
    width / 2, height / 2, Math.max(width, height) * 0.78,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, .55)');
  context.fillStyle = vignette;
  context.fillRect(0, 0, width, height);
}

function canvasToJpeg(canvas, projectName) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error(`Could not render the thumbnail for "${projectName || 'project'}".`));
    }, 'image/jpeg', 0.85);
  });
}

async function ensureFacadeElement(element = null) {
  const target = element || facadeDefaultElement;
  const cached = state.facadeGeometries?.[target.id];
  if (cached) {
    state.facadeGeometry = cached.geometry;
    state.facadeBase = cached.base;
    state.facadeMaterial = cached.material;
    state.facadeGeometryId = target.id;
    return true;
  }
  if (state.facadeLoadPromise && state.facadeLoadingId === target.id) {
    return state.facadeLoadPromise;
  }

  state.facadeLoadingId = target.id;
  state.facadeLoadPromise = (async () => {
    const response = await fetch(target.obj);
    if (!response.ok) throw new Error('Facade element is unavailable');

    const text = await response.text();
    const object = new OBJLoader().parse(text);
    let mesh = null;
    object.traverse((child) => {
      if (!mesh && child.isMesh) mesh = child;
    });
    if (!mesh) throw new Error('Facade element has no mesh');

    const geometry = mesh.geometry.clone();
    const sourceMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const materialNames = sourceMaterials.map((material, index) => (
      String(material?.name || '').trim() || `Material ${index + 1}`
    ));
    if (Number.isFinite(Number(target.rotateY)) && Number(target.rotateY) !== 0) {
      geometry.rotateY(THREE.MathUtils.degToRad(Number(target.rotateY)));
    }
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (!box || box.isEmpty()) throw new Error('Facade element has no bounds');
    const anchorTop = target.anchor === 'top';
    geometry.translate(
      -box.min.x,
      anchorTop ? -box.max.y : -box.min.y,
      anchorTop ? 0 : -box.min.z,
    );
    if (target.flipDepth === true) {
      // Turn the profile around so its wide flat face becomes the local z=0
      // mounting plane. A half turn keeps the triangle winding correct.
      const width = box.max.x - box.min.x;
      const depth = box.max.z - box.min.z;
      geometry.rotateY(Math.PI);
      geometry.translate(width, 0, depth);
    }
    geometry.computeBoundingBox();
    geometry.computeVertexNormals();

    const base = {
      width: box.max.x - box.min.x,
      height: box.max.y - box.min.y,
      depth: box.max.z - box.min.z,
      anchorTop,
      seatOffset: Number(target.seatOffset) || 0,
    };
    const material = createFacadeMaterial({
      color: new THREE.Color(state.facadeColor),
      roughness: facadeMetalRoughness(target),
      dithering: true,
    });

    const textures = {};
    const textureJobs = [];
    for (const definition of target.materials || []) {
      const key = definition?.id || definition?.name;
      if (key && typeof definition.texture === 'string' && definition.texture) {
        textureJobs.push([key, definition.texture]);
      }
    }
    if (typeof target.texture === 'string' && target.texture) {
      textureJobs.push(['__default__', target.texture]);
    }
    if (textureJobs.length) {
      const textureLoader = new THREE.TextureLoader();
      await Promise.all(textureJobs.map(async ([key, url]) => {
        const texture = await textureLoader.loadAsync(url);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = Math.max(1, renderer?.capabilities?.getMaxAnisotropy?.() || 1);
        texture.needsUpdate = true;
        textures[key] = texture;
      }));
    }

    state.facadeGeometries[target.id] = {
      geometry,
      base,
      material,
      materialNames,
      materials: Array.isArray(target.materials) ? target.materials : [],
      textures,
    };
    state.facadeGeometry = geometry;
    state.facadeBase = base;
    state.facadeMaterial = material;
    state.facadeGeometryId = target.id;

    return true;
  })();

  try {
    return await state.facadeLoadPromise;
  } catch (error) {
    state.facadeLoadPromise = null;
    state.facadeLoadingId = null;
    throw error;
  }
}

async function enterFacadeMode() {
  if (state.viewOnly) return;
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }

  try {
    await ensureFacadeElement(state.facadeElement || facadeDefaultElement);
  } catch (error) {
    console.error('Facade element failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }

  if (state.walkMode) exitWalkMode();
  if (state.rulerMode) exitRulerMode();
  if (state.sidewalkMode) exitSidewalkMode();
  setHideMode(false, false);
  clearSelection();
  state.facadeWallManualMode = false;
  state.facadeWallManualStage = 'first';
  state.facadeWallManual = null;
  clearFacadeManualWallPreview();
  hideFacadeManualHeightPanel();
  state.facadeRoofManualMode = false;
  state.facadeRoofManualStage = 'eave-first';
  state.facadeRoofManual = null;
  clearFacadeManualRoofPreview();
  state.facadeTopCapManualMode = false;
  state.facadeTopCapManualStage = 'first';
  state.facadeTopCapManual = null;
  clearFacadeManualTopCapPreview();
  state.facadeCutMode = false;
  state.facadeCutKind = 'plane';
  state.facadeCutStage = 'plane';
  state.facadeCutRow = null;
  state.facadeCutPlane = null;
  state.facadeOpeningCutPoints = [];
  state.facadeTwoPlaneCutPlanes = [];
  clearFacadeWallCutPreview();
  state.facadeGatesMode = false;
  state.facadeGateFirst = null;
  state.facadeCapFlip = false;
  clearFacadeGatePreview();

  state.facadeRoofMode = state.facadeElement?.placement === 'roof';
  state.facadeBaseMode = state.facadeElement?.placement === 'base';
  state.facadeBlendeMode = state.facadeElement?.placement === 'blende';
  state.facadeCapMode = state.facadeElement?.placement === 'cap';
  state.facadeSheetTrimMode = state.facadeElement?.placement === 'sheet';
  state.facadeSheetTrimPending = null;
  state.facadeUnderMode = state.facadeElement?.placement === 'under';
  const facadeDetailPlacement = state.facadeElement?.placement === 'detail';
  const facadeDetailMode = state.facadeElement?.detailMode;
  state.facadeDetailFrameMode = facadeDetailPlacement
    && facadeDetailMode !== 'span'
    && facadeDetailMode !== 'span-all'
    && facadeDetailMode !== 'side4'
    && facadeDetailMode !== 'torblechkappe'
    && facadeDetailMode !== 'torblende-senkrecht'
    && facadeDetailMode !== 'outer-corner'
    && facadeDetailMode !== 'gates';
  state.facadeDetailSpanMode = facadeDetailPlacement && facadeDetailMode === 'span';
  state.facadeDetailRunMode = facadeDetailPlacement && facadeDetailMode === 'span-all';
  state.facadeDetail4Mode = facadeDetailPlacement && facadeDetailMode === 'side4';
  state.facadeTorblechMode = facadeDetailPlacement && facadeDetailMode === 'torblechkappe';
  state.facadeTorblendeMode = facadeDetailPlacement && facadeDetailMode === 'torblende-senkrecht';
  state.facadeOuterCornerMode = facadeDetailPlacement && facadeDetailMode === 'outer-corner';
  state.facadeGatesMode = facadeDetailPlacement && facadeDetailMode === 'gates';
  state.facadeCornerStart = null;
  state.facadeGateFirst = null;
  if (state.facadeOuterCornerMode) clearFacadeSheetOutline();
  if (!state.facadeGatesMode) clearFacadeGatePreview();
  state.facadeMode = true;
  state.facadeStage = 'first';
  state.facadeStart = null;
  if (state.facadeBaseMode) {
    let lastBase = null;
    state.facadeRows.forEach((row, index) => {
      if (!facadeRowHasVisibleSheet(row)) return;
      if (row.params?.kind === 'base') lastBase = index;
    });
    state.facadeBaseHandleRow = lastBase;
  }
  if (state.facadeBlendeMode) {
    let lastBlende = null;
    state.facadeRows.forEach((row, index) => {
      if (!facadeRowHasVisibleSheet(row)) return;
      if (row.params?.kind === 'blende' && !row.params.strip) lastBlende = index;
    });
    state.facadeBlendeHandleRow = lastBlende;
  }
  updateFacadeBaseHandle();
  updateFacadeBlendeHandle();
  clearFacadeMarker();
  rulerGroup.visible = true;
  document.body.classList.add('facade-mode');
  updateFacadeHud();
}

function exitFacadeMode() {
  if (!state.facadeMode) return;
  if (state.facadeChangeAdjust) cancelFacadeChangeAdjust();
  if (state.facadeBlendeDrag) cancelFacadeBlendeDrag();
  state.facadeWallManualMode = false;
  state.facadeWallManualStage = 'first';
  state.facadeWallManual = null;
  clearFacadeManualWallPreview();
  hideFacadeManualHeightPanel();
  state.facadeRoofManualMode = false;
  state.facadeRoofManualStage = 'eave-first';
  state.facadeRoofManual = null;
  clearFacadeManualRoofPreview();
  state.facadeTopCapManualMode = false;
  state.facadeTopCapManualStage = 'first';
  state.facadeTopCapManual = null;
  clearFacadeManualTopCapPreview();
  state.facadeCutMode = false;
  state.facadeCutKind = 'plane';
  state.facadeCutStage = 'plane';
  state.facadeCutRow = null;
  state.facadeCutPlane = null;
  state.facadeOpeningCutPoints = [];
  state.facadeTwoPlaneCutPlanes = [];
  clearFacadeWallCutPreview();
  state.facadeMode = false;
  if (Number.isInteger(state.facadeWallHandleRow)) {
    updateFacadeWallHandle(state.facadeWallHandleRow);
  }
  if (Number.isInteger(state.facadeRoofHandleRow)) {
    updateFacadeRoofHandle(state.facadeRoofHandleRow);
  }
  state.facadeRoofMode = false;
  state.facadeBaseMode = false;
  state.facadeBlendeMode = false;
  state.facadeCapMode = false;
  state.facadeSheetTrimMode = false;
  state.facadeSheetTrimPending = null;
  state.facadeUnderMode = false;
  state.facadeDetailFrameMode = false;
  state.facadeDetailSpanMode = false;
  state.facadeDetailRunMode = false;
  state.facadeDetail4Mode = false;
  state.facadeTorblechMode = false;
  state.facadeTorblendeMode = false;
  const wasCornerPlacement = state.facadeOuterCornerMode || Boolean(state.facadeCornerStart);
  state.facadeOuterCornerMode = false;
  state.facadeCornerStart = null;
  state.facadeGatesMode = false;
  state.facadeGateFirst = null;
  clearFacadeGatePreview();
  if (wasCornerPlacement) clearFacadeSheetOutline();
  state.facadeBaseDrag = null;
  state.facadeStage = 'first';
  state.facadeStart = null;
  clearFacadeMarker();
  clearHoverHighlight();
  rulerCursor.visible = false;
  if (!state.rulerMode) rulerGroup.visible = false;
  document.body.classList.remove('facade-mode');
  updateFacadeHud();
}

function facadePlaneCandidate(hit) {
  if (!hit?.normal) return null;
  const normal = hit.normal.clone();
  normal.y = 0;
  if (normal.lengthSq() < 1e-8) return null;
  normal.normalize();
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, hit.point);
  const project = (point) => {
    const projected = point.clone();
    projected.addScaledVector(normal, -plane.distanceToPoint(projected));
    return projected;
  };
  return {
    normal,
    plane,
    project,
    cameraDistance: Math.abs(plane.distanceToPoint(camera.position)),
  };
}

let facadeManualWallPreview = null;
let facadeManualWallPreviewAt = 0;

function clearFacadeManualWallPreview() {
  if (!facadeManualWallPreview) return;
  facadeManualWallPreview.removeFromParent();
  facadeManualWallPreview.traverse((object) => {
    object.geometry?.dispose?.();
    if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose?.());
    else object.material?.dispose?.();
  });
  facadeManualWallPreview = null;
}

let facadeManualRoofPreview = null;
let facadeManualRoofPreviewAt = 0;

function clearFacadeManualRoofPreview() {
  if (!facadeManualRoofPreview) return;
  facadeManualRoofPreview.removeFromParent();
  facadeManualRoofPreview.traverse((object) => {
    object.geometry?.dispose?.();
    if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose?.());
    else object.material?.dispose?.();
  });
  facadeManualRoofPreview = null;
}

function updateFacadeManualRoofPreview(eaveFrame, roofFrame, force = false) {
  if (!eaveFrame && !roofFrame) {
    clearFacadeManualRoofPreview();
    return;
  }
  const now = performance.now();
  if (!force && now - facadeManualRoofPreviewAt < 30) return;
  facadeManualRoofPreviewAt = now;
  clearFacadeManualRoofPreview();

  const group = new THREE.Group();
  group.name = 'Facade manual roof preview';
  group.renderOrder = 1004;
  const points = [];
  if (roofFrame) {
    const a = roofFrame.origin.clone();
    const b = a.clone().addScaledVector(roofFrame.axisX, roofFrame.width);
    const c = b.clone().addScaledVector(roofFrame.axisY, roofFrame.length);
    const d = a.clone().addScaledVector(roofFrame.axisY, roofFrame.length);
    points.push(a, b, c, a, c, d);
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const fill = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color: 0x67beff,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    fill.renderOrder = 1004;
    group.add(fill);
  }
  const linePoints = roofFrame
    ? (() => {
      const a = roofFrame.origin.clone();
      const b = a.clone().addScaledVector(roofFrame.axisX, roofFrame.width);
      const c = b.clone().addScaledVector(roofFrame.axisY, roofFrame.length);
      const d = a.clone().addScaledVector(roofFrame.axisY, roofFrame.length);
      return [a, b, b, c, c, d, d, a];
    })()
    : [eaveFrame.startPoint.clone(), eaveFrame.endPoint.clone()];
  const lineGeometry = new THREE.BufferGeometry().setFromPoints(linePoints);
  const lines = new THREE.LineSegments(
    lineGeometry,
    new THREE.LineBasicMaterial({
      color: 0x9bdcff,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      toneMapped: false,
    }),
  );
  lines.renderOrder = 1005;
  group.add(lines);
  facadeManualRoofPreview = group;
  scene.add(group);
}

function pickFacadeManualWallPoint(clientX, clientY) {
  return pickFacadePoint(clientX, clientY, { anyElementFirst: true })
    || pickFacadeBasePoint(clientX, clientY);
}

function pickFacadeManualRoofPoint(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;
  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  facadeRaycaster.near = 0;
  facadeRaycaster.far = 1e6;
  const targets = elementPickTargets();
  if (!targets.length) return null;
  const hits = facadeRaycaster.intersectObjects(targets, true);
  for (const rawHit of hits) {
    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;
    const snapped = snapRulerPointDetailed(resolved, clientX, clientY);
    const normal = resolved.face.normal.clone()
      .applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld))
      .normalize();
    return {
      point: snapped.point?.clone?.() || rawHit.point.clone(),
      normal,
      element: facadeElementForHit(rawHit),
      hit: resolved,
      kind: snapped.kind || 'surface',
    };
  }
  return null;
}

function facadeManualRoofEaveFrame(startHit, endHit) {
  if (!startHit?.point || !endHit?.point) return null;
  const raw = new THREE.Vector3(endHit.point.x - startHit.point.x, 0, endHit.point.z - startHit.point.z);
  const width = raw.length();
  if (width < 0.25) return null;
  const axisX = raw.normalize();
  const eaveY = (startHit.point.y + endHit.point.y) / 2;
  const startPoint = new THREE.Vector3(startHit.point.x, eaveY, startHit.point.z);
  const endPoint = new THREE.Vector3(endHit.point.x, eaveY, endHit.point.z);
  return { axisX, width, eaveY, startPoint, endPoint };
}

function projectFacadeManualRoofSlopePoint(eaveFrame, clientX, clientY) {
  if (!eaveFrame) return null;
  const mid = eaveFrame.startPoint.clone()
    .addScaledVector(eaveFrame.axisX, eaveFrame.width / 2);
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
    eaveFrame.axisX.clone().normalize(),
    mid,
  );
  const ray = facadePointerRay(clientX, clientY);
  if (!ray) return null;
  const point = ray.intersectPlane(plane, new THREE.Vector3());
  if (!point) return null;
  return {
    point,
    normal: new THREE.Vector3(0, 1, 0),
    element: null,
    kind: 'plane',
  };
}

function facadeManualRoofFrame(eaveFrame, slopeHit) {
  if (!eaveFrame || !slopeHit?.point) return null;
  const mid = eaveFrame.startPoint.clone()
    .addScaledVector(eaveFrame.axisX, eaveFrame.width / 2);
  const slopeVector = slopeHit.point.clone().sub(mid);
  slopeVector.addScaledVector(eaveFrame.axisX, -slopeVector.dot(eaveFrame.axisX));
  if (slopeVector.lengthSq() < 0.09) return null;
  const length = slopeVector.length();
  const axisY = slopeVector.clone().normalize();
  let axisX = eaveFrame.axisX.clone();
  let axisZ = new THREE.Vector3().crossVectors(axisX, axisY).normalize();
  let origin = eaveFrame.startPoint.clone();
  const outward = slopeHit.normal?.clone?.();
  const flip = outward && outward.lengthSq() > 1e-6
    ? axisZ.dot(outward) < 0
    : axisZ.y < 0;
  if (flip) {
    axisX.negate();
    axisZ.negate();
    origin = eaveFrame.endPoint.clone();
  }
  return {
    origin,
    axisX,
    axisY,
    axisZ,
    width: eaveFrame.width,
    length,
    eaveFrame,
  };
}

function projectFacadeManualSecondPoint(startHit, clientX, clientY) {
  if (!startHit?.normal) return null;
  const ray = facadePointerRay(clientX, clientY);
  if (!ray) return null;
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
    startHit.normal.clone().normalize(),
    startHit.point,
  );
  const point = ray.intersectPlane(plane, new THREE.Vector3());
  if (!point) return null;
  return {
    point,
    normal: startHit.normal.clone(),
    element: startHit.element,
    kind: 'plane',
    hit: null,
  };
}

function facadeManualWallFrame(startHit, endHit) {
  const candidates = [];
  for (const source of [startHit, endHit]) {
    const candidate = facadePlaneCandidate(source);
    if (!candidate) continue;
    if (candidates.some((existing) => (
      Math.abs(existing.plane.distanceToPoint(source.point)) < 0.01
      && Math.abs(existing.normal.dot(candidate.normal)) > 0.999
    ))) continue;
    const first = candidate.project(startHit.point);
    const second = candidate.project(endHit.point);
    const raw = second.clone().sub(first);
    raw.y = 0;
    const length = raw.length();
    if (length < 0.2) continue;
    candidates.push({ ...candidate, first, second, raw, length });
  }
  const best = candidates
    .sort((a, b) => b.length - a.length || a.cameraDistance - b.cameraDistance)[0];
  if (!best) return null;

  const up = new THREE.Vector3(0, 1, 0);
  const axisZ = best.normal.clone().normalize();
  const axisX = best.raw.clone().normalize();
  let startPoint = best.first.clone();
  let endPoint = best.second.clone();
  if (axisX.clone().cross(up).dot(axisZ) < 0) {
    axisX.negate();
    [startPoint, endPoint] = [endPoint, startPoint];
  }
  const origin = new THREE.Vector3(startPoint.x, 0, startPoint.z)
    .addScaledVector(axisZ, FACADE_WALL_STANDOFF);
  const minY = Math.min(startPoint.y, endPoint.y);
  origin.y = minY;
  return {
    startPoint,
    endPoint,
    axisX,
    axisZ,
    length: best.length,
    origin,
    minY,
    bottomProfile: [
      { t: 0, y: startPoint.y },
      { t: best.length, y: endPoint.y },
    ],
  };
}

function updateFacadeManualWallPreview(frame, height, force = false) {
  if (!frame) {
    clearFacadeManualWallPreview();
    return;
  }
  const now = performance.now();
  if (!force && now - facadeManualWallPreviewAt < 30) return;
  facadeManualWallPreviewAt = now;
  clearFacadeManualWallPreview();

  const bottomAt = (t) => new THREE.Vector3(
    frame.origin.x + frame.axisX.x * t,
    facadeBottomAt(frame.bottomProfile, t, frame.minY),
    frame.origin.z + frame.axisX.z * t,
  );
  const b0 = bottomAt(0);
  const b1 = bottomAt(frame.length);
  const t0 = b0.clone().add(new THREE.Vector3(0, height, 0));
  const t1 = b1.clone().add(new THREE.Vector3(0, height, 0));

  const group = new THREE.Group();
  group.name = 'Facade manual wall preview';
  group.renderOrder = 1004;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    b0.x, b0.y, b0.z,
    b1.x, b1.y, b1.z,
    t1.x, t1.y, t1.z,
    b0.x, b0.y, b0.z,
    t1.x, t1.y, t1.z,
    t0.x, t0.y, t0.z,
  ], 3));
  const fill = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: 0x67beff,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  fill.renderOrder = 1004;
  group.add(fill);

  const linePoints = [
    b0, b1, t0, t1, b0, t0, b1, t1,
  ];
  const seam = Math.max(0.5, Number(state.facadeElement?.effectiveWidth) || 1.035);
  const seams = Math.min(200, Math.floor(frame.length / seam));
  for (let index = 1; index < seams; index += 1) {
    const t = index * seam;
    const bottom = bottomAt(t);
    const top = bottom.clone().add(new THREE.Vector3(0, height, 0));
    linePoints.push(bottom, top);
  }
  const positions = [];
  for (let index = 0; index < linePoints.length; index += 1) {
    const point = linePoints[index];
    positions.push(point.x, point.y, point.z);
  }
  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const lines = new THREE.LineSegments(
    lineGeometry,
    new THREE.LineBasicMaterial({
      color: 0x9bdcff,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      toneMapped: false,
    }),
  );
  lines.renderOrder = 1005;
  group.add(lines);

  facadeManualWallPreview = group;
  scene.add(group);
}

function facadeManualHeightFromWorld(frame, point) {
  const t = THREE.MathUtils.clamp(
    (point.x - frame.origin.x) * frame.axisX.x
      + (point.z - frame.origin.z) * frame.axisX.z,
    0,
    frame.length,
  );
  const bottom = facadeBottomAt(frame.bottomProfile, t, frame.minY);
  return THREE.MathUtils.clamp(point.y - bottom, 0.2, 20);
}

function syncFacadeManualHeightInput() {
  if (!dom.facadeHeightInput) return;
  if (document.activeElement === dom.facadeHeightInput) return;
  dom.facadeHeightInput.value = String(Math.round(state.facadeWallManualHeight * 1000));
}

function setFacadeManualWallHeight(value, syncInput = true) {
  const height = THREE.MathUtils.clamp(Number(value) || 0.2, 0.2, 20);
  state.facadeWallManualHeight = height;
  const frame = state.facadeWallManual?.frame || state.facadeWallManual?.previewFrame;
  if (frame) updateFacadeManualWallPreview(frame, height, true);
  if (syncInput) syncFacadeManualHeightInput();
  updateFacadeHud();
}

function showFacadeManualHeightPanel() {
  if (!dom.facadeHeightPanel) return;
  dom.facadeHeightLabel.textContent = t('facadeWallManualHeightLabel');
  dom.facadeHeightUnit.textContent = t('facadeOffsetUnit');
  dom.btnFacadeHeightApply.textContent = t('facadeWallManualHeightApply');
  dom.facadeHeightPanel.hidden = false;
  syncFacadeManualHeightInput();
}

function hideFacadeManualHeightPanel() {
  if (dom.facadeHeightPanel) dom.facadeHeightPanel.hidden = true;
}

function updateFacadeManualWallPointer(clientX, clientY, hit) {
  if (!state.facadeWallManualMode || !state.facadeWallManual) return;
  const stage = state.facadeWallManualStage;
  if (stage === 'second') {
    const endHit = hit || projectFacadeManualSecondPoint(
      state.facadeWallManual.startHit,
      clientX,
      clientY,
    );
    if (!endHit) return;
    const frame = facadeManualWallFrame(state.facadeWallManual.startHit, endHit);
    if (!frame) return;
    state.facadeWallManual.previewFrame = frame;
    updateFacadeManualWallPreview(frame, state.facadeWallManualHeight);
    return;
  }
  if (stage === 'height') {
    const frame = state.facadeWallManual.frame;
    if (!frame) return;
    let point = hit?.point || null;
    if (!point) {
      const ray = facadePointerRay(clientX, clientY);
      if (!ray) return;
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        frame.axisZ,
        frame.origin,
      );
      point = ray.intersectPlane(plane, new THREE.Vector3());
    }
    if (!point) return;
    const height = facadeManualHeightFromWorld(frame, point);
    state.facadeWallManualHeight = height;
    syncFacadeManualHeightInput();
    updateFacadeManualWallPreview(frame, height, true);
    updateFacadeHud();
  }
}

function handleFacadeManualWallClick(clientX, clientY) {
  const stage = state.facadeWallManualStage;
  if (stage === 'height') {
    const frame = state.facadeWallManual?.frame;
    if (!frame) return;
    const hit = pickFacadeManualWallPoint(clientX, clientY);
    if (hit) {
      state.facadeWallManualHeight = facadeManualHeightFromWorld(frame, hit.point);
    }
    confirmFacadeManualWall();
    return;
  }

  let hit = pickFacadeManualWallPoint(clientX, clientY);
  if (!hit && stage === 'second' && state.facadeWallManual?.startHit) {
    hit = projectFacadeManualSecondPoint(
      state.facadeWallManual.startHit,
      clientX,
      clientY,
    );
  }
  if (!hit) {
    toast(t('facadeNoHit'), 'info', 2200);
    return;
  }

  if (stage === 'first') {
    state.facadeWallManual = { startHit: hit };
    state.facadeWallManualStage = 'second';
    state.facadeStage = 'second';
    setFacadeMarker(hit.point);
    updateFacadeHud();
    return;
  }

  if (!state.facadeWallManual?.startHit) {
    state.facadeWallManualStage = 'first';
    state.facadeStage = 'first';
    updateFacadeHud();
    return;
  }

  const frame = facadeManualWallFrame(state.facadeWallManual.startHit, hit);
  if (!frame) {
    toast(t('facadeWallManualTooShort'), 'info', 2600);
    return;
  }
  state.facadeWallManual.frame = frame;
  state.facadeWallManualStage = 'height';
  state.facadeStage = 'height';
  clearFacadeMarker();
  setFacadeMarker(frame.endPoint);
  showFacadeManualHeightPanel();
  updateFacadeManualWallPreview(frame, state.facadeWallManualHeight, true);
  updateFacadeHud();
}

function confirmFacadeManualWall() {
  const frame = state.facadeWallManual?.frame;
  if (!frame) return;
  const height = THREE.MathUtils.clamp(state.facadeWallManualHeight, 0.2, 20);
  const width = state.facadeElement?.width || state.facadeBase?.width || 1.0839;
  const effectiveWidth = state.facadeElement?.effectiveWidth || 1.035;
  const count = Math.max(1, Math.min(200, Math.ceil((frame.length - width) / effectiveWidth) + 1));
  const params = {
    elementId: state.facadeElement?.id || 'wandtrapezblech',
    origin: [frame.origin.x, frame.minY, frame.origin.z],
    axisX: frame.axisX.toArray(),
    axisY: [0, 1, 0],
    axisZ: frame.axisZ.toArray(),
    bottomY: frame.minY,
    offset: 0,
    color: facadeElementColor(state.facadeElement),
    width,
    height: 1,
    effectiveWidth,
    count,
    length: frame.length,
    manualWall: true,
    manualHeight: height,
    bottomProfile: frame.bottomProfile.map((point) => ({ ...point })),
  };

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeRow(params);
    if (!group) return;
    placed = group.children.length;
    state.facadeRows.push({ group, params });
    state.facadeExpandedRows.add(state.facadeRows.length - 1);
    refreshFacadeSheets(true);
  });

  clearFacadeManualWallPreview();
  hideFacadeManualHeightPanel();
  clearFacadeMarker();
  state.facadeWallManualMode = false;
  state.facadeWallManualStage = 'first';
  state.facadeWallManual = null;
  if (placed > 0) toast(t('facadeWallManualPlaced'), 'info', 2600);
  exitFacadeMode();
}

function cancelFacadeManualWall() {
  clearFacadeManualWallPreview();
  hideFacadeManualHeightPanel();
  clearFacadeMarker();
  state.facadeWallManualMode = false;
  state.facadeWallManualStage = 'first';
  state.facadeWallManual = null;
  exitFacadeMode();
}

async function startFacadeManualWallMode(element) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }
  try {
    await ensureFacadeElement(element);
  } catch (error) {
    console.error('Manual wall element failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  state.facadeElement = element;
  closeFacadeOffset();
  setFacadeOpen(false);
  await enterFacadeMode();
  state.facadeWallManualMode = true;
  state.facadeWallManualStage = 'first';
  state.facadeWallManual = null;
  state.facadeWallManualHeight = THREE.MathUtils.clamp(
    Number(state.facadeWallManualHeight) || 3,
    0.2,
    20,
  );
  state.facadeStage = 'first';
  state.facadeStart = null;
  clearFacadeManualWallPreview();
  hideFacadeManualHeightPanel();
  clearFacadeMarker();
  updateFacadeHud();
}

async function startFacadeManualRoofMode(element) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }
  try {
    await ensureFacadeElement(element);
  } catch (error) {
    console.error('Manual roof element failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  state.facadeElement = element;
  closeFacadeOffset();
  setFacadeOpen(false);
  await enterFacadeMode();
  state.facadeRoofManualMode = true;
  state.facadeRoofManualStage = 'eave-first';
  state.facadeRoofManual = null;
  state.facadeStage = 'first';
  state.facadeStart = null;
  clearFacadeManualRoofPreview();
  clearFacadeMarker();
  updateFacadeHud();
}

function updateFacadeManualRoofPointer(clientX, clientY, hit) {
  const manual = state.facadeRoofManual;
  if (!state.facadeRoofManualMode || !manual) return;
  if (state.facadeRoofManualStage === 'eave-second') {
    let endHit = hit;
    if (!endHit?.point) {
      const ray = facadePointerRay(clientX, clientY);
      if (!ray) return;
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -manual.startHit.point.y);
      const point = ray.intersectPlane(plane, new THREE.Vector3());
      if (!point) return;
      endHit = { point, normal: new THREE.Vector3(0, 1, 0), element: null };
    }
    const eaveFrame = facadeManualRoofEaveFrame(manual.startHit, endHit);
    if (!eaveFrame) return;
    manual.previewFrame = eaveFrame;
    updateFacadeManualRoofPreview(eaveFrame, null);
    return;
  }
  if (state.facadeRoofManualStage === 'slope') {
    const slopeHit = hit?.point
      ? hit
      : projectFacadeManualRoofSlopePoint(manual.eaveFrame, clientX, clientY);
    if (!slopeHit) return;
    const frame = facadeManualRoofFrame(manual.eaveFrame, slopeHit);
    if (!frame) return;
    manual.previewFrame = frame;
    updateFacadeManualRoofPreview(manual.eaveFrame, frame);
  }
}

function handleFacadeManualRoofClick(clientX, clientY) {
  const stage = state.facadeRoofManualStage;
  let hit = pickFacadeManualRoofPoint(clientX, clientY);
  if (!hit && stage === 'slope' && state.facadeRoofManual?.eaveFrame) {
    hit = projectFacadeManualRoofSlopePoint(
      state.facadeRoofManual.eaveFrame,
      clientX,
      clientY,
    );
  }
  if (!hit) {
    toast(t('facadeNoHit'), 'info', 2200);
    return;
  }
  if (stage === 'eave-first') {
    state.facadeRoofManual = { startHit: hit };
    state.facadeRoofManualStage = 'eave-second';
    state.facadeStage = 'second';
    setFacadeMarker(hit.point);
    updateFacadeHud();
    return;
  }
  if (stage === 'eave-second') {
    const manual = state.facadeRoofManual;
    if (!manual?.startHit) {
      state.facadeRoofManualStage = 'eave-first';
      updateFacadeHud();
      return;
    }
    const eaveFrame = facadeManualRoofEaveFrame(manual.startHit, hit);
    if (!eaveFrame) {
      toast(t('facadeRoofManualTooShort'), 'info', 2600);
      return;
    }
    manual.eaveFrame = eaveFrame;
    manual.endHit = hit;
    state.facadeRoofManualStage = 'slope';
    state.facadeStage = 'slope';
    clearFacadeMarker();
    setFacadeMarker(eaveFrame.endPoint);
    updateFacadeManualRoofPreview(eaveFrame, null, true);
    updateFacadeHud();
    return;
  }

  const manual = state.facadeRoofManual;
  if (!manual?.eaveFrame) return;
  const frame = facadeManualRoofFrame(manual.eaveFrame, hit);
  if (!frame) {
    toast(t('facadeRoofManualSlopeBad'), 'info', 2600);
    return;
  }
  manual.frame = frame;
  confirmFacadeManualRoof();
}

function confirmFacadeManualRoof() {
  const frame = state.facadeRoofManual?.frame;
  if (!frame) return;
  const sheetWidth = state.facadeElement?.width || state.facadeBase?.width || 1.08;
  const sheetHeight = state.facadeElement?.height || state.facadeBase?.height || 1;
  const effectiveWidth = state.facadeElement?.effectiveWidth || sheetWidth;
  const params = {
    kind: 'roof',
    elementId: state.facadeElement?.id || 'trapezblech',
    origin: frame.origin.toArray(),
    axisX: frame.axisX.toArray(),
    axisY: frame.axisY.toArray(),
    axisZ: frame.axisZ.toArray(),
    width: frame.width,
    length: frame.length,
    sheetWidth,
    sheetHeight,
    effectiveWidth,
    color: facadeElementColor(state.facadeElement),
    offset: 0,
    bottomY: frame.origin.y,
    gable: false,
    manualRoof: true,
    manualOffset: 0,
  };
  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeRoof(params);
    if (!group) return;
    placed = group.children.length;
    const row = { group, params };
    state.facadeRows.push(row);
    state.facadeExpandedRows.add(state.facadeRows.length - 1);
    refreshFacadeSheets(true);
    const sheet = state.facadeSheets.find((item) => item.row === row);
    if (sheet) selectFacadeSheet(sheet);
  });
  clearFacadeManualRoofPreview();
  clearFacadeMarker();
  state.facadeRoofManualMode = false;
  state.facadeRoofManualStage = 'eave-first';
  state.facadeRoofManual = null;
  if (placed > 0) toast(t('facadeRoofManualPlaced'), 'info', 2600);
  exitFacadeMode();
}

function cancelFacadeManualRoof() {
  clearFacadeManualRoofPreview();
  clearFacadeMarker();
  state.facadeRoofManualMode = false;
  state.facadeRoofManualStage = 'eave-first';
  state.facadeRoofManual = null;
  exitFacadeMode();
}

let facadeManualTopCapPreview = null;
let facadeManualTopCapPreviewAt = 0;

function clearFacadeManualTopCapPreview() {
  if (!facadeManualTopCapPreview) return;
  facadeManualTopCapPreview.removeFromParent();
  facadeManualTopCapPreview.traverse((object) => {
    object.geometry?.dispose?.();
    if (Array.isArray(object.material)) object.material.forEach((material) => material?.dispose?.());
    else object.material?.dispose?.();
  });
  facadeManualTopCapPreview = null;
}

// The upper metal cap is laid on the top face of a wooden member and centered
// across its thickness. A full-length click and the manual two-point mode share
// the same row frame; the manual frame replaces the automatic full extent with
// the snapped distance between the two picked points.
function facadeTopCapAxisZ(axisX, referencePoint, referenceBox = null) {
  const perpendicular = new THREE.Vector3(-axisX.z, 0, axisX.x);
  const front = facadeFrontNormal();
  if (front && Math.abs(perpendicular.dot(front)) > 0.2) {
    if (perpendicular.dot(front) < 0) perpendicular.negate();
  } else {
    const center = referenceBox && !referenceBox.isEmpty()
      ? referenceBox.getCenter(new THREE.Vector3())
      : referencePoint;
    const toCamera = camera.position.clone().sub(center);
    toCamera.y = 0;
    if (perpendicular.dot(toCamera) < 0) perpendicular.negate();
  }
  if (perpendicular.lengthSq() < 1e-8) return null;
  return perpendicular.normalize();
}

// Measures the picked timber itself instead of its world-aligned bounding box:
// the principal horizontal axis is the board direction, so caps follow boards
// rotated at any angle, and the extents along it are the exact board length.
function facadeTopCapBoardFrame(object) {
  if (!object) return null;
  object.updateWorldMatrix(true, true);
  const planar = [];
  let topY = -Infinity;
  const vertex = new THREE.Vector3();
  object.traverse((child) => {
    if (!child.isMesh || !child.geometry?.attributes?.position) return;
    const position = child.geometry.attributes.position;
    for (let index = 0; index < position.count; index += 1) {
      vertex.fromBufferAttribute(position, index).applyMatrix4(child.matrixWorld);
      planar.push({ x: vertex.x, y: vertex.z });
      topY = Math.max(topY, vertex.y);
    }
  });
  if (planar.length < 3) return null;

  // Convex hull (monotone chain).
  const sorted = planar.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [];
  for (const point of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 1e-12) lower.pop();
    lower.push(point);
  }
  const upper = [];
  for (let index = sorted.length - 1; index >= 0; index -= 1) {
    const point = sorted[index];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 1e-12) upper.pop();
    upper.push(point);
  }
  lower.pop();
  upper.pop();
  const hull = lower.concat(upper);
  if (hull.length < 3) return null;

  // Minimum-area enclosing rectangle over the hull edges (rotating calipers).
  let best = null;
  for (let index = 0; index < hull.length; index += 1) {
    const a = hull[index];
    const b = hull[(index + 1) % hull.length];
    const edgeX = b.x - a.x;
    const edgeY = b.y - a.y;
    const edgeLength = Math.hypot(edgeX, edgeY);
    if (edgeLength < 1e-9) continue;
    const ux = edgeX / edgeLength;
    const uy = edgeY / edgeLength;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const point of hull) {
      const u = point.x * ux + point.y * uy;
      const v = -point.x * uy + point.y * ux;
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
    const area = (maxU - minU) * (maxV - minV);
    if (!best || area < best.area) {
      best = { area, ux, uy, minU, maxU, minV, maxV };
    }
  }
  if (!best) return null;

  const alongU = best.maxU - best.minU;
  const alongV = best.maxV - best.minV;
  const axis = alongU >= alongV
    ? new THREE.Vector3(best.ux, 0, best.uy)
    : new THREE.Vector3(-best.uy, 0, best.ux);
  const centerU = (best.minU + best.maxU) / 2;
  const centerV = (best.minV + best.maxV) / 2;
  const center = new THREE.Vector3(
    centerU * best.ux - centerV * best.uy,
    0,
    centerU * best.uy + centerV * best.ux,
  );
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();
  let min = Infinity;
  let max = -Infinity;
  for (const point of planar) {
    const along = point.x * axis.x + point.y * axis.z;
    min = Math.min(min, along);
    max = Math.max(max, along);
  }
  return {
    axis,
    min,
    max,
    length: max - min,
    center,
    topY,
  };
}

function facadeTopCapAutoFrame(hit) {
  const box = hit?.boardBox?.clone?.();
  if (!box || box.isEmpty()) return null;
  const faceNormal = hit.normal?.clone?.() || new THREE.Vector3(0, 1, 0);
  if (faceNormal.lengthSq() < 1e-8) faceNormal.set(0, 1, 0);
  faceNormal.normalize();
  const boxCenter = box.getCenter(new THREE.Vector3());
  if (faceNormal.dot(camera.position.clone().sub(hit.point || boxCenter)) < 0) faceNormal.negate();
  if (Math.abs(faceNormal.y) < 0.6) {
    // Vertical face: the profile wraps the clicked face and runs along its
    // height, so a coping also mounts vertically.
    const axisY = faceNormal.clone();
    const axisX = new THREE.Vector3(0, 1, 0);
    const projX = facadeBoxProjection(box, axisX);
    const length = projX.max - projX.min;
    if (!(length >= 0.2)) return null;
    const axisZ = new THREE.Vector3().crossVectors(axisX, axisY).normalize();
    const origin = new THREE.Vector3()
      .addScaledVector(axisX, projX.min)
      .addScaledVector(axisY, (hit.point || boxCenter).dot(axisY))
      .addScaledVector(axisZ, boxCenter.dot(axisZ));
    return { origin, axisX, axisY, axisZ, length, topY: origin.y, woodWidth: 0 };
  }
  const board = facadeTopCapBoardFrame(hit.hit?.object || hit.element?.object);
  const topY = board
    ? board.topY
    : (Number.isFinite(Number(hit.topY)) ? Number(hit.topY) : box.max.y);
  const size = box.getSize(new THREE.Vector3());
  const seed = board?.axis?.clone?.()
    || hit.longAxis?.clone?.()
    || (size.x >= size.z ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1));
  if (seed.lengthSq() < 1e-8) return null;
  seed.normalize();
  const axisY = new THREE.Vector3(0, 1, 0);
  const center = box.getCenter(new THREE.Vector3());
  const axisZ = facadeTopCapAxisZ(seed, center, box);
  if (!axisZ) return null;
  // Right-handed basis for makeBasis: axisX x axisY = axisZ.
  const axisX = new THREE.Vector3().crossVectors(axisY, axisZ).normalize();
  if (axisX.lengthSq() < 1e-8) return null;
  let min;
  let max;
  let centerZ;
  if (board) {
    const sign = board.axis.dot(axisX) >= 0 ? 1 : -1;
    min = sign > 0 ? board.min : -board.max;
    max = sign > 0 ? board.max : -board.min;
    centerZ = board.center.x * axisZ.x + board.center.z * axisZ.z;
  } else {
    const projX = facadeBoxProjection(box, axisX);
    const projZ = facadeBoxProjection(box, axisZ);
    min = projX.min;
    max = projX.max;
    centerZ = (projZ.min + projZ.max) / 2;
  }
  const length = max - min;
  if (!(length >= 0.2)) return null;
  const origin = new THREE.Vector3()
    .addScaledVector(axisX, min)
    .addScaledVector(axisZ, centerZ);
  origin.y = topY;
  const projZ = facadeBoxProjection(box, axisZ);
  return {
    origin,
    axisX,
    axisY,
    axisZ,
    length,
    topY,
    woodWidth: projZ.max - projZ.min,
  };
}

function facadeTopCapManualFrame(startHit, endHit) {
  if (!startHit?.point || !endHit?.point) return null;
  const normal = startHit.normal?.clone?.() || endHit.normal?.clone?.() || new THREE.Vector3(0, 1, 0);
  if (normal.lengthSq() < 1e-8) normal.set(0, 1, 0);
  normal.normalize();
  if (normal.dot(camera.position.clone().sub(startHit.point)) < 0) normal.negate();
  let axisX = endHit.point.clone().sub(startHit.point);
  axisX.addScaledVector(normal, -axisX.dot(normal));
  if (axisX.lengthSq() < 0.04) return null;
  axisX.normalize();
  const board = facadeTopCapBoardFrame(startHit.hit?.object || startHit.element?.object)
    || facadeTopCapBoardFrame(endHit.hit?.object || endHit.element?.object);
  if (board?.axis && Math.abs(axisX.dot(board.axis)) >= 0.5) {
    const aligned = board.axis.dot(axisX) >= 0 ? board.axis.clone() : board.axis.clone().negate();
    aligned.addScaledVector(normal, -aligned.dot(normal));
    if (aligned.lengthSq() > 1e-8) axisX = aligned.normalize();
  }
  // The clicked face is the mounting plane: its normal is the profile's up
  // axis, so the row also mounts vertically on a vertical face.
  const axisY = normal;
  const axisZ = new THREE.Vector3().crossVectors(axisX, axisY).normalize();
  const referenceBox = startHit.boardBox || endHit.boardBox || null;
  const startAlong = startHit.point.dot(axisX);
  const endAlong = endHit.point.dot(axisX);
  const length = Math.abs(endAlong - startAlong);
  if (!(length >= 0.2)) return null;
  const minAlong = Math.min(startAlong, endAlong);
  let centerZ;
  if (referenceBox && !referenceBox.isEmpty()) {
    const projZ = facadeBoxProjection(referenceBox, axisZ);
    centerZ = (projZ.min + projZ.max) / 2;
  } else {
    centerZ = (startHit.point.dot(axisZ) + endHit.point.dot(axisZ)) / 2;
  }
  const planeCoord = startHit.point.dot(axisY);
  const origin = new THREE.Vector3()
    .addScaledVector(axisX, minAlong)
    .addScaledVector(axisY, planeCoord)
    .addScaledVector(axisZ, centerZ);
  return { origin, axisX, axisY, axisZ, length, topY: origin.y };
}

function facadeTopCapParamsFromFrame(frame, element, options = {}) {
  if (!frame || !element) return null;
  const info = state.facadeGeometries?.[element.id] || null;
  const width = Number(info?.base?.width) || Number(element.width) || 3.7;
  const height = Number(info?.base?.height) || Number(element.height) || 0.1;
  const effectiveWidth = Number(element.effectiveWidth)
    || Math.max(0.05, width - (Number(element.overlap) || 0.1));
  const length = Number(frame.length);
  if (!(length >= 0.05) || !(width > 0.01) || !(height > 0.001)) return null;
  const count = Math.max(1, Math.min(200,
    Math.ceil((length - width) / Math.max(effectiveWidth, 1e-6)) + 1));
  const capLift = Number(element.capLift);
  const gap = Number.isFinite(capLift) ? capLift : FACADE_CAP_BOARD_GAP;
  const origin = frame.origin.clone().addScaledVector(frame.axisY, gap);
  return {
    kind: 'blende',
    elementId: element.id,
    origin: origin.toArray(),
    axisX: frame.axisX.toArray(),
    axisY: frame.axisY.toArray(),
    axisZ: frame.axisZ.toArray(),
    width,
    height,
    rowHeight: height,
    effectiveWidth,
    count,
    length,
    bottomY: origin.y - height,
    offset: 0,
    color: facadeElementColor(element),
    strip: true,
    cap: true,
    centeredTopCap: true,
    ...(options.auto === true ? { autoTopCap: true } : {}),
  };
}

function createFacadeTopCapRow(params) {
  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeCap(params);
    if (!group) return;
    placed = group.children.length;
    state.facadeRows.push({ group, params });
    state.facadeExpandedRows.add(state.facadeRows.length - 1);
    refreshFacadeSheets(true);
  });
  return placed;
}

function createFacadeAutoTopCapRow(hit) {
  const element = state.facadeElement;
  const frame = facadeTopCapAutoFrame(hit);
  const params = frame ? facadeTopCapParamsFromFrame(frame, element, { auto: true }) : null;
  if (!params) {
    toast(t('facadeTopCapNoHit'), 'info', 2600);
    return 0;
  }
  const placed = createFacadeTopCapRow(params);
  if (placed > 0) toast(t('facadeTopCapPlaced', { n: placed }), 'info', 2600);
  else toast(t('facadeBadRow'), 'warn', 2600);
  resetFacadeRoofPlacement();
  return placed;
}

function createFacadeManualTopCapRow(startHit, endHit) {
  const element = state.facadeElement;
  const frame = facadeTopCapManualFrame(startHit, endHit);
  const params = frame ? facadeTopCapParamsFromFrame(frame, element) : null;
  if (!params) {
    toast(t('facadeTopCapManualBad'), 'info', 2600);
    return 0;
  }
  const placed = createFacadeTopCapRow(params);
  if (placed > 0) toast(t('facadeTopCapManualPlaced', { n: placed }), 'info', 2600);
  else toast(t('facadeBadRow'), 'warn', 2600);
  return placed;
}

function updateFacadeManualTopCapPreview(frame, force = false) {
  if (!frame) {
    clearFacadeManualTopCapPreview();
    return;
  }
  const now = performance.now();
  if (!force && now - facadeManualTopCapPreviewAt < 30) return;
  facadeManualTopCapPreviewAt = now;
  clearFacadeManualTopCapPreview();

  const info = state.facadeGeometries?.[state.facadeElement?.id] || null;
  const profileWidth = Number(info?.base?.depth) || 0.14;
  const halfWidth = profileWidth / 2;
  const start = frame.origin.clone();
  const end = start.clone().addScaledVector(frame.axisX, frame.length);
  const z = frame.axisZ;
  const positions = [];
  const corners = [
    start.clone().addScaledVector(z, -halfWidth),
    end.clone().addScaledVector(z, -halfWidth),
    end.clone().addScaledVector(z, halfWidth),
    start.clone().addScaledVector(z, halfWidth),
  ];
  for (let index = 0; index < corners.length; index += 1) {
    const a = corners[index];
    const b = corners[(index + 1) % corners.length];
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
  const seam = Math.max(0.2, Number(state.facadeElement?.effectiveWidth) || 1);
  for (let t = seam; t < frame.length - 0.01; t += seam) {
    const a = start.clone().addScaledVector(frame.axisX, t).addScaledVector(z, -halfWidth);
    const b = start.clone().addScaledVector(frame.axisX, t).addScaledVector(z, halfWidth);
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const lines = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({
      color: 0x9be7ff,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      toneMapped: false,
    }),
  );
  lines.renderOrder = 1005;
  const group = new THREE.Group();
  group.name = 'Facade manual top cap preview';
  group.add(lines);
  facadeManualTopCapPreview = group;
  scene.add(group);
}

function updateFacadeManualTopCapPointer(clientX, clientY, hit) {
  if (!state.facadeTopCapManualMode) return;
  if (state.facadeTopCapManualStage === 'second' && state.facadeTopCapManual?.startHit) {
    if (!hit) {
      clearFacadeManualTopCapPreview();
      return;
    }
    const frame = facadeTopCapManualFrame(state.facadeTopCapManual.startHit, hit);
    updateFacadeManualTopCapPreview(frame);
    return;
  }
  if (!hit) clearFacadeManualTopCapPreview();
}

function handleFacadeManualTopCapClick(clientX, clientY) {
  const hit = pickFacadeCapPoint(clientX, clientY);
  if (!hit) {
    toast(t('facadeTopCapNoHit'), 'info', 2400);
    return;
  }
  if (state.facadeTopCapManualStage === 'first') {
    state.facadeTopCapManual = { startHit: hit };
    state.facadeTopCapManualStage = 'second';
    state.facadeStage = 'second';
    setFacadeMarker(hit.point);
    clearFacadeManualTopCapPreview();
    updateFacadeHud();
    return;
  }
  const startHit = state.facadeTopCapManual?.startHit;
  if (!startHit) {
    state.facadeTopCapManualStage = 'first';
    state.facadeStage = 'first';
    updateFacadeHud();
    return;
  }
  const placed = createFacadeManualTopCapRow(startHit, hit);
  if (placed <= 0) return;
  clearFacadeManualTopCapPreview();
  clearFacadeMarker();
  state.facadeTopCapManual = null;
  state.facadeTopCapManualStage = 'first';
  state.facadeStage = 'first';
  state.facadeTopCapManualMode = false;
  exitFacadeMode();
}

function cancelFacadeManualTopCap() {
  clearFacadeManualTopCapPreview();
  clearFacadeMarker();
  state.facadeTopCapManualMode = false;
  state.facadeTopCapManualStage = 'first';
  state.facadeTopCapManual = null;
  exitFacadeMode();
}

async function startFacadeManualTopCapMode(element) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }
  try {
    await ensureFacadeElement(element);
  } catch (error) {
    console.error('Manual top cap element failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  state.facadeElement = element;
  closeFacadeOffset();
  setFacadeOpen(false);
  await enterFacadeMode();
  state.facadeCapMode = false;
  state.facadeTopCapManualMode = true;
  state.facadeTopCapManualStage = 'first';
  state.facadeTopCapManual = null;
  state.facadeStage = 'first';
  state.facadeStart = null;
  clearFacadeManualTopCapPreview();
  clearFacadeMarker();
  updateFacadeHud();
}

let facadeGatePreviewGroup = null;

function clearFacadeGatePreview() {
  if (!facadeGatePreviewGroup) return;
  facadeGatePreviewGroup.removeFromParent();
  facadeGatePreviewGroup.traverse((object) => {
    object.geometry?.dispose?.();
    if (Array.isArray(object.material)) object.material.forEach((material) => material?.dispose?.());
    else object.material?.dispose?.();
  });
  facadeGatePreviewGroup = null;
}

function updateFacadeGatePreview(first, second) {
  const frame = facadeGateFrame(first, second);
  if (!frame) {
    clearFacadeGatePreview();
    return;
  }
  const info = state.facadeGeometries?.gates;
  if (!info?.geometry || !info.base) return;
  clearFacadeGatePreview();
  const geometry = info.geometry.clone();
  geometry.scale(
    frame.width / Math.max(info.base.width, 1e-6),
    frame.height / Math.max(info.base.height, 1e-6),
    1,
  );
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const material = new THREE.MeshBasicMaterial({
    color: 0x67beff,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(frame.origin);
  mesh.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(frame.axisX, frame.axisY, frame.axisZ),
  );
  mesh.renderOrder = 1004;
  const group = new THREE.Group();
  group.name = 'Facade gates preview';
  group.add(mesh);
  facadeGatePreviewGroup = group;
  scene.add(group);
}

function facadeGateFrame(first, second) {
  if (!first?.boardBox || !second?.boardBox) return null;
  const normalA = first.normal?.clone?.();
  const normalB = second.normal?.clone?.();
  if (!normalA || !normalB) return null;
  normalA.y = 0;
  normalB.y = 0;
  if (!normalA.lengthSq() || !normalB.lengthSq()) return null;
  normalA.normalize();
  normalB.normalize();
  if (normalA.dot(normalB) < 0.5) return null;
  const axisZ = normalA.clone().add(normalB);
  axisZ.y = 0;
  if (axisZ.lengthSq() < 1e-6) return null;
  axisZ.normalize();
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisX = new THREE.Vector3().crossVectors(axisY, axisZ).normalize();
  if (axisX.lengthSq() < 1e-6) return null;

  const boxA = first.boardBox;
  const boxB = second.boardBox;
  const xA = facadeBoxProjection(boxA, axisX);
  const xB = facadeBoxProjection(boxB, axisX);
  let leftEdge = null;
  let rightEdge = null;
  if (xA.max <= xB.min) {
    leftEdge = xA.max;
    rightEdge = xB.min;
  } else if (xB.max <= xA.min) {
    leftEdge = xB.max;
    rightEdge = xA.min;
  }
  if (leftEdge === null || rightEdge === null) return null;
  const width = rightEdge - leftEdge;
  if (!(width >= 0.2)) return null;

  const zA = facadeBoxProjection(boxA, axisZ);
  const zB = facadeBoxProjection(boxB, axisZ);
  const front = Math.max(zA.max, zB.max);
  const minDepth = Math.min(zA.min, zB.min);
  const maxDepth = Math.max(zA.max, zB.max);
  const center = axisX.clone().multiplyScalar((leftEdge + rightEdge) / 2)
    .add(axisZ.clone().multiplyScalar(front));
  const probe = new THREE.Vector3(
    center.x,
    Math.max(boxA.min.y, boxB.min.y),
    center.z,
  );
  const bottomY = findFacadeTorblechConcreteY(probe) ?? state.groundY;
  const selectedTop = Math.max(boxA.max.y, boxB.max.y);

  const topCandidates = [];
  for (const element of state.elements || []) {
    if (!element?.object || !element.object.visible) continue;
    if (!isEffectivelyVisible(element.object)) continue;
    if (element === first.element || element === second.element) continue;
    if (state.facadeConcreteTargets?.includes(element)) continue;
    const box = new THREE.Box3().setFromObject(element.object);
    if (box.isEmpty()) continue;
    const xProj = facadeBoxProjection(box, axisX);
    const overlap = Math.min(xProj.max, rightEdge) - Math.max(xProj.min, leftEdge);
    if (overlap < Math.min(width * 0.5, 0.3)) continue;
    const zProj = facadeBoxProjection(box, axisZ);
    if (zProj.max < minDepth - 0.6 || zProj.min > maxDepth + 0.6) continue;
    if (box.min.y <= bottomY + 0.3) continue;
    topCandidates.push({ box });
  }

  let topY = selectedTop;
  if (topCandidates.length) {
    topCandidates.sort((a, b) => {
      const aAbove = a.box.min.y >= selectedTop - 0.35 ? 0 : 1;
      const bAbove = b.box.min.y >= selectedTop - 0.35 ? 0 : 1;
      if (aAbove !== bAbove) return aAbove - bAbove;
      if (aAbove === 0) return a.box.min.y - b.box.min.y;
      return b.box.min.y - a.box.min.y;
    });
    const chosen = topCandidates[0];
    if (chosen.box.min.y > bottomY + 0.5 && chosen.box.min.y < selectedTop + 2.5) {
      topY = chosen.box.min.y;
    }
  }
  const height = topY - bottomY;
  if (!(height >= 0.2)) return null;

  const info = state.facadeGeometries?.gates;
  const depth = Number(info?.base?.depth) || 0.07;
  const origin = axisX.clone().multiplyScalar(leftEdge)
    .add(axisZ.clone().multiplyScalar(front - depth));
  origin.y = bottomY;

  return {
    origin,
    axisX,
    axisY,
    axisZ,
    width,
    height,
    bottomY,
    topY,
    front,
    depth,
  };
}

function facadeGateParams(frame, element = null) {
  const target = element || state.facadeElement || { id: 'gates', name: 'Ворота' };
  const elementId = target.id || 'gates';
  const colors = facadeGateElementColors(elementId);
  return {
    kind: 'blende',
    elementId,
    origin: frame.origin.toArray(),
    axisX: frame.axisX.toArray(),
    axisY: frame.axisY.toArray(),
    axisZ: frame.axisZ.toArray(),
    width: frame.width,
    height: frame.height,
    rowHeight: frame.height,
    effectiveWidth: frame.width,
    count: 1,
    length: frame.width,
    bottomY: frame.bottomY,
    offset: 0,
    color: colors.Gates || colors.Elements || facadeElementColor(target),
    strip: true,
    cap: true,
    stretch: true,
    gateColors: colors,
  };
}

function createFacadeGateRow(frame, element = null) {
  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const params = facadeGateParams(frame, element);
    const group = buildFacadeAnyRow(params);
    if (!group) return;
    placed = group.children.length;
    state.facadeRows.push({ group, params });
    state.facadeExpandedRows.add(state.facadeRows.length - 1);
    refreshFacadeSheets(true);
  });
  if (placed > 0) toast(t('facadeGatesPlaced'), 'info', 2600);
  else toast(t('facadeBadRow'), 'warn', 2600);
}

function handleFacadeGateClick(clientX, clientY) {
  const hit = pickFacadeGateWoodPoint(clientX, clientY);
  if (!hit) {
    toast(t('facadeGatesNoHit'), 'info', 2400);
    return;
  }
  if (!state.facadeGateFirst) {
    state.facadeGateFirst = hit;
    state.facadeStage = 'second';
    setFacadeMarker(hit.point);
    updateFacadeHud();
    return;
  }
  const frame = facadeGateFrame(state.facadeGateFirst, hit);
  if (!frame) {
    toast(t('facadeGatesBadFrame'), 'info', 2600);
    return;
  }
  const element = state.facadeElement
    || (state.facadeElements || []).find((item) => item.id === 'gates')
    || { id: 'gates', name: 'Ворота' };
  createFacadeGateRow(frame, element);
  state.facadeGateFirst = null;
  state.facadeStage = 'first';
  clearFacadeGatePreview();
  clearFacadeMarker();
  updateFacadeHud();
}

function facadeWallCutPlanes(params) {
  const values = Array.isArray(params?.cutPlanes)
    ? params.cutPlanes
    : (params?.cutPlane ? [params.cutPlane] : []);
  const planes = [];
  for (const value of values) {
    if (!value || !Array.isArray(value.normal) || !Array.isArray(value.point)) continue;
    const normal = new THREE.Vector3().fromArray(value.normal);
    if (normal.lengthSq() < 1e-6) continue;
    normal.normalize();
    const point = new THREE.Vector3().fromArray(value.point);
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z)) {
      continue;
    }
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
    plane.userCut = true;
    planes.push(plane);
  }
  return planes;
}

function pickFacadeCutPlaneAt(clientX, clientY) {
  const objects = [];
  const seen = new Set();
  for (const element of state.elements || []) {
    const object = element?.object;
    if (!object || seen.has(object) || !isEffectivelyVisible(object)) continue;
    seen.add(object);
    objects.push(object);
  }
  if (!objects.length) return null;
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;
  facadeRaycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  facadeRaycaster.near = 0;
  facadeRaycaster.far = 1e6;
  const hits = facadeRaycaster.intersectObjects(objects, true);
  for (const hit of hits) {
    if (!hit.face?.normal) continue;
    const normal = hit.face.normal.clone()
      .transformDirection(hit.object.matrixWorld)
      .normalize();
    return { point: hit.point.clone(), normal, hit };
  }
  return null;
}

let facadeCutPreviewGroup = null;
let facadeCutPreviewPlane = null;
let facadeCutPreviewLine = null;
let facadeTwoPlanePreviewGroup = null;
let facadeTwoPlanePreviewEntries = [];
let facadeOpeningPreviewGroup = null;
let facadeOpeningPreviewFill = null;
let facadeOpeningPreviewLine = null;
let facadeOpeningPreviewMarkers = [];

function ensureFacadeCutPreview() {
  if (facadeCutPreviewGroup) return;
  const group = new THREE.Group();
  group.name = 'Facade cut preview';
  group.visible = false;
  group.renderOrder = 1004;

  const planeGeometry = new THREE.PlaneGeometry(1, 1);
  const planeMaterial = new THREE.MeshBasicMaterial({
    color: 0x7fd4ff,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const plane = new THREE.Mesh(planeGeometry, planeMaterial);
  plane.name = 'Facade cut preview plane';
  plane.renderOrder = 1004;
  plane.frustumCulled = false;

  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(planeGeometry),
    new THREE.LineBasicMaterial({
      color: 0x9be7ff,
      transparent: true,
      opacity: 0.72,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  outline.renderOrder = 1005;
  outline.frustumCulled = false;
  plane.add(outline);
  group.add(plane);

  const line = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.98,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  line.name = 'Facade cut preview line';
  line.renderOrder = 1006;
  line.frustumCulled = false;
  group.add(line);

  scene.add(group);
  facadeCutPreviewGroup = group;
  facadeCutPreviewPlane = plane;
  facadeCutPreviewLine = line;
}

function facadeCutPreviewPoints(row, point, normal) {
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
  const points = [];
  const eps = 1e-5;
  const pa = new THREE.Vector3();
  const pb = new THREE.Vector3();
  const pc = new THREE.Vector3();
  row.group.updateMatrixWorld(true);

  for (const mesh of row.group.children) {
    if (!mesh.isMesh || !mesh.userData.facadeSheet || mesh.userData.facadeProxy) continue;
    if (!mesh.visible || !isEffectivelyVisible(mesh)) continue;
    const position = mesh.geometry?.attributes?.position;
    if (!position) continue;
    const index = mesh.geometry.index;
    const triangleCount = index ? index.count : position.count;
    const clipPlanes = Array.isArray(mesh.material?.clippingPlanes)
      ? mesh.material.clippingPlanes
      : [];

    for (let triangle = 0; triangle + 2 < triangleCount; triangle += 3) {
      const ia = index ? index.getX(triangle) : triangle;
      const ib = index ? index.getX(triangle + 1) : triangle + 1;
      const ic = index ? index.getX(triangle + 2) : triangle + 2;
      pa.fromBufferAttribute(position, ia).applyMatrix4(mesh.matrixWorld);
      pb.fromBufferAttribute(position, ib).applyMatrix4(mesh.matrixWorld);
      pc.fromBufferAttribute(position, ic).applyMatrix4(mesh.matrixWorld);
      const da = plane.distanceToPoint(pa);
      const db = plane.distanceToPoint(pb);
      const dc = plane.distanceToPoint(pc);
      if ((da > eps && db > eps && dc > eps) || (da < -eps && db < -eps && dc < -eps)) {
        continue;
      }

      const segment = [];
      const addEdge = (a, b, daValue, dbValue) => {
        if ((daValue > eps && dbValue < -eps) || (daValue < -eps && dbValue > eps)) {
          const t = daValue / (daValue - dbValue);
          segment.push(a.clone().lerp(b, t));
        }
      };
      addEdge(pa, pb, da, db);
      addEdge(pb, pc, db, dc);
      addEdge(pc, pa, dc, da);
      if (segment.length < 2) continue;

      let start = segment[0];
      let end = segment[1];
      let visible = true;
      for (const clip of clipPlanes) {
        const ds = clip.distanceToPoint(start);
        const de = clip.distanceToPoint(end);
        if (ds < -eps && de < -eps) {
          visible = false;
          break;
        }
        if (ds < -eps) {
          const t = ds / (ds - de);
          start = start.clone().lerp(end, t);
        } else if (de < -eps) {
          const t = de / (de - ds);
          end = end.clone().lerp(start, t);
        }
      }
      if (!visible || start.distanceToSquared(end) < 1e-10) continue;
      points.push(start, end);
    }
  }
  return points;
}

function ensureFacadeTwoPlaneCutPreview() {
  if (facadeTwoPlanePreviewGroup) return;
  const group = new THREE.Group();
  group.name = 'Facade two-plane cut preview';
  group.visible = false;
  group.renderOrder = 1004;
  const planeGeometry = new THREE.PlaneGeometry(1, 1);
  const edgesGeometry = new THREE.EdgesGeometry(planeGeometry);
  const colors = [0x7fd4ff, 0xff9f6b];
  const outlineColors = [0x9be7ff, 0xffc49b];
  for (let index = 0; index < 2; index += 1) {
    const plane = new THREE.Mesh(
      planeGeometry,
      new THREE.MeshBasicMaterial({
        color: colors[index],
        transparent: true,
        opacity: 0.15,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    plane.name = `Facade two-plane preview plane ${index + 1}`;
    plane.renderOrder = 1004;
    plane.frustumCulled = false;
    const outline = new THREE.LineSegments(
      edgesGeometry,
      new THREE.LineBasicMaterial({
        color: outlineColors[index],
        transparent: true,
        opacity: 0.72,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    outline.renderOrder = 1005;
    outline.frustumCulled = false;
    plane.add(outline);
    const line = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({
        color: index === 0 ? 0xffd166 : 0xff9f6b,
        transparent: true,
        opacity: 0.98,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    line.name = `Facade two-plane preview line ${index + 1}`;
    line.renderOrder = 1006;
    line.frustumCulled = false;
    group.add(plane, line);
    facadeTwoPlanePreviewEntries.push({ plane, line });
  }
  scene.add(group);
  facadeTwoPlanePreviewGroup = group;
}

function updateFacadeTwoPlaneCutPreview(row, planes) {
  const frame = row ? facadeManualCutFrame(row) : null;
  if (!row || !frame || row.params?.hidden === true || !isEffectivelyVisible(row.group)) {
    if (facadeTwoPlanePreviewGroup) facadeTwoPlanePreviewGroup.visible = false;
    return false;
  }
  ensureFacadeTwoPlaneCutPreview();
  const size = Math.max(1.5, Math.hypot(frame.length, frame.height || frame.width || 0) * 1.3);
  let any = false;
  for (let index = 0; index < 2; index += 1) {
    const entry = facadeTwoPlanePreviewEntries[index];
    const data = Array.isArray(planes) ? planes[index] : null;
    const normal = data?.normal?.clone?.()?.normalize?.();
    if (!entry || !data?.point || !normal || normal.lengthSq() < 1e-8) {
      if (entry) {
        entry.plane.visible = false;
        entry.line.visible = false;
      }
      continue;
    }
    any = true;
    entry.plane.visible = true;
    entry.plane.position.copy(data.point);
    entry.plane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    entry.plane.scale.set(size, size, 1);
    const points = facadeCutPreviewPoints(row, data.point, normal);
    entry.line.geometry.dispose();
    entry.line.geometry = new THREE.BufferGeometry().setFromPoints(points);
    entry.line.visible = points.length > 0;
  }
  facadeTwoPlanePreviewGroup.visible = any;
  if (any) facadeTwoPlanePreviewGroup.updateMatrixWorld(true);
  return any;
}

function ensureFacadeOpeningCutPreview() {
  if (facadeOpeningPreviewGroup) return;
  const group = new THREE.Group();
  group.name = 'Facade opening cut preview';
  group.visible = false;
  group.renderOrder = 1004;
  const fill = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      color: 0xffa94d,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  fill.name = 'Facade opening cut preview fill';
  fill.renderOrder = 1004;
  fill.frustumCulled = false;
  const line = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({
      color: 0xffc078,
      transparent: true,
      opacity: 0.98,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  line.name = 'Facade opening cut preview line';
  line.renderOrder = 1006;
  line.frustumCulled = false;
  const markerGeometry = new THREE.SphereGeometry(0.055, 12, 8);
  const markerMaterial = new THREE.MeshBasicMaterial({
    color: 0xffb25c,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  for (let index = 0; index < 4; index += 1) {
    const marker = new THREE.Mesh(markerGeometry, markerMaterial);
    marker.name = `Facade opening cut point ${index + 1}`;
    marker.renderOrder = 1007;
    marker.frustumCulled = false;
    marker.visible = false;
    group.add(marker);
    facadeOpeningPreviewMarkers.push(marker);
  }
  group.add(fill, line);
  scene.add(group);
  facadeOpeningPreviewGroup = group;
  facadeOpeningPreviewFill = fill;
  facadeOpeningPreviewLine = line;
}

function facadeOpeningBaseFrame(row) {
  const origin = new THREE.Vector3().fromArray(row?.params?.origin || []);
  const axisX = new THREE.Vector3().fromArray(row?.params?.axisX || [1, 0, 0]);
  const axisY = new THREE.Vector3().fromArray(row?.params?.axisY || [0, 1, 0]);
  const axisZ = new THREE.Vector3().fromArray(row?.params?.axisZ || [0, 0, 1]);
  if (axisX.lengthSq() < 1e-8) axisX.set(1, 0, 0);
  if (axisY.lengthSq() < 1e-8) axisY.set(0, 1, 0);
  if (axisZ.lengthSq() < 1e-8) axisZ.set(0, 0, 1);
  axisX.normalize();
  axisY.normalize();
  axisZ.normalize();
  return { origin, axisX, axisY, axisZ };
}

function facadeOpeningLocalToWorld(row, point) {
  const frame = facadeOpeningBaseFrame(row);
  const base = frame.origin.clone()
    .addScaledVector(frame.axisX, point.x)
    .addScaledVector(frame.axisY, point.y);
  return facadeRowTransformPoint(row, base);
}

function facadeRowSheetPointFromClient(row, clientX, clientY) {
  if (!row?.group) return null;
  const ray = facadePointerRay(clientX, clientY);
  if (!ray) return null;
  row.group.updateWorldMatrix(true, true);
  facadeRaycaster.set(ray.origin, ray.direction);
  facadeRaycaster.near = 0;
  facadeRaycaster.far = 1e6;
  const hits = facadeRaycaster.intersectObjects(row.group.children, true);
  for (const hit of hits) {
    const object = hit.object;
    if (!object?.isMesh || !object.userData?.facadeSheet) continue;
    if (!object.visible || !isEffectivelyVisible(object)) continue;
    const planes = Array.isArray(object.material?.clippingPlanes)
      ? object.material.clippingPlanes
      : [];
    if (planes.some((plane) => plane.distanceToPoint(hit.point) < -1e-5)) continue;
    return hit.point.clone();
  }
  return null;
}

function facadeRowPlanePointFromClient(row, clientX, clientY) {
  if (!row) return null;
  const frame = facadeOpeningBaseFrame(row);
  const ray = facadeRowBaseRay(row, clientX, clientY);
  if (!ray) return null;
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(frame.axisZ, frame.origin);
  const basePoint = ray.intersectPlane(plane, new THREE.Vector3());
  if (!basePoint) return null;
  return facadeRowTransformPoint(row, basePoint);
}

function facadeRowKeepSidePointFromClient(row, clientX, clientY) {
  return facadeRowSheetPointFromClient(row, clientX, clientY)
    || facadeRowPlanePointFromClient(row, clientX, clientY);
}

function updateFacadeOpeningCutPreview(row, points, hoverPoint = null) {
  if (!row || row.params?.hidden === true || !isEffectivelyVisible(row.group)) {
    if (facadeOpeningPreviewGroup) facadeOpeningPreviewGroup.visible = false;
    return false;
  }
  ensureFacadeOpeningCutPreview();
  const committed = Array.isArray(points)
    ? points.filter((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y))
    : [];
  const display = committed.map((point) => facadeOpeningLocalToWorld(row, point));
  if (hoverPoint && committed.length < 4
    && Number.isFinite(hoverPoint.x) && Number.isFinite(hoverPoint.y)) {
    display.push(facadeOpeningLocalToWorld(row, hoverPoint));
  }
  for (let index = 0; index < facadeOpeningPreviewMarkers.length; index += 1) {
    const marker = facadeOpeningPreviewMarkers[index];
    const point = display[index];
    marker.visible = Boolean(point);
    if (point) marker.position.copy(point);
  }
  const linePositions = [];
  for (let index = 0; index + 1 < display.length; index += 1) {
    linePositions.push(...display[index].toArray(), ...display[index + 1].toArray());
  }
  if (committed.length >= 3 && display.length === 4) {
    linePositions.push(...display[3].toArray(), ...display[0].toArray());
  }
  facadeOpeningPreviewLine.geometry.dispose();
  const lineGeometry = new THREE.BufferGeometry();
  if (linePositions.length) {
    lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  }
  facadeOpeningPreviewLine.geometry = lineGeometry;
  facadeOpeningPreviewLine.visible = linePositions.length > 0;

  const fillPositions = [];
  if (display.length >= 3) {
    const center = new THREE.Vector3();
    for (const point of display) center.add(point);
    center.multiplyScalar(1 / display.length);
    for (let index = 0; index < display.length; index += 1) {
      const a = display[index];
      const b = display[(index + 1) % display.length];
      fillPositions.push(...center.toArray(), ...a.toArray(), ...b.toArray());
    }
  }
  facadeOpeningPreviewFill.geometry.dispose();
  const fillGeometry = new THREE.BufferGeometry();
  if (fillPositions.length) {
    fillGeometry.setAttribute('position', new THREE.Float32BufferAttribute(fillPositions, 3));
  }
  facadeOpeningPreviewFill.geometry = fillGeometry;
  facadeOpeningPreviewFill.visible = fillPositions.length > 0;

  const any = display.length > 0;
  facadeOpeningPreviewGroup.visible = any;
  if (any) facadeOpeningPreviewGroup.updateMatrixWorld(true);
  return any;
}

function pickFacadeOpeningCutPointAt(clientX, clientY) {
  const row = state.facadeRows[state.facadeCutRow];
  if (!row) return null;
  const frame = facadeOpeningBaseFrame(row);
  const manualHit = row.params?.kind === 'roof'
    ? pickFacadeManualRoofPoint(clientX, clientY)
    : pickFacadeManualWallPoint(clientX, clientY);
  let basePoint = null;
  let worldPoint = null;
  let hit = null;
  let kind = 'plane';
  if (manualHit?.point) {
    basePoint = facadeRowBasePoint(row, manualHit.point);
    worldPoint = manualHit.point.clone();
    hit = manualHit.hit || null;
    kind = manualHit.kind || 'surface';
  } else {
    const ray = facadeRowBaseRay(row, clientX, clientY);
    if (!ray) return null;
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(frame.axisZ, frame.origin);
    basePoint = ray.intersectPlane(plane, new THREE.Vector3());
    if (!basePoint) return null;
    worldPoint = facadeRowTransformPoint(row, basePoint);
  }
  const relative = basePoint.clone().sub(frame.origin);
  const point = new THREE.Vector2(relative.dot(frame.axisX), relative.dot(frame.axisY));
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  return { point, worldPoint, hit, kind };
}

function handleFacadeOpeningCutClick(clientX, clientY) {
  const row = state.facadeRows[state.facadeCutRow];
  if (!row) return;
  const hit = pickFacadeOpeningCutPointAt(clientX, clientY);
  if (!hit) {
    toast(t('facadeOpeningCutNoHit'), 'info', 2400);
    return;
  }
  const points = Array.isArray(state.facadeOpeningCutPoints)
    ? state.facadeOpeningCutPoints
    : [];
  if (points.some((point) => point.distanceTo(hit.point) < 0.01)) {
    toast(t('facadeOpeningCutDuplicate'), 'info', 2200);
    return;
  }
  points.push(hit.point.clone());
  state.facadeOpeningCutPoints = points;
  setFacadeMarker(hit.worldPoint);
  if (points.length < 4) {
    updateFacadeOpeningCutPreview(row, points, null);
    updateFacadeHud();
    return;
  }
  const polygon = normalizeFacadeOpeningPolygon(points);
  if (!polygon) {
    points.pop();
    updateFacadeOpeningCutPreview(row, points, null);
    updateFacadeHud();
    toast(t('facadeOpeningCutBadShape'), 'warn', 2800);
    return;
  }
  applyFacadeOpeningCut(state.facadeCutRow, polygon);
}

function applyFacadeOpeningCut(rowIndex, points) {
  const row = state.facadeRows[rowIndex];
  if (!row || !facadeRowSupportsOpeningCut(row)) return false;
  const polygon = normalizeFacadeOpeningPolygon(points);
  if (!polygon) return false;
  const before = cloneFacadeParams(row.params);
  const finalParams = cloneFacadeParams(row.params);
  const current = Array.isArray(finalParams.openingCuts) ? finalParams.openingCuts : [];
  const nextPoints = polygon.map((point) => [point.x, point.y]);
  const duplicate = current.some((value) => {
    const existing = normalizeFacadeOpeningPolygon(value?.points);
    if (!existing) return false;
    return existing.every((point, index) => (
      Math.hypot(point.x - nextPoints[index][0], point.y - nextPoints[index][1]) < 1e-4
    ));
  });
  if (!duplicate) current.push({ points: nextPoints });
  finalParams.openingCuts = current;
  replaceFacadeManualCutRow(rowIndex, before);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeManualCutRow(rowIndex, finalParams);
  });
  if (state.facadeCutMode && state.facadeCutKind === 'opening') {
    state.facadeCutStage = 'points';
    state.facadeCutRow = rowIndex;
    state.facadeOpeningCutPoints = [];
    state.facadeCutPlane = null;
    state.facadeTwoPlaneCutPlanes = [];
    clearFacadeMarker();
    clearFacadeWallCutPreview();
    hideRulerCursor();
    updateFacadeHud();
  } else {
    updateFacadeEditHandles();
  }
  toast(`${t('facadeOpeningCutApplied')} · ${current.length}`, 'info', 2600);
  return true;
}

function removeFacadeOpeningCuts(rowIndex) {
  const row = state.facadeRows[rowIndex];
  const hasOpenings = Array.isArray(row?.params?.openingCuts)
    && row.params.openingCuts.length > 0;
  if (!row || !hasOpenings) return;
  const before = cloneFacadeParams(row.params);
  const finalParams = cloneFacadeParams(row.params);
  delete finalParams.openingCuts;
  replaceFacadeManualCutRow(rowIndex, before);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeManualCutRow(rowIndex, finalParams);
  });
  if (state.facadeCutMode && state.facadeCutKind === 'opening') {
    state.facadeOpeningCutPoints = [];
    clearFacadeWallCutPreview();
    hideRulerCursor();
    updateFacadeHud();
  } else {
    updateFacadeEditHandles();
  }
  toast(t('facadeOpeningCutRemoved'), 'info', 2400);
}

function facadeTwoPlaneCutNormals(first, second) {
  if (!first?.normal || !first?.point || !second?.normal || !second?.point) return null;
  const firstNormal = first.normal.clone();
  const secondNormal = second.normal.clone();
  if (firstNormal.lengthSq() < 1e-8 || secondNormal.lengthSq() < 1e-8) return null;
  firstNormal.normalize();
  secondNormal.normalize();
  // Two roof slopes meet at the ridge; parallel slopes cannot form a triangle.
  if (Math.abs(firstNormal.dot(secondNormal)) > 0.9995) return null;
  if (Math.abs(firstNormal.y) < 1e-4 || Math.abs(secondNormal.y) < 1e-4) return null;
  return [firstNormal, secondNormal];
}

function facadeTwoPlaneGableCutPlanes(first, second) {
  const normals = facadeTwoPlaneCutNormals(first, second);
  if (!normals) return null;
  const [firstNormal, secondNormal] = normals;
  if (firstNormal.y > 0) firstNormal.negate();
  if (secondNormal.y > 0) secondNormal.negate();
  return [
    { normal: firstNormal, point: first.point.clone() },
    { normal: secondNormal, point: second.point.clone() },
  ];
}

function handleFacadeTwoPlaneCutClick(clientX, clientY) {
  const row = state.facadeRows[state.facadeCutRow];
  if (!row) return;
  if (!['first-plane', 'second-plane', 'side'].includes(state.facadeCutStage)) {
    state.facadeCutStage = 'first-plane';
    state.facadeTwoPlaneCutPlanes = [];
  }
  if (state.facadeCutStage === 'side') {
    const locked = state.facadeTwoPlaneCutPlanes || [];
    if (locked.length < 2) {
      state.facadeCutStage = 'first-plane';
      state.facadeTwoPlaneCutPlanes = [];
      updateFacadeHud();
      return;
    }
    const normals = facadeTwoPlaneCutNormals(locked[0], locked[1]);
    if (!normals) {
      toast(t('facadeTwoPlaneCutBadSlopes'), 'info', 2800);
      state.facadeCutStage = 'first-plane';
      state.facadeTwoPlaneCutPlanes = [];
      updateFacadeHud();
      return;
    }
    // Pick the kept side on the actual visible row sheet first (its corrugated
    // face can sit several centimetres in front of the row plane and shift far
    // along the wall at a grazing viewing angle), then fall back to the row plane.
    const keepPoint = facadeRowKeepSidePointFromClient(row, clientX, clientY)
      || pickFacadeCutPlaneAt(clientX, clientY)?.point
      || null;
    if (!keepPoint) {
      toast(t('facadeWallCutNoSide'), 'info', 2400);
      return;
    }
    const distances = locked.map((plane, index) => (
      normals[index].dot(keepPoint.clone().sub(plane.point))
    ));
    if (distances.some((distance) => Math.abs(distance) < 0.02)) {
      toast(t('facadeWallCutNoSide'), 'info', 2400);
      return;
    }
    const wedgePlanes = facadeTwoPlaneGableCutPlanes(locked[0], locked[1]);
    if (!wedgePlanes) {
      toast(t('facadeTwoPlaneCutBadSlopes'), 'info', 2800);
      return;
    }
    // Downward-oriented planes define the roof gable wedge: below both slopes.
    // Clicking inside that wedge keeps it; clicking outside (for example on a
    // wall row above the roof) removes the wedge and keeps everything outside.
    const insideGableWedge = wedgePlanes.every((plane) => (
      plane.normal.dot(keepPoint.clone().sub(plane.point)) > 0
    ));
    if (insideGableWedge || !facadeRowSupportsCutWedge(row)) {
      const planes = locked.map((plane, index) => ({
        normal: normals[index].multiplyScalar(Math.sign(distances[index])),
        point: plane.point.clone(),
      }));
      applyFacadeTwoPlaneCut(state.facadeCutRow, planes[0], planes[1]);
      return;
    }
    if (!applyFacadeTwoPlaneExclusionCut(state.facadeCutRow, wedgePlanes)) {
      toast(t('facadeTwoPlaneCutBadSlopes'), 'info', 2800);
    }
    return;
  }

  const hit = pickFacadeCutPlaneAt(clientX, clientY);
  if (!hit) {
    toast(t('facadeWallCutNoHit'), 'info', 2400);
    return;
  }
  if (state.facadeCutStage === 'first-plane') {
    state.facadeTwoPlaneCutPlanes = [{
      normal: hit.normal.clone().normalize(),
      point: hit.point.clone(),
    }];
    state.facadeCutStage = 'second-plane';
    setFacadeMarker(hit.point);
    updateFacadeTwoPlaneCutPreview(row, state.facadeTwoPlaneCutPlanes);
    updateFacadeHud();
    return;
  }

  const first = state.facadeTwoPlaneCutPlanes?.[0] || null;
  if (!first) {
    state.facadeCutStage = 'first-plane';
    state.facadeTwoPlaneCutPlanes = [];
    updateFacadeHud();
    return;
  }
  const next = {
    normal: hit.normal.clone().normalize(),
    point: hit.point.clone(),
  };
  if (!facadeTwoPlaneCutNormals(first, next)) {
    toast(t('facadeTwoPlaneCutBadSlopes'), 'info', 2800);
    updateFacadeTwoPlaneCutPreview(row, [first, null]);
    updateFacadeHud();
    return;
  }
  state.facadeTwoPlaneCutPlanes = [first, next];
  state.facadeCutStage = 'side';
  setFacadeMarker(hit.point);
  updateFacadeTwoPlaneCutPreview(row, state.facadeTwoPlaneCutPlanes);
  updateFacadeHud();
}

function applyFacadeTwoPlaneCut(rowIndex, firstPlane, secondPlane) {
  const row = state.facadeRows[rowIndex];
  if (!row) return false;
  const before = cloneFacadeParams(row.params);
  const finalParams = cloneFacadeParams(row.params);
  const current = Array.isArray(finalParams.cutPlanes)
    ? finalParams.cutPlanes
    : (finalParams.cutPlane ? [finalParams.cutPlane] : []);
  for (const plane of [firstPlane, secondPlane]) {
    if (!plane?.normal || !plane?.point) continue;
    const next = facadeWallCutPlaneData(plane);
    if (!facadeWallCutPlaneIsDuplicate(current, next)) current.push(next);
  }
  finalParams.cutPlanes = current;
  delete finalParams.cutPlane;
  replaceFacadeManualCutRow(rowIndex, before);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeManualCutRow(rowIndex, finalParams);
  });
  state.facadeCutMode = true;
  state.facadeCutKind = 'two-plane';
  state.facadeCutStage = 'first-plane';
  state.facadeCutRow = rowIndex;
  state.facadeCutPlane = null;
  state.facadeTwoPlaneCutPlanes = [];
  state.facadeOpeningCutPoints = [];
  clearFacadeMarker();
  clearFacadeWallCutPreview();
  hideRulerCursor();
  updateFacadeHud();
  toast(`${t('facadeWallCutApplied')} · ${current.length}`, 'info', 2600);
  return true;
}

function applyFacadeTwoPlaneExclusionCut(rowIndex, wedgePlanes) {
  const row = state.facadeRows[rowIndex];
  if (!row || !facadeRowSupportsCutWedge(row)) return false;
  const polygon = facadeCutWedgeLocalPolygon(row, wedgePlanes);
  if (!polygon) return false;
  const before = cloneFacadeParams(row.params);
  const finalParams = cloneFacadeParams(row.params);
  const current = Array.isArray(finalParams.cutWedges) ? finalParams.cutWedges : [];
  const nextPoints = polygon.map((point) => [point.x, point.y]);
  const duplicate = current.some((value) => {
    const existing = normalizeFacadeCutWedgePolygon(value?.points);
    if (!existing || existing.length !== polygon.length) return false;
    return existing.every((point, index) => (
      Math.hypot(point.x - nextPoints[index][0], point.y - nextPoints[index][1]) < 1e-4
    ));
  });
  if (!duplicate) current.push({ points: nextPoints });
  finalParams.cutWedges = current;
  replaceFacadeManualCutRow(rowIndex, before);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeManualCutRow(rowIndex, finalParams);
  });
  state.facadeCutMode = true;
  state.facadeCutKind = 'two-plane';
  state.facadeCutStage = 'first-plane';
  state.facadeCutRow = rowIndex;
  state.facadeCutPlane = null;
  state.facadeTwoPlaneCutPlanes = [];
  state.facadeOpeningCutPoints = [];
  clearFacadeMarker();
  clearFacadeWallCutPreview();
  hideRulerCursor();
  updateFacadeHud();
  const planeCount = (Array.isArray(finalParams.cutPlanes) ? finalParams.cutPlanes.length : 0)
    + current.length * 2;
  toast(`${t('facadeWallCutApplied')} · ${planeCount}`, 'info', 2600);
  return true;
}

function facadeManualCutFrame(row) {
  if (row?.params?.manualWall === true) return facadeWallRowFrame(row);
  if (row?.params?.manualRoof === true) return facadeRoofRowFrame(row);
  if (!row?.group) return null;
  const box = new THREE.Box3().setFromObject(row.group);
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  return {
    length: Math.max(size.x, size.z, 0.5),
    height: Math.max(size.y, 0.5),
  };
}

function replaceFacadeManualCutRow(rowIndex, params) {
  return replaceFacadeAnyRow(rowIndex, params);
}

function showFacadeWallCutPreview(point, normal) {
  const row = state.facadeRows[state.facadeCutRow];
  const frame = facadeManualCutFrame(row);
  if (!row || !frame || !point || !normal) return false;
  if (row.params?.hidden === true || !isEffectivelyVisible(row.group)) {
    clearFacadeWallCutPreview();
    return false;
  }
  ensureFacadeCutPreview();
  const unitNormal = normal.clone().normalize();
  if (unitNormal.lengthSq() < 1e-8) return false;
  const size = Math.max(1.5, Math.hypot(frame.length, frame.height || frame.width || 0) * 1.3);
  facadeCutPreviewGroup.visible = true;
  facadeCutPreviewPlane.position.copy(point);
  facadeCutPreviewPlane.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    unitNormal,
  );
  facadeCutPreviewPlane.scale.set(size, size, 1);

  const points = facadeCutPreviewPoints(row, point, unitNormal);
  facadeCutPreviewLine.geometry.dispose();
  facadeCutPreviewLine.geometry = new THREE.BufferGeometry().setFromPoints(points);
  facadeCutPreviewLine.visible = points.length > 0;
  facadeCutPreviewGroup.updateMatrixWorld(true);
  return true;
}

function clearFacadeWallCutPreview() {
  clearHoverHighlight();
  if (facadeCutPreviewGroup) {
    facadeCutPreviewGroup.visible = false;
    if (facadeCutPreviewLine) {
      facadeCutPreviewLine.geometry.dispose();
      facadeCutPreviewLine.geometry = new THREE.BufferGeometry();
      facadeCutPreviewLine.visible = false;
    }
  }
  if (facadeTwoPlanePreviewGroup) facadeTwoPlanePreviewGroup.visible = false;
  if (facadeOpeningPreviewGroup) {
    facadeOpeningPreviewGroup.visible = false;
    if (facadeOpeningPreviewFill) {
      facadeOpeningPreviewFill.geometry.dispose();
      facadeOpeningPreviewFill.geometry = new THREE.BufferGeometry();
      facadeOpeningPreviewFill.visible = false;
    }
    if (facadeOpeningPreviewLine) {
      facadeOpeningPreviewLine.geometry.dispose();
      facadeOpeningPreviewLine.geometry = new THREE.BufferGeometry();
      facadeOpeningPreviewLine.visible = false;
    }
    for (const marker of facadeOpeningPreviewMarkers) marker.visible = false;
  }
}

function updateFacadeOpeningCutCursor(clientX, clientY) {
  const row = state.facadeRows[state.facadeCutRow];
  if (!row) return;
  const points = Array.isArray(state.facadeOpeningCutPoints)
    ? state.facadeOpeningCutPoints
    : [];
  const hit = pickFacadeOpeningCutPointAt(clientX, clientY);
  if (!hit) {
    clearHoverHighlight();
    hideRulerCursor();
    updateFacadeOpeningCutPreview(row, points, null);
    return;
  }
  if (hit.hit) highlightHitFace(hit.hit);
  else clearHoverHighlight();
  positionRulerCursor(hit.worldPoint);
  rulerCursor.material = hit.kind === 'vertex'
    ? rulerVertexCursorMaterial
    : hit.kind === 'edge'
      ? rulerEdgeCursorMaterial
      : rulerSurfaceCursorMaterial;
  rulerCursor.visible = true;
  updateFacadeOpeningCutPreview(row, points, hit.point);
}

function updateFacadeTwoPlaneCutCursor(clientX, clientY) {
  const row = state.facadeRows[state.facadeCutRow];
  if (!row) return;
  const locked = Array.isArray(state.facadeTwoPlaneCutPlanes)
    ? state.facadeTwoPlaneCutPlanes
    : [];
  if (state.facadeCutStage === 'side') {
    const hit = pickFacadeCutPlaneAt(clientX, clientY);
    if (hit?.hit) highlightHitFace(hit.hit);
    else clearHoverHighlight();
    const rowPoint = facadeRowKeepSidePointFromClient(row, clientX, clientY);
    if (rowPoint) {
      positionRulerCursor(rowPoint);
      rulerCursor.material = rulerSurfaceCursorMaterial;
      rulerCursor.visible = true;
    } else {
      hideRulerCursor();
    }
    updateFacadeTwoPlaneCutPreview(row, [locked[0] || null, locked[1] || null]);
    return;
  }
  const hit = pickFacadeCutPlaneAt(clientX, clientY);
  if (!hit) {
    clearHoverHighlight();
    hideRulerCursor();
    updateFacadeTwoPlaneCutPreview(row, [locked[0] || null, locked[1] || null]);
    return;
  }
  highlightHitFace(hit.hit);
  positionRulerCursor(hit.point);
  rulerCursor.material = rulerSurfaceCursorMaterial;
  rulerCursor.visible = true;
  const entries = [locked[0] || null, locked[1] || null];
  if (state.facadeCutStage === 'first-plane') entries[0] = { point: hit.point, normal: hit.normal };
  else if (state.facadeCutStage === 'second-plane') entries[1] = { point: hit.point, normal: hit.normal };
  updateFacadeTwoPlaneCutPreview(row, entries);
}

function updateFacadeWallCutCursor(clientX, clientY) {
  if (!state.facadeCutMode) return;
  if (state.facadeCutKind === 'opening') {
    updateFacadeOpeningCutCursor(clientX, clientY);
    return;
  }
  if (state.facadeCutKind === 'two-plane') {
    updateFacadeTwoPlaneCutCursor(clientX, clientY);
    return;
  }
  const hit = pickFacadeCutPlaneAt(clientX, clientY);
  if (!hit) {
    if (state.facadeCutStage === 'plane' || state.facadeCutStage === 'side') {
      clearFacadeWallCutPreview();
    }
    clearHoverHighlight();
    hideRulerCursor();
    return;
  }
  highlightHitFace(hit.hit);
  positionRulerCursor(hit.point);
  rulerCursor.material = rulerSurfaceCursorMaterial;
  rulerCursor.visible = true;
  if (state.facadeCutStage === 'plane') {
    showFacadeWallCutPreview(hit.point, hit.normal);
  }
}

function startFacadeCutSession(rowIndex, kind, stage) {
  const row = state.facadeRows[rowIndex];
  if (!row) return false;
  clearFacadeManualWallPreview();
  hideFacadeManualHeightPanel();
  clearFacadeMarker();
  clearFacadeWallCutPreview();
  hideRulerCursor();
  state.facadeWallManualMode = false;
  state.facadeTopCapManualMode = false;
  state.facadeTopCapManualStage = 'first';
  state.facadeTopCapManual = null;
  clearFacadeManualTopCapPreview();
  state.facadeRoofMode = false;
  state.facadeBaseMode = false;
  state.facadeBlendeMode = false;
  state.facadeCapMode = false;
  state.facadeSheetTrimMode = false;
  state.facadeUnderMode = false;
  state.facadeDetailFrameMode = false;
  state.facadeDetailSpanMode = false;
  state.facadeDetailRunMode = false;
  state.facadeDetail4Mode = false;
  state.facadeTorblechMode = false;
  state.facadeTorblendeMode = false;
  state.facadeOuterCornerMode = false;
  state.facadeCornerStart = null;
  state.facadeCutMode = true;
  state.facadeCutKind = kind;
  state.facadeCutStage = stage;
  state.facadeCutRow = rowIndex;
  state.facadeCutPlane = null;
  state.facadeOpeningCutPoints = [];
  state.facadeTwoPlaneCutPlanes = [];
  state.facadeMode = true;
  state.facadeStage = 'first';
  state.facadeStart = null;
  document.body.classList.add('facade-mode');
  rulerGroup.visible = true;
  updateFacadeEditHandles();
  setFacadePanelOpen(false);
  updateFacadeHud();
  return true;
}

function startFacadeWallCut(rowIndex) {
  if (!state.facadeRows[rowIndex]) return;
  startFacadeCutSession(rowIndex, 'plane', 'plane');
}

function startFacadeOpeningCut(rowIndex) {
  const row = state.facadeRows[rowIndex];
  if (!row) return;
  if (!facadeRowSupportsOpeningCut(row)) {
    toast(t('facadeOpeningCutUnavailable'), 'warn', 3000);
    return;
  }
  startFacadeCutSession(rowIndex, 'opening', 'points');
}

function startFacadeTwoPlaneCut(rowIndex) {
  if (!state.facadeRows[rowIndex]) return;
  startFacadeCutSession(rowIndex, 'two-plane', 'first-plane');
}

function handleFacadeWallCutClick(clientX, clientY) {
  if (state.facadeCutKind === 'opening') {
    handleFacadeOpeningCutClick(clientX, clientY);
    return;
  }
  if (state.facadeCutKind === 'two-plane') {
    handleFacadeTwoPlaneCutClick(clientX, clientY);
    return;
  }
  const hit = pickFacadeCutPlaneAt(clientX, clientY);
  if (!hit) {
    toast(t('facadeWallCutNoHit'), 'info', 2400);
    return;
  }
  if (state.facadeCutStage === 'plane') {
    state.facadeCutPlane = {
      normal: hit.normal.clone(),
      point: hit.point.clone(),
    };
    state.facadeCutStage = 'side';
    setFacadeMarker(hit.point);
    showFacadeWallCutPreview(hit.point, hit.normal);
    updateFacadeHud();
    return;
  }

  const plane = state.facadeCutPlane;
  if (!plane) {
    state.facadeCutStage = 'plane';
    updateFacadeHud();
    return;
  }
  const signed = plane.normal.dot(hit.point.clone().sub(plane.point));
  if (Math.abs(signed) < 0.02) {
    toast(t('facadeWallCutNoSide'), 'info', 2400);
    return;
  }
  applyFacadeWallCut(state.facadeCutRow, {
    normal: plane.normal.clone().multiplyScalar(Math.sign(signed)),
    point: plane.point.clone(),
  });
}

function facadeWallCutPlaneData(plane) {
  return {
    normal: plane.normal.clone().normalize().toArray(),
    point: plane.point.clone().toArray(),
  };
}

function facadeWallCutPlaneIsDuplicate(list, candidate) {
  const normal = new THREE.Vector3().fromArray(candidate.normal).normalize();
  const point = new THREE.Vector3().fromArray(candidate.point);
  return list.some((value) => {
    if (!Array.isArray(value?.normal) || !Array.isArray(value?.point)) return false;
    const otherNormal = new THREE.Vector3().fromArray(value.normal);
    if (otherNormal.lengthSq() < 1e-8) return false;
    otherNormal.normalize();
    if (normal.dot(otherNormal) < 0.9999) return false;
    const otherPoint = new THREE.Vector3().fromArray(value.point);
    return Math.abs(normal.dot(otherPoint.sub(point))) < 1e-4;
  });
}

function applyFacadeWallCut(rowIndex, plane) {
  const row = state.facadeRows[rowIndex];
  if (!row) return;
  const before = cloneFacadeParams(row.params);
  const finalParams = cloneFacadeParams(row.params);
  const current = Array.isArray(finalParams.cutPlanes)
    ? finalParams.cutPlanes
    : (finalParams.cutPlane ? [finalParams.cutPlane] : []);
  const next = facadeWallCutPlaneData(plane);
  if (!facadeWallCutPlaneIsDuplicate(current, next)) current.push(next);
  finalParams.cutPlanes = current;
  delete finalParams.cutPlane;
  replaceFacadeManualCutRow(rowIndex, before);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeManualCutRow(rowIndex, finalParams);
  });
  state.facadeCutMode = true;
  state.facadeCutKind = 'plane';
  state.facadeCutStage = 'plane';
  state.facadeCutRow = rowIndex;
  state.facadeCutPlane = null;
  state.facadeOpeningCutPoints = [];
  state.facadeTwoPlaneCutPlanes = [];
  clearFacadeMarker();
  clearFacadeWallCutPreview();
  hideRulerCursor();
  updateFacadeHud();
  toast(`${t('facadeWallCutApplied')} · ${current.length}`, 'info', 2600);
}

function removeFacadeWallCuts(rowIndex) {
  const row = state.facadeRows[rowIndex];
  const hasCuts = (Array.isArray(row?.params?.cutPlanes)
    ? row.params.cutPlanes.length > 0
    : Boolean(row?.params?.cutPlane))
    || (Array.isArray(row?.params?.cutWedges) && row.params.cutWedges.length > 0);
  if (!row || !hasCuts) return;
  const before = cloneFacadeParams(row.params);
  const finalParams = cloneFacadeParams(row.params);
  delete finalParams.cutPlanes;
  delete finalParams.cutPlane;
  delete finalParams.cutWedges;
  replaceFacadeManualCutRow(rowIndex, before);
  recordHistoryAction(t('historyFacade'), () => {
    replaceFacadeManualCutRow(rowIndex, finalParams);
  });
  if (state.facadeCutMode) {
    clearFacadeWallCutPreview();
    hideRulerCursor();
  } else {
    updateFacadeEditHandles();
  }
  toast(t('facadeWallCutRemoved'), 'info', 2400);
}

function removeFacadeWallCut(rowIndex) {
  removeFacadeWallCuts(rowIndex);
}

function cancelFacadeWallCut() {
  if (!state.facadeCutMode) return;
  const rowIndex = state.facadeCutRow;
  state.facadeCutMode = false;
  state.facadeCutKind = 'plane';
  state.facadeCutStage = 'plane';
  state.facadeCutRow = null;
  state.facadeCutPlane = null;
  state.facadeOpeningCutPoints = [];
  state.facadeTwoPlaneCutPlanes = [];
  clearFacadeMarker();
  clearFacadeWallCutPreview();
  hideRulerCursor();
  const sheet = Number.isInteger(rowIndex)
    ? state.facadeSheets.find((item) => item.rowIndex === rowIndex)
    : null;
  if (sheet) {
    selectFacadeSheet(sheet);
    updateFacadeHud();
    return;
  }
  if (state.facadeMode) exitFacadeMode();
  else updateFacadeHud();
}

function handleFacadeClick(clientX, clientY, options = {}) {
  if (state.viewOnly) return;
  if (state.facadeCutMode) {
    handleFacadeWallCutClick(clientX, clientY);
    return;
  }
  if (state.facadeTopCapManualMode) {
    handleFacadeManualTopCapClick(clientX, clientY);
    return;
  }
  if (state.facadeSheetTrimMode) {
    handleFacadeSheetTrimClick(clientX, clientY);
    return;
  }
  if (state.facadeWallManualMode) {
    handleFacadeManualWallClick(clientX, clientY);
    return;
  }
  if (state.facadeRoofManualMode) {
    handleFacadeManualRoofClick(clientX, clientY);
    return;
  }
  if (state.facadeGatesMode) {
    handleFacadeGateClick(clientX, clientY);
    return;
  }

  if (state.facadeRoofMode) {
    const hit = pickFacadeRoofPoint(clientX, clientY);
    if (!hit) {
      const key = (state.facadePurlinTargets || []).length >= 4
        ? 'facadeRoofNoPurlin'
        : 'facadeRoofNoHit';
      toast(t(key), 'info', 2600);
      return;
    }
    if (state.facadeStage === 'first') {
      state.facadeStart = hit;
      state.facadeStage = 'second';
      setFacadeMarker(hit.point);
      updateFacadeHud();
      return;
    }
    const start = state.facadeStart;
    if (!start) {
      state.facadeStage = 'first';
      updateFacadeHud();
      return;
    }
    createFacadeRoof(start, hit);
    return;
  }

  if (state.facadeDetail4Mode) {
    if (options.altKey) {
      const existingSheet = pickFacadeSheetAt(clientX, clientY);
      if (existingSheet) {
        selectFacadeSheet(existingSheet, { fromScene: true });
        return;
      }
    }
    const hit = pickFacadeDetail4Point(clientX, clientY);
    if (!hit) {
      toast(t('facadeDetail4NoHit'), 'info', 2400);
      return;
    }
    createFacadeDetail4Row(hit);
    return;
  }

  if (state.facadeTorblechMode) {
    const hit = pickFacadeDetailFramePoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeTorblechNoHit'), 'info', 2400);
      return;
    }
    createFacadeTorblechRow(hit);
    return;
  }

  if (state.facadeTorblendeMode) {
    const hit = pickFacadeDetailFramePoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeTorblendeNoHit'), 'info', 2400);
      return;
    }
    createFacadeTorblendeRow(hit);
    return;
  }

  if (state.facadeOuterCornerMode) {
    const captured = new Map();
    const acceptCornerSheet = facadeCornerSheetAccept(captured);
    const sheet = pickFacadeSheetAt(
      clientX,
      clientY,
      acceptCornerSheet,
      { ignoreModelOcclusion: true },
    );
    if (!sheet) {
      toast(t('facadeCornerPickSheet'), 'info', 2600);
      return;
    }
    const wall = captured.get(sheet) || captureFacadeCornerWall(sheet);
    if (!wall) {
      toast(t('facadeCornerPickSheet'), 'info', 2600);
      return;
    }
    if (!state.facadeCornerStart) {
      state.facadeCornerStart = wall;
      state.facadeStage = 'second';
      const marker = new THREE.Vector3();
      sheet.mesh?.getWorldPosition?.(marker);
      setFacadeMarker(marker);
      updateFacadeCornerSheetHighlight(sheet);
      updateFacadeHud();
      return;
    }
    if (wall.row === state.facadeCornerStart.row) {
      toast(t('facadeCornerSameWall'), 'info', 2600);
      return;
    }
    createFacadeOuterCornerRow(state.facadeCornerStart, wall);
    state.facadeCornerStart = null;
    clearFacadeSheetOutline();
    resetFacadeRoofPlacement();
    return;
  }

  if (state.facadeDetailFrameMode) {
    const hit = pickFacadeDetailFramePoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeDetailNoHit'), 'info', 2400);
      return;
    }
    createFacadeDetailFrameRow(hit);
    return;
  }

  if (state.facadeDetailSpanMode) {
    if (options.altKey) {
      const existingSheet = pickFacadeSheetAt(clientX, clientY);
      if (existingSheet) {
        selectFacadeSheet(existingSheet, { fromScene: true });
        return;
      }
    }
    const hit = pickFacadeDetailSpanPoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeDetailSpanNoHit'), 'info', 2400);
      return;
    }
    if (state.facadeStage === 'first') {
      state.facadeStart = hit;
      state.facadeStage = 'second';
      setFacadeMarker(hit.point);
      updateFacadeHud();
      return;
    }
    const start = state.facadeStart;
    if (!start) {
      state.facadeStage = 'first';
      updateFacadeHud();
      return;
    }
    createFacadeDetailSpanRow(start, hit);
    return;
  }

  if (state.facadeDetailRunMode) {
    if (options.altKey) {
      const existingSheet = pickFacadeSheetAt(clientX, clientY);
      if (existingSheet) {
        selectFacadeSheet(existingSheet, { fromScene: true });
        return;
      }
    }
    const hit = pickFacadeDetailSpanPoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeDetailSpanNoHit'), 'info', 2400);
      return;
    }
    if (state.facadeStage === 'first') {
      state.facadeStart = hit;
      state.facadeStage = 'second';
      setFacadeMarker(hit.point);
      updateFacadeHud();
      return;
    }
    const start = state.facadeStart;
    if (!start) {
      state.facadeStage = 'first';
      updateFacadeHud();
      return;
    }
    createFacadeDetailRunRow(start, hit);
    return;
  }

  if (state.facadeCapMode) {
    if (options.altKey) {
      const existingSheet = pickFacadeSheetAt(clientX, clientY);
      if (existingSheet) {
        selectFacadeSheet(existingSheet, { fromScene: true });
        return;
      }
    }
    const hit = pickFacadeCapPoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeCapNoHit'), 'info', 2400);
      return;
    }
    if (state.facadeElement?.capAuto === true) {
      createFacadeAutoTopCapRow(hit);
      return;
    }
    if (state.facadeStage === 'first') {
      state.facadeStart = hit;
      state.facadeStage = 'second';
      setFacadeMarker(hit.point);
      updateFacadeHud();
      return;
    }
    const start = state.facadeStart;
    if (!start) {
      state.facadeStage = 'first';
      updateFacadeHud();
      return;
    }
    createFacadeCapRow(start, hit);
    return;
  }

  if (state.facadeUnderMode) {
    if (options.altKey) {
      const existingSheet = pickFacadeSheetAt(clientX, clientY);
      if (existingSheet) {
        selectFacadeSheet(existingSheet, { fromScene: true });
        return;
      }
    }
    const hit = pickFacadeUnderPoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeUnderNoHit'), 'info', 2400);
      return;
    }
    if (state.facadeStage === 'first') {
      state.facadeStart = hit;
      state.facadeStage = 'second';
      setFacadeMarker(hit.point);
      updateFacadeHud();
      return;
    }
    const start = state.facadeStart;
    if (!start) {
      state.facadeStage = 'first';
      updateFacadeHud();
      return;
    }
    createFacadeUnderRow(start, hit);
    return;
  }

  if (state.facadeBlendeMode) {
    if (options.altKey) {
      const existingSheet = pickFacadeSheetAt(clientX, clientY);
      if (existingSheet) {
        selectFacadeSheet(existingSheet, { fromScene: true });
        return;
      }
    }
    const hit = pickFacadeBlendePoint(clientX, clientY);
    if (!hit) {
      toast(t('facadeBlendeNoHit'), 'info', 2200);
      return;
    }
    if (state.facadeStage === 'first') {
      state.facadeStart = hit;
      state.facadeStage = 'second';
      setFacadeMarker(hit.point);
      updateFacadeHud();
      return;
    }
    const start = state.facadeStart;
    if (!start) {
      state.facadeStage = 'first';
      updateFacadeHud();
      return;
    }
    createFacadeBlendeRow(start, hit);
    return;
  }

  const preferSheet = Boolean(options.altKey);

  if (preferSheet) {
    const existingSheet = pickFacadeSheetAt(clientX, clientY);
    if (existingSheet) {
      selectFacadeSheet(existingSheet, { fromScene: true });
      return;
    }
  } else {
    // A plain click on an already placed sheet selects it (whole row first,
    // then the individual sheet) instead of starting another wall row on the
    // wood behind it.
    const existingSheet = pickFacadeSheetAt(clientX, clientY);
    if (existingSheet) {
      selectFacadeSheet(existingSheet, { fromScene: true });
      return;
    }
  }

  let hit = state.facadeBaseMode
    ? pickFacadeBasePoint(clientX, clientY)
    : pickFacadePoint(clientX, clientY);
  if (!hit && !state.facadeBaseMode && state.facadeStage === 'second' && state.facadeStart) {
    const ray = facadePointerRay(clientX, clientY);
    if (ray) {
      const start = state.facadeStart;
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        start.normal.clone().normalize(),
        start.point,
      );
      const point = ray.intersectPlane(plane, new THREE.Vector3());
      if (point) {
        hit = {
          point,
          normal: start.normal.clone(),
          element: start.element,
          kind: 'plane',
          hit: null,
        };
      }
    }
  }

  if (!hit) {
    const existingSheet = pickFacadeSheetAt(clientX, clientY);
    if (existingSheet) {
      selectFacadeSheet(existingSheet, { fromScene: true });
      return;
    }
    toast(t('facadeNoHit'), 'info', 2200);
    return;
  }

  if (state.facadeStage === 'first') {
    state.facadeStart = hit;
    state.facadeStage = 'second';
    setFacadeMarker(hit.point);
    updateFacadeHud();
    return;
  }

  const start = state.facadeStart;
  if (!start) {
    state.facadeStage = 'first';
    updateFacadeHud();
    return;
  }

  if (state.facadeBaseMode) {
    const best = facadeBaseCandidateFromHits(start, hit);
    if (!best) {
      toast(t('facadeBadRow'), 'info', 2600);
      return;
    }
    createFacadeBase(best);
    return;
  }

  const candidates = [];
  for (const source of [start, hit]) {
    const candidate = facadePlaneCandidate(source);
    if (!candidate) continue;
    if (candidates.some((existing) => (
      Math.abs(existing.plane.distanceToPoint(source.point)) < 0.01
      && Math.abs(existing.normal.dot(candidate.normal)) > 0.999
    ))) continue;

    const first = candidate.project(start.point);
    const second = candidate.project(hit.point);
    const raw = second.clone().sub(first);
    raw.y = 0;
    const length = raw.length();
    if (length < 0.2) continue;
    candidates.push({ ...candidate, first, second, raw, length });
  }

  const best = candidates
    .sort((a, b) => b.length - a.length || a.cameraDistance - b.cameraDistance)[0];

  if (!best) {
    toast(t('facadeBadRow'), 'info', 2600);
    return;
  }

  const normal = best.normal;
  const startPoint = best.first;
  const secondPoint = best.second;
  const raw = best.raw;
  const length = best.length;
  const direction = raw.clone().normalize();
  const axisZ = normal.clone();
  const axisY = new THREE.Vector3(0, 1, 0).addScaledVector(axisZ, -axisZ.y);
  if (axisY.lengthSq() < 1e-6) axisY.set(0, 1, 0);
  axisY.normalize();
  const axisX = new THREE.Vector3().crossVectors(axisY, axisZ).normalize();
  const originPoint = axisX.dot(raw) >= 0 ? startPoint.clone() : secondPoint.clone();

  const concreteY = findFacadeConcreteY(startPoint);
  const bottomProfile = buildFacadeBottomProfile(
    new THREE.Vector3(originPoint.x, 0, originPoint.z),
    axisX,
    length,
    state.facadeOffset,
  );
  const bottomY = bottomProfile?.length
    ? Math.min(...bottomProfile.map((point) => point.y))
    : concreteY + state.facadeOffset;
  const origin = new THREE.Vector3(originPoint.x, bottomY, originPoint.z)
    .addScaledVector(axisZ, FACADE_WALL_STANDOFF);

  const width = state.facadeBase?.width || state.facadeElement?.width || 1.0839;
  const effectiveWidth = state.facadeElement?.effectiveWidth || 1.035;
  const count = Math.max(1, Math.min(200, Math.ceil((length - width) / effectiveWidth) + 1));
  const params = {
    elementId: state.facadeElement?.id || 'wandtrapezblech',
    origin: origin.toArray(),
    axisX: axisX.toArray(),
    axisY: axisY.toArray(),
    axisZ: axisZ.toArray(),
    bottomY,
    offset: state.facadeOffset,
    color: facadeElementColor(state.facadeElement),
    width,
    height: state.facadeBase?.height || 1,
    effectiveWidth,
    count,
    length,
  };
  if (bottomProfile?.length) params.bottomProfile = bottomProfile;

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeRow(params);
    if (group) {
      placed = group.children.length;
      state.facadeRows.push({ group, params });
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    state.facadeStage = 'first';
    state.facadeStart = null;
    clearFacadeMarker();
    updateFacadeHud();
    toast(t('facadePlaced', { n: placed }), 'info', 2400);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
}

function facadeModelSlopeExtent(origin, axis) {
  const bounds = facadeModelBounds();
  let max = 0;
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        max = Math.max(max, new THREE.Vector3(x, y, z).sub(origin).dot(axis));
      }
    }
  }
  return Math.max(0, max);
}

function facadeRoofBeamProfile(pointA, pointB, widthAxis, halfRun = 12, section = null) {
  const beams = state.facadePurlinTargets || [];
  if (!beams.length) return null;

  const center = pointA.clone().add(pointB).multiplyScalar(0.5);
  const slopeAxis = new THREE.Vector3(-widthAxis.z, 0, widthAxis.x);
  let widthMin = pointA.dot(widthAxis);
  let widthMax = pointB.dot(widthAxis);
  if (widthMin > widthMax) [widthMin, widthMax] = [widthMax, widthMin];

  const bins = new Map();
  const bbox = new THREE.Box3();
  const size = new THREE.Vector3();

  const samples = state.facadePurlinSamples || [];
  if (samples.length) {
    for (const sample of samples) {
      if (Math.abs(sample.y - center.y) > 5) continue;
      if (section && Math.abs(sample.y - section.y) > section.band) continue;
      const width = (sample.x - center.x) * widthAxis.x + (sample.z - center.z) * widthAxis.z;
      if (width < widthMin - 0.4 || width > widthMax + 0.4) continue;
      const t = (sample.x - center.x) * slopeAxis.x + (sample.z - center.z) * slopeAxis.z;
      if (Math.abs(t) > halfRun) continue;
      const key = Math.round(t * 20) / 20;
      const current = bins.get(key);
      if (!current || sample.y > current.y) bins.set(key, { t: key, y: sample.y });
    }
    if (bins.size >= 3) return [...bins.values()].sort((a, b) => a.t - b.t);
    bins.clear();
  }

  for (const element of beams) {
    const object = element.object;
    if (!object) continue;
    bbox.setFromObject(object);
    if (bbox.isEmpty()) continue;
    bbox.getSize(size);
    if (size.y > 0.8) continue;

    const horizontal = [size.x, size.z].sort((a, b) => a - b);
    if (horizontal[1] < 1.2 || horizontal[0] > 0.8) continue;
    if (Math.abs(bbox.max.y - center.y) > 5) continue;
    if (section && Math.abs(bbox.max.y - section.y) > section.band) continue;

    const longAlongX = size.x >= size.z;
    const longDot = Math.abs(longAlongX ? widthAxis.x : widthAxis.z);
    if (longDot < 0.6) continue;

    let minWidth = Infinity;
    let maxWidth = -Infinity;
    for (const x of [bbox.min.x, bbox.max.x]) {
      for (const z of [bbox.min.z, bbox.max.z]) {
        const value = x * widthAxis.x + z * widthAxis.z;
        minWidth = Math.min(minWidth, value);
        maxWidth = Math.max(maxWidth, value);
      }
    }
    if (maxWidth < widthMin - 0.4 || minWidth > widthMax + 0.4) continue;

    const cx = (bbox.min.x + bbox.max.x) * 0.5;
    const cz = (bbox.min.z + bbox.max.z) * 0.5;
    const t = (cx - center.x) * slopeAxis.x + (cz - center.z) * slopeAxis.z;
    if (Math.abs(t) > halfRun) continue;

    const key = Math.round(t * 20) / 20;
    const current = bins.get(key);
    if (!current || bbox.max.y > current.y) bins.set(key, { t: key, y: bbox.max.y });
  }

  if (bins.size < 3) return null;
  return [...bins.values()].sort((a, b) => a.t - b.t);
}

function facadeRoofGlobalProfile(widthAxis, widthMin, widthMax, centerY, section = null) {
  const samples = state.facadePurlinSamples || [];
  if (!samples.length) return null;

  const slopeAxis = new THREE.Vector3(-widthAxis.z, 0, widthAxis.x);
  const bins = new Map();
  for (const sample of samples) {
    if (Math.abs(sample.y - centerY) > 12) continue;
    if (section && Math.abs(sample.y - section.y) > section.band) continue;
    const width = sample.x * widthAxis.x + sample.z * widthAxis.z;
    if (width < widthMin - 2 || width > widthMax + 2) continue;
    const t = sample.x * slopeAxis.x + sample.z * slopeAxis.z;
    const key = Math.round(t * 20) / 20;
    const current = bins.get(key);
    if (!current || sample.y > current.y) bins.set(key, { t: key, y: sample.y });
  }

  if (bins.size < 3) return null;
  return [...bins.values()].sort((a, b) => a.t - b.t);
}

function facadeRoofProfileSegment(profile, tClick) {
  if (!profile || profile.length < 3) return null;

  let start = 0;
  let best = Infinity;
  for (let index = 0; index < profile.length; index += 1) {
    const distance = Math.abs(profile[index].t - tClick);
    if (distance < best) {
      best = distance;
      start = index;
    }
  }

  const local = profile.filter((point) => Math.abs(point.t - profile[start].t) <= 2);
  const localLine = fitFacadeProfileLine(local);
  if (!localLine || !Number.isFinite(localLine.slope)) return null;
  if (Math.abs(localLine.slope) < 0.005) return null;

  const slope = localLine.slope;
  const intercept = localLine.intercept;
  const fits = (point) => Math.abs(point.y - (slope * point.t + intercept)) <= 0.12;
  const sameDirection = (dy) => Math.abs(dy) < 0.03 || Math.sign(dy) === Math.sign(slope);

  let left = start;
  while (left > 0) {
    const current = profile[left];
    const previous = profile[left - 1];
    if (current.t - previous.t > 2) break;
    if (!sameDirection(current.y - previous.y)) break;
    if (!fits(previous)) break;
    left -= 1;
  }

  let right = start;
  while (right < profile.length - 1) {
    const current = profile[right];
    const next = profile[right + 1];
    if (next.t - current.t > 2) break;
    if (!sameDirection(next.y - current.y)) break;
    if (!fits(next)) break;
    right += 1;
  }

  const segment = profile.slice(left, right + 1);
  if (segment.length < 3) return null;

  const maxY = Math.max(...segment.map((point) => point.y));
  const top = segment.filter((point) => point.y >= maxY - 0.03);
  const topMin = Math.min(...top.map((point) => point.t));
  const topMax = Math.max(...top.map((point) => point.t));
  let fitPoints = segment;
  if (top.length >= 2 && topMax - topMin >= 0.5) {
    const lower = segment.filter((point) => point.y < maxY - 0.03 || point.t < topMin - 0.01);
    if (lower.length >= 3) fitPoints = lower;
  }

  const fit = fitFacadeProfileLine(fitPoints);
  if (!fit || !Number.isFinite(fit.slope) || Math.abs(fit.slope) < 0.005) return null;
  return {
    slope: fit.slope,
    intercept: fit.intercept,
    tMin: segment[0].t,
    tMax: segment[segment.length - 1].t,
    count: segment.length,
  };
}

function facadeRoofProfileSpan(profile, tClick, preferredSign = 0) {
  if (!profile || profile.length < 2) return null;

  let start = 0;
  let bestDistance = Infinity;
  for (let index = 0; index < profile.length; index += 1) {
    const distance = Math.abs(profile[index].t - tClick);
    if (distance < bestDistance) {
      bestDistance = distance;
      start = index;
    }
  }

  let uphill = preferredSign > 0 ? 1 : preferredSign < 0 ? -1 : 0;
  if (!uphill) {
    const before = start > 0 ? profile[start].y - profile[start - 1].y : 0;
    const after = start < profile.length - 1 ? profile[start + 1].y - profile[start].y : 0;
    uphill = Math.abs(after) >= Math.abs(before)
      ? (after >= 0 ? 1 : -1)
      : (before >= 0 ? 1 : -1);
  }

  // Climb the clicked slope until the purlin tops stop rising. The flat part
  // at the top is the ridge (gable) or the crest (single slope). A real drop
  // after that plateau is the opposite slope of a gable.
  let high = start;
  let maxY = profile[start].y;
  let ridgeDrop = false;
  for (let index = start + uphill; index >= 0 && index < profile.length; index += uphill) {
    const previous = profile[index - uphill];
    const point = profile[index];
    if (Math.abs(point.t - previous.t) > 2) break;
    if (point.y >= maxY - 0.03) {
      maxY = Math.max(maxY, point.y);
      high = index;
      continue;
    }
    ridgeDrop = true;
    break;
  }

  // Follow the same slope down to its eave. A gap or a rising point means the
  // next roof section starts, so the sheet must stop here.
  let low = start;
  let minY = profile[start].y;
  for (let index = start - uphill; index >= 0 && index < profile.length; index -= uphill) {
    const previous = profile[index + uphill];
    const point = profile[index];
    if (Math.abs(point.t - previous.t) > 2) break;
    if (point.y <= minY + 0.03) {
      minY = Math.min(minY, point.y);
      low = index;
      continue;
    }
    break;
  }

  const lo = Math.min(low, high);
  const hi = Math.max(low, high);
  const points = profile.slice(lo, hi + 1);

  // A ridge purlin (or a flat crest) is horizontal and would pull the fitted
  // slope towards zero, so fit the sloping part only.
  const topY = Math.max(...points.map((point) => point.y));
  const sloping = points.filter((point) => point.y < topY - 0.03);
  const line = fitFacadeProfileLine(sloping.length >= 3 ? sloping : points);
  if (!line || !Number.isFinite(line.slope) || Math.abs(line.slope) < 0.005) return null;

  let opposite = null;
  if (ridgeDrop) {
    const beyond = profile.filter((point) => {
      const delta = (point.t - profile[high].t) * uphill;
      return delta > 0.05 && delta <= 4;
    });
    if (beyond.length >= 2) {
      const oppositeLine = fitFacadeProfileLine(beyond);
      if (oppositeLine && Number.isFinite(oppositeLine.slope)
        && Math.abs(oppositeLine.slope) >= 0.01
        && Math.sign(oppositeLine.slope) !== Math.sign(line.slope)) {
        const denominator = line.slope - oppositeLine.slope;
        if (Math.abs(denominator) > 1e-4) {
          const ridgeT = (oppositeLine.intercept - line.intercept) / denominator;
          if (Number.isFinite(ridgeT) && Math.abs(ridgeT - profile[high].t) <= 1.5) {
            opposite = { ridgeT, line: oppositeLine };
          }
        }
      }
    }
  }

  return {
    line,
    tLow: profile[low].t,
    tHigh: opposite ? opposite.ridgeT : profile[high].t,
    gable: Boolean(opposite),
  };
}

function facadeRoofLocalWidthAxis(startHit) {
  const purlins = state.facadePurlinTargets || [];
  const element = startHit?.element;
  if (element && purlins.includes(element) && element.object) {
    const bbox = new THREE.Box3().setFromObject(element.object);
    if (!bbox.isEmpty()) {
      const size = bbox.getSize(new THREE.Vector3());
      const horizontal = [size.x, size.z].sort((a, b) => a - b);
      if (horizontal[1] >= 1.2 && horizontal[0] <= 0.8) {
        return size.x >= size.z
          ? new THREE.Vector3(1, 0, 0)
          : new THREE.Vector3(0, 0, 1);
      }
    }
  }

  const axis = state.facadePurlinAxis;
  if (axis && Math.hypot(axis.x, axis.y) > 0.5) {
    return new THREE.Vector3(axis.x, 0, axis.y).normalize();
  }

  return null;
}

function facadeRoofCornerProjection(bbox, axis) {
  let min = Infinity;
  let max = -Infinity;
  for (const x of [bbox.min.x, bbox.max.x]) {
    for (const y of [bbox.min.y, bbox.max.y]) {
      for (const z of [bbox.min.z, bbox.max.z]) {
        const value = x * axis.x + y * axis.y + z * axis.z;
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
    }
  }
  return { min, max };
}

function facadeRoofBoxExtent(bbox, axis) {
  const { min, max } = facadeRoofCornerProjection(bbox, axis);
  return max - min;
}

function facadeRoofBlendeEdge(
  center, slopeAxis, widthAxis, widthMin, widthMax, tLow, roofY, slopeUp = 0,
) {
  const centerProjection = center.dot(slopeAxis);
  let best = null;

  for (const element of state.facadeWallTargets || []) {
    const bbox = new THREE.Box3().setFromObject(element.object);
    if (bbox.isEmpty()) continue;
    const size = bbox.getSize(new THREE.Vector3());
    if (size.y < 0.3 || size.y > 0.65) continue;
    if (facadeRoofBoxExtent(bbox, slopeAxis) > 0.25) continue;
    if (facadeRoofBoxExtent(bbox, widthAxis) < 1) continue;

    const width = facadeRoofCornerProjection(bbox, widthAxis);
    if (width.max < widthMin - 0.3 || width.min > widthMax + 0.3) continue;

    const t = facadeRoofCornerProjection(bbox, slopeAxis).min - centerProjection;
    if (t < tLow - 4 || t > tLow + 0.4) continue;

    // The eave trim follows the roof plane, so compare its top to the plane
    // height at its own position instead of the height at the clicked row.
    const planeY = roofY + slopeUp * (t - tLow);
    if (Math.abs(bbox.max.y - planeY) > 0.5) continue;
    if (best === null || t < best) best = t;
  }

  return best;
}

function facadeRoofRidgeCapCenter(profile, highT) {
  const near = profile.filter((point) => point.t >= highT - 1.5 && point.t <= highT + 3);
  if (!near.length) return null;

  const maxY = Math.max(...near.map((point) => point.y));
  const top = near.filter((point) => point.y >= maxY - 0.03);
  if (top.length < 2) return null;

  const beyond = profile.filter((point) => point.t > highT + 0.15 && point.t <= highT + 2.2);
  if (!beyond.length) return null;
  if (!beyond.some((point) => point.y < maxY - 0.05)) return null;

  const minT = Math.min(...top.map((point) => point.t));
  const maxT = Math.max(...top.map((point) => point.t));
  if (maxT - minT < 0.5) return null;

  const center = top.reduce((sum, point) => sum + point.t, 0) / top.length;
  if (center < highT - 0.6 || center > highT + 2.5) return null;
  return center;
}

function facadeRoofOppositeRidge(profile, slope, intercept, highT, uphillSign) {
  const candidates = profile.filter((point) => {
    const delta = (point.t - highT) * uphillSign;
    return delta > 0.05 && delta <= 4;
  });
  if (candidates.length < 2) return null;

  for (let start = 0; start < Math.min(2, candidates.length - 1); start += 1) {
    const fit = fitFacadeProfileLine(candidates.slice(start));
    if (!fit || !Number.isFinite(fit.slope) || Math.abs(fit.slope) < 0.01) continue;
    if (Math.sign(fit.slope) === Math.sign(slope)) continue;

    const denominator = slope - fit.slope;
    if (Math.abs(denominator) < 1e-4) continue;
    const ridgeT = (fit.intercept - intercept) / denominator;
    if (!Number.isFinite(ridgeT)) continue;
    if (ridgeT < highT - 0.6 || ridgeT > highT + 2.5) continue;
    return ridgeT;
  }

  return null;
}

function facadeRoofRearEnd(center, slopeAxis, widthAxis, widthMin, widthMax, highT, roofY, bounds) {
  const centerProjection = center.dot(slopeAxis);
  let best = null;

  for (const element of state.facadeWallTargets || []) {
    const bbox = new THREE.Box3().setFromObject(element.object);
    if (bbox.isEmpty()) continue;
    const size = bbox.getSize(new THREE.Vector3());
    if (size.y < 1.2) continue;
    if (facadeRoofBoxExtent(bbox, widthAxis) < 2) continue;
    if (facadeRoofBoxExtent(bbox, slopeAxis) > 0.8) continue;
    if (bbox.max.y < roofY - 1.5) continue;
    if (bbox.min.y > roofY + 1) continue;

    const width = facadeRoofCornerProjection(bbox, widthAxis);
    if (width.max < widthMin - 0.5 || width.min > widthMax + 0.5) continue;

    const t = facadeRoofCornerProjection(bbox, slopeAxis).max - centerProjection;
    if (t < highT - 0.2 || t > highT + 4) continue;
    if (best === null || t < best) best = t;
  }

  if (best !== null) return best;

  const farT = facadeRoofCornerProjection(bounds, slopeAxis).max - centerProjection;
  if (farT - highT >= 0.05 && farT - highT <= 1.5) return farT;
  return highT;
}

function createFacadeRoofPurlinSolution(startHit, endHit) {
  if ((state.facadePurlinTargets || []).length < 4) return null;

  const pointA = startHit.point.clone();
  const pointB = endHit.point.clone();
  const section = { y: (pointA.y + pointB.y) / 2, band: 1.8 };
  const raw = pointB.clone().sub(pointA);
  const flat = new THREE.Vector3(raw.x, 0, raw.z);
  if (flat.lengthSq() < 0.04) return null;

  let widthAxis = flat.clone().normalize();
  const localAxis = facadeRoofLocalWidthAxis(startHit);
  if (localAxis) {
    widthAxis.copy(localAxis);
    if (widthAxis.dot(flat) < 0) widthAxis.negate();
  }

  const initialProfile = facadeRoofBeamProfile(pointA, pointB, widthAxis, 12, section);
  if (!initialProfile) return null;
  const segment = facadeRoofProfileSegment(initialProfile, 0);

  const slopeAxis = new THREE.Vector3(-widthAxis.z, 0, widthAxis.x);
  const preferredSign = segment ? Math.sign(segment.slope) : 0;
  const firstSlopeH = slopeAxis.clone()
    .multiplyScalar(preferredSign || 1)
    .normalize();
  widthAxis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), firstSlopeH).normalize();
  if (widthAxis.dot(raw) < 0) widthAxis.negate();

  const center = pointA.clone().add(pointB).multiplyScalar(0.5);
  const centerWidth = center.dot(widthAxis);
  const widthA = pointA.dot(widthAxis);
  const widthB = pointB.dot(widthAxis);
  const widthMin = Math.min(widthA, widthB);
  const widthMax = Math.max(widthA, widthB);

  const slopeAxisFinal = new THREE.Vector3(-widthAxis.z, 0, widthAxis.x);
  let span = null;
  const globalProfile = facadeRoofGlobalProfile(widthAxis, widthMin, widthMax, center.y, section);
  if (globalProfile) {
    const tClick = center.x * slopeAxisFinal.x + center.z * slopeAxisFinal.z;
    span = facadeRoofProfileSpan(
      globalProfile.map((point) => ({ t: point.t - tClick, y: point.y })),
      0,
      preferredSign,
    );
  }

  if (!span) {
    const refinedProfile = facadeRoofBeamProfile(pointA, pointB, widthAxis, 12, section);
    if (refinedProfile) {
      const refinedSegment = facadeRoofProfileSegment(refinedProfile, 0);
      span = facadeRoofProfileSpan(
        refinedProfile,
        0,
        refinedSegment ? Math.sign(refinedSegment.slope) : preferredSign,
      );
    }
  }

  if (!span) return null;

  const line = span.line;
  const slope = line.slope;
  const uphillSign = Math.sign(slope);
  const slopeUp = Math.abs(slope);
  const slopeH = slopeAxisFinal.clone().multiplyScalar(uphillSign).normalize();
  const slopeDir = new THREE.Vector3(slopeH.x, slopeUp, slopeH.z).normalize();
  const width = Math.abs(raw.dot(widthAxis));
  if (width < 0.2) return null;

  const sMin = span.tLow * uphillSign;
  const sMax = span.tHigh * uphillSign;
  let sLow = Math.min(sMin, sMax);
  let sHigh = Math.max(sMin, sMax);
  let gable = span.gable;
  let endFound = span.gable;
  const yAt = (s) => slopeUp * s + line.intercept;
  const roofYLow = yAt(sLow);
  const roofYHigh = yAt(sHigh);

  let blendeFound = false;
  const blendeT = facadeRoofBlendeEdge(
    center, slopeH, widthAxis, widthMin, widthMax, sLow, roofYLow, slopeUp,
  );
  if (blendeT !== null && blendeT < sLow - 0.005) {
    sLow = blendeT;
    blendeFound = true;
  }

  if (!gable) {
    const rearT = facadeRoofRearEnd(
      center, slopeH, widthAxis, widthMin, widthMax, sHigh, roofYHigh, facadeModelBounds(),
    );
    if (rearT > sHigh + 0.005) {
      sHigh = rearT;
      endFound = true;
    } else if (rearT >= sHigh - 0.25) {
      // A wall or deck edge just below the last purlin is the real roof end.
      sHigh = Math.min(sHigh, rearT);
      endFound = true;
    }
  }

  if (!blendeFound) sLow -= 0.02;
  if (!endFound) sHigh += 0.04;
  if (sHigh <= sLow + 0.1) return null;

  const length = (sHigh - sLow) * Math.sqrt(1 + slopeUp * slopeUp);
  if (length < 0.3) return null;

  const leftPoint = widthA <= widthB ? pointA : pointB;
  const rightPoint = widthA <= widthB ? pointB : pointA;

  let axisX = widthAxis.clone();
  let axisY = slopeDir.clone();
  let axisZ = new THREE.Vector3().crossVectors(axisX, axisY).normalize();
  let origin = center.clone()
    .addScaledVector(slopeH, sLow)
    .addScaledVector(widthAxis, leftPoint.dot(widthAxis) - centerWidth);
  origin.y = yAt(sLow);

  if (axisZ.y < 0) {
    axisX.negate();
    axisZ.negate();
    origin = center.clone()
      .addScaledVector(slopeH, sLow)
      .addScaledVector(widthAxis, rightPoint.dot(widthAxis) - centerWidth);
    origin.y = yAt(sLow);
  }

  return { origin, axisX, axisY, axisZ, width, length, gable };
}

function facadeRoofNormalFromHits(startHit, endHit, eaveMid, widthDir, width, bottomY) {
  const normals = [];
  for (const hit of [startHit, endHit]) {
    if (!hit?.normal) continue;
    const normal = hit.normal.clone();
    if (normal.y < 0.2) continue;
    normals.push(normal);
  }

  if (normals.length) {
    if (normals.length === 2 && normals[0].dot(normals[1]) < 0.9) {
      normals.length = 1;
    }
    const normal = normals.reduce((sum, item) => sum.add(item), new THREE.Vector3());
    if (normal.lengthSq() > 1e-8) {
      normal.normalize();
      if (normal.y < 0) normal.negate();
      if (normal.y >= 0.2) return normal;
    }
  }

  const plane = buildFacadePurlinPlane(eaveMid, widthDir, width, bottomY);
  if (!plane) return null;
  const normal = new THREE.Vector3(-plane.slopeX, 1, -plane.slopeZ).normalize();
  return normal.y >= 0 ? normal : normal.negate();
}

function facadeRoofSlope(roofNormal, widthDir, eaveMid) {
  const slopeH = new THREE.Vector3().crossVectors(roofNormal, widthDir);
  if (slopeH.lengthSq() < 1e-8) return null;
  slopeH.y = 0;
  if (slopeH.lengthSq() < 1e-8) return null;
  slopeH.normalize();

  const center = facadeModelBounds().getCenter(new THREE.Vector3());
  if (slopeH.dot(center.clone().sub(eaveMid)) < 0) slopeH.negate();

  const slopeDir = slopeH.clone().addScaledVector(roofNormal, -slopeH.dot(roofNormal));
  if (slopeDir.lengthSq() < 1e-8) return null;
  slopeDir.normalize();
  if (slopeDir.y < 0) slopeDir.negate();
  return { slopeH, slopeDir };
}

function facadeRoofObjectsForSlope(startHit, endHit) {
  const objects = [];
  for (const hit of [startHit, endHit]) {
    const object = hit?.element?.object;
    if (object && !objects.includes(object)) objects.push(object);
  }
  if (!objects.length) {
    const targets = state.facadePurlinTargets?.length
      ? state.facadePurlinTargets
      : state.facadeTargets || [];
    for (const element of targets) {
      if (element?.object) objects.push(element.object);
    }
  }
  return objects;
}

function facadeRoofSupport(objects, origin, axis) {
  let min = 0;
  let max = 0;
  const point = new THREE.Vector3();

  for (const object of objects) {
    const bbox = new THREE.Box3().setFromObject(object);
    if (bbox.isEmpty()) continue;

    for (const x of [bbox.min.x, bbox.max.x]) {
      for (const y of [bbox.min.y, bbox.max.y]) {
        for (const z of [bbox.min.z, bbox.max.z]) {
          const t = point.set(x, y, z).sub(origin).dot(axis);
          if (t < min) min = t;
          if (t > max) max = t;
        }
      }
    }
  }

  return { min, max };
}

function facadeRoofEaveShift(origin, slopeH, slopeDir, objects) {
  const { min } = facadeRoofSupport(objects, origin, slopeH);
  const slopeDot = slopeDir.dot(slopeH);
  if (min > -0.01 || Math.abs(slopeDot) < 1e-6) return 0;
  return -min / slopeDot;
}

function facadeRoofFarLength(origin, slopeH, slopeDir, objects) {
  const { max } = facadeRoofSupport(objects, origin, slopeH);
  const slopeDot = slopeDir.dot(slopeH);
  if (max < 0.01 || Math.abs(slopeDot) < 1e-6) return 0;
  return max / slopeDot;
}

function facadeRoofHasGableFarSide(origin, slopeH, farLength, eaveY, farEdgeY, clickedObjects) {
  for (const element of state.facadePurlinTargets || []) {
    const object = element.object;
    if (!object || clickedObjects.includes(object)) continue;

    const bbox = new THREE.Box3().setFromObject(object);
    if (bbox.isEmpty()) continue;
    if (bbox.min.y < eaveY - 0.5) continue;
    if (bbox.max.y < farEdgeY - 0.35) continue;

    const center = bbox.getCenter(new THREE.Vector3());
    const t = center.sub(origin).dot(slopeH);
    if (t > farLength + 0.2) return true;
  }

  return false;
}

function facadeRoofRearWallLength(eaveMid, slopeH, slopeDir) {
  const targets = state.facadeWallTargets || [];
  let best = 0;

  for (const element of targets) {
    const object = element.object;
    if (!object) continue;
    const bbox = new THREE.Box3().setFromObject(object);
    if (bbox.isEmpty()) continue;
    const size = bbox.getSize(new THREE.Vector3());
    if (size.y < 0.5) continue;

    const center = bbox.getCenter(new THREE.Vector3());
    if (center.clone().sub(eaveMid).dot(slopeH) < 0.2) continue;

    const longX = size.x >= size.z;
    const longAxis = longX ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    if (Math.abs(longAxis.dot(slopeH)) > 0.6) continue;

    let near = Infinity;
    let far = -Infinity;
    for (const x of [bbox.min.x, bbox.max.x]) {
      for (const z of [bbox.min.z, bbox.max.z]) {
        const t = new THREE.Vector3(x, center.y, z).sub(eaveMid).dot(slopeH);
        near = Math.min(near, t);
        far = Math.max(far, t);
      }
    }
    if (far < 0.2) continue;

    const slopeDot = slopeH.dot(slopeDir);
    if (Math.abs(slopeDot) < 1e-6) continue;
    const length = near / slopeDot;
    if (Number.isFinite(length) && length > best) best = length;
  }

  return best;
}

function resetFacadeRoofPlacement() {
  state.facadeStage = 'first';
  state.facadeStart = null;
  clearFacadeMarker();
  updateFacadeHud();
}

function placeFacadeRoof(solution) {
  const info = state.facadeGeometries?.[state.facadeElement?.id] || null;
  const sheetWidth = info?.base?.width || state.facadeBase?.width || 1;
  const sheetHeight = info?.base?.height || state.facadeBase?.height || 1;
  const params = {
    kind: 'roof',
    elementId: state.facadeElement?.id || 'trapezblech',
    origin: solution.origin.toArray(),
    axisX: solution.axisX.toArray(),
    axisY: solution.axisY.toArray(),
    axisZ: solution.axisZ.toArray(),
    width: solution.width,
    length: solution.length,
    sheetWidth,
    sheetHeight,
    effectiveWidth: state.facadeElement?.effectiveWidth || sheetWidth,
    color: facadeElementColor(state.facadeElement),
    offset: 0,
    bottomY: solution.origin.y,
    gable: Boolean(solution.gable),
  };

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeRoof(params);
    if (group) {
      placed = group.children.length;
      state.facadeRows.push({ group, params });
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    toast(t('facadeRoofPlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeRoofBad'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

function createFacadeRoof(startHit, endHit) {
  const pointA = startHit.point.clone();
  const pointB = endHit.point.clone();
  const flat = new THREE.Vector3(pointB.x - pointA.x, 0, pointB.z - pointA.z);
  if (flat.lengthSq() < 0.04) {
    toast(t('facadeRoofBad'), 'warn', 2600);
    resetFacadeRoofPlacement();
    return;
  }

  const purlins = state.facadePurlinTargets || [];
  const purlinSolution = createFacadeRoofPurlinSolution(startHit, endHit);
  if (purlinSolution) {
    placeFacadeRoof(purlinSolution);
    return;
  }

  if (purlins.length >= 4) {
    toast(t('facadeRoofPurlinFailed'), 'warn', 3200);
    resetFacadeRoofPlacement();
    return;
  }

  const widthVector = pointB.clone().sub(pointA);
  const rawDir = widthVector.clone().normalize();
  const eaveMid = pointA.clone().add(pointB).multiplyScalar(0.5);
  const roofNormal = facadeRoofNormalFromHits(startHit, endHit, eaveMid, rawDir, widthVector.length(), Math.min(pointA.y, pointB.y) - 0.5);
  if (!roofNormal) {
    toast(t('facadeRoofBad'), 'warn', 2600);
    resetFacadeRoofPlacement();
    return;
  }

  const slope = facadeRoofSlope(roofNormal, rawDir, eaveMid);
  if (!slope) {
    toast(t('facadeRoofBad'), 'warn', 2600);
    resetFacadeRoofPlacement();
    return;
  }

  const { slopeH, slopeDir } = slope;
  const widthAxis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), slopeH);
  if (widthAxis.lengthSq() < 1e-8) {
    toast(t('facadeRoofBad'), 'warn', 2600);
    resetFacadeRoofPlacement();
    return;
  }
  widthAxis.normalize();
  if (widthAxis.dot(widthVector) < 0) widthAxis.negate();
  const width = Math.abs(widthVector.dot(widthAxis));
  if (width < 0.2) {
    toast(t('facadeRoofBad'), 'warn', 2600);
    resetFacadeRoofPlacement();
    return;
  }

  const roofObjects = facadeRoofObjectsForSlope(startHit, endHit);
  const eaveShift = facadeRoofEaveShift(eaveMid, slopeH, slopeDir, roofObjects);
  const eaveOrigin = eaveMid.clone().addScaledVector(slopeDir, -eaveShift);
  const bottomY = Math.min(pointA.y, pointB.y, eaveOrigin.y) - 0.5;
  const slopeLength = facadeModelSlopeExtent(eaveOrigin, slopeH) + 1;
  const gable = buildFacadePurlinGableProfile(eaveOrigin, slopeH, slopeLength, bottomY, widthAxis);

  let slopeVector = null;
  let isGable = false;
  if (gable?.length === 3) {
    const apex = gable[1];
    const ridgeMid = eaveOrigin.clone().addScaledVector(slopeH, apex.t);
    ridgeMid.y = apex.y;
    slopeVector = ridgeMid.clone().sub(eaveOrigin);
    isGable = true;
  } else {
    const rearLength = facadeRoofRearWallLength(eaveOrigin, slopeH, slopeDir);
    if (rearLength > 0.2) {
      slopeVector = slopeDir.clone().multiplyScalar(rearLength);
    } else {
      const farLength = facadeRoofFarLength(eaveOrigin, slopeH, slopeDir, roofObjects);
      if (farLength > 0.3) {
        slopeVector = slopeDir.clone().multiplyScalar(farLength);
        const farEdgeY = eaveOrigin.y + slopeVector.y;
        isGable = facadeRoofHasGableFarSide(eaveOrigin, slopeH, farLength, eaveOrigin.y, farEdgeY, roofObjects);
      }
    }
  }

  if (!slopeVector || slopeVector.length() < 0.3) {
    toast(t('facadeRoofBad'), 'warn', 2600);
    resetFacadeRoofPlacement();
    return;
  }

  const length = slopeVector.length();
  const axisY = slopeVector.clone().normalize();
  const axisX = widthAxis.clone();
  const axisZ = new THREE.Vector3().crossVectors(axisX, axisY);
  if (axisZ.lengthSq() < 1e-8) {
    toast(t('facadeRoofBad'), 'warn', 2600);
    resetFacadeRoofPlacement();
    return;
  }
  axisZ.normalize();

  // Keep the sheet's +Z on the visible side of the roof. Flipping X and Z
  // together preserves the right-handed basis and moves the width origin to
  // the opposite edge, so the covered span does not change.
  let widthOrigin = pointA;
  if (axisZ.dot(roofNormal) < 0) {
    axisX.negate();
    axisZ.negate();
    widthOrigin = pointB;
  }

  const originA = widthOrigin.clone().add(eaveOrigin).sub(eaveMid);
  placeFacadeRoof({
    origin: originA,
    axisX,
    axisY,
    axisZ,
    width,
    length,
    gable: isGable,
  });
}

function facadeBaseCandidateFromHits(startHit, endHit) {
  if (!startHit?.point || !endHit?.point) return null;

  const firstPoint = startHit.point.clone();
  const secondPoint = endHit.point.clone();
  const raw = secondPoint.clone().sub(firstPoint);
  raw.y = 0;
  const length = raw.length();
  if (length < 0.2) return null;
  const axisX = raw.clone().normalize();
  const midpoint = firstPoint.clone().add(secondPoint).multiplyScalar(0.5);
  const toCamera = camera.position.clone().sub(midpoint);

  const woodNormal = (hit) => {
    if (!hit || hit.concrete) return null;
    const normal = hit.normal?.clone();
    if (!normal) return null;
    normal.y = 0;
    if (normal.lengthSq() < 1e-8) return null;
    return normal.normalize();
  };

  let normal = woodNormal(startHit) || woodNormal(endHit);
  if (normal && Math.abs(normal.dot(axisX)) > 0.35) normal = null;
  if (!normal) normal = new THREE.Vector3(-axisX.z, 0, axisX.x).normalize();
  if (normal.dot(toCamera) < 0) normal.negate();

  let planePoint = null;
  if (!startHit.concrete) planePoint = startHit.point.clone();
  else if (!endHit.concrete) planePoint = endHit.point.clone();

  if (!planePoint) {
    const origin = midpoint.clone();
    origin.y += 0.3;
    const wallTargets = (state.facadeWallTargets || [])
      .filter((element) => element.object && isEffectivelyVisible(element.object))
      .map((element) => element.object);
    let bestWall = null;
    for (const direction of [normal.clone().negate(), normal.clone()]) {
      facadeRaycaster.set(origin, direction);
      facadeRaycaster.near = 0;
      facadeRaycaster.far = 0.9;
      const hits = facadeRaycaster.intersectObjects(wallTargets, true);
      for (const rawHit of hits) {
        if (!rawHit.face) continue;
        const resolved = resolveBatchedHit(rawHit);
        if (!resolved.object?.isMesh || !resolved.face) continue;
        const wallNormal = resolved.face.normal.clone()
          .applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld))
          .normalize();
        if (!Number.isFinite(wallNormal.x) || Math.abs(wallNormal.y) > 0.55) continue;
        wallNormal.y = 0;
        if (wallNormal.lengthSq() < 1e-8) continue;
        wallNormal.normalize();
        if (Math.abs(wallNormal.dot(axisX)) > 0.35) continue;
        if (wallNormal.dot(toCamera) < 0) wallNormal.negate();
        if (!bestWall || rawHit.distance < bestWall.distance) {
          bestWall = {
            distance: rawHit.distance,
            point: rawHit.point.clone(),
            normal: wallNormal,
          };
        }
        break;
      }
    }
    if (bestWall) {
      normal.copy(bestWall.normal);
      planePoint = bestWall.point;
    }
  }
  if (!planePoint) planePoint = midpoint.clone();

  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, planePoint);
  const project = (point) => point.clone()
    .addScaledVector(normal, -plane.distanceToPoint(point));
  const first = project(firstPoint);
  const second = project(secondPoint);
  return {
    normal,
    first,
    second,
    raw,
    length,
    cameraDistance: Math.abs(plane.distanceToPoint(camera.position)),
  };
}

function createFacadeCapRow(startHit, endHit) {
  if (!startHit?.point || !endHit?.point || !startHit.boardBox) return;
  const topY = Number(startHit.topY);
  const endTopY = Number(endHit.topY);
  if (!Number.isFinite(topY) || !Number.isFinite(endTopY)) return;
  if (Math.abs(topY - endTopY) > 0.2) {
    toast(t('facadeCapBad'), 'info', 2600);
    return;
  }

  const raw = endHit.point.clone().sub(startHit.point);
  raw.y = 0;
  if (raw.lengthSq() < 0.04) {
    toast(t('facadeBadRow'), 'info', 2600);
    return;
  }

  const axisX = startHit.longAxis?.clone?.() || new THREE.Vector3(1, 0, 0);
  if (axisX.lengthSq() < 1e-8) return;
  axisX.normalize();
  if (axisX.dot(raw) < 0) axisX.negate();
  const length = Math.abs(raw.dot(axisX));
  if (!(length >= 0.2)) {
    toast(t('facadeBadRow'), 'info', 2600);
    return;
  }

  const midpoint = startHit.point.clone().add(endHit.point).multiplyScalar(0.5);
  midpoint.y = 0;
  const perpendicular = new THREE.Vector3(-axisX.z, 0, axisX.x);
  const sideDirection = startHit.sideDirection?.clone?.();
  if (state.facadeElement?.capFlip === true && sideDirection
    && sideDirection.lengthSq() > 1e-8) {
    // The side of the board that was clicked decides where the profile points.
    if (perpendicular.dot(sideDirection) < 0) perpendicular.negate();
  } else {
    const front = facadeFrontNormal();
    if (front && Math.abs(perpendicular.dot(front)) > 0.2) {
      if (perpendicular.dot(front) < 0) perpendicular.negate();
    } else {
      const toCamera = camera.position.clone().sub(midpoint);
      toCamera.y = 0;
      if (perpendicular.dot(toCamera) < 0) perpendicular.negate();
    }
  }
  if (state.facadeCapFlip === true) perpendicular.negate();
  const axisZ = perpendicular.normalize();
  const axisY = new THREE.Vector3(0, 1, 0);
  // The profile is extruded along local X, which must form a right-handed
  // basis with up and the outward normal. Flip the run direction if needed;
  // the extrusion is symmetric along its length.
  const rightZ = new THREE.Vector3().crossVectors(axisX, axisY);
  if (rightZ.dot(axisZ) < 0) axisX.negate();

  const box = startHit.boardBox;
  let frontCoord = -Infinity;
  for (const x of [box.min.x, box.max.x]) {
    for (const z of [box.min.z, box.max.z]) {
      frontCoord = Math.max(frontCoord, x * axisZ.x + z * axisZ.z);
    }
  }
  const projectToFront = (point) => {
    const projected = point.clone();
    projected.y = 0;
    projected.addScaledVector(axisZ, frontCoord - (projected.x * axisZ.x + projected.z * axisZ.z));
    return projected;
  };
  const first = projectToFront(startHit.point);
  const second = projectToFront(endHit.point);
  const originPoint = axisX.dot(raw) >= 0 ? first : second;
  const capLift = Number(state.facadeElement?.capLift);
  const capInset = Number(state.facadeElement?.capInset);
  const capGap = Number.isFinite(capLift) ? capLift : FACADE_CAP_BOARD_GAP;
  const capInsetValue = Number.isFinite(capInset) ? capInset : 0;
  originPoint.addScaledVector(axisZ, FACADE_CAP_BOARD_GAP - capInsetValue);

  const info = state.facadeGeometries?.[state.facadeElement?.id] || null;
  const width = info?.base?.width || state.facadeElement?.width || 3.55;
  const height = info?.base?.height || state.facadeElement?.height || 0.13;
  const rowHeight = height;
  const bottomY = topY + capGap - rowHeight;
  const effectiveWidth = state.facadeElement?.effectiveWidth || width;
  const count = Math.max(1, Math.min(200, Math.ceil((length - width) / Math.max(effectiveWidth, 1e-6)) + 1));

  const params = {
    kind: 'blende',
    elementId: state.facadeElement?.id || 'bsh3',
    origin: new THREE.Vector3(originPoint.x, topY + capGap, originPoint.z).toArray(),
    axisX: axisX.toArray(),
    axisY: axisY.toArray(),
    axisZ: axisZ.toArray(),
    width,
    height,
    rowHeight,
    effectiveWidth,
    count,
    length,
    bottomY,
    offset: 0,
    color: facadeElementColor(state.facadeElement),
    strip: true,
    cap: true,
    ...(state.facadeCapFlip === true ? { flipCap: true } : {}),
  };

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeCap(params);
    if (group) {
      placed = group.children.length;
      state.facadeRows.push({ group, params });
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    toast(t('facadeCapPlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

// Sheet trims: Pulthaube and Ortganghaube are picked as roof sheet then wall
// sheet and cover the joint between them; Firsthaube is picked on the two
// slopes of a gable and sits centered on the ridge. Every trim row reuses the
// roof sheet's plane so its pitch always matches the cladding.

function facadeSheetTrimAccept() {
  return (sheet) => {
    const elementId = sheet?.row?.params?.elementId;
    return elementId === 'wandtrapezblech' || elementId === 'trapezblech';
  };
}

function facadeSheetTrimSheetInfo(sheet) {
  const row = sheet?.row;
  const params = row?.params;
  if (!params) return null;
  const rotation = facadeRowRotationQuaternion(params);
  const axisX = new THREE.Vector3().fromArray(params.axisX || [1, 0, 0])
    .applyQuaternion(rotation).normalize();
  const axisY = new THREE.Vector3().fromArray(params.axisY || [0, 1, 0])
    .applyQuaternion(rotation).normalize();
  const axisZ = new THREE.Vector3().fromArray(params.axisZ || [0, 0, 1])
    .applyQuaternion(rotation).normalize();
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  let counted = 0;
  const vertex = new THREE.Vector3();
  for (const item of state.facadeSheets) {
    if (item.row !== row || !item.mesh) continue;
    item.mesh.updateWorldMatrix(true, true);
    item.mesh.traverse((child) => {
      if (!child.isMesh || !child.geometry?.attributes?.position) return;
      const position = child.geometry.attributes.position;
      for (let index = 0; index < position.count; index += 1) {
        vertex.fromBufferAttribute(position, index).applyMatrix4(child.matrixWorld);
        minX = Math.min(minX, vertex.dot(axisX));
        maxX = Math.max(maxX, vertex.dot(axisX));
        minY = Math.min(minY, vertex.dot(axisY));
        maxY = Math.max(maxY, vertex.dot(axisY));
        maxZ = Math.max(maxZ, vertex.dot(axisZ));
        counted += 1;
      }
    });
  }
  if (!counted) return null;
  const center = sheet.mesh
    ? sheet.mesh.getWorldPosition(new THREE.Vector3())
    : new THREE.Vector3();
  return {
    elementId: params.elementId,
    axisX,
    axisY,
    axisZ,
    minX,
    maxX,
    minY,
    maxY,
    maxZ,
    centerAlongX: center.dot(axisX),
  };
}

function facadeTrimPoint(info, x, y, z) {
  return info.axisX.clone().multiplyScalar(x)
    .addScaledVector(info.axisY, y)
    .addScaledVector(info.axisZ, z);
}

function facadeTrimParamsFromFrame(frame, element) {
  const info = state.facadeGeometries?.[element.id] || null;
  const width = Number(info?.base?.width) || Number(element.width) || 4;
  const height = Number(info?.base?.height) || Number(element.height) || 0.15;
  const overlap = Number(element.overlap) || 0;
  const effectiveWidth = Math.max(0.05, width - overlap);
  const length = Number(frame.length);
  if (!(length >= 0.2)) return null;
  const count = Math.max(1, Math.min(200,
    Math.ceil((length - width) / effectiveWidth) + 1));
  return {
    kind: 'blende',
    elementId: element.id,
    origin: frame.origin.toArray(),
    axisX: frame.axisX.toArray(),
    axisY: frame.axisY.toArray(),
    axisZ: frame.axisZ.toArray(),
    width,
    height,
    rowHeight: height,
    effectiveWidth,
    count,
    length,
    bottomY: frame.origin.y - height,
    offset: 0,
    color: facadeElementColor(element),
    strip: true,
    cap: true,
    centeredTopCap: true,
    sheetTrim: true,
    ...(state.facadeCapFlip === true ? { flipCap: true } : {}),
  };
}

function placeFacadeTrimParams(params) {
  if (!params) return 0;
  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeCap(params);
    if (!group) return;
    placed = group.children.length;
    state.facadeRows.push({ group, params });
    state.facadeExpandedRows.add(state.facadeRows.length - 1);
    refreshFacadeSheets(true);
  });
  if (placed > 0) toast(t('facadeSheetTrimPlaced', { n: placed }), 'info', 2600);
  else toast(t('facadeBadRow'), 'warn', 2600);
  return placed;
}

// Joint trims (Pulthaube, Ortganghaube): the contact face lies on the roof
// plane and the run follows the eave or the slope, covering the roof/wall joint.
function createFacadeSheetTrimJointRow(roofInfo, wallInfo, element) {
  if (!roofInfo || !wallInfo) return 0;
  const slopeRun = element?.sheetRun === 'slope';
  const axisY = roofInfo.axisZ.clone();
  const wallCornerA = wallInfo.axisX.clone().multiplyScalar(wallInfo.minX)
    .addScaledVector(wallInfo.axisZ, wallInfo.maxZ);
  const wallCornerB = wallInfo.axisX.clone().multiplyScalar(wallInfo.maxX)
    .addScaledVector(wallInfo.axisZ, wallInfo.maxZ);
  const tA = wallCornerA.dot(roofInfo.axisX);
  const tB = wallCornerB.dot(roofInfo.axisX);
  const tMin = Math.min(tA, tB);
  const tMax = Math.max(tA, tB);
  const mid = (tA + tB) / 2;

  let axisX;
  let origin;
  let length;
  if (slopeRun) {
    // Up the slope at the picked gable side. The wide flange must face the roof
    // interior: local -Z for Ortganghaube A, local +Z for B (mirrored profile).
    const roofCenter = (roofInfo.minX + roofInfo.maxX) / 2;
    const atMaxSide = mid >= roofCenter;
    const contactSign = Number(element?.sheetContactSign) < 0 ? -1 : 1;
    const runSign = (atMaxSide ? 1 : -1) * contactSign;
    axisX = roofInfo.axisY.clone().multiplyScalar(runSign);
    const edgeX = atMaxSide ? tMax : tMin;
    const startY = runSign > 0 ? roofInfo.minY : roofInfo.maxY;
    origin = facadeTrimPoint(roofInfo, edgeX, startY, roofInfo.maxZ);
    length = Math.max(0, roofInfo.maxY - roofInfo.minY);
  } else {
    // Eave flashing: sit on the exact junction of the roof plane and the
    // selected wall's outer plane, spanning that wall's width. Using the wall
    // plane keeps the row on the clicked wall even when the roof row runs in
    // the opposite slope direction or meets a wall at its high edge.
    const wallNormal = wallInfo.axisZ.clone();
    const lineDir = new THREE.Vector3().crossVectors(axisY, wallNormal);
    if (lineDir.lengthSq() < 1e-8) return 0;
    lineDir.normalize();
    const planeDot = axisY.dot(wallNormal);
    const planeDenom = 1 - planeDot * planeDot;
    if (Math.abs(planeDenom) < 1e-8) return 0;
    const roofAlong = (roofInfo.maxZ - wallInfo.maxZ * planeDot) / planeDenom;
    const wallAlong = (wallInfo.maxZ - roofInfo.maxZ * planeDot) / planeDenom;
    const jointPoint = axisY.clone().multiplyScalar(roofAlong)
      .addScaledVector(wallNormal, wallAlong);
    const roofCenter = roofInfo.axisX.clone()
      .multiplyScalar((roofInfo.minX + roofInfo.maxX) / 2)
      .addScaledVector(roofInfo.axisY, (roofInfo.minY + roofInfo.maxY) / 2)
      .addScaledVector(axisY, roofInfo.maxZ);
    let intoRoof = roofCenter.sub(jointPoint);
    intoRoof.addScaledVector(axisY, -intoRoof.dot(axisY));
    intoRoof.addScaledVector(lineDir, -intoRoof.dot(lineDir));
    if (intoRoof.lengthSq() < 1e-8) {
      intoRoof = roofInfo.axisY.clone()
        .addScaledVector(axisY, -roofInfo.axisY.dot(axisY))
        .addScaledVector(lineDir, -roofInfo.axisY.dot(lineDir));
    }
    if (intoRoof.lengthSq() < 1e-8) return 0;
    intoRoof.normalize();
    axisX = lineDir.clone();
    const probeZ = new THREE.Vector3().crossVectors(axisX, axisY).normalize();
    // Local -Z carries the wide top flange, so it has to point into the roof.
    if (probeZ.dot(intoRoof) > 0) axisX.negate();
    const jointAlong = (point) => {
      const horizontalSq = axisX.x * axisX.x + axisX.z * axisX.z;
      if (horizontalSq > 1e-8) {
        return ((point.x - jointPoint.x) * axisX.x
          + (point.z - jointPoint.z) * axisX.z) / horizontalSq;
      }
      return point.clone().sub(jointPoint).dot(axisX);
    };
    const alongA = jointAlong(wallCornerA);
    const alongB = jointAlong(wallCornerB);
    const minAlong = Math.min(alongA, alongB);
    const maxAlong = Math.max(alongA, alongB);
    length = maxAlong - minAlong;
    if (!(length >= 0.2)) return 0;
    origin = jointPoint.clone().addScaledVector(axisX, minAlong);
  }
  axisX.addScaledVector(axisY, -axisX.dot(axisY));
  if (axisX.lengthSq() < 1e-8) return 0;
  axisX.normalize();
  if (!(length >= 0.2)) return 0;
  const axisZ = new THREE.Vector3().crossVectors(axisX, axisY).normalize();
  const lift = Number(element?.sheetLift) || 0;
  if (lift) origin.addScaledVector(axisY, lift);

  const frame = { origin, axisX, axisY, axisZ, length };
  return placeFacadeTrimParams(facadeTrimParamsFromFrame(frame, element));
}

// Ridge trim (Firsthaube): the two clicked slopes define the ridge direction
// and the bisector plane; the row spans the whole ridge centered on it.
function facadeSheetTrimRidgeParams(firstInfo, secondInfo, element) {
  if (!firstInfo || !secondInfo) return null;
  const normalA = firstInfo.axisZ.clone();
  const normalB = secondInfo.axisZ.clone();
  let axisY = normalA.clone().add(normalB);
  if (axisY.lengthSq() < 0.1) axisY.set(0, 1, 0);
  axisY.normalize();
  let axisX = new THREE.Vector3().crossVectors(normalA, normalB);
  if (axisX.lengthSq() < 1e-6) axisX.crossVectors(normalA, new THREE.Vector3(0, 1, 0));
  if (axisX.lengthSq() < 1e-6) return null;
  axisX.y = 0;
  if (axisX.lengthSq() < 1e-6) return null;
  axisX.normalize();
  axisX.addScaledVector(axisY, -axisX.dot(axisY));
  if (axisX.lengthSq() < 1e-8) return null;
  axisX.normalize();
  const axisZ = new THREE.Vector3().crossVectors(axisX, axisY).normalize();

  // Exact ridge: the intersection line of both roof front planes, so the cap
  // sits on the sheet crossing instead of below it.
  const dot = normalA.dot(normalB);
  const denom = 1 - dot * dot;
  if (Math.abs(denom) < 1e-8) return null;
  const a = (firstInfo.maxZ - secondInfo.maxZ * dot) / denom;
  const b = (secondInfo.maxZ - firstInfo.maxZ * dot) / denom;
  const ridge = normalA.clone().multiplyScalar(a).addScaledVector(normalB, b);

  const span = (info) => {
    const p1 = info.axisX.clone().multiplyScalar(info.minX);
    const p2 = info.axisX.clone().multiplyScalar(info.maxX);
    const t1 = p1.dot(axisX);
    const t2 = p2.dot(axisX);
    return { min: Math.min(t1, t2), max: Math.max(t1, t2) };
  };
  const s1 = span(firstInfo);
  const s2 = span(secondInfo);
  const min = Math.min(s1.min, s2.min);
  const max = Math.max(s1.max, s2.max);
  if (!(max - min >= 0.2)) return null;
  const origin = ridge.clone().addScaledVector(axisX, min - ridge.dot(axisX));
  const lift = Number(element?.sheetLift) || 0;
  if (lift) origin.addScaledVector(axisY, lift);
  const frame = { origin, axisX, axisY, axisZ, length: max - min };

  // Match both wings to the two pitches by bending each wing around the ridge
  // line. The base wings are 45 degrees down from the ridge; each wing turns
  // toward its roof normal by (pitch - 45), with opposite rotations for +z/-z.
  const pitchTangent = (normal) => {
    const alongY = normal.dot(axisY);
    const alongZ = normal.dot(axisZ);
    if (!(alongY > 0.15)) return null;
    return { tangent: Math.abs(alongZ) / alongY, side: alongZ >= 0 ? 1 : -1 };
  };
  const pitchA = pitchTangent(normalA);
  const pitchB = pitchTangent(normalB);
  const params = facadeTrimParamsFromFrame(frame, element);
  if (params && pitchA && pitchB) {
    const positive = pitchA.side >= 0 ? pitchA : pitchB;
    const negative = pitchA.side >= 0 ? pitchB : pitchA;
    params.capBendPos = Math.atan(positive.tangent) - Math.PI / 4;
    params.capBendNeg = Math.PI / 4 - Math.atan(negative.tangent);
  }
  return params;
}

function createFacadeSheetTrimRidgeRow(firstInfo, secondInfo, element) {
  return placeFacadeTrimParams(facadeSheetTrimRidgeParams(firstInfo, secondInfo, element));
}

function handleFacadeSheetTrimClick(clientX, clientY) {
  const element = state.facadeElement;
  if (!element) return;
  const sheet = pickFacadeSheetAt(
    clientX,
    clientY,
    facadeSheetTrimAccept(),
    { ignoreModelOcclusion: true },
  );
  if (!sheet) {
    toast(t('facadeSheetTrimNoHit'), 'info', 2400);
    return;
  }
  const info = facadeSheetTrimSheetInfo(sheet);
  if (!info) return;
  const pair = element.sheetPair || 'roof-wall';
  const pending = state.facadeSheetTrimPending;
  if (!pending) {
    if (pair === 'roof-wall' && info.elementId !== 'trapezblech') {
      toast(t('facadeSheetTrimNeedRoof'), 'info', 2600);
      return;
    }
    if (pair === 'roof-roof' && info.elementId !== 'trapezblech') {
      toast(t('facadeSheetTrimNeedRoof'), 'info', 2600);
      return;
    }
    state.facadeSheetTrimPending = info;
    updateFacadeHud();
    return;
  }
  if (pair === 'roof-wall') {
    if (info.elementId !== 'wandtrapezblech' || pending.elementId !== 'trapezblech') {
      toast(t('facadeSheetTrimNeedWall'), 'info', 2600);
      return;
    }
    state.facadeSheetTrimPending = null;
    createFacadeSheetTrimJointRow(pending, info, element);
  } else {
    if (info.elementId !== 'trapezblech' || pending.elementId !== 'trapezblech') {
      toast(t('facadeSheetTrimNeedRoof'), 'info', 2600);
      return;
    }
    // Two rows form a ridge only when their roof planes are not parallel.
    // Opposite gable slopes meet along the ridge, and adjacent rows with a
    // pitch change meet along their shared kink; only coplanar/parallel rows
    // (the same slope) must be rejected.
    const ridgeDirection = new THREE.Vector3().crossVectors(pending.axisZ, info.axisZ);
    if (ridgeDirection.lengthSq() < 1e-4) {
      toast(t('facadeSheetTrimSameSlope'), 'info', 2600);
      return;
    }
    state.facadeSheetTrimPending = null;
    createFacadeSheetTrimRidgeRow(pending, info, element);
  }
  updateFacadeHud();
}

function createFacadeUnderRow(startHit, endHit) {
  if (!startHit?.point || !endHit?.point || !startHit.boardBox) return;
  const bottomY = Number(startHit.bottomY);
  const endBottomY = Number(endHit.bottomY);
  if (!Number.isFinite(bottomY) || !Number.isFinite(endBottomY)) return;
  if (Math.abs(bottomY - endBottomY) > 0.2) {
    toast(t('facadeUnderBad'), 'info', 2600);
    return;
  }

  const raw = endHit.point.clone().sub(startHit.point);
  raw.y = 0;
  if (raw.lengthSq() < 0.04) {
    toast(t('facadeBadRow'), 'info', 2600);
    return;
  }

  const axisX = startHit.longAxis?.clone?.() || new THREE.Vector3(1, 0, 0);
  if (axisX.lengthSq() < 1e-8) return;
  axisX.normalize();
  if (axisX.dot(raw) < 0) axisX.negate();
  const length = Math.abs(raw.dot(axisX));
  if (!(length >= 0.2)) {
    toast(t('facadeBadRow'), 'info', 2600);
    return;
  }

  const midpoint = startHit.point.clone().add(endHit.point).multiplyScalar(0.5);
  midpoint.y = 0;
  const perpendicular = new THREE.Vector3(-axisX.z, 0, axisX.x);
  const front = facadeFrontNormal();
  if (front && Math.abs(perpendicular.dot(front)) > 0.2) {
    if (perpendicular.dot(front) < 0) perpendicular.negate();
  } else {
    const toCamera = camera.position.clone().sub(midpoint);
    toCamera.y = 0;
    if (perpendicular.dot(toCamera) < 0) perpendicular.negate();
  }
  const axisZ = perpendicular.normalize();
  const axisY = new THREE.Vector3(0, 1, 0);
  const rightZ = new THREE.Vector3().crossVectors(axisX, axisY);
  if (rightZ.dot(axisZ) < 0) axisX.negate();

  const box = startHit.boardBox;
  let backCoord = Infinity;
  for (const x of [box.min.x, box.max.x]) {
    for (const z of [box.min.z, box.max.z]) {
      backCoord = Math.min(backCoord, x * axisZ.x + z * axisZ.z);
    }
  }
  const projectToBack = (point) => {
    const projected = point.clone();
    projected.y = 0;
    projected.addScaledVector(axisZ, backCoord - (projected.x * axisZ.x + projected.z * axisZ.z));
    return projected;
  };
  const first = projectToBack(startHit.point);
  const second = projectToBack(endHit.point);
  const originPoint = axisX.dot(raw) >= 0 ? first : second;
  originPoint.addScaledVector(axisZ, FACADE_UNDER_FORWARD_OFFSET);

  const info = state.facadeGeometries?.[state.facadeElement?.id] || null;
  const width = info?.base?.width || state.facadeElement?.width || 3.55;
  const height = info?.base?.height || state.facadeElement?.height || 0.0191;
  const rowHeight = height;
  const initialOffset = Number.isFinite(Number(state.facadeElement?.offset))
    ? Number(state.facadeElement.offset)
    : 0;
  const originY = bottomY + initialOffset;
  const effectiveWidth = state.facadeElement?.effectiveWidth || width;
  const count = Math.max(1, Math.min(200, Math.ceil((length - width) / Math.max(effectiveWidth, 1e-6)) + 1));

  const params = {
    kind: 'blende',
    elementId: state.facadeElement?.id || 'bsh2',
    origin: new THREE.Vector3(originPoint.x, originY, originPoint.z).toArray(),
    axisX: axisX.toArray(),
    axisY: axisY.toArray(),
    axisZ: axisZ.toArray(),
    width,
    height,
    rowHeight,
    effectiveWidth,
    count,
    length,
    bottomY: originY - rowHeight,
    offset: initialOffset,
    color: facadeElementColor(state.facadeElement),
    strip: true,
    cap: true,
    under: true,
  };

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeCap(params);
    if (group) {
      placed = group.children.length;
      state.facadeRows.push({ group, params });
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    toast(t('facadeUnderPlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

function facadeDetailRowParams({
  elementId, origin, axisX, axisY, axisZ, length, color, stretch = false,
  detailKey, detailLabel, swapLegs = false,
}) {
  const width = 1;
  const elementHeight = state.facadeElement?.id === elementId
    ? state.facadeElement?.height
    : null;
  const height = state.facadeGeometries?.[elementId]?.base?.height
    || elementHeight
    || (elementId === 'detail4' ? 0.061 : FACADE_DETAIL_WIDTH);
  const effectiveWidth = width;
  const resolvedKey = detailKey || (elementId === 'detail4' ? 'detail4' : 'detail1');
  const resolvedLabel = detailLabel
    || (elementId === 'detail4' ? 'Detail 4' : t('facadeDetailGroupName'));
  const count = stretch
    ? 1
    : Math.max(1, Math.min(200, Math.ceil((length - width) / effectiveWidth) + 1));
  return {
    kind: 'blende',
    elementId: elementId || 'detail1-blende',
    origin: origin.toArray(),
    axisX: axisX.toArray(),
    axisY: axisY.toArray(),
    axisZ: axisZ.toArray(),
    width,
    height,
    rowHeight: height,
    effectiveWidth,
    count,
    length,
    bottomY: origin.y,
    offset: 0,
    color,
    strip: true,
    cap: true,
    detail: true,
    detailKey: resolvedKey,
    detailLabel: resolvedLabel,
    ...(stretch ? { stretch: true } : {}),
    ...(swapLegs ? { swapLegs: true } : {}),
  };
}

function facadeBoxProjection(box, axis) {
  const point = new THREE.Vector3();
  let min = Infinity;
  let max = -Infinity;
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const value = point.set(x, y, z).dot(axis);
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
    }
  }
  return { min, max };
}

function facadeDetailRowSides(box, normal, widthAxis) {
  const keep = { skipLeft: false, skipRight: false };
  const targets = state.facadeDetailTargets || [];
  if (targets.length < 2) return keep;

  const front = facadeBoxProjection(box, normal).max;
  const selectedFrontRange = facadeBoxProjection(box, normal);
  const selectedThickness = selectedFrontRange.max - selectedFrontRange.min;
  const selectedWidth = facadeBoxProjection(box, widthAxis);
  const selectedMinY = box.min.y;
  const selectedMaxY = box.max.y;
  const selectedHeight = selectedMaxY - selectedMinY;
  const widths = [];

  for (const element of targets) {
    if (!element.object) continue;
    const targetBox = new THREE.Box3().setFromObject(element.object);
    if (targetBox.isEmpty()) continue;
    if (targetBox.max.y < selectedMinY - 0.25 || targetBox.min.y > selectedMaxY + 0.25) continue;

    const targetHeight = targetBox.max.y - targetBox.min.y;
    if (Math.abs(targetHeight - selectedHeight) > 0.3) continue;

    // Only boards on the same front plane and with the same thickness belong
    // to this garage row. Other vertical boards on the facade (posts, thinner
    // trims or the horizontal Blende) would otherwise widen the row extremes.
    const targetFrontRange = facadeBoxProjection(targetBox, normal);
    if (Math.abs(targetFrontRange.max - front) > 0.12) continue;
    const targetThickness = targetFrontRange.max - targetFrontRange.min;
    if (Math.abs(targetThickness - selectedThickness) > 0.03) continue;

    // A perpendicular corner board also has the same thickness and height, but
    // its narrow side faces the facade; it must not widen the row extremes.
    const targetWidthRange = facadeBoxProjection(targetBox, widthAxis);
    const targetWidthSize = targetWidthRange.max - targetWidthRange.min;
    if (!(targetWidthSize >= 0.2)) continue;
    widths.push(targetWidthRange);
  }

  if (widths.length < 2) return keep;
  const min = Math.min(...widths.map((entry) => entry.min));
  const max = Math.max(...widths.map((entry) => entry.max));

  // The outermost board of a garage row does not get a side trim on the
  // garage-edge side; its inner side and the top trim remain.
  return {
    skipLeft: selectedWidth.min <= min + 0.02,
    skipRight: selectedWidth.max >= max - 0.02,
  };
}

function facadeDetailHorizontalBlende(verticalBox, frontNormal, widthAxis = null, spanRange = null) {
  if (!verticalBox || verticalBox.isEmpty()) return null;
  const verticalFront = facadeBoxProjection(verticalBox, frontNormal).max;
  let best = null;
  for (const element of state.facadeBlendeTargets || []) {
    const box = new THREE.Box3().setFromObject(element.object);
    if (box.isEmpty()) continue;
    const rise = box.min.y - verticalBox.max.y;
    if (rise < -0.02 || rise > 0.2) continue;
    const front = facadeBoxProjection(box, frontNormal).max;
    if (Math.abs(front - verticalFront) > 0.15) continue;
    if (widthAxis && spanRange) {
      const width = facadeBoxProjection(box, widthAxis);
      if (width.min > spanRange.min + 0.03 || width.max < spanRange.max - 0.03) continue;
    } else if (
      box.max.x < verticalBox.min.x - 0.02 || box.min.x > verticalBox.max.x + 0.02
      || box.max.z < verticalBox.min.z - 0.02 || box.min.z > verticalBox.max.z + 0.02
    ) {
      continue;
    }
    const gap = Math.abs(rise) + Math.abs(front - verticalFront);
    if (!best || gap < best.gap) best = { element, box, gap };
  }
  return best;
}

function facadeDetailFrameExists(box) {
  if (!box || box.isEmpty()) return false;
  const area = box.clone().expandByScalar(0.02);
  for (const row of state.facadeRows) {
    if (!facadeRowHasVisibleSheet(row)) continue;
    const params = row.params;
    if (!params || params.elementId !== 'detail1-blende') continue;
    const origin = new THREE.Vector3().fromArray(params.origin || []);
    const axisX = new THREE.Vector3().fromArray(params.axisX || []);
    const length = Number.isFinite(Number(params.length)) ? Number(params.length) : 0;
    const end = origin.clone().addScaledVector(axisX, length);
    if (area.containsPoint(origin) || area.containsPoint(end)) return true;
  }
  return false;
}

function facadeDetailSpanExists(startBox, minWidth, maxWidth, widthAxis, frontNormal) {
  if (!startBox || startBox.isEmpty()) return false;
  const newMin = Math.min(minWidth, maxWidth);
  const newMax = Math.max(minWidth, maxWidth);
  const front = facadeBoxProjection(startBox, frontNormal).max;
  for (const row of state.facadeRows) {
    if (!facadeRowHasVisibleSheet(row)) continue;
    const params = row.params;
    if (!params || params.elementId !== 'detail1-span') continue;
    const origin = new THREE.Vector3().fromArray(params.origin || []);
    const axisX = new THREE.Vector3().fromArray(params.axisX || []);
    const length = Number.isFinite(Number(params.length)) ? Number(params.length) : 0;
    const end = origin.clone().addScaledVector(axisX, length);

    // Only a repeated span across the same opening is blocked. A span on the
    // other side of a shared board has a disjoint width interval and remains
    // available; frame rows are a different mode and never block the span.
    const first = origin.dot(widthAxis);
    const second = end.dot(widthAxis);
    const rowMin = Math.min(first, second);
    const rowMax = Math.max(first, second);
    if (Math.min(newMax, rowMax) - Math.max(newMin, rowMin) <= 0.005) continue;
    if (Math.abs(origin.dot(frontNormal) - front) > 0.25) continue;
    return true;
  }
  return false;
}

function facadeDetailFrameRows(hit, {
  elementId = 'detail1-blende',
  color = facadeElementColor(state.facadeElement),
} = {}) {
  const box = hit?.boardBox?.clone?.();
  if (!box || box.isEmpty()) return null;

  const normal = hit.normal?.clone();
  if (!normal) return null;
  normal.y = 0;
  if (normal.lengthSq() < 1e-8) return null;
  normal.normalize();

  const up = new THREE.Vector3(0, 1, 0);
  const widthAxis = new THREE.Vector3().crossVectors(up, normal).normalize();
  if (widthAxis.lengthSq() < 1e-8) return null;

  const widthRange = facadeBoxProjection(box, widthAxis);
  const frontRange = facadeBoxProjection(box, normal);
  const height = box.max.y - box.min.y;
  const thickness = frontRange.max - frontRange.min;
  const width = widthRange.max - widthRange.min;
  if (!(height >= 0.3) || !(thickness >= 0.02) || !(width >= 0.1)) return null;

  const center = box.getCenter(new THREE.Vector3());
  const pointAt = (widthCoord, y, frontCoord) => {
    const point = center.clone();
    point.addScaledVector(widthAxis, widthCoord - center.dot(widthAxis));
    point.addScaledVector(normal, frontCoord - center.dot(normal));
    point.y = y;
    return point;
  };

  const front = frontRange.max;
  const back = front - thickness;
  const left = widthRange.min;
  const right = widthRange.max;
  const rowSides = facadeDetailRowSides(box, normal, widthAxis);
  const rows = [];

  // Top: the 70 mm face lies on the front face, mirrored vertically so the
  // 7 mm hem is at the board top edge and the flat edge is at the bottom.
  {
    const axisX = widthAxis.clone();
    const axisY = up.clone();
    const axisZ = normal.clone();
    const origin = pointAt(left, box.max.y - FACADE_DETAIL_WIDTH, front);
    rows.push(facadeDetailRowParams({
      elementId, origin, axisX, axisY, axisZ, length: width, color, stretch: true,
    }));
  }

  if (!rowSides.skipLeft) {
    // Left side: mirrored side trim, its 7 mm hem at the rear board edge and
    // the 70 mm face running forward, flush to that rear edge.
    const axisX = up.clone();
    const axisY = normal.clone().negate();
    const axisZ = widthAxis.clone().negate();
    const origin = pointAt(left, box.min.y - FACADE_DETAIL_BELOW, back + FACADE_DETAIL_WIDTH)
      .addScaledVector(axisZ, -FACADE_DETAIL_SEAT);
    rows.push(facadeDetailRowParams({
      elementId, origin, axisX, axisY, axisZ, length: height + FACADE_DETAIL_BELOW, color, stretch: true,
    }));
  }

  if (!rowSides.skipRight) {
    // Right side: same mirrored side trim, from the top down to 10 mm below
    // the bottom. The hem is at the rear edge on this side too.
    const axisX = up.clone().negate();
    const axisY = normal.clone().negate();
    const axisZ = widthAxis.clone();
    const origin = pointAt(right, box.max.y, back + FACADE_DETAIL_WIDTH)
      .addScaledVector(axisZ, -FACADE_DETAIL_SEAT);
    rows.push(facadeDetailRowParams({
      elementId, origin, axisX, axisY, axisZ, length: height + FACADE_DETAIL_BELOW, color, stretch: true,
    }));
  }

  return rows;
}

function createFacadeDetailFrameRow(hit) {
  const box = hit?.boardBox?.clone?.();
  if (!box || box.isEmpty()) return;
  if (facadeDetailFrameExists(box)) {
    toast(t('facadeDetailAlreadyPlaced'), 'info', 2600);
    return;
  }

  const rows = facadeDetailFrameRows(hit, {
    elementId: state.facadeElement?.id || 'detail1-blende',
    color: facadeElementColor(state.facadeElement),
  });
  if (!rows?.length) {
    toast(t('facadeDetailNoHit'), 'info', 2400);
    return;
  }

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    for (const params of rows) {
      const group = buildFacadeCap(params);
      if (!group) continue;
      placed += group.children.length;
      state.facadeRows.push({ group, params });
    }
    if (placed > 0) {
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    toast(t('facadeDetailFramePlaced', { n: placed }), 'info', 3000);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

function facadeDetail4RowMatches(row, box, normal) {
  if (!box || box.isEmpty()) return false;
  const params = row?.params;
  if (!params || params.elementId !== 'detail4') return false;
  const origin = new THREE.Vector3().fromArray(params.origin || []);
  if (!box.clone().expandByScalar(0.03).containsPoint(origin)) return false;
  const axisZ = new THREE.Vector3().fromArray(params.axisZ || []);
  return axisZ.dot(normal) > 0.99;
}

function facadeDetail4Exists(box, normal) {
  return (state.facadeRows || [])
    .some((row) => facadeRowHasVisibleSheet(row) && facadeDetail4RowMatches(row, box, normal));
}

/**
 * Returns the outward normal of the closest existing facade row. In models
 * with several carports or gable walls the global model center cannot tell
 * which side of a given wall is outside, but the nearest trapezblech/wall row
 * already knows its own outward direction.
 */
function facadeDetail4OutwardHint(box, widthAxis) {
  const center = box.getCenter(new THREE.Vector3());
  const centerCoord = center.dot(widthAxis);
  let nearest = null;
  let upSlope = null;
  for (const row of state.facadeRows || []) {
    if (!facadeRowHasVisibleSheet(row)) continue;
    const params = row.params || {};
    if (params.elementId === 'detail4' || params.detail === true) continue;
    if (params.elementId === 'torblechkappe' || params.elementId === 'torblende-senkrecht') {
      continue;
    }
    const origin = new THREE.Vector3().fromArray(params.origin || []);
    if (!Number.isFinite(origin.x)) continue;
    const normal = new THREE.Vector3().fromArray(params.axisZ || []);
    normal.y = 0;
    if (normal.lengthSq() < 1e-6) continue;
    normal.normalize();
    if (Math.abs(normal.dot(widthAxis)) < 0.2) continue;
    const distance = Math.abs(centerCoord - origin.dot(widthAxis));
    if (!nearest || distance < nearest.distance) nearest = { distance, normal };

    // A single-pitch roof has a row only at its eave. A post on the up-slope
    // side of that row stands at the high side of the roof, so its outside is
    // the opposite of the eave normal.
    const slope = new THREE.Vector3().fromArray(params.axisY || []);
    slope.y = 0;
    if (slope.lengthSq() < 1e-6) continue;
    slope.normalize();
    const along = center.clone().sub(origin).dot(slope);
    if (along <= 0.1) continue;
    if (!upSlope || distance < upSlope.distance) {
      upSlope = { distance, normal: normal.clone().negate() };
    }
  }
  if (nearest && nearest.distance < 1.0) {
    return { normal: nearest.normal, upSlope: false };
  }
  if (upSlope && upSlope.distance < 30) {
    return { normal: upSlope.normal, upSlope: true };
  }
  return nearest ? { normal: nearest.normal, upSlope: false } : null;
}

function createFacadeDetail4Row(hit, options = {}) {
  const { record = true, silent = false, color = null, refresh = true } = options;
  const box = hit?.boardBox?.clone?.();
  if (!box || box.isEmpty()) return 0;
  const size = box.getSize(new THREE.Vector3());
  if (size.y < 1.0) {
    if (!silent) toast(t('facadeDetail4NoHit'), 'info', 2400);
    return 0;
  }
  if (Math.abs(hit.normal?.y || 0) > 0.55) {
    if (!silent) toast(t('facadeDetail4BadSide'), 'info', 2600);
    return 0;
  }

  const normal = hit.normal?.clone();
  if (!normal) return 0;
  normal.y = 0;
  if (normal.lengthSq() < 1e-8) return 0;
  normal.normalize();
  if (facadeDetail4Exists(box, normal)) {
    if (!silent) toast(t('facadeDetail4Already'), 'info', 2600);
    return 0;
  }

  const up = new THREE.Vector3(0, 1, 0);
  const down = new THREE.Vector3(0, -1, 0);
  const center = box.getCenter(new THREE.Vector3());
  const widthAxis = new THREE.Vector3().crossVectors(up, normal).normalize();
  if (widthAxis.lengthSq() < 1e-8) return 0;
  // The cover is asymmetric. Point its long overhang away from the inside of
  // the building so the two garage edges get mirrored runs instead of one
  // correct and one flipped. Ignore tiny projections from the model center or
  // camera; they are numerical noise and used to flip the run at random.
  const inward = facadeModelBounds().getCenter(new THREE.Vector3()).sub(center);
  inward.y = 0;
  let projection = inward.lengthSq() > 1e-6
    ? widthAxis.dot(inward.normalize())
    : 0;
  if (Math.abs(projection) < 0.05) {
    inward.copy(center).sub(camera.position);
    inward.y = 0;
    projection = inward.lengthSq() > 1e-8
      ? widthAxis.dot(inward.normalize())
      : 0;
  }
  const hint = facadeDetail4OutwardHint(box, widthAxis);
  const outwardHint = hint?.normal || null;
  let vertical = down;
  let topY = box.max.y;
  let mirror = projection > 0.05;
  if (outwardHint && Math.abs(widthAxis.dot(outwardHint)) > 0.05) {
    mirror = widthAxis.dot(outwardHint) < 0;
  }
  if (mirror) {
    // Mirroring the width must keep the basis right-handed, so the length
    // axis flips too. The profile is symmetric along its length, so the run
    // still covers the same post span.
    widthAxis.negate();
    vertical = up;
    topY = box.min.y - 0.01;
  }
  const widthRange = facadeBoxProjection(box, widthAxis);
  const frontRange = facadeBoxProjection(box, normal);
  const profileWidth = state.facadeGeometries?.detail4?.base?.height
    || state.facadeElement?.height || 0.061;
  const widthCenter = (widthRange.min + widthRange.max) / 2;
  // Detail 4 is a U-cover: the 61 mm web sits on the wood and the 10/30 mm
  // legs wrap the post. Its mesh origin is at the open end, so sink the whole
  // profile into the post until the 1 mm web is flush with the wood. The
  // remaining 1 mm keeps the outer face just proud, so it stays visible.
  // The side shift aligns the short leg with the face edge: 10 mm on a 40 mm
  // face, and the matching half-overhang on 48 mm and 60 mm faces.
  const woodOffset = 0.030;
  const faceWidth = widthRange.max - widthRange.min;
  const sideOffset = Math.abs(faceWidth - 0.04) <= 0.012
    ? 0.010
    : Math.max(0, (profileWidth - faceWidth) / 2);
  const origin = center.clone();
  origin.addScaledVector(
    widthAxis,
    (widthCenter - profileWidth / 2 + sideOffset) - center.dot(widthAxis),
  );
  origin.addScaledVector(
    normal,
    (frontRange.max + 0.001 - woodOffset) - center.dot(normal),
  );
  // The basis (vertical, widthAxis, normal) is right-handed, so the quaternion
  // is a pure rotation. Without a mirror the run starts at the post top and
  // reaches 10 mm below the bottom; with a mirror it starts 10 mm below and
  // grows upward.
  origin.y = topY;

  const params = facadeDetailRowParams({
    elementId: 'detail4',
    origin,
    axisX: vertical,
    axisY: widthAxis,
    axisZ: normal,
    length: size.y + 0.01,
    color: color || facadeElementColor(state.facadeElement),
    stretch: true,
    detailKey: 'detail4',
    detailLabel: 'Detail 4',
    swapLegs: hint?.upSlope === true,
  });

  let placed = 0;
  const place = () => {
    const group = buildFacadeCap(params);
    if (!group) return;
    placed = group.children.length;
    state.facadeRows.push({ group, params });
    state.facadeBaseHandleRow = null;
    state.facadeBlendeHandleRow = null;
    if (refresh) refreshFacadeSheets(true);
  };
  if (record) recordHistoryAction(t('historyFacade'), place);
  else place();

  if (!silent) {
    if (placed > 0) {
      toast(t('facadeDetail4Placed', { n: placed }), 'info', 2800);
    } else {
      toast(t('facadeBadRow'), 'warn', 2600);
    }
  }
  resetFacadeRoofPlacement();
  return placed;
}

function facadeTorblechParams(box, normal, point = null, element = state.facadeElement) {
  if (!box || box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  if (size.y < 0.3) return null;

  const dir = normal?.clone?.();
  if (!dir) return null;
  dir.y = 0;
  if (dir.lengthSq() < 1e-8) return null;
  dir.normalize();

  const up = new THREE.Vector3(0, 1, 0);
  const widthAxis = new THREE.Vector3().crossVectors(up, dir).normalize();
  if (widthAxis.lengthSq() < 1e-8) return null;
  const widthRange = facadeBoxProjection(box, widthAxis);
  const frontRange = facadeBoxProjection(box, dir);
  const width = widthRange.max - widthRange.min;
  if (!(width >= 0.1)) return null;

  const target = element || {};
  const id = target.id || 'torblechkappe';
  const base = state.facadeGeometries?.[id]?.base;
  const panelWidth = base?.width || target.width || 0.55;
  const panelHeight = base?.height || target.height || 0.38;
  const height = target.height || panelHeight;
  const concreteY = findFacadeTorblechConcreteY(point || box.getCenter(new THREE.Vector3()));
  const bottomY = concreteY + 0.001;
  const center = box.getCenter(new THREE.Vector3());
  const origin = center.clone();
  // The board width defines the cap width; the local X axis runs from the
  // right board edge to the left one, so the cap is centered exactly.
  origin.addScaledVector(widthAxis, widthRange.max - center.dot(widthAxis));
  // The mesh is depth-flipped at load, so its wide flat face is local z=0.
  // Sink it 1 mm into the rear of the Blende; the 12 mm return runs away from
  // the board.
  origin.addScaledVector(dir, (frontRange.min + 0.001) - center.dot(dir));
  origin.y = bottomY;

  return {
    kind: 'blende',
    elementId: id,
    origin: origin.toArray(),
    axisX: widthAxis.clone().negate().toArray(),
    axisY: up.toArray(),
    axisZ: dir.clone().negate().toArray(),
    width: panelWidth,
    height: panelHeight,
    rowHeight: height,
    effectiveWidth: panelWidth,
    count: 1,
    length: width,
    bottomY,
    offset: 0,
    color: facadeElementColor(target),
    strip: true,
    cap: true,
    stretch: true,
  };
}

function createFacadeTorblechRow(hit) {
  const params = facadeTorblechParams(hit?.boardBox, hit?.normal, hit?.point);
  if (!params) {
    toast(t('facadeTorblechNoHit'), 'info', 2400);
    return;
  }

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeCap(params);
    if (!group) return;
    placed = group.children.length;
    state.facadeRows.push({ group, params });
    state.facadeBaseHandleRow = null;
    state.facadeBlendeHandleRow = null;
    refreshFacadeSheets(true);
  });

  if (placed > 0) {
    toast(t('facadeTorblechPlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

async function autoPlaceTorblechkappe(element = state.facadeElement) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }

  let target = element?.detailMode === 'torblechkappe' ? element : null;
  if (!target) {
    await loadFacadeElements();
    target = (state.facadeElements || [])
      .find((item) => item.detailMode === 'torblechkappe') || null;
  }
  if (!target) {
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  try {
    await ensureFacadeElement(target);
  } catch (error) {
    console.error('Torblechkappe geometry failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }

  prepareFacadeTargets();
  // Reuse the Detail 1 board detector: it isolates vertical Blende boards and
  // resolves the side from the nearest saved facade row.
  const paramsList = [];
  for (const run of facadeDetailAutoRuns()) {
    for (const board of run.boards) {
      const params = facadeTorblechParams(
        board.box,
        run.frontNormal,
        board.box.getCenter(new THREE.Vector3()),
        target,
      );
      if (params) paramsList.push(params);
    }
  }

  let rows = 0;
  recordHistoryAction(t('historyFacade'), () => {
    // Auto is a full recompute: old Torblechkappe rows carry the previous
    // orientation and may sit on boards that no longer exist.
    for (let index = state.facadeRows.length - 1; index >= 0; index -= 1) {
      const row = state.facadeRows[index];
      if (row.params?.elementId !== 'torblechkappe') continue;
      state.facadeRows.splice(index, 1);
      facadeGroup.remove(row.group);
      disposeFacadeRowGroup(row.group);
    }
    for (const params of paramsList) {
      const group = buildFacadeCap(params);
      if (!group) continue;
      rows += group.children.length;
      state.facadeRows.push({ group, params });
    }
    if (rows > 0) {
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (rows > 0) {
    setFacadeOpen(false);
    toast(t('facadeTorblechAutoPlaced', { n: rows }), 'info', 3500);
  } else {
    toast(t('facadeTorblechAutoNothing'), 'warn', 3200);
  }
}

function facadeTorblendeParams(box, normal, element = state.facadeElement) {
  if (!box || box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  if (size.y < 0.3) return null;

  const dir = normal?.clone?.();
  if (!dir) return null;
  dir.y = 0;
  if (dir.lengthSq() < 1e-8) return null;
  dir.normalize();

  const up = new THREE.Vector3(0, 1, 0);
  const widthAxis = new THREE.Vector3().crossVectors(up, dir).normalize();
  if (widthAxis.lengthSq() < 1e-8) return null;
  const widthRange = facadeBoxProjection(box, widthAxis);
  const frontRange = facadeBoxProjection(box, dir);
  const boardWidth = widthRange.max - widthRange.min;
  if (!(boardWidth >= 0.1)) return null;

  const target = element || {};
  const id = target.id || 'torblende-senkrecht';
  const base = state.facadeGeometries?.[id]?.base;
  const panelWidth = base?.width || target.width || 0.555;
  const panelHeight = base?.height || target.height || 1;
  const depth = base?.depth || 0.08;
  const coverWidth = boardWidth + 0.005;
  // The profile is one board high plus a 10 mm skirt below the board.
  const coverHeight = size.y + 0.01;
  const bottomY = box.min.y - 0.01;
  const center = box.getCenter(new THREE.Vector3());
  const origin = center.clone();
  // The local +X axis runs from the left cover edge to the right one, so the
  // 555 mm profile overhangs a 550 mm Blende by 2.5 mm per side.
  origin.addScaledVector(widthAxis, (widthRange.min - 0.0025) - center.dot(widthAxis));
  // The U-web is the local max-z face. Keep it 2 mm proud of the front face;
  // the two legs run back around the sides of the Blende.
  origin.addScaledVector(dir, (frontRange.max + 0.002 - depth) - center.dot(dir));
  origin.y = bottomY;

  return {
    kind: 'blende',
    elementId: id,
    origin: origin.toArray(),
    axisX: widthAxis.toArray(),
    axisY: up.toArray(),
    axisZ: dir.toArray(),
    width: panelWidth,
    height: panelHeight,
    rowHeight: coverHeight,
    effectiveWidth: panelWidth,
    count: 1,
    length: coverWidth,
    bottomY,
    offset: 0,
    color: facadeElementColor(target),
    strip: true,
    cap: true,
    stretch: true,
  };
}

function captureFacadeCornerWall(sheet) {
  if (!sheet || !isFacadeSheetVisible(sheet) || !Number.isInteger(sheet.rowIndex)) return null;
  const row = state.facadeRows?.[sheet.rowIndex];
  const params = row?.params;
  if (!params) return null;
  const elementId = String(params.elementId || '');
  const isBlendeSide = elementId === 'bsh4' || elementId === 'bsh3';
  if (params.kind === 'roof' || params.kind === 'base') return null;
  if (params.detail === true || elementId.startsWith('detail')) return null;
  if (elementId !== 'wandtrapezblech' && !isBlendeSide) return null;
  if (params.kind === 'blende' && !isBlendeSide) return null;
  if (elementId === 'profil-aussenecke') return null;

  const axisY = new THREE.Vector3().fromArray(params.axisY || []);
  if (!(axisY.y >= 0.75)) return null;
  const normal = new THREE.Vector3().fromArray(params.axisZ || []);
  if (Math.abs(normal.y) > 0.45) return null;
  normal.y = 0;
  if (normal.lengthSq() < 1e-6) return null;
  normal.normalize();

  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3().crossVectors(up, normal).normalize();
  if (tangent.lengthSq() < 1e-6) return null;
  const origin = new THREE.Vector3().fromArray(params.origin || []);
  const length = Number(params.length);
  if (!Number.isFinite(length) || length < 0.2) return null;

  const box = new THREE.Box3().setFromObject(row.group);
  if (box.isEmpty()) return null;
  let front = -Infinity;
  const corner = new THREE.Vector3();
  const worldMin = new THREE.Vector3(Infinity, Infinity, Infinity);
  const worldMax = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  let sampledGeometry = false;
  row.group.updateWorldMatrix(true, true);
  row.group.traverse((child) => {
    if (!child.isMesh || !child.visible || child.userData?.facadeProxy) return;
    const geometry = child.geometry;
    if (!geometry?.attributes?.position) return;
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox;
    if (!bounds || bounds.isEmpty()) return;
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        for (const z of [bounds.min.z, bounds.max.z]) {
          corner.set(x, y, z).applyMatrix4(child.matrixWorld);
          front = Math.max(front, corner.dot(normal));
          worldMin.min(corner);
          worldMax.max(corner);
          sampledGeometry = true;
        }
      }
    }
  });
  if (!sampledGeometry) {
    for (let xi = 0; xi < 2; xi += 1) {
      for (let zi = 0; zi < 2; zi += 1) {
        corner.set(
          xi ? box.max.x : box.min.x,
          0,
          zi ? box.max.z : box.min.z,
        );
        front = Math.max(front, corner.dot(normal));
      }
    }
  }
  if (!Number.isFinite(front)) return null;
  const center = sampledGeometry
    ? worldMin.clone().add(worldMax).multiplyScalar(0.5)
    : box.getCenter(new THREE.Vector3());

  return {
    row,
    sheet,
    normal,
    tangent,
    origin,
    length,
    box,
    front,
    center,
  };
}

function facadeCornerWallTopAt(wall, t) {
  let best = null;
  for (const child of wall.row.group.children) {
    const sheet = child.userData?.facadeSheet;
    if (!sheet || child.visible === false || sheet.hidden === true) continue;
    if (!Number.isFinite(sheet.visibleWidth) || !Number.isFinite(sheet.leftOffset)) {
      continue;
    }
    const local = t - sheet.leftOffset;
    if (local < -0.05 || local > sheet.visibleWidth + 0.05) continue;
    const ratio = THREE.MathUtils.clamp(
      local / Math.max(sheet.visibleWidth, 1e-6),
      0,
      1,
    );
    const top = Number.isFinite(sheet.topLeft) && Number.isFinite(sheet.topRight)
      ? sheet.topLeft + (sheet.topRight - sheet.topLeft) * ratio
      : wall.box.max.y;
    const bottom = Number.isFinite(sheet.bottomY) ? sheet.bottomY : wall.box.min.y;
    const distance = Math.abs(local - sheet.visibleWidth / 2);
    if (!best || distance < best.distance) best = { top, bottom, distance };
  }
  return best || { top: wall.box.max.y, bottom: wall.box.min.y };
}

function createFacadeOuterCornerRow(startWall, endWall, options = {}) {
  const silent = options.silent === true;
  const commit = options.commit !== false;
  if (!startWall || !endWall || startWall.row === endWall.row) return null;
  if (!facadeRowHasVisibleSheet(startWall.row) || !facadeRowHasVisibleSheet(endWall.row)) {
    return null;
  }
  const nA = startWall.normal;
  const nB = endWall.normal;
  const det = nA.x * nB.z - nA.z * nB.x;
  if (Math.abs(det) < 0.05) {
    if (!silent) toast(t('facadeCornerNotSquare'), 'info', 2800);
    return null;
  }

  const x = (startWall.front * nB.z - endWall.front * nA.z) / det;
  const z = (nA.x * endWall.front - nB.x * startWall.front) / det;
  const corner = new THREE.Vector3(x, 0, z);

  const tA = (corner.x - startWall.origin.x) * startWall.tangent.x
    + (corner.z - startWall.origin.z) * startWall.tangent.z;
  const tB = (corner.x - endWall.origin.x) * endWall.tangent.x
    + (corner.z - endWall.origin.z) * endWall.tangent.z;
  const distA = Math.min(Math.abs(tA), Math.abs(tA - startWall.length));
  const distB = Math.min(Math.abs(tB), Math.abs(tB - endWall.length));
  if (distA > 0.8 || distB > 0.8) {
    if (!silent) toast(t('facadeCornerNotAtEnd'), 'info', 2800);
    return null;
  }

  const awayA = startWall.tangent.clone().normalize();
  if ((startWall.center.x - corner.x) * awayA.x
    + (startWall.center.z - corner.z) * awayA.z < 0) {
    awayA.negate();
  }
  const awayB = endWall.tangent.clone().normalize();
  if ((endWall.center.x - corner.x) * awayB.x
    + (endWall.center.z - corner.z) * awayB.z < 0) {
    awayB.negate();
  }

  const up = new THREE.Vector3(0, 1, 0);
  const crossAB = awayA.z * awayB.x - awayA.x * awayB.z;
  if (Math.abs(crossAB) < 0.05) {
    if (!silent) toast(t('facadeCornerNotSquare'), 'info', 2800);
    return null;
  }
  const wingX = crossAB > 0 ? awayA : awayB;
  const wingZ = crossAB > 0 ? awayB : awayA;
  const axisX = wingX.clone().normalize();
  const axisZ = axisX.clone().cross(up).normalize();
  if (!Number.isFinite(axisX.x) || !Number.isFinite(axisZ.x)) {
    if (!silent) toast(t('facadeCornerNotSquare'), 'info', 2800);
    return null;
  }
  const wingAngle = Math.atan2(
    wingX.z * wingZ.x - wingX.x * wingZ.z,
    wingX.dot(wingZ),
  );
  const cornerBendAngle = wingAngle - Math.PI / 2;

  const topA = facadeCornerWallTopAt(startWall, tA);
  const topB = facadeCornerWallTopAt(endWall, tB);
  const topY = Math.max(topA.top, topB.top);
  const bottomY = Math.min(topA.bottom, topB.bottom);
  const height = topY - bottomY;
  if (!(height >= 0.2)) {
    if (!silent) toast(t('facadeCornerNotAtEnd'), 'info', 2800);
    return null;
  }

  const element = options.element || state.facadeElement || {};
  const id = element.id || 'profil-aussenecke';
  const base = state.facadeGeometries?.[id]?.base;
  const panelWidth = base?.width || element.width || 0.1025;
  const panelHeight = base?.height || element.height || 1;
  const outward = nA.clone().add(nB);
  if (outward.lengthSq() < 1e-6) return null;
  outward.normalize();
  const cornerWorld = corner.clone().addScaledVector(outward, 0.0015);
  const origin = cornerWorld
    .addScaledVector(axisX, -0.0025)
    .addScaledVector(axisZ, -0.13);
  origin.y = bottomY;

  const params = {
    kind: 'blende',
    elementId: id,
    origin: origin.toArray(),
    axisX: axisX.toArray(),
    axisY: up.toArray(),
    axisZ: axisZ.toArray(),
    width: panelWidth,
    height: panelHeight,
    rowHeight: height,
    effectiveWidth: panelWidth,
    count: 1,
    length: panelWidth,
    bottomY,
    offset: 0,
    color: facadeElementColor(element),
    strip: true,
    cap: true,
    stretch: true,
  };
  if (Math.abs(cornerBendAngle) > 1e-6) params.cornerBendAngle = cornerBendAngle;

  if (!commit) return params;

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeCap(params);
    if (!group) return;
    placed = group.children.length;
    state.facadeRows.push({ group, params });
    state.facadeBaseHandleRow = null;
    state.facadeBlendeHandleRow = null;
    refreshFacadeSheets(true);
  });

  if (!silent) {
    if (placed > 0) {
      toast(t('facadeCornerPlaced', { n: placed }), 'info', 2600);
    } else {
      toast(t('facadeBadRow'), 'warn', 2600);
    }
  }
  return params;
}

function facadeCornerWallFromRow(row, rowIndex) {
  if (!facadeRowHasVisibleSheet(row)) return null;
  for (const mesh of row.group.children) {
    const sheet = mesh.userData?.facadeSheet;
    if (!sheet || mesh.userData?.facadeProxy) continue;
    sheet.rowIndex = rowIndex;
    const wall = captureFacadeCornerWall(sheet);
    if (wall) return wall;
  }
  return null;
}

function facadeCornerExists(params) {
  const [x, y, z] = params.origin;
  const [ax, ay, az] = params.axisX;
  return state.facadeRows.some((row) => {
    if (!facadeRowHasVisibleSheet(row)) return false;
    const existing = row.params;
    if (existing?.elementId !== 'profil-aussenecke') return false;
    if (!Array.isArray(existing.origin) || !Array.isArray(existing.axisX)) return false;
    const dx = existing.origin[0] - x;
    const dy = existing.origin[1] - y;
    const dz = existing.origin[2] - z;
    if (dx * dx + dy * dy + dz * dz > 0.0009) return false;
    return Math.abs(
      existing.axisX[0] * ax + existing.axisX[1] * ay + existing.axisX[2] * az,
    ) > 0.99;
  });
}

async function autoPlaceOuterCorner(element = state.facadeElement) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }

  let target = element?.detailMode === 'outer-corner' ? element : null;
  if (!target) {
    await loadFacadeElements();
    target = (state.facadeElements || [])
      .find((item) => item.detailMode === 'outer-corner') || null;
  }
  if (!target) {
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  try {
    await ensureFacadeElement(target);
  } catch (error) {
    console.error('Profil Außenecke geometry failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }

  refreshFacadeSheets(false);
  const candidates = [];
  state.facadeRows.forEach((row, rowIndex) => {
    if (!facadeRowHasVisibleSheet(row)) return;
    const elementId = row.params?.elementId;
    if (elementId !== 'wandtrapezblech' && elementId !== 'bsh3' && elementId !== 'bsh4') return;
    const wall = facadeCornerWallFromRow(row, rowIndex);
    if (wall) candidates.push({ wall, kind: elementId });
  });

  const paramsList = [];
  for (let left = 0; left < candidates.length; left += 1) {
    for (let right = left + 1; right < candidates.length; right += 1) {
      const a = candidates[left];
      const b = candidates[right];
      // A corner profile must run down to the curb, so at least one side has
      // to be a wall row. Two wooden caps would produce a short band-height
      // strip instead of a full corner.
      if (a.kind !== 'wandtrapezblech' && b.kind !== 'wandtrapezblech') continue;
      const params = createFacadeOuterCornerRow(a.wall, b.wall, {
        silent: true,
        commit: false,
        element: target,
      });
      if (!params) continue;
      if (facadeCornerExists(params)) continue;
      if (paramsList.some((item) => {
        const dx = item.origin[0] - params.origin[0];
        const dy = item.origin[1] - params.origin[1];
        const dz = item.origin[2] - params.origin[2];
        return dx * dx + dy * dy + dz * dz < 0.0009;
      })) continue;
      paramsList.push(params);
    }
  }

  if (!paramsList.length) {
    toast(t('facadeCornerAutoNothing'), 'info', 3200);
    return;
  }

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    for (const params of paramsList) {
      const group = buildFacadeCap(params);
      if (!group) continue;
      placed += group.children.length;
      state.facadeRows.push({ group, params });
    }
    if (placed > 0) {
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    setFacadeOpen(false);
    toast(t('facadeCornerAutoPlaced', { n: paramsList.length }), 'info', 3500);
  } else {
    toast(t('facadeCornerAutoNothing'), 'warn', 3200);
  }
}

function createFacadeTorblendeRow(hit) {
  const params = facadeTorblendeParams(hit?.boardBox, hit?.normal);
  if (!params) {
    toast(t('facadeTorblendeNoHit'), 'info', 2400);
    return;
  }

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeCap(params);
    if (!group) return;
    placed = group.children.length;
    state.facadeRows.push({ group, params });
    state.facadeBaseHandleRow = null;
    state.facadeBlendeHandleRow = null;
    refreshFacadeSheets(true);
  });

  if (placed > 0) {
    toast(t('facadeTorblendePlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

async function autoPlaceTorblende(element = state.facadeElement) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }

  let target = element?.detailMode === 'torblende-senkrecht' ? element : null;
  if (!target) {
    await loadFacadeElements();
    target = (state.facadeElements || [])
      .find((item) => item.detailMode === 'torblende-senkrecht') || null;
  }
  if (!target) {
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  try {
    await ensureFacadeElement(target);
  } catch (error) {
    console.error('Torblende Senkrecht geometry failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }

  prepareFacadeTargets();
  // Reuse the Detail 1 board detector: it isolates vertical Blende boards and
  // resolves the side from the nearest saved facade row.
  const paramsList = [];
  for (const run of facadeDetailAutoRuns()) {
    for (const board of run.boards) {
      const params = facadeTorblendeParams(board.box, run.frontNormal, target);
      if (params) paramsList.push(params);
    }
  }

  let rows = 0;
  recordHistoryAction(t('historyFacade'), () => {
    // Auto is a full recompute: old covers carry the previous offset and may
    // sit on boards that no longer exist.
    for (let index = state.facadeRows.length - 1; index >= 0; index -= 1) {
      const row = state.facadeRows[index];
      if (row.params?.elementId !== 'torblende-senkrecht') continue;
      state.facadeRows.splice(index, 1);
      facadeGroup.remove(row.group);
      disposeFacadeRowGroup(row.group);
    }
    for (const params of paramsList) {
      const group = buildFacadeCap(params);
      if (!group) continue;
      rows += group.children.length;
      state.facadeRows.push({ group, params });
    }
    if (rows > 0) {
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (rows > 0) {
    setFacadeOpen(false);
    toast(t('facadeTorblendeAutoPlaced', { n: rows }), 'info', 3500);
  } else {
    toast(t('facadeTorblendeAutoNothing'), 'warn', 3200);
  }
}

function facadeDetailSpanPlacement(
  verticalBox,
  frontNormal,
  widthAxis,
  minWidth,
  maxWidth,
  color,
  { stretch = false, fallback = false } = {},
) {
  // The piece goes on the bottom plane of the horizontal Blende above, at its
  // rear 70 mm; the hem sits at the rear edge and the face runs forward.
  const horizontal = facadeDetailHorizontalBlende(
    verticalBox,
    frontNormal,
    widthAxis,
    { min: minWidth, max: maxWidth },
  );

  let origin = null;
  if (horizontal) {
    const horizontalRange = facadeBoxProjection(horizontal.box, frontNormal);
    const center = horizontal.box.getCenter(new THREE.Vector3());
    origin = center.clone();
    origin.y = horizontal.box.min.y;
    origin.addScaledVector(widthAxis, maxWidth - center.dot(widthAxis));
    origin.addScaledVector(
      frontNormal,
      horizontalRange.min + FACADE_DETAIL_WIDTH - center.dot(frontNormal),
    );
  } else if (fallback) {
    // Without a horizontal Blende the detail hangs from the board top, its
    // face flush with the front of the vertical board.
    const frontRange = facadeBoxProjection(verticalBox, frontNormal);
    origin = verticalBox.getCenter(new THREE.Vector3());
    origin.y = verticalBox.max.y;
    origin.addScaledVector(widthAxis, maxWidth - origin.dot(widthAxis));
    origin.addScaledVector(
      frontNormal,
      frontRange.max - 0.001 - origin.dot(frontNormal),
    );
  } else {
    return null;
  }

  return {
    origin,
    axisX: widthAxis.clone().negate(),
    axisY: frontNormal.clone().negate(),
    axisZ: new THREE.Vector3(0, -1, 0),
    params: facadeDetailRowParams({
      elementId: 'detail1-span',
      origin,
      axisX: widthAxis.clone().negate(),
      axisY: frontNormal.clone().negate(),
      axisZ: new THREE.Vector3(0, -1, 0),
      length: Math.abs(maxWidth - minWidth),
      color,
      stretch,
    }),
  };
}

function createFacadeDetailSpanRow(startHit, endHit) {
  if (!startHit?.point || !endHit?.point || !startHit.boardBox || !endHit.boardBox) return;
  if (startHit.element === endHit.element) {
    toast(t('facadeDetailSpanBad'), 'info', 2600);
    return;
  }

  const verticalBox = startHit.boardBox.clone();
  const endBox = endHit.boardBox.clone();
  if (verticalBox.isEmpty() || endBox.isEmpty()) return;
  const size = verticalBox.getSize(new THREE.Vector3());
  const endSize = endBox.getSize(new THREE.Vector3());
  if (!(size.y >= 1.0) || !(endSize.y >= 1.0)) {
    toast(t('facadeDetailNoVertical'), 'info', 2600);
    return;
  }

  const longAxis = size.x >= size.z
    ? new THREE.Vector3(1, 0, 0)
    : new THREE.Vector3(0, 0, 1);
  const shortAxis = size.x >= size.z
    ? new THREE.Vector3(0, 0, 1)
    : new THREE.Vector3(1, 0, 0);
  const faceNormal = startHit.normal?.clone() || shortAxis.clone();
  let frontNormal = shortAxis.clone();
  if (Math.abs(faceNormal.dot(longAxis)) > 0.6) {
    const toCamera = camera.position.clone().sub(verticalBox.getCenter(new THREE.Vector3()));
    frontNormal.multiplyScalar(toCamera.dot(shortAxis) < 0 ? -1 : 1);
  } else {
    frontNormal.multiplyScalar(faceNormal.dot(shortAxis) < 0 ? -1 : 1);
  }
  if (frontNormal.lengthSq() < 1e-8) return;
  frontNormal.normalize();

  const verticalFront = facadeBoxProjection(verticalBox, frontNormal).max;
  const endFront = facadeBoxProjection(endBox, frontNormal).max;
  if (Math.abs(endFront - verticalFront) > 0.1) {
    toast(t('facadeDetailSpanBad'), 'info', 2600);
    return;
  }

  const up = new THREE.Vector3(0, 1, 0);
  const widthAxis = new THREE.Vector3().crossVectors(up, frontNormal).normalize();
  if (widthAxis.lengthSq() < 1e-8) return;

  const first = startHit.point.dot(widthAxis);
  const second = endHit.point.dot(widthAxis);
  const length = Math.abs(second - first);
  if (!(length >= 0.05)) {
    toast(t('facadeDetailSpanBad'), 'info', 2600);
    return;
  }
  const minWidth = Math.min(first, second);
  const maxWidth = Math.max(first, second);
  if (facadeDetailSpanExists(verticalBox, minWidth, maxWidth, widthAxis, frontNormal)) {
    toast(t('facadeDetailAlreadyPlaced'), 'info', 2600);
    return;
  }

  // The two picked points sit on two different vertical Blendes. Their
  // edge-to-edge distance is the piece length. The piece itself goes on the
  // bottom plane of the horizontal Blende above, at its rear 70 mm.
  const placement = facadeDetailSpanPlacement(
    verticalBox,
    frontNormal,
    widthAxis,
    minWidth,
    maxWidth,
    facadeElementColor(state.facadeElement),
    { stretch: true, fallback: true },
  );
  if (!placement) {
    toast(t('facadeDetailNoHorizontal'), 'info', 3000);
    return;
  }
  const { params } = placement;

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeCap(params);
    if (group) {
      placed = group.children.length;
      state.facadeRows.push({ group, params });
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    toast(t('facadeDetailSpanPlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

function facadeDetailRunBoards(startBox, endBox, frontNormal, widthAxis) {
  const startWidth = facadeBoxProjection(startBox, widthAxis);
  const endWidth = facadeBoxProjection(endBox, widthAxis);
  const minCenter = Math.min(
    (startWidth.min + startWidth.max) / 2,
    (endWidth.min + endWidth.max) / 2,
  ) - 0.02;
  const maxCenter = Math.max(
    (startWidth.min + startWidth.max) / 2,
    (endWidth.min + endWidth.max) / 2,
  ) + 0.02;

  const startFrontRange = facadeBoxProjection(startBox, frontNormal);
  const startFront = startFrontRange.max;
  const startThickness = startFrontRange.max - startFrontRange.min;
  const startHeight = startBox.max.y - startBox.min.y;
  const boxes = [];

  for (const element of state.facadeDetailTargets || []) {
    if (!element.object) continue;
    const box = new THREE.Box3().setFromObject(element.object);
    if (box.isEmpty()) continue;

    const height = box.max.y - box.min.y;
    if (Math.abs(height - startHeight) > 0.3) continue;
    if (box.max.y < startBox.min.y - 0.25 || box.min.y > startBox.max.y + 0.25) continue;

    const frontRange = facadeBoxProjection(box, frontNormal);
    if (Math.abs(frontRange.max - startFront) > 0.12) continue;
    const thickness = frontRange.max - frontRange.min;
    if (Math.abs(thickness - startThickness) > 0.03) continue;

    const width = facadeBoxProjection(box, widthAxis);
    if (!(width.max - width.min >= 0.2)) continue;
    const center = (width.min + width.max) / 2;
    if (center < minCenter || center > maxCenter) continue;
    boxes.push({ element, box, width });
  }

  boxes.sort((a, b) => a.width.min - b.width.min);
  return boxes;
}

function createFacadeDetailRunRow(startHit, endHit) {
  if (!startHit?.point || !endHit?.point || !startHit.boardBox || !endHit.boardBox) return;
  if (startHit.element === endHit.element) {
    toast(t('facadeDetailRunBad'), 'info', 2600);
    return;
  }

  const verticalBox = startHit.boardBox.clone();
  const endBox = endHit.boardBox.clone();
  if (verticalBox.isEmpty() || endBox.isEmpty()) return;
  const size = verticalBox.getSize(new THREE.Vector3());
  const endSize = endBox.getSize(new THREE.Vector3());
  if (!(size.y >= 1.0) || !(endSize.y >= 1.0)) {
    toast(t('facadeDetailNoVertical'), 'info', 2600);
    return;
  }

  const longAxis = size.x >= size.z
    ? new THREE.Vector3(1, 0, 0)
    : new THREE.Vector3(0, 0, 1);
  const shortAxis = size.x >= size.z
    ? new THREE.Vector3(0, 0, 1)
    : new THREE.Vector3(1, 0, 0);
  const faceNormal = startHit.normal?.clone() || shortAxis.clone();
  let frontNormal = shortAxis.clone();
  if (Math.abs(faceNormal.dot(longAxis)) > 0.6) {
    const toCamera = camera.position.clone().sub(verticalBox.getCenter(new THREE.Vector3()));
    frontNormal.multiplyScalar(toCamera.dot(shortAxis) < 0 ? -1 : 1);
  } else {
    frontNormal.multiplyScalar(faceNormal.dot(shortAxis) < 0 ? -1 : 1);
  }
  if (frontNormal.lengthSq() < 1e-8) return;
  frontNormal.normalize();

  const verticalFront = facadeBoxProjection(verticalBox, frontNormal).max;
  const endFront = facadeBoxProjection(endBox, frontNormal).max;
  if (Math.abs(endFront - verticalFront) > 0.1) {
    toast(t('facadeDetailRunBad'), 'info', 2600);
    return;
  }

  const up = new THREE.Vector3(0, 1, 0);
  const widthAxis = new THREE.Vector3().crossVectors(up, frontNormal).normalize();
  if (widthAxis.lengthSq() < 1e-8) return;

  const boards = facadeDetailRunBoards(verticalBox, endBox, frontNormal, widthAxis);
  const firstBoard = boards[0]?.element;
  const lastBoard = boards[boards.length - 1]?.element;
  const pickedEnds = boards.length >= 2 && (
    (firstBoard === startHit.element && lastBoard === endHit.element)
    || (firstBoard === endHit.element && lastBoard === startHit.element)
  );
  if (!pickedEnds) {
    toast(t('facadeDetailRunBad'), 'info', 2600);
    return;
  }

  const color = facadeElementColor(state.facadeElement);
  const rows = [];
  let skipped = 0;
  let duplicates = 0;

  for (let index = 1; index < boards.length; index += 1) {
    const left = boards[index - 1];
    const right = boards[index];
    const minWidth = left.width.max;
    const maxWidth = right.width.min;
    if (!(maxWidth - minWidth >= 0.05)) {
      skipped += 1;
      continue;
    }
    if (facadeDetailSpanExists(left.box, minWidth, maxWidth, widthAxis, frontNormal)) {
      duplicates += 1;
      continue;
    }
    const placement = facadeDetailSpanPlacement(
      left.box,
      frontNormal,
      widthAxis,
      minWidth,
      maxWidth,
      color,
      { stretch: true, fallback: true },
    );
    if (!placement) {
      skipped += 1;
      continue;
    }
    rows.push(placement.params);
  }

  if (!rows.length) {
    if (duplicates > 0 && skipped === 0) {
      toast(t('facadeDetailRunAlreadyPlaced'), 'info', 2800);
    } else {
      toast(t('facadeDetailRunFailed'), 'info', 3000);
    }
    resetFacadeRoofPlacement();
    return;
  }

  let placed = 0;
  let gapsPlaced = 0;
  recordHistoryAction(t('historyFacade'), () => {
    for (const params of rows) {
      const group = buildFacadeCap(params);
      if (!group) continue;
      placed += group.children.length;
      gapsPlaced += 1;
      state.facadeRows.push({ group, params });
    }
    if (placed > 0) {
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    const skippedTotal = skipped + duplicates;
    const message = skippedTotal > 0
      ? t('facadeDetailRunPartial', {
        gaps: gapsPlaced, n: placed, skipped: skippedTotal,
      })
      : t('facadeDetailRunPlaced', { gaps: gapsPlaced, n: placed });
    toast(message, 'info', 3000);
  } else {
    toast(t('facadeDetailRunFailed'), 'info', 3000);
  }
  resetFacadeRoofPlacement();
}

/**
 * Returns the local outward normal for a vertical Blende. The global model
 * center is wrong for some gables; the nearest saved wall/roof row already
 * knows which side of that plane is outside.
 */
function facadeDetail1FrontHint(box, shortAxis) {
  const center = box.getCenter(new THREE.Vector3());
  const centerCoord = center[shortAxis];
  let best = null;
  let upSlope = null;
  for (const row of state.facadeRows || []) {
    if (!facadeRowHasVisibleSheet(row)) continue;
    const params = row.params || {};
    if (params.detail === true || params.elementId === 'gates') continue;
    if (params.elementId === 'torblende-senkrecht') continue;
    const origin = new THREE.Vector3().fromArray(params.origin || []);
    if (!Number.isFinite(origin.x)) continue;
    const normal = new THREE.Vector3().fromArray(params.axisZ || []);
    normal.y = 0;
    if (normal.lengthSq() < 1e-6) continue;
    normal.normalize();
    const component = shortAxis === 'x' ? normal.x : normal.z;
    if (Math.abs(component) < 0.5) continue;
    const distance = Math.abs(centerCoord - origin[shortAxis]);
    if (!best || distance < best.distance) best = { distance, normal };

    // A single-pitch roof has a row only at its eave. A board up-slope from
    // that row stands on the high side, so its outside is the opposite of the
    // eave normal. This mirrors facadeDetail4OutwardHint; for gable slopes it
    // keeps each wall on its own downhill side.
    const slope = new THREE.Vector3().fromArray(params.axisY || []);
    slope.y = 0;
    if (slope.lengthSq() < 1e-6) continue;
    slope.normalize();
    const along = center.clone().sub(origin).dot(slope);
    if (along <= 0.1) continue;
    if (!upSlope || distance < upSlope.distance) {
      upSlope = { distance, normal: normal.clone().negate() };
    }
  }
  if (best && best.distance <= 1.5) return best.normal;
  if (upSlope && upSlope.distance < 30) return upSlope.normal;
  return null;
}

function facadeDetailAutoRuns() {
  const modelCenter = facadeModelBounds().getCenter(new THREE.Vector3());
  const up = new THREE.Vector3(0, 1, 0);
  const rows = [];

  for (const element of state.facadeDetailTargets || []) {
    if (!element.object) continue;
    const box = new THREE.Box3().setFromObject(element.object);
    if (box.isEmpty()) continue;
    const size = box.getSize(new THREE.Vector3());
    if (size.y < 1.0) continue;
    const horizontal = [size.x, size.z].sort((a, b) => a - b);
    if (horizontal[0] < 0.02 || horizontal[0] > 0.2) continue;
    // Auto placement targets board-like Blendes, not wide OSB panels.
    if (horizontal[1] < 0.3 || horizontal[1] > 0.9) continue;

    const shortAxis = size.x >= size.z ? 'z' : 'x';
    const center = box.getCenter(new THREE.Vector3());
    const hint = facadeDetail1FrontHint(box, shortAxis);
    let sign = hint
      ? Math.sign(shortAxis === 'x' ? hint.x : hint.z)
      : 0;
    if (!sign) {
      sign = center[shortAxis] - modelCenter[shortAxis] < 0 ? -1 : 1;
      if (Math.abs(center[shortAxis] - modelCenter[shortAxis]) < 1e-4) {
        sign = camera.position[shortAxis] - center[shortAxis] < 0 ? -1 : 1;
      }
    }
    const frontNormal = new THREE.Vector3();
    frontNormal[shortAxis] = sign;
    const widthAxis = new THREE.Vector3().crossVectors(up, frontNormal).normalize();
    if (widthAxis.lengthSq() < 1e-8) continue;

    const frontRange = facadeBoxProjection(box, frontNormal);
    const front = frontRange.max;
    const thickness = frontRange.max - frontRange.min;
    const height = size.y;
    const bottomY = box.min.y;
    let row = rows.find((candidate) => (
      candidate.frontNormal.dot(frontNormal) > 0.99
      && Math.abs(candidate.front - front) <= 0.12
      && Math.abs(candidate.thickness - thickness) <= 0.03
      && Math.abs(candidate.height - height) <= 0.3
      && Math.abs(candidate.bottomY - bottomY) <= 0.3
      && Math.abs(candidate.widthAxis.dot(widthAxis)) > 0.99
    ));
    if (!row) {
      row = {
        frontNormal, widthAxis, front, thickness, height, bottomY, boards: [],
      };
      rows.push(row);
    }
    row.boards.push({ element, box, width: facadeBoxProjection(box, widthAxis) });
  }

  const runs = [];
  for (const row of rows) {
    row.boards.sort((a, b) => a.width.min - b.width.min);
    let run = [];
    const flush = () => {
      if (run.length) runs.push({ ...row, boards: run });
      run = [];
    };
    for (const board of row.boards) {
      if (run.length) {
        const previous = run[run.length - 1];
        // Two separate structures on the same plane must not be joined into
        // one enormous Detail 1 run.
        if (board.width.min - previous.width.max > 6) flush();
      }
      run.push(board);
    }
    flush();
  }
  return runs;
}

async function autoPlaceDetail1(element = state.facadeElement) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }

  await loadFacadeElements();
  const elementsById = new Map(
    (state.facadeElements || []).map((item) => [item.id, item]),
  );
  const frameElement = elementsById.get('detail1-blende');
  const spanElement = elementsById.get('detail1-span');
  if (!frameElement || !spanElement) {
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  try {
    await ensureFacadeElement(frameElement);
    await ensureFacadeElement(spanElement);
  } catch (error) {
    console.error('Detail 1 geometry failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }

  prepareFacadeTargets();
  const runs = facadeDetailAutoRuns();
  const color = facadeElementColor(element);
  const paramsList = [];
  let gaps = 0;

  for (const run of runs) {
    for (const board of run.boards) {
      const hit = {
        point: board.box.getCenter(new THREE.Vector3()),
        normal: run.frontNormal.clone(),
        element: board.element,
        kind: 'surface',
        boardBox: board.box.clone(),
      };
      const rows = facadeDetailFrameRows(hit, {
        elementId: 'detail1-blende',
        color,
      });
      if (rows?.length) paramsList.push(...rows);
    }

    for (let index = 1; index < run.boards.length; index += 1) {
      const left = run.boards[index - 1];
      const right = run.boards[index];
      const minWidth = left.width.max;
      const maxWidth = right.width.min;
      if (!(maxWidth - minWidth >= 0.05)) continue;
      const placement = facadeDetailSpanPlacement(
        left.box,
        run.frontNormal,
        run.widthAxis,
        minWidth,
        maxWidth,
        color,
        { stretch: true, fallback: true },
      );
      if (placement?.params) {
        paramsList.push(placement.params);
        gaps += 1;
      }
    }
  }

  if (!paramsList.length) {
    const existing = state.facadeRows.some((row) => (
      facadeRowHasVisibleSheet(row)
      && row.params?.detail === true
      && row.params?.elementId !== 'gates'
    ));
    toast(
      existing ? t('facadeDetailAutoAlready') : t('facadeDetailAutoNothing'),
      'info',
      3200,
    );
    return;
  }

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    // Auto is a full recompute: old rows may have been placed on the wrong
    // gable side, so rebuild every Detail 1 row instead of skipping it.
    for (let index = state.facadeRows.length - 1; index >= 0; index -= 1) {
      const row = state.facadeRows[index];
      const id = row.params?.elementId;
      if (id !== 'detail1-blende' && id !== 'detail1-span') continue;
      state.facadeRows.splice(index, 1);
      facadeGroup.remove(row.group);
      disposeFacadeRowGroup(row.group);
    }
    for (const params of paramsList) {
      const group = buildFacadeCap(params);
      if (!group) continue;
      placed += group.children.length;
      state.facadeRows.push({ group, params });
    }
    if (placed > 0) {
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    setFacadeOpen(false);
    toast(t('facadeDetailAutoPlaced', {
      rows: paramsList.length,
      gaps,
    }), 'info', 3500);
  } else {
    toast(t('facadeDetailAutoNothing'), 'warn', 3200);
  }
}

async function autoPlaceDetail4(element = state.facadeElement) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }

  let target = element?.id === 'detail4' ? element : null;
  if (!target) {
    await loadFacadeElements();
    target = (state.facadeElements || []).find((item) => item.id === 'detail4') || null;
  }
  if (!target) {
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  try {
    await ensureFacadeElement(target);
  } catch (error) {
    console.error('Detail 4 geometry failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }

  prepareFacadeTargets();
  const modelCenter = facadeModelBounds().getCenter(new THREE.Vector3());
  const color = facadeElementColor(target);
  const hits = [];

  for (const post of state.facadeDetail4Targets || []) {
    const object = post.object;
    if (!object || !isEffectivelyVisible(object)) continue;
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) continue;
    const size = box.getSize(new THREE.Vector3());
    if (size.y < 1.0) continue;

    const small = Math.min(size.x, size.z);
    const large = Math.max(size.x, size.z);
    const is60x40 = Math.abs(small - 0.04) <= 0.006
      && Math.abs(large - 0.06) <= 0.008;
    const is68x48 = Math.abs(small - 0.048) <= 0.006
      && Math.abs(large - 0.068) <= 0.008;
    if (!is60x40 && !is68x48) continue;

    const center = box.getCenter(new THREE.Vector3());
    const inward = modelCenter.clone().sub(center);
    inward.y = 0;
    const longOnX = size.x >= size.z;
    // Detail 4 covers a 40 mm face, so its normal runs along the 60 mm axis.
    // Auto mounts it on the inside face; manual placement still follows the
    // face the user clicks.
    const normal = longOnX
      ? new THREE.Vector3(1, 0, 0)
      : new THREE.Vector3(0, 0, 1);
    let lateral = longOnX ? inward.x : inward.z;
    if (Math.abs(lateral) < 0.05) {
      const toCamera = camera.position.clone().sub(center);
      lateral = -(longOnX ? toCamera.x : toCamera.z);
    }
    if (lateral < 0) normal.negate();

    hits.push({
      point: center,
      normal,
      element: post,
      kind: 'surface',
      boardBox: box.clone(),
    });
  }

  if (!hits.length) {
    const existing = state.facadeRows
      .some((row) => facadeRowHasVisibleSheet(row) && row.params?.elementId === 'detail4');
    toast(
      existing ? t('facadeDetail4AutoAlready') : t('facadeDetail4AutoNothing'),
      'info',
      3200,
    );
    return;
  }

  let rows = 0;
  recordHistoryAction(t('historyFacade'), () => {
    // Auto is a full recompute: drop existing Detail 4 rows on the chosen
    // faces so rows saved by an older build get the corrected orientation too.
    // Match by bounds as well: duplicates from older builds can sit at another
    // offset, and they must not accumulate past the save limit. Rows on the
    // opposite post face are preserved.
    for (let index = state.facadeRows.length - 1; index >= 0; index -= 1) {
      const row = state.facadeRows[index];
      const matches = hits.some((hit) => facadeDetail4RowMatches(
        row, hit.boardBox, hit.normal,
      ));
      let overlaps = false;
      if (!matches) {
        const rowBox = new THREE.Box3().setFromObject(row.group);
        const axisZ = new THREE.Vector3().fromArray(row.params?.axisZ || []);
        overlaps = !rowBox.isEmpty() && hits.some((hit) => (
          axisZ.dot(hit.normal) > 0.5
          && hit.boardBox.clone().expandByScalar(0.25).intersectsBox(rowBox)
        ));
      }
      if (!matches && !overlaps) continue;
      state.facadeRows.splice(index, 1);
      facadeGroup.remove(row.group);
      disposeFacadeRowGroup(row.group);
    }
    for (const hit of hits) {
      const placed = createFacadeDetail4Row(hit, {
        record: false,
        silent: true,
        refresh: false,
        color,
      });
      if (placed > 0) rows += 1;
    }
    if (rows > 0) refreshFacadeSheets(true);
  });

  if (rows > 0) {
    setFacadeOpen(false);
    toast(t('facadeDetail4AutoPlaced', { n: rows }), 'info', 3500);
  } else {
    toast(t('facadeDetail4AutoAlready'), 'info', 3200);
  }
}

function createFacadeBlendeRow(startHit, endHit) {
  if (!startHit?.point || !endHit?.point) return;

  const normal = startHit.normal?.clone();
  if (!normal) return;
  normal.y = 0;
  if (normal.lengthSq() < 1e-8) return;
  normal.normalize();

  const endNormal = endHit.normal?.clone();
  if (endNormal) {
    endNormal.y = 0;
    if (endNormal.lengthSq() > 1e-8 && Math.abs(endNormal.normalize().dot(normal)) < 0.98) {
      toast(t('facadeBlendeBad'), 'info', 2600);
      return;
    }
  }

  const startPoint = startHit.point.clone();
  startPoint.y = 0;
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, startPoint);
  const endPoint = endHit.point.clone();
  endPoint.y = 0;
  if (Math.abs(plane.distanceToPoint(endPoint)) > 0.12) {
    toast(t('facadeBlendeBad'), 'info', 2600);
    return;
  }
  endPoint.addScaledVector(normal, -plane.distanceToPoint(endPoint));

  const raw = endPoint.clone().sub(startPoint);
  raw.y = 0;
  const length = raw.length();
  if (!(length >= 0.2)) {
    toast(t('facadeBadRow'), 'info', 2600);
    return;
  }

  const axisZ = normal.clone();
  const axisY = new THREE.Vector3(0, 1, 0).addScaledVector(axisZ, -axisZ.y);
  if (axisY.lengthSq() < 1e-6) axisY.set(0, 1, 0);
  axisY.normalize();
  const axisX = new THREE.Vector3().crossVectors(axisY, axisZ).normalize();
  const originPoint = axisX.dot(raw) >= 0 ? startPoint : endPoint;

  const boardBox = startHit.boardBox
    ? startHit.boardBox.clone()
    : new THREE.Box3().setFromObject(startHit.element.object);
  if (boardBox.isEmpty()) return;

  const strip = Boolean(state.facadeElement?.strip);
  const initialOffset = Number.isFinite(Number(state.facadeElement?.offset))
    ? Number(state.facadeElement.offset)
    : 0;
  const info = state.facadeGeometries?.[state.facadeElement?.id] || null;
  const width = info?.base?.width || state.facadeElement?.width || 1.1293;
  const height = info?.base?.height || state.facadeElement?.height || 1;
  const rowHeight = strip ? height : boardBox.max.y - boardBox.min.y;
  const bottomY = boardBox.min.y + initialOffset;
  if (!(rowHeight >= 0.05)) return;

  const effectiveWidth = state.facadeElement?.effectiveWidth || width;
  const count = Math.max(1, Math.min(200, Math.ceil((length - width) / Math.max(effectiveWidth, 1e-6)) + 1));

  const params = {
    kind: 'blende',
    elementId: state.facadeElement?.id || 'bsh4',
    origin: new THREE.Vector3(originPoint.x, bottomY, originPoint.z).toArray(),
    axisX: axisX.toArray(),
    axisY: axisY.toArray(),
    axisZ: axisZ.toArray(),
    width,
    height,
    rowHeight,
    effectiveWidth,
    count,
    length,
    bottomY,
    offset: initialOffset,
    color: facadeElementColor(state.facadeElement),
  };
  if (strip) params.strip = true;

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeBlende(params);
    if (group) {
      placed = group.children.length;
      state.facadeRows.push({ group, params });
      state.facadeBaseHandleRow = null;
      state.facadeBlendeHandleRow = strip ? null : state.facadeRows.length - 1;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    toast(t('facadeBlendePlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

function createFacadeBase(best) {
  const normal = best.normal.clone();
  if (normal.lengthSq() < 1e-8) return;
  normal.normalize();

  const startPoint = best.first.clone();
  const secondPoint = best.second.clone();
  const raw = best.raw.clone();
  const length = best.length;
  if (!(length >= 0.1)) return;

  const axisZ = normal.clone();
  const axisY = new THREE.Vector3(0, 1, 0).addScaledVector(axisZ, -axisZ.y);
  if (axisY.lengthSq() < 1e-6) axisY.set(0, 1, 0);
  axisY.normalize();
  const axisX = new THREE.Vector3().crossVectors(axisY, axisZ).normalize();
  const originPoint = axisX.dot(raw) >= 0 ? startPoint : secondPoint;

  const concreteY = findFacadeConcreteY(startPoint);
  const bottomProfile = buildFacadeBottomProfile(originPoint, axisX, length, 0);
  const seatOffset = Number.isFinite(Number(state.facadeElement?.seatOffset))
    ? Number(state.facadeElement.seatOffset)
    : 0;
  const curbBottomY = bottomProfile?.length
    ? Math.min(...bottomProfile.map((point) => point.y))
    : concreteY;
  const bottomY = curbBottomY + seatOffset;

  const params = {
    kind: 'base',
    elementId: state.facadeElement?.id || 'sockelprofil-giebelwand-standard',
    origin: new THREE.Vector3(originPoint.x, bottomY, originPoint.z).toArray(),
    axisX: axisX.toArray(),
    axisY: axisY.toArray(),
    axisZ: axisZ.toArray(),
    width: state.facadeElement?.width || state.facadeBase?.width || 4.5,
    height: state.facadeElement?.height || state.facadeBase?.height || 0.135,
    effectiveWidth: state.facadeElement?.effectiveWidth || 4.29,
    overlap: state.facadeElement?.overlap || 0.21,
    seatOffset,
    length,
    curbBottomY,
    bottomY,
    offset: 0,
    color: facadeElementColor(state.facadeElement),
  };
  if (bottomProfile?.length) params.bottomProfile = bottomProfile;

  let placed = 0;
  recordHistoryAction(t('historyFacade'), () => {
    const group = buildFacadeBase(params);
    if (group) {
      placed = group.children.length;
      state.facadeRows.push({ group, params });
      state.facadeBaseHandleRow = state.facadeRows.length - 1;
      state.facadeBlendeHandleRow = null;
      refreshFacadeSheets(true);
    }
  });

  if (placed > 0) {
    toast(t('facadeBasePlaced', { n: placed }), 'info', 2600);
  } else {
    toast(t('facadeBadRow'), 'warn', 2600);
  }
  resetFacadeRoofPlacement();
}

function updateFacadeCursor(clientX, clientY) {
  if (!state.facadeMode) {
    hideRulerCursor();
    return;
  }

  if (state.facadeCutMode) {
    updateFacadeWallCutCursor(clientX, clientY);
    return;
  }

  if (state.facadeTopCapManualMode) {
    const hit = pickFacadeCapPoint(clientX, clientY);
    if (!hit) {
      hideRulerCursor();
      updateFacadeManualTopCapPointer(clientX, clientY, null);
      return;
    }
    highlightHitFace(hit.hit);
    positionRulerCursor(hit.point);
    rulerCursor.material = hit.kind === 'vertex'
      ? rulerVertexCursorMaterial
      : hit.kind === 'edge'
        ? rulerEdgeCursorMaterial
        : rulerSurfaceCursorMaterial;
    rulerCursor.visible = true;
    updateFacadeManualTopCapPointer(clientX, clientY, hit);
    return;
  }

  if (state.facadeSheetTrimMode) {
    const sheet = pickFacadeSheetAt(
      clientX,
      clientY,
      facadeSheetTrimAccept(),
      { ignoreModelOcclusion: true },
    );
    // Only the row outline previews the target; no point cursor.
    hideRulerCursor();
    if (!sheet) {
      refreshFacadeSelectionOutline();
      return;
    }
    buildFacadeRowOutline(sheet.row);
    return;
  }

  if (state.facadeGatesMode) {
    const hit = pickFacadeGateWoodPoint(clientX, clientY);
    if (!hit) {
      hideRulerCursor();
      clearFacadeGatePreview();
      return;
    }
    highlightHitFace(hit.hit);
    positionRulerCursor(hit.point);
    rulerCursor.material = rulerSurfaceCursorMaterial;
    rulerCursor.visible = true;
    if (state.facadeGateFirst) updateFacadeGatePreview(state.facadeGateFirst, hit);
    else clearFacadeGatePreview();
    return;
  }

  if (state.facadeOuterCornerMode) {
    clearHoverHighlight();
    hideRulerCursor();
    const sheet = pickFacadeSheetAt(
      clientX,
      clientY,
      facadeCornerSheetAccept(),
      { ignoreModelOcclusion: true },
    );
    updateFacadeCornerSheetHighlight(sheet);
    return;
  }

  if (state.facadeRoofManualMode) {
    const hit = pickFacadeManualRoofPoint(clientX, clientY);
    if (!hit) {
      hideRulerCursor();
      updateFacadeManualRoofPointer(clientX, clientY, null);
      return;
    }
    highlightHitFace(hit.hit);
    positionRulerCursor(hit.point);
    rulerCursor.material = hit.kind === 'vertex'
      ? rulerVertexCursorMaterial
      : hit.kind === 'edge'
        ? rulerEdgeCursorMaterial
        : rulerSurfaceCursorMaterial;
    rulerCursor.visible = true;
    updateFacadeManualRoofPointer(clientX, clientY, hit);
    return;
  }

  const hit = state.facadeWallManualMode
    ? pickFacadeManualWallPoint(clientX, clientY)
    : state.facadeRoofMode
      ? pickFacadeRoofPoint(clientX, clientY)
      : state.facadeBaseMode
        ? pickFacadeBasePoint(clientX, clientY)
        : state.facadeDetailFrameMode
          ? pickFacadeDetailFramePoint(clientX, clientY)
          : state.facadeDetailSpanMode
            ? pickFacadeDetailSpanPoint(clientX, clientY)
            : state.facadeDetailRunMode
              ? pickFacadeDetailSpanPoint(clientX, clientY)
              : state.facadeDetail4Mode
                ? pickFacadeDetail4Point(clientX, clientY)
                : state.facadeBlendeMode
                  ? pickFacadeBlendePoint(clientX, clientY)
                : state.facadeCapMode
                  ? pickFacadeCapPoint(clientX, clientY)
                  : state.facadeUnderMode
                    ? pickFacadeUnderPoint(clientX, clientY)
                    : pickFacadePoint(clientX, clientY);
  if (!hit) {
    hideRulerCursor();
    if (state.facadeWallManualMode) {
      updateFacadeManualWallPointer(clientX, clientY, null);
    }
    return;
  }

  highlightHitFace(hit.hit || hit);
  positionRulerCursor(hit.point);
  rulerCursor.material = hit.kind === 'vertex'
    ? rulerVertexCursorMaterial
    : hit.kind === 'edge'
      ? rulerEdgeCursorMaterial
      : rulerSurfaceCursorMaterial;
  rulerCursor.visible = true;
  if (state.facadeWallManualMode) {
    updateFacadeManualWallPointer(clientX, clientY, hit);
  }
}

function setFacadeOpen(open) {
  if (open && state.viewOnly) return;
  if (state.facadeOpen === open) return;
  state.facadeOpen = open;
  document.body.classList.toggle('facade-open', open);
  dom.facadeOverlay.setAttribute('aria-hidden', String(!open));

  if (open) {
    setLangMenuOpen(false);
    requestAnimationFrame(() => dom.btnFacadeClose.focus({ preventScroll: true }));
  } else if (dom.facadeOverlay.contains(document.activeElement)) {
    dom.btnFacade.focus({ preventScroll: true });
  }
}

async function loadFacadeElements() {
  if (state.facadeElements.length) return;

  try {
    const response = await fetch('library/elements/elements.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Facade manifest is unavailable');
    const data = await response.json();
    state.facadeElements = Array.isArray(data.elements) && data.elements.length
      ? data.elements
      : [facadeDefaultElement];
  } catch (error) {
    console.warn('Facade manifest is unavailable; using the default element.', error);
    state.facadeElements = [facadeDefaultElement];
  }

  renderFacadeElements();
}

const facadePreviewCache = new Map();
const facadePreviewPending = new Map();
let facadePreviewQueue = Promise.resolve();

function showFacadePreviewImage(host, url) {
  host.replaceChildren();
  const image = new Image();
  image.alt = '';
  image.decoding = 'async';
  image.src = url;
  host.append(image);
}

function facadePreviewFallbackSvg() {
  return `
    <svg viewBox="0 0 120 70" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="facadePreviewMetal" x1="0" y1="0" x2="0" y2="1">
          <stop stop-color="#dfe9f4"/>
          <stop offset="1" stop-color="#8498ab"/>
        </linearGradient>
      </defs>
      <path d="M8 45 14 36h10l6 9h8l6-9h10l6 9h8l6-9h10l6 9h12v7H8Z" fill="url(#facadePreviewMetal)" opacity=".86"/>
      <path d="M8 45 14 36h10l6 9h8l6-9h10l6 9h8l6-9h10l6 9h12" stroke="#d3e7ff" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M8 52h96" stroke="#52677b" stroke-width="1" opacity=".55"/>
    </svg>`;
}

function showFacadePreviewFallback(host) {
  host.innerHTML = `<span class="facade-preview-fallback">${facadePreviewFallbackSvg()}</span>`;
}

async function renderFacadePreview(element) {
  if (!element?.obj) throw new Error('Facade element has no preview source');

  const response = await fetch(element.obj, { cache: 'force-cache' });
  if (!response.ok) throw new Error(`Facade preview is unavailable: ${response.status}`);

  const object = new OBJLoader().parse(await response.text());
  let source = null;
  object.traverse((child) => {
    if (!source && child.isMesh && child.geometry) source = child;
  });
  if (!source) throw new Error('Facade element has no mesh');

  source.updateMatrixWorld(true);
  const geometry = source.geometry.clone();
  geometry.applyMatrix4(source.matrixWorld);
  if (Number.isFinite(Number(element.rotateY)) && Number(element.rotateY) !== 0) {
    geometry.rotateY(THREE.MathUtils.degToRad(Number(element.rotateY)));
  }
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box || box.isEmpty()) throw new Error('Facade element has no bounds');

  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  geometry.translate(-center.x, -center.y, -center.z);

  const stripHeight = 0.2;
  const heightScale = stripHeight / Math.max(size.y, 1e-5);
  const depthScale = THREE.MathUtils.clamp(0.1 / Math.max(size.z, 1e-5), 1.2, 3.6);
  geometry.scale(1, heightScale, depthScale);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  let edges = null;
  let edgeMaterial = null;
  let material = null;
  let envMap = null;
  let pmrem = null;
  let room = null;
  let url = null;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'low-power',
  });

  try {
    renderer.setPixelRatio(1);
    renderer.setSize(720, 405, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);

    const previewScene = new THREE.Scene();
    room = new RoomEnvironment();
    pmrem = new THREE.PMREMGenerator(renderer);
    envMap = pmrem.fromScene(room, 0.04).texture;
    previewScene.environment = envMap;
    previewScene.environmentIntensity = 0.8;

    const camera = new THREE.OrthographicCamera(-0.33, 0.33, 0.185625, -0.185625, 0.01, 20);
    camera.position.set(0.08, 2.4, 0.42);
    camera.lookAt(0, 0, 0);

    previewScene.add(new THREE.HemisphereLight(0xdcecff, 0x10151b, 0.35));

    const keyLight = new THREE.DirectionalLight(0xfff2df, 3.4);
    keyLight.position.set(-1.8, 4.2, 2.6);
    previewScene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x76b6ff, 1.6);
    rimLight.position.set(2.6, 1.4, -2.2);
    previewScene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xffffff, 0.2);
    fillLight.position.set(0, 3, 2);
    previewScene.add(fillLight);

    material = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#8195a8'),
      metalness: FACADE_METAL_METALNESS,
      roughness: facadeMetalRoughness(element),
      envMapIntensity: FACADE_METAL_ENV_INTENSITY,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    previewScene.add(new THREE.Mesh(geometry, material));

    edges = new THREE.EdgesGeometry(geometry, 30);
    edgeMaterial = new THREE.LineBasicMaterial({
      color: 0x9fe8ff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    previewScene.add(new THREE.LineSegments(edges, edgeMaterial));

    renderer.render(previewScene, camera);
    url = renderer.domElement.toDataURL('image/png');
  } finally {
    edges?.dispose();
    edgeMaterial?.dispose();
    material?.dispose();
    envMap?.dispose();
    pmrem?.dispose();
    room?.dispose?.();
    geometry.dispose();
    renderer.dispose();
    try { renderer.forceContextLoss?.(); } catch {}
  }

  if (!url) throw new Error('Facade preview render failed');
  return url;
}

function requestFacadePreview(element, host) {
  const key = `${element?.obj || element?.id || element?.name}:${facadeMetalRoughness(element)}`;
  if (!key) {
    showFacadePreviewFallback(host);
    return;
  }

  const cached = facadePreviewCache.get(key);
  if (cached) {
    showFacadePreviewImage(host, cached);
    return;
  }

  let promise = facadePreviewPending.get(key);
  if (!promise) {
    promise = facadePreviewQueue.then(() => renderFacadePreview(element));
    facadePreviewQueue = promise.catch(() => {});
    facadePreviewPending.set(key, promise);
  }

  promise
    .then((url) => {
      facadePreviewCache.set(key, url);
      facadePreviewPending.delete(key);
      if (host.isConnected) showFacadePreviewImage(host, url);
    })
    .catch((error) => {
      console.warn('Facade preview failed', error);
      facadePreviewPending.delete(key);
      if (host.isConnected) showFacadePreviewFallback(host);
    });
}

function renderFacadeElements() {
  dom.facadeGrid.replaceChildren();

  for (const element of state.facadeElements) {
    if (element.hidden === true) continue;
    const card = document.createElement('div');
    card.className = 'facade-card';
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-label', element.name);

    const preview = document.createElement('span');
    preview.className = 'facade-card-preview';
    preview.setAttribute('aria-hidden', 'true');
    const previewLoading = document.createElement('span');
    previewLoading.className = 'facade-preview-loading';
    preview.append(previewLoading);

    const name = document.createElement('span');
    name.className = 'facade-card-name';
    const nameText = document.createElement('span');
    nameText.className = 'facade-card-name-text';
    nameText.textContent = element.name;
    name.append(nameText);

    const meta = document.createElement('span');
    meta.className = 'facade-card-meta';
    meta.textContent = t('facadeElementMeta', {
      width: Math.round((element.width || 1.0839) * 1000),
      height: Math.round((element.height || 1) * 1000),
      effective: Math.round((element.effectiveWidth || 1) * 1000),
    });

    if (element.placement === 'detail' && element.detailMode !== 'gates') {
      const isSide4 = element.detailMode === 'side4';
      const isTorblech = element.detailMode === 'torblechkappe';
      const isTorblende = element.detailMode === 'torblende-senkrecht';
      const isOuterCorner = element.detailMode === 'outer-corner';
      const autoTitle = isOuterCorner
        ? t('facadeCornerAutoTitle')
        : (isTorblende
          ? t('facadeTorblendeAutoTitle')
          : (isTorblech
            ? t('facadeTorblechAutoTitle')
            : (isSide4 ? t('facadeDetail4AutoTitle') : t('facadeDetailAutoTitle'))));
      const auto = document.createElement('button');
      auto.type = 'button';
      auto.className = 'facade-auto-btn';
      auto.textContent = t('facadeDetailAutoButton');
      auto.title = autoTitle;
      auto.setAttribute('aria-label', `${autoTitle}: ${element.name}`);
      auto.addEventListener('click', (event) => {
        event.stopPropagation();
        if (isOuterCorner) {
          void autoPlaceOuterCorner(element);
          return;
        }
        if (isTorblende) {
          void autoPlaceTorblende(element);
          return;
        }
        if (isTorblech) {
          void autoPlaceTorblechkappe(element);
          return;
        }
        void (isSide4 ? autoPlaceDetail4(element) : autoPlaceDetail1(element));
      });
      auto.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
      });
      name.append(auto);
    }

    if (element.id === 'wandtrapezblech' || element.id === 'bsh4') {
      const manual = document.createElement('button');
      manual.type = 'button';
      manual.className = 'facade-manual-wall-btn';
      manual.textContent = t('facadeWallManualButton');
      manual.title = t('facadeWallManualTitle');
      manual.setAttribute('aria-label', `${t('facadeWallManualTitle')}: ${element.name}`);
      manual.addEventListener('click', (event) => {
        event.stopPropagation();
        void startFacadeManualWallMode(element);
      });
      manual.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
      });
      card.append(manual);
    }

    if (element.placement === 'cap' && element.capManualPoints === true) {
      const manual = document.createElement('button');
      manual.type = 'button';
      manual.className = 'facade-manual-wall-btn';
      manual.textContent = t('facadeWallManualButton');
      manual.title = t('facadeTopCapManualTitle');
      manual.setAttribute('aria-label', `${t('facadeTopCapManualTitle')}: ${element.name}`);
      manual.addEventListener('click', (event) => {
        event.stopPropagation();
        void startFacadeManualTopCapMode(element);
      });
      manual.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
      });
      card.append(manual);
    }

    if (element.placement === 'roof') {
      const manual = document.createElement('button');
      manual.type = 'button';
      manual.className = 'facade-manual-wall-btn';
      manual.textContent = t('facadeRoofManualButton');
      manual.title = t('facadeRoofManualTitle');
      manual.setAttribute('aria-label', `${t('facadeRoofManualTitle')}: ${element.name}`);
      manual.addEventListener('click', (event) => {
        event.stopPropagation();
        void startFacadeManualRoofMode(element);
      });
      manual.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
      });
      card.append(manual);
    }

    const color = facadeElementColor(element);
    const colorButton = document.createElement('button');
    colorButton.type = 'button';
    colorButton.className = 'facade-card-color';
    colorButton.dataset.elementId = element.id;
    colorButton.dataset.color = color;
    colorButton.title = `${t('facadeColorTitle')}: ${element.name} · ${facadeColorLabel(color)}`;
    colorButton.setAttribute('aria-label', colorButton.title);
    const colorDot = document.createElement('span');
    colorDot.className = 'facade-card-color-dot';
    colorDot.style.background = color;
    colorButton.append(colorDot);
    colorButton.addEventListener('click', (event) => {
      event.stopPropagation();
      setFacadeColorOpen(true, null, element.id);
    });
    colorButton.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
    });

    card.append(preview, name, meta, colorButton);
    if (Array.isArray(element.materials) && element.materials.length) {
      const gateSwatches = document.createElement('div');
      gateSwatches.className = 'facade-card-gate-swatches';
      const gateColors = facadeGateElementColors(element.id);
      for (const material of element.materials) {
        const materialId = material.id || material.name;
        const color = gateColors[materialId] || material.color || '#c7d0da';
        const swatch = document.createElement('button');
        swatch.type = 'button';
        swatch.className = 'facade-gate-swatch';
        swatch.dataset.elementId = element.id;
        swatch.dataset.materialId = materialId;
        swatch.dataset.color = color;
        swatch.title = `${t('facadeGateMaterialTitle')}: ${material.name || materialId} · ${facadeColorLabel(color)}`;
        swatch.setAttribute('aria-label', swatch.title);
        const swatchDot = document.createElement('span');
        swatchDot.className = 'facade-gate-swatch-dot';
        swatchDot.style.background = color;
        swatch.append(swatchDot);
        swatch.addEventListener('click', (event) => {
          event.stopPropagation();
          setFacadeColorOpen(true, null, null, null, {
            elementId: element.id,
            materialId,
          });
        });
        swatch.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
        });
        gateSwatches.append(swatch);
      }
      card.append(gateSwatches);
    }
    card.addEventListener('click', () => selectFacadeElement(element));
    card.addEventListener('keydown', (event) => {
      if (event.target !== card) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectFacadeElement(element);
      }
    });

    dom.facadeGrid.append(card);
    requestFacadePreview(element, preview);
  }
}

function refreshFacadeElementColorButtons() {
  if (!dom.facadeGrid) return;
  dom.facadeGrid.querySelectorAll('.facade-card-color').forEach((button) => {
    const element = (state.facadeElements || [])
      .find((item) => item.id === button.dataset.elementId);
    if (!element) return;
    const color = facadeElementColor(element);
    button.dataset.color = color;
    button.title = `${t('facadeColorTitle')}: ${element.name} · ${facadeColorLabel(color)}`;
    button.setAttribute('aria-label', button.title);
    const dot = button.querySelector('.facade-card-color-dot');
    if (dot) dot.style.background = color;
  });
  refreshFacadeGateSwatches();
}

function refreshFacadeGateSwatches() {
  if (!dom.facadeGrid) return;
  dom.facadeGrid.querySelectorAll('.facade-gate-swatch').forEach((button) => {
    const elementId = button.dataset.elementId || 'gates';
    const materialId = button.dataset.materialId;
    const colors = facadeGateElementColors(elementId);
    const color = colors[materialId] || '#c7d0da';
    button.dataset.color = color;
    button.title = `${t('facadeGateMaterialTitle')}: ${materialId} · ${facadeColorLabel(color)}`;
    button.setAttribute('aria-label', button.title);
    const dot = button.querySelector('.facade-gate-swatch-dot');
    if (dot) dot.style.background = color;
  });
}

function selectFacadeElement(element) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }
  if (state.facadeChangeAdjust) commitFacadeChangeAdjust();
  state.facadeElement = element;

  if (element.placement === 'roof') {
    closeFacadeOffset();
    setFacadeOpen(false);
    state.facadeRoofMode = true;
    void enterFacadeMode();
    return;
  }

  if (element.placement === 'base') {
    closeFacadeOffset();
    setFacadeOpen(false);
    state.facadeRoofMode = false;
    state.facadeBaseMode = true;
    state.facadeBlendeMode = false;
    void enterFacadeMode();
    return;
  }

  if (element.placement === 'blende') {
    closeFacadeOffset();
    setFacadeOpen(false);
    state.facadeRoofMode = false;
    state.facadeBaseMode = false;
    state.facadeCapMode = false;
    state.facadeBlendeMode = true;
    void enterFacadeMode();
    return;
  }

  if (element.placement === 'cap') {
    closeFacadeOffset();
    setFacadeOpen(false);
    state.facadeRoofMode = false;
    state.facadeBaseMode = false;
    state.facadeBlendeMode = false;
    state.facadeCapMode = true;
    state.facadeUnderMode = false;
    void enterFacadeMode();
    return;
  }

  if (element.placement === 'under') {
    closeFacadeOffset();
    setFacadeOpen(false);
    state.facadeRoofMode = false;
    state.facadeBaseMode = false;
    state.facadeBlendeMode = false;
    state.facadeCapMode = false;
    state.facadeUnderMode = true;
    void enterFacadeMode();
    return;
  }

  if (element.placement === 'sheet') {
    closeFacadeOffset();
    setFacadeOpen(false);
    state.facadeRoofMode = false;
    state.facadeBaseMode = false;
    state.facadeBlendeMode = false;
    state.facadeCapMode = false;
    state.facadeUnderMode = false;
    void enterFacadeMode();
    return;
  }

  if (element.placement === 'detail') {
    closeFacadeOffset();
    setFacadeOpen(false);
    state.facadeRoofMode = false;
    state.facadeBaseMode = false;
    state.facadeBlendeMode = false;
    state.facadeCapMode = false;
    state.facadeUnderMode = false;
    // enterFacadeMode loads the element geometry first and only then enables
    // the mode, so a fast first click cannot use the previous element.
    state.facadeDetailFrameMode = false;
    state.facadeDetailSpanMode = false;
    state.facadeDetailRunMode = false;
    state.facadeDetail4Mode = false;
    state.facadeTorblechMode = false;
    state.facadeTorblendeMode = false;
    state.facadeOuterCornerMode = false;
    state.facadeCornerStart = null;
    state.facadeGatesMode = false;
    state.facadeGateFirst = null;
    clearFacadeGatePreview();
    void enterFacadeMode();
    return;
  }

  state.facadeRoofMode = false;
  state.facadeBaseMode = false;
  state.facadeBlendeMode = false;
  state.facadeCapMode = false;
  state.facadeUnderMode = false;
  openFacadeOffset();
}

function openFacadeOffset() {
  let saved = 70;
  try {
    const stored = localStorage.getItem('daeFacadeOffset');
    if (stored !== null && stored !== '') {
      const value = Number(stored);
      if (Number.isFinite(value) && value >= 0 && value <= 2000) saved = value;
    }
  } catch {}
  dom.facadeOffsetInput.value = String(Math.round(saved));
  dom.facadeOffsetOverlay.hidden = false;
  requestAnimationFrame(() => dom.facadeOffsetInput.select());
}

function closeFacadeOffset() {
  dom.facadeOffsetOverlay.hidden = true;
}

function applyFacadeOffset() {
  const mm = Number(dom.facadeOffsetInput.value);
  if (!Number.isFinite(mm) || mm < 0 || mm > 2000) return;

  state.facadeOffset = mm / 1000;
  try { localStorage.setItem('daeFacadeOffset', String(mm)); } catch {}
  closeFacadeOffset();
  setFacadeOpen(false);
  enterFacadeMode();
}

async function openFacadeLibrary() {
  if (state.viewOnly) return;
  if (state.facadeMode) exitFacadeMode();
  setLibraryOpen(false);
  try {
    await loadFacadeElements();
    await ensureFacadeElement();
  } catch (error) {
    console.error('Facade library failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }
  setFacadeOpen(true);
}

function registerFacadeEvents() {
  syncFacadeRoughnessControl();
  dom.facadeRoughness?.addEventListener('input', () => {
    applyFacadeRoughness(dom.facadeRoughness.value);
  });
  dom.btnFacade.addEventListener('click', () => {
    if (state.facadeOpen) setFacadeOpen(false);
    else openFacadeLibrary();
  });
  dom.btnFacadeClose.addEventListener('click', () => setFacadeOpen(false));
  dom.facadeOverlay.addEventListener('click', (event) => {
    if (event.target === dom.facadeOverlay) setFacadeOpen(false);
  });

  dom.facadeOffsetForm.addEventListener('submit', (event) => {
    event.preventDefault();
    applyFacadeOffset();
  });
  dom.facadeOffsetCancel.addEventListener('click', closeFacadeOffset);
  dom.facadeOffsetOverlay.addEventListener('click', (event) => {
    if (event.target === dom.facadeOffsetOverlay) closeFacadeOffset();
  });

  dom.btnFacadeSheets.addEventListener('click', () => {
    setFacadePanelOpen(!state.facadePanelOpen);
  });
  dom.btnFacadeCapFlip?.addEventListener('click', () => {
    state.facadeCapFlip = !state.facadeCapFlip;
    updateFacadeHud();
  });
  dom.btnCloseFacadeElements.addEventListener('click', () => setFacadePanelOpen(false));
  dom.btnCollapseAllFacadeGroups.addEventListener('click', collapseAllFacadeGroups);
  dom.btnShowAllFacadeElements.addEventListener('click', showAllFacadeElements);
  dom.btnFacadePanelChip.addEventListener('click', () => setFacadePanelOpen(true));

  for (const [button, mode] of [
    [dom.btnFacadeModeMove, 'move'],
    [dom.btnFacadeModeResize, 'resize'],
    [dom.btnFacadeModeRotate, 'rotate'],
    [dom.btnFacadeModeCut, 'cut'],
  ]) {
    button?.addEventListener('click', (event) => {
      event.stopPropagation();
      setFacadeEditMode(mode);
    });
  }
  dom.btnFacadeModeOpeningCut?.addEventListener('click', (event) => {
    event.stopPropagation();
    startFacadeOpeningCut(state.facadeEditRow);
  });
  dom.btnFacadeModeTwoPlaneCut?.addEventListener('click', (event) => {
    event.stopPropagation();
    startFacadeTwoPlaneCut(state.facadeEditRow);
  });

  dom.btnFacadeColorClose.addEventListener('click', () => setFacadeColorOpen(false));
  dom.facadeColorOverlay.addEventListener('click', (event) => {
    if (event.target === dom.facadeColorOverlay) setFacadeColorOpen(false);
  });
  dom.btnFacadeCustomApply.addEventListener('click', () => applyFacadeColor(dom.facadeCustomColor.value));
  dom.facadeColorSearch?.addEventListener('input', () => {
    facadeColorQuery = dom.facadeColorSearch.value || '';
    renderFacadeColorOptions();
  });

  dom.facadeBaseAdjustDelta.addEventListener('input', () => {
    applyFacadeChangeAdjustDelta(dom.facadeBaseAdjustDelta.value);
  });
  dom.facadeBaseAdjustDelta.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      commitFacadeChangeAdjust();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancelFacadeChangeAdjust();
    }
  });
  dom.btnFacadeBaseAdjustClose.addEventListener('click', commitFacadeChangeAdjust);
  dom.btnFacadeHeightApply.addEventListener('click', confirmFacadeManualWall);
  dom.facadeHeightInput.addEventListener('input', () => {
    const millimetres = Number(dom.facadeHeightInput.value);
    if (Number.isFinite(millimetres)) {
      setFacadeManualWallHeight(millimetres / 1000, false);
    }
  });
  dom.facadeHeightInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      confirmFacadeManualWall();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancelFacadeManualWall();
    }
  });
  window.addEventListener('pointerdown', (event) => {
    if (!state.facadeChangeAdjust) return;
    if (dom.facadeBaseAdjust.contains(event.target)) return;
    commitFacadeChangeAdjust();
  }, true);

  dom.facadeContextMenu?.querySelectorAll('[data-facade-action]').forEach((button) => {
    button.addEventListener('click', () => runFacadeContextAction(button.dataset.facadeAction));
  });
  let facadeRightPress = null;
  dom.canvas.addEventListener('pointerdown', (event) => {
    if (event.button === 2) facadeRightPress = { x: event.clientX, y: event.clientY };
  }, true);
  dom.canvas.addEventListener('contextmenu', (event) => {
    // RMB pans the scene; a menu must only follow a right click, not a drag.
    const press = facadeRightPress;
    facadeRightPress = null;
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) {
      closeFacadeContextMenu();
      return;
    }
    if (state.walkMode) return;
    if (handleFacadeContextMenuAt(event.clientX, event.clientY)) event.preventDefault();
  });
  dom.facadeGroups?.addEventListener('contextmenu', (event) => {
    const target = event.target.closest?.('[data-row-index]');
    const rowIndex = Number(target?.dataset?.rowIndex);
    if (!Number.isInteger(rowIndex)) return;
    if (!openFacadeContextMenu(event.clientX, event.clientY, rowIndex)) return;
    event.preventDefault();
  });
  window.addEventListener('pointerdown', (event) => {
    if (dom.facadeContextMenu?.hidden !== false) return;
    if (event.target.closest?.('#facadeContextMenu')) return;
    closeFacadeContextMenu();
  }, true);
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (dom.facadeContextMenu?.hidden !== false) return;
    event.preventDefault();
    event.stopPropagation();
    closeFacadeContextMenu();
  }, true);
  window.addEventListener('resize', closeFacadeContextMenu);
  window.addEventListener('blur', closeFacadeContextMenu);
}



