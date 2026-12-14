
import * as THREE from './core/three.js';
import {
  OrbitControls,
  LineSegments2,
  LineSegmentsGeometry,
  LineMaterial,
  OBJLoader,
  MTLLoader,
  ColladaLoader,
  TGALoader,
  RoomEnvironment,
  EffectComposer,
  RenderPass,
  SSAOPass,
  OutputPass,
} from './core/three.js';

import { state } from './core/state.js';
import { $$, dom } from './core/dom.js';
import {
  REDUCED_MOTION,
  SUPPORTED_FILE,
  IMAGE_FILE,
  INTEGER,
  formatBytes,
  formatDimension,
  baseName,
  formatTriangles,
  groupColor,
} from './core/utils.js';

import { toast } from './ui/toast.js';
import { showLoader, hideLoader, setLoaderStatus, setRing, nextPaint } from './ui/loader.js';
import { language, setLanguage, t, countWord } from './ui/i18n.js';
import { initLibrary } from './library/library-ui.js';
import { idbGet, idbPut, KEYS } from './security/idb.js';

const FACADE_METAL_METALNESS = 0.65;
const FACADE_METAL_ROUGHNESS = 0.12;
const FACADE_METAL_ENV_INTENSITY = 2.2;
const FACADE_ROUGHNESS_STORAGE = 'daeFacadeRoughness';
try {
  const raw = localStorage.getItem(FACADE_ROUGHNESS_STORAGE);
  if (raw !== null && raw !== '') {
    const stored = Number(raw);
    if (Number.isFinite(stored)) {
      state.facadeRoughness = THREE.MathUtils.clamp(stored, 0, 1);
    }
  }
} catch {}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas: dom.canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
} catch (error) {
  dom.fatal.hidden = false;
  throw error;
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(dom.canvas.clientWidth || window.innerWidth, dom.canvas.clientHeight || window.innerHeight, false);
renderer.localClippingEnabled = true;
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x07090d, 22, 90);

const camera = new THREE.PerspectiveCamera(
  40,
  (dom.canvas.clientWidth || window.innerWidth) / (dom.canvas.clientHeight || window.innerHeight),
  0.01,
  10000,
);
camera.position.set(5.4, 3.5, 6.9);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.15, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enableRotate = false;
controls.rotateSpeed = 0.72;
controls.zoomSpeed = 0.9;
controls.panSpeed = 0.72;
controls.screenSpacePanning = true;
controls.minPolarAngle = 0.01;
controls.maxPolarAngle = Math.PI - 0.01;
controls.minDistance = 0.4;
controls.maxDistance = 40;
controls.autoRotate = false;
controls.autoRotateSpeed = 0.65;

scene.environment = (() => {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const texture = pmrem.fromScene(room, 0.04).texture;
  pmrem.dispose();
  room.dispose?.();
  return texture;
})();
scene.environmentIntensity = 1.0;

const hemiLight = new THREE.HemisphereLight(0xaec6ff, 0x090a0d, 0.34);
scene.add(hemiLight);

const keyTarget = new THREE.Object3D();
keyTarget.position.set(0, 1, 0);
scene.add(keyTarget);

const keyLight = new THREE.DirectionalLight(0xfff2e2, 2.0);
keyLight.target = keyTarget;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x7fa8ff, 0.8);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xbfe3ff, 1.45);
scene.add(rimLight);

const modelHolder = new THREE.Group();
scene.add(modelHolder);

const modelSources = new THREE.Group();
modelSources.name = 'Model sources';

const facadeGroup = new THREE.Group();
facadeGroup.name = 'Facade sheets';
scene.add(facadeGroup);

const facadeSelectionGroup = new THREE.Group();
facadeSelectionGroup.name = 'Facade selection';
scene.add(facadeSelectionGroup);

const facadeBaseHandleGroup = new THREE.Group();
facadeBaseHandleGroup.name = 'Facade base handle';
facadeBaseHandleGroup.visible = false;
scene.add(facadeBaseHandleGroup);

const facadeBlendeHandleGroup = new THREE.Group();
facadeBlendeHandleGroup.name = 'Facade blende handles';
facadeBlendeHandleGroup.visible = false;
scene.add(facadeBlendeHandleGroup);

const facadeWallHandleGroup = new THREE.Group();
facadeWallHandleGroup.name = 'Facade wall handles';
facadeWallHandleGroup.visible = false;
scene.add(facadeWallHandleGroup);

const facadeRoofHandleGroup = new THREE.Group();
facadeRoofHandleGroup.name = 'Facade roof handles';
facadeRoofHandleGroup.visible = false;
scene.add(facadeRoofHandleGroup);

const facadeElevationHandleGroup = new THREE.Group();
facadeElevationHandleGroup.name = 'Facade elevation handles';
facadeElevationHandleGroup.visible = false;
scene.add(facadeElevationHandleGroup);

const facadeRotationHandleGroup = new THREE.Group();
facadeRotationHandleGroup.name = 'Facade rotation handles';
facadeRotationHandleGroup.visible = false;
scene.add(facadeRotationHandleGroup);

const hoverHighlightGroup = new THREE.Group();
hoverHighlightGroup.name = 'Hover highlight';
scene.add(hoverHighlightGroup);

const hoverFaceMaterial = new THREE.MeshBasicMaterial({
  color: 0xffb066,
  transparent: true,
  opacity: 0.3,
  side: THREE.DoubleSide,
  depthTest: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});

const hoverFaceOutlineMaterial = new THREE.LineBasicMaterial({
  color: 0xffc17a,
  transparent: true,
  opacity: 0.9,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

let hoverHighlightMesh = null;

const selectionOutline = new THREE.Group();
selectionOutline.visible = false;
selectionOutline.renderOrder = 999;
scene.add(selectionOutline);

const selectionEdgeMaterial = new THREE.LineBasicMaterial({
  color: 0xff8a00,
  transparent: true,
  opacity: 0.95,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const selectionTint = new THREE.Group();
selectionTint.visible = false;
selectionTint.renderOrder = 998;
scene.add(selectionTint);

const selectionTintMaterial = new THREE.MeshBasicMaterial({
  color: 0xff8a00,
  transparent: true,
  opacity: 0.18,
  depthTest: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});

const stageGroup = new THREE.Group();
stageGroup.visible = false;
scene.add(stageGroup);

function makeSidewalkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const context = canvas.getContext('2d');
  context.fillStyle = '#4b5057';
  context.fillRect(0, 0, 512, 512);
  const cells = 4;
  const cell = 512 / cells;

  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const seed = (x * 37 + y * 71) % 17;
      const shade = 112 + (seed % 6) * 5;
      context.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 6})`;
      context.fillRect(x * cell + 3, y * cell + 3, cell - 6, cell - 6);
      context.fillStyle = 'rgba(255,255,255,.07)';
      context.fillRect(x * cell + 4, y * cell + 4, cell - 8, 1.5);
      context.fillStyle = 'rgba(35,38,44,.07)';
      context.fillRect(x * cell + 4, y * cell + cell - 6, cell - 8, 2);
    }
  }

  context.strokeStyle = '#44494f';
  context.lineWidth = 5;
  for (let i = 0; i <= cells; i++) {
    context.beginPath();
    context.moveTo(i * cell, 0);
    context.lineTo(i * cell, 512);
    context.stroke();
    context.beginPath();
    context.moveTo(0, i * cell);
    context.lineTo(512, i * cell);
    context.stroke();
  }

  context.fillStyle = 'rgba(25,28,33,.18)';
  for (let i = 0; i < 1200; i++) {
    const x = (i * 73) % 512;
    const y = (i * 151) % 512;
    context.fillRect(x, y, 1 + (i % 2), 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

const walkGround = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshStandardMaterial({
    map: makeSidewalkTexture(),
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0.35,
  }),
);
walkGround.rotation.x = -Math.PI / 2;
walkGround.position.y = -0.012;
walkGround.visible = false;
walkGround.receiveShadow = true;
scene.add(walkGround);

const walkShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({
    map: makeContactShadowTexture(),
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    toneMapped: false,
  }),
);
walkShadow.rotation.x = -Math.PI / 2;
walkShadow.position.y = -0.004;
walkShadow.visible = false;
walkShadow.renderOrder = 2;
scene.add(walkShadow);

function walkLook(dx, dy) {
  state.walkYaw -= dx * 0.0022;
  state.walkPitch = THREE.MathUtils.clamp(state.walkPitch - dy * 0.0022, -1.45, 1.45);
}

function updateWalk(delta) {
  camera.rotation.set(state.walkPitch, state.walkYaw, 0, 'YXZ');

  let strafe = 0;
  let forwardMove = 0;
  const keys = state.walkKeys;
  if (keys.has('KeyW') || keys.has('ArrowUp')) forwardMove += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) forwardMove -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;

  if (strafe || forwardMove) {
    const length = Math.hypot(strafe, forwardMove);
    strafe /= length;
    forwardMove /= length;
    const forwardX = -Math.sin(state.walkYaw);
    const forwardZ = -Math.cos(state.walkYaw);
    const rightX = Math.cos(state.walkYaw);
    const rightZ = -Math.sin(state.walkYaw);
    const speed = state.walkRun ? 5.2 : 2.6;
    const step = speed * delta;
    camera.position.x += (forwardX * forwardMove + rightX * strafe) * step;
    camera.position.z += (forwardZ * forwardMove + rightZ * strafe) * step;
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -state.walkBounds, state.walkBounds);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, -state.walkBounds, state.walkBounds);
  }

  camera.position.y = state.groundY + 1.8;
}

function resetOrbitMomentum() {
  if (controls._sphericalDelta) controls._sphericalDelta.set(0, 0, 0);
  if (controls._panOffset) controls._panOffset.set(0, 0, 0);
  if ('_scale' in controls) controls._scale = 1;
}

function enterWalkMode() {
  if (!state.hasModel || state.walkMode) return;
  if (state.facadeMode) exitFacadeMode();
  if (state.rulerMode) exitRulerMode();

  state.walkSaved = {
    position: camera.position.clone(),
    quaternion: camera.quaternion.clone(),
    target: controls.target.clone(),
    fov: camera.fov,
    near: camera.near,
    far: camera.far,
    autoRotate: state.autoRotate,
    hideMode: state.hideMode,
    fogColor: scene.fog.color.clone(),
    fogNear: scene.fog.near,
    fogFar: scene.fog.far,
  };

  state.walkMode = true;
  state.walkWasLocked = false;
  state.walkKeys.clear();
  state.walkRun = false;
  state.tween = null;
  state.customOrbit = null;
  clearZoomTracking();
  state.pivotTween = null;

  resetOrbitMomentum();
  controls.enabled = false;
  controls.autoRotate = false;
  state.autoRotate = false;
  setHideMode(false, false);
  clearSelection();

  const direction = new THREE.Vector3(camera.position.x, 0, camera.position.z);
  if (direction.lengthSq() < 0.0001) direction.set(1, 0, 1);
  direction.normalize();
  const halfX = Math.max(state.size.x * 0.5, 0.001);
  const halfZ = Math.max(state.size.z * 0.5, 0.001);
  const edgeX = Math.abs(direction.x) > 1e-6 ? halfX / Math.abs(direction.x) : Infinity;
  const edgeZ = Math.abs(direction.z) > 1e-6 ? halfZ / Math.abs(direction.z) : Infinity;
  const edgeDistance = Math.min(edgeX, edgeZ);
  const distance = edgeDistance + Math.max(3, state.radius * 0.2);
  camera.fov = 70;
  camera.near = 0.05;
  camera.far = Math.max(state.radius * 50, 2000);
  camera.updateProjectionMatrix();
  camera.position.set(direction.x * distance, state.groundY + 1.8, direction.z * distance);
  camera.rotation.order = 'YXZ';
  camera.lookAt(0, state.groundY + Math.min(2.4, Math.max(0.8, state.height * 0.3)), 0);
  const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
  state.walkYaw = euler.y;
  state.walkPitch = euler.x;

  stageGroup.visible = false;
  walkGround.visible = true;
  walkGround.position.y = state.groundY - 0.012;
  walkShadow.visible = !shadowsActive();
  walkShadow.position.y = state.groundY - 0.004;
  walkShadow.scale.set(
    Math.max(state.size.x * 1.16, 1),
    Math.max(state.size.z * 1.16, 1),
    1,
  );
  const groundSize = Math.max(state.radius * 20, 80);
  walkGround.scale.set(groundSize, groundSize, 1);
  const map = walkGround.material.map;
  map.repeat.set(groundSize / 2.4, groundSize / 2.4);
  state.walkBounds = Math.max(groundSize * 0.5 - 2, 5);

  scene.fog.color.set(0x26323c);
  scene.fog.near = groundSize * 0.08;
  scene.fog.far = groundSize * 0.45;

  document.body.classList.add('walk-mode');
  dom.walkHud.setAttribute('aria-hidden', 'false');
  dom.walkLockHint.hidden = false;
  dom.canvas.style.cursor = 'crosshair';
  syncToolbar();

  try {
    const lock = dom.canvas.requestPointerLock?.();
    if (lock && lock.catch) lock.catch(() => {});
  } catch {}
}

function exitWalkMode() {
  if (!state.walkMode) return;

  state.walkMode = false;
  state.walkWasLocked = false;
  state.walkKeys.clear();
  state.walkRun = false;

  if (document.pointerLockElement === dom.canvas) {
    document.exitPointerLock?.();
  }

  const saved = state.walkSaved;
  state.walkSaved = null;

  if (saved) {
    camera.fov = saved.fov;
    camera.near = saved.near;
    camera.far = saved.far;
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    controls.target.copy(saved.target);
    scene.fog.color.copy(saved.fogColor);
    scene.fog.near = saved.fogNear;
    scene.fog.far = saved.fogFar;
    state.autoRotate = saved.autoRotate;
    setHideMode(saved.hideMode, false);
  }

  camera.updateProjectionMatrix();
  resetOrbitMomentum();
  controls.enabled = true;
  controls.autoRotate = false;
  controls.update();

  stageGroup.visible = true;
  if (gridHelper) gridHelper.visible = state.grid;
  walkGround.visible = false;
  walkShadow.visible = false;

  document.body.classList.remove('walk-mode');
  dom.walkHud.setAttribute('aria-hidden', 'true');
  dom.walkLockHint.hidden = true;
  dom.canvas.style.cursor = '';
  syncToolbar();
}

const rulerGroup = new THREE.Group();
rulerGroup.visible = false;
scene.add(rulerGroup);

const rulerLineMaterial = new LineMaterial({
  color: 0x7fe9ff,
  linewidth: 2.2,
  transparent: true,
  opacity: 0.96,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const rulerDimMaterial = new LineMaterial({
  color: 0x7fe9ff,
  linewidth: 1.1,
  transparent: true,
  opacity: 0.38,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

rulerLineMaterial.resolution.set(window.innerWidth, window.innerHeight);
rulerDimMaterial.resolution.set(window.innerWidth, window.innerHeight);

const rulerPointMaterial = new THREE.PointsMaterial({
  color: 0xc4f8ff,
  size: 7,
  sizeAttenuation: false,
  transparent: true,
  opacity: 0.95,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});
