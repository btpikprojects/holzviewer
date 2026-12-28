/* ---------- render loop ---------- */

decoGroup.visible = window.innerWidth > 1180;
syncToolbar();
applyLanguage();
setBootProgress(62, t('bootLoadingLibrary'));
if (new URLSearchParams(location.search).has('debug')) {
  window.__holzDebug = { state, renderer, scene, modelHolder, stageGroup, gridHelper, camera, controls, selectElement, refreshSelectionUI, computeBeamMetrics, beamScreenBounds, beamBadgeNodes, sliceElementSection, minimumAreaRectangle, measureAxis, normalizeVector, perpendicularVector, analyzeElementBox, collectElementVertices, pickFacadePoint, pickFacadeBlendePoint, pickFacadeCapPoint, pickFacadeUnderPoint, pickFacadeDetailFramePoint, pickFacadeDetailSpanPoint, facadeFrontNormal, isFacadeBlendeTarget, isFacadeDetailTarget, pickFacadeBlendeSnap, pickFacadeRoofPoint, prepareFacadeTargets, facadeRoofGlobalProfile, pickFacadeManualRoofPoint, handleFacadeManualRoofClick, projectFacadeManualRoofSlopePoint, facadeManualRoofEaveFrame, facadeManualRoofFrame, confirmFacadeManualRoof, startFacadeManualRoofMode, facadeRoofHandleGroup, updateFacadeRoofHandle, startFacadeRoofDrag, updateFacadeRoofDrag, finishFacadeRoofDrag, startFacadeBaseDrag, updateFacadeBaseDrag, finishFacadeBaseDrag, facadeElevationHandleGroup, startFacadeElevationDrag, updateFacadeElevationDrag, finishFacadeElevationDrag, facadeRotationHandleGroup, updateFacadeRotationHandles, hideFacadeRotationHandles, pickFacadeRotationRing, startFacadeRotationDrag, updateFacadeRotationDrag, finishFacadeRotationDrag, cancelFacadeRotationDrag, setFacadeRowRotationEuler, facadeRotationEulerDegrees, setFacadeEditMode, setFacadeRoofGeometry, setFacadeRowWorldPosition, setFacadeRowLocalPosition, setFacadeRowSize, facadeRowLocalPosition, replaceFacadeAnyRow, handleFacadeClick, findFacadeConcreteY, findFacadeTorblechConcreteY, facadeTopAt, facadePurlinProfileHeight, trimFacadeProfileToRange, buildFacadeRow, buildFacadeBlende, buildFacadeBase, buildFacadeCap, buildFacadeRoof, buildFacadeAnyRow, facadeRowRotationQuaternion, facadeRowVisibleBox, facadeRowFrame, facadeRowBasePoint, facadeRowBaseRay, facadeRowTransformPoint, facadeRowTransformDirection, facadeRowRotatePlane, facadeClippedMeshPoints, undoHistory, buildFacadePurlinProfile, buildFacadePurlinPlane, buildFacadeWallTopProfile, buildFacadeRoofRayProfile, buildFacadePurlinGableProfile, buildFacadeTopClipPlanes, sharpenFacadePurlinProfile, trimFacadeGableProfile, facadeModelSlopeExtent, facadeRoofObjectsForSlope, facadeRoofSupport, facadeRoofEaveShift, facadeRoofFarLength, facadeRoofHasGableFarSide, facadeRoofBeamProfile, facadeRoofProfileSegment, facadeRoofProfileSpan, facadeRoofRidgeCapCenter, createFacadeRoofPurlinSolution, placeFacadeRoof, facadeRoofNormalFromHits, facadeRoofSlope, facadeRoofRearWallLength, createFacadeRoof, createFacadeCapRow, createFacadeTopCapRow, createFacadeAutoTopCapRow, createFacadeManualTopCapRow, createFacadeUnderRow, createFacadeDetailFrameRow, createFacadeDetailSpanRow, createFacadeDetailRunRow, createFacadeDetail4Row, autoPlaceDetail1, autoPlaceDetail4, autoPlaceTorblechkappe, autoPlaceTorblende, createFacadeOuterCornerRow, autoPlaceOuterCorner, captureFacadeCornerWall, createFacadeBlendeRow, selectFacadeSheet, pickFacadeDetail4Point, setFacadeBlendeHeight, updateFacadeBlendeHandle, facadeBlendeHandleGroup, facadeBaseHandleGroup, facadeWallHandleGroup, updateFacadeWallHandle, startFacadeWallDrag, updateFacadeWallDrag, finishFacadeWallDrag, startFacadeWallCut, applyFacadeWallCut, removeFacadeWallCut, removeFacadeWallCuts, cancelFacadeWallCut, startFacadeOpeningCut, applyFacadeOpeningCut, removeFacadeOpeningCuts, facadeOpeningCutPolygons, facadeRowSupportsOpeningCut, normalizeFacadeOpeningPolygon, facadeApplyOpeningCutsToGeometry, startFacadeTwoPlaneCut, applyFacadeTwoPlaneCut, applyFacadeTwoPlaneExclusionCut, facadeTwoPlaneGableCutPlanes, facadeTwoPlaneCutNormals, facadeCutWedgePolygons, facadeCutWedgeLocalPolygon, facadeRowSupportsCutWedge, handleFacadeWallCutClick, pickFacadeOpeningCutPointAt, updateFacadeOpeningCutPreview, updateFacadeTwoPlaneCutPreview, facadeWallCutPlanes, pickFacadeCutPlaneAt, showFacadeWallCutPreview, clearFacadeWallCutPreview, updateFacadeWallCutCursor, refreshFacadeSheets, createFacadeSnapshot, restoreFacadeProject, captureFacadeThumbnail, clearFacadeRows, rebuildFacadeRows, refreshFacadeCurbBottoms, pickFacadeSheetAt, facadeGroup, facadeSelectionGroup, openFacadeContextMenu, runFacadeContextAction, clearFacadeSelection, flushCustomOrbit, loadFiles: handleFiles, createFacadeSheetTrimJointRow, createFacadeSheetTrimRidgeRow, facadeSheetTrimSheetInfo, getFacadeManualWallPreview: () => facadeManualWallPreview, getFacadeManualTopCapPreview: () => facadeManualTopCapPreview, facadeTopCapAutoFrame, facadeTopCapManualFrame, updateFacadeManualTopCapPointer, handleFacadeManualTopCapClick, startFacadeManualTopCapMode, cancelFacadeManualTopCap, startFacadeManualWallMode, confirmFacadeManualWall, makeRulerHeightResult, rulerCursor, keyLight, shadowCatcher, contactShadow, walkShadow, enterWalkMode, exitWalkMode, walkLook, updateWalk, buildWalkColliders, toggleWalkPerspective, requestWalkJump, walkGround, walkCharacterGroup, walkCarGroup, toggleWalkCar, updateWalkCar, ensureWalkCar, walkCarCollidesAt, walkCarBlocksPlayer, walkCollidesAt, walkSupportHeightAt, walkCarSupportHeightAt, setHdrPreset, setHdrEnabled, setCustomHdr, setDirectionalLightEnabled, setShadowsEnabled, setSsaoEnabled, HDR_PRESETS, THREE, CAMERA_ITEMS, getCameraItem, buildCameraModel, startCameraPlacement, cancelCameraPlacement, updateCameraPlacementPreview, commitCameraPlacement, rotateCameraPlacement, placeCameraObject, removeCameraObject, selectCameraObject, clearCameraSelection, deleteSelectedCameraObject, setCameraLibraryOpen, setCameraViewOpen, openCameraViewWithFocus, setCameraViewFocus, renderCameraViewUi, renderCameraFeed, renderAllCameraFeeds, renderCameraLibrary, cameraRigGroup, deleteCameraObject, applyCameraAimLive, cameraAimReadout, cameraCaptureHistoryState, cameraApplyHistoryState, setCameraCoverage, toggleCameraCoverage, updateCameraCoverageOverlays, cameraCoverageGroup, cameraCoverageRadius, sidewalkGroup, sidewalkSpecs, sidewalkMaterials, enterSidewalkMode, exitSidewalkMode, toggleSidewalkMode, handleSidewalkClick, captureSidewalksForPayload, restoreSidewalksFromPayload, addSidewalkSpec, removeSidewalkSpec, sidewalkById, sidewalkBlockedBy, updateWalkGrass, walkGrassMesh, getWalkGrassLayers, toggleWalkGrass, updateSidewalkPointer, sidewalkMetrics, selectSidewalk, clearSidewalkSelection, deleteSelectedSidewalk, setSidewalkLength, setSidewalkWidth, moveSidewalkCenter, setSidewalkBaseY, setSidewalkAngle, startSidewalkEditDrag, updateSidewalkDrag, finishSidewalkDrag, cancelSidewalkDrag, sidewalkSelectionOutline, sidewalkHandleGroup, getSidewalkHandles, ensureSidewalkHandleArrows, updateSidewalkHover, clearSidewalkHandleHover, updateSidewalkHandleAnimation, updateSidewalkWalkModeLift, resetWalkGrassCover, walkGroundCoveredAt, buildWalkGroundCover, walkCollisionWorld, toggleDuplicateAudit, toggleIntersectionAudit, closeClashAudit, setAuditToleranceMm, getClashAuditSnapshot, selectionOutline, selectionTint };
}

let lastViewKey = '';

function animate(now) {
  requestAnimationFrame(animate);
  const currentTime = typeof now === 'number' ? now : performance.now();
  const delta = Math.min((currentTime - lastFrameTime) / 1000, 0.05);
  lastFrameTime = currentTime;
  elapsedTime += delta;
  const time = elapsedTime;

  if (state.walkMode) {
    updateWalk(delta);
    updateWalkGrass();
    renderFrame();
    return;
  }

  if (state.tween) {
    const progress = Math.min(1, (performance.now() - state.tween.start) / state.tween.duration);
    const eased = progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - Math.pow(-2 * progress + 2, 3) / 2;

    camera.position.lerpVectors(state.tween.fromPosition, state.tween.toPosition, eased);
    controls.target.lerpVectors(state.tween.fromTarget, state.tween.toTarget, eased);

    if (progress >= 1) state.tween = null;
  }

  if (state.zoomTargetDistance !== null && state.zoomStartedAt
    && performance.now() - state.zoomStartedAt > 1800) {
    clearZoomTracking();
  }

  if (state.hasModel && state.zoomTargetDistance !== null) {
    const anchor = state.zoomAnchor || controls.target;

    const current = camera.position.distanceTo(anchor);
    if (current > 1e-6) {
      const next = THREE.MathUtils.damp(current, state.zoomTargetDistance, 3.5, delta);
      const stepped = THREE.MathUtils.clamp(next, 1e-6, 1e9);
      const scale = stepped / current;

      // Scale the current camera/target offsets instead of restoring the
      // offsets captured before the gesture. Otherwise every frame undoes
      // any orbit or auto-rotation applied in the previous frame.
      camera.position.sub(anchor).multiplyScalar(scale).add(anchor);
      controls.target.sub(anchor).multiplyScalar(scale).add(anchor);

      if (Math.abs(stepped - state.zoomTargetDistance) < Math.max(0.00005, state.zoomTargetDistance * 0.0001)) {
        clearZoomTracking();
      }
    } else {
      clearZoomTracking();
    }
  }

  if (state.customOrbit) {
    updateCustomOrbit(delta);
  } else {
    controls.autoRotate = state.autoRotate && state.hasModel && !state.tween;
    // OrbitControls damps once per frame; scale the factor by frame time so
    // pan and zoom inertia feel the same at any frame rate.
    if (controls.enableDamping) {
      controls.dampingFactor = 1 - Math.pow(1 - orbitBaseDamping, Math.max(delta, 1e-4) * 60);
    }
    controls.update(delta);
  }

  updateCameraClipPlanes();

  if (!state.hasModel) {
    decoGroup.rotation.y += delta * 0.11;
    decoGroup.rotation.x = 0.38 + Math.sin(time * 0.22) * 0.025;
    decoGroup.position.y = 2.15 + Math.sin(time * 0.42) * 0.08;
  }

  if (state.selectedElements.length || state.facadeSelected) {
    selectionEdgeMaterial.opacity = 0.78 + Math.sin(time * 4) * 0.2;
  }

  updateFacadeBlendeHandleAnimation(delta, time);
  updateFacadeBaseHandleAnimation(delta, time);
  updateFacadeWallHandleAnimation(delta, time);
  updateFacadeRoofHandleAnimation(delta, time);
  updateFacadeElevationHandleAnimation(delta, time);
  updateFacadeRotationHandleAnimation(delta, time);

  const viewKey = [
    camera.position.x, camera.position.y, camera.position.z,
    camera.quaternion.x, camera.quaternion.y, camera.quaternion.z, camera.quaternion.w,
    window.innerWidth, window.innerHeight,
  ].map((value) => value.toFixed(5)).join('|');

  if (viewKey !== lastViewKey) {
    lastViewKey = viewKey;
    updateFacadeMarkerScale();
    updateRulerLabels();
    updateBeamBadges();
  }

  updateCameraCoverageTransforms();
  updateCameraFeeds(currentTime);
  if (typeof updateSidewalkHandleAnimation === 'function') updateSidewalkHandleAnimation(delta, time);
  else if (typeof updateSidewalkHandleScale === 'function') updateSidewalkHandleScale();
  renderFrame();
}

const app = {
  loadFiles: handleFiles,
  updateFileHeading,
  createFacadeSnapshot,
  restoreFacadeProject,
  captureFacadeThumbnail,
  setFacadeOpen,
  setLangMenuOpen,
  exitFacadeMode,
  ruler: { exitRulerMode },
  sidewalk: { exitSidewalkMode, clearSidewalkSelection },
};

initLibrary(app);

initGraphicsSettings().catch((error) => {
  console.warn('Graphics settings failed to initialize', error);
});

requestAnimationFrame(animate);


