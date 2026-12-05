function buildFacadeSheetOutline(sheet) {
  clearFacadeSheetOutline();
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

function selectFacadeSheet(sheet) {
  if (!sheet || !sheet.mesh?.parent) return;

  if (state.facadeMode) {
    state.facadeStage = 'first';
    state.facadeStart = null;
    clearFacadeMarker();
    updateFacadeHud();
  }

  state.facadeSelected = sheet;
  if (Number.isInteger(sheet.rowIndex)) state.facadeExpandedRows.add(sheet.rowIndex);
  clearSelection();
  buildFacadeSheetOutline(sheet);
  renderFacadeSheetPanel(false);
  setFacadePanelOpen(true);

  requestAnimationFrame(() => {
    dom.facadeGroups
      .querySelector('.facade-sheet-item.is-selected')
      ?.scrollIntoView({ block: 'nearest' });
  });
}

const FACADE_COLORS = [
  { id: 'ral9006', label: 'RAL 9006', color: '#c7d0da' },
  { id: 'ral7016', label: 'RAL 7016', color: '#383e42' },
  { id: 'ral7001', label: 'RAL 7001', color: '#8a8f8a' },
  { id: 'ral9005', label: 'RAL 9005', color: '#0a0a0a' },
  { id: 'epoxy', labelKey: 'facadeColorEpoxy', color: '#4a5158' },
  { id: 'ral7026', label: 'RAL 7026', color: '#374447' },
  { id: 'white', labelKey: 'facadeColorWhite', color: '#ffffff' },
];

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
  return Number.isInteger(state.facadeColorTarget)
    ? facadeRowColor(state.facadeColorTarget)
    : state.facadeColor;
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
  dom.facadeColorGrid.replaceChildren();

  for (const option of FACADE_COLORS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'facade-color-swatch';
    button.dataset.color = option.color;

    const dot = document.createElement('span');
    dot.className = 'facade-color-swatch-dot';
    dot.style.background = option.color;

    const label = document.createElement('span');
    label.textContent = option.labelKey ? t(option.labelKey) : option.label;

    button.append(dot, label);
    button.addEventListener('click', () => applyFacadeColor(option.color));
    dom.facadeColorGrid.append(button);
  }

  markFacadeColorOptions();
}

function setFacadeColorOpen(open, rowIndex = null) {
  state.facadeColorOpen = Boolean(open);
  state.facadeColorTarget = state.facadeColorOpen && Number.isInteger(rowIndex)
    ? rowIndex
    : null;
  dom.facadeColorOverlay.hidden = !state.facadeColorOpen;
  dom.facadeColorOverlay.setAttribute('aria-hidden', String(!state.facadeColorOpen));
  if (state.facadeColorOpen) {
    renderFacadeColorOptions();
    dom.facadeCustomColor.value = activeFacadeColor();
  }
}

function applyFacadeColor(color) {
  if (!/^#[0-9a-f]{6}$/i.test(color || '')) return;

  const value = color.toLowerCase();
  const rowIndex = state.facadeColorTarget;
  if (Number.isInteger(rowIndex) && state.facadeRows[rowIndex]) {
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

  const mm = Math.round(THREE.MathUtils.clamp(raw, 0, 2000));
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

  state.facadeRows[rowIndex] = { ...row, params: nextParams };
  const panelScroll = dom.facadeGroups.scrollTop;
  rebuildFacadeRows(state.facadeRows.map((item) => item.params));
  requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
  updateFacadeHud();
}

function clearFacadeSelection() {
  if (!state.facadeSelected && !facadeSelectionGroup.children.length) return;
  state.facadeSelected = null;
  clearFacadeSheetOutline();
  renderFacadeSheetPanel(false);
}

function pickFacadeSheetAt(clientX, clientY) {
  if (!state.facadeRows.length) return null;

  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const pickAt = (x, y) => {
    const pointer = new THREE.Vector2(x, y);
    facadeRaycaster.setFromCamera(pointer, camera);
    const hits = facadeRaycaster.intersectObject(facadeGroup, true);

    for (const hit of hits) {
      let node = hit.object;
      while (node) {
        const sheet = node.userData?.facadeSheet;
        if (sheet) return sheet;
        node = node.parent;
      }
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

function clearFacadeRows() {
  for (const row of state.facadeRows) {
    row.group.removeFromParent();
    row.group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.userData?.ownsFacadeMaterial) object.material?.dispose?.();
    });
    row.group.userData.rowMaterial?.dispose?.();
  }
  state.facadeRows = [];
  state.facadeSelected = null;
  state.facadeSheets = [];
  state.facadeExpandedRows = new Set();
  clearFacadeSheetOutline();
  renderFacadeSheetPanel(false);
  setFacadePanelOpen(false);
}

function buildFacadeRow(params) {
  const base = state.facadeGeometry;
  if (!base) return null;

  const origin = new THREE.Vector3().fromArray(params.origin);
  const axisX = new THREE.Vector3().fromArray(params.axisX);
  const axisY = new THREE.Vector3().fromArray(params.axisY);
  const axisZ = new THREE.Vector3().fromArray(params.axisZ);
  const bounds = facadeModelBounds();
  const cutBottomY = Number.isFinite(state.groundY) ? state.groundY : bounds.min.y;
  const baseWidth = state.facadeBase.width;
  const baseHeight = state.facadeBase.height;
  const basis = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);
  const group = new THREE.Group();
  group.name = 'Facade row';

  const rowLength = Number.isFinite(params.length)
    ? params.length
    : (params.count - 1) * params.effectiveWidth + params.width;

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

  if (cutProfile?.length) {
    const purlinBottomProfile = buildFacadePurlinBboxProfile(
      origin, axisX, rowLength, cutBottomY, axisZ, 0.35, true,
    );
    if (purlinBottomProfile?.length >= 2) {
      const peak = cutProfile.reduce(
        (best, point) => (point.y > best.y ? point : best),
        cutProfile[0],
      );
      const purlinBottom = facadePurlinProfileHeight(purlinBottomProfile, peak.t);
      if (purlinBottom !== null) {
        const targetPeak = purlinBottom - 0.1;
        const drop = Math.max(0, peak.y - targetPeak);
        if (drop > 1e-4) {
          cutProfile = cutProfile.map((point) => ({ t: point.t, y: point.y - drop }));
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

  const useTopClip = Boolean(!cutPlane && purlinContext.profile?.length);
  const topClipHeight = 100;
  const rowMaterial = state.facadeMaterial
    ? state.facadeMaterial.clone()
    : new THREE.MeshStandardMaterial({ color: params.color || state.facadeColor, side: THREE.DoubleSide });
  rowMaterial.color.set(params.color || state.facadeColor);
  group.userData.rowMaterial = rowMaterial;

  for (let index = 0; index < params.count; index++) {
    const leftOffset = index * params.effectiveWidth;
    const rightOffset = leftOffset + params.width;
    const remaining = rowLength - leftOffset;
    if (remaining <= 0.015) continue;

    const clipped = remaining < params.width - 0.001 && index === params.count - 1;
    const visibleWidth = clipped
      ? Math.max(0, Math.min(params.width, remaining))
      : params.width;
    const visibleStartT = leftOffset;
    const visibleEndT = leftOffset + visibleWidth;

    const leftPoint = new THREE.Vector3(
      origin.x + axisX.x * leftOffset,
      params.bottomY,
      origin.z + axisX.z * leftOffset,
    );
    const rightSampleOffset = Math.min(rightOffset, rowLength);
    const rightPoint = new THREE.Vector3(
      origin.x + axisX.x * rightSampleOffset,
      params.bottomY,
      origin.z + axisX.z * rightSampleOffset,
    );

    const sheetProfile = adjustFacadeProfilePeak(purlinContext.profile, leftOffset, params.width);
    const sheetContext = sheetProfile === purlinContext.profile
      ? purlinContext
      : { ...purlinContext, profile: sheetProfile };
    const topLeft = facadeTopAt(leftPoint.x, leftPoint.z, params.bottomY, axisZ, bounds, sheetContext);
    const topRight = facadeTopAt(rightPoint.x, rightPoint.z, params.bottomY, axisZ, bounds, sheetContext);
    if (topLeft === null || topRight === null) continue;

    const topPlanes = useTopClip
      ? buildFacadeTopClipPlanes(
        sheetContext.profile, visibleStartT, visibleEndT, origin, axisX, axisY,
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
        : topLeft + (topRight - topLeft) * x;
      const height = Math.max(0.08, topY - params.bottomY);
      position.setY(vertex, y * height);
    }

    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    let visibleTop = -Infinity;
    let highLocalX = 0;

    const considerTopAt = (localX) => {
      const purlinTop = facadePurlinTopForT(sheetContext, leftOffset + localX);
      const top = purlinTop !== null
        ? purlinTop
        : topLeft + (topRight - topLeft) * (localX / Math.max(params.width, 1e-6));
      if (top > visibleTop) {
        visibleTop = top;
        highLocalX = localX;
      }
    };

    considerTopAt(0);
    considerTopAt(visibleWidth);
    if (sheetContext?.profile?.length) {
      for (const point of sheetContext.profile) {
        if (point.t > visibleStartT && point.t < visibleEndT) {
          considerTopAt(point.t - leftOffset);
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
    if (topPlanes.length) clippingPlanes.push(...topPlanes);

    let material = rowMaterial;
    let ownsMaterial = false;
    if (clippingPlanes.length) {
      material = rowMaterial.clone();
      material.clippingPlanes = clippingPlanes;
      material.clipShadows = true;
      ownsMaterial = true;
    }

    const sheetData = {
      mesh: null,
      length: Math.max(0, visibleTop - params.bottomY),
      bottomY: params.bottomY,
      topLeft,
      topRight,
      visibleTop,
      highLocalX,
      visibleWidth,
      origin: origin.clone(),
      axisX: axisX.clone(),
      leftOffset,
      width: params.width,
    };

    const mesh = new THREE.Mesh(geometry, material);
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
          : topLeft + (topRight - topLeft) * x;
        const height = Math.max(0.08, topY - params.bottomY);
        proxyPosition.setY(vertex, y * height);
      }
      proxyPosition.needsUpdate = true;
      proxyGeometry.computeVertexNormals();
      proxyGeometry.computeBoundingBox();
      proxyGeometry.computeBoundingSphere();

      const proxy = new THREE.Mesh(proxyGeometry, facadePickMaterial);
      proxy.position.copy(mesh.position);
      proxy.quaternion.copy(mesh.quaternion);
      proxy.userData.facadeSheet = sheetData;
      proxy.userData.facadeProxy = true;
      group.add(proxy);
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

function rebuildFacadeRows(paramsList) {
  const expandedRows = new Set(state.facadeExpandedRows);
  clearFacadeRows();
  state.facadeExpandedRows = expandedRows;
  if (!state.facadeGeometry) return;

  for (const params of paramsList || []) {
    const group = buildFacadeRow(params);
    if (group) state.facadeRows.push({ group, params });
  }

  refreshFacadeSheets(state.facadeRows.length > 0);
}

async function ensureFacadeElement() {
  if (state.facadeGeometry) return true;
  if (state.facadeLoadPromise) return state.facadeLoadPromise;

  state.facadeLoadPromise = (async () => {
    const response = await fetch('library/elements/wandtrapezblech.obj');
    if (!response.ok) throw new Error('Facade element is unavailable');

    const text = await response.text();
    const object = new OBJLoader().parse(text);
    let mesh = null;
    object.traverse((child) => {
      if (!mesh && child.isMesh) mesh = child;
    });
    if (!mesh) throw new Error('Facade element has no mesh');

    const geometry = mesh.geometry.clone();
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (!box || box.isEmpty()) throw new Error('Facade element has no bounds');
    geometry.translate(-box.min.x, -box.min.y, -box.min.z);
    geometry.computeBoundingBox();
    geometry.computeVertexNormals();

    state.facadeGeometry = geometry;
    state.facadeBase = {
      width: box.max.x - box.min.x,
      height: box.max.y - box.min.y,
      depth: box.max.z - box.min.z,
    };

    const topXs = [];
    const position = geometry.attributes.position;
    for (let index = 0; index < position.count; index += 1) {
      if (Math.abs(position.getY(index) - state.facadeBase.height) < 1e-4) {
        topXs.push(Number(position.getX(index).toFixed(6)));
      }
    }
    state.facadeTopXs = [...new Set(topXs)].sort((a, b) => a - b);

    state.facadeMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(state.facadeColor),
      metalness: 0.55,
      roughness: 0.36,
      side: THREE.DoubleSide,
      envMapIntensity: 0.8,
      dithering: true,
    });

    return true;
  })();

  try {
    return await state.facadeLoadPromise;
  } catch (error) {
    state.facadeLoadPromise = null;
    throw error;
  }
}

async function enterFacadeMode() {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }

  try {
    await ensureFacadeElement();
  } catch (error) {
    console.error('Facade element failed', error);
    toast(t('facadeLoadError'), 'warn', 4000);
    return;
  }

  if (state.walkMode) exitWalkMode();
  if (state.rulerMode) exitRulerMode();
  setHideMode(false, false);
  clearSelection();

  state.facadeMode = true;
  state.facadeStage = 'first';
  state.facadeStart = null;
  clearFacadeMarker();
  rulerGroup.visible = true;
  document.body.classList.add('facade-mode');
  updateFacadeHud();
}

function exitFacadeMode() {
  if (!state.facadeMode) return;
  state.facadeMode = false;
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

function handleFacadeClick(clientX, clientY, options = {}) {
  const preferSheet = Boolean(options.altKey);

  if (preferSheet) {
    const existingSheet = pickFacadeSheetAt(clientX, clientY);
    if (existingSheet) {
      selectFacadeSheet(existingSheet);
      return;
    }
  }

  let hit = pickFacadePoint(clientX, clientY);
  if (!hit && state.facadeStage === 'second' && state.facadeStart) {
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
      selectFacadeSheet(existingSheet);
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
  const bottomY = concreteY + state.facadeOffset;
  const origin = new THREE.Vector3(originPoint.x, bottomY, originPoint.z)
    .addScaledVector(axisZ, 0.02);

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
    color: state.facadeColor,
    width,
    height: state.facadeBase?.height || 1,
    effectiveWidth,
    count,
    length,
  };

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

function updateFacadeCursor(clientX, clientY) {
  if (!state.facadeMode) {
    hideRulerCursor();
    return;
  }

  const hit = pickFacadePoint(clientX, clientY);
  if (!hit) {
    hideRulerCursor();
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
}

function setFacadeOpen(open) {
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
    previewScene.environmentIntensity = 0.55;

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
      metalness: 0.52,
      roughness: 0.3,
      envMapIntensity: 0.7,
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
  const key = element?.obj || element?.id || element?.name;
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
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'facade-card';
    card.setAttribute('aria-label', element.name);

    const preview = document.createElement('span');
    preview.className = 'facade-card-preview';
    preview.setAttribute('aria-hidden', 'true');
    const previewLoading = document.createElement('span');
    previewLoading.className = 'facade-preview-loading';
    preview.append(previewLoading);

    const name = document.createElement('span');
    name.className = 'facade-card-name';
    name.textContent = element.name;

    const meta = document.createElement('span');
    meta.className = 'facade-card-meta';
    meta.textContent = t('facadeElementMeta', {
      width: Math.round((element.width || 1.0839) * 1000),
      height: Math.round((element.height || 1) * 1000),
      effective: Math.round((element.effectiveWidth || 1) * 1000),
    });

    card.append(preview, name, meta);
    card.addEventListener('click', () => selectFacadeElement(element));
    dom.facadeGrid.append(card);
    requestFacadePreview(element, preview);
  }
}

function selectFacadeElement(element) {
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3000);
    return;
  }
  state.facadeElement = element;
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
  dom.btnCloseFacadeElements.addEventListener('click', () => setFacadePanelOpen(false));
  dom.btnFacadePanelChip.addEventListener('click', () => setFacadePanelOpen(true));

  dom.btnFacadeColorClose.addEventListener('click', () => setFacadeColorOpen(false));
  dom.facadeColorOverlay.addEventListener('click', (event) => {
    if (event.target === dom.facadeColorOverlay) setFacadeColorOpen(false);
  });
  dom.btnFacadeCustomApply.addEventListener('click', () => applyFacadeColor(dom.facadeCustomColor.value));
}

