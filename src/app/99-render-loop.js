/* ---------- render loop ---------- */

decoGroup.visible = window.innerWidth > 1180;
syncToolbar();
applyLanguage();
if (new URLSearchParams(location.search).has('debug')) {
  window.__holzDebug = { state, renderer, scene, modelHolder, stageGroup, gridHelper, camera, controls, selectElement, refreshSelectionUI, computeBeamMetrics, beamScreenBounds, beamBadgeNodes, sliceElementSection, minimumAreaRectangle, measureAxis, normalizeVector, perpendicularVector, analyzeElementBox, collectElementVertices, pickFacadePoint, pickFacadeRoofPoint, handleFacadeClick, findFacadeConcreteY, facadeTopAt, facadePurlinProfileHeight, trimFacadeProfileToRange, buildFacadeRow, buildFacadeRoof, buildFacadePurlinProfile, buildFacadePurlinPlane, buildFacadeWallTopProfile, buildFacadeRoofRayProfile, buildFacadePurlinGableProfile, buildFacadeTopClipPlanes, sharpenFacadePurlinProfile, trimFacadeGableProfile, facadeModelSlopeExtent, facadeRoofObjectsForSlope, facadeRoofSupport, facadeRoofEaveShift, facadeRoofFarLength, facadeRoofHasGableFarSide, facadeRoofBeamProfile, facadeRoofProfileSegment, facadeRoofProfileSpan, facadeRoofRidgeCapCenter, createFacadeRoofPurlinSolution, placeFacadeRoof, facadeRoofNormalFromHits, facadeRoofSlope, facadeRoofRearWallLength, createFacadeRoof, refreshFacadeSheets, createFacadeSnapshot, restoreFacadeProject, captureFacadeThumbnail, clearFacadeRows, rebuildFacadeRows, makeRulerHeightResult, THREE };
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
    renderer.render(scene, camera);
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

  if (state.customOrbit) {
    updateCustomOrbit(delta);
  } else {
    controls.autoRotate = state.autoRotate && state.hasModel && !state.tween;
    controls.update(delta);
  }

  if (state.hasModel && state.zoomTargetDistance !== null) {
    const anchor = state.zoomAnchor;
    const startCameraOffset = state.zoomStartCameraOffset;
    const startTargetOffset = state.zoomStartTargetOffset;

    if (anchor && startCameraOffset && startTargetOffset) {
      const current = camera.position.distanceTo(anchor);
      const next = THREE.MathUtils.damp(current, state.zoomTargetDistance, 3.5, delta);
      const stepped = THREE.MathUtils.clamp(next, 1e-6, 1e9);
      const scale = stepped / Math.max(state.zoomStartDistance, 1e-6);

      camera.position.copy(anchor).addScaledVector(startCameraOffset, scale);
      controls.target.copy(anchor).addScaledVector(startTargetOffset, scale);

      if (Math.abs(stepped - state.zoomTargetDistance) < Math.max(0.00005, state.zoomTargetDistance * 0.0001)) {
        clearZoomTracking();
      }
    } else {
      const current = camera.position.distanceTo(controls.target);
      const next = THREE.MathUtils.damp(current, state.zoomTargetDistance, 3.5, delta);
      const stepped = THREE.MathUtils.clamp(next, 1e-6, 1e9);
      const direction = camera.position.clone().sub(controls.target);
      if (direction.lengthSq() > 1e-12) {
        direction.normalize();
        camera.position.copy(controls.target).addScaledVector(direction, stepped);
      }
      if (Math.abs(stepped - state.zoomTargetDistance) < Math.max(0.00005, state.zoomTargetDistance * 0.0001)) {
        clearZoomTracking();
      }
    }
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

  renderer.render(scene, camera);
}

const app = {
  loadFiles: handleFiles,
  createFacadeSnapshot,
  restoreFacadeProject,
  captureFacadeThumbnail,
  setFacadeOpen,
  setLangMenuOpen,
  exitFacadeMode,
  ruler: { exitRulerMode },
};

initLibrary(app);

requestAnimationFrame(animate);


