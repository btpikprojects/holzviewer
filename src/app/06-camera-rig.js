/* ---------- camera rig: library, placement, selection ---------- */

const cameraRigGroup = new THREE.Group();
cameraRigGroup.name = 'Camera rig';
scene.add(cameraRigGroup);

const cameraPlacementRaycaster = new THREE.Raycaster();
const cameraSelectionRaycaster = new THREE.Raycaster();
cameraPlacementRaycaster.layers.enable(1);
cameraSelectionRaycaster.layers.enable(1);
const cameraGroundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const cameraPickProxyMaterial = new THREE.MeshBasicMaterial({ visible: false });

function cameraAddPickProxy(group) {
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  if (bounds.isEmpty()) return null;
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(
      Math.max(size.x, 0.32),
      Math.max(size.y, 0.32),
      Math.max(size.z, 0.32),
    ),
    cameraPickProxyMaterial,
  );
  proxy.name = 'CameraPickProxy';
  proxy.position.copy(center);
  proxy.layers.set(1);
  proxy.castShadow = false;
  proxy.receiveShadow = false;
  proxy.userData.cameraPickProxy = true;
  group.add(proxy);
  return proxy;
}

let cameraPlacementGhost = null;
let cameraPlacementRing = null;
let cameraPlacementGhostMaterials = [];
let cameraPlacementTransform = null;
let cameraPlacementBase = null;
let cameraPlacementClient = null;
let cameraPlacementPress = null;
let cameraSelectedDrag = null;
let cameraSelectionBoxHelper = null;
let cameraApplyingHistory = false;

const CAMERA_AIM_DRAG_RADIANS_PER_PX = 0.009;
const CAMERA_ROLL_DRAG_RADIANS_PER_PX = 0.009;
const CAMERA_ROLL_STEP_RADIANS = Math.PI / 12;

function cameraItemLabel(item) {
  return item?.label?.[language] || item?.label?.ru || item?.productName || '';
}

function cameraItemBadge(item) {
  return item?.badge?.[language] || item?.badge?.ru || item?.kind || '';
}

function cameraItemSummary(item) {
  return item?.summary?.[language] || item?.summary?.ru || '';
}

function cameraItemDimensions(item) {
  return item?.dimensions?.[language] || item?.dimensions?.ru || '';
}

function cameraItemShortSpec(item) {
  if (!item) return '';
  if (item.optics) {
    const decimal = language === 'de' ? ',' : '.';
    const focal = String(item.optics.focalMm).replace('.', decimal);
    return item.id === 'panorama-180' ? `180° · ${focal} mm` : `${focal} mm`;
  }
  return item.id === 'mount-zj130' ? '130 mm' : '140 mm';
}

function cameraAimStep(item) {
  return THREE.MathUtils.degToRad(Number(item?.aim?.step) || 15);
}

function cameraClampAim(item, yaw = 0, pitch = 0) {
  const aim = item?.aim;
  if (!aim) return { yaw: 0, pitch: 0 };
  const panMin = THREE.MathUtils.degToRad(Number.isFinite(aim.panMin) ? aim.panMin : -45);
  const panMax = THREE.MathUtils.degToRad(Number.isFinite(aim.panMax) ? aim.panMax : 45);
  const tiltMin = THREE.MathUtils.degToRad(Number.isFinite(aim.tiltMin) ? aim.tiltMin : -180);
  const tiltMax = THREE.MathUtils.degToRad(Number.isFinite(aim.tiltMax) ? aim.tiltMax : 180);
  return {
    yaw: THREE.MathUtils.clamp(Number(yaw) || 0, panMin, panMax),
    pitch: THREE.MathUtils.clamp(Number(pitch) || 0, tiltMin, tiltMax),
  };
}

function cameraAimReadout(record) {
  const yawDeg = Math.round(THREE.MathUtils.radToDeg(record?.aimYaw || 0));
  const pitchDeg = Math.round(THREE.MathUtils.radToDeg(record?.aimPitch || 0));
  const rollDeg = Math.round(THREE.MathUtils.radToDeg(record?.roll || 0));
  const formatAngle = (value) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)}°`;
  return `PAN ${formatAngle(yawDeg)} · TILT ${formatAngle(pitchDeg)} · ROLL ${formatAngle(rollDeg)}`;
}

// Rotates the whole camera base/model around its local Z axis. Roll is unbounded
// so every camera base can make full 360° turns; aim cameras turn their head
// (or lens) relative to that rotated base.
function cameraApplyModelOrientation(model, item, baseQuaternion, yaw = 0, pitch = 0, roll = 0) {
  if (!model) return;
  const base = baseQuaternion?.isQuaternion ? baseQuaternion : new THREE.Quaternion();
  const rollQuaternion = new THREE.Quaternion().setFromAxisAngle(CAMERA_AXIS_Z, Number(roll) || 0);
  model.quaternion.copy(base).multiply(rollQuaternion).normalize();
  if (item?.aim) cameraApplyModelAim(model, yaw, pitch);
  model.updateMatrixWorld(true);
}

function cameraApplyRecordOrientation(record) {
  if (!record || record.kind !== 'camera') return;
  const item = getCameraItem(record.itemId);
  cameraApplyModelOrientation(
    record.group,
    item,
    record.anchorQuaternion,
    record.aimYaw || 0,
    record.aimPitch || 0,
    record.roll || 0,
  );
}

// Applies a live view change (pan/tilt for aim heads, plus a full base rotation
// around Z for every camera) to the placed model and its dependent helpers.
function cameraApplyViewLive(record, yaw, pitch, roll = record.roll || 0) {
  const item = record ? getCameraItem(record.itemId) : null;
  if (!record || record.kind !== 'camera' || !item) return false;
  const clamped = item.aim ? cameraClampAim(item, yaw, pitch) : { yaw: 0, pitch: 0 };
  const nextRoll = Number(roll) || 0;
  if (Math.abs(clamped.yaw - (record.aimYaw || 0)) < 1e-7
    && Math.abs(clamped.pitch - (record.aimPitch || 0)) < 1e-7
    && Math.abs(nextRoll - (record.roll || 0)) < 1e-7) {
    return false;
  }
  record.aimYaw = clamped.yaw;
  record.aimPitch = clamped.pitch;
  record.roll = nextRoll;
  cameraApplyRecordOrientation(record);
  if (state.cameraSelected === record.id) updateCameraSelectionHelper(record);
  if (state.cameraCoverage) markCameraCoverageDirty(record.id);
  markCameraFeedDirty(record.id);
  updateCameraAimUi(record);
  return true;
}

function cameraApplyRecordAim(record, options = {}) {
  if (!record || record.kind !== 'camera') return;
  const item = getCameraItem(record.itemId);
  if (item?.aim) {
    const clamped = cameraClampAim(item, record.aimYaw, record.aimPitch);
    record.aimYaw = clamped.yaw;
    record.aimPitch = clamped.pitch;
  }
  cameraApplyRecordOrientation(record);
  if (state.cameraSelected === record.id && !options.silent) updateCameraSelectionHelper(record);
  if (state.cameraCoverage && !options.silent) markCameraCoverageDirty(record.id);
}

function cameraRecordFromObject(object) {
  if (!object) return null;
  let node = object;
  while (node) {
    const id = node.userData?.cameraObjectId;
    if (id) return state.cameras.find((record) => record.id === id) || null;
    node = node.parent;
  }
  return null;
}

function cameraRecordById(id) {
  return state.cameras.find((record) => record.id === id) || null;
}

function cameraRecordsOfKind(kind) {
  return state.cameras.filter((record) => record.kind === kind);
}

function cameraRayFromClient(clientX, clientY, raycaster = cameraPlacementRaycaster) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;
  raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  return raycaster;
}

function cameraCollectSurfaceMeshes() {
  const meshes = new Set();
  const addRoot = (root) => {
    if (!root) return;
    if (root.isMesh) meshes.add(root);
    root.traverseVisible?.((child) => {
      if (child.isMesh) meshes.add(child);
    });
  };
  for (const target of elementPickTargets()) addRoot(target);
  facadeGroup.traverseVisible((child) => {
    if (child.isMesh) meshes.add(child);
  });
  return Array.from(meshes);
}

function cameraHitNormal(hit, raycaster) {
  const rayDir = raycaster.ray.direction;
  let normal = null;
  if (hit.face?.normal) {
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
    normal = hit.face.normal.clone().applyMatrix3(normalMatrix);
  }
  if (!normal || normal.lengthSq() < 1e-12) {
    normal = rayDir.clone().negate();
  }
  normal.normalize();
  if (normal.dot(rayDir) > 0) normal.negate();
  return normal;
}

function cameraSurfaceBasis(normal) {
  const z = normal.clone().normalize();
  const y = CAMERA_AXIS_Y.clone().addScaledVector(z, -CAMERA_AXIS_Y.dot(z));
  if (y.lengthSq() < 1e-5) {
    const fallback = new THREE.Vector3(0, 0, -1);
    y.copy(fallback).addScaledVector(z, -fallback.dot(z));
  }
  y.normalize();
  const x = new THREE.Vector3().crossVectors(y, z).normalize();
  const matrix = new THREE.Matrix4().makeBasis(x, y, z);
  return new THREE.Quaternion().setFromRotationMatrix(matrix);
}

function cameraPlacementBaseFromSurface(point, normal) {
  const n = normal.clone().normalize();
  return {
    baseQuaternion: cameraSurfaceBasis(n),
    position: point.clone().addScaledVector(n, 0.004),
    snap: point.clone(),
    normal: n,
    attached: false,
    mountId: null,
  };
}

function cameraPlacementBaseFromMount(mountRecord, item) {
  if (!mountRecord?.group || !item) return null;
  const dock = mountRecord.group.userData?.mountDock;
  if (!dock) return null;
  mountRecord.group.updateMatrixWorld(true);
  const mountPosition = new THREE.Vector3();
  const mountQuaternion = new THREE.Quaternion();
  mountRecord.group.matrixWorld.decompose(mountPosition, mountQuaternion, new THREE.Vector3());

  const isDomeCamera = item.model === 'fisheye' || item.model === 'minidome';
  let localPosition;
  let localQuaternion;
  if (isDomeCamera) {
    localPosition = dock.dome.clone();
    localQuaternion = new THREE.Quaternion().setFromAxisAngle(CAMERA_AXIS_X, Math.PI * 0.5);
  } else {
    localPosition = dock.turret.clone();
    localQuaternion = new THREE.Quaternion();
  }

  const position = localPosition.applyQuaternion(mountQuaternion).add(mountPosition);
  const baseQuaternion = mountQuaternion.clone().multiply(localQuaternion).normalize();
  const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(mountQuaternion).normalize();
  return {
    baseQuaternion,
    position,
    snap: position.clone(),
    normal,
    attached: true,
    mountId: mountRecord.id,
  };
}

function cameraBuildPlacementTransform(base, item, placement) {
  const aim = item?.aim
    ? cameraClampAim(item, placement?.aimYaw || 0, placement?.aimPitch || 0)
    : { yaw: 0, pitch: 0 };
  const roll = Number(placement?.roll) || 0;
  return {
    position: base.position.clone(),
    quaternion: base.baseQuaternion.clone(),
    snap: base.snap.clone(),
    normal: base.normal.clone(),
    attached: base.attached,
    mountId: base.mountId,
    baseQuaternion: base.baseQuaternion.clone(),
    aimYaw: aim.yaw,
    aimPitch: aim.pitch,
    roll,
  };
}

function cameraResolvePlacement(raycaster, item) {
  if (!raycaster || !item) return null;
  const targets = cameraCollectSurfaceMeshes();
  if (item.kind === 'camera') {
    for (const record of state.cameras) {
      if (record.kind !== 'mount') continue;
      record.group.traverseVisible((child) => {
        if (child.isMesh) targets.push(child);
      });
    }
  }
  const hits = cameraPlacementRaycaster.intersectObjects(targets, false);

  for (const hit of hits) {
    const record = cameraRecordFromObject(hit.object);
    if (record) {
      if (record.kind === 'mount' && item.kind === 'camera') {
        const base = cameraPlacementBaseFromMount(record, item);
        if (base) return { kind: 'mount', base, mount: record };
      }
      continue;
    }
    const normal = cameraHitNormal(hit, raycaster);
    return { kind: 'surface', base: cameraPlacementBaseFromSurface(hit.point, normal) };
  }

  const groundY = state.hasModel ? state.groundY : 0;
  cameraGroundPlane.constant = -groundY;
  const groundPoint = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(cameraGroundPlane, groundPoint)) {
    const normal = CAMERA_AXIS_Y.clone();
    return { kind: 'ground', base: cameraPlacementBaseFromSurface(groundPoint, normal) };
  }
  return null;
}

function cameraCreatePlacementGhost(item) {
  const ghost = buildCameraModel(item.model);
  const cloned = new Map();
  ghost.traverse((child) => {
    if (!child.isMesh) return;
    let material = cloned.get(child.material);
    if (!material) {
      material = child.material.clone();
      material.transparent = true;
      material.opacity = 0.58;
      material.depthWrite = false;
      material.envMapIntensity = 1.25;
      material.emissive = new THREE.Color(0x26380b);
      material.emissiveIntensity = 0.42;
      material.needsUpdate = true;
      cloned.set(child.material, material);
    }
    child.material = material;
    child.castShadow = false;
    child.receiveShadow = false;
    child.renderOrder = 1001;
  });

  const ringMaterial = new THREE.MeshBasicMaterial({
    color: 0xd7ff63,
    transparent: true,
    opacity: 0.92,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const ring = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.103, 48), ringMaterial);
  outer.renderOrder = 1004;
  const innerMaterial = ringMaterial.clone();
  innerMaterial.opacity = 0.55;
  const inner = new THREE.Mesh(new THREE.RingGeometry(0.018, 0.024, 28), innerMaterial);
  inner.renderOrder = 1004;
  const tickMaterial = ringMaterial.clone();
  tickMaterial.opacity = 0.7;
  for (let index = 0; index < 4; index += 1) {
    const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.006, 0.018), tickMaterial);
    const angle = (index / 4) * Math.PI * 2;
    tick.position.set(Math.cos(angle) * 0.075, Math.sin(angle) * 0.075, 0);
    tick.rotation.z = angle + Math.PI / 2;
    tick.renderOrder = 1004;
    ring.add(tick);
  }
  ring.add(outer, inner);
  ring.visible = false;

  return { ghost, ring, materials: Array.from(cloned.values()) };
}

function disposeCameraPlacementGhost() {
  if (cameraPlacementGhost) {
    cameraDisposeModel(cameraPlacementGhost);
    cameraPlacementGhost.removeFromParent();
    cameraPlacementGhost = null;
  }
  if (cameraPlacementRing) {
    cameraPlacementRing.traverse((child) => {
      child.geometry?.dispose?.();
      child.material?.dispose?.();
    });
    cameraPlacementRing.removeFromParent();
    cameraPlacementRing = null;
  }
  for (const material of cameraPlacementGhostMaterials) material.dispose?.();
  cameraPlacementGhostMaterials = [];
}

function cameraSelectionCounts() {
  let cameras = 0;
  for (const record of state.cameras) {
    if (record.kind === 'camera') cameras += 1;
  }
  return { total: state.cameras.length, cameras };
}

function updateCameraCounts() {
  const { cameras } = cameraSelectionCounts();
  for (const node of [dom.btnCameraViewCount, dom.cameraLibraryCount]) {
    if (!node) continue;
    node.textContent = String(cameras);
    node.hidden = cameras === 0;
  }
  if (dom.cameraViewMeta) dom.cameraViewMeta.textContent = t('cameraViewMeta', { n: cameras });
  if (dom.btnCameraView) {
    dom.btnCameraView.title = cameras ? `${t('cameraView')} · ${cameras}` : t('cameraView');
  }
}

function updateCameraPlaceHud() {
  if (!dom.cameraPlaceHud) return;
  const placement = state.cameraPlacement;
  if (!placement) return;
  const item = getCameraItem(placement.itemId);
  if (!item) return;
  dom.cameraPlaceTitle.textContent = `${t(item.kind === 'camera' ? 'cameraPlaceCameraTitle' : 'cameraPlaceMountTitle')} · ${cameraItemLabel(item)}`;
  dom.cameraPlaceKeys.innerHTML = item.aim ? t('cameraPlaceKeysAim') : t('cameraPlaceKeys');
  let hint = item.kind === 'camera' ? t('cameraPlaceHint') : t('cameraPlaceHint');
  if (placement.valid && placement.attached) hint = t('cameraPlaceAttachHint');
  else if (!placement.valid) hint = t('cameraPlaceInvalidHint');
  dom.cameraPlaceHint.textContent = hint;
  dom.cameraPlaceHud.classList.toggle('is-invalid', !placement.valid);
}

function updateCameraSelectionHelper(record) {
  if (cameraSelectionBoxHelper) {
    scene.remove(cameraSelectionBoxHelper);
    cameraSelectionBoxHelper.geometry?.dispose?.();
    cameraSelectionBoxHelper.material?.dispose?.();
    cameraSelectionBoxHelper = null;
  }
  if (!record) return;
  record.group.updateMatrixWorld(true);
  const helper = new THREE.BoxHelper(record.group, 0xd7ff63);
  helper.material.transparent = true;
  helper.material.opacity = 0.85;
  helper.material.depthTest = false;
  helper.material.depthWrite = false;
  helper.material.toneMapped = false;
  helper.renderOrder = 1006;
  helper.visible = true;
  scene.add(helper);
  cameraSelectionBoxHelper = helper;
}

function updateCameraSelectionUi() {
  const record = state.cameraSelected ? cameraRecordById(state.cameraSelected) : null;
  if (!record) {
    state.cameraSelected = null;
    document.body.classList.remove('camera-selected');
    dom.cameraSelectionBar?.setAttribute('aria-hidden', 'true');
    updateCameraSelectionHelper(null);
    return;
  }
  document.body.classList.add('camera-selected');
  dom.cameraSelectionBar?.setAttribute('aria-hidden', 'false');
  const item = getCameraItem(record.itemId);
  dom.cameraSelectionLabel.textContent = cameraItemLabel(item);
  const isCamera = record.kind === 'camera';
  if (dom.btnCameraSelectedView) dom.btnCameraSelectedView.hidden = !isCamera;
  dom.btnCameraSelectedViewLabel.textContent = t('cameraSelectedView');
  if (dom.btnCameraSelectedMove) {
    dom.btnCameraSelectedMove.hidden = !isCamera;
    dom.btnCameraSelectedMove.title = t('cameraSelectedMoveHint');
    dom.btnCameraSelectedMove.setAttribute('aria-label', t('cameraSelectedMoveHint'));
  }
  if (dom.btnCameraSelectedMoveLabel) dom.btnCameraSelectedMoveLabel.textContent = t('cameraSelectedMove');
  if (dom.btnCameraSelectedRollLeft) {
    dom.btnCameraSelectedRollLeft.hidden = !isCamera;
    dom.btnCameraSelectedRollLeft.title = t('cameraRollLeft');
    dom.btnCameraSelectedRollLeft.setAttribute('aria-label', t('cameraRollLeft'));
  }
  if (dom.btnCameraSelectedRollRight) {
    dom.btnCameraSelectedRollRight.hidden = !isCamera;
    dom.btnCameraSelectedRollRight.title = t('cameraRollRight');
    dom.btnCameraSelectedRollRight.setAttribute('aria-label', t('cameraRollRight'));
  }
  dom.btnCameraSelectedDeleteLabel.textContent = t('cameraSelectedDelete');
  dom.btnCameraSelectedClose.setAttribute('aria-label', t('cameraSelectedClose'));
  updateCameraSelectionHelper(record);
}

function rotateSelectedCameraRoll(direction) {
  const record = state.cameraSelected ? cameraRecordById(state.cameraSelected) : null;
  if (!record || record.kind !== 'camera') return false;
  const delta = (Number(direction) || 0) * CAMERA_ROLL_STEP_RADIANS;
  recordHistoryAction(t('historyCameraRoll'), () => {
    cameraApplyViewLive(record, record.aimYaw || 0, record.aimPitch || 0, (record.roll || 0) + delta);
  }, { force: true });
  return true;
}

function clearCameraSelection() {
  if (!state.cameraSelected) return;
  state.cameraSelected = null;
  updateCameraSelectionUi();
}

function selectCameraObject(id) {
  const record = cameraRecordById(id);
  if (!record) return false;
  if (state.cameraPlacement) return false;
  if (state.selectedElements.length) clearSelection();
  if (state.facadeSelected) clearFacadeSelection();
  state.cameraSelected = record.id;
  updateCameraSelectionUi();
  return true;
}

function cameraPickPlacedAt(clientX, clientY) {
  const ray = cameraRayFromClient(clientX, clientY, cameraSelectionRaycaster);
  if (!ray) return null;
  const meshes = [];
  for (const record of state.cameras) {
    record.group.traverseVisible((child) => {
      if (child.isMesh) meshes.push(child);
    });
  }
  if (!meshes.length) return null;
  const hits = cameraSelectionRaycaster.intersectObjects(meshes, false);
  if (!hits.length) return null;
  return cameraRecordFromObject(hits[0].object);
}

function handleCameraSceneSelection(clientX, clientY) {
  if (state.viewOnly) return false;
  const record = cameraPickPlacedAt(clientX, clientY);
  if (record) {
    selectCameraObject(record.id);
    return true;
  }
  if (state.cameraSelected) clearCameraSelection();
  return false;
}

function cameraEnsureNextId(id) {
  const match = /^camera-object-(\d+)$/.exec(String(id || ''));
  if (match) state.cameraNextId = Math.max(state.cameraNextId, Number(match[1]) + 1);
}

function placeCameraObject(itemId, transform, options = {}) {
  const item = getCameraItem(itemId);
  if (!item) return null;
  const position = transform?.position?.isVector3
    ? transform.position.clone()
    : new THREE.Vector3().fromArray(transform?.position || [0, 0, 0]);
  const quaternion = transform?.quaternion?.isQuaternion
    ? transform.quaternion.clone()
    : new THREE.Quaternion().fromArray(transform?.quaternion || [0, 0, 0, 1]);

  const group = buildCameraModel(item.model);
  cameraAddPickProxy(group);
  group.position.copy(position);
  group.quaternion.copy(quaternion).normalize();
  group.userData.cameraItemId = item.id;
  group.userData.cameraKind = item.kind;

  const recordId = options.id || `camera-object-${state.cameraNextId++}`;
  cameraEnsureNextId(recordId);
  const aim = item.aim
    ? cameraClampAim(item, options.aimYaw ?? transform?.aimYaw ?? 0, options.aimPitch ?? transform?.aimPitch ?? 0)
    : { yaw: 0, pitch: 0 };
  const roll = Number(options.roll ?? transform?.roll ?? 0) || 0;
  const record = {
    id: recordId,
    itemId: item.id,
    kind: item.kind,
    model: item.model,
    group,
    lensNode: group.userData.lensNode || null,
    attachedTo: options.attachMountId || options.attachedTo || null,
    anchorPosition: position.clone(),
    anchorQuaternion: quaternion.clone(),
    aimYaw: aim.yaw,
    aimPitch: aim.pitch,
    roll,
  };
  group.userData.cameraObjectId = record.id;
  group.traverse((child) => {
    child.userData.cameraObjectId = record.id;
  });

  const shadows = typeof shadowsActive === 'function' ? shadowsActive() : false;
  group.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = shadows;
    child.receiveShadow = shadows;
  });

  cameraRigGroup.add(group);
  cameraApplyRecordOrientation(record);
  state.cameras.push(record);
  if (!cameraApplyingHistory) {
    updateCameraCounts();
    if (state.cameraViewOpen) renderCameraViewUi();
    updateCameraCoverageOverlays();
  }

  if (!options.silent) {
    if (item.kind === 'camera') {
      const attached = Boolean(record.attachedTo);
      toast(
        `${t('cameraPlacedCamera')}${attached ? ` · ${t('cameraMountAttachedHint')}` : ''}`,
        'info',
        6000,
        {
          label: t('cameraPlacedOpenView'),
          onClick: () => openCameraViewWithFocus(record.id),
        },
      );
    } else {
      toast(t('cameraPlacedMount'), 'info', 3200);
    }
  }
  return record;
}

function removeCameraObject(id, options = {}) {
  const index = state.cameras.findIndex((record) => record.id === id);
  if (index < 0) return null;
  const [record] = state.cameras.splice(index, 1);
  if (record.kind === 'mount') {
    for (const other of state.cameras) {
      if (other.attachedTo === record.id) other.attachedTo = null;
    }
  }
  if (state.cameraSelected === id) clearCameraSelection();
  if (state.cameraViewFocusedId === id) state.cameraViewFocusedId = null;
  cameraDisposeModel(record.group);
  record.group.removeFromParent();
  if (!cameraApplyingHistory) {
    updateCameraCounts();
    if (state.cameraViewOpen) renderCameraViewUi();
    updateCameraCoverageOverlays();
  }
  if (!options.silent) {
    toast(
      t(record.kind === 'camera' ? 'cameraDeletedCamera' : 'cameraDeletedMount'),
      'info',
      5200,
      { label: t('undo'), onClick: undoHistory },
    );
  }
  return record;
}

function deleteCameraObject(id) {
  const record = cameraRecordById(id);
  if (!record) return null;
  let removed = null;
  recordHistoryAction(
    t(record.kind === 'camera' ? 'historyCameraDelete' : 'historyCameraDeleteMount'),
    () => {
      removed = removeCameraObject(id);
    },
    { force: true },
  );
  return removed;
}

function deleteSelectedCameraObject() {
  if (state.viewOnly || !state.cameraSelected) return null;
  return deleteCameraObject(state.cameraSelected);
}

function cameraCaptureHistoryState() {
  return state.cameras.map((record) => ({
    id: record.id,
    itemId: record.itemId,
    kind: record.kind,
    model: record.model,
    position: record.group.position.toArray(),
    quaternion: (record.anchorQuaternion || record.group.quaternion).toArray(),
    attachedTo: record.attachedTo || null,
    aimYaw: record.aimYaw || 0,
    aimPitch: record.aimPitch || 0,
    roll: record.roll || 0,
  }));
}

function cameraApplyHistoryState(cameraSnapshot, selectedId) {
  cameraApplyingHistory = true;
  try {
    const desired = Array.isArray(cameraSnapshot) ? cameraSnapshot : [];
    const desiredIds = new Set(desired.map((entry) => entry.id));
    for (const record of state.cameras.slice()) {
      if (!desiredIds.has(record.id)) removeCameraObject(record.id, { silent: true });
    }
    for (const entry of desired) {
      let record = cameraRecordById(entry.id);
      if (!record) {
        record = placeCameraObject(
          entry.itemId,
          { position: entry.position, quaternion: entry.quaternion },
          {
            id: entry.id,
            attachedTo: entry.attachedTo,
            aimYaw: entry.aimYaw,
            aimPitch: entry.aimPitch,
            roll: entry.roll || 0,
            silent: true,
          },
        );
      } else {
        record.group.position.fromArray(entry.position);
        record.group.quaternion.fromArray(entry.quaternion).normalize();
        record.anchorPosition.copy(record.group.position);
        record.anchorQuaternion.copy(record.group.quaternion);
        record.attachedTo = entry.attachedTo || null;
        record.aimYaw = entry.aimYaw || 0;
        record.aimPitch = entry.aimPitch || 0;
        record.roll = entry.roll || 0;
        if (record.kind === 'camera') cameraApplyRecordOrientation(record);
        record.group.visible = true;
        record.group.updateMatrixWorld(true);
      }
    }
    const ordered = [];
    for (const entry of desired) {
      const record = cameraRecordById(entry.id);
      if (record) ordered.push(record);
    }
    state.cameras = ordered;
    if (selectedId && cameraRecordById(selectedId)) {
      state.cameraSelected = selectedId;
      updateCameraSelectionUi();
    } else {
      clearCameraSelection();
    }
    updateCameraCounts();
    if (state.cameraViewOpen) {
      if (state.cameraViewFocusedId && !cameraRecordById(state.cameraViewFocusedId)) {
        state.cameraViewFocusedId = null;
      }
      renderCameraViewUi();
    }
    updateCameraCoverageOverlays();
  } finally {
    cameraApplyingHistory = false;
  }
}

function cancelCameraPlacement() {
  if (!state.cameraPlacement && !cameraPlacementGhost) return;
  const placement = state.cameraPlacement;
  disposeCameraPlacementGhost();
  cameraPlacementTransform = null;
  cameraPlacementBase = null;
  cameraPlacementClient = null;
  cameraPlacementPress = null;
  cameraSelectedDrag = null;
  state.cameraPlacement = null;
  document.body.classList.remove('camera-placing');
  dom.cameraPlaceHud?.classList.remove('is-invalid');
  if (placement?.repositionId) {
    const record = cameraRecordById(placement.repositionId);
    if (record) {
      record.group.visible = true;
      record.group.updateMatrixWorld(true);
      selectCameraObject(record.id);
    }
  }
}

function startCameraPlacement(itemId, options = {}) {
  if (state.viewOnly) return false;
  const item = getCameraItem(itemId);
  if (!item) return false;
  cancelCameraPlacement();
  if (state.cameraLibraryOpen) setCameraLibraryOpen(false);
  if (state.cameraViewOpen) setCameraViewOpen(false);
  if (state.walkMode) exitWalkMode();
  if (state.rulerMode) exitRulerMode();
  if (state.facadeMode) exitFacadeMode();
  if (state.sidewalkMode) exitSidewalkMode();
  if (typeof clearSidewalkSelection === 'function') clearSidewalkSelection();
  if (state.facadeOpen) setFacadeOpen(false);
  clearCameraSelection();
  if (state.selectedElements.length) clearSelection();
  if (state.facadeSelected) clearFacadeSelection();
  if (state.panelOpen) setPanelOpen(false, false);
  if (state.autoRotate) {
    state.autoRotate = false;
    syncToolbar();
  }

  const visuals = cameraCreatePlacementGhost(item);
  cameraPlacementGhost = visuals.ghost;
  cameraPlacementRing = visuals.ring;
  cameraPlacementGhostMaterials = visuals.materials;
  cameraPlacementGhost.visible = false;
  cameraPlacementRing.visible = false;
  scene.add(cameraPlacementGhost);
  scene.add(cameraPlacementRing);

  cameraPlacementTransform = null;
  cameraPlacementClient = null;
  const initialAim = item.aim
    ? cameraClampAim(item, options.initialAimYaw || 0, options.initialAimPitch || 0)
    : { yaw: 0, pitch: 0 };
  state.cameraPlacement = {
    itemId: item.id,
    kind: item.kind,
    roll: Number(options.initialRoll) || 0,
    aimYaw: initialAim.yaw,
    aimPitch: initialAim.pitch,
    valid: false,
    attached: false,
    attachMountId: null,
    repositionId: options.repositionId || null,
    repositionBefore: options.repositionBefore || null,
  };
  document.body.classList.add('camera-placing');
  updateCameraPlaceHud();

  const centerX = dom.canvas.getBoundingClientRect().left + dom.canvas.clientWidth * 0.5;
  const centerY = dom.canvas.getBoundingClientRect().top + dom.canvas.clientHeight * 0.5;
  updateCameraPlacementPreview(centerX, centerY);
  return true;
}

function startCameraReposition(id) {
  const record = cameraRecordById(id);
  const item = record ? getCameraItem(record.itemId) : null;
  if (!record || record.kind !== 'camera' || !item) return false;
  const before = captureHistoryState();
  const started = startCameraPlacement(item.id, {
    repositionId: record.id,
    repositionBefore: before,
    initialAimYaw: record.aimYaw || 0,
    initialAimPitch: record.aimPitch || 0,
    initialRoll: record.roll || 0,
  });
  if (!started) return false;
  const active = cameraRecordById(record.id);
  if (active) {
    active.group.visible = false;
    active.group.updateMatrixWorld(true);
  }
  return true;
}

function applyCameraRecordTransform(record, item, transform) {
  if (!record || !item) return null;
  const position = transform.position?.isVector3
    ? transform.position.clone()
    : new THREE.Vector3().fromArray(transform.position || [0, 0, 0]);
  const quaternion = transform.quaternion?.isQuaternion
    ? transform.quaternion.clone()
    : new THREE.Quaternion().fromArray(transform.quaternion || [0, 0, 0, 1]);
  const aim = item.aim
    ? cameraClampAim(item, transform.aimYaw ?? record.aimYaw ?? 0, transform.aimPitch ?? record.aimPitch ?? 0)
    : { yaw: 0, pitch: 0 };
  const roll = Number(transform.roll ?? record.roll ?? 0) || 0;
  record.group.visible = true;
  record.group.position.copy(position);
  record.attachedTo = transform.attached ? (transform.mountId || null) : null;
  record.anchorPosition.copy(position);
  record.anchorQuaternion.copy(quaternion).normalize();
  record.aimYaw = aim.yaw;
  record.aimPitch = aim.pitch;
  record.roll = roll;
  cameraApplyRecordOrientation(record);
  markCameraFeedDirty(record.id);
  if (state.cameraCoverage) markCameraCoverageDirty(record.id);
  return record;
}

function applyCameraPlacementOrientation(base = cameraPlacementBase) {
  if (!state.cameraPlacement || !cameraPlacementGhost || !base) return false;
  const item = getCameraItem(state.cameraPlacement.itemId);
  if (!item) return false;
  if (item.aim) {
    const clamped = cameraClampAim(item, state.cameraPlacement.aimYaw, state.cameraPlacement.aimPitch);
    state.cameraPlacement.aimYaw = clamped.yaw;
    state.cameraPlacement.aimPitch = clamped.pitch;
  }
  const transform = cameraBuildPlacementTransform(base, item, state.cameraPlacement);
  cameraPlacementTransform = transform;
  state.cameraPlacement.valid = true;
  state.cameraPlacement.attached = transform.attached;
  state.cameraPlacement.attachMountId = transform.mountId;
  cameraPlacementGhost.position.copy(transform.position);
  cameraApplyModelOrientation(
    cameraPlacementGhost,
    item,
    transform.baseQuaternion || transform.quaternion,
    transform.aimYaw,
    transform.aimPitch,
    transform.roll,
  );
  cameraPlacementGhost.visible = true;
  if (cameraPlacementRing) {
    cameraPlacementRing.visible = !transform.attached;
    cameraPlacementRing.position.copy(transform.snap).addScaledVector(transform.normal, 0.008);
    cameraPlacementRing.quaternion.copy(base.baseQuaternion || transform.quaternion);
  }
  updateCameraPlaceHud();
  return true;
}

function updateCameraPlacementPreview(clientX, clientY, options = {}) {
  if (!state.cameraPlacement || !cameraPlacementGhost) return false;
  const item = getCameraItem(state.cameraPlacement.itemId);
  if (!item) return false;
  cameraPlacementClient = { x: clientX, y: clientY };
  let base = options.base || null;
  if (!base) {
    const raycaster = cameraRayFromClient(clientX, clientY);
    const result = raycaster ? cameraResolvePlacement(raycaster, item) : null;
    base = result?.base || null;
  }

  if (!base) {
    cameraPlacementBase = null;
    cameraPlacementTransform = null;
    state.cameraPlacement.valid = false;
    state.cameraPlacement.attached = false;
    state.cameraPlacement.attachMountId = null;
    cameraPlacementGhost.visible = false;
    if (cameraPlacementRing) cameraPlacementRing.visible = false;
    updateCameraPlaceHud();
    return false;
  }

  cameraPlacementBase = base;
  return applyCameraPlacementOrientation(base);
}

function rotateCameraPlacement(deltaSteps, axis = 'yaw') {
  if (!state.cameraPlacement) return;
  const item = getCameraItem(state.cameraPlacement.itemId);
  if (!item) return;
  const step = item.aim ? cameraAimStep(item) : CAMERA_MODEL_YAW_STEP;
  if (item.aim) {
    if (axis === 'pitch') {
      state.cameraPlacement.aimPitch = THREE.MathUtils.clamp(
        (state.cameraPlacement.aimPitch || 0) + deltaSteps * step,
        THREE.MathUtils.degToRad(item.aim.tiltMin),
        THREE.MathUtils.degToRad(item.aim.tiltMax),
      );
    } else if (axis === 'roll') {
      state.cameraPlacement.roll = (Number(state.cameraPlacement.roll) || 0) + deltaSteps * step;
    } else {
      state.cameraPlacement.aimYaw = THREE.MathUtils.clamp(
        (state.cameraPlacement.aimYaw || 0) + deltaSteps * step,
        THREE.MathUtils.degToRad(item.aim.panMin),
        THREE.MathUtils.degToRad(item.aim.panMax),
      );
    }
  } else if (axis === 'yaw' || axis === 'roll') {
    state.cameraPlacement.roll = (Number(state.cameraPlacement.roll) || 0) + deltaSteps * step;
  }
  if (cameraPlacementBase && state.cameraPlacement.valid) {
    applyCameraPlacementOrientation(cameraPlacementBase);
  } else {
    const x = cameraPlacementClient?.x ?? window.innerWidth * 0.5;
    const y = cameraPlacementClient?.y ?? window.innerHeight * 0.5;
    updateCameraPlacementPreview(x, y);
  }
}

function commitCameraPlacement(clientX, clientY) {
  if (!state.cameraPlacement) return null;
  if (typeof clientX === 'number' && typeof clientY === 'number') {
    updateCameraPlacementPreview(clientX, clientY);
  }
  if (!cameraPlacementTransform || !state.cameraPlacement.valid) {
    toast(t('cameraNoSurface'), 'warn', 3200);
    return null;
  }
  const item = getCameraItem(state.cameraPlacement.itemId);
  const placement = state.cameraPlacement;
  const transform = {
    position: cameraPlacementTransform.position.clone(),
    quaternion: cameraPlacementTransform.quaternion.clone(),
    attached: cameraPlacementTransform.attached,
    mountId: cameraPlacementTransform.mountId,
    aimYaw: cameraPlacementTransform.aimYaw,
    aimPitch: cameraPlacementTransform.aimPitch,
    roll: cameraPlacementTransform.roll,
  };
  if (placement.repositionId) {
    const record = cameraRecordById(placement.repositionId);
    const before = placement.repositionBefore;
    cancelCameraPlacement();
    if (!record) return null;
    applyCameraRecordTransform(record, item, transform);
    selectCameraObject(record.id);
    if (state.cameraViewOpen) renderCameraViewUi();
    if (state.cameraCoverage) markCameraCoverageDirty(record.id);
    if (before) recordHistoryStateChange(t('historyCameraMove'), before);
    return record;
  }
  cancelCameraPlacement();
  let record = null;
  recordHistoryAction(
    t(item.kind === 'camera' ? 'historyCameraPlace' : 'historyCameraPlaceMount'),
    () => {
      record = placeCameraObject(item.id, transform, {
        attachMountId: transform.mountId,
        aimYaw: transform.aimYaw,
        aimPitch: transform.aimPitch,
        roll: transform.roll,
      });
      if (record) selectCameraObject(record.id);
    },
    { force: true },
  );
  return record;
}

function resetCameraRigForNewModel() {
  cancelCameraPlacement();
  clearCameraSelection();
  if (state.cameraViewOpen) setCameraViewOpen(false);
  for (const record of state.cameras.slice()) {
    cameraDisposeModel(record.group);
    record.group.removeFromParent();
  }
  state.cameras = [];
  state.cameraSelected = null;
  state.cameraViewFocusedId = null;
  state.cameraCoverage = false;
  document.body.classList.remove('camera-coverage-on');
  updateCameraCounts();
  updateCameraCoverageOverlays();
  if (state.cameraLibraryOpen) renderCameraLibrary();
}

function cameraPointerInsideCanvas(event) {
  return event.target === dom.canvas;
}

function onCameraPlacementPointerDown(event) {
  if (!state.cameraPlacement) return;
  if (event.button !== 0) return;
  // Plain LMB keeps rotating the 3D view (handled by the shared orbit code);
  // Alt+LMB rotates the camera view / roll, and Alt+Shift+LMB only rolls.
  if (!event.altKey) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  updateCameraPlacementPreview(event.clientX, event.clientY);
  const item = getCameraItem(state.cameraPlacement.itemId);
  cameraPlacementPress = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    time: performance.now(),
    moved: false,
    base: cameraPlacementBase,
    mode: item?.aim && !event.shiftKey ? 'aim' : 'roll',
    startAimYaw: Number(state.cameraPlacement.aimYaw) || 0,
    startAimPitch: Number(state.cameraPlacement.aimPitch) || 0,
    startRoll: Number(state.cameraPlacement.roll) || 0,
  };
}

function onCameraPlacementPointerMove(event) {
  if (!state.cameraPlacement) return;
  if (!cameraPointerInsideCanvas(event) && !cameraPlacementPress) return;
  // Let right/middle mouse panning through to OrbitControls while placing.
  if (event.buttons && !(event.buttons & 1)) return;

  const press = cameraPlacementPress;
  if (press && (event.buttons & 1)) {
    if (event.pointerId !== press.id) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!press.moved && Math.hypot(dx, dy) <= 4) return;
    if (!press.moved) {
      press.moved = true;
      press.base = cameraPlacementBase || press.base;
    }
    if (!press.base) return;
    const item = getCameraItem(state.cameraPlacement.itemId);
    if (!item) return;
    if (press.mode === 'aim') {
      const clamped = cameraClampAim(
        item,
        press.startAimYaw - dx * CAMERA_AIM_DRAG_RADIANS_PER_PX,
        press.startAimPitch + dy * CAMERA_AIM_DRAG_RADIANS_PER_PX,
      );
      state.cameraPlacement.aimYaw = clamped.yaw;
      state.cameraPlacement.aimPitch = clamped.pitch;
    } else {
      state.cameraPlacement.roll = press.startRoll - dx * CAMERA_ROLL_DRAG_RADIANS_PER_PX;
    }
    applyCameraPlacementOrientation(press.base);
    return;
  }

  // While a plain LMB drag is orbiting the scene, leave pointer events alone.
  if (event.buttons) return;

  const now = performance.now();
  if (state.cameraPlacementLastHoverAt && now - state.cameraPlacementLastHoverAt < 24) {
    return;
  }
  state.cameraPlacementLastHoverAt = now;
  updateCameraPlacementPreview(event.clientX, event.clientY);
}

function onCameraPlacementPointerLeave() {
  if (!state.cameraPlacement || cameraPlacementPress) return;
  cameraPlacementBase = null;
  cameraPlacementTransform = null;
  state.cameraPlacement.valid = false;
  state.cameraPlacement.attached = false;
  state.cameraPlacement.attachMountId = null;
  if (cameraPlacementGhost) cameraPlacementGhost.visible = false;
  if (cameraPlacementRing) cameraPlacementRing.visible = false;
  updateCameraPlaceHud();
}

function onCameraPlacementPointerUp(event) {
  if (!state.cameraPlacement || !cameraPlacementPress) return;
  if (event.pointerId !== cameraPlacementPress.id) return;
  cameraPlacementPress = null;
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

function onCameraPlacementPointerCancel() {
  cameraPlacementPress = null;
}

function onCameraSelectedPointerDown(event) {
  if (state.cameraPlacement) return;
  if (event.button !== 0 || !event.altKey) return;
  if (!state.cameraSelected) return;
  const record = cameraRecordById(state.cameraSelected);
  const item = record ? getCameraItem(record.itemId) : null;
  if (!record || record.kind !== 'camera' || !item) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  cameraSelectedDrag = {
    pointerId: event.pointerId,
    id: record.id,
    x: event.clientX,
    y: event.clientY,
    moved: false,
    mode: item.aim && !event.shiftKey ? 'aim' : 'roll',
    startYaw: Number(record.aimYaw) || 0,
    startPitch: Number(record.aimPitch) || 0,
    startRoll: Number(record.roll) || 0,
    before: captureHistoryState(),
  };
}

function onCameraSelectedPointerMove(event) {
  const drag = cameraSelectedDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) <= 3) return;
  drag.moved = true;
  event.preventDefault();
  event.stopImmediatePropagation();
  const record = cameraRecordById(drag.id);
  const item = record ? getCameraItem(record.itemId) : null;
  if (!record || record.kind !== 'camera' || !item) return;
  if (drag.mode === 'aim') {
    const clamped = cameraClampAim(
      item,
      drag.startYaw - dx * CAMERA_AIM_DRAG_RADIANS_PER_PX,
      drag.startPitch + dy * CAMERA_AIM_DRAG_RADIANS_PER_PX,
    );
    cameraApplyViewLive(record, clamped.yaw, clamped.pitch, record.roll || 0);
  } else {
    cameraApplyViewLive(
      record,
      record.aimYaw || 0,
      record.aimPitch || 0,
      drag.startRoll - dx * CAMERA_ROLL_DRAG_RADIANS_PER_PX,
    );
  }
}

function onCameraSelectedPointerUp(event) {
  const drag = cameraSelectedDrag;
  if (!drag) return;
  if (event.pointerId !== undefined && event.pointerId !== drag.pointerId) return;
  cameraSelectedDrag = null;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (drag.moved) {
    const label = drag.mode === 'roll' ? t('historyCameraRoll') : t('historyCameraAim');
    recordHistoryStateChange(label, drag.before);
  }
}

function onCameraSelectedPointerCancel(event) {
  if (!cameraSelectedDrag) return;
  if (event?.pointerId !== undefined && event.pointerId !== cameraSelectedDrag.pointerId) return;
  cameraSelectedDrag = null;
}

function ensureCameraThumbnails() {
  if (state.cameraThumbnails) return state.cameraThumbnails;
  if (state.cameraThumbnailsFailed) return null;
  let thumbnailRenderer = null;
  try {
    thumbnailRenderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    thumbnailRenderer.setPixelRatio(1);
    thumbnailRenderer.setSize(440, 230, false);
    thumbnailRenderer.outputColorSpace = THREE.SRGBColorSpace;
    thumbnailRenderer.toneMapping = THREE.NeutralToneMapping;
    thumbnailRenderer.toneMappingExposure = 1.08;
    thumbnailRenderer.setClearColor(0x000000, 0);

    const previewScene = new THREE.Scene();
    previewScene.environment = scene.environment || null;
    previewScene.environmentIntensity = 0.85;
    previewScene.add(new THREE.HemisphereLight(0xf4f8ff, 0x252b34, 1.25));
    const keyLightPreview = new THREE.DirectionalLight(0xfff4e6, 2.5);
    keyLightPreview.position.set(1.6, 2.4, 2.8);
    previewScene.add(keyLightPreview);
    const fillLightPreview = new THREE.DirectionalLight(0x8eb8ff, 1.1);
    fillLightPreview.position.set(-2.2, 0.7, 1.4);
    previewScene.add(fillLightPreview);
    const rimLightPreview = new THREE.DirectionalLight(0xd7ff63, 1.4);
    rimLightPreview.position.set(-1.0, 1.8, -2.4);
    previewScene.add(rimLightPreview);

    const previewCamera = new THREE.PerspectiveCamera(27, 440 / 230, 0.01, 20);
    const map = new Map();
    for (const item of CAMERA_ITEMS) {
      const model = buildCameraModel(item.model);
      previewScene.add(model);
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      if (bounds.isEmpty()) continue;
      const sphere = bounds.getBoundingSphere(new THREE.Sphere());
      const radius = Math.max(sphere.radius, 0.04);
      const direction = new THREE.Vector3(1.08, 0.52, 1.62).normalize();
      const halfFov = THREE.MathUtils.degToRad(previewCamera.fov) * 0.5;
      const distance = (radius / Math.sin(halfFov)) * 1.04;
      previewCamera.position.copy(sphere.center).addScaledVector(direction, distance);
      previewCamera.near = Math.max(distance * 0.01, 0.001);
      previewCamera.far = distance * 12;
      previewCamera.lookAt(sphere.center);
      previewCamera.updateProjectionMatrix();
      thumbnailRenderer.clear();
      thumbnailRenderer.render(previewScene, previewCamera);
      map.set(item.id, thumbnailRenderer.domElement.toDataURL('image/png'));
      previewScene.remove(model);
      cameraDisposeModel(model);
    }
    state.cameraThumbnails = map;
    return map;
  } catch (error) {
    console.warn('Camera thumbnails unavailable', error);
    state.cameraThumbnailsFailed = true;
    return null;
  } finally {
    if (thumbnailRenderer) {
      thumbnailRenderer.dispose();
      thumbnailRenderer.forceContextLoss?.();
    }
  }
}

function renderCameraLibrary() {
  if (!dom.cameraGrid) return;
  const thumbnails = state.cameraThumbnails;
  dom.cameraGrid.textContent = '';
  for (const item of CAMERA_ITEMS) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'camera-card';
    card.dataset.cameraItem = item.id;
    card.dataset.kind = item.kind;
    card.title = item.productName;

    const thumb = document.createElement('span');
    thumb.className = 'camera-card-thumb';
    const thumbnail = thumbnails?.get(item.id);
    if (thumbnail) {
      const image = document.createElement('img');
      image.src = thumbnail;
      image.alt = '';
      image.draggable = false;
      thumb.append(image);
    } else {
      const fallback = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      fallback.setAttribute('class', 'camera-thumb-fallback');
      fallback.setAttribute('viewBox', '0 0 24 24');
      fallback.setAttribute('aria-hidden', 'true');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', '#i-cctv');
      fallback.append(use);
      thumb.append(fallback);
    }

    const badge = document.createElement('span');
    badge.className = 'camera-card-badge';
    badge.textContent = cameraItemBadge(item);
    const short = document.createElement('span');
    short.className = 'camera-card-short';
    short.textContent = cameraItemShortSpec(item);
    thumb.append(badge, short);

    const body = document.createElement('span');
    body.className = 'camera-card-body';
    const label = document.createElement('span');
    label.className = 'camera-card-label';
    label.textContent = cameraItemLabel(item);
    const product = document.createElement('span');
    product.className = 'camera-card-product';
    product.textContent = item.productName;
    const spec = document.createElement('span');
    spec.className = 'camera-card-spec';
    spec.textContent = cameraItemSummary(item);
    const dimensions = document.createElement('span');
    dimensions.className = 'camera-card-dim';
    dimensions.textContent = cameraItemDimensions(item);
    body.append(label, product, spec, dimensions);

    card.append(thumb, body);
    dom.cameraGrid.append(card);
  }
}

function setCameraLibraryOpen(open) {
  if (open && state.viewOnly) return;
  const next = Boolean(open);
  if (state.cameraLibraryOpen === next) {
    if (next) renderCameraLibrary();
    return;
  }
  if (next) {
    cancelCameraPlacement();
    if (state.cameraViewOpen) setCameraViewOpen(false);
    if (state.walkMode) exitWalkMode();
    if (state.rulerMode) exitRulerMode();
    if (state.facadeMode) exitFacadeMode();
    if (state.sidewalkMode) exitSidewalkMode();
    if (typeof clearSidewalkSelection === 'function') clearSidewalkSelection();
    if (state.facadeOpen) setFacadeOpen(false);
    if (state.helpOpen) setHelpOpen(false);
    setSettingsOpen(false);
    setLangMenuOpen(false);
    hideToast();
    ensureCameraThumbnails();
    renderCameraLibrary();
    updateCameraCounts();
  }
  state.cameraLibraryOpen = next;
  document.body.classList.toggle('camera-open', next);
  dom.cameraOverlay?.setAttribute('aria-hidden', String(!next));
  dom.btnCameras?.setAttribute('aria-expanded', String(next));
  dom.btnCameras?.classList.toggle('active', next);
  if (next) {
    requestAnimationFrame(() => dom.btnCameraClose?.focus());
  } else if (dom.btnCameras && document.activeElement === document.body) {
    dom.btnCameras.focus({ preventScroll: true });
  }
}

function toggleCameraLibrary() {
  if (state.cameraLibraryOpen) setCameraLibraryOpen(false);
  else setCameraLibraryOpen(true);
}

function openCameraViewWithFocus(cameraId = null) {
  if (state.cameraLibraryOpen) setCameraLibraryOpen(false);
  setCameraViewOpen(true, { focusId: cameraId });
}

function syncCameraLanguage() {
  if (!dom.btnCameras) return;
  dom.btnCamerasLabel.textContent = t('cameras');
  dom.btnCameras.title = t('cameras');
  dom.btnCameras.setAttribute('aria-label', t('cameras'));
  dom.btnCameraViewLabel.textContent = t('cameraView');
  dom.btnCameraView.title = t('cameraView');
  dom.btnCameraView.setAttribute('aria-label', t('cameraView'));
  dom.btnCameraCoverageLabel.textContent = t('cameraCoverage');
  dom.btnCameraCoverage.title = t('cameraCoverageTitle');
  dom.btnCameraCoverage.setAttribute('aria-label', t('cameraCoverageTitle'));
  dom.cameraTitle.textContent = t('cameraLibraryTitle');
  dom.cameraSubtitle.textContent = t('cameraLibrarySubtitle');
  dom.btnCameraClose.setAttribute('aria-label', t('cameraLibraryClose'));
  dom.btnCameraLibraryViewsLabel.textContent = t('cameraLibraryViews');
  dom.cameraFootHint.textContent = t('cameraLibraryFootHint');
  dom.cameraFootMeta.textContent = t('cameraLibraryFootMeta');
  dom.cameraViewTitle.textContent = t('cameraViewTitle');
  dom.cameraViewSubtitle.textContent = t('cameraViewSubtitle');
  dom.btnCameraViewClose.setAttribute('aria-label', t('cameraViewClose'));
  dom.btnCameraViewAddLabel.textContent = t('cameraViewAdd');
  dom.cameraViewEmptyTitle.textContent = t('cameraViewEmptyTitle');
  dom.cameraViewEmptyText.textContent = t('cameraViewEmptyText');
  dom.btnCameraViewEmptyAdd.textContent = t('cameraViewEmptyAction');
  dom.cameraViewLiveNote.textContent = t('cameraViewLiveNote');
  dom.btnCameraPlaceCancel.textContent = t('cameraPlaceCancel');
  dom.btnCameraSelectedClose.setAttribute('aria-label', t('cameraSelectedClose'));
  if (dom.btnCameraSelectedMoveLabel) dom.btnCameraSelectedMoveLabel.textContent = t('cameraSelectedMove');
  if (dom.btnCameraSelectedMove) {
    dom.btnCameraSelectedMove.title = t('cameraSelectedMoveHint');
    dom.btnCameraSelectedMove.setAttribute('aria-label', t('cameraSelectedMoveHint'));
  }
  if (dom.btnCameraSelectedRollLeft) {
    dom.btnCameraSelectedRollLeft.title = t('cameraRollLeft');
    dom.btnCameraSelectedRollLeft.setAttribute('aria-label', t('cameraRollLeft'));
  }
  if (dom.btnCameraSelectedRollRight) {
    dom.btnCameraSelectedRollRight.title = t('cameraRollRight');
    dom.btnCameraSelectedRollRight.setAttribute('aria-label', t('cameraRollRight'));
  }
  renderCameraLibrary();
  updateCameraCounts();
  updateCameraPlaceHud();
  updateCameraSelectionUi();
  updateCameraCoverageUi();
  if (state.cameraViewOpen) renderCameraViewUi();
  else if (dom.cameraFeeds) renderCameraViewUi();
}

function registerCameraEvents() {
  renderCameraLibrary();
  updateCameraCounts();
  updateCameraSelectionUi();

  dom.btnCameras?.addEventListener('click', toggleCameraLibrary);
  dom.btnCameraClose?.addEventListener('click', () => setCameraLibraryOpen(false));
  dom.cameraOverlay?.addEventListener('click', (event) => {
    if (event.target === dom.cameraOverlay) setCameraLibraryOpen(false);
  });
  dom.cameraGrid?.addEventListener('click', (event) => {
    const card = event.target.closest?.('.camera-card');
    if (!card) return;
    startCameraPlacement(card.dataset.cameraItem);
  });
  dom.btnCameraLibraryViews?.addEventListener('click', () => openCameraViewWithFocus(null));
  dom.btnCameraView?.addEventListener('click', () => {
    if (state.cameraViewOpen) setCameraViewOpen(false);
    else openCameraViewWithFocus(null);
  });
  dom.btnCameraViewClose?.addEventListener('click', () => setCameraViewOpen(false));
  dom.cameraViewOverlay?.addEventListener('click', (event) => {
    if (event.target === dom.cameraViewOverlay) setCameraViewOpen(false);
  });
  dom.btnCameraCoverage?.addEventListener('click', toggleCameraCoverage);
  dom.cameraCoverageClose?.addEventListener('click', () => setCameraCoverage(false));
  registerCameraFeedAimInteractions();
  dom.btnCameraViewAdd?.addEventListener('click', () => {
    setCameraViewOpen(false);
    setCameraLibraryOpen(true);
  });
  dom.btnCameraViewEmptyAdd?.addEventListener('click', () => {
    setCameraViewOpen(false);
    setCameraLibraryOpen(true);
  });
  dom.cameraFeeds?.addEventListener('click', handleCameraFeedsClick);

  dom.btnCameraPlaceCancel?.addEventListener('click', cancelCameraPlacement);
  dom.btnCameraSelectedClose?.addEventListener('click', clearCameraSelection);
  dom.btnCameraSelectedView?.addEventListener('click', () => {
    if (state.cameraSelected && cameraRecordById(state.cameraSelected)?.kind === 'camera') {
      openCameraViewWithFocus(state.cameraSelected);
    }
  });
  dom.btnCameraSelectedMove?.addEventListener('click', () => {
    if (state.cameraSelected) startCameraReposition(state.cameraSelected);
  });
  dom.btnCameraSelectedRollLeft?.addEventListener('click', () => rotateSelectedCameraRoll(-1));
  dom.btnCameraSelectedRollRight?.addEventListener('click', () => rotateSelectedCameraRoll(1));
  dom.btnCameraSelectedDelete?.addEventListener('click', deleteSelectedCameraObject);

  dom.canvas.addEventListener('pointerdown', onCameraPlacementPointerDown, true);
  dom.canvas.addEventListener('pointermove', onCameraPlacementPointerMove, true);
  dom.canvas.addEventListener('pointerleave', onCameraPlacementPointerLeave, true);
  window.addEventListener('pointerup', onCameraPlacementPointerUp, true);
  window.addEventListener('pointercancel', onCameraPlacementPointerCancel, true);
  dom.canvas.addEventListener('pointerdown', onCameraSelectedPointerDown, true);
  window.addEventListener('pointermove', onCameraSelectedPointerMove, true);
  window.addEventListener('pointerup', onCameraSelectedPointerUp, true);
  window.addEventListener('pointercancel', onCameraSelectedPointerCancel, true);
}
