/* ---------- UI events ---------- */

for (const button of $$('[data-open]')) {
  button.addEventListener('click', () => {
    if (state.viewOnly) {
      toast(t('viewOnlyBlocked'), 'warn', 3600);
      return;
    }
    dom.fileInput.click();
  });
}
for (const button of $$('[data-open-folder]')) {
  button.addEventListener('click', () => {
    if (state.viewOnly) {
      toast(t('viewOnlyBlocked'), 'warn', 3600);
      return;
    }
    dom.folderInput.click();
  });
}

dom.fileInput.addEventListener('change', (event) => {
  const files = Array.from(event.target.files || []);
  event.target.value = '';
  event.target.blur();
  if (files.length) handleFiles(files);
});

dom.folderInput.addEventListener('change', (event) => {
  const files = Array.from(event.target.files || []);
  event.target.value = '';
  event.target.blur();
  if (files.length) handleFiles(files);
});

dom.btnReset.addEventListener('click', () => resetView(true));

dom.btnFileToggle.addEventListener('click', () => {
  setFilebarCollapsed(!dom.filebar.classList.contains('collapsed'));
});

if (dom.btnProjectLink) {
  dom.btnProjectLink.addEventListener('click', async () => {
    const projectId = state.libraryProject?.id;
    if (!projectId) return;
    const url = buildProjectLink(location.href, projectId);
    const ok = await copyText(url);
    toast(
      ok ? t('libraryLinkCopied') : t('libraryLinkCopyFailed'),
      ok ? 'ok' : 'warn',
      3000,
    );
  });
}

if (dom.btnViewLink) {
  dom.btnViewLink.addEventListener('click', async () => {
    const projectId = state.libraryProject?.id;
    if (!projectId) return;
    await app.library?.copyViewLink?.(projectId);
  });
}

dom.btnHelp.addEventListener('click', () => setHelpOpen(true));
dom.btnHelpClose.addEventListener('click', () => setHelpOpen(false));
dom.btnHelpDone.addEventListener('click', () => setHelpOpen(false));
dom.helpOverlay.addEventListener('click', (event) => {
  if (event.target === dom.helpOverlay) setHelpOpen(false);
});

dom.btnRotate.addEventListener('click', () => {
  recordHistoryAction(t('historyRotate'), () => {
    state.autoRotate = !state.autoRotate;
    syncToolbar();
  });
});

dom.btnWire.addEventListener('click', () => {
  recordHistoryAction(t('historyWireframe'), () => {
    state.wireframe = !state.wireframe;
    for (const material of state.materials) {
      material.wireframe = state.wireframe;
      material.needsUpdate = true;
    }
    syncToolbar();
  });
});

dom.btnGrid.addEventListener('click', () => {
  recordHistoryAction(t('historyGrid'), () => {
    state.grid = !state.grid;
    if (gridHelper) gridHelper.visible = state.grid;
    syncToolbar();
  });
});

dom.btnShot.addEventListener('click', downloadPreview);

dom.btnWalk.addEventListener('click', () => {
  if (!state.hasModel) return;
  if (state.walkMode) exitWalkMode();
  else enterWalkMode();
});

dom.btnWalkView.addEventListener('click', () => {
  toggleWalkPerspective();
  dom.btnWalkView.blur();
});
if (dom.btnWalkGrass) {
  dom.btnWalkGrass.addEventListener('click', () => {
    toggleWalkGrass();
    dom.btnWalkGrass.blur();
  });
}
dom.btnWalkExit.addEventListener('click', exitWalkMode);

dom.btnRuler.addEventListener('click', toggleRulerMode);
dom.btnRulerClose.addEventListener('click', exitRulerMode);
dom.btnRulerClear.addEventListener('click', resetRulerMeasurement);
if (dom.btnSidewalk) dom.btnSidewalk.addEventListener('click', toggleSidewalkMode);
if (dom.btnSidewalkCancel) dom.btnSidewalkCancel.addEventListener('click', exitSidewalkMode);
dom.rulerModes.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-ruler-mode]');
  if (button) setRulerTool(button.dataset.rulerMode);
});
dom.rulerUnits.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-ruler-unit]');
  if (button) setRulerUnit(button.dataset.rulerUnit);
});

dom.canvas.addEventListener('pointermove', (event) => {
  if (state.sidewalkMode) {
    hideRulerCursor();
    hideRulerEdgePreview();
    if (event.buttons || canvasPress) return;
    updateSidewalkPointer(event.clientX, event.clientY);
    return;
  }
  if (state.facadeMode) {
    if (event.buttons || canvasPress) {
      hideRulerCursor();
      return;
    }
    const now = performance.now();
    if (now - rulerHoverLastAt < 45) return;
    rulerHoverLastAt = now;
    updateFacadeCursor(event.clientX, event.clientY);
    return;
  }

  if (!state.rulerMode) {
    hideRulerCursor();
    hideRulerEdgePreview();
    return;
  }
  if (event.buttons || canvasPress) {
    hideRulerCursor();
    hideRulerEdgePreview();
    return;
  }
  const now = performance.now();
  if (now - rulerHoverLastAt < 45) return;
  rulerHoverLastAt = now;

  if (state.rulerTool === 'points') {
    hideRulerEdgePreview();
    updateRulerCursor(event.clientX, event.clientY);
  } else {
    hideRulerCursor();
    updateRulerEdgePreview(event.clientX, event.clientY);
  }
});

dom.canvas.addEventListener('pointerleave', () => {
  hideRulerCursor();
  hideRulerEdgePreview();
  if (typeof clearSidewalkHandleHover === 'function') clearSidewalkHandleHover();
  if (state.facadeCutMode) clearFacadeWallCutPreview();
  if (state.facadeOuterCornerMode && !state.facadeCornerStart) clearFacadeSheetOutline();
});

let walkIgnoreLook = false;

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === dom.canvas;
  state.walkWasLocked = locked;
  if (!state.walkMode) return;
  dom.walkLockHint.hidden = locked;
  dom.canvas.style.cursor = locked ? 'none' : 'crosshair';
  if (locked) walkIgnoreLook = true;
});

let walkDrag = null;

dom.canvas.addEventListener('pointerdown', (event) => {
  if (!state.walkMode || event.button !== 0) return;
  walkDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  if (document.pointerLockElement !== dom.canvas) {
    try {
      const lock = dom.canvas.requestPointerLock?.();
      if (lock && lock.catch) lock.catch(() => {});
    } catch {}
  }
});

window.addEventListener('pointermove', (event) => {
  if (!state.walkMode) return;

  if (document.pointerLockElement === dom.canvas) {
    if (walkIgnoreLook) {
      walkIgnoreLook = false;
      return;
    }
    const dx = THREE.MathUtils.clamp(event.movementX || 0, -150, 150);
    const dy = THREE.MathUtils.clamp(event.movementY || 0, -150, 150);
    walkLook(dx, dy);
    return;
  }

  if (!walkDrag || event.pointerId !== walkDrag.id) return;
  walkLook(event.clientX - walkDrag.x, event.clientY - walkDrag.y);
  walkDrag.x = event.clientX;
  walkDrag.y = event.clientY;
});

window.addEventListener('pointerup', (event) => {
  if (walkDrag && event.pointerId === walkDrag.id) walkDrag = null;
});

window.addEventListener('blur', () => {
  walkDrag = null;
  state.walkKeys.clear();
  state.walkRun = false;
});

dom.btnHideMode.addEventListener('click', () => {
  if (!state.hasModel) return;
  setHideMode(!state.hideMode, true);
});

dom.btnHideSelected.addEventListener('click', () => {
  hideElementsInViewport(state.selectedElements);
});

dom.btnClearSelection.addEventListener('click', clearSelection);

function setLibraryOpen(open) {
  app.library?.setLibraryOpen(open);
}

function setLangMenuOpen(open) {
  if (open) setSettingsOpen(false);
  dom.langSwitch.classList.toggle('open', open);
  dom.langCurrent.setAttribute('aria-expanded', String(open));
  dom.langMenu.setAttribute('aria-hidden', String(!open));
}

dom.langCurrent.addEventListener('click', (event) => {
  event.stopPropagation();
  setLangMenuOpen(!dom.langSwitch.classList.contains('open'));
});

document.querySelectorAll('.lang-option').forEach((option) => {
  option.addEventListener('click', (event) => {
    event.stopPropagation();
    setLanguage(option.dataset.lang);
    try { localStorage.setItem('daeStudioLang', language); } catch {}
    applyLanguage();
    setLangMenuOpen(false);
  });
});

function setSettingsOpen(open) {
  dom.settingsSwitch.classList.toggle('open', open);
  dom.btnSettings.setAttribute('aria-expanded', String(open));
  dom.settingsMenu.setAttribute('aria-hidden', String(!open));
}

dom.btnSettings.addEventListener('click', (event) => {
  event.stopPropagation();
  if (dom.langSwitch.classList.contains('open')) setLangMenuOpen(false);
  setSettingsOpen(!dom.settingsSwitch.classList.contains('open'));
  if (dom.settingsSwitch.classList.contains('open')) refreshSettingsUi();
});

dom.settingsHdrToggle.addEventListener('click', () => {
  void setHdrEnabled(!state.hdrEnabled);
});

dom.settingsDirectionalToggle.addEventListener('click', () => {
  setDirectionalLightEnabled(state.directionalLightEnabled === false);
});

dom.settingsShadowsToggle.addEventListener('click', () => {
  if (state.directionalLightEnabled === false) return;
  setShadowsEnabled(!state.shadowsEnabled);
});

dom.settingsSsaoToggle.addEventListener('click', () => {
  setSsaoEnabled(!state.ssaoEnabled);
});

dom.settingsHdrPreset.addEventListener('change', () => {
  const value = dom.settingsHdrPreset.value;
  if (value === 'custom') {
    if (!state.hdrCustomName) {
      dom.settingsHdrInput.value = '';
      dom.settingsHdrInput.click();
      refreshSettingsUi();
      return;
    }
    state.hdrPreset = 'custom';
    void setHdrEnabled(true);
    return;
  }
  void setHdrPreset(value);
});

dom.settingsHdrUpload.addEventListener('click', () => {
  dom.settingsHdrInput.value = '';
  dom.settingsHdrInput.click();
});

dom.settingsHdrInput.addEventListener('change', () => {
  const file = dom.settingsHdrInput.files?.[0];
  dom.settingsHdrInput.value = '';
  if (!file) return;
  void setCustomHdrFile(file);
});

document.addEventListener('click', (event) => {
  if (!event.target.closest?.('#langSwitch')) setLangMenuOpen(false);
  if (!event.target.closest?.('#settingsSwitch')) setSettingsOpen(false);
});


registerFacadeEvents();
registerCameraEvents();

dom.btnElements.addEventListener('click', toggleElementsPanel);
dom.btnCloseElements.addEventListener('click', () => setPanelOpen(false, true));
dom.btnShowAllElements.addEventListener('click', showAllElements);
dom.elementsSearch.addEventListener('input', applyElementSearch);
dom.elementsSearch.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  if (dom.elementsSearch.value) {
    dom.elementsSearch.value = '';
    applyElementSearch();
  } else {
    setPanelOpen(false, true);
  }
});
dom.elementsList.addEventListener('click', onElementsListClick);

let canvasPress = null;
const activePointers = new Set();
dom.canvas.addEventListener('pointerdown', (event) => {
  if (state.walkMode) return;
  if (state.sidewalkMode) {
    activePointers.add(event.pointerId);
    if (state.customOrbit) {
      flushCustomOrbit();
      finalizeCustomOrbit();
    }
    if (!event.isPrimary || event.button !== 0) return;
    canvasPress = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
      moved: false,
    };
    return;
  }
  if (event.isPrimary && event.button === 0
    && !state.facadeMode && !state.rulerMode && !state.hideMode
    && !state.viewOnly
    && startSidewalkEditDrag(event.clientX, event.clientY)) {
    event.preventDefault();
    return;
  }
  activePointers.add(event.pointerId);
  if (state.customOrbit) {
    flushCustomOrbit();
    finalizeCustomOrbit();
  }
  if (activePointers.size > 1) {
    canvasPress = null;
    return;
  }
  if ((!state.hasModel && !state.cameraPlacement) || !event.isPrimary || event.button !== 0) return;
  if (!state.viewOnly) {
    if (startFacadeBaseDrag(event.clientX, event.clientY)) {
      event.preventDefault();
      return;
    }
    if (startFacadeWallDrag(event.clientX, event.clientY)) {
      event.preventDefault();
      return;
    }
    if (startFacadeRoofDrag(event.clientX, event.clientY)) {
      event.preventDefault();
      return;
    }
    if (startFacadeElevationDrag(event.clientX, event.clientY)) {
      event.preventDefault();
      return;
    }
    if (startFacadeRotationDrag(event.clientX, event.clientY)) {
      event.preventDefault();
      return;
    }
    if (startFacadeBlendeDrag(event.clientX, event.clientY)) {
      event.preventDefault();
      return;
    }
  }
  canvasPress = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    time: performance.now(),
    moved: false,
  };
});

window.addEventListener('pointermove', (event) => {
  if (state.sidewalkDrag) {
    updateSidewalkDrag(event.clientX, event.clientY);
    return;
  }
  if (event.target === dom.canvas && !canvasPress) {
    if (!state.viewOnly && typeof updateSidewalkHover === 'function') {
      updateSidewalkHover(event.clientX, event.clientY);
    }
  } else if (typeof clearSidewalkHandleHover === 'function') {
    clearSidewalkHandleHover();
  }
  if (!state.viewOnly && !state.sidewalkMode && !state.facadeBaseDrag && !state.facadeBlendeDrag && !state.facadeWallDrag
    && !state.facadeRoofDrag && !state.facadeElevationDrag && !state.facadeRotationDrag) {
    updateFacadeBlendeHover(event.clientX, event.clientY);
    updateFacadeBaseHover(event.clientX, event.clientY);
    updateFacadeWallHover(event.clientX, event.clientY);
    updateFacadeRoofHover(event.clientX, event.clientY);
    updateFacadeElevationHover(event.clientX, event.clientY);
    updateFacadeRotationHover(event.clientX, event.clientY);
  }
  if (state.facadeBaseDrag) {
    updateFacadeBaseDrag(event.clientX, event.clientY);
    return;
  }
  if (state.facadeWallDrag) {
    updateFacadeWallDrag(event.clientX, event.clientY);
    return;
  }
  if (state.facadeRoofDrag) {
    updateFacadeRoofDrag(event.clientX, event.clientY);
    return;
  }
  if (state.facadeElevationDrag) {
    updateFacadeElevationDrag(event.clientX, event.clientY);
    return;
  }
  if (state.facadeRotationDrag) {
    updateFacadeRotationDrag(event.clientX, event.clientY);
    return;
  }
  if (state.facadeBlendeDrag) {
    updateFacadeBlendeDrag(event.clientX, event.clientY);
    return;
  }
  if (!canvasPress || event.pointerId !== canvasPress.id) return;
  const dx = event.clientX - canvasPress.x;
  const dy = event.clientY - canvasPress.y;
  if (!canvasPress.moved && Math.hypot(dx, dy) > 6) {
    canvasPress.moved = true;
    const targetDistance = camera.position.distanceTo(controls.target);
    let pivot = pickScenePointAt(canvasPress.x, canvasPress.y) || controls.target.clone();
    // Keep the orbit radius near the current focus distance: a pivot on a
    // nearby facade sheet made the same drag feel slow, a far wall made it
    // sweep too fast.
    if (targetDistance > 1e-6) {
      const toPivot = pivot.clone().sub(camera.position);
      const pivotDistance = toPivot.length();
      if (pivotDistance > 1e-6) {
        const clamped = THREE.MathUtils.clamp(pivotDistance, targetDistance * 0.5, targetDistance * 2);
        pivot = camera.position.clone().addScaledVector(toPivot.multiplyScalar(1 / pivotDistance), clamped);
      }
    }
    state.customOrbit = {
      pivot,
      pendingYaw: 0,
      pendingPitch: 0,
      active: true,
      lastX: canvasPress.x,
      lastY: canvasPress.y,
      targetDistance,
    };
    clearZoomTracking();
  }

  if (canvasPress.moved && state.customOrbit) {
    const stepX = event.clientX - state.customOrbit.lastX;
    const stepY = event.clientY - state.customOrbit.lastY;
    state.customOrbit.lastX = event.clientX;
    state.customOrbit.lastY = event.clientY;
    const scale = (Math.PI * 2 / Math.max(1, dom.canvas.clientHeight)) * 0.8;
    state.customOrbit.pendingYaw -= stepX * scale;
    state.customOrbit.pendingPitch -= stepY * scale;
  }
});

window.addEventListener('pointerup', (event) => {
  activePointers.delete(event.pointerId);
  if (state.walkMode) return;
  if (state.sidewalkMode) {
    if (!canvasPress || event.pointerId !== canvasPress.id) return;
    const press = canvasPress;
    canvasPress = null;
    if (state.customOrbit && press.moved) {
      flushCustomOrbit();
      finalizeCustomOrbit();
      return;
    }
    if (press.moved || performance.now() - press.time > 900) return;
    handleSidewalkClick(event.clientX, event.clientY);
    return;
  }
  if (state.sidewalkDrag) {
    finishSidewalkDrag(event.clientX, event.clientY);
    return;
  }
  if (state.facadeBaseDrag) {
    updateFacadeBaseDrag(event.clientX, event.clientY, true);
    finishFacadeBaseDrag();
    canvasPress = null;
    return;
  }
  if (state.facadeWallDrag) {
    updateFacadeWallDrag(event.clientX, event.clientY, true);
    finishFacadeWallDrag();
    canvasPress = null;
    return;
  }
  if (state.facadeRoofDrag) {
    updateFacadeRoofDrag(event.clientX, event.clientY, true);
    finishFacadeRoofDrag();
    canvasPress = null;
    return;
  }
  if (state.facadeElevationDrag) {
    updateFacadeElevationDrag(event.clientX, event.clientY, true);
    finishFacadeElevationDrag();
    canvasPress = null;
    return;
  }
  if (state.facadeRotationDrag) {
    updateFacadeRotationDrag(event.clientX, event.clientY, true);
    finishFacadeRotationDrag();
    canvasPress = null;
    return;
  }
  if (state.facadeBlendeDrag) {
    updateFacadeBlendeDrag(event.clientX, event.clientY, true);
    finishFacadeBlendeDrag();
    canvasPress = null;
    return;
  }
  if (!canvasPress || event.pointerId !== canvasPress.id) return;  const press = canvasPress;
  canvasPress = null;

  if (state.customOrbit && press.moved) {
    // Apply whatever rotation is still pending so the same drag always turns
    // the view by the same angle, no matter the frame rate.
    flushCustomOrbit();
    finalizeCustomOrbit();
    return;
  }

  if (press.moved || performance.now() - press.time > 900) return;

  if (state.cameraPlacement) {
    commitCameraPlacement(event.clientX, event.clientY);
    return;
  }

  if (!state.viewOnly && !state.facadeMode && !state.rulerMode && !state.hideMode) {
    if (handleCameraSceneSelection(event.clientX, event.clientY)) return;
  }

  if (state.facadeMode) {
    handleFacadeClick(event.clientX, event.clientY, { altKey: event.altKey });
    return;
  }

  if (state.rulerMode) {
    handleRulerClick(event.clientX, event.clientY);
    return;
  }

  if (!state.hideMode && !state.viewOnly) {
    const pickedSidewalk = typeof pickSidewalkSpecAt === 'function'
      ? pickSidewalkSpecAt(event.clientX, event.clientY)
      : null;
    if (pickedSidewalk) {
      selectSidewalk(pickedSidewalk.id);
      return;
    }
    const sheet = pickFacadeSheetAt(event.clientX, event.clientY);
    if (sheet) {
      selectFacadeSheet(sheet, { fromScene: true });
      return;
    }
  }

  const element = pickElementAt(event.clientX, event.clientY);
  if (state.hideMode) {
    if (element) hideElementInViewport(element);
    return;
  }

  if (element) selectElement(element, event.shiftKey);
  else if (!event.shiftKey) {
    clearSelection();
    clearFacadeSelection();
  }
});

window.addEventListener('pointercancel', (event) => {
  activePointers.delete(event.pointerId);
  canvasPress = null;
  if (state.customOrbit && state.sidewalkMode) {
    state.customOrbit.pendingYaw = 0;
    state.customOrbit.pendingPitch = 0;
    finalizeCustomOrbit();
  }
  if (state.sidewalkDrag) cancelSidewalkDrag();
  if (state.facadeBaseDrag) cancelFacadeBaseDrag();
  if (state.facadeWallDrag) cancelFacadeWallDrag();
  if (state.facadeRoofDrag) cancelFacadeRoofDrag();
  if (state.facadeElevationDrag) cancelFacadeElevationDrag();
  if (state.facadeRotationDrag) cancelFacadeRotationDrag();
  if (state.facadeBlendeDrag) cancelFacadeBlendeDrag();
  if (state.customOrbit) {
    state.customOrbit.pendingYaw = 0;
    state.customOrbit.pendingPitch = 0;
    finalizeCustomOrbit();
  }
});

dom.canvas.addEventListener('pointerleave', () => {
  if (typeof clearSidewalkHandleHover === 'function') clearSidewalkHandleHover();
  if (!state.facadeBlendeDrag) state.facadeBlendeHoverSide = null;
  if (!state.facadeBaseDrag) state.facadeBaseHoverSide = null;
  if (!state.facadeRotationDrag) state.facadeRotationHoverAxis = null;
});

window.addEventListener('blur', () => {
  hideRulerCursor();
  hideRulerEdgePreview();
  activePointers.clear();
  canvasPress = null;
  if (state.sidewalkDrag) cancelSidewalkDrag();
  if (state.facadeBaseDrag) cancelFacadeBaseDrag();
  if (state.facadeBlendeDrag) cancelFacadeBlendeDrag();
  if (state.facadeRotationDrag) cancelFacadeRotationDrag();
  state.facadeBlendeHoverSide = null;
  state.facadeBaseHoverSide = null;
  state.facadeRotationHoverAxis = null;
  if (state.customOrbit) {
    state.customOrbit.pendingYaw = 0;
    state.customOrbit.pendingPitch = 0;
    finalizeCustomOrbit();
  }
});

dom.canvas.addEventListener('wheel', (event) => {
  if (!state.hasModel || state.customOrbit || state.walkMode) return;
  if (state.rulerMode) {
    hideRulerCursor();
    hideRulerEdgePreview();
  }
  event.preventDefault();
  event.stopImmediatePropagation();

  state.tween = null;

  if (!state.zoomAnchor) {
    const hit = pickScenePointAt(event.clientX, event.clientY);
    const anchor = hit && camera.position.distanceTo(hit) > 1e-4
      ? hit
      : controls.target.clone();
    state.zoomAnchor = anchor.clone();
    state.zoomStartDistance = Math.max(camera.position.distanceTo(anchor), 1e-6);
    state.zoomStartCameraOffset = camera.position.clone().sub(anchor);
    state.zoomStartTargetOffset = controls.target.clone().sub(anchor);
    state.zoomTargetDistance = state.zoomStartDistance;
  }

  const base = state.zoomTargetDistance ?? camera.position.distanceTo(state.zoomAnchor);
  const delta = Math.max(-180, Math.min(180, event.deltaY));
  const next = base * Math.exp(delta * 0.0007);
  state.zoomTargetDistance = THREE.MathUtils.clamp(next, 1e-6, 1e9);
  state.zoomStartedAt = performance.now();
}, { passive: false, capture: true });

controls.addEventListener('start', () => {
  state.userInteracted = true;
  state.tween = null;
  clearZoomTracking();
  state.pivotTween = null;
});

window.addEventListener('resize', onResize);

window.addEventListener('keydown', (event) => {
  if (event.defaultPrevented) return;

  const shortcutTarget = event.target;
  const shortcutIsEditable = shortcutTarget && (
    shortcutTarget.tagName === 'INPUT'
    || shortcutTarget.tagName === 'TEXTAREA'
    || shortcutTarget.tagName === 'SELECT'
    || shortcutTarget.isContentEditable
  );

  if (event.key === 'Escape' && dom.settingsSwitch.classList.contains('open')) {
    event.preventDefault();
    setSettingsOpen(false);
    return;
  }

  if (state.helpOpen) {
    if (event.key === 'Escape') {
      event.preventDefault();
      setHelpOpen(false);
    }
    return;
  }

  if (state.cameraViewOpen) {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !shortcutIsEditable) {
      if (event.code === 'KeyZ') {
        event.preventDefault();
        if (event.shiftKey) redoHistory();
        else undoHistory();
        return;
      }
      if (event.code === 'KeyY') {
        event.preventDefault();
        redoHistory();
        return;
      }
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      setCameraViewOpen(false);
    }
    return;
  }

  if (state.cameraLibraryOpen) {
    if (event.key === 'Escape') {
      event.preventDefault();
      setCameraLibraryOpen(false);
    }
    return;
  }

  if (state.cameraPlacement) {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelCameraPlacement();
      return;
    }
    if (event.code === 'KeyQ' || event.code === 'BracketLeft' || event.code === 'ArrowLeft') {
      event.preventDefault();
      rotateCameraPlacement(1, event.shiftKey ? 'roll' : 'yaw');
      return;
    }
    if (event.code === 'KeyE' || event.code === 'BracketRight' || event.code === 'ArrowRight') {
      event.preventDefault();
      rotateCameraPlacement(-1, event.shiftKey ? 'roll' : 'yaw');
      return;
    }
    if (event.code === 'ArrowUp') {
      event.preventDefault();
      rotateCameraPlacement(-1, 'pitch');
      return;
    }
    if (event.code === 'ArrowDown') {
      event.preventDefault();
      rotateCameraPlacement(1, 'pitch');
      return;
    }
    return;
  }

  if (state.sidewalkMode) {
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      if (event.code === 'KeyZ') {
        event.preventDefault();
        if (event.shiftKey) redoHistory();
        else undoHistory();
        return;
      }
      if (event.code === 'KeyY') {
        event.preventDefault();
        redoHistory();
        return;
      }
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelSidewalkPlacement();
      return;
    }
    return;
  }

  if (state.facadeColorOpen) {
    if (event.key === 'Escape') {
      event.preventDefault();
      setFacadeColorOpen(false);
    }
    return;
  }

  if (state.facadeChangeAdjust) {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelFacadeChangeAdjust();
    } else if ((event.ctrlKey || event.metaKey) && !event.altKey
      && event.code === 'KeyZ' && !event.shiftKey) {
      event.preventDefault();
      cancelFacadeChangeAdjust();
    }
    return;
  }

  if (state.sidewalkDrag && event.key === 'Escape') {
    event.preventDefault();
    cancelSidewalkDrag();
    return;
  }

  if (state.facadeBaseDrag && event.key === 'Escape') {
    event.preventDefault();
    cancelFacadeBaseDrag();
    return;
  }

  if (state.facadeWallDrag && event.key === 'Escape') {
    event.preventDefault();
    cancelFacadeWallDrag();
    return;
  }

  if (state.facadeRoofDrag && event.key === 'Escape') {
    event.preventDefault();
    cancelFacadeRoofDrag();
    return;
  }

  if (state.facadeElevationDrag && event.key === 'Escape') {
    event.preventDefault();
    cancelFacadeElevationDrag();
    return;
  }

  if (state.facadeRotationDrag && event.key === 'Escape') {
    event.preventDefault();
    cancelFacadeRotationDrag();
    return;
  }

  if (state.facadeBlendeDrag && event.key === 'Escape') {
    event.preventDefault();
    cancelFacadeBlendeDrag();
    return;
  }

  if ((state.hasModel || state.cameras.length || state.historyUndo.length)
    && !state.libraryOpen
    && !state.facadeOpen
    && !state.cameraLibraryOpen
    && !state.cameraViewOpen
    && !state.cameraPlacement
    && dom.facadeOffsetOverlay.hidden
    && !shortcutIsEditable
    && (event.ctrlKey || event.metaKey)
    && !event.altKey) {
    if (event.code === 'KeyZ') {
      event.preventDefault();
      if (event.shiftKey) redoHistory();
      else undoHistory();
      return;
    }
    if (event.code === 'KeyY') {
      event.preventDefault();
      redoHistory();
      return;
    }
  }

  if (event.key === 'Escape') {
    if (!dom.facadeOffsetOverlay.hidden) {
      event.preventDefault();
      closeFacadeOffset();
      return;
    }
    if (state.selectedSidewalkId != null) {
      event.preventDefault();
      clearSidewalkSelection();
      return;
    }
    if (state.facadeOpen) {
      event.preventDefault();
      setFacadeOpen(false);
      return;
    }
    if (state.facadeMode) {
      event.preventDefault();
      if (state.facadeTopCapManualMode) cancelFacadeManualTopCap();
      else if (state.facadeRoofManualMode) cancelFacadeManualRoof();
      else if (state.facadeCutMode) cancelFacadeWallCut();
      else exitFacadeMode();
      return;
    }
  }

  if (state.libraryOpen) {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (dom.libraryConfirmOverlay && !dom.libraryConfirmOverlay.hidden) {
        dom.libraryConfirmCancel.click();
      } else {
        setLibraryOpen(false);
      }
    }
    return;
  }

  if (state.walkMode) {
    const code = event.code;
    if (event.key === 'Escape' || code === 'KeyF') {
      event.preventDefault();
      exitWalkMode();
      return;
    }
    if (event.key === 'Shift' || code === 'ShiftLeft' || code === 'ShiftRight') {
      state.walkRun = true;
      return;
    }
    if (code === 'Space') {
      event.preventDefault();
      if (!event.repeat) requestWalkJump();
      return;
    }
    if (code === 'KeyV') {
      event.preventDefault();
      if (!event.repeat) toggleWalkPerspective();
      return;
    }
    if (code === 'KeyE') {
      event.preventDefault();
      if (!event.repeat) toggleWalkCar();
      return;
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      event.preventDefault();
      if (!event.repeat) state.walkKeys.add(code);
      state.walkRun = event.shiftKey;
    }
    return;
  }

  if (event.key === 'Escape' && (state.auditDuplicatesOn || state.auditIntersectionsOn)) {
    event.preventDefault();
    closeClashAudit();
    return;
  }

  if (event.key === 'Escape' && dom.langSwitch.classList.contains('open')) {
    event.preventDefault();
    setLangMenuOpen(false);
    return;
  }

  if (event.key === 'Escape' && state.rulerMode) {
    event.preventDefault();
    if (rulerHasSelection()) resetRulerMeasurement();
    else exitRulerMode();
    return;
  }

  if (event.key === 'Escape') {
    if (state.panelOpen) {
      event.preventDefault();
      setPanelOpen(false, true);
      return;
    }
    if (state.selectedElements.length) {
      event.preventDefault();
      clearSelection();
      return;
    }
    if (state.hideMode) {
      event.preventDefault();
      setHideMode(false, true);
      return;
    }
  }

  if (event.key === 'Escape' && state.cameraSelected) {
    event.preventDefault();
    clearCameraSelection();
    return;
  }

  if ((event.key === 'Delete' || event.key === 'Backspace') && state.cameraSelected && !shortcutIsEditable && !state.viewOnly) {
    event.preventDefault();
    deleteSelectedCameraObject();
    return;
  }

  if (!state.hasModel) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;

  if ((event.key === 'Delete' || event.key === 'Backspace')
    && state.facadeSelected
    && !state.viewOnly
    && !state.facadeOpen
    && dom.facadeOffsetOverlay.hidden
    && dom.facadeSaveOverlay.hidden) {
    event.preventDefault();
    deleteFacadeSheet(state.facadeSelected);
    return;
  }

  if ((event.key === 'Delete' || event.key === 'Backspace')
    && state.selectedSidewalkId != null
    && !state.viewOnly
    && !state.facadeMode
    && !state.sidewalkMode) {
    event.preventDefault();
    deleteSelectedSidewalk();
    return;
  }

  const code = event.code;
  if (code === 'KeyH') {
    setHideMode(!state.hideMode, true);
  } else if (code === 'KeyE') {
    toggleElementsPanel();
  } else if (code === 'KeyR') {
    resetView(true);
  } else if (code === 'KeyW') {
    dom.btnWire.click();
  } else if (code === 'KeyG') {
    dom.btnGrid.click();
  } else if (code === 'KeyP') {
    downloadPreview();
  } else if (code === 'KeyM') {
    toggleRulerMode();
  } else if (code === 'KeyD') {
    toggleDuplicateAudit();
  } else if (code === 'KeyI') {
    toggleIntersectionAudit();
  } else if (code === 'KeyF') {
    enterWalkMode();
  } else if (code === 'Space') {
    if (target && target.tagName === 'BUTTON') return;
    event.preventDefault();
    dom.btnRotate.click();
  }
});

window.addEventListener('keyup', (event) => {
  if (!state.walkMode) return;
  if (event.code) state.walkKeys.delete(event.code);
  if (event.key === 'Shift') state.walkRun = false;
});

let dragDepth = 0;
function isFileDrag(event) {
  return Array.from(event.dataTransfer?.types || []).includes('Files');
}

window.addEventListener('dragenter', (event) => {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  if (state.viewOnly) return;
  dragDepth++;
  document.body.classList.add('dragging');
});

window.addEventListener('dragover', (event) => {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  if (state.viewOnly) {
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
    return;
  }
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
});

window.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) document.body.classList.remove('dragging');
});

window.addEventListener('blur', () => {
  dragDepth = 0;
  document.body.classList.remove('dragging');
});

window.addEventListener('drop', async (event) => {
  event.preventDefault();
  dragDepth = 0;
  document.body.classList.remove('dragging');
  if (state.viewOnly) {
    toast(t('viewOnlyBlocked'), 'warn', 3600);
    return;
  }
  if (!event.dataTransfer) return;
  const files = await collectDroppedFiles(event.dataTransfer);
  if (files.length) handleFiles(files);
});

