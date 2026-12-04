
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
} from './core/three.js';

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SUPPORTED_FILE = /\.(dae|obj|mtl|png|jpe?g|webp|avif|bmp|gif|tga)$/i;
const IMAGE_FILE = /\.(png|jpe?g|webp|avif|bmp|gif|tga)$/i;
const INTEGER = new Intl.NumberFormat('ru-RU');

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const dom = {
  canvas: $('#scene'),
  fileInput: $('#fileInput'),
  folderInput: $('#folderInput'),
  emptyState: $('#emptyState'),
  loader: $('#loader'),
  loaderFile: $('#loaderFile'),
  loaderStatus: $('#loaderStatus'),
  loaderNote: $('#loaderNote'),
  loaderPct: $('#loaderPct'),
  loaderRing: $('#loaderRing'),
  fileName: $('#fileName'),
  fileSub: $('#fileSub'),
  filebar: $('.filebar'),
  btnFileToggle: $('#btnFileToggle'),
  statTris: $('#statTris'),
  statVerts: $('#statVerts'),
  statMeshes: $('#statMeshes'),
  meshWord: $('#meshWord'),
  dimensions: $('#dimensions'),
  fileWarning: $('#fileWarning'),
  fileWarningText: $('#fileWarningText'),
  elementsPanel: $('#elementsPanel'),
  elementsCount: $('#elementsCount'),
  elementsMeta: $('#elementsMeta'),
  elementsList: $('#elementsList'),
  elementsEmpty: $('#elementsEmpty'),
  elementsSearch: $('#elementsSearch'),
  elementsGroupNote: $('#elementsGroupNote'),
  btnElements: $('#btnElements'),
  btnCloseElements: $('#btnCloseElements'),
  btnShowAllElements: $('#btnShowAllElements'),
  selectionBar: $('#selectionBar'),
  selectionName: $('#selectionName'),
  beamBadges: $('#beamBadges'),
  beamLeaders: $('#beamLeaders'),
  btnHideSelected: $('#btnHideSelected'),
  btnClearSelection: $('#btnClearSelection'),
  btnHideMode: $('#btnHideMode'),
  btnReset: $('#btnReset'),
  btnRotate: $('#btnRotate'),
  btnWire: $('#btnWire'),
  btnGrid: $('#btnGrid'),
  btnRuler: $('#btnRuler'),
  rulerHud: $('#rulerHud'),
  rulerTitle: $('#rulerTitle'),
  rulerValue: $('#rulerValue'),
  rulerComponents: $('#rulerComponents'),
  rulerHint: $('#rulerHint'),
  rulerLabels: $('#rulerLabels'),
  rulerModes: $('#rulerModes'),
  rulerUnits: $('#rulerUnits'),
  btnRulerClose: $('#btnRulerClose'),
  btnRulerClear: $('#btnRulerClear'),
  btnWalk: $('#btnWalk'),
  walkHud: $('#walkHud'),
  walkTitle: $('#walkTitle'),
  walkHelp: $('#walkHelp'),
  walkLockHint: $('#walkLockHint'),
  btnWalkExit: $('#btnWalkExit'),
  walkCrosshair: $('#walkCrosshair'),
  btnShot: $('#btnShot'),
  langSwitch: $('#langSwitch'),
  langCurrent: $('#langCurrent'),
  langMenu: $('#langMenu'),
  langCurrentCode: $('#langCurrentCode'),
  btnHelp: $('#btnHelp'),
  btnHelpLabel: $('#btnHelpLabel'),
  helpOverlay: $('#helpOverlay'),
  helpEyebrow: $('#helpEyebrow'),
  helpTitle: $('#helpTitle'),
  helpSubtitle: $('#helpSubtitle'),
  helpBody: $('#helpBody'),
  btnHelpClose: $('#btnHelpClose'),
  btnHelpDone: $('#btnHelpDone'),
  btnLibrary: $('#btnLibrary'),
  btnLibraryLabel: $('#btnLibraryLabel'),
  libraryOverlay: $('#libraryOverlay'),
  libraryGrid: $('#libraryGrid'),
  libraryEmpty: $('#libraryEmpty'),
  libraryLock: $('#libraryLock'),
  libraryLockTitle: $('#libraryLockTitle'),
  libraryLockText: $('#libraryLockText'),
  libraryUnlockForm: $('#libraryUnlockForm'),
  libraryPassword: $('#libraryPassword'),
  libraryUnlockButton: $('#libraryUnlockButton'),
  libraryRemember: $('#libraryRemember'),
  libraryRememberLabel: $('#libraryRememberLabel'),
  libraryLockError: $('#libraryLockError'),
  libraryTitle: $('#libraryTitle'),
  librarySubtitle: $('#librarySubtitle'),
  libraryEmptyTitle: $('#libraryEmptyTitle'),
  libraryEmptyText: $('#libraryEmptyText'),
  btnLibraryClose: $('#btnLibraryClose'),
  btnFacade: $('#btnFacade'),
  btnFacadeLabel: $('#btnFacadeLabel'),
  facadeOverlay: $('#facadeOverlay'),
  facadeGrid: $('#facadeGrid'),
  facadeTitle: $('#facadeTitle'),
  facadeSubtitle: $('#facadeSubtitle'),
  btnFacadeClose: $('#btnFacadeClose'),
  facadeOffsetOverlay: $('#facadeOffsetOverlay'),
  facadeOffsetForm: $('#facadeOffsetForm'),
  facadeOffsetEyebrow: $('#facadeOffsetEyebrow'),
  facadeOffsetTitle: $('#facadeOffsetTitle'),
  facadeOffsetText: $('#facadeOffsetText'),
  facadeOffsetInput: $('#facadeOffsetInput'),
  facadeOffsetUnit: $('#facadeOffsetUnit'),
  facadeOffsetCancel: $('#facadeOffsetCancel'),
  facadeOffsetApply: $('#facadeOffsetApply'),
  facadeHud: $('#facadeHud'),
  facadeHudText: $('#facadeHudText'),
  facadeHudMeta: $('#facadeHudMeta'),
  btnFacadeSheets: $('#btnFacadeSheets'),
  facadeElementsPanel: $('#facadeElementsPanel'),
  facadeElementsEyebrow: $('#facadeElementsEyebrow'),
  facadeElementsTitle: $('#facadeElementsTitle'),
  facadeElementsCount: $('#facadeElementsCount'),
  facadeElementsMeta: $('#facadeElementsMeta'),
  btnCloseFacadeElements: $('#btnCloseFacadeElements'),
  facadeGroups: $('#facadeGroups'),
  facadeColorOverlay: $('#facadeColorOverlay'),
  facadeColorGrid: $('#facadeColorGrid'),
  facadeColorEyebrow: $('#facadeColorEyebrow'),
  facadeColorTitle: $('#facadeColorTitle'),
  facadeColorSubtitle: $('#facadeColorSubtitle'),
  btnFacadeColorClose: $('#btnFacadeColorClose'),
  facadeCustomLabel: $('#facadeCustomLabel'),
  facadeCustomColor: $('#facadeCustomColor'),
  btnFacadeCustomApply: $('#btnFacadeCustomApply'),
  btnFacadePanelChip: $('#btnFacadePanelChip'),
  facadeChipLabel: $('#facadeChipLabel'),
  facadeChipCount: $('#facadeChipCount'),
  openButtonLabel: $('#openButtonLabel'),
  openFolderLabel: $('#openFolderLabel'),
  chooseFilesLabel: $('#chooseFilesLabel'),
  trisWord: $('#trisWord'),
  vertsWord: $('#vertsWord'),
  dimensionsLabel: $('#dimensionsLabel'),
  hideSelectedLabel: $('#hideSelectedLabel'),
  toast: $('#toast'),
  toastText: $('#toastText'),
  toastAction: $('#toastAction'),
  fatal: $('#fatal'),
};

const state = {
  hasModel: false,
  loading: false,
  autoRotate: !REDUCED_MOTION,
  wireframe: false,
  grid: true,
  materials: new Set(),
  objectUrls: [],
  missingTextures: new Set(),
  radius: 1,
  height: 1,
  size: new THREE.Vector3(1, 1, 1),
  groundY: 0,
  maxPixelRatio: 2,
  tween: null,
  userInteracted: false,
  fileName: '',
  fileSize: 0,
  materialModeKey: 'studioMaterial',
  meshCount: 0,
  warningKind: '',
  warningCount: 0,
  currentModelFile: null,
  currentFiles: null,
  modelType: 'obj',
  materialsIncomplete: false,
  elements: [],
  elementGroups: [],
  elementByObject: null,
  selectedElements: [],
  historyUndo: [],
  historyRedo: [],
  historyLimit: 100,
  hideMode: false,
  rulerMode: false,
  rulerTool: 'points',
  rulerUnit: 'm',
  rulerPoints: [],
  rulerFirstEdge: null,
  rulerResult: null,
  walkMode: false,
  walkWasLocked: false,
  walkSaved: null,
  walkYaw: 0,
  walkPitch: 0,
  walkKeys: new Set(),
  walkRun: false,
  walkBounds: 30,
  walkGround: null,
  zoomTargetDistance: null,
  zoomAnchor: null,
  zoomStartCameraOffset: null,
  zoomStartTargetOffset: null,
  zoomStartDistance: 0,
  customOrbit: null,
  pivotTween: null,
  panelOpen: false,
  panelTouched: false,
  libraryOpen: false,
  libraryManifest: null,
  libraryProjects: [],
  libraryKey: null,
  libraryUnlocked: false,
  libraryUnlocking: false,
  libraryLoading: false,
  libraryDbPromise: null,
  facadeMode: false,
  facadeOpen: false,
  facadeStage: 'first',
  facadeStart: null,
  facadeOffset: 0.07,
  facadeColor: '#c7d0da',
  facadeColorTarget: null,
  facadeColorOpen: false,
  facadeRows: [],
  facadeSheets: [],
  facadeSelected: null,
  facadePanelOpen: false,
  facadeExpandedRows: new Set(),
  helpOpen: false,
  facadeGeometry: null,
  facadeTopXs: [],
  facadeMaterial: null,
  facadeLoadPromise: null,
  facadeTargets: null,
  facadeWallTargets: null,
  facadeConcreteTargets: null,
  facadePurlinTargets: null,
  facadePurlinTopY: null,
  facadePurlinSamples: [],
  facadePurlinAxis: null,
  facadeWallSamples: [],
  facadeMarker: null,
  facadeElement: null,
  facadeElements: [],
  batches: [],
  unbatchedElements: [],
  batchSources: null,
  elementByBatch: null,
};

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
scene.environmentIntensity = 0.4;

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
  walkShadow.visible = true;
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

function makeRulerSurfaceCursorTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const center = size / 2;
  context.clearRect(0, 0, size, size);
  context.lineCap = 'round';
  context.strokeStyle = 'rgba(0, 0, 0, .55)';
  context.lineWidth = 8;
  context.beginPath();
  context.arc(center, center, 20, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 2.5;
  context.beginPath();
  context.arc(center, center, 20, 0, Math.PI * 2);
  context.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeRulerVertexCursorTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const center = size / 2;
  context.clearRect(0, 0, size, size);
  context.lineCap = 'round';
  context.strokeStyle = 'rgba(0, 0, 0, .55)';
  context.lineWidth = 9;
  context.beginPath();
  context.arc(center, center, 25, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 3.5;
  context.beginPath();
  context.arc(center, center, 25, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.arc(center, center, 5, 0, Math.PI * 2);
  context.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeRulerEdgeCursorTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const center = size / 2;
  context.clearRect(0, 0, size, size);
  context.lineCap = 'round';
  context.strokeStyle = 'rgba(0, 0, 0, .55)';
  context.lineWidth = 9;
  context.beginPath();
  context.arc(center, center, 25, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 3.5;
  context.beginPath();
  context.arc(center, center, 25, 0, Math.PI * 2);
  context.stroke();
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(center, center - 9);
  context.lineTo(center, center + 9);
  context.moveTo(center - 9, center);
  context.lineTo(center + 9, center);
  context.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const rulerVertexCursorMaterial = new THREE.SpriteMaterial({
  map: makeRulerVertexCursorTexture(),
  color: 0xa5f3ff,
  transparent: true,
  opacity: 0.95,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const rulerEdgeCursorMaterial = new THREE.SpriteMaterial({
  map: makeRulerEdgeCursorTexture(),
  color: 0xffd166,
  transparent: true,
  opacity: 0.95,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const rulerSurfaceCursorMaterial = new THREE.SpriteMaterial({
  map: makeRulerSurfaceCursorTexture(),
  color: 0x8fa8b5,
  transparent: true,
  opacity: 0.55,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const rulerCursor = new THREE.Sprite(rulerSurfaceCursorMaterial);
rulerCursor.visible = false;
rulerCursor.renderOrder = 1003;
scene.add(rulerCursor);

const rulerPreviewMaterial = new LineMaterial({
  color: 0xffd166,
  linewidth: 3.2,
  transparent: true,
  opacity: 0.92,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});
rulerPreviewMaterial.resolution.set(window.innerWidth, window.innerHeight);

const rulerPreviewPointMaterial = new THREE.PointsMaterial({
  color: 0xffd166,
  size: 6,
  sizeAttenuation: false,
  transparent: true,
  opacity: 0.95,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const rulerPreviewGroup = new THREE.Group();
rulerPreviewGroup.visible = false;
scene.add(rulerPreviewGroup);

const rulerGuideMaterial = new LineMaterial({
  color: 0x7fe9ff,
  linewidth: 1.6,
  transparent: true,
  opacity: 0.7,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});
rulerGuideMaterial.resolution.set(window.innerWidth, window.innerHeight);

const rulerGuideGroup = new THREE.Group();
rulerGuideGroup.visible = false;
scene.add(rulerGuideGroup);

const rulerEdgeCache = new WeakMap();
const rulerLabelNodes = [];
const rulerScreenProjected = new THREE.Vector3();
const rulerScreenForward = new THREE.Vector3();
const rulerScreenToPoint = new THREE.Vector3();
const rulerEdgeLine = new THREE.Line3();
const rulerEdgeClosest = new THREE.Vector3();

function formatRulerDistance(meters) {
  const unit = state.rulerUnit;
  const factor = unit === 'mm' ? 1000 : unit === 'cm' ? 100 : 1;
  const value = meters * factor;
  const absolute = Math.abs(value);
  const digits = unit === 'mm'
    ? (absolute < 10 ? 1 : 0)
    : unit === 'cm'
      ? (absolute < 100 ? 1 : 0)
      : (absolute < 100 ? 3 : 2);
  const label = unit === 'mm' ? t('rulerUnitMm') : unit === 'cm' ? t('rulerUnitCm') : t('rulerUnitM');
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(value)} ${label}`;
}

function formatRulerAngle(degrees) {
  return `${new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(degrees)}°`;
}

function rulerScreenPoint(point, rect) {
  rulerScreenToPoint.copy(point).sub(camera.position);
  camera.getWorldDirection(rulerScreenForward);
  if (rulerScreenToPoint.dot(rulerScreenForward) <= 0) return null;

  rulerScreenProjected.copy(point).project(camera);
  if (rulerScreenProjected.z < -1 || rulerScreenProjected.z > 1) return null;

  return {
    x: rect.left + (rulerScreenProjected.x * 0.5 + 0.5) * rect.width,
    y: rect.top + (-rulerScreenProjected.y * 0.5 + 0.5) * rect.height,
  };
}

function rulerScreenLength(edge, rect) {
  const a = rulerScreenPoint(edge.a, rect);
  const b = rulerScreenPoint(edge.b, rect);
  if (!a || !b) return Infinity;
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pickRulerHitAt(clientX, clientY) {
  if (!state.elements.length) return null;

  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  viewportPointer.set(x, y);
  viewportRaycaster.setFromCamera(viewportPointer, camera);

  const targets = elementPickTargets();
  if (state.facadeRows.length) targets.push(...facadeGroup.children);
  if (!targets.length) return null;

  const hits = viewportRaycaster.intersectObjects(targets, true);
  for (const rawHit of hits) {
    const hit = resolveBatchedHit(rawHit);
    if (!hit.object.isMesh || !hit.face || !hit.object.geometry?.attributes?.position) continue;
    if (!isEffectivelyVisible(hit.object)) continue;
    return hit;
  }
  return null;
}

function snapRulerPointDetailed(hit, clientX, clientY) {
  const mesh = hit.object;
  const position = mesh.geometry?.attributes?.position;
  const face = hit.face;
  if (!position || !face) return { point: hit.point.clone(), kind: 'surface' };

  const rect = dom.canvas.getBoundingClientRect();
  const indices = [face.a, face.b, face.c];
  const vertices = indices.map((index) =>
    new THREE.Vector3().fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld),
  );

  let best = null;
  let bestDistance = 18;
  for (const vertex of vertices) {
    const screen = rulerScreenPoint(vertex, rect);
    if (!screen) continue;
    const distance = Math.hypot(screen.x - clientX, screen.y - clientY);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = vertex;
    }
  }
  if (best) return { point: best, kind: 'vertex' };

  best = null;
  bestDistance = 14;
  let bestEdgeA = null;
  let bestEdgeB = null;
  for (let i = 0; i < 3; i++) {
    const edgeA = vertices[i];
    const edgeB = vertices[(i + 1) % 3];
    rulerEdgeLine.set(edgeA, edgeB);
    rulerEdgeLine.closestPointToPoint(hit.point, true, rulerEdgeClosest);
    const screen = rulerScreenPoint(rulerEdgeClosest, rect);
    if (!screen) continue;
    const distance = Math.hypot(screen.x - clientX, screen.y - clientY);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = rulerEdgeClosest.clone();
      bestEdgeA = edgeA.clone();
      bestEdgeB = edgeB.clone();
    }
  }

  if (best) return { point: best, kind: 'edge', edgeA: bestEdgeA, edgeB: bestEdgeB };
  return { point: hit.point.clone(), kind: 'surface' };
}

function snapRulerPoint(hit, clientX, clientY) {
  return snapRulerPointDetailed(hit, clientX, clientY).point;
}

function getRulerEdges(mesh) {
  const cached = rulerEdgeCache.get(mesh);
  if (cached) return cached;

  const edges = [];
  try {
    const edgeGeometry = new THREE.EdgesGeometry(mesh.geometry, 26);
    const position = edgeGeometry.attributes.position;
    if (position) {
      for (let i = 0; i + 1 < position.count; i += 2) {
        const a = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
        const b = new THREE.Vector3().fromBufferAttribute(position, i + 1).applyMatrix4(mesh.matrixWorld);
        const dir = b.clone().sub(a);
        const length = dir.length();
        if (length < 1e-9) continue;
        dir.divideScalar(length);
        edges.push({ a, b, dir, length });
      }
    }
    edgeGeometry.dispose();
  } catch {
    // geometry without usable edges
  }

  rulerEdgeCache.set(mesh, edges);
  return edges;
}

function expandRulerEdge(best, edges) {
  const direction = best.dir.clone();
  const origin = best.a.clone();
  const tolerance = Math.max(state.radius * 0.0004, 0.0005);
  const bestProjection = best.b.clone().sub(origin).dot(direction);
  let min = Math.min(0, bestProjection);
  let max = Math.max(0, bestProjection);

  const checkPoint = (point) => {
    const relative = point.clone().sub(origin);
    const along = relative.dot(direction);
    const perpendicular = relative.addScaledVector(direction, -along).length();
    return { along, perpendicular };
  };

  for (const edge of edges) {
    if (edge === best) continue;
    if (Math.abs(edge.dir.dot(direction)) < 0.999) continue;

    const a = checkPoint(edge.a);
    const b = checkPoint(edge.b);
    if (a.perpendicular > tolerance || b.perpendicular > tolerance) continue;

    min = Math.min(min, a.along, b.along);
    max = Math.max(max, a.along, b.along);
  }

  return {
    a: origin.clone().addScaledVector(direction, min),
    b: origin.clone().addScaledVector(direction, max),
    dir: direction,
    length: max - min,
  };
}

function findRulerEdge(hit, clientX, clientY) {
  const edges = getRulerEdges(hit.object);
  if (!edges.length) return null;

  const rect = dom.canvas.getBoundingClientRect();
  let best = null;
  let bestWorldDistance = Infinity;

  for (const edge of edges) {
    rulerEdgeLine.set(edge.a, edge.b);
    rulerEdgeLine.closestPointToPoint(hit.point, true, rulerEdgeClosest);
    const screen = rulerScreenPoint(rulerEdgeClosest, rect);
    if (!screen) continue;
    const screenDistance = Math.hypot(screen.x - clientX, screen.y - clientY);
    if (screenDistance > 34) continue;

    const worldDistance = rulerEdgeClosest.distanceTo(hit.point);
    if (worldDistance < bestWorldDistance) {
      bestWorldDistance = worldDistance;
      best = edge;
    }
  }

  return best ? expandRulerEdge(best, edges) : null;
}

function findRulerBeamTop(mesh, point, radius) {
  const position = mesh?.geometry?.attributes?.position;
  if (!position) return point.clone();

  const radiusSq = radius * radius;
  const vertex = new THREE.Vector3();
  let best = null;

  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    const dx = vertex.x - point.x;
    const dz = vertex.z - point.z;
    if (dx * dx + dz * dz > radiusSq) continue;
    if (!best || vertex.y > best.y) best = vertex.clone();
  }

  return best || point.clone();
}

function makeRulerHeightResult(edge, mesh) {
  if (mesh.userData?.facadeSheet) {
    const sheet = mesh.userData.facadeSheet;
    const box = new THREE.Box3().setFromObject(mesh);
    const localX = Number.isFinite(sheet.highLocalX)
      ? sheet.highLocalX
      : (sheet.topRight >= sheet.topLeft ? sheet.width : 0);
    const x = sheet.origin.x + sheet.axisX.x * (sheet.leftOffset + localX);
    const z = sheet.origin.z + sheet.axisX.z * (sheet.leftOffset + localX);
    const topY = Number.isFinite(sheet.visibleTop)
      ? sheet.visibleTop
      : Math.max(sheet.topLeft, sheet.topRight);
    const bottomY = Number.isFinite(sheet.bottomY) ? sheet.bottomY : box.min.y;
    const top = new THREE.Vector3(x, topY, z);
    const bottom = new THREE.Vector3(x, bottomY, z);

    return {
      type: 'height',
      a: bottom.clone(),
      b: top.clone(),
      dims: [{ top, bottom }],
    };
  }

  const vertical = Math.abs(edge.dir.y) >= 0.75;
  const radius = Math.max(edge.length * 0.08, state.radius * 0.015, 0.08);
  const dims = [];

  if (vertical) {
    const top = findRulerBeamTop(mesh, edge.a.y >= edge.b.y ? edge.a : edge.b, radius);
    dims.push({ top, bottom: new THREE.Vector3(top.x, state.groundY, top.z) });
  } else {
    for (const point of [edge.a, edge.b]) {
      const top = findRulerBeamTop(mesh, point, radius);
      dims.push({ top, bottom: new THREE.Vector3(top.x, state.groundY, top.z) });
    }
  }

  return {
    type: 'height',
    a: edge.a.clone(),
    b: edge.b.clone(),
    dims,
  };
}

function closestPointsOnSegments(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1);
  const d2 = q2.clone().sub(p2);
  const r = p1.clone().sub(p2);
  const a = d1.lengthSq();
  const e = d2.lengthSq();
  const f = d2.dot(r);
  const epsilon = 1e-12;
  let s = 0;
  let t = 0;

  if (a <= epsilon && e <= epsilon) {
    s = 0;
    t = 0;
  } else if (a <= epsilon) {
    s = 0;
    t = THREE.MathUtils.clamp(f / e, 0, 1);
  } else {
    const c = d1.dot(r);
    if (e <= epsilon) {
      t = 0;
      s = THREE.MathUtils.clamp(-c / a, 0, 1);
    } else {
      const b = d1.dot(d2);
      const denominator = a * e - b * b;
      s = Math.abs(denominator) > epsilon ? THREE.MathUtils.clamp((b * f - c * e) / denominator, 0, 1) : 0;
      t = (b * s + f) / e;

      if (t < 0) {
        t = 0;
        s = THREE.MathUtils.clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = THREE.MathUtils.clamp((b - c) / a, 0, 1);
      }
    }
  }

  const pointA = p1.clone().addScaledVector(d1, s);
  const pointB = p2.clone().addScaledVector(d2, t);
  return { a: pointA, b: pointB, distance: pointA.distanceTo(pointB) };
}

function rulerLineIntersection(edgeA, edgeB) {
  const directionA = edgeA.dir;
  const directionB = edgeB.dir;
  const dot = directionA.dot(directionB);
  const denominator = 1 - dot * dot;
  if (denominator < 1e-8) return null;

  const w0 = edgeA.a.clone().sub(edgeB.a);
  const d = directionA.dot(w0);
  const e = directionB.dot(w0);
  const s = (dot * e - d) / denominator;
  const t = (e - dot * d) / denominator;

  const pointA = edgeA.a.clone().addScaledVector(directionA, s);
  const pointB = edgeB.a.clone().addScaledVector(directionB, t);
  const distance = pointA.distanceTo(pointB);
  const point = pointA.clone().add(pointB).multiplyScalar(0.5);

  const closestA = new THREE.Vector3();
  const closestB = new THREE.Vector3();
  new THREE.Line3(edgeA.a, edgeA.b).closestPointToPoint(point, true, closestA);
  new THREE.Line3(edgeB.a, edgeB.b).closestPointToPoint(point, true, closestB);

  let rayA = closestA.clone().sub(point);
  let rayB = closestB.clone().sub(point);
  const distA = rayA.length();
  const distB = rayB.length();
  if (distA < 1e-6 && distB < 1e-6) return null;

  if (distA < 1e-6) {
    const farA = edgeA.a.distanceToSquared(point) >= edgeA.b.distanceToSquared(point) ? edgeA.a : edgeA.b;
    rayA = farA.clone().sub(point);
  }
  if (distB < 1e-6) {
    const farB = edgeB.a.distanceToSquared(point) >= edgeB.b.distanceToSquared(point) ? edgeB.a : edgeB.b;
    rayB = farB.clone().sub(point);
  }

  rayA.normalize();
  rayB.normalize();
  const sweep = Math.acos(THREE.MathUtils.clamp(rayA.dot(rayB), -1, 1));
  return { point, distance, rayA, rayB, distA, distB, sweep };
}

function makeRulerAngleResult(edgeA, edgeB) {
  const tolerance = Math.max(state.radius * 0.003, 0.005);
  const endpointsA = [edgeA.a, edgeA.b];
  const endpointsB = [edgeB.a, edgeB.b];
  let vertex = null;
  let va = null;
  let vb = null;
  let closest = null;
  let lineInfo = null;

  outer:
  for (const pa of endpointsA) {
    for (const pb of endpointsB) {
      if (pa.distanceTo(pb) > tolerance) continue;
      vertex = pa.clone().add(pb).multiplyScalar(0.5);
      va = (pa === edgeA.a ? edgeA.b : edgeA.a).clone().sub(vertex);
      vb = (pb === edgeB.a ? edgeB.b : edgeB.a).clone().sub(vertex);
      break outer;
    }
  }

  let angleRad;
  if (vertex) {
    if (va.lengthSq() < 1e-12 || vb.lengthSq() < 1e-12) return null;
    angleRad = Math.acos(THREE.MathUtils.clamp(va.clone().normalize().dot(vb.clone().normalize()), -1, 1));
  } else {
    closest = closestPointsOnSegments(edgeA.a, edgeA.b, edgeB.a, edgeB.b);
    vertex = closest.a.clone().add(closest.b).multiplyScalar(0.5);

    const farA = edgeA.a.distanceToSquared(closest.a) >= edgeA.b.distanceToSquared(closest.a) ? edgeA.a : edgeA.b;
    const farB = edgeB.a.distanceToSquared(closest.b) >= edgeB.b.distanceToSquared(closest.b) ? edgeB.a : edgeB.b;
    va = edgeA.dir.clone().multiplyScalar(edgeA.dir.dot(farA.clone().sub(closest.a)) < 0 ? -1 : 1);
    vb = edgeB.dir.clone().multiplyScalar(edgeB.dir.dot(farB.clone().sub(closest.b)) < 0 ? -1 : 1);

    let dot = va.dot(vb);
    angleRad = Math.acos(THREE.MathUtils.clamp(Math.abs(dot), -1, 1));
    if (dot < 0) vb.negate();

    const line = rulerLineIntersection(edgeA, edgeB);
    if (line && line.distance <= Math.max(state.radius * 0.03, 0.03)) {
      if (line.sweep > 0.02 && line.sweep < Math.PI - 0.02) {
        lineInfo = line;
      }
    }
  }

  va.normalize();
  vb.normalize();

  return {
    type: 'angle',
    edgeA: { a: edgeA.a.clone(), b: edgeA.b.clone(), length: edgeA.length, dir: edgeA.dir.clone() },
    edgeB: { a: edgeB.a.clone(), b: edgeB.b.clone(), length: edgeB.length, dir: edgeB.dir.clone() },
    vertex: vertex.clone(),
    va,
    vb,
    angle: THREE.MathUtils.radToDeg(angleRad),
    gap: closest ? closest.distance : 0,
    gapA: closest ? closest.a.clone() : null,
    gapB: closest ? closest.b.clone() : null,
    line: lineInfo,
  };
}

function drawRulerPendingEdge() {
  clearRulerGraphics();
  const edge = state.rulerFirstEdge;
  if (!edge) return;

  rulerLineMaterial.resolution.set(window.innerWidth, window.innerHeight);
  rulerDimMaterial.resolution.set(window.innerWidth, window.innerHeight);
  rulerGroup.visible = true;

  const bright = [];
  const viewDirection = camera.getWorldDirection(new THREE.Vector3());
  const tickSize = Math.max(state.radius * 0.012, 0.008);

  pushRulerSegment(bright, edge.a, edge.b);
  pushRulerTick(bright, edge.a, edge.dir, tickSize, viewDirection);
  pushRulerTick(bright, edge.b, edge.dir, tickSize, viewDirection);
  addRulerLines(bright, []);
  addRulerMarkers([edge.a, edge.b]);

  const midpoint = edge.a.clone().add(edge.b).multiplyScalar(0.5);
  addRulerLabel(midpoint, '1', 0, -16);
  updateRulerLabels();
}

function clearRulerGraphics() {
  for (const child of rulerGroup.children.slice()) {
    rulerGroup.remove(child);
    child.geometry?.dispose?.();
  }
  rulerGroup.visible = false;
  rulerLabelNodes.length = 0;
  dom.rulerLabels.replaceChildren();
}

function pushRulerSegment(target, a, b) {
  target.push(a.x, a.y, a.z, b.x, b.y, b.z);
}

function pushRulerTick(target, point, direction, size, viewDirection) {
  const tick = new THREE.Vector3().crossVectors(direction, viewDirection);
  if (tick.lengthSq() < 1e-10) tick.set(1, 0, 0);
  tick.normalize().multiplyScalar(size);
  pushRulerSegment(target, point.clone().sub(tick), point.clone().add(tick));
}

function addRulerLines(bright, dim) {
  for (const [positions, material] of [[bright, rulerLineMaterial], [dim, rulerDimMaterial]]) {
    if (!positions.length) continue;
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(positions);
    const line = new LineSegments2(geometry, material);
    line.renderOrder = 1001;
    line.frustumCulled = false;
    rulerGroup.add(line);
  }
}

function addRulerMarkers(points) {
  if (!points.length) return;
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const markers = new THREE.Points(geometry, rulerPointMaterial);
  markers.renderOrder = 1002;
  markers.frustumCulled = false;
  rulerGroup.add(markers);
}

function addRulerLabel(position, text, offsetX = 0, offsetY = -16) {
  const element = document.createElement('div');
  element.className = 'ruler-label';
  element.textContent = text;
  dom.rulerLabels.append(element);
  rulerLabelNodes.push({ element, position: position.clone(), offsetX, offsetY });
}

let rulerHoverLastAt = 0;

function hideRulerCursor() {
  rulerCursor.visible = false;
  clearHoverHighlight();
  hideRulerPointGuide();

  if (state.rulerMode && state.rulerTool === 'points' && dom.rulerHint) {
    dom.rulerHint.textContent = state.rulerPoints.length ? t('rulerPickSecond') : t('rulerPickFirst');
  }
}

function clearRulerPointGuide() {
  for (const child of rulerGuideGroup.children.slice()) {
    rulerGuideGroup.remove(child);
    child.geometry?.dispose?.();
  }
  rulerGuideGroup.visible = false;
}

function hideRulerPointGuide() {
  rulerGuideGroup.visible = false;
}

function updateRulerPointGuide(point) {
  if (!state.rulerMode || state.rulerTool !== 'points' || state.rulerPoints.length !== 1) {
    hideRulerPointGuide();
    return;
  }

  const start = state.rulerPoints[0];
  if (start.distanceToSquared(point) < 1e-10) {
    hideRulerPointGuide();
    return;
  }

  clearRulerPointGuide();
  rulerGuideGroup.visible = true;
  rulerGuideMaterial.resolution.set(window.innerWidth, window.innerHeight);

  const geometry = new LineSegmentsGeometry();
  geometry.setPositions([
    start.x, start.y, start.z,
    point.x, point.y, point.z,
  ]);
  const line = new LineSegments2(geometry, rulerGuideMaterial);
  line.renderOrder = 1000;
  line.frustumCulled = false;
  rulerGuideGroup.add(line);
}

function showRulerEdgeLine(edgeA, edgeB) {
  clearRulerEdgePreviewGraphics();
  rulerPreviewGroup.visible = true;
  rulerPreviewMaterial.resolution.set(window.innerWidth, window.innerHeight);

  const lineGeometry = new LineSegmentsGeometry();
  lineGeometry.setPositions([
    edgeA.x, edgeA.y, edgeA.z,
    edgeB.x, edgeB.y, edgeB.z,
  ]);
  const line = new LineSegments2(lineGeometry, rulerPreviewMaterial);
  line.renderOrder = 1001;
  line.frustumCulled = false;
  rulerPreviewGroup.add(line);

  const pointsGeometry = new THREE.BufferGeometry().setFromPoints([edgeA, edgeB]);
  const points = new THREE.Points(pointsGeometry, rulerPreviewPointMaterial);
  points.renderOrder = 1002;
  points.frustumCulled = false;
  rulerPreviewGroup.add(points);
}

function positionRulerCursor(point) {
  rulerCursor.visible = true;
  rulerCursor.position.copy(point);

  const distance = camera.position.distanceTo(point);
  const worldPerPixel = (2 * Math.max(distance, 1e-6) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
    / Math.max(window.innerHeight, 1);
  const size = worldPerPixel * 34;
  rulerCursor.scale.set(size, size, 1);
}

function updateRulerCursor(clientX, clientY) {
  if (!state.rulerMode || state.rulerTool !== 'points') {
    hideRulerCursor();
    return;
  }

  const hit = pickRulerHitAt(clientX, clientY);
  if (!hit) {
    hideRulerCursor();
    return;
  }

  const snapped = snapRulerPointDetailed(hit, clientX, clientY);
  highlightHitFace(hit);
  positionRulerCursor(snapped.point);

  if (snapped.kind === 'edge') {
    rulerCursor.material = rulerEdgeCursorMaterial;
    clearRulerEdgePreviewGraphics();
  } else if (snapped.kind === 'vertex') {
    rulerCursor.material = rulerVertexCursorMaterial;
    clearRulerEdgePreviewGraphics();
  } else {
    rulerCursor.material = rulerSurfaceCursorMaterial;
    clearRulerEdgePreviewGraphics();
  }

  updateRulerPointGuide(snapped.point);

  if (state.rulerPoints.length === 1 && dom.rulerHint) {
    const distance = state.rulerPoints[0].distanceTo(snapped.point);
    if (distance > 1e-6) {
      dom.rulerHint.textContent = String.fromCharCode(0x2192) + ' ' + formatRulerDistance(distance);
    }
  }
}

function clearRulerEdgePreviewGraphics() {
  for (const child of rulerPreviewGroup.children.slice()) {
    rulerPreviewGroup.remove(child);
    child.geometry?.dispose?.();
  }
  rulerPreviewGroup.visible = false;
}

function hideRulerEdgePreview() {
  rulerPreviewGroup.visible = false;
  rulerCursor.visible = false;
  clearHoverHighlight();
}

function updateRulerEdgePreview(clientX, clientY) {
  if (!state.rulerMode || state.rulerTool === 'points') {
    hideRulerEdgePreview();
    return;
  }

  const hit = pickRulerHitAt(clientX, clientY);
  if (!hit) {
    hideRulerEdgePreview();
    return;
  }

  const edge = findRulerEdge(hit, clientX, clientY);
  if (!edge) {
    hideRulerEdgePreview();
    return;
  }

  highlightHitFace(hit);
  showRulerEdgeLine(edge.a, edge.b);

  const closest = new THREE.Vector3();
  new THREE.Line3(edge.a, edge.b).closestPointToPoint(hit.point, true, closest);
  positionRulerCursor(closest);
  rulerCursor.material = rulerEdgeCursorMaterial;
}

function updateRulerLabels() {
  if (!rulerLabelNodes.length) return;

  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.getWorldDirection(rulerScreenForward);

  for (const label of rulerLabelNodes) {
    const toPoint = rulerScreenToPoint.copy(label.position).sub(camera.position);
    if (toPoint.dot(rulerScreenForward) <= 0) {
      label.element.style.display = 'none';
      continue;
    }

    rulerScreenProjected.copy(label.position).project(camera);
    const x = (rulerScreenProjected.x * 0.5 + 0.5) * width;
    const y = (-rulerScreenProjected.y * 0.5 + 0.5) * height;
    if (x < -100 || x > width + 100 || y < -50 || y > height + 50) {
      label.element.style.display = 'none';
      continue;
    }

    const flip = label.offsetX > 0 && x > width * 0.72 ? -1 : 1;
    label.element.style.display = '';
    label.element.style.left = `${x + label.offsetX * flip}px`;
    label.element.style.top = `${y + label.offsetY}px`;
  }
}

function drawRulerPending() {
  clearRulerPointGuide();
  clearRulerGraphics();
  const point = state.rulerPoints[0];
  if (!point) return;

  rulerGroup.visible = true;
  addRulerMarkers([point]);
  addRulerLabel(point, 'A', 0, -16);
  updateRulerLabels();
}

function drawRulerResult() {
  clearRulerPointGuide();
  clearRulerGraphics();
  const result = state.rulerResult;
  if (!result) return;

  rulerLineMaterial.resolution.set(window.innerWidth, window.innerHeight);
  rulerDimMaterial.resolution.set(window.innerWidth, window.innerHeight);
  rulerGroup.visible = true;
  const bright = [];
  const dim = [];
  const markers = [];
  const labels = [];
  const viewDirection = camera.getWorldDirection(new THREE.Vector3());
  const tickSize = Math.max(state.radius * 0.012, 0.008);

  if (result.type === 'points' || result.type === 'beam') {
    const direction = result.b.clone().sub(result.a);
    const length = direction.length();
    if (length > 1e-9) direction.divideScalar(length);

    pushRulerSegment(bright, result.a, result.b);
    pushRulerTick(bright, result.a, direction, tickSize, viewDirection);
    pushRulerTick(bright, result.b, direction, tickSize, viewDirection);
    markers.push(result.a, result.b);

    const midpoint = result.a.clone().add(result.b).multiplyScalar(0.5);
    const prefix = result.type === 'beam' ? 'L ' : '';
    labels.push({ position: midpoint, text: prefix + formatRulerDistance(length), offsetX: 0, offsetY: -18 });
  } else if (result.type === 'height') {
    pushRulerSegment(dim, result.a, result.b);

    for (let i = 0; i < result.dims.length; i++) {
      const item = result.dims[i];
      const direction = new THREE.Vector3(0, 1, 0);
      const value = Math.max(0, item.top.y - item.bottom.y);

      pushRulerSegment(bright, item.top, item.bottom);
      pushRulerTick(bright, item.top, direction, tickSize, viewDirection);
      pushRulerTick(bright, item.bottom, direction, tickSize, viewDirection);
      markers.push(item.top, item.bottom);

      const midpoint = item.top.clone().add(item.bottom).multiplyScalar(0.5);
      const prefix = result.dims.length > 1 ? (i === 0 ? 'H₁ ' : 'H₂ ') : 'H ';
      labels.push({
        position: midpoint,
        text: prefix + formatRulerDistance(value),
        offsetX: result.dims.length > 1 && i === 1 ? -18 : 18,
        offsetY: 0,
      });
    }

    if (result.dims.length > 1) {
      pushRulerSegment(dim, result.dims[0].bottom, result.dims[1].bottom);
    }
  } else if (result.type === 'angle') {
    pushRulerSegment(bright, result.edgeA.a, result.edgeA.b);
    pushRulerSegment(bright, result.edgeB.a, result.edgeB.b);
    markers.push(result.edgeA.a, result.edgeA.b, result.edgeB.a, result.edgeB.b);

    const angleRad = THREE.MathUtils.degToRad(result.angle);
    const gapThreshold = Math.max(state.radius * 0.002, 0.005);

    if (result.line) {
      const line = result.line;
      const radius = Math.max(Math.max(line.distA, line.distB), 1e-4);
      const normal = new THREE.Vector3().crossVectors(line.rayA, line.rayB);

      if (normal.lengthSq() > 1e-10) {
        normal.normalize();
        const steps = 36;
        let previous = line.point.clone().addScaledVector(line.rayA, radius);

        for (let i = 1; i <= steps; i++) {
          const rotation = new THREE.Quaternion().setFromAxisAngle(normal, line.sweep * (i / steps));
          const direction = line.rayA.clone().applyQuaternion(rotation).normalize();
          const point = line.point.clone().addScaledVector(direction, radius);
          pushRulerSegment(bright, previous, point);
          previous = point;
        }

        markers.push(
          line.point,
          line.point.clone().addScaledVector(line.rayA, radius),
          line.point.clone().addScaledVector(line.rayB, radius),
        );

        const middleRotation = new THREE.Quaternion().setFromAxisAngle(normal, line.sweep * 0.5);
        const middleDirection = line.rayA.clone().applyQuaternion(middleRotation).normalize();
        labels.push({
          position: line.point.clone().addScaledVector(middleDirection, radius * 1.12),
          text: formatRulerAngle(result.angle),
          offsetX: 0,
          offsetY: 0,
        });
      }
    } else if (result.gap > gapThreshold && result.gapA && result.gapB) {
      const chord = result.gapB.clone().sub(result.gapA);
      const gap = chord.length();
      const midpoint = result.gapA.clone().add(result.gapB).multiplyScalar(0.5);
      const chordDirection = chord.divideScalar(Math.max(gap, 1e-9));
      const farA = result.edgeA.a.distanceToSquared(result.gapA) >= result.edgeA.b.distanceToSquared(result.gapA)
        ? result.edgeA.a
        : result.edgeA.b;
      const farB = result.edgeB.a.distanceToSquared(result.gapB) >= result.edgeB.b.distanceToSquared(result.gapB)
        ? result.edgeB.a
        : result.edgeB.b;

      let bulge = farA.clone().sub(result.gapA).normalize()
        .add(farB.clone().sub(result.gapB).normalize());
      bulge.addScaledVector(chordDirection, -bulge.dot(chordDirection));

      if (bulge.lengthSq() < 1e-8) {
        const screenUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
        bulge = screenUp.clone().negate();
        bulge.addScaledVector(chordDirection, -bulge.dot(chordDirection));

        if (bulge.lengthSq() < 1e-8) {
          const screenRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
          bulge = screenRight.addScaledVector(chordDirection, -screenRight.dot(chordDirection));
        }
      }

      bulge.normalize();
      const halfGap = gap / 2;
      const sweep = THREE.MathUtils.degToRad(120);
      const radius = halfGap / Math.sin(sweep / 2);
      const centerOffset = halfGap / Math.tan(sweep / 2);
      const arcCenter = midpoint.clone().addScaledVector(bulge, -centerOffset);
      const steps = 36;
      let previous = null;

      for (let i = 0; i <= steps; i++) {
        const angle = -sweep / 2 + sweep * (i / steps);
        const point = arcCenter.clone()
          .addScaledVector(bulge, Math.cos(angle) * radius)
          .addScaledVector(chordDirection, Math.sin(angle) * radius);
        if (previous) pushRulerSegment(bright, previous, point);
        previous = point;
      }

      markers.push(result.gapA, result.gapB);
      labels.push({
        position: arcCenter.clone().addScaledVector(bulge, radius * 1.12),
        text: formatRulerAngle(result.angle),
        offsetX: 0,
        offsetY: 0,
      });
    } else {
      const rect = dom.canvas.getBoundingClientRect();
      const screenA = rulerScreenLength(result.edgeA, rect);
      const screenB = rulerScreenLength(result.edgeB, rect);
      const shortestScreen = Math.min(screenA, screenB);
      const shortest3D = Math.min(result.edgeA.length, result.edgeB.length);
      const vertexDistance = camera.position.distanceTo(result.vertex);
      const worldPerPixel = (2 * Math.max(vertexDistance, 1e-6) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
        / Math.max(window.innerHeight, 1);
      const radiusFromScreen = Number.isFinite(shortestScreen)
        ? shortestScreen * 0.35 * worldPerPixel
        : shortest3D * 0.18;
      const radius = Math.max(
        Math.min(radiusFromScreen, shortest3D * 0.45, state.radius * 0.07),
        0.000001,
      );
      const axis = new THREE.Vector3().crossVectors(result.va, result.vb);

      if (angleRad > 0.03 && angleRad < Math.PI - 0.03 && axis.lengthSq() > 1e-10) {
      axis.normalize();
      const start = result.va.clone();
      const steps = 30;
      let previous = result.vertex.clone().addScaledVector(start, radius);

      for (let i = 1; i <= steps; i++) {
        const rotation = new THREE.Quaternion().setFromAxisAngle(axis, angleRad * (i / steps));
        const direction = start.clone().applyQuaternion(rotation).normalize();
        const point = result.vertex.clone().addScaledVector(direction, radius);
        pushRulerSegment(bright, previous, point);
        previous = point;
      }

      const middleRotation = new THREE.Quaternion().setFromAxisAngle(axis, angleRad * 0.5);
      const middleDirection = start.clone().applyQuaternion(middleRotation).normalize();
      labels.push({
        position: result.vertex.clone().addScaledVector(middleDirection, radius * 1.35),
        text: formatRulerAngle(result.angle),
        offsetX: 0,
        offsetY: 0,
      });
      } else {
        labels.push({
          position: result.vertex.clone(),
          text: formatRulerAngle(result.angle),
          offsetX: 18,
          offsetY: -18,
        });
      }
    }
  }

  addRulerLines(bright, dim);
  addRulerMarkers(markers);
  for (const label of labels) {
    addRulerLabel(label.position, label.text, label.offsetX, label.offsetY);
  }
  updateRulerLabels();
}

function updateRulerUI() {
  if (!dom.rulerValue || !dom.rulerHint) return;

  dom.rulerValue.textContent = '—';
  dom.rulerComponents.textContent = '';
  let hint = '';

  if (!state.hasModel) {
    hint = '';
  } else if (state.rulerTool === 'points') {
    if (state.rulerResult?.type === 'points') {
      const { a, b } = state.rulerResult;
      dom.rulerValue.textContent = formatRulerDistance(state.rulerResult.distance);
      dom.rulerComponents.textContent =
        `DY ${formatRulerDistance(Math.abs(b.y - a.y))} · DZ ${formatRulerDistance(Math.abs(b.z - a.z))}`;
    } else {
      hint = state.rulerPoints.length ? t('rulerPickSecond') : t('rulerPickFirst');
    }
  } else if (state.rulerTool === 'beam') {
    if (state.rulerResult?.type === 'beam') {
      dom.rulerValue.textContent = `L ${formatRulerDistance(state.rulerResult.distance)}`;
    } else {
      hint = t('rulerPickBeam');
    }
  } else if (state.rulerTool === 'height') {
    if (state.rulerResult?.type === 'height') {
      const values = state.rulerResult.dims.map((item) => Math.max(0, item.top.y - item.bottom.y));
      dom.rulerValue.textContent = values.length > 1
        ? `H₁ ${formatRulerDistance(values[0])} · H₂ ${formatRulerDistance(values[1])}`
        : `H ${formatRulerDistance(values[0])}`;
    } else {
      hint = t('rulerPickBeam');
    }
  } else if (state.rulerTool === 'angle') {
    if (state.rulerResult?.type === 'angle') {
      dom.rulerValue.textContent = `∠ ${formatRulerAngle(state.rulerResult.angle)}`;
    } else if (state.rulerFirstEdge) {
      hint = t('rulerPickSecondEdge');
    } else {
      hint = t('rulerPickBeam');
    }
  }

  dom.rulerHint.textContent = hint;
  const angleMode = state.rulerTool === 'angle';
  dom.rulerUnits.classList.toggle('is-muted', angleMode);

  document.querySelectorAll('[data-ruler-mode]').forEach((button) => {
    const active = button.dataset.rulerMode === state.rulerTool;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('[data-ruler-unit]').forEach((button) => {
    const active = button.dataset.rulerUnit === state.rulerUnit;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
    button.disabled = angleMode;
  });
}

function setRulerTool(tool) {
  if (!['points', 'beam', 'height', 'angle'].includes(tool)) return;
  hideRulerCursor();
  hideRulerEdgePreview();
  state.rulerTool = tool;
  state.rulerPoints = [];
  state.rulerFirstEdge = null;
  state.rulerResult = null;
  clearRulerGraphics();
  updateRulerUI();
}

function setRulerUnit(unit) {
  if (!['mm', 'cm', 'm'].includes(unit) || state.rulerTool === 'angle') return;
  state.rulerUnit = unit;
  try { localStorage.setItem('daeRulerUnit', unit); } catch {}
  if (state.rulerResult) drawRulerResult();
  else if (state.rulerPoints.length) drawRulerPending();
  updateRulerUI();
}

function rulerHasSelection() {
  return Boolean(state.rulerResult || state.rulerPoints.length || state.rulerFirstEdge);
}

function resetRulerMeasurement() {
  hideRulerCursor();
  hideRulerEdgePreview();
  state.rulerPoints = [];
  state.rulerFirstEdge = null;
  state.rulerResult = null;
  clearRulerGraphics();
  updateRulerUI();
}

function toggleRulerMode() {
  if (state.walkMode) return;
  if (state.rulerMode) exitRulerMode();
  else enterRulerMode();
}

function enterRulerMode() {
  if (!state.hasModel || state.rulerMode || state.walkMode) return;
  if (state.facadeMode) exitFacadeMode();

  state.rulerMode = true;
  state.rulerPoints = [];
  state.rulerFirstEdge = null;
  state.rulerResult = null;
  state.autoRotate = false;
  hideRulerCursor();
  hideRulerEdgePreview();
  setHideMode(false, false);
  clearSelection();
  setPanelOpen(false, false);

  document.body.classList.add('ruler-active');
  dom.rulerHud.setAttribute('aria-hidden', 'false');
  dom.canvas.style.cursor = 'crosshair';
  clearRulerGraphics();
  updateRulerUI();
  syncToolbar();
}

function exitRulerMode() {
  if (!state.rulerMode) return;

  state.rulerMode = false;
  state.rulerPoints = [];
  state.rulerFirstEdge = null;
  state.rulerResult = null;
  hideRulerCursor();
  hideRulerEdgePreview();
  clearRulerEdgePreviewGraphics();
  clearRulerPointGuide();
  clearRulerGraphics();

  document.body.classList.remove('ruler-active');
  dom.rulerHud.setAttribute('aria-hidden', 'true');
  dom.canvas.style.cursor = 'default';
  updateRulerUI();
  syncToolbar();
}

function handleRulerClick(clientX, clientY) {
  hideRulerEdgePreview();
  hideRulerPointGuide();
  const hit = pickRulerHitAt(clientX, clientY);
  if (!hit) {
    toast(t('rulerNoHit'), 'info', 2200);
    return;
  }

  if (state.rulerTool === 'points') {
    const point = snapRulerPoint(hit, clientX, clientY);

    if (state.rulerPoints.length !== 1) {
      state.rulerResult = null;
      state.rulerPoints = [point];
      drawRulerPending();
      updateRulerUI();
      return;
    }

    const first = state.rulerPoints[0];
    state.rulerResult = {
      type: 'points',
      a: first.clone(),
      b: point.clone(),
      distance: first.distanceTo(point),
    };
    state.rulerPoints = [];
    drawRulerResult();
    updateRulerUI();
    return;
  }

  const edge = findRulerEdge(hit, clientX, clientY);
  if (!edge) {
    toast(t('rulerNearEdge'), 'info', 2200);
    return;
  }

  if (state.rulerTool === 'angle') {
    if (!state.rulerFirstEdge) {
      state.rulerFirstEdge = {
        a: edge.a.clone(),
        b: edge.b.clone(),
        dir: edge.dir.clone(),
        length: edge.length,
      };
      state.rulerResult = null;
      drawRulerPendingEdge();
      updateRulerUI();
      return;
    }

    const first = state.rulerFirstEdge;
    state.rulerFirstEdge = null;
    const result = makeRulerAngleResult(first, edge);
    if (!result) {
      state.rulerFirstEdge = first;
      toast(t('rulerNearEdge'), 'info', 2200);
      return;
    }

    state.rulerResult = result;
    drawRulerResult();
    updateRulerUI();
    return;
  }

  if (state.rulerTool === 'beam') {
    state.rulerResult = {
      type: 'beam',
      a: edge.a.clone(),
      b: edge.b.clone(),
      distance: edge.a.distanceTo(edge.b),
    };
  } else {
    state.rulerResult = makeRulerHeightResult(edge, hit.object);
  }

  drawRulerResult();
  updateRulerUI();
}

try {
  const savedRulerUnit = localStorage.getItem('daeRulerUnit');
  if (['mm', 'cm', 'm'].includes(savedRulerUnit)) state.rulerUnit = savedRulerUnit;

  const savedFacadeOffset = localStorage.getItem('daeFacadeOffset');
  if (savedFacadeOffset !== null && savedFacadeOffset !== '') {
    const value = Number(savedFacadeOffset);
    if (Number.isFinite(value) && value >= 0 && value <= 2000) state.facadeOffset = value / 1000;
  }

  const savedFacadeColor = localStorage.getItem('daeFacadeColor');
  if (/^#[0-9a-f]{6}$/i.test(savedFacadeColor || '')) state.facadeColor = savedFacadeColor;
} catch {}

function makeRadialTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(90, 106, 130, .64)');
  gradient.addColorStop(0.38, 'rgba(60, 73, 93, .34)');
  gradient.addColorStop(0.7, 'rgba(31, 39, 51, .10)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeContactShadowTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(0, 0, 0, .82)');
  gradient.addColorStop(0.3, 'rgba(0, 0, 0, .66)');
  gradient.addColorStop(0.54, 'rgba(0, 0, 0, .3)');
  gradient.addColorStop(0.78, 'rgba(0, 0, 0, .06)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const stageDisc = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({
    map: makeRadialTexture(),
    transparent: true,
    opacity: 1,
    depthWrite: false,
    toneMapped: false,
  }),
);
stageDisc.rotation.x = -Math.PI / 2;
stageDisc.renderOrder = 0;
stageGroup.add(stageDisc);

const contactShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({
    map: makeContactShadowTexture(),
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    toneMapped: false,
  }),
);
contactShadow.rotation.x = -Math.PI / 2;
contactShadow.renderOrder = 1;
stageGroup.add(contactShadow);

let gridHelper = null;

const decoGroup = new THREE.Group();
{
  const geometry = new THREE.IcosahedronGeometry(1.85, 1);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry),
    new THREE.LineBasicMaterial({ color: 0xd7ff63, transparent: true, opacity: 0.15, depthWrite: false }),
  );
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: 0xd7ff63, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  decoGroup.add(edges, points);
  decoGroup.position.set(3.35, 2.15, -1.1);
  decoGroup.rotation.set(0.38, 0.65, 0.1);
  scene.add(decoGroup);
}


let lastFrameTime = performance.now();
let elapsedTime = 0;

function formatBytes(bytes) {
  const units = ['Б', 'КБ', 'МБ', 'ГБ'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const formatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: unit === 0 ? 0 : 1 });
  return `${formatter.format(value)} ${units[unit]}`;
}

function formatDimension(value) {
  const absolute = Math.abs(value);
  if (absolute > 0 && absolute < 0.01) {
    return value.toExponential(1).replace('.', ',');
  }
  const digits = absolute >= 100 ? 0 : absolute >= 10 ? 1 : absolute >= 1 ? 2 : 3;
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(value);
}

function plural(count, forms) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return forms[1];
  return forms[2];
}

const I18N = {
  ru: {
    open: 'Открыть модель', tagline: '3D preview', eyebrow: '3D preview / DAE + textures',
    headline: 'Ваша модель<br>в лучшем <em>свете</em>',
    lede: 'Откройте папку с <b>.dae</b> и текстурами — она подхватит всё сама. Или перетащите файлы в окно.',
    folder: 'Открыть папку', files: 'Выбрать файлы', micro: 'DAE · PNG · JPG · WEBP · TGA <span>до 500 МБ</span>',
    tools: ['Элементы · E', 'Скрывать кликом · H', 'Вписать модель · R', 'Автоповорот · Space', 'Каркас · W', 'Сетка · G', 'Линейка · M', 'Режим ходьбы · F', 'Скачать превью · P'],
    scene: 'Сцена', elements: 'Элементы', search: 'Найти элемент', none: 'Ничего не найдено', noElements: 'В модели нет элементов',
    showAll: 'Показать всё', close: 'Закрыть список элементов', byDae: 'по группам DAE', byMaterial: 'по типу материалов',
    dims: 'Габариты', tris: 'треуг.', verts: 'верт.', mesh: 'меш.',
    materialsDae: 'материалы DAE', materialsMtl: 'материалы MTL', studio: 'студийный материал',
    hide: 'Скрыть', clear: 'Снять выделение', selected: 'выбрано',
    modeOn: 'Режим скрытия включён: клик по детали скрывает её.', modeOff: 'Режим выбора: клик по детали выделяет её.',
    hiddenOne: 'Скрыт: {name}', hiddenMany: 'Скрыто: {n}', undo: 'Вернуть', of: 'из', hiddenWord: 'скрыто',
    loader: 'Открываем модель', drop: 'Отпустите, чтобы открыть', dropSub: 'можно сразу с текстурами',
    walkTitle: 'Режим ходьбы',
    walkHelp: '<b>WASD</b> — идти · <b>Shift</b> — бег · <b>Мышь</b> — смотреть · <b>Esc</b> — выйти',
    walkLock: 'Кликните по сцене, чтобы захватить мышь',
    walkExit: 'Выйти',
    rulerTitle: 'Линейка',
    rulerPoints: 'Точки', rulerBeam: 'Балка', rulerHeight: 'Высота', rulerAngle: 'Угол',
    rulerUnitMm: 'мм', rulerUnitCm: 'см', rulerUnitM: 'м',
    rulerClear: 'Сброс', rulerClose: 'Закрыть линейку',
    rulerPickFirst: 'Кликните по вершине или ребру',
    rulerPickSecond: 'Кликните вторую точку',
    rulerPickSecondEdge: 'Кликните второе ребро',
    rulerPickBeam: 'Кликните по ребру балки',
    rulerNoHit: 'Здесь нет геометрии — кликните по детали',
    rulerNearEdge: 'Кликните ближе к ребру детали',
    library: 'Библиотека',
    libraryTitle: 'Библиотека проектов',
    librarySubtitle: 'Выберите проект — модель загрузится в просмотрщик.',
    libraryClose: 'Закрыть библиотеку',
    libraryEmptyTitle: 'Пока нет проектов',
    libraryEmptyText: 'Добавьте папки с DAE и текстурами в Projects.',
    libraryLoading: 'Загрузка',
    libraryError: 'Не удалось загрузить проект',
    libraryLockedSubtitle: 'Библиотека защищена паролем.',
    libraryLockTitle: 'Проекты под паролем',
    libraryLockText: 'Введите пароль, чтобы открыть библиотеку проектов.',
    libraryPassword: 'Пароль',
    libraryUnlock: 'Открыть',
    libraryWrongPassword: 'Неверный пароль',
    libraryRemember: 'Запомнить на этом компьютере',
    libraryDecrypting: 'Расшифровка',
    historyHide: 'скрытие',
    historyShow: 'показ',
    historyGroup: 'группа',
    historyShowAll: 'показ всех',
    historyWireframe: 'каркас',
    historyGrid: 'сетка',
    historyRotate: 'вращение',
    historyUndo: 'Отменено',
    historyRedo: 'Повторено',
    historyEmpty: 'Нечего отменять',
    historyFacade: 'установка листов',
    fileInfoShow: 'Показать информацию о модели',
    fileInfoHide: 'Свернуть информацию о модели',
    facade: 'Фасад',
    facadeTitle: 'Библиотека фасада',
    facadeSubtitle: 'Выберите элемент, затем укажите ряд на стене.',
    facadeClose: 'Закрыть библиотеку фасада',
    facadeElementMeta: '{width} × {height} мм · полезная {effective} мм',
    facadeOffsetTitle: 'Отступ от бетона',
    facadeOffsetText: 'Нижняя кромка листов поднимется на этот отступ от ближайшей бетонной поверхности.',
    facadeOffsetUnit: 'мм',
    facadeOffsetCancel: 'Отмена',
    facadeOffsetApply: 'Начать',
    facadeHintFirst: 'Кликните первую точку ряда',
    facadeHintSecond: 'Кликните вторую точку',
    facadeHintMeta: 'Отступ {offset} мм · Alt — выбрать лист · Esc — выйти',
    facadeNoModel: 'Сначала откройте модель',
    facadeNoHit: 'Кликните по стене',
    facadeBadRow: 'Ряд слишком короткий — кликните дальше',
    facadePlaced: 'Установлено листов: {n}',
    facadeLoadError: 'Не удалось загрузить элемент фасада',
    facadeElementsEyebrow: 'Фасад',
    facadeElementsTitle: 'Элементы фасада',
    facadeElementsMeta: '{n} листов · {rows} рядов',
    facadeSheetName: 'Лист',
    facadeSheets: 'Листы',
    facadeSheetsHide: 'Скрыть',
    facadeCloseElements: 'Закрыть элементы фасада',
    facadePanelOffsetLabel: 'Отступ от бетона',
    facadeColorLabel: 'Цвет металла',
    facadeColorTitle: 'Цвет металла',
    facadeColorSubtitle: 'Стандартные цвета RAL или свой оттенок.',
    facadeColorClose: 'Закрыть выбор цвета',
    facadeColorEpoxy: 'Эпоксидный',
    facadeColorWhite: 'Белый',
    facadeColorCustom: 'Свой цвет',
    facadeCustomApply: 'Применить',
    help: 'Помощь',
    helpTitle: 'Управление',
    helpSubtitle: 'Жесты, клавиши и режимы просмотрщика.',
    helpClose: 'Закрыть помощь',
    helpDone: 'Понятно',
    helpSections: [
      {
        title: 'Навигация',
        items: [
          { keys: ['ЛКМ'], text: 'вращение вокруг курсора' },
          { keys: ['Колесо'], text: 'приблизить или отдалить' },
          { keys: ['ПКМ'], text: 'сдвинуть сцену' },
          { keys: ['R'], text: 'вписать модель в экран' },
        ],
      },
      {
        title: 'Выбор и видимость',
        items: [
          { keys: ['Клик'], text: 'выбрать деталь' },
          { keys: ['Shift', 'Клик'], text: 'добавить деталь к выбору' },
          { keys: ['H'], text: 'скрывать детали кликом' },
          { keys: ['Esc'], text: 'снять выбор или выйти из режима' },
        ],
      },
      {
        title: 'Инструменты',
        items: [
          { keys: ['E'], text: 'список элементов' },
          { keys: ['M'], text: 'линейка' },
          { keys: ['Esc'], text: 'сбросить измерение; второе нажатие закроет линейку' },
          { keys: ['W'], text: 'каркасный вид' },
          { keys: ['G'], text: 'сетка' },
          { keys: ['Space'], text: 'автоповорот' },
          { keys: ['F'], text: 'режим ходьбы' },
          { keys: ['P'], text: 'скачать превью' },
        ],
      },
      {
        title: 'Фасад',
        items: [
          { keys: ['Фасад'], text: 'выбрать лист и указать две точки ряда' },
          { keys: ['Alt', 'Клик'], text: 'выбрать установленный лист в 3D' },
          { keys: ['1,035 м'], text: 'шаг листов по ряду' },
          { keys: ['Esc'], text: 'выйти из установки' },
        ],
      },
      {
        title: 'История',
        items: [
          { keys: ['Ctrl', 'Z'], text: 'отменить действие' },
          { keys: ['Ctrl', 'Y'], text: 'повторить действие' },
          { keys: ['Ctrl', 'Shift', 'Z'], text: 'повторить действие' },
        ],
      },
    ]
  },
  de: {
    open: 'Modell öffnen', tagline: '3D-Vorschau', eyebrow: '3D-Vorschau / DAE + Texturen',
    headline: 'Ihr Modell<br>im besten <em>Licht</em>',
    lede: 'Öffnen Sie einen Ordner mit <b>.dae</b> und Texturen — alles wird automatisch übernommen. Oder ziehen Sie die Dateien ins Fenster.',
    folder: 'Ordner öffnen', files: 'Dateien wählen', micro: 'DAE · PNG · JPG · WEBP · TGA <span>bis 500 MB</span>',
    tools: ['Elemente · E', 'Ausblenden · H', 'Einpassen · R', 'Auto-Rotation · Space', 'Drahtgitter · W', 'Raster · G', 'Lineal · M', 'Laufmodus · F', 'Vorschau · P'],
    scene: 'Szene', elements: 'Elemente', search: 'Element suchen', none: 'Nichts gefunden', noElements: 'Keine Elemente in der Szene',
    showAll: 'Alle anzeigen', close: 'Elementliste schließen', byDae: 'nach DAE-Gruppen', byMaterial: 'nach Materialtyp',
    dims: 'Maße', tris: 'Dreiecke', verts: 'Ecken', mesh: 'Meshes',
    materialsDae: 'DAE-Materialien', materialsMtl: 'MTL-Materialien', studio: 'Studio-Material',
    hide: 'Ausblenden', clear: 'Auswahl aufheben', selected: 'ausgewählt',
    modeOn: 'Ausblendmodus aktiv: Klick auf ein Teil blendet es aus.', modeOff: 'Auswahlmodus: Klick auf ein Teil wählt es aus.',
    hiddenOne: 'Ausgeblendet: {name}', hiddenMany: 'Ausgeblendet: {n}', undo: 'Rückgängig', of: 'von', hiddenWord: 'ausgeblendet',
    loader: 'Modell wird geöffnet', drop: 'Zum Öffnen loslassen', dropSub: 'am besten mit Texturen',
    walkTitle: 'Laufmodus',
    walkHelp: '<b>WASD</b> — gehen · <b>Shift</b> — rennen · <b>Maus</b> — umsehen · <b>Esc</b> — beenden',
    walkLock: 'In die Szene klicken, um die Maus zu fangen',
    walkExit: 'Beenden',
    rulerTitle: 'Lineal',
    rulerPoints: 'Punkte', rulerBeam: 'Träger', rulerHeight: 'Höhe', rulerAngle: 'Winkel',
    rulerUnitMm: 'mm', rulerUnitCm: 'cm', rulerUnitM: 'm',
    rulerClear: 'Zurücksetzen', rulerClose: 'Lineal schließen',
    rulerPickFirst: 'Auf Ecke oder Kante klicken',
    rulerPickSecond: 'Zweiten Punkt klicken',
    rulerPickSecondEdge: 'Zweite Kante klicken',
    rulerPickBeam: 'Auf Trägerkante klicken',
    rulerNoHit: 'Keine Geometrie — auf ein Teil klicken',
    rulerNearEdge: 'Näher an eine Kante klicken',
    library: 'Bibliothek',
    libraryTitle: 'Projektbibliothek',
    librarySubtitle: 'Projekt wählen — das Modell wird im Viewer geöffnet.',
    libraryClose: 'Bibliothek schließen',
    libraryEmptyTitle: 'Noch keine Projekte',
    libraryEmptyText: 'Fügen Sie Ordner mit DAE und Texturen zu Projects hinzu.',
    libraryLoading: 'Laden',
    libraryError: 'Projekt konnte nicht geladen werden',
    libraryLockedSubtitle: 'Die Bibliothek ist passwortgeschützt.',
    libraryLockTitle: 'Projekte mit Passwort',
    libraryLockText: 'Geben Sie das Passwort ein, um die Projektbibliothek zu öffnen.',
    libraryPassword: 'Passwort',
    libraryUnlock: 'Öffnen',
    libraryWrongPassword: 'Falsches Passwort',
    libraryRemember: 'Auf diesem Computer merken',
    libraryDecrypting: 'Entschlüsseln',
    historyHide: 'Ausblenden',
    historyShow: 'Einblenden',
    historyGroup: 'Gruppe',
    historyShowAll: 'Alles einblenden',
    historyWireframe: 'Drahtgitter',
    historyGrid: 'Raster',
    historyRotate: 'Drehung',
    historyUndo: 'Rückgängig',
    historyRedo: 'Wiederholt',
    historyEmpty: 'Nichts rückgängig zu machen',
    historyFacade: 'Blechmontage',
    fileInfoShow: 'Modellinformationen anzeigen',
    fileInfoHide: 'Modellinformationen ausblenden',
    facade: 'Fassade',
    facadeTitle: 'Fassadenbibliothek',
    facadeSubtitle: 'Element wählen, dann eine Reihe an der Wand markieren.',
    facadeClose: 'Fassadenbibliothek schließen',
    facadeElementMeta: '{width} × {height} mm · Nutzbreite {effective} mm',
    facadeOffsetTitle: 'Abstand zum Beton',
    facadeOffsetText: 'Die Unterkante der Bleche wird um diesen Abstand über die nächste Betonfläche angehoben.',
    facadeOffsetUnit: 'mm',
    facadeOffsetCancel: 'Abbrechen',
    facadeOffsetApply: 'Starten',
    facadeHintFirst: 'Ersten Punkt der Reihe klicken',
    facadeHintSecond: 'Zweiten Punkt klicken',
    facadeHintMeta: 'Abstand {offset} mm · Alt — Blech wählen · Esc — beenden',
    facadeNoModel: 'Zuerst ein Modell öffnen',
    facadeNoHit: 'Auf die Wand klicken',
    facadeBadRow: 'Reihe zu kurz — weiter klicken',
    facadePlaced: 'Bleche gesetzt: {n}',
    facadeLoadError: 'Fassadenelement konnte nicht geladen werden',
    facadeElementsEyebrow: 'Fassade',
    facadeElementsTitle: 'Fassadenelemente',
    facadeElementsMeta: '{n} Bleche · {rows} Reihen',
    facadeSheetName: 'Blech',
    facadeSheets: 'Bleche',
    facadeSheetsHide: 'Ausblenden',
    facadeCloseElements: 'Fassadenelemente schließen',
    facadePanelOffsetLabel: 'Abstand zum Beton',
    facadeColorLabel: 'Blechfarbe',
    facadeColorTitle: 'Blechfarbe',
    facadeColorSubtitle: 'RAL-Standardfarben oder ein eigener Farbton.',
    facadeColorClose: 'Farbauswahl schließen',
    facadeColorEpoxy: 'Epoxid',
    facadeColorWhite: 'Weiß',
    facadeColorCustom: 'Eigene Farbe',
    facadeCustomApply: 'Anwenden',
    help: 'Hilfe',
    helpTitle: 'Steuerung',
    helpSubtitle: 'Gesten, Tasten und Modi des Viewers.',
    helpClose: 'Hilfe schließen',
    helpDone: 'Verstanden',
    helpSections: [
      {
        title: 'Navigation',
        items: [
          { keys: ['LMB'], text: 'um den Cursor drehen' },
          { keys: ['Mausrad'], text: 'hinein- oder herauszoomen' },
          { keys: ['RMB'], text: 'Szene verschieben' },
          { keys: ['R'], text: 'Modell einpassen' },
        ],
      },
      {
        title: 'Auswahl & Sichtbarkeit',
        items: [
          { keys: ['Klick'], text: 'Teil auswählen' },
          { keys: ['Shift', 'Klick'], text: 'mehrere Teile auswählen' },
          { keys: ['H'], text: 'Teile per Klick ausblenden' },
          { keys: ['Esc'], text: 'Auswahl aufheben oder Modus beenden' },
        ],
      },
      {
        title: 'Werkzeuge',
        items: [
          { keys: ['E'], text: 'Elementliste' },
          { keys: ['M'], text: 'Lineal' },
          { keys: ['Esc'], text: 'Messung zurücksetzen; zweites Drücken schließt das Lineal' },
          { keys: ['W'], text: 'Drahtgitter' },
          { keys: ['G'], text: 'Raster' },
          { keys: ['Leertaste'], text: 'Auto-Rotation' },
          { keys: ['F'], text: 'Laufmodus' },
          { keys: ['P'], text: 'Vorschau speichern' },
        ],
      },
      {
        title: 'Fassade',
        items: [
          { keys: ['Fassade'], text: 'Blech wählen und zwei Punkte der Reihe setzen' },
          { keys: ['Alt', 'Klick'], text: 'montiertes Blech in 3D auswählen' },
          { keys: ['1,035 m'], text: 'Abstand der Bleche' },
          { keys: ['Esc'], text: 'Montage beenden' },
        ],
      },
      {
        title: 'Verlauf',
        items: [
          { keys: ['Strg', 'Z'], text: 'rückgängig' },
          { keys: ['Strg', 'Y'], text: 'wiederholen' },
          { keys: ['Strg', 'Shift', 'Z'], text: 'wiederholen' },
        ],
      },
    ]
  },
  en: {
    open: 'Open model', tagline: '3D preview', eyebrow: '3D preview / DAE + textures',
    headline: 'Your model<br>in the best <em>light</em>',
    lede: 'Open a folder with the <b>.dae</b> and its textures — everything is picked up automatically. Or drop the files into the window.',
    folder: 'Open folder', files: 'Choose files', micro: 'DAE · PNG · JPG · WEBP · TGA <span>up to 500 MB</span>',
    tools: ['Elements · E', 'Click to hide · H', 'Fit model · R', 'Auto-rotate · Space', 'Wireframe · W', 'Grid · G', 'Ruler · M', 'Walk mode · F', 'Save preview · P'],
    scene: 'Scene', elements: 'Elements', search: 'Find element', none: 'Nothing found', noElements: 'No elements in the scene',
    showAll: 'Show all', close: 'Close element list', byDae: 'by DAE groups', byMaterial: 'by material type',
    dims: 'Dimensions', tris: 'tris', verts: 'verts', mesh: 'meshes',
    materialsDae: 'DAE materials', materialsMtl: 'MTL materials', studio: 'studio material',
    hide: 'Hide', clear: 'Clear selection', selected: 'selected',
    modeOn: 'Hide mode on: clicking a part hides it.', modeOff: 'Select mode: clicking a part selects it.',
    hiddenOne: 'Hidden: {name}', hiddenMany: 'Hidden: {n}', undo: 'Undo', of: 'of', hiddenWord: 'hidden',
    loader: 'Opening model', drop: 'Drop to open', dropSub: 'textures can be included',
    walkTitle: 'Walk mode',
    walkHelp: '<b>WASD</b> — walk · <b>Shift</b> — run · <b>Mouse</b> — look · <b>Esc</b> — exit',
    walkLock: 'Click the scene to capture the mouse',
    walkExit: 'Exit',
    rulerTitle: 'Ruler',
    rulerPoints: 'Points', rulerBeam: 'Beam', rulerHeight: 'Height', rulerAngle: 'Angle',
    rulerUnitMm: 'mm', rulerUnitCm: 'cm', rulerUnitM: 'm',
    rulerClear: 'Reset', rulerClose: 'Close ruler',
    rulerPickFirst: 'Click a vertex or edge',
    rulerPickSecond: 'Click the second point',
    rulerPickSecondEdge: 'Click the second edge',
    rulerPickBeam: 'Click a beam edge',
    rulerNoHit: 'No geometry here — click a part',
    rulerNearEdge: 'Click closer to an edge',
    library: 'Library',
    libraryTitle: 'Project library',
    librarySubtitle: 'Choose a project — the model will open in the viewer.',
    libraryClose: 'Close library',
    libraryEmptyTitle: 'No projects yet',
    libraryEmptyText: 'Add folders with DAE and textures to Projects.',
    libraryLoading: 'Loading',
    libraryError: 'Could not load the project',
    libraryLockedSubtitle: 'The library is password protected.',
    libraryLockTitle: 'Projects are protected',
    libraryLockText: 'Enter the password to open the project library.',
    libraryPassword: 'Password',
    libraryUnlock: 'Unlock',
    libraryWrongPassword: 'Wrong password',
    libraryRemember: 'Remember on this computer',
    libraryDecrypting: 'Decrypting',
    historyHide: 'hide',
    historyShow: 'show',
    historyGroup: 'group',
    historyShowAll: 'show all',
    historyWireframe: 'wireframe',
    historyGrid: 'grid',
    historyRotate: 'rotation',
    historyUndo: 'Undone',
    historyRedo: 'Redone',
    historyEmpty: 'Nothing to undo',
    historyFacade: 'sheet placement',
    fileInfoShow: 'Show model information',
    fileInfoHide: 'Collapse model information',
    facade: 'Facade',
    facadeTitle: 'Facade library',
    facadeSubtitle: 'Choose an element, then mark a row on the wall.',
    facadeClose: 'Close facade library',
    facadeElementMeta: '{width} × {height} mm · effective {effective} mm',
    facadeOffsetTitle: 'Offset from concrete',
    facadeOffsetText: 'The bottom edge of the sheets will be raised by this offset above the nearest concrete surface.',
    facadeOffsetUnit: 'mm',
    facadeOffsetCancel: 'Cancel',
    facadeOffsetApply: 'Start',
    facadeHintFirst: 'Click the first point of the row',
    facadeHintSecond: 'Click the second point',
    facadeHintMeta: 'Offset {offset} mm · Alt — select sheet · Esc — exit',
    facadeNoModel: 'Open a model first',
    facadeNoHit: 'Click on a wall',
    facadeBadRow: 'Row is too short — click farther',
    facadePlaced: 'Sheets placed: {n}',
    facadeLoadError: 'Could not load the facade element',
    facadeElementsEyebrow: 'Facade',
    facadeElementsTitle: 'Facade elements',
    facadeElementsMeta: '{n} sheets · {rows} rows',
    facadeSheetName: 'Sheet',
    facadeSheets: 'Sheets',
    facadeSheetsHide: 'Hide',
    facadeCloseElements: 'Close facade elements',
    facadePanelOffsetLabel: 'Offset from concrete',
    facadeColorLabel: 'Metal color',
    facadeColorTitle: 'Metal color',
    facadeColorSubtitle: 'Standard RAL colors or a custom shade.',
    facadeColorClose: 'Close color picker',
    facadeColorEpoxy: 'Epoxy',
    facadeColorWhite: 'White',
    facadeColorCustom: 'Custom color',
    facadeCustomApply: 'Apply',
    help: 'Help',
    helpTitle: 'Controls',
    helpSubtitle: 'Gestures, shortcuts and viewer modes.',
    helpClose: 'Close help',
    helpDone: 'Got it',
    helpSections: [
      {
        title: 'Navigation',
        items: [
          { keys: ['LMB'], text: 'orbit around the cursor' },
          { keys: ['Wheel'], text: 'zoom in or out' },
          { keys: ['RMB'], text: 'pan the scene' },
          { keys: ['R'], text: 'fit the model to the view' },
        ],
      },
      {
        title: 'Selection & visibility',
        items: [
          { keys: ['Click'], text: 'select a part' },
          { keys: ['Shift', 'Click'], text: 'multi-select parts' },
          { keys: ['H'], text: 'hide parts on click' },
          { keys: ['Esc'], text: 'clear the selection or exit a mode' },
        ],
      },
      {
        title: 'Tools',
        items: [
          { keys: ['E'], text: 'element list' },
          { keys: ['M'], text: 'ruler' },
          { keys: ['Esc'], text: 'reset the measurement; press again to close the ruler' },
          { keys: ['W'], text: 'wireframe' },
          { keys: ['G'], text: 'grid' },
          { keys: ['Space'], text: 'auto-rotate' },
          { keys: ['F'], text: 'walk mode' },
          { keys: ['P'], text: 'save preview' },
        ],
      },
      {
        title: 'Facade',
        items: [
          { keys: ['Facade'], text: 'pick a sheet and set two row points' },
          { keys: ['Alt', 'Click'], text: 'select a placed sheet in 3D' },
          { keys: ['1.035 m'], text: 'sheet step along the row' },
          { keys: ['Esc'], text: 'exit placement' },
        ],
      },
      {
        title: 'History',
        items: [
          { keys: ['Ctrl', 'Z'], text: 'undo' },
          { keys: ['Ctrl', 'Y'], text: 'redo' },
          { keys: ['Ctrl', 'Shift', 'Z'], text: 'redo' },
        ],
      },
    ]
  }
};

const COUNT_WORDS = {
  ru: { element: ['элемент', 'элемента', 'элементов'], type: ['тип', 'типа', 'типов'], mesh: ['меш', 'меша', 'мешей'] },
  de: { element: ['Element', 'Elemente'], type: ['Typ', 'Typen'], mesh: ['Mesh', 'Meshes'] },
  en: { element: ['element', 'elements'], type: ['type', 'types'], mesh: ['mesh', 'meshes'] }
};

let language = (() => {
  try {
    const saved = localStorage.getItem('daeStudioLang');
    if (saved === 'ru' || saved === 'de' || saved === 'en') return saved;
  } catch {}
  const code = (navigator.language || 'ru').slice(0, 2);
  return code === 'de' || code === 'en' ? code : 'ru';
})();

function t(key, vars = {}) {
  let value = I18N[language]?.[key];
  if (value === undefined) value = I18N.ru[key] ?? key;
  return typeof value === 'string'
    ? value.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? '')
    : value;
}

function countWord(count, kind) {
  const forms = COUNT_WORDS[language][kind];
  if (language === 'ru') {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return forms[0];
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return forms[1];
    return forms[2];
  }
  return count === 1 ? forms[0] : forms[1];
}

function updateFileSub() {
  if (!state.fileSize) return;
  dom.fileSub.textContent = `${formatBytes(state.fileSize)} · ${t(state.materialModeKey)}`;
}

function setFilebarCollapsed(collapsed) {
  dom.filebar.classList.toggle('collapsed', collapsed);
  dom.btnFileToggle.setAttribute('aria-expanded', String(!collapsed));
  const label = collapsed ? t('fileInfoShow') : t('fileInfoHide');
  dom.btnFileToggle.setAttribute('aria-label', label);
  dom.btnFileToggle.title = label;
}

function renderHelp() {
  const sections = t('helpSections');
  dom.helpBody.replaceChildren();
  if (!Array.isArray(sections)) return;

  for (const section of sections) {
    const group = document.createElement('section');
    group.className = 'help-group';

    const title = document.createElement('h3');
    title.textContent = section.title;
    group.append(title);

    const list = document.createElement('div');
    list.className = 'help-list';

    for (const item of section.items || []) {
      const row = document.createElement('div');
      row.className = 'help-row';

      const keys = document.createElement('span');
      keys.className = 'help-keys';
      (item.keys || []).forEach((key, index) => {
        if (index) {
          const plus = document.createElement('span');
          plus.className = 'help-plus';
          plus.textContent = '+';
          keys.append(plus);
        }
        const kbd = document.createElement('kbd');
        kbd.textContent = key;
        keys.append(kbd);
      });

      const label = document.createElement('span');
      label.className = 'help-label';
      label.textContent = item.text;

      row.append(keys, label);
      list.append(row);
    }

    group.append(list);
    dom.helpBody.append(group);
  }
}

function setHelpOpen(open) {
  const next = Boolean(open);
  if (state.helpOpen === next) return;

  state.helpOpen = next;
  document.body.classList.toggle('help-open', next);
  dom.helpOverlay.setAttribute('aria-hidden', String(!next));

  if (next) {
    setLangMenuOpen(false);
    requestAnimationFrame(() => dom.btnHelpClose.focus());
  } else {
    dom.btnHelp.focus({ preventScroll: true });
  }
}

function applyLanguage() {
  document.documentElement.lang = language;
  dom.langCurrentCode.textContent = language.toUpperCase();
  document.querySelectorAll('#langCurrent .lang-flag').forEach((flag) => {
    if (flag.dataset.flag === language) flag.removeAttribute('hidden');
    else flag.setAttribute('hidden', '');
  });
  document.querySelectorAll('.lang-option').forEach((option) => {
    const active = option.dataset.lang === language;
    option.classList.toggle('active', active);
    option.setAttribute('aria-selected', String(active));
  });

  document.querySelector('.brand-text small').textContent = t('tagline');
  dom.openButtonLabel.textContent = t('open');
  document.querySelector('.eyebrow').textContent = t('eyebrow');
  document.querySelector('.empty h1').innerHTML = t('headline');
  document.querySelector('.lede').innerHTML = t('lede');
  dom.openFolderLabel.textContent = t('folder');
  dom.chooseFilesLabel.textContent = t('files');
  document.querySelector('.micro').innerHTML = t('micro');

  const toolIds = ['btnElements', 'btnHideMode', 'btnReset', 'btnRotate', 'btnWire', 'btnGrid', 'btnRuler', 'btnWalk', 'btnShot'];
  toolIds.forEach((id, index) => {
    const button = document.getElementById(id);
    const label = t('tools')[index];
    button.dataset.label = label;
    button.title = label;
    button.setAttribute('aria-label', label.split(' · ')[0]);
  });

  dom.walkTitle.textContent = t('walkTitle');
  dom.walkHelp.innerHTML = t('walkHelp');
  dom.walkLockHint.textContent = t('walkLock');
  dom.btnWalkExit.textContent = t('walkExit');

  dom.rulerTitle.textContent = t('rulerTitle');
  document.querySelectorAll('[data-ruler-mode]').forEach((button) => {
    const key = { points: 'rulerPoints', beam: 'rulerBeam', height: 'rulerHeight', angle: 'rulerAngle' }[button.dataset.rulerMode];
    if (key) button.textContent = t(key);
  });
  document.querySelectorAll('[data-ruler-unit]').forEach((button) => {
    const key = { mm: 'rulerUnitMm', cm: 'rulerUnitCm', m: 'rulerUnitM' }[button.dataset.rulerUnit];
    if (key) button.textContent = t(key);
  });
  dom.btnRulerClear.textContent = t('rulerClear');
  dom.btnRulerClose.setAttribute('aria-label', t('rulerClose'));
  updateRulerUI();
  if (state.rulerMode) {
    if (state.rulerResult) drawRulerResult();
    else if (state.rulerPoints.length) drawRulerPending();
    else if (state.rulerFirstEdge) drawRulerPendingEdge();
  }

  dom.btnLibraryLabel.textContent = t('library');
  dom.btnLibrary.title = t('library');
  dom.btnLibrary.setAttribute('aria-label', t('library'));
  dom.libraryTitle.textContent = t('libraryTitle');
  dom.librarySubtitle.textContent = state.libraryUnlocked ? t('librarySubtitle') : t('libraryLockedSubtitle');
  dom.btnLibraryClose.setAttribute('aria-label', t('libraryClose'));
  dom.libraryEmptyTitle.textContent = t('libraryEmptyTitle');
  dom.libraryEmptyText.textContent = t('libraryEmptyText');
  dom.btnFacadeLabel.textContent = t('facade');
  dom.btnFacade.title = t('facade');
  dom.btnFacade.setAttribute('aria-label', t('facade'));
  dom.facadeTitle.textContent = t('facadeTitle');
  dom.facadeSubtitle.textContent = t('facadeSubtitle');
  dom.btnFacadeClose.setAttribute('aria-label', t('facadeClose'));
  dom.facadeOffsetTitle.textContent = t('facadeOffsetTitle');
  dom.facadeOffsetText.textContent = t('facadeOffsetText');
  dom.facadeOffsetUnit.textContent = t('facadeOffsetUnit');
  dom.facadeOffsetCancel.textContent = t('facadeOffsetCancel');
  dom.facadeOffsetApply.textContent = t('facadeOffsetApply');
  setFilebarCollapsed(dom.filebar.classList.contains('collapsed'));
  dom.facadeElementsEyebrow.textContent = t('facadeElementsEyebrow');
  dom.facadeElementsTitle.textContent = t('facadeElementsTitle');
  dom.btnCloseFacadeElements.setAttribute('aria-label', t('facadeCloseElements'));
  dom.facadeChipLabel.textContent = t('facadeElementsTitle');
  dom.facadeColorTitle.textContent = t('facadeColorTitle');
  dom.facadeColorSubtitle.textContent = t('facadeColorSubtitle');
  dom.btnFacadeColorClose.setAttribute('aria-label', t('facadeColorClose'));
  dom.facadeCustomLabel.textContent = t('facadeColorCustom');
  dom.btnFacadeCustomApply.textContent = t('facadeCustomApply');
  dom.facadeCustomColor.setAttribute('aria-label', t('facadeColorCustom'));
  renderFacadeColorOptions();
  if (state.facadeElements.length) renderFacadeElements();
  if (state.facadeSheets.length) renderFacadeSheetPanel(false);
  setFacadePanelOpen(state.facadePanelOpen);
  updateFacadeHud();
  dom.btnHelpLabel.textContent = t('help');
  dom.btnHelp.title = t('help');
  dom.btnHelp.setAttribute('aria-label', t('help'));
  dom.helpTitle.textContent = t('helpTitle');
  dom.helpSubtitle.textContent = t('helpSubtitle');
  dom.btnHelpClose.setAttribute('aria-label', t('helpClose'));
  dom.btnHelpDone.textContent = t('helpDone');
  renderHelp();
  dom.libraryLockTitle.textContent = t('libraryLockTitle');
  dom.libraryLockText.textContent = t('libraryLockText');
  dom.libraryPassword.placeholder = t('libraryPassword');
  dom.libraryPassword.setAttribute('aria-label', t('libraryPassword'));
  dom.libraryUnlockButton.textContent = t('libraryUnlock');
  dom.libraryRememberLabel.textContent = t('libraryRemember');
  dom.libraryLockError.textContent = t('libraryWrongPassword');

  document.querySelector('.elements-eyebrow').textContent = t('scene');
  document.querySelector('.elements-title-row h2').textContent = t('elements');
  dom.elementsSearch.placeholder = t('search');
  dom.elementsEmpty.textContent = t('none');
  dom.btnShowAllElements.textContent = t('showAll');
  dom.btnCloseElements.setAttribute('aria-label', t('close'));
  dom.elementsGroupNote.textContent = state.modelType === 'dae' ? t('byDae') : t('byMaterial');
  dom.dimensionsLabel.textContent = t('dims');
  dom.trisWord.textContent = t('tris');
  dom.vertsWord.textContent = t('verts');
  dom.meshWord.textContent = countWord(state.meshCount, 'mesh');
  document.getElementById('btnFixMaterials').textContent = t('folder');
  dom.hideSelectedLabel.textContent = t('hide');
  dom.btnClearSelection.setAttribute('aria-label', t('clear'));
  document.querySelector('.load-title').textContent = t('loader');
  document.querySelector('.drop-inner p').textContent = t('drop');
  document.querySelector('.drop-inner span').textContent = t('dropSub');

  updateFileSub();
  if (dom.elementsSearch.value.trim()) applyElementSearch();
  else updatePanelMeta();
  updateSelectionBar();
  rebuildBeamBadges();
}

let toastTimer = null;

function clearToastAction() {
  dom.toastAction.hidden = true;
  dom.toastAction.textContent = '';
  dom.toastAction.onclick = null;
}

function toast(message, kind = 'info', duration = 5200, action = null) {
  dom.toastText.textContent = message;
  dom.toast.className = `toast show ${kind}`;
  clearToastAction();

  if (action && typeof action.onClick === 'function') {
    dom.toastAction.hidden = false;
    dom.toastAction.textContent = action.label || 'Вернуть';
    dom.toastAction.onclick = () => {
      const handler = action.onClick;
      hideToast();
      handler();
    };
  }

  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    dom.toast.classList.remove('show');
    clearToastAction();
  }, duration);
}

function hideToast() {
  window.clearTimeout(toastTimer);
  dom.toast.classList.remove('show');
  clearToastAction();
}

function showLoader(file) {
  hideToast();
  document.body.classList.add('loading');
  dom.loaderFile.textContent = `${file.name} · ${formatBytes(file.size)}`;
  dom.loaderNote.textContent = file.size > 120 * 1024 * 1024
    ? 'Большой файл — разбор может занять несколько минут.'
    : '';
  dom.loader.classList.add('show');
  dom.loader.setAttribute('aria-hidden', 'false');
  setLoaderStatus('Чтение файла');
  setRing(0, false);
}

function hideLoader() {
  document.body.classList.remove('loading');
  dom.loader.classList.remove('show');
  dom.loader.setAttribute('aria-hidden', 'true');
}

function setLoaderStatus(text) {
  dom.loaderStatus.textContent = text;
}

function setRing(progress, indeterminate) {
  dom.loaderRing.classList.toggle('indeterminate', indeterminate);
  dom.loaderRing.style.setProperty('--p', String(THREE.MathUtils.clamp(progress, 0, 100)));
  dom.loaderPct.textContent = indeterminate ? '' : `${Math.round(progress)}%`;
}

function nextPaint() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
}

function readTextFile(file, onProgress) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress((event.loaded / event.total) * 100);
      }
    };
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error || new Error('Не удалось прочитать файл'));
    reader.onabort = () => reject(new Error('Чтение файла прервано'));
    reader.readAsText(file);
  });
}

function baseName(path) {
  return String(path).split(/[?#]/)[0].split(/[\\/]/).pop().toLowerCase();
}

function makeMissingTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2;
  const context = canvas.getContext('2d');
  context.fillStyle = '#7c8189';
  context.fillRect(0, 0, 2, 2);
  return canvas.toDataURL('image/png');
}

const MISSING_TEXTURE = makeMissingTexture();

function parsePbrOverrides(mtlText) {
  const overrides = new Map();
  let current = null;
  for (const raw of mtlText.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(\S+)\s+(.+)$/);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const value = match[2].trim();
    if (key === 'newmtl') {
      current = value;
      overrides.set(current, {});
    } else if (current && (key === 'pr' || key === 'pm')) {
      const number = Number.parseFloat(value);
      if (Number.isFinite(number)) {
        overrides.get(current)[key === 'pr' ? 'roughness' : 'metalness'] =
          THREE.MathUtils.clamp(number, 0, 1);
      }
    }
  }
  return overrides;
}

function roughnessFromShininess(shininess = 30) {
  return THREE.MathUtils.clamp(Math.sqrt(2 / (Math.max(1, shininess) + 2)), 0.28, 0.96);
}

function upgradeMaterial(material, overrides, maxAnisotropy) {
  if (!material || !material.isMeshPhongMaterial) {
    if (material) {
      material.side = THREE.DoubleSide;
      if (material.isMeshStandardMaterial) material.envMapIntensity = 0.85;
    }
    return { material, replaced: false };
  }

  const pbr = overrides.get(material.name) || {};
  const standard = new THREE.MeshStandardMaterial({
    name: material.name,
    color: material.color ? material.color.clone() : new THREE.Color(0xffffff),
    map: material.map || null,
    alphaMap: material.alphaMap || null,
    normalMap: material.normalMap || null,
    bumpMap: material.bumpMap || null,
    bumpScale: material.bumpScale ?? 1,
    emissive: material.emissive ? material.emissive.clone() : new THREE.Color(0x000000),
    emissiveMap: material.emissiveMap || null,
    emissiveIntensity: material.emissiveIntensity ?? 1,
    aoMap: material.aoMap || null,
    lightMap: material.lightMap || null,
    transparent: material.transparent,
    opacity: material.opacity,
    alphaTest: material.alphaTest,
    side: THREE.DoubleSide,
    depthWrite: material.depthWrite,
    roughness: pbr.roughness ?? roughnessFromShininess(material.shininess),
    metalness: pbr.metalness ?? 0,
    vertexColors: material.vertexColors,
    envMapIntensity: 0.75,
    wireframe: state.wireframe,
    dithering: true,
  });

  for (const key of ['map', 'alphaMap', 'normalMap', 'bumpMap', 'emissiveMap', 'aoMap', 'lightMap']) {
    const texture = standard[key];
    if (!texture) continue;
    texture.anisotropy = maxAnisotropy;
    if (key === 'map' || key === 'emissiveMap') texture.colorSpace = THREE.SRGBColorSpace;
  }

  if (material.specularMap) material.specularMap.dispose();
  return { material: standard, replaced: true };
}

function prepareMeshes(root) {
  root.traverse((child) => {
    if (!child.isMesh) return;
    const geometry = child.geometry;
    if (!geometry) return;
    if (!geometry.attributes.normal) {
      geometry.computeVertexNormals();
    }
    if (geometry.attributes.normal) {
      geometry.attributes.normal.needsUpdate = true;
    }
  });
}

function applyClay(root) {
  const clay = new THREE.MeshStandardMaterial({
    name: 'Studio clay',
    color: new THREE.Color('#b4b9c5'),
    roughness: 0.48,
    metalness: 0.03,
    side: THREE.DoubleSide,
    envMapIntensity: 0.8,
    wireframe: state.wireframe,
    dithering: true,
  });
  const vertexClay = clay.clone();
  vertexClay.vertexColors = true;
  vertexClay.name = 'Studio clay (vertex colors)';

  const used = new Set();
  root.traverse((child) => {
    if (!child.isMesh) return;
    const hasColors = Boolean(child.geometry?.attributes?.color);
    const material = hasColors ? vertexClay : clay;
    child.material = material;
    used.add(material);
  });

  if (!used.has(vertexClay)) vertexClay.dispose();
  return used;
}

function applyMtlMaterials(root, overrides) {
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const cache = new Map();
  const used = new Set();

  root.traverse((child) => {
    if (!child.isMesh) return;

    const convert = (material) => {
      let cached = cache.get(material);
      if (!cached) {
        const result = upgradeMaterial(material, overrides, maxAnisotropy);
        cached = result.material;
        cache.set(material, cached);
        if (result.replaced) material.dispose();
      }
      used.add(cached);
      return cached;
    };

    child.material = Array.isArray(child.material)
      ? child.material.map(convert)
      : convert(child.material);
  });

  return used;
}

function countStats(root) {
  let triangles = 0;
  let vertices = 0;
  let meshes = 0;

  root.traverse((child) => {
    if (!child.isMesh) return;
    meshes++;
    const geometry = child.geometry;
    if (!geometry) return;
    const position = geometry.attributes.position;
    if (position) vertices += position.count;
    if (geometry.index) triangles += geometry.index.count / 3;
    else if (position) triangles += position.count / 3;
  });

  return { triangles: Math.round(triangles), vertices, meshes };
}

const ELEMENT_COLLATOR = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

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

function formatTriangles(count) {
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(count >= 10000000 ? 1 : 2).replace('.', ',')}M`;
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(count >= 10000 ? 0 : 1).replace('.', ',')}k`;
  }
  return String(count);
}

function groupColor(label) {
  let hash = 0;
  for (let i = 0; i < label.length; i++) {
    hash = (hash * 31 + label.charCodeAt(i)) % 360;
  }
  return `hsl(${hash}, 38%, 64%)`;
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

  const total = state.elements.length;
  const types = state.elementGroups.length;
  const hidden = state.elements.reduce((count, element) => count + (element.object.visible ? 0 : 1), 0);

  let text = `${types} ${countWord(types, 'type')} · ${total} ${countWord(total, 'element')}`;
  if (hidden > 0) text += ` · ${hidden} ${t('hiddenWord')}`;
  dom.elementsMeta.textContent = text;
}

function updateVisibilitySummary() {
  const total = state.elements.length;
  const hidden = state.elements.reduce((count, element) => count + (element.object.visible ? 0 : 1), 0);

  contactShadow.visible = total === 0 ? true : hidden < total;
  dom.btnShowAllElements.disabled = hidden === 0;
  dom.btnElements.classList.toggle('has-hidden', hidden > 0);
  updatePanelMeta();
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
  };
}

function historyStatesEqual(a, b) {
  if (!a || !b) return false;
  if (a.wireframe !== b.wireframe || a.grid !== b.grid || a.autoRotate !== b.autoRotate) return false;
  if (JSON.stringify(a.facade) !== JSON.stringify(b.facade)) return false;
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
  syncToolbar();
  refreshSelectionUI();
}

function resetHistory() {
  state.historyUndo = [];
  state.historyRedo = [];
}

function recordHistoryAction(label, mutate) {
  if (!state.hasModel) {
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

function undoHistory() {
  if (!state.hasModel) return;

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
  if (!state.hasModel) return;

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

function isEffectivelyVisible(object) {
  let node = object;
  while (node && node !== modelHolder && node !== modelSources) {
    if (!node.visible) return false;
    node = node.parent;
  }
  return true;
}

const orbitPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function elementPickTargets() {
  const targets = [];

  if (state.batches.length) {
    targets.push(...state.batches);
    for (const element of state.unbatchedElements) {
      if (element.object.visible && isEffectivelyVisible(element.object)) targets.push(element.object);
    }
  } else {
    for (const element of state.elements) {
      if (element.object.visible && isEffectivelyVisible(element.object)) targets.push(element.object);
    }
  }

  return targets;
}

function resolveBatchedHit(hit) {
  const batch = hit.object;
  if (!batch?.isBatchedMesh || hit.batchId === undefined) return hit;

  const source = state.batchSources?.get(batch)?.[hit.batchId];
  if (!source) return hit;

  let face = hit.face;
  if (face) {
    const geometryId = batch.getGeometryIdAt(hit.batchId);
    const range = batch.getGeometryRangeAt(geometryId, {});
    face = {
      ...face,
      a: face.a - range.vertexStart,
      b: face.b - range.vertexStart,
      c: face.c - range.vertexStart,
    };
  }

  return { ...hit, object: source.mesh, face, batchedObject: batch };
}

function clearHoverHighlight() {
  if (!hoverHighlightMesh) return;
  hoverHighlightGroup.remove(hoverHighlightMesh);
  hoverHighlightMesh.traverse((child) => child.geometry?.dispose?.());
  hoverHighlightMesh = null;
}

function buildCoplanarFaceGeometry(mesh, face) {
  const geometry = mesh.geometry;
  const position = geometry?.attributes?.position;
  const index = geometry?.index;
  if (!position) return null;

  const triangleCount = Math.floor((index ? index.count : position.count) / 3);
  if (!triangleCount) return null;

  const seedIndices = [face.a, face.b, face.c];
  if (seedIndices.some((i) => !Number.isInteger(i) || i < 0 || i >= position.count)) return null;

  const pointA = new THREE.Vector3().fromBufferAttribute(position, seedIndices[0]);
  const pointB = new THREE.Vector3().fromBufferAttribute(position, seedIndices[1]);
  const pointC = new THREE.Vector3().fromBufferAttribute(position, seedIndices[2]);
  const normal = pointB.clone().sub(pointA).cross(pointC.clone().sub(pointA));
  if (normal.lengthSq() < 1e-20) return null;
  normal.normalize();
  const planeOffset = -normal.dot(pointA);

  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const size = new THREE.Vector3();
  geometry.boundingBox?.getSize(size);
  const diagonal = size.length() || 1;
  const tolerance = Math.max(1e-7, diagonal * 2e-6);
  const grid = Math.max(tolerance * 8, 1e-7);
  const vertexKey = (v) => `${Math.round(v.x / grid)},${Math.round(v.y / grid)},${Math.round(v.z / grid)}`;
  const seedKey = [vertexKey(pointA), vertexKey(pointB), vertexKey(pointC)].sort().join('|');

  const vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const triangle = [0, 0, 0];
  const candidates = [];
  const keyMap = new Map();
  let seedCandidate = -1;

  for (let t = 0; t < triangleCount; t += 1) {
    if (index) {
      triangle[0] = index.getX(t * 3);
      triangle[1] = index.getX(t * 3 + 1);
      triangle[2] = index.getX(t * 3 + 2);
    } else {
      triangle[0] = t * 3;
      triangle[1] = t * 3 + 1;
      triangle[2] = t * 3 + 2;
    }

    if (triangle[0] === triangle[1] || triangle[1] === triangle[2] || triangle[0] === triangle[2]) continue;

    for (let k = 0; k < 3; k += 1) vertices[k].fromBufferAttribute(position, triangle[k]);
    const distanceA = normal.dot(vertices[0]) + planeOffset;
    const distanceB = normal.dot(vertices[1]) + planeOffset;
    const distanceC = normal.dot(vertices[2]) + planeOffset;
    if (Math.abs(distanceA) > tolerance || Math.abs(distanceB) > tolerance || Math.abs(distanceC) > tolerance) continue;

    const keys = [vertexKey(vertices[0]), vertexKey(vertices[1]), vertexKey(vertices[2])];
    const candidate = {
      ia: triangle[0],
      ib: triangle[1],
      ic: triangle[2],
      keys,
    };
    const candidateIndex = candidates.length;
    candidates.push(candidate);

    for (const key of keys) {
      let bucket = keyMap.get(key);
      if (!bucket) {
        bucket = [];
        keyMap.set(key, bucket);
      }
      bucket.push(candidateIndex);
    }

    if (seedCandidate < 0 && [...keys].sort().join('|') === seedKey) seedCandidate = candidateIndex;
  }

  if (seedCandidate < 0 || !candidates.length) return null;

  const visited = new Uint8Array(candidates.length);
  const queue = [seedCandidate];
  const component = [];
  const maxTriangles = 3000;
  visited[seedCandidate] = 1;

  while (queue.length && component.length < maxTriangles) {
    const candidateIndex = queue.pop();
    const candidate = candidates[candidateIndex];
    component.push(candidate);

    for (const key of candidate.keys) {
      for (const neighbor of keyMap.get(key) || []) {
        if (visited[neighbor]) continue;
        visited[neighbor] = 1;
        queue.push(neighbor);
      }
    }
  }

  const positions = new Float32Array(component.length * 9);
  const vertex = new THREE.Vector3();
  let cursor = 0;
  for (const triangleInfo of component) {
    for (const vertexIndex of [triangleInfo.ia, triangleInfo.ib, triangleInfo.ic]) {
      vertex.fromBufferAttribute(position, vertexIndex).applyMatrix4(mesh.matrixWorld);
      positions[cursor] = vertex.x;
      positions[cursor + 1] = vertex.y;
      positions[cursor + 2] = vertex.z;
      cursor += 3;
    }
  }

  const edgeMap = new Map();
  for (const triangleInfo of component) {
    const [keyA, keyB, keyC] = triangleInfo.keys;
    const edges = [
      [keyA, keyB, triangleInfo.ia, triangleInfo.ib],
      [keyB, keyC, triangleInfo.ib, triangleInfo.ic],
      [keyC, keyA, triangleInfo.ic, triangleInfo.ia],
    ];

    for (const [key1, key2, start, end] of edges) {
      const edgeKey = key1 < key2 ? `${key1}|${key2}` : `${key2}|${key1}`;
      const edge = edgeMap.get(edgeKey);
      if (edge) edge.count += 1;
      else edgeMap.set(edgeKey, { count: 1, start, end });
    }
  }

  const outlinePositions = [];
  for (const edge of edgeMap.values()) {
    if (edge.count !== 1) continue;
    for (const vertexIndex of [edge.start, edge.end]) {
      vertex.fromBufferAttribute(position, vertexIndex).applyMatrix4(mesh.matrixWorld);
      outlinePositions.push(vertex.x, vertex.y, vertex.z);
    }
  }

  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  result.computeBoundingSphere();

  let outline = null;
  if (outlinePositions.length) {
    outline = new THREE.BufferGeometry();
    outline.setAttribute('position', new THREE.Float32BufferAttribute(outlinePositions, 3));
    outline.computeBoundingSphere();
  }

  return { surface: result, outline };
}

function highlightHitFace(hit) {
  clearHoverHighlight();
  if (!hit?.face || !hit.object?.isMesh || !hit.object.geometry?.attributes?.position) return;

  const resolved = resolveBatchedHit(hit);
  const mesh = resolved.object;
  const face = resolved.face;
  if (!face) return;

  const highlight = buildCoplanarFaceGeometry(mesh, face);
  if (!highlight) return;

  hoverHighlightMesh = new THREE.Mesh(highlight.surface, hoverFaceMaterial);
  hoverHighlightMesh.frustumCulled = false;
  hoverHighlightMesh.renderOrder = 1006;

  if (highlight.outline) {
    const outline = new THREE.LineSegments(highlight.outline, hoverFaceOutlineMaterial);
    outline.frustumCulled = false;
    outline.renderOrder = 1007;
    hoverHighlightMesh.add(outline);
  }

  hoverHighlightGroup.add(hoverHighlightMesh);
}

function pickScenePointAt(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  viewportPointer.set(x, y);
  viewportRaycaster.setFromCamera(viewportPointer, camera);

  const targets = elementPickTargets();
  const hits = viewportRaycaster.intersectObjects(targets, true);
  if (hits.length) return hits[0].point.clone();

  const ground = new THREE.Vector3();
  if (viewportRaycaster.ray.intersectPlane(orbitPlane, ground)) return ground;
  return null;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const ORBIT_FORWARD = new THREE.Vector3(0, 0, -1);
const ORBIT_RIGHT = new THREE.Vector3(1, 0, 0);

function applyCameraOrbitRotation(pivot, yaw, pitch) {
  const oldPosition = camera.position.clone();
  const oldQuaternion = camera.quaternion.clone();

  const yawQ = new THREE.Quaternion().setFromAxisAngle(WORLD_UP, yaw);
  const offset = camera.position.clone().sub(pivot).applyQuaternion(yawQ);
  camera.position.copy(pivot).add(offset);
  camera.quaternion.premultiply(yawQ);

  const right = ORBIT_RIGHT.clone().applyQuaternion(camera.quaternion).normalize();
  const pitchQ = new THREE.Quaternion().setFromAxisAngle(right, pitch);
  const offset2 = camera.position.clone().sub(pivot).applyQuaternion(pitchQ);
  camera.position.copy(pivot).add(offset2);
  camera.quaternion.premultiply(pitchQ);

  const forward = ORBIT_FORWARD.clone().applyQuaternion(camera.quaternion);
  if (Math.abs(forward.y) > 0.985) {
    camera.position.copy(oldPosition);
    camera.quaternion.copy(oldQuaternion);
    if (state.customOrbit) state.customOrbit.pendingPitch = 0;
  }
}

function flushCustomOrbit() {
  const orbit = state.customOrbit;
  if (!orbit) return;
  const yaw = orbit.pendingYaw;
  const pitch = orbit.pendingPitch;
  orbit.pendingYaw = 0;
  orbit.pendingPitch = 0;
  if (Math.abs(yaw) + Math.abs(pitch) > 0.000001) {
    applyCameraOrbitRotation(orbit.pivot, yaw, pitch);
  }
}

function finalizeCustomOrbit() {
  if (!state.customOrbit) return;

  const orbit = state.customOrbit;
  const targetDistance = orbit.targetDistance;
  state.customOrbit = null;

  const forward = ORBIT_FORWARD.clone().applyQuaternion(camera.quaternion).normalize();
  const fallbackDistance = camera.position.distanceTo(controls.target);
  const distance = Math.max(
    Number.isFinite(targetDistance) && targetDistance > 0 ? targetDistance : fallbackDistance,
    0.001,
  );
  controls.target.copy(camera.position).addScaledVector(forward, distance);
  clearZoomTracking();
}

function updateCustomOrbit(delta) {
  const orbit = state.customOrbit;
  if (!orbit) return;

  const ease = 1 - Math.exp(-10 * delta);
  const yaw = orbit.pendingYaw * ease;
  const pitch = orbit.pendingPitch * ease;
  if (Math.abs(yaw) + Math.abs(pitch) > 0.000001) {
    applyCameraOrbitRotation(orbit.pivot, yaw, pitch);
  }
  orbit.pendingYaw -= yaw;
  orbit.pendingPitch -= pitch;

  if (!orbit.active && Math.abs(orbit.pendingYaw) + Math.abs(orbit.pendingPitch) < 0.00015) {
    finalizeCustomOrbit();
  }
}

function pickElementAt(clientX, clientY) {
  if (!state.elementByObject || !state.elements.length) return null;

  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  viewportPointer.set(x, y);
  viewportRaycaster.setFromCamera(viewportPointer, camera);

  const targets = elementPickTargets();
  if (!targets.length) return null;

  const hits = viewportRaycaster.intersectObjects(targets, true);
  for (const hit of hits) {
    if (hit.batchId !== undefined && state.elementByBatch) {
      const element = state.elementByBatch.get(hit.object)?.[hit.batchId];
      if (element) return element;
      continue;
    }

    let node = hit.object;
    while (node && node !== modelHolder) {
      const element = state.elementByObject.get(node);
      if (element) return element;
      node = node.parent;
    }
  }
  return null;
}

const textureColorCache = new WeakMap();
let colorSampleCanvas = null;
let colorSampleContext = null;

function textureAverageColor(texture) {
  if (!texture || !texture.image) return null;
  if (textureColorCache.has(texture)) return textureColorCache.get(texture);

  const image = texture.image;
  if (!image.width || !image.height) return null;

  if (!colorSampleCanvas) {
    colorSampleCanvas = document.createElement('canvas');
    colorSampleCanvas.width = 16;
    colorSampleCanvas.height = 16;
    colorSampleContext = colorSampleCanvas.getContext('2d', { willReadFrequently: true });
  }

  try {
    colorSampleContext.clearRect(0, 0, 16, 16);
    colorSampleContext.drawImage(image, 0, 0, 16, 16);
    const data = colorSampleContext.getImageData(0, 0, 16, 16).data;
    let r = 0, g = 0, b = 0, count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      count++;
    }
    if (!count) return null;
    const color = { r: r / count / 255, g: g / count / 255, b: b / count / 255 };
    textureColorCache.set(texture, color);
    return color;
  } catch {
    return null;
  }
}

function materialAverageColor(material) {
  if (!material) return null;
  if (material.map) {
    const sampled = textureAverageColor(material.map);
    if (sampled) return sampled;
  }
  if (material.color) {
    return { r: material.color.r, g: material.color.g, b: material.color.b };
  }
  return null;
}

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h / 6, s, l };
}

function hslToRgb(h, s, l) {
  if (s === 0) return { r: l, g: l, b: l };
  const hue2rgb = (p, q, value) => {
    let t = value;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return { r: hue2rgb(p, q, h + 1 / 3), g: hue2rgb(p, q, h), b: hue2rgb(p, q, h - 1 / 3) };
}

function dominantSelectionColor(elements) {
  let r = 0, g = 0, b = 0, weightSum = 0;

  for (const element of elements) {
    element.object.traverse((mesh) => {
      if (!mesh.isMesh || !mesh.geometry) return;
      const position = mesh.geometry.attributes.position;
      const index = mesh.geometry.index;
      const triangleWeight = Math.max(1, index ? index.count : position ? position.count : 1);
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const weight = triangleWeight / Math.max(1, materials.length);

      for (const material of materials) {
        const color = materialAverageColor(material);
        if (!color) continue;
        r += color.r * weight;
        g += color.g * weight;
        b += color.b * weight;
        weightSum += weight;
      }
    });
  }

  if (weightSum > 0) {
    r /= weightSum;
    g /= weightSum;
    b /= weightSum;
  } else {
    r = g = b = 0.6;
  }

  const hsl = rgbToHsl(r, g, b);
  const isGray = hsl.s < 0.12;
  let hue = (hsl.h + 0.5) % 1;
  if (isGray) hue = hsl.l > 0.52 ? 0.62 : 0.2;
  const lightness = hsl.l > 0.55 ? 0.5 : 0.7;
  const rgb = hslToRgb(hue, 0.95, lightness);
  const hex = '#' + [rgb.r, rgb.g, rgb.b]
    .map((channel) => Math.round(Math.max(0, Math.min(1, channel)) * 255).toString(16).padStart(2, '0'))
    .join('');
  return hex;
}

const beamBadgeNodes = [];
const MAX_BEAM_BADGES = 40;

function collectElementVertices(element) {
  const points = [];
  element.object.updateWorldMatrix(true, true);

  element.object.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;
    const position = mesh.geometry.attributes.position;
    const index = mesh.geometry.index;
    const matrix = mesh.matrixWorld.elements;
    const total = index ? index.count : position.count;
    const stride = Math.max(1, Math.ceil(total / 24000));

    for (let i = 0; i < total; i += stride) {
      const vertex = index ? index.getX(i) : i;
      const x = position.getX(vertex);
      const y = position.getY(vertex);
      const z = position.getZ(vertex);
      points.push([
        matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
        matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
        matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
      ]);
    }
  });

  return points;
}

function normalizeVector(vector) {
  const length = Math.hypot(vector[0], vector[1], vector[2]);
  if (length < 1e-9) return null;
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

function perpendicularVector(axis) {
  const candidate = Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const projection = candidate[0] * axis[0] + candidate[1] * axis[1] + candidate[2] * axis[2];
  return normalizeVector(candidate.map((value, index) => value - axis[index] * projection)) || [0, 0, 1];
}

function convexHull2D(points) {
  const unique = [];
  const seen = new Set();

  for (const point of points) {
    const key = `${point[0].toFixed(5)}:${point[1].toFixed(5)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(point);
  }

  if (unique.length <= 2) return unique;

  unique.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (origin, a, b) =>
    (a[0] - origin[0]) * (b[1] - origin[1]) - (a[1] - origin[1]) * (b[0] - origin[0]);

  const lower = [];
  for (const point of unique) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) {
      lower.pop();
    }
    lower.push(point);
  }

  const upper = [];
  for (let i = unique.length - 1; i >= 0; i--) {
    const point = unique[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) {
      upper.pop();
    }
    upper.push(point);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function analyzeElementBox(points) {
  const count = points.length;
  if (count < 3) return null;

  const mean = [0, 0, 0];
  for (const point of points) {
    mean[0] += point[0];
    mean[1] += point[1];
    mean[2] += point[2];
  }
  mean[0] /= count;
  mean[1] /= count;
  mean[2] /= count;

  const covariance = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const point of points) {
    const x = point[0] - mean[0];
    const y = point[1] - mean[1];
    const z = point[2] - mean[2];
    covariance[0][0] += x * x;
    covariance[0][1] += x * y;
    covariance[0][2] += x * z;
    covariance[1][1] += y * y;
    covariance[1][2] += y * z;
    covariance[2][2] += z * z;
  }
  covariance[1][0] = covariance[0][1];
  covariance[2][0] = covariance[0][2];
  covariance[2][1] = covariance[1][2];

  const multiply = (matrix, vector) => [
    matrix[0][0] * vector[0] + matrix[0][1] * vector[1] + matrix[0][2] * vector[2],
    matrix[1][0] * vector[0] + matrix[1][1] * vector[1] + matrix[1][2] * vector[2],
    matrix[2][0] * vector[0] + matrix[2][1] * vector[1] + matrix[2][2] * vector[2],
  ];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  const axes = [];
  const work = covariance.map((row) => row.slice());

  for (let axisIndex = 0; axisIndex < 2; axisIndex++) {
    let vector = axisIndex === 0 ? [1, 0, 0] : perpendicularVector(axes[0]);

    for (let iteration = 0; iteration < 36; iteration++) {
      let next = multiply(work, vector);
      for (const axis of axes) {
        const projection = dot(next, axis);
        next = next.map((value, index) => value - axis[index] * projection);
      }
      const normalized = normalizeVector(next);
      if (!normalized) break;
      vector = normalized;
    }

    vector = normalizeVector(vector) || perpendicularVector(axes[0] || [0, 1, 0]);
    axes.push(vector);

    const lambda = dot(vector, multiply(covariance, vector));
    for (let row = 0; row < 3; row++) {
      for (let column = 0; column < 3; column++) {
        work[row][column] -= lambda * vector[row] * vector[column];
      }
    }
  }

  const third = normalizeVector([
    axes[0][1] * axes[1][2] - axes[0][2] * axes[1][1],
    axes[0][2] * axes[1][0] - axes[0][0] * axes[1][2],
    axes[0][0] * axes[1][1] - axes[0][1] * axes[1][0],
  ]) || [0, 0, 1];
  axes.push(third);

  const boxes = axes.map((axis) => {
    let min = Infinity;
    let max = -Infinity;
    for (const point of points) {
      const value = dot(point, axis);
      if (value < min) min = value;
      if (value > max) max = value;
    }
    return { axis, min, max, extent: max - min, mid: (min + max) / 2 };
  });

  boxes.sort((a, b) => b.extent - a.extent);
  if (!(boxes[0].extent > 0)) return null;

  const center = new THREE.Vector3();
  for (const box of boxes) {
    center.addScaledVector(new THREE.Vector3(box.axis[0], box.axis[1], box.axis[2]), box.mid);
  }

  return {
    length: boxes[0].extent,
    width: boxes[1].extent,
    depth: boxes[2].extent,
    sectionExtentA: boxes[1].extent,
    sectionExtentB: boxes[2].extent,
    center,
    lengthAxis: boxes[0].axis,
    sectionAxisA: boxes[1].axis,
    sectionAxisB: boxes[2].axis,
  };
}

function projectSectionHull(points, axisA, axisB) {
  const projected = points.map((point) => [
    point[0] * axisA[0] + point[1] * axisA[1] + point[2] * axisA[2],
    point[0] * axisB[0] + point[1] * axisB[1] + point[2] * axisB[2],
  ]);

  let hull = convexHull2D(projected);
  if (hull.length >= 3) return hull;

  const valuesA = projected.map((point) => point[0]);
  const valuesB = projected.map((point) => point[1]);
  const minA = Math.min(...valuesA);
  const maxA = Math.max(...valuesA);
  const minB = Math.min(...valuesB);
  const maxB = Math.max(...valuesB);
  return [[minA, minB], [maxA, minB], [maxA, maxB], [minA, maxB]];
}

function minimumAreaRectangle(hull) {
  if (hull.length < 3) return null;

  let best = null;
  for (let index = 0; index < hull.length; index++) {
    const a = hull[index];
    const b = hull[(index + 1) % hull.length];
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const [x, y] of hull) {
      const rotatedX = x * cos - y * sin;
      const rotatedY = x * sin + y * cos;
      if (rotatedX < minX) minX = rotatedX;
      if (rotatedX > maxX) maxX = rotatedX;
      if (rotatedY < minY) minY = rotatedY;
      if (rotatedY > maxY) maxY = rotatedY;
    }

    const width = maxX - minX;
    const height = maxY - minY;
    const area = width * height;
    if (!best || area < best.area) {
      best = { angle, minX, maxX, minY, maxY, width, height, area };
    }
  }

  return best;
}

function alignSectionHull(hull, rectangle) {
  const cos = Math.cos(-rectangle.angle);
  const sin = Math.sin(-rectangle.angle);
  return hull.map(([x, y]) => [
    x * cos - y * sin - rectangle.minX,
    x * sin + y * cos - rectangle.minY,
  ]);
}

function sliceElementSection(element, center, normal) {
  const axisA = perpendicularVector(normal);
  const axisB = normalizeVector([
    normal[1] * axisA[2] - normal[2] * axisA[1],
    normal[2] * axisA[0] - normal[0] * axisA[2],
    normal[0] * axisA[1] - normal[1] * axisA[0],
  ]) || [0, 0, 1];
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
    new THREE.Vector3(normal[0], normal[1], normal[2]),
    center,
  );
  const points = [];
  const maxTriangles = 120000;
  let triangleCount = 0;

  element.object.updateWorldMatrix(true, true);

  element.object.traverse((mesh) => {
    if (triangleCount >= maxTriangles) return;
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;

    const position = mesh.geometry.attributes.position;
    const index = mesh.geometry.index;
    const total = index ? index.count : position.count;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const next = new THREE.Vector3();

    const readVertex = (target, offset) => {
      const vertex = index ? index.getX(offset) : offset;
      return target.fromBufferAttribute(position, vertex).applyMatrix4(mesh.matrixWorld);
    };

    for (let i = 0; i + 2 < total; i += 3) {
      readVertex(a, i);
      readVertex(b, i + 1);
      readVertex(c, i + 2);

      const da = plane.distanceToPoint(a);
      const db = plane.distanceToPoint(b);
      const dc = plane.distanceToPoint(c);
      const distances = [da, db, dc];
      const vertices = [a, b, c];

      for (let edge = 0; edge < 3; edge++) {
        const d1 = distances[edge];
        const d2 = distances[(edge + 1) % 3];
        if ((d1 <= 0 && d2 > 0) || (d1 > 0 && d2 <= 0)) {
          const t = d1 / (d1 - d2);
          next.copy(vertices[edge]).lerp(vertices[(edge + 1) % 3], t);
          points.push([next.x, next.y, next.z]);
        }
      }

      triangleCount += 1;
      if (triangleCount >= maxTriangles) break;
    }
  });

  if (points.length < 3) return null;

  const hull = projectSectionHull(points, axisA, axisB);
  if (hull.length < 3) return null;

  return hull;
}

function measureAxis(points, axis) {
  let min = Infinity;
  let max = -Infinity;
  for (const point of points) {
    const value = point[0] * axis[0] + point[1] * axis[1] + point[2] * axis[2];
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return { axis, min, max, extent: max - min, mid: (min + max) / 2 };
}

function computeBeamMetrics(element) {
  if (element.beamMetrics) return element.beamMetrics;

  const points = collectElementVertices(element);
  const metrics = analyzeElementBox(points);
  if (!metrics) return null;

  element.object.updateWorldMatrix(true, true);
  const candidates = [];
  const addCandidate = (axis) => {
    const normal = normalizeVector(axis);
    if (!normal) return;
    if (candidates.some((candidate) => Math.abs(
      candidate[0] * normal[0] + candidate[1] * normal[1] + candidate[2] * normal[2],
    ) > 0.9999)) return;
    candidates.push(normal);
  };

  addCandidate(metrics.lengthAxis);
  addCandidate(metrics.sectionAxisA);
  addCandidate(metrics.sectionAxisB);

  const matrix = element.object.matrixWorld.elements;
  addCandidate([matrix[0], matrix[1], matrix[2]]);
  addCandidate([matrix[4], matrix[5], matrix[6]]);
  addCandidate([matrix[8], matrix[9], matrix[10]]);

  let best = null;
  for (const normal of candidates) {
    const hull = sliceElementSection(element, metrics.center, normal);
    if (!hull || hull.length < 3) continue;

    const rectangle = minimumAreaRectangle(hull);
    if (!rectangle || !(rectangle.width > 0) || !(rectangle.height > 0)) continue;

    const length = measureAxis(points, normal).extent;
    const area = rectangle.width * rectangle.height;
    const better = !best
      || area < best.area * 0.995
      || (area <= best.area * 1.005 && length > best.length);

    if (better) {
      best = { normal, hull, rectangle, length, area };
    }
  }

  if (best) {
    const normal = best.normal;
    const axisA = perpendicularVector(normal);
    const axisB = normalizeVector([
      normal[1] * axisA[2] - normal[2] * axisA[1],
      normal[2] * axisA[0] - normal[0] * axisA[2],
      normal[0] * axisA[1] - normal[1] * axisA[0],
    ]) || [0, 0, 1];
    const lengthInfo = measureAxis(points, normal);
    const sectionInfoA = measureAxis(points, axisA);
    const sectionInfoB = measureAxis(points, axisB);

    metrics.length = lengthInfo.extent;
    metrics.lengthAxis = normal;
    metrics.sectionAxisA = axisA;
    metrics.sectionAxisB = axisB;
    metrics.sectionExtentA = sectionInfoA.extent;
    metrics.sectionExtentB = sectionInfoB.extent;
    metrics.center = new THREE.Vector3();
    for (const info of [lengthInfo, sectionInfoA, sectionInfoB]) {
      metrics.center.addScaledVector(
        new THREE.Vector3(info.axis[0], info.axis[1], info.axis[2]),
        info.mid,
      );
    }

    metrics.hull = alignSectionHull(best.hull, best.rectangle);
    metrics.width = Math.max(best.rectangle.width, best.rectangle.height);
    metrics.depth = Math.min(best.rectangle.width, best.rectangle.height);
  } else {
    const hull = projectSectionHull(points, metrics.sectionAxisA, metrics.sectionAxisB);
    const rectangle = minimumAreaRectangle(hull);
    if (rectangle && rectangle.width > 0 && rectangle.height > 0) {
      metrics.hull = alignSectionHull(hull, rectangle);
      metrics.width = Math.max(rectangle.width, rectangle.height);
      metrics.depth = Math.min(rectangle.width, rectangle.height);
    } else {
      metrics.hull = hull;
    }
  }

  element.beamMetrics = metrics;
  return metrics;
}

function formatBeamSize(metrics) {
  const formatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
  const width = Math.max(1, Math.round(metrics.width * 1000));
  const depth = Math.max(1, Math.round(metrics.depth * 1000));
  return `${formatter.format(width)} × ${formatter.format(depth)} ${t('rulerUnitMm')}`;
}

function formatBeamLength(meters) {
  if (meters >= 1) {
    return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(meters)} ${t('rulerUnitM')}`;
  }
  if (meters >= 0.01) {
    return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(meters * 100)} ${t('rulerUnitCm')}`;
  }
  return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(meters * 1000)} ${t('rulerUnitMm')}`;
}

function formatFacadeSheetLength(meters) {
  if (meters >= 1) {
    return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 }).format(meters)} ${t('rulerUnitM')}`;
  }
  if (meters >= 0.01) {
    return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(meters * 100)} ${t('rulerUnitCm')}`;
  }
  return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(meters * 1000)} ${t('rulerUnitMm')}`;
}

function createSectionSvg(metrics) {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('viewBox', '0 0 64 44');
  svg.setAttribute('aria-hidden', 'true');

  const hull = metrics.hull;
  const xs = hull.map((point) => point[0]);
  const ys = hull.map((point) => point[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const width = Math.max(maxX - minX, 1e-6);
  const height = Math.max(maxY - minY, 1e-6);
  const padding = 6;
  const scale = Math.min((64 - padding * 2) / width, (44 - padding * 2) / height);
  const offsetX = (64 - width * scale) / 2;
  const offsetY = (44 - height * scale) / 2;

  const polygon = document.createElementNS(SVG_NAMESPACE, 'polygon');
  polygon.setAttribute('points', hull.map(([x, y]) =>
    `${offsetX + (x - minX) * scale},${offsetY + (y - minY) * scale}`).join(' '));
  polygon.setAttribute('fill', 'rgba(255, 138, 0, .16)');
  polygon.setAttribute('stroke', '#ff9a3c');
  polygon.setAttribute('stroke-width', '1.4');
  polygon.setAttribute('stroke-linejoin', 'round');
  svg.append(polygon);

  return svg;
}

function clearBeamBadges() {
  beamBadgeNodes.length = 0;
  dom.beamBadges.replaceChildren();
  dom.beamLeaders.replaceChildren();
}

function rebuildBeamBadges() {
  if (state.walkMode || state.rulerMode) {
    clearBeamBadges();
    return;
  }

  const selected = state.selectedElements.filter((element) => element.object.visible);

  if (!selected.length || selected.length > MAX_BEAM_BADGES) {
    if (beamBadgeNodes.length) clearBeamBadges();
    return;
  }

  clearBeamBadges();

  for (const element of selected) {
    const metrics = computeBeamMetrics(element);
    if (!metrics) continue;

    const badge = document.createElement('div');
    badge.className = 'beam-badge';

    const copy = document.createElement('div');
    copy.className = 'beam-badge-copy';

    const size = document.createElement('span');
    size.className = 'beam-badge-size';
    size.textContent = formatBeamSize(metrics);

    const length = document.createElement('span');
    length.className = 'beam-badge-length';
    length.textContent = formatBeamLength(metrics.length);

    copy.append(size, length);
    badge.append(createSectionSvg(metrics), copy);
    dom.beamBadges.append(badge);

    const leader = document.createElementNS(SVG_NAMESPACE, 'line');
    leader.classList.add('beam-leader');
    const dot = document.createElementNS(SVG_NAMESPACE, 'circle');
    dot.classList.add('beam-leader-dot');
    dot.setAttribute('r', '4.5');
    dom.beamLeaders.append(leader, dot);

    beamBadgeNodes.push({
      node: badge,
      leader,
      dot,
      metrics,
      position: metrics.center.clone(),
      width: badge.offsetWidth || 160,
      height: badge.offsetHeight || 52,
    });
  }

  updateBeamBadges();
}

const beamScreenProjected = new THREE.Vector3();
const beamScreenForward = new THREE.Vector3();
const beamScreenToPoint = new THREE.Vector3();
const beamCorner = new THREE.Vector3();

function beamScreenBounds(metrics, viewportWidth, viewportHeight) {
  const axes = [metrics.lengthAxis, metrics.sectionAxisA, metrics.sectionAxisB];
  const half = [
    metrics.length / 2,
    (metrics.sectionExtentA ?? metrics.width) / 2,
    (metrics.sectionExtentB ?? metrics.depth) / 2,
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let cornerIndex = 0; cornerIndex < 8; cornerIndex++) {
    const signs = [
      cornerIndex & 1 ? 1 : -1,
      cornerIndex & 2 ? 1 : -1,
      cornerIndex & 4 ? 1 : -1,
    ];

    let x = metrics.center.x;
    let y = metrics.center.y;
    let z = metrics.center.z;

    for (let axisIndex = 0; axisIndex < 3; axisIndex++) {
      const distance = half[axisIndex] * signs[axisIndex];
      const axis = axes[axisIndex];
      x += axis[0] * distance;
      y += axis[1] * distance;
      z += axis[2] * distance;
    }

    beamCorner.set(x, y, z).project(camera);
    if (beamCorner.z < -1 || beamCorner.z > 1) return null;

    const screenX = (beamCorner.x * 0.5 + 0.5) * viewportWidth;
    const screenY = (-beamCorner.y * 0.5 + 0.5) * viewportHeight;
    if (screenX < minX) minX = screenX;
    if (screenX > maxX) maxX = screenX;
    if (screenY < minY) minY = screenY;
    if (screenY > maxY) maxY = screenY;
  }

  return { minX, maxX, minY, maxY };
}

function rectanglesOverlap(a, b) {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

function hideBeamLeader(item) {
  if (item.leader) item.leader.style.display = 'none';
  if (item.dot) item.dot.style.display = 'none';
}

function updateBeamBadges() {
  if (!beamBadgeNodes.length || state.walkMode || state.rulerMode) return;

  camera.updateMatrixWorld();
  camera.getWorldDirection(beamScreenForward);

  const width = window.innerWidth;
  const height = window.innerHeight;
  const placed = [];
  const gap = 22;
  const beamObstacles = beamBadgeNodes
    .map((item) => beamScreenBounds(item.metrics, width, height))
    .filter(Boolean)
    .map((bounds) => ({
      left: bounds.minX,
      right: bounds.maxX,
      top: bounds.minY,
      bottom: bounds.maxY,
    }));

  for (const item of beamBadgeNodes) {
    hideBeamLeader(item);

    beamScreenToPoint.copy(item.position).sub(camera.position);
    if (beamScreenToPoint.dot(beamScreenForward) <= 0) {
      item.node.style.display = 'none';
      continue;
    }

    const bounds = beamScreenBounds(item.metrics, width, height);
    if (!bounds) {
      item.node.style.display = 'none';
      continue;
    }

    if (bounds.maxX < 0 || bounds.minX > width || bounds.maxY < 0 || bounds.minY > height) {
      item.node.style.display = 'none';
      continue;
    }

    const badgeWidth = item.width || 160;
    const badgeHeight = item.height || 52;
    const centerX = THREE.MathUtils.clamp(
      (bounds.minX + bounds.maxX) / 2,
      8 + badgeWidth / 2,
      width - 8 - badgeWidth / 2,
    );
    const centerY = THREE.MathUtils.clamp(
      (bounds.minY + bounds.maxY) / 2,
      8 + badgeHeight / 2,
      height - 8 - badgeHeight / 2,
    );

    const candidates = [];
    const horizontalOffsets = [0, -90, 90, -180, 180];
    const verticalOffsets = [0, -60, 60, -120, 120];

    const topY = bounds.minY - gap;
    if (topY - badgeHeight >= 8) {
      for (const offsetX of horizontalOffsets) {
        const x = THREE.MathUtils.clamp(
          centerX + offsetX,
          8 + badgeWidth / 2,
          width - 8 - badgeWidth / 2,
        );
        candidates.push({
          x,
          y: topY,
          transform: 'translate(-50%, -100%)',
          rect: {
            left: x - badgeWidth / 2,
            right: x + badgeWidth / 2,
            top: topY - badgeHeight,
            bottom: topY,
          },
        });
      }
    }

    const bottomY = bounds.maxY + gap;
    if (bottomY + badgeHeight <= height - 8) {
      for (const offsetX of horizontalOffsets) {
        const x = THREE.MathUtils.clamp(
          centerX + offsetX,
          8 + badgeWidth / 2,
          width - 8 - badgeWidth / 2,
        );
        candidates.push({
          x,
          y: bottomY,
          transform: 'translate(-50%, 0)',
          rect: {
            left: x - badgeWidth / 2,
            right: x + badgeWidth / 2,
            top: bottomY,
            bottom: bottomY + badgeHeight,
          },
        });
      }
    }

    const rightX = bounds.maxX + gap;
    if (rightX + badgeWidth <= width - 8) {
      for (const offsetY of verticalOffsets) {
        const y = THREE.MathUtils.clamp(
          centerY + offsetY,
          8 + badgeHeight / 2,
          height - 8 - badgeHeight / 2,
        );
        candidates.push({
          x: rightX,
          y,
          transform: 'translate(0, -50%)',
          rect: {
            left: rightX,
            right: rightX + badgeWidth,
            top: y - badgeHeight / 2,
            bottom: y + badgeHeight / 2,
          },
        });
      }
    }

    const leftX = bounds.minX - gap;
    if (leftX - badgeWidth >= 8) {
      for (const offsetY of verticalOffsets) {
        const y = THREE.MathUtils.clamp(
          centerY + offsetY,
          8 + badgeHeight / 2,
          height - 8 - badgeHeight / 2,
        );
        candidates.push({
          x: leftX,
          y,
          transform: 'translate(-100%, -50%)',
          rect: {
            left: leftX - badgeWidth,
            right: leftX,
            top: y - badgeHeight / 2,
            bottom: y + badgeHeight / 2,
          },
        });
      }
    }

    const freeCandidates = candidates.filter((candidate) =>
      !beamObstacles.some((rectangle) => rectanglesOverlap(candidate.rect, rectangle)));

    if (!freeCandidates.length) {
      item.node.style.display = 'none';
      continue;
    }

    let target = null;
    for (const candidate of freeCandidates) {
      if (!placed.some((rectangle) => rectanglesOverlap(candidate.rect, rectangle))) {
        target = candidate;
        break;
      }
    }

    if (!target) target = freeCandidates[0];

    item.node.style.display = '';
    item.node.style.transform = target.transform;
    item.node.style.left = `${target.x}px`;
    item.node.style.top = `${target.y}px`;
    placed.push(target.rect);

    beamScreenToPoint.copy(item.position).sub(camera.position);
    if (beamScreenToPoint.dot(beamScreenForward) > 0) {
      beamScreenProjected.copy(item.position).project(camera);
      if (beamScreenProjected.z >= -1 && beamScreenProjected.z <= 1) {
        const anchorX = (beamScreenProjected.x * 0.5 + 0.5) * width;
        const anchorY = (-beamScreenProjected.y * 0.5 + 0.5) * height;
        if (anchorX >= 0 && anchorX <= width && anchorY >= 0 && anchorY <= height) {
          const badgeX = (target.rect.left + target.rect.right) / 2;
          const badgeY = (target.rect.top + target.rect.bottom) / 2;
          item.leader.setAttribute('x1', String(badgeX));
          item.leader.setAttribute('y1', String(badgeY));
          item.leader.setAttribute('x2', String(anchorX));
          item.leader.setAttribute('y2', String(anchorY));
          item.dot.setAttribute('cx', String(anchorX));
          item.dot.setAttribute('cy', String(anchorY));
          item.leader.style.display = '';
          item.dot.style.display = '';
        }
      }
    }
  }
}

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
  refreshSelectionUI();
}

function setHideMode(enabled, announce = true) {
  if (enabled && state.facadeMode) exitFacadeMode();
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

  dom.elementsEmpty.hidden = matches > 0;
  if (query) {
    dom.elementsMeta.textContent = `${matches} ${t('of')} ${state.elements.length}`;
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

function makeElementDescriptor(object, fallbackName) {
  const name = String(object.name || '').trim() || fallbackName;
  return {
    object,
    name,
    nameLower: name.toLocaleLowerCase('ru'),
    triangles: elementTriangles(object),
  };
}

function collectObjGroups(root) {
  const candidates = root.children.length ? Array.from(root.children) : [root];
  const groups = new Map();
  let fallbackIndex = 0;

  for (const child of candidates) {
    if (!child || !child.isObject3D) continue;

    const materialNames = elementMaterialNames(child);
    materialNames.sort((a, b) => ELEMENT_COLLATOR.compare(a, b));
    const typeLabel = materialNames.length ? materialNames.join(' · ') : 'Без материала';
    const typeKey = materialNames.length ? JSON.stringify(materialNames) : '__none__';

    if (!groups.has(typeKey)) {
      groups.set(typeKey, {
        key: typeKey,
        label: typeLabel,
        color: groupColor(typeLabel),
        elements: [],
        collapsed: true,
      });
    }

    groups.get(typeKey).elements.push(makeElementDescriptor(child, `Элемент ${++fallbackIndex}`));
  }

  const sortedGroups = Array.from(groups.values());
  sortedGroups.sort((a, b) => {
    const aSpecial = a.key === '__none__';
    const bSpecial = b.key === '__none__';
    if (aSpecial !== bSpecial) return aSpecial ? 1 : -1;
    return ELEMENT_COLLATOR.compare(a.label, b.label);
  });
  for (const group of sortedGroups) {
    group.elements.sort((a, b) => ELEMENT_COLLATOR.compare(a.name, b.name));
  }
  return sortedGroups;
}

function daeTypeName(name) {
  const raw = String(name || '').trim();
  if (!raw) return '';

  const parts = raw.split(/\s+/);
  if (parts.length % 2 === 0) {
    const half = parts.length / 2;
    const first = parts.slice(0, half).join(' ');
    const second = parts.slice(half).join(' ');
    if (first.toLocaleLowerCase() === second.toLocaleLowerCase()) return first;
  }
  return raw;
}

function collectDaeGroups(root) {
  const isRenderable = (object) => Boolean(object && (object.isMesh || object.isLine || object.isPoints));
  const meshCache = new WeakMap();

  const hasMesh = (object) => {
    if (!object || !object.isObject3D) return false;
    if (meshCache.has(object)) return meshCache.get(object);

    let found = isRenderable(object);
    if (!found) {
      for (const child of object.children) {
        if (hasMesh(child)) {
          found = true;
          break;
        }
      }
    }
    meshCache.set(object, found);
    return found;
  };

  const isLeafElement = (node) => {
    if (!node || !node.isGroup || !node.children.length) return false;

    let hasDirectMesh = false;
    let hasNestedMeshGroup = false;

    for (const child of node.children) {
      if (isRenderable(child)) hasDirectMesh = true;
      else if (child.isGroup && hasMesh(child)) hasNestedMeshGroup = true;
    }
    return hasDirectMesh && !hasNestedMeshGroup;
  };

  const collectElements = (node, output) => {
    for (const child of node.children) {
      if (isRenderable(child)) {
        output.push(child);
      } else if (child.isGroup && hasMesh(child)) {
        if (isLeafElement(child)) output.push(child);
        else collectElements(child, output);
      }
    }
  };

  let typeRoot = root;
  while (typeRoot.children.length === 1) {
    const child = typeRoot.children[0];
    if (!child.isGroup || !child.children.length || !hasMesh(child)) break;
    typeRoot = child;
  }

  const groups = [];
  let fallbackIndex = 0;

  const addGroup = (rawLabel, objects) => {
    if (!objects.length) return;
    const label = daeTypeName(rawLabel) || `Группа ${groups.length + 1}`;
    const elements = objects.map((object) => makeElementDescriptor(object, `Элемент ${++fallbackIndex}`));
    elements.sort((a, b) => ELEMENT_COLLATOR.compare(a.name, b.name));
    groups.push({
      key: `dae:${groups.length}`,
      label,
      color: groupColor(label),
      elements,
      collapsed: true,
    });
  };

  const typeNodes = typeRoot.children.filter((child) => child.isGroup && hasMesh(child));
  const directMeshes = typeRoot.children.filter(isRenderable);
  const allLeaves = typeNodes.length > 1 && typeNodes.every(isLeafElement);

  if (allLeaves) {
    const objects = [...typeNodes, ...directMeshes];
    addGroup(typeRoot.name, objects);
  } else if (typeNodes.length) {
    for (const typeNode of typeNodes) {
      const elements = [];
      collectElements(typeNode, elements);
      addGroup(typeNode.name, elements);
    }
    if (directMeshes.length) addGroup(typeRoot.name, directMeshes);
  } else {
    const elements = [];
    collectElements(typeRoot, elements);
    if (elements.length) addGroup(typeRoot.name, elements);
  }

  if (!groups.length) {
    const elements = [];
    root.traverse((object) => {
      if (isRenderable(object)) elements.push(object);
    });
    addGroup(root.name || 'Модель', elements);
  }

  return groups;
}

function buildElementsPanel(root, panelMode = 'obj') {
  exitFacadeMode();
  clearFacadeRows();
  resetHistory();
  clearSelection();
  dom.elementsList.replaceChildren();
  dom.elementsSearch.value = '';
  dom.elementsList.classList.remove('searching');
  dom.elementsEmpty.hidden = true;

  state.elements = [];
  state.elementGroups = [];

  let panelGroups = panelMode === 'dae' ? collectDaeGroups(root) : collectObjGroups(root);
  dom.elementsGroupNote.textContent = panelMode === 'dae' ? t('byDae') : t('byMaterial');

  const osbElements = [];
  panelGroups = panelGroups.filter((group) => {
    const remaining = [];
    for (const element of group.elements) {
      if (/^board(?:$|[^a-z])/i.test(element.name)) osbElements.push(element);
      else remaining.push(element);
    }
    group.elements = remaining;
    return remaining.length > 0;
  });
  if (osbElements.length) {
    panelGroups.unshift({
      key: 'osb',
      label: 'OSB',
      color: groupColor('OSB'),
      elements: osbElements,
      collapsed: true,
    });
  }

  const seenNames = new Map();
  for (const group of panelGroups) {
    for (const element of group.elements) {
      const seen = seenNames.get(element.name) || 0;
      seenNames.set(element.name, seen + 1);
      element.displayName = seen === 0 ? element.name : `${element.name} · ${seen + 1}`;
    }
  }

  const fragment = document.createDocumentFragment();

  panelGroups.forEach((group, groupIndex) => {
    const groupEl = document.createElement('div');
    groupEl.className = 'element-group';
    groupEl.dataset.group = String(groupIndex);
    groupEl.setAttribute('role', 'listitem');

    const head = document.createElement('div');
    head.className = 'element-group-head';

    const caret = document.createElement('button');
    caret.type = 'button';
    caret.className = 'group-caret';
    caret.setAttribute('aria-expanded', 'true');
    caret.setAttribute('aria-label', `Свернуть группу ${group.label}`);
    const caretSvg = document.createElementNS(SVG_NAMESPACE, 'svg');
    caretSvg.setAttribute('viewBox', '0 0 24 24');
    caretSvg.setAttribute('aria-hidden', 'true');
    const caretUse = document.createElementNS(SVG_NAMESPACE, 'use');
    caretUse.setAttribute('href', '#i-chevron');
    caretSvg.append(caretUse);
    caret.append(caretSvg);

    const dot = document.createElement('span');
    dot.className = 'group-dot';
    dot.style.background = group.color;
    dot.style.color = group.color;

    const groupName = document.createElement('span');
    groupName.className = 'group-name';
    groupName.textContent = group.label;
    groupName.title = group.label;

    const count = document.createElement('span');
    count.className = 'group-count';
    count.textContent = String(group.elements.length);

    const groupEye = makeEyeControl();
    groupEye.button.classList.add('group-eye');

    head.append(caret, dot, groupName, count, groupEye.button);

    const items = document.createElement('div');
    items.className = 'element-items';
    items.setAttribute('role', 'list');

    const groupState = {
      ...group,
      el: groupEl,
      caret,
      countEl: count,
      eye: groupEye.button,
      eyeUse: groupEye.use,
      itemsEl: items,
    };

    group.elements.forEach((element) => {
      const index = state.elements.length;
      const row = document.createElement('div');
      row.className = 'element-item';
      row.dataset.element = String(index);
      row.setAttribute('role', 'listitem');

      const name = document.createElement('span');
      name.className = 'element-name';
      name.textContent = element.displayName || element.name;
      name.title = element.displayName || element.name;

      const triangles = document.createElement('span');
      triangles.className = 'element-tris';
      triangles.textContent = formatTriangles(element.triangles);
      triangles.title = `${INTEGER.format(element.triangles)} треугольников`;

      const eye = makeEyeControl();
      eye.button.classList.add('item-eye');
      eye.use.setAttribute('href', '#i-eye');

      row.append(name, triangles, eye.button);
      items.append(row);

      element.row = row;
      element.eye = eye.button;
      element.eyeUse = eye.use;
      element.group = groupState;
      state.elements.push(element);
    });

    groupEl.append(head, items);
    fragment.append(groupEl);
    if (groupState.collapsed) setGroupCollapsed(groupState, true);
    state.elementGroups.push(groupState);
  });

  dom.elementsList.append(fragment);
  dom.elementsCount.textContent = INTEGER.format(state.elements.length);
  dom.elementsEmpty.hidden = state.elements.length > 0;
  dom.elementsEmpty.textContent = state.elements.length ? t('none') : t('noElements');

  state.elementByObject = new WeakMap();
  for (const element of state.elements) {
    element.object.visible = true;
    state.elementByObject.set(element.object, element);
    updateElementRow(element);
  }
  for (const group of state.elementGroups) {
    syncGroupState(group);
  }
  updateVisibilitySummary();

  const complex = state.elementGroups.length > 1 || state.elements.length > 8;
  const autoOpen = !state.panelTouched && window.innerWidth > 900 && complex;
  setPanelOpen(autoOpen ? true : state.panelOpen, false);
  prepareFacadeTargets();
}

function isBatchableMesh(mesh) {
  if (!mesh || !mesh.isMesh || mesh.isSkinnedMesh || mesh.isInstancedMesh) return false;
  if (!mesh.geometry || !mesh.geometry.attributes.position) return false;
  if (Array.isArray(mesh.material) || !mesh.material) return false;
  if (mesh.geometry.morphAttributes && Object.keys(mesh.geometry.morphAttributes).length) return false;

  const drawCount = mesh.geometry.drawRange?.count ?? Infinity;
  if (Number.isFinite(drawCount) && drawCount < mesh.geometry.attributes.position.count) return false;

  return true;
}

function elementBatchMeshes(element) {
  const meshes = [];
  let batchable = true;

  element.object.traverse((child) => {
    if (!child.isMesh) return;
    if (!isBatchableMesh(child)) {
      batchable = false;
      return;
    }
    meshes.push(child);
  });

  return batchable && meshes.length ? meshes : null;
}

function batchLayoutKey(mesh) {
  const geometry = mesh.geometry;
  const attributes = Object.keys(geometry.attributes).sort().map((name) => {
    const attribute = geometry.attributes[name];
    const arrayType = attribute.isInterleavedBufferAttribute
      ? 'interleaved'
      : attribute.array?.constructor?.name || 'unknown';
    return `${name}:${attribute.itemSize}:${attribute.normalized ? 1 : 0}:${arrayType}`;
  }).join(',');

  return `${mesh.material.uuid}|${geometry.index ? 'indexed' : 'plain'}|${attributes}`;
}

function buildBatchedModel() {
  const groups = new Map();
  const batchedElements = [];
  const unbatchedElements = [];

  for (const element of state.elements) {
    element.batchRefs = [];
    const meshes = elementBatchMeshes(element);

    if (!meshes) {
      unbatchedElements.push(element);
      continue;
    }

    batchedElements.push(element);
    for (const mesh of meshes) {
      const key = batchLayoutKey(mesh);
      let group = groups.get(key);
      if (!group) {
        group = { material: mesh.material, meshes: [] };
        groups.set(key, group);
      }
      group.meshes.push({ mesh, element });
    }
  }

  state.batches = [];
  state.unbatchedElements = unbatchedElements;
  state.elementByBatch = new WeakMap();
  state.batchSources = new WeakMap();

  if (!batchedElements.length) return;

  modelHolder.updateMatrixWorld(true);

  for (const group of groups.values()) {
    let vertexCount = 0;
    let indexCount = 0;

    for (const item of group.meshes) {
      const geometry = item.mesh.geometry;
      geometry.computeBoundingSphere();
      vertexCount += geometry.attributes.position.count;
      if (geometry.index) indexCount += geometry.index.count;
    }

    const batch = new THREE.BatchedMesh(group.meshes.length, vertexCount, indexCount, group.material);
    batch.name = `Batch: ${group.material.name || 'material'}`;
    batch.perObjectFrustumCulled = true;
    batch.sortObjects = Boolean(group.material.transparent);

    state.batches.push(batch);
    modelHolder.add(batch);

    const elements = new Array(group.meshes.length);
    const sources = new Array(group.meshes.length);

    for (const { mesh, element } of group.meshes) {
      const geometryId = batch.addGeometry(mesh.geometry);
      const instanceId = batch.addInstance(geometryId);
      elements[instanceId] = element;
      sources[instanceId] = { mesh, element };
      element.batchRefs.push({ batch, instanceId });
    }

    state.elementByBatch.set(batch, elements);
    state.batchSources.set(batch, sources);
  }

  for (const element of batchedElements) {
    modelSources.attach(element.object);
  }
  modelSources.updateMatrixWorld(true);

  for (const batch of state.batches) {
    const sources = state.batchSources.get(batch);
    for (let index = 0; index < sources.length; index++) {
      batch.setMatrixAt(index, sources[index].mesh.matrixWorld);
    }
    batch.computeBoundingSphere();
  }
}

function resetBatchedModel() {
  for (const batch of state.batches) {
    batch.removeFromParent();
    batch.dispose();
  }

  for (const element of state.elements) {
    element.batchRefs = [];
    if (element.object.parent === modelSources) {
      modelHolder.attach(element.object);
    }
  }

  state.batches = [];
  state.unbatchedElements = state.elements.slice();
  state.batchSources = null;
  state.elementByBatch = null;
}

function disposeObject(root) {
  const materials = new Set();
  const textures = new Set();

  root.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (!child.material) return;
    const list = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of list) materials.add(material);
  });

  for (const material of materials) {
    for (const key of Object.keys(material)) {
      const value = material[key];
      if (value && value.isTexture) textures.add(value);
    }
    material.dispose();
  }
  for (const texture of textures) texture.dispose();

  root.removeFromParent();
}

function clearModel() {
  while (modelHolder.children.length) {
    disposeObject(modelHolder.children[0]);
  }

  while (modelSources.children.length) {
    const child = modelSources.children[0];
    child.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
    });
    child.removeFromParent();
  }

  state.batches = [];
  state.unbatchedElements = [];
  state.batchSources = null;
  state.elementByBatch = null;
}

function updateStage(radius) {
  const discScale = radius * 8;
  stageDisc.scale.setScalar(discScale);
  stageDisc.position.y = -radius * 0.0025;

  const footprintX = Math.max(state.size.x, radius * 0.16);
  const footprintZ = Math.max(state.size.z, radius * 0.16);
  contactShadow.scale.set(footprintX * 1.62, footprintZ * 1.62, 1);
  contactShadow.position.set(footprintX * 0.08, -radius * 0.001, footprintZ * 0.22);

  if (gridHelper) {
    gridHelper.removeFromParent();
    gridHelper.geometry.dispose();
    gridHelper.material.dispose();
    gridHelper = null;
  }

  gridHelper = new THREE.GridHelper(radius * 14, 70, 0x53617a, 0x2b3442);
  gridHelper.material.transparent = true;
  gridHelper.material.opacity = 0.55;
  gridHelper.material.depthWrite = false;
  gridHelper.renderOrder = 2;
  gridHelper.position.y = -radius * 0.0004;
  gridHelper.visible = state.grid;
  stageGroup.add(gridHelper);
  stageGroup.visible = true;
}

function updateLights(radius, height) {
  const center = new THREE.Vector3(0, height * 0.45, 0);
  keyTarget.position.copy(center);

  keyLight.position.set(
    center.x - radius * 1.8,
    center.y + radius * 2.1,
    center.z + radius * 1.9,
  );
  fillLight.position.set(radius * 3.1, center.y + radius * 1.4, radius * 2.1);
  fillLight.intensity = 0.8;

  rimLight.position.set(-radius * 2.8, center.y + radius * 2.1, -radius * 3.3);
  rimLight.intensity = 1.45;

  hemiLight.intensity = 0.34;
}

function computeFit() {
  const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
  const tanVertical = Math.tan(halfFov);
  const tanHorizontal = tanVertical * camera.aspect;

  const target = new THREE.Vector3(0, state.height * 0.5, 0);
  const direction = new THREE.Vector3(1, 0.68, 1.15).normalize();
  const elevation = Math.asin(direction.y);
  const horizontal = Math.cos(elevation);
  const startYaw = Math.atan2(direction.x, direction.z);

  const halfX = Math.max(state.size.x * 0.5, 0.0001);
  const halfY = Math.max(state.height * 0.5, 0.0001);
  const halfZ = Math.max(state.size.z * 0.5, 0.0001);
  const up = new THREE.Vector3(0, 1, 0);
  const rel = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const cameraUp = new THREE.Vector3();

  let distance = 0;
  const steps = 32;

  for (let i = 0; i < steps; i++) {
    const yaw = startYaw + (i / steps) * Math.PI * 2;
    dir.set(Math.sin(yaw) * horizontal, Math.sin(elevation), Math.cos(yaw) * horizontal);
    forward.copy(dir).negate();
    right.crossVectors(forward, up).normalize();
    cameraUp.crossVectors(right, forward).normalize();

    for (const x of [-halfX, halfX]) {
      for (const y of [-halfY, halfY]) {
        for (const z of [-halfZ, halfZ]) {
          rel.set(x, y, z);
          const required = rel.dot(dir) + Math.max(
            Math.abs(rel.dot(right)) / tanHorizontal,
            Math.abs(rel.dot(cameraUp)) / tanVertical,
          );
          if (required > distance) distance = required;
        }
      }
    }
  }

  distance = Math.max(distance, state.radius * 0.1) * 1.18;
  if (camera.aspect < 0.8) distance *= 1.2;
  const position = target.clone().addScaledVector(direction, distance);

  return { position, target, distance };
}

function applyCameraLimits() {
  camera.near = Math.max(state.radius * 0.0015, 0.00005);
  camera.far = Math.max(state.radius * 160, 20);
  camera.updateProjectionMatrix();

  controls.minDistance = 0.000001;
  controls.maxDistance = 1e9;
  controls.maxTargetRadius = 1e9;
}

function clearZoomTracking() {
  state.zoomTargetDistance = null;
  state.zoomAnchor = null;
  state.zoomStartCameraOffset = null;
  state.zoomStartTargetOffset = null;
  state.zoomStartDistance = 0;
}

function updateCameraClipPlanes() {
  if (!state.hasModel) return;

  const distance = camera.position.distanceTo(controls.target);
  const near = Math.max(distance * 0.001, 0.000001);
  const far = Math.max(distance * 10, state.radius * 200, 100);

  const nearChanged = Math.abs(camera.near - near) > Math.max(near * 0.01, 1e-9);
  const farChanged = Math.abs(camera.far - far) > Math.max(far * 0.01, 1e-6);
  if (nearChanged || farChanged) {
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
  }
}

function flyTo(position, target, duration = 950) {
  clearZoomTracking();
  state.pivotTween = null;
  state.customOrbit = null;
  if (REDUCED_MOTION || duration <= 0) {
    camera.position.copy(position);
    controls.target.copy(target);
    controls.update();
    state.tween = null;
    return;
  }

  state.tween = {
    fromPosition: camera.position.clone(),
    toPosition: position.clone(),
    fromTarget: controls.target.clone(),
    toTarget: target.clone(),
    start: performance.now(),
    duration,
  };
}

function resetView(animate = true) {
  if (!state.hasModel) return;
  const fit = computeFit();
  applyCameraLimits();
  state.userInteracted = false;
  flyTo(fit.position, fit.target, animate ? 900 : 0);
}

function syncToolbar() {
  dom.btnRotate.classList.toggle('active', state.autoRotate);
  dom.btnWire.classList.toggle('active', state.wireframe);
  dom.btnGrid.classList.toggle('active', state.grid);
  dom.btnElements.classList.toggle('active', state.panelOpen);
  dom.btnHideMode.classList.toggle('active', state.hideMode);
  dom.btnRuler.classList.toggle('active', state.rulerMode);
  dom.btnRuler.setAttribute('aria-pressed', String(state.rulerMode));
  dom.btnWalk.classList.toggle('active', state.walkMode);
  dom.btnWalk.setAttribute('aria-pressed', String(state.walkMode));
  dom.btnRotate.setAttribute('aria-pressed', String(state.autoRotate));
  dom.btnWire.setAttribute('aria-pressed', String(state.wireframe));
  dom.btnGrid.setAttribute('aria-pressed', String(state.grid));
  dom.btnElements.setAttribute('aria-pressed', String(state.panelOpen));
  dom.btnHideMode.setAttribute('aria-pressed', String(state.hideMode));
}

function detectFloorLevel(object) {
  object.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(object);
  if (bounds.isEmpty()) return 0;

  const height = bounds.max.y - bounds.min.y;
  if (height <= 1e-9) return bounds.min.y;

  const lowLimit = bounds.min.y + height * 0.3;
  const bucketSize = Math.max(height * 0.002, 1e-5);
  const buckets = new Map();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  object.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;
    const position = mesh.geometry.attributes.position;
    const index = mesh.geometry.index;
    const triangles = index ? index.count / 3 : position.count / 3;

    for (let t = 0; t < triangles; t++) {
      const ia = index ? index.getX(t * 3) : t * 3;
      const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      a.fromBufferAttribute(position, ia).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(position, ib).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(position, ic).applyMatrix4(mesh.matrixWorld);

      ab.subVectors(b, a);
      ac.subVectors(c, a);
      cross.crossVectors(ab, ac);
      const doubleArea = cross.length();
      if (doubleArea < 1e-9) continue;
      if (cross.y / doubleArea < 0.75) continue;

      const centerY = (a.y + b.y + c.y) / 3;
      if (centerY > lowLimit) continue;

      const key = Math.round(centerY / bucketSize);
      buckets.set(key, (buckets.get(key) || 0) + doubleArea * 0.5);
    }
  });

  let bestKey = null;
  let bestArea = 0;
  for (const [key, area] of buckets) {
    if (area > bestArea) {
      bestArea = area;
      bestKey = key;
    }
  }

  if (bestKey === null) return bounds.min.y;
  const footprint = Math.max((bounds.max.x - bounds.min.x) * (bounds.max.z - bounds.min.z), 1e-6);
  if (bestArea < footprint * 0.02) return bounds.min.y;
  return bestKey * bucketSize;
}

function commitModel(object, modelFile, info, urls, materialMode, materials, panelMode = 'obj') {
  const previousUrls = state.objectUrls;

  clearModel();
  modelHolder.add(object);
  state.materials = materials;
  state.modelType = panelMode;

  state.objectUrls = urls;
  for (const url of previousUrls) URL.revokeObjectURL(url);

  state.hasModel = true;
  state.fileName = modelFile.name;
  state.radius = info.radius;
  state.height = info.height;
  state.size.copy(info.size);
  state.groundY = detectFloorLevel(object);
  state.userInteracted = false;

  const heavy = info.triangles > 1500000 || info.meshes > 2500;
  state.maxPixelRatio = heavy ? 1.25 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, state.maxPixelRatio));
  renderer.setSize(dom.canvas.clientWidth || window.innerWidth, dom.canvas.clientHeight || window.innerHeight, false);
  if (heavy) state.autoRotate = false;

  updateStage(info.radius);
  updateLights(info.radius, info.height);
  applyCameraLimits();

  scene.fog.near = info.radius * 4.2;
  scene.fog.far = info.radius * 18;

  const fit = computeFit();
  const introDistance = fit.distance * 1.16;
  camera.position.copy(fit.target).addScaledVector(
    fit.position.clone().sub(fit.target).normalize(),
    introDistance,
  );
  controls.target.copy(fit.target);
  controls.update();
  flyTo(fit.position, fit.target, 1050);

  dom.fileName.textContent = modelFile.name;
  state.fileSize = modelFile.size;
  state.materialModeKey = materialMode.includes('DAE') ? 'materialsDae' : materialMode.includes('MTL') ? 'materialsMtl' : 'studioMaterial';
  state.meshCount = info.meshes;
  updateFileSub();
  dom.statTris.textContent = INTEGER.format(info.triangles);
  dom.statVerts.textContent = INTEGER.format(info.vertices);
  dom.statMeshes.textContent = INTEGER.format(info.meshes);
  dom.meshWord.textContent = countWord(info.meshes, 'mesh');
  dom.dimensions.textContent =
    `${formatDimension(info.size.x)} × ${formatDimension(info.size.y)} × ${formatDimension(info.size.z)}`;

  document.title = `${modelFile.name} — DAE Studio`;
  decoGroup.visible = false;
  document.body.classList.add('has-model');
  dom.emptyState.setAttribute('aria-hidden', 'true');
  for (const button of [dom.btnElements, dom.btnHideMode, dom.btnReset, dom.btnRotate, dom.btnWire, dom.btnGrid, dom.btnRuler, dom.btnWalk, dom.btnShot]) {
    button.disabled = false;
  }
  syncToolbar();
  buildElementsPanel(object, panelMode);
  try {
    buildBatchedModel();
  } catch (error) {
    console.warn('Batching failed; using standard rendering.', error);
    resetBatchedModel();
  }
}

function createAssetManager(files, urls, blobUrls) {
  const filesByName = new Map();

  for (const file of files) {
    const key = file.name.toLowerCase();
    if (!filesByName.has(key)) filesByName.set(key, file);
  }

  const manager = new THREE.LoadingManager();
  manager.addHandler(/\.tga$/i, new TGALoader(manager));

  manager.setURLModifier((url) => {
    if (!url || url.startsWith('blob:') || url.startsWith('data:')) return url;
    let decoded = url;
    try {
      decoded = decodeURIComponent(url);
    } catch {
      // Keep the original URL if decoding fails.
    }
    const path = decoded.split(/[?#]/)[0];
    const name = baseName(path);
    const file = filesByName.get(name);
    if (file) {
      if (!blobUrls.has(file)) {
        const blobUrl = URL.createObjectURL(file);
        blobUrls.set(file, blobUrl);
        urls.push(blobUrl);
      }
      return blobUrls.get(file);
    }
    if (IMAGE_FILE.test(name)) {
      state.missingTextures.add(path.split(/[\\/]/).pop());
      return MISSING_TEXTURE;
    }
    return url;
  });

  manager.onError = (url) => {
    if (typeof url === 'string' && !url.startsWith('data:')) {
      state.missingTextures.add(url.split(/[?#]/)[0].split(/[\\/]/).pop());
    }
  };

  return manager;
}

async function loadObjModel(objFile, files) {
  state.loading = true;
  state.missingTextures = new Set();
  const urls = [];
  const blobUrls = new Map();
  const manager = createAssetManager(files, urls, blobUrls);

  showLoader(objFile);
  setLoaderStatus('Чтение файла');

  let objText = '';
  try {
    objText = await readTextFile(objFile, (progress) => {
      setRing(progress, false);
    });

    setRing(100, false);
    setRing(0, true);
    setLoaderStatus('Разбор геометрии');
    await nextPaint();

    const header = objText.slice(0, 65536);
    const mtlReference = header.match(/^\s*mtllib\s+(.+?)\s*$/mi);
    const mtlFiles = files.filter((file) => /\.mtl$/i.test(file.name));
    let mtlFile = null;

    if (mtlReference) {
      const wanted = baseName(mtlReference[1].trim());
      mtlFile = mtlFiles.find((file) => file.name.toLowerCase() === wanted) || null;
    }
    if (!mtlFile && mtlFiles.length) mtlFile = mtlFiles[0];

    let materialCreator = null;
    let overrides = new Map();
    let materialMode = 'студийный материал';

    if (mtlFile) {
      setLoaderStatus('Материалы и текстуры');
      try {
        const mtlText = await mtlFile.text();
        overrides = parsePbrOverrides(mtlText);
        const mtlLoader = new MTLLoader(manager);
        materialCreator = mtlLoader.parse(mtlText, '');
        materialCreator.preload();
        materialMode = 'материалы MTL';
      } catch (error) {
        console.warn('Не удалось разобрать MTL:', error);
        materialCreator = null;
        materialMode = 'студийный материал';
      }
    }

    setLoaderStatus('Сборка модели');
    await nextPaint();

    const objLoader = new OBJLoader(manager);
    if (materialCreator) objLoader.setMaterials(materialCreator);

    const object = objLoader.parse(objText);
    objText = '';

    prepareMeshes(object);

    const nextMaterials = materialCreator
      ? applyMtlMaterials(object, overrides)
      : applyClay(object);

    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    if (bounds.isEmpty()) {
      throw new Error('В файле не найдено геометрии');
    }

    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    object.position.x -= center.x;
    object.position.y -= bounds.min.y;
    object.position.z -= center.z;
    object.updateMatrixWorld(true);

    const finalBounds = new THREE.Box3().setFromObject(object);
    if (finalBounds.isEmpty()) {
      throw new Error('В файле не найдено геометрии');
    }
    const sphere = finalBounds.getBoundingSphere(new THREE.Sphere());
    const stats = countStats(object);
    if (stats.meshes === 0) {
      throw new Error('В файле не найдено полигональных мешей');
    }

    setLoaderStatus('Подготовка сцены');

    const info = {
      ...stats,
      size,
      radius: Math.max(sphere.radius, 0.0001),
      height: Math.max(size.y, 0.0001),
    };

    commitModel(object, objFile, info, urls, materialMode, nextMaterials, 'obj');
    state.currentModelFile = objFile;
    state.currentFiles = files.slice();

    const missingCount = state.missingTextures.size;
    const mtlProblem = !materialCreator && Boolean(mtlReference || mtlFile);
    state.materialsIncomplete = missingCount > 0 || mtlProblem;
    dom.fileWarning.hidden = !state.materialsIncomplete;
    if (missingCount > 0) {
      dom.fileWarningText.textContent = `Не хватает текстур: ${missingCount}`;
    } else if (mtlProblem) {
      dom.fileWarningText.textContent = mtlFile ? 'MTL не удалось прочитать' : 'MTL и текстуры не выбраны';
    }

    hideLoader();

    const warnings = [];
    if (!materialCreator && mtlReference && !mtlFile) {
      warnings.push('В наборе нет MTL — включён нейтральный студийный материал.');
    }
    if (!materialCreator && mtlFile) {
      warnings.push('MTL не удалось разобрать — включён нейтральный материал.');
    }
    if (missingCount > 0) {
      const names = Array.from(state.missingTextures);
      const shown = names.slice(0, 3).join(', ');
      const tail = names.length > 3 ? ` и ещё ${names.length - 3}` : '';
      warnings.push(`В наборе нет текстур: ${shown}${tail}. Откройте папку целиком или добавьте файлы.`);
    }
    if (warnings.length) {
      toast(warnings.join(' '), 'warn', 7800);
    }
  } catch (error) {
    console.error(error);
    hideLoader();
    for (const url of urls) URL.revokeObjectURL(url);
    toast(
      `Не удалось открыть модель. ${error && error.message ? error.message : 'Проверьте, что файл является корректным OBJ.'}`,
      'error',
      8000,
    );
  } finally {
    state.loading = false;
  }
}

async function loadDaeModel(daeFile, files) {
  state.loading = true;
  state.missingTextures = new Set();
  const urls = [];
  const blobUrls = new Map();
  const manager = createAssetManager(files, urls, blobUrls);

  showLoader(daeFile);
  setLoaderStatus('Чтение DAE');

  try {
    const daeText = await readTextFile(daeFile, (progress) => {
      setRing(progress, false);
    });

    setRing(100, false);
    setRing(0, true);
    setLoaderStatus('Разбор COLLADA');
    await nextPaint();

    const collada = new ColladaLoader(manager).parse(daeText, '');
    if (!collada || !collada.scene) {
      throw new Error('В DAE не найдена сцена');
    }

    const object = new THREE.Group();
    object.name = daeFile.name;
    object.add(collada.scene);
    object.updateMatrixWorld(true);

    prepareMeshes(object);

    setLoaderStatus('Материалы и текстуры');
    await nextPaint();
    const nextMaterials = applyMtlMaterials(object, new Map());

    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    if (bounds.isEmpty()) {
      throw new Error('В DAE не найдено геометрии');
    }

    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    object.position.x -= center.x;
    object.position.y -= bounds.min.y;
    object.position.z -= center.z;
    object.updateMatrixWorld(true);

    const finalBounds = new THREE.Box3().setFromObject(object);
    if (finalBounds.isEmpty()) {
      throw new Error('В DAE не найдено геометрии');
    }

    const sphere = finalBounds.getBoundingSphere(new THREE.Sphere());
    const stats = countStats(object);
    if (stats.meshes === 0) {
      throw new Error('В DAE не найдено полигональных мешей');
    }

    setLoaderStatus('Подготовка сцены');

    const info = {
      ...stats,
      size,
      radius: Math.max(sphere.radius, 0.0001),
      height: Math.max(size.y, 0.0001),
    };

    commitModel(object, daeFile, info, urls, 'материалы DAE', nextMaterials, 'dae');
    state.currentModelFile = daeFile;
    state.currentFiles = files.slice();

    const missingCount = state.missingTextures.size;
    state.materialsIncomplete = missingCount > 0;
    dom.fileWarning.hidden = !state.materialsIncomplete;
    if (missingCount > 0) {
      dom.fileWarningText.textContent = `Не хватает текстур: ${missingCount}`;
    }

    hideLoader();

    if (missingCount > 0) {
      const names = Array.from(state.missingTextures);
      const shown = names.slice(0, 3).join(', ');
      const tail = names.length > 3 ? ` и ещё ${names.length - 3}` : '';
      toast(`В наборе нет текстур: ${shown}${tail}. Откройте папку целиком или добавьте файлы.`, 'warn', 7800);
    }
  } catch (error) {
    console.error(error);
    hideLoader();
    for (const url of urls) URL.revokeObjectURL(url);
    toast(
      `Не удалось открыть модель. ${error && error.message ? error.message : 'Проверьте, что файл является корректным DAE.'}`,
      'error',
      8000,
    );
  } finally {
    state.loading = false;
  }
}

async function loadModel(modelFile, files) {
  if (/\.dae$/i.test(modelFile.name)) {
    return loadDaeModel(modelFile, files);
  }
  return loadObjModel(modelFile, files);
}

function isSupportedFile(file) {
  return SUPPORTED_FILE.test(file.name);
}

async function collectDroppedFiles(dataTransfer) {
  const entries = [];
  if (dataTransfer.items) {
    for (const item of Array.from(dataTransfer.items)) {
      if (item.kind !== 'file') continue;
      const entry = item.webkitGetAsEntry?.();
      if (entry) entries.push(entry);
    }
  }

  if (entries.length) {
    const collected = [];
    try {
      for (const entry of entries) {
        await walkEntry(entry, collected);
      }
    } catch (error) {
      console.warn('?? ??????? ????????? ????? ???????????? ??????:', error);
    }
    if (collected.length) return collected;
  }

  return Array.from(dataTransfer.files || []);
}

async function walkEntry(entry, collected) {
  if (collected.length >= 600) return;

  if (entry.isFile) {
    if (!isSupportedFile(entry)) return;
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
    if (isSupportedFile(file)) collected.push(file);
    return;
  }

  if (!entry.isDirectory) return;

  const reader = entry.createReader();
  while (collected.length < 600) {
    const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    if (!batch.length) break;
    for (const child of batch) {
      await walkEntry(child, collected);
      if (collected.length >= 600) break;
    }
  }
}

function mergeFileSets(baseFiles, extraFiles) {
  const byName = new Map();
  for (const file of [...(baseFiles || []), ...(extraFiles || [])]) {
    byName.set(file.name.toLowerCase(), file);
  }
  return Array.from(byName.values());
}

async function handleFiles(rawFiles) {
  if (state.loading) {
    toast('Подождите, предыдущая модель ещё открывается.', 'info', 3000);
    return;
  }

  if (state.walkMode) exitWalkMode();
  if (state.rulerMode) exitRulerMode();

  const files = Array.from(rawFiles || []).filter(isSupportedFile);
  if (!files.length) {
    toast('Не найдено поддерживаемых файлов. Нужен .dae и текстуры.', 'warn', 6000);
    return;
  }

  const sortedModels = files
    .filter((file) => /\.(dae|obj)$/i.test(file.name))
    .sort((a, b) => {
      const depthA = (a.webkitRelativePath || '').split(/[\\/]/).length;
      const depthB = (b.webkitRelativePath || '').split(/[\\/]/).length;
      if (depthA !== depthB) return depthA - depthB;
      return b.size - a.size;
    });

  const daeModels = sortedModels.filter((file) => /\.dae$/i.test(file.name));
  const models = daeModels.length ? daeModels : sortedModels;

  if (!models.length) {
    if (state.hasModel && state.currentModelFile && state.currentFiles) {
      const merged = mergeFileSets(state.currentFiles, files);
      await loadModel(state.currentModelFile, merged);
      return;
    }
    toast('Нужен файл .dae. Можно перетащить его вместе с текстурами или выбрать папку целиком.', 'warn', 6000);
    return;
  }

  await loadModel(models[0], files);
}

function downloadPreview() {
  if (!state.hasModel) return;

  try {
    renderer.render(scene, camera);
    const source = renderer.domElement;
    const width = source.width;
    const height = source.height;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');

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

    context.drawImage(source, 0, 0);

    const vignette = context.createRadialGradient(
      width / 2, height / 2, Math.min(width, height) * 0.32,
      width / 2, height / 2, Math.max(width, height) * 0.78,
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, .55)');
    context.fillStyle = vignette;
    context.fillRect(0, 0, width, height);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement('a');
      const name = state.fileName.replace(/\.obj$/i, '').replace(/[^\wа-яё-]+/gi, '_') || 'model';
      link.href = URL.createObjectURL(blob);
      link.download = `${name}-preview.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1500);
      toast('Превью сохранено в PNG.', 'info', 3200);
    }, 'image/png');
  } catch (error) {
    console.error(error);
    toast('Не удалось сохранить превью.', 'error', 4000);
  }
}

function onResize() {
  const width = Math.max(1, dom.canvas.clientWidth || window.innerWidth);
  const height = Math.max(1, dom.canvas.clientHeight || window.innerHeight);

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, state.maxPixelRatio));
  renderer.setSize(width, height, false);
  rulerLineMaterial.resolution.set(width, height);
  rulerDimMaterial.resolution.set(width, height);
  rulerPreviewMaterial.resolution.set(width, height);
  rulerGuideMaterial.resolution.set(width, height);

  decoGroup.visible = !state.hasModel && width > 1180;

  if (state.hasModel && !state.userInteracted && !state.tween) {
    const fit = computeFit();
    camera.position.copy(fit.position);
    controls.target.copy(fit.target);
    controls.update();
  }
}

/* ---------- UI events ---------- */

for (const button of $$('[data-open]')) {
  button.addEventListener('click', () => dom.fileInput.click());
}
for (const button of $$('[data-open-folder]')) {
  button.addEventListener('click', () => dom.folderInput.click());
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

dom.btnWalkExit.addEventListener('click', exitWalkMode);

dom.btnRuler.addEventListener('click', toggleRulerMode);
dom.btnRulerClose.addEventListener('click', exitRulerMode);
dom.btnRulerClear.addEventListener('click', resetRulerMeasurement);
dom.rulerModes.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-ruler-mode]');
  if (button) setRulerTool(button.dataset.rulerMode);
});
dom.rulerUnits.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-ruler-unit]');
  if (button) setRulerUnit(button.dataset.rulerUnit);
});

dom.canvas.addEventListener('pointermove', (event) => {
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

function setLangMenuOpen(open) {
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
    language = option.dataset.lang;
    try { localStorage.setItem('daeStudioLang', language); } catch {}
    applyLanguage();
    setLangMenuOpen(false);
  });
});

document.addEventListener('click', (event) => {
  if (!event.target.closest?.('#langSwitch')) setLangMenuOpen(false);
});

dom.btnLibrary.addEventListener('click', openLibrary);
dom.btnLibraryClose.addEventListener('click', () => setLibraryOpen(false));
dom.libraryOverlay.addEventListener('click', (event) => {
  if (event.target === dom.libraryOverlay) setLibraryOpen(false);
});
dom.libraryUnlockForm.addEventListener('submit', (event) => {
  event.preventDefault();
  unlockLibrary(dom.libraryPassword.value, dom.libraryRemember.checked);
});

registerFacadeEvents();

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
  activePointers.add(event.pointerId);
  if (state.customOrbit) {
    state.customOrbit.pendingYaw = 0;
    state.customOrbit.pendingPitch = 0;
    finalizeCustomOrbit();
  }
  if (activePointers.size > 1) {
    canvasPress = null;
    return;
  }
  if (!state.hasModel || !event.isPrimary || event.button !== 0) return;
  canvasPress = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    time: performance.now(),
    moved: false,
  };
});

window.addEventListener('pointermove', (event) => {
  if (!canvasPress || event.pointerId !== canvasPress.id) return;
  const dx = event.clientX - canvasPress.x;
  const dy = event.clientY - canvasPress.y;
  if (!canvasPress.moved && Math.hypot(dx, dy) > 6) {
    canvasPress.moved = true;
    const pivot = pickScenePointAt(canvasPress.x, canvasPress.y) || controls.target.clone();
    state.customOrbit = {
      pivot,
      pendingYaw: 0,
      pendingPitch: 0,
      active: true,
      lastX: canvasPress.x,
      lastY: canvasPress.y,
      targetDistance: camera.position.distanceTo(controls.target),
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
  if (!canvasPress || event.pointerId !== canvasPress.id) return;
  const press = canvasPress;
  canvasPress = null;

  if (state.customOrbit && press.moved) {
    state.customOrbit.pendingYaw = 0;
    state.customOrbit.pendingPitch = 0;
    finalizeCustomOrbit();
    return;
  }

  if (press.moved || performance.now() - press.time > 900) return;

  if (state.facadeMode) {
    handleFacadeClick(event.clientX, event.clientY, { altKey: event.altKey });
    return;
  }

  if (state.rulerMode) {
    handleRulerClick(event.clientX, event.clientY);
    return;
  }

  if (!state.hideMode) {
    const sheet = pickFacadeSheetAt(event.clientX, event.clientY);
    if (sheet) {
      selectFacadeSheet(sheet);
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
  if (state.customOrbit) {
    state.customOrbit.pendingYaw = 0;
    state.customOrbit.pendingPitch = 0;
    finalizeCustomOrbit();
  }
});

window.addEventListener('blur', () => {
  hideRulerCursor();
  hideRulerEdgePreview();
  activePointers.clear();
  canvasPress = null;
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

  if (state.helpOpen) {
    if (event.key === 'Escape') {
      event.preventDefault();
      setHelpOpen(false);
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

  if (state.hasModel
    && !state.libraryOpen
    && !state.facadeOpen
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
    if (state.facadeOpen) {
      event.preventDefault();
      setFacadeOpen(false);
      return;
    }
    if (state.facadeMode) {
      event.preventDefault();
      exitFacadeMode();
      return;
    }
  }

  if (state.libraryOpen) {
    if (event.key === 'Escape') {
      event.preventDefault();
      setLibraryOpen(false);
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
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      event.preventDefault();
      state.walkKeys.add(code);
      state.walkRun = event.shiftKey;
    }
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

  if (!state.hasModel) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;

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
  dragDepth++;
  document.body.classList.add('dragging');
});

window.addEventListener('dragover', (event) => {
  if (!isFileDrag(event)) return;
  event.preventDefault();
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
  if (!event.dataTransfer) return;
  const files = await collectDroppedFiles(event.dataTransfer);
  if (files.length) handleFiles(files);
});

/* ---------- project library ---------- */

const LIBRARY_DB_NAME = 'holzviewer-library';
const LIBRARY_DB_VERSION = 1;

function openLibraryDb() {
  if (state.libraryDbPromise) return state.libraryDbPromise;

  state.libraryDbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }

    const request = indexedDB.open(LIBRARY_DB_NAME, LIBRARY_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
      if (!db.objectStoreNames.contains('keys')) db.createObjectStore('keys');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB error'));
  });

  return state.libraryDbPromise;
}

function idbRequest(storeName, mode, action) {
  return openLibraryDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = action(tx.objectStore(storeName));
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
  }));
}

const idbGet = (storeName, key) => idbRequest(storeName, 'readonly', (store) => store.get(key));
const idbPut = (storeName, key, value) => idbRequest(storeName, 'readwrite', (store) => store.put(value, key));
const idbDelete = (storeName, key) => idbRequest(storeName, 'readwrite', (store) => store.delete(key));

function base64ToBytes(value) {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

function textBytes(value) {
  return new TextEncoder().encode(value);
}

function libraryCrypto() {
  return state.libraryManifest?.encryption || null;
}

async function deriveLibraryKey(password) {
  const config = libraryCrypto();
  if (!config) throw new Error('Library encryption is not configured');
  if (!crypto?.subtle) throw new Error('Web Crypto is unavailable');

  const baseKey = await crypto.subtle.importKey('raw', textBytes(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: base64ToBytes(config.salt),
      iterations: config.iterations,
      hash: 'SHA-256'
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
}

async function verifyLibraryKey(key) {
  const config = libraryCrypto();
  if (!config?.check) return false;

  const plain = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: base64ToBytes(config.check.iv),
      additionalData: textBytes('library-check'),
      tagLength: 128
    },
    key,
    base64ToBytes(config.check.data)
  );

  return new TextDecoder().decode(plain) === 'holzviewer-check-v1';
}

function setLibraryLockError(message) {
  dom.libraryLockError.textContent = message;
  dom.libraryLockError.hidden = !message;
}

function setLibraryBusy(busy) {
  state.libraryUnlocking = busy;
  dom.libraryUnlockButton.disabled = busy;
}

function showLibraryLock() {
  dom.libraryLock.hidden = false;
  dom.libraryGrid.hidden = true;
  dom.libraryEmpty.hidden = true;
  dom.librarySubtitle.textContent = t('libraryLockedSubtitle');
  setLibraryLockError('');
  requestAnimationFrame(() => dom.libraryPassword.focus({ preventScroll: true }));
}

function showLibraryContent() {
  dom.libraryLock.hidden = true;
  dom.libraryGrid.hidden = false;
  dom.librarySubtitle.textContent = t('librarySubtitle');
  if (!dom.libraryGrid.childElementCount) renderLibrary(state.libraryProjects);
}

async function unlockLibrary(password, remember) {
  if (state.libraryUnlocking || !password) return;

  setLibraryBusy(true);
  setLibraryLockError('');

  try {
    const key = await deriveLibraryKey(password);
    if (!(await verifyLibraryKey(key))) throw new Error('Wrong password');

    state.libraryKey = key;
    state.libraryUnlocked = true;

    try {
      if (remember) await idbPut('keys', 'libraryKey', key);
      else await idbDelete('keys', 'libraryKey');
    } catch (error) {
      console.warn('Could not persist the library key', error);
    }

    showLibraryContent();
  } catch (error) {
    console.warn('Library unlock failed', error);
    setLibraryLockError(t('libraryWrongPassword'));
    dom.libraryPassword.select();
  } finally {
    setLibraryBusy(false);
  }
}

function setLibraryOpen(open) {
  if (state.libraryOpen === open) return;
  state.libraryOpen = open;

  document.body.classList.toggle('library-open', open);
  dom.libraryOverlay.setAttribute('aria-hidden', String(!open));

  if (open) {
    if (state.facadeMode) exitFacadeMode();
    setFacadeOpen(false);
    setLangMenuOpen(false);
    requestAnimationFrame(() => {
      if (state.libraryUnlocked) dom.btnLibraryClose.focus({ preventScroll: true });
      else dom.libraryPassword.focus({ preventScroll: true });
    });
  } else if (dom.libraryOverlay.contains(document.activeElement)) {
    dom.btnLibrary.focus({ preventScroll: true });
  }
}

async function fetchLibraryManifest() {
  if (state.libraryManifest) return state.libraryManifest;

  const response = await fetch('library/projects.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Library manifest is unavailable');

  const data = await response.json();
  state.libraryManifest = data;
  state.libraryProjects = Array.isArray(data.projects) ? data.projects : [];

  if (!data.encryption) {
    state.libraryUnlocked = true;
    state.libraryKey = null;
  }

  return data;
}

function renderLibrary(projects) {
  dom.libraryGrid.replaceChildren();
  dom.libraryEmpty.hidden = projects.length > 0;

  const libraryWindow = dom.libraryOverlay.querySelector('.library-window');
  if (libraryWindow) {
    libraryWindow.style.maxWidth = Math.min(1120, Math.max(560, 260 + projects.length * 290)) + 'px';
  }

  for (const project of projects) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'project-card';
    card.dataset.project = project.id || project.name;
    card.title = project.name;
    card.setAttribute('aria-label', project.name);

    const thumb = document.createElement('span');
    thumb.className = 'project-thumb';

    const image = document.createElement('img');
    image.src = project.thumbnail;
    image.alt = project.name;
    image.loading = 'lazy';
    image.draggable = false;
    image.addEventListener('error', () => {
      image.style.display = 'none';
    });

    const badge = document.createElement('span');
    badge.className = 'project-badge';
    badge.textContent = '3D';

    const status = document.createElement('span');
    status.className = 'project-status';
    const spinner = document.createElement('span');
    spinner.className = 'project-spinner';
    const statusLabel = document.createElement('span');
    statusLabel.textContent = t('libraryLoading');
    status.append(spinner, statusLabel);

    thumb.append(image, badge, status);

    const nameRow = document.createElement('span');
    nameRow.className = 'project-name';
    const name = document.createElement('span');
    name.textContent = project.name;
    const arrow = document.createElementNS(SVG_NAMESPACE, 'svg');
    arrow.setAttribute('viewBox', '0 0 24 24');
    arrow.setAttribute('fill', 'none');
    arrow.setAttribute('stroke', 'currentColor');
    arrow.setAttribute('stroke-width', '1.7');
    arrow.setAttribute('stroke-linecap', 'round');
    arrow.setAttribute('stroke-linejoin', 'round');
    arrow.setAttribute('aria-hidden', 'true');
    const arrowPath = document.createElementNS(SVG_NAMESPACE, 'path');
    arrowPath.setAttribute('d', 'M7 17 17 7M8 7h9v9');
    arrow.append(arrowPath);
    nameRow.append(name, arrow);

    card.append(thumb, nameRow);
    card.addEventListener('click', () => loadLibraryProject(project, card));
    dom.libraryGrid.append(card);
  }
}

function libraryCacheKey(project, file) {
  return `${project.id}|${project.version || 'v1'}|${file.path}`;
}

async function getCachedLibraryBlob(project, file) {
  try {
    return await idbGet('files', libraryCacheKey(project, file));
  } catch (error) {
    return null;
  }
}

async function putCachedLibraryBlob(project, file, blob) {
  try {
    await idbPut('files', libraryCacheKey(project, file), blob);
  } catch (error) {
    console.warn('Could not cache a project file', error);
  }
}

async function pruneLibraryCache(projects) {
  try {
    const db = await openLibraryDb();
    const valid = new Set();
    for (const project of projects) {
      for (const file of project.files || []) {
        if (file && typeof file === 'object') valid.add(libraryCacheKey(project, file));
      }
    }

    await new Promise((resolve) => {
      const tx = db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      const request = store.openKeyCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (!valid.has(cursor.key)) store.delete(cursor.key);
        cursor.continue();
      };
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  } catch (error) {
    console.warn('Could not prune the library cache', error);
  }
}

function libraryFileMeta(file) {
  if (typeof file === 'string') {
    return { name: file.split('/').pop(), path: file, iv: null, encoding: 'identity' };
  }
  return file;
}

function libraryMimeType(name) {
  const extension = name.split('.').pop().toLowerCase();
  return {
    dae: 'model/vnd.collada+xml',
    obj: 'text/plain',
    mtl: 'text/plain',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    tga: 'image/x-tga',
    bmp: 'image/bmp',
    gif: 'image/gif',
    avif: 'image/avif'
  }[extension] || 'application/octet-stream';
}

async function decryptLibraryFile(project, meta, blob) {
  if (!meta.iv) {
    return new File([blob], meta.name, { type: libraryMimeType(meta.name) });
  }

  const plain = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: base64ToBytes(meta.iv),
      additionalData: textBytes(`${project.id}/${meta.name}`),
      tagLength: 128
    },
    state.libraryKey,
    await blob.arrayBuffer()
  );

  let result = new Blob([plain]);
  if (meta.encoding === 'gzip') {
    result = await new Response(result.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
  }

  return new File([result], meta.name, { type: libraryMimeType(meta.name) });
}

async function loadLibraryProject(project, card) {
  if (state.libraryLoading) return;
  if (!state.libraryUnlocked) {
    showLibraryLock();
    return;
  }

  state.libraryLoading = true;
  card.classList.add('loading');
  card.setAttribute('aria-busy', 'true');

  const statusLabel = card.querySelector('.project-status span:last-child');
  const metas = (Array.isArray(project.files) ? project.files : []).map(libraryFileMeta);

  try {
    if (!metas.length) throw new Error('Project has no files');

    const files = [];
    for (let i = 0; i < metas.length; i += 1) {
      const meta = metas[i];
      let blob = await getCachedLibraryBlob(project, meta);

      if (!blob) {
        const response = await fetch(meta.path);
        if (!response.ok) throw new Error('Failed to fetch ' + meta.path);
        blob = await response.blob();
        await putCachedLibraryBlob(project, meta, blob);
      }

      statusLabel.textContent = `${t('libraryDecrypting')} ${i + 1}/${metas.length}`;
      files.push(await decryptLibraryFile(project, meta, blob));
    }

    setLibraryOpen(false);
    await handleFiles(files);
  } catch (error) {
    console.error('Project load failed', error);
    toast(t('libraryError'), 'warn', 5000);
  } finally {
    state.libraryLoading = false;
    card.classList.remove('loading');
    card.removeAttribute('aria-busy');
  }
}

async function openLibrary() {
  if (state.walkMode || state.libraryLoading) return;

  try {
    if (!state.libraryManifest) await fetchLibraryManifest();
  } catch (error) {
    console.error('Library load failed', error);
    toast(t('libraryError'), 'warn', 5000);
    return;
  }

  if (state.libraryUnlocked) showLibraryContent();
  else showLibraryLock();

  if (state.rulerMode) exitRulerMode();
  setLibraryOpen(true);
}

async function initLibrary() {
  try {
    const data = await fetchLibraryManifest();

    if (data.encryption) {
      let remembered = null;
      try {
        remembered = await idbGet('keys', 'libraryKey');
      } catch (error) {
        remembered = null;
      }

      if (remembered) {
        try {
          if (await verifyLibraryKey(remembered)) {
            state.libraryKey = remembered;
            state.libraryUnlocked = true;
          } else {
            await idbDelete('keys', 'libraryKey');
          }
        } catch (error) {
          try { await idbDelete('keys', 'libraryKey'); } catch {}
        }
      }
    }

    pruneLibraryCache(state.libraryProjects);

    if (state.libraryUnlocked) showLibraryContent();
    else showLibraryLock();

    if (!state.hasModel) setLibraryOpen(true);
  } catch (error) {
    console.warn('Library is unavailable', error);
    showLibraryLock();
    setLibraryLockError(t('libraryError'));
    if (!state.hasModel) setLibraryOpen(true);
  }
}

/* ---------- facade mode ---------- */

const facadeRaycaster = new THREE.Raycaster();
const facadeDown = new THREE.Vector3(0, -1, 0);
const facadeUp = new THREE.Vector3(0, 1, 0);
const facadeDefaultElement = {
  id: 'wandtrapezblech',
  name: 'Wandtrapezblech',
  obj: 'library/elements/wandtrapezblech.obj',
  width: 1.0839,
  height: 1.0,
  effectiveWidth: 1.035,
  overlap: 0.0489,
  color: '#c7d0da',
};

function facadeModelBounds() {
  return new THREE.Box3().setFromObject(modelHolder);
}

function prepareFacadeTargets() {
  const concretePattern = /beton|concrete|platte|floor/i;
  const topPattern = /dach|roof|wand|koppelpfett|pfett|rafter|sparren/i;
  const wallPattern = /wand|wall/i;
  const purlinPattern = /koppelpfett|pfett|purlin/i;

  state.facadeConcreteTargets = state.elements.filter((element) =>
    concretePattern.test(element.group?.label || '') || concretePattern.test(element.name));
  state.facadePurlinTargets = state.elements.filter((element) =>
    purlinPattern.test(element.group?.label || ''));
  state.facadeTargets = state.elements.filter((element) =>
    topPattern.test(element.group?.label || ''));
  state.facadeWallTargets = state.elements.filter((element) =>
    wallPattern.test(element.group?.label || ''));

  if (!state.facadeTargets.length) {
    state.facadeTargets = state.elements.filter((element) =>
      !state.facadeConcreteTargets.includes(element));
  }
  if (!state.facadeWallTargets.length) state.facadeWallTargets = state.facadeTargets;

  for (const element of [
    ...state.facadeTargets,
    ...state.facadeWallTargets,
    ...state.facadeConcreteTargets,
    ...state.facadePurlinTargets,
  ]) {
    element.object?.updateWorldMatrix(true, true);
  }

  state.facadePurlinTopY = null;
  if (state.facadePurlinTargets.length) {
    const box = new THREE.Box3();
    for (const element of state.facadePurlinTargets) {
      box.expandByObject(element.object);
    }
    if (!box.isEmpty()) state.facadePurlinTopY = box.max.y;
  }

  state.facadePurlinSamples = collectFacadeTopSamples(state.facadePurlinTargets);
  state.facadeWallSamples = collectFacadeTopSamples(state.facadeWallTargets);
  state.facadePurlinAxis = computeFacadePurlinAxis();
}

function computeFacadePurlinAxis() {
  const targets = state.facadePurlinTargets || [];
  if (!targets.length) return null;

  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  let xWeight = 0;
  let zWeight = 0;

  for (const element of targets) {
    if (!element.object) continue;
    box.setFromObject(element.object);
    if (box.isEmpty()) continue;
    box.getSize(size);
    if (size.x >= size.z * 1.2) xWeight += size.x;
    else if (size.z >= size.x * 1.2) zWeight += size.z;
  }

  if (xWeight || zWeight) {
    return xWeight >= zWeight ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  }
  return null;
}

function facadeRaycast(origin, direction, elements) {
  if (!elements.length) return [];
  facadeRaycaster.set(origin, direction);
  facadeRaycaster.near = 0;
  facadeRaycaster.far = 1e6;
  return facadeRaycaster.intersectObjects(elements.map((element) => element.object), true);
}

function facadeElementForHit(hit) {
  if (hit.batchId !== undefined && state.elementByBatch) {
    const element = state.elementByBatch.get(hit.object)?.[hit.batchId];
    if (element) return element;
  }

  let node = hit.object;
  while (node && node !== modelHolder && node !== modelSources) {
    const element = state.elementByObject?.get(node);
    if (element) return element;
    node = node.parent;
  }
  return null;
}

function pickFacadePoint(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  if (x < -1 || x > 1 || y < -1 || y > 1) return null;

  const pointer = new THREE.Vector2(x, y);
  facadeRaycaster.setFromCamera(pointer, camera);
  const hits = facadeRaycaster.intersectObjects(elementPickTargets(), true);

  for (const rawHit of hits) {
    if (!rawHit.face) continue;
    const element = facadeElementForHit(rawHit);
    if (element && state.facadeConcreteTargets?.includes(element)) continue;

    const resolved = resolveBatchedHit(rawHit);
    if (!resolved.object?.isMesh || !resolved.face) continue;

    const normal = resolved.face.normal.clone();
    normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(resolved.object.matrixWorld)).normalize();
    if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-8) continue;

    const point = rawHit.point.clone();
    if (normal.dot(camera.position.clone().sub(point)) < 0) normal.negate();

    const snapped = snapRulerPointDetailed(resolved, clientX, clientY);
    return { point: snapped.point, normal, element, kind: snapped.kind, hit: resolved };
  }

  return null;
}

function findFacadeConcreteY(point) {
  const targets = state.facadeConcreteTargets || [];
  if (!targets.length) return state.groundY;

  const offsets = [[0, 0]];
  for (const radius of [0.05, 0.1, 0.2, 0.3]) {
    for (const [x, z] of [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [1, 1], [1, -1], [-1, 1], [-1, -1],
    ]) {
      const length = Math.hypot(x, z);
      offsets.push([x / length * radius, z / length * radius]);
    }
  }

  const origin = new THREE.Vector3();
  for (const [dx, dz] of offsets) {
    origin.set(point.x + dx, point.y + 0.01, point.z + dz);
    const hits = facadeRaycast(origin, facadeDown, targets);
    if (hits.length) return hits[0].point.y;
  }

  const bounds = facadeModelBounds();
  for (const [dx, dz] of offsets) {
    origin.set(point.x + dx, bounds.max.y + 1, point.z + dz);
    const fallback = facadeRaycast(origin, facadeDown, targets);
    if (fallback.length) return fallback[0].point.y;
  }

  return state.groundY;
}

function collectFacadeTopSamples(targets = state.facadePurlinTargets) {
  const list = targets || [];
  const samples = [];
  if (!list.length) return samples;

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const edgeA = new THREE.Vector3();
  const edgeB = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const center = new THREE.Vector3();

  for (const element of list) {
    const object = element.object;
    if (!object) continue;
    object.updateWorldMatrix(true, true);

    object.traverse((child) => {
      if (!child.isMesh || !child.geometry?.attributes?.position) return;
      const geometry = child.geometry;
      const position = geometry.attributes.position;
      const index = geometry.index;
      const triangleCount = Math.floor((index ? index.count : position.count) / 3);

      for (let triangle = 0; triangle < triangleCount; triangle += 1) {
        const ia = index ? index.getX(triangle * 3) : triangle * 3;
        const ib = index ? index.getX(triangle * 3 + 1) : triangle * 3 + 1;
        const ic = index ? index.getX(triangle * 3 + 2) : triangle * 3 + 2;

        a.fromBufferAttribute(position, ia).applyMatrix4(child.matrixWorld);
        b.fromBufferAttribute(position, ib).applyMatrix4(child.matrixWorld);
        c.fromBufferAttribute(position, ic).applyMatrix4(child.matrixWorld);
        edgeA.subVectors(b, a);
        edgeB.subVectors(c, a);
        normal.crossVectors(edgeA, edgeB);
        if (normal.lengthSq() < 1e-12) continue;
        normal.normalize();
        if (normal.y < 0.55) continue;

        center.copy(a).add(b).add(c).multiplyScalar(1 / 3);
        samples.push({ x: center.x, y: center.y, z: center.z });
      }
    });
  }

  return samples;
}

function buildFacadePurlinPlane(origin, axisX, length, bottomY) {
  const samples = state.facadePurlinSamples || [];
  if (!samples.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();

  const maxPerp = 8;
  const margin = 0.5;
  const points = [];
  let meanX = 0;
  let meanY = 0;
  let meanZ = 0;

  for (const sample of samples) {
    if (sample.y < bottomY + 0.5) continue;

    const dx = sample.x - origin.x;
    const dz = sample.z - origin.z;
    const t = dx * axis.x + dz * axis.y;
    if (t < -margin || t > length + margin) continue;

    const perp = Math.abs(dx * axis.y - dz * axis.x);
    if (perp > maxPerp) continue;

    points.push(sample);
    meanX += sample.x;
    meanY += sample.y;
    meanZ += sample.z;
  }

  if (points.length < 4) return null;
  meanX /= points.length;
  meanY /= points.length;
  meanZ /= points.length;

  let sumXX = 0;
  let sumZZ = 0;
  let sumXZ = 0;
  let sumXY = 0;
  let sumZY = 0;

  for (const point of points) {
    const dx = point.x - meanX;
    const dy = point.y - meanY;
    const dz = point.z - meanZ;
    sumXX += dx * dx;
    sumZZ += dz * dz;
    sumXZ += dx * dz;
    sumXY += dx * dy;
    sumZY += dz * dy;
  }

  const determinant = sumXX * sumZZ - sumXZ * sumXZ;
  let slopeX = 0;
  let slopeZ = 0;

  if (Math.abs(determinant) > Math.max(1e-8, sumXX * sumZZ * 1e-7)) {
    slopeX = (sumXY * sumZZ - sumZY * sumXZ) / determinant;
    slopeZ = (sumZY * sumXX - sumXY * sumXZ) / determinant;
  } else if (sumZZ > 1e-8) {
    slopeZ = sumZY / sumZZ;
  } else if (sumXX > 1e-8) {
    slopeX = sumXY / sumXX;
  }

  const intercept = meanY - slopeX * meanX - slopeZ * meanZ;
  const midX = origin.x + axisX.x * (length * 0.5);
  const midZ = origin.z + axisX.z * (length * 0.5);
  const flatY = slopeX * midX + slopeZ * midZ + intercept;

  let residualSum = 0;
  for (const point of points) {
    const predicted = slopeX * point.x + slopeZ * point.z + intercept;
    const residual = point.y - predicted;
    residualSum += residual * residual;
  }
  const rms = Math.sqrt(residualSum / points.length);

  return {
    slopeX,
    slopeZ,
    intercept,
    flatY,
    samples: points.length,
    rms,
  };
}

function buildFacadeWallTopProfile(origin, axisX, length, bottomY, margin = 2.5) {
  const samples = state.facadeWallSamples || [];
  if (!samples.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();

  const binSize = 0.25;
  const maxPerp = 8;
  const bins = new Map();

  for (const sample of samples) {
    if (sample.y < bottomY + 0.5) continue;

    const dx = sample.x - origin.x;
    const dz = sample.z - origin.z;
    const t = dx * axis.x + dz * axis.y;
    if (t < -margin || t > length + margin) continue;

    const perp = Math.abs(dx * axis.y - dz * axis.x);
    if (perp > maxPerp) continue;

    const bin = Math.floor(t / binSize);
    const current = bins.get(bin);
    if (!current || sample.y > current.y) bins.set(bin, { t, y: sample.y });
  }

  if (!bins.size) return null;

  return [...bins.values()].sort((a, b) => a.t - b.t);
}

function buildFacadePurlinProfile(origin, axisX, length, bottomY, margin = 2.5, wallProfile = null) {
  const samples = state.facadePurlinSamples || [];
  if (!samples.length) return null;

  const axis = new THREE.Vector2(axisX.x, axisX.z);
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();

  const binSize = 0.25;
  const maxPerp = 8;
  const bins = new Map();

  for (const sample of samples) {
    if (sample.y < bottomY + 0.5) continue;

    const dx = sample.x - origin.x;
    const dz = sample.z - origin.z;
    const t = dx * axis.x + dz * axis.y;
    if (t < -margin || t > length + margin) continue;

    const perp = Math.abs(dx * axis.y - dz * axis.x);
    if (perp > maxPerp) continue;

    const wallY = wallProfile?.length
      ? facadePurlinProfileHeight(wallProfile, t)
      : null;
    if (wallY !== null && (sample.y < wallY - 0.05 || sample.y > wallY + 0.9)) continue;

    const bin = Math.floor(t / binSize);
    const current = bins.get(bin);
    if (!current) {
      bins.set(bin, { t, y: sample.y, perp });
    } else if (wallY !== null) {
      if (sample.y < current.y - 0.01
        || (Math.abs(sample.y - current.y) <= 0.01 && perp < current.perp)) {
        bins.set(bin, { t, y: sample.y, perp });
      }
    } else if (perp < current.perp - 0.01
      || (Math.abs(perp - current.perp) <= 0.01 && sample.y > current.y)) {
      bins.set(bin, { t, y: sample.y, perp });
    }
  }

  if (!bins.size) return null;

  const sorted = [...bins.values()].sort((a, b) => a.t - b.t);
  const clusters = [];
  for (const bin of sorted) {
    const last = clusters[clusters.length - 1];
    if (last && bin.t - last.end <= binSize * 1.6) {
      last.tSum += bin.t;
      last.ySum += bin.y;
      last.count += 1;
      last.end = bin.t;
    } else {
      clusters.push({ tSum: bin.t, ySum: bin.y, count: 1, end: bin.t });
    }
  }

  return clusters.map((cluster) => ({
    t: cluster.tSum / cluster.count,
    y: cluster.ySum / cluster.count,
  }));
}

function facadeProfileEnvelope(profile, halfWindow = 1.5) {
  if (!profile?.length) return null;

  return profile.map((point) => {
    let maxY = -Infinity;
    for (const other of profile) {
      if (Math.abs(other.t - point.t) <= halfWindow) maxY = Math.max(maxY, other.y);
    }
    return { t: point.t, y: maxY };
  });
}

function fitFacadeProfileLine(points) {
  if (points.length < 2) return null;
  let sumT = 0;
  let sumY = 0;
  let sumTT = 0;
  let sumTY = 0;

  for (const point of points) {
    sumT += point.t;
    sumY += point.y;
    sumTT += point.t * point.t;
    sumTY += point.t * point.y;
  }

  const count = points.length;
  const denominator = count * sumTT - sumT * sumT;
  if (Math.abs(denominator) < 1e-9) return null;

  const slope = (count * sumTY - sumT * sumY) / denominator;
  const intercept = (sumY - slope * sumT) / count;
  return { slope, intercept };
}

function sharpenFacadePurlinProfile(profile) {
  if (!profile || profile.length < 4) return profile;

  let maxY = -Infinity;
  let minY = Infinity;
  let maxIndex = 0;
  profile.forEach((point, index) => {
    minY = Math.min(minY, point.y);
    if (point.y > maxY) {
      maxY = point.y;
      maxIndex = index;
    }
  });

  const band = Math.max(0.03, (maxY - minY) * 0.08);
  let plateauStart = maxIndex;
  let plateauEnd = maxIndex;
  while (plateauStart > 0 && profile[plateauStart - 1].y >= maxY - band) plateauStart -= 1;
  while (plateauEnd < profile.length - 1 && profile[plateauEnd + 1].y >= maxY - band) plateauEnd += 1;

  const leftPoints = profile.slice(0, plateauStart);
  const rightPoints = profile.slice(plateauEnd + 1);
  if (leftPoints.length < 2 || rightPoints.length < 2) return profile;

  const leftLine = fitFacadeProfileLine(leftPoints);
  const rightLine = fitFacadeProfileLine(rightPoints);
  if (!leftLine || !rightLine) return profile;
  if (leftLine.slope <= 0.01 || rightLine.slope >= -0.01) return profile;

  const denominator = leftLine.slope - rightLine.slope;
  if (Math.abs(denominator) < 1e-5) return profile;

  const ridgeT = (rightLine.intercept - leftLine.intercept) / denominator;
  const ridgeY = leftLine.slope * ridgeT + leftLine.intercept;
  const first = profile[0];
  const last = profile[profile.length - 1];

  if (ridgeT <= first.t || ridgeT >= last.t) return profile;
  if (ridgeY < maxY - 0.25 || ridgeY > maxY + 0.35) return profile;

  return [
    { t: first.t, y: leftLine.slope * first.t + leftLine.intercept },
    { t: ridgeT, y: ridgeY },
    { t: last.t, y: rightLine.slope * last.t + rightLine.intercept },
  ];
}

function trimFacadeGableProfile(profile) {
  if (!profile || profile.length < 3) return profile;

  let peakIndex = 0;
  for (let index = 1; index < profile.length; index += 1) {
    if (profile[index].y > profile[peakIndex].y) peakIndex = index;
  }

  if (peakIndex === 0 || peakIndex === profile.length - 1) return profile;

  const peak = profile[peakIndex];
  const threshold = peak.y - 0.3;

  let left = profile[0];
  for (let index = peakIndex - 1; index >= 0; index -= 1) {
    left = profile[index];
    if (left.y <= threshold) break;
  }

  let right = profile[profile.length - 1];
  for (let index = peakIndex + 1; index < profile.length; index += 1) {
    right = profile[index];
    if (right.y <= threshold) break;
  }

  if (peak.y <= Math.max(left.y, right.y) + 0.3) return profile;

  return [left, peak, right];
}

function combineFacadeGableProfiles(wallProfile, purlinProfile) {
  if (!wallProfile?.length) return purlinProfile;
  if (!purlinProfile?.length) return wallProfile;

  const wallPeak = wallProfile.reduce((best, point) => point.y > best.y ? point : best, wallProfile[0]);
  const purlinPeak = purlinProfile.reduce((best, point) => point.y > best.y ? point : best, purlinProfile[0]);
  const rise = purlinPeak.y - wallPeak.y;

  if (rise <= 0.02 || rise > 0.5) return wallProfile;
  if (wallPeak.t <= wallProfile[0].t || wallPeak.t >= wallProfile[wallProfile.length - 1].t) {
    return wallProfile;
  }

  return [
    wallProfile[0],
    { t: wallPeak.t, y: purlinPeak.y },
    wallProfile[wallProfile.length - 1],
  ];
}

function adjustFacadeProfilePeak(profile, leftOffset, width) {
  if (profile?.length !== 3) return profile;

  const peak = profile[1];
  if (peak.t <= leftOffset || peak.t >= leftOffset + width) return profile;

  const topXs = state.facadeTopXs || [];
  if (!topXs.length) return profile;

  const localPeak = peak.t - leftOffset;
  let nearest = null;
  let nearestDistance = Infinity;
  for (const x of topXs) {
    if (x < 0 || x > width) continue;
    const distance = Math.abs(x - localPeak);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = x;
    }
  }

  if (nearest === null || nearestDistance > 0.12) return profile;

  return [
    profile[0],
    { t: leftOffset + nearest, y: peak.y },
    profile[2],
  ];
}

function facadePurlinProfileHeight(profile, t) {
  if (!profile?.length) return null;

  if (t <= profile[0].t) {
    if (profile.length < 2) return profile[0].y;
    const next = profile[1];
    const slope = (next.y - profile[0].y) / Math.max(next.t - profile[0].t, 1e-6);
    return profile[0].y + slope * (t - profile[0].t);
  }

  if (t >= profile[profile.length - 1].t) {
    if (profile.length < 2) return profile[profile.length - 1].y;
    const previous = profile[profile.length - 2];
    const last = profile[profile.length - 1];
    const slope = (last.y - previous.y) / Math.max(last.t - previous.t, 1e-6);
    return last.y + slope * (t - last.t);
  }

  for (let index = 1; index < profile.length; index += 1) {
    const previous = profile[index - 1];
    const next = profile[index];
    if (t <= next.t) {
      const factor = (t - previous.t) / Math.max(next.t - previous.t, 1e-6);
      return previous.y + (next.y - previous.y) * factor;
    }
  }

  return profile[profile.length - 1].y;
}

function facadePurlinPlaneHeight(plane, x, z) {
  if (!plane) return null;
  if (Number.isFinite(plane.slopeX) && Number.isFinite(plane.slopeZ)) {
    return plane.slopeX * x + plane.slopeZ * z + plane.intercept;
  }
  return plane.flatY;
}

function facadePurlinTopForT(context, t) {
  if (!context) return null;
  if (context.plane) {
    const x = context.origin.x + context.axisX.x * t;
    const z = context.origin.z + context.axisX.z * t;
    return facadePurlinPlaneHeight(context.plane, x, z);
  }
  if (!context.profile?.length) return null;
  return facadePurlinProfileHeight(context.profile, t);
}

function facadePurlinTopAt(x, z, bounds, context = null) {
  if (!context) return state.facadePurlinTopY ?? null;
  if (context.plane) return facadePurlinPlaneHeight(context.plane, x, z);
  if (!context.profile?.length) return null;

  const dx = x - context.origin.x;
  const dz = z - context.origin.z;
  const t = dx * context.axisX.x + dz * context.axisX.z;
  return facadePurlinProfileHeight(context.profile, t);
}

function facadeTopAt(x, z, bottomY, normal, bounds, purlinContext = null) {
  const purlinTop = facadePurlinTopAt(x, z, bounds, purlinContext);
  if (purlinTop !== null) return purlinTop;

  const targets = state.facadeWallTargets || [];
  if (!targets.length) return bounds.max.y;

  const origin = new THREE.Vector3(x, bounds.max.y + 1, z);
  let hits = facadeRaycast(origin, facadeDown, targets);
  if (!hits.length) {
    hits = facadeRaycast(origin, facadeDown, state.facadeTargets || []);
  }

  let top = hits.length ? hits[0].point.y : null;
  if (top === null) top = bounds.max.y;
  return top;
}

const FACADE_MARKER_PIXELS = 12;

function updateFacadeMarkerScale() {
  const marker = state.facadeMarker;
  if (!marker) return;

  const distance = camera.position.distanceTo(marker.position);
  const worldPerPixel = (2 * Math.max(distance, 1e-6) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
    / Math.max(window.innerHeight, 1);
  marker.scale.setScalar(worldPerPixel * (FACADE_MARKER_PIXELS / 2));
}

function setFacadeMarker(point) {
  clearFacadeMarker();
  const geometry = new THREE.SphereGeometry(1, 16, 12);
  const material = new THREE.MeshBasicMaterial({
    color: 0xd7ff63,
    depthTest: false,
    transparent: true,
    opacity: 0.95,
  });
  const marker = new THREE.Mesh(geometry, material);
  marker.position.copy(point);
  marker.renderOrder = 1005;
  marker.frustumCulled = false;
  scene.add(marker);
  state.facadeMarker = marker;
  updateFacadeMarkerScale();
}

function clearFacadeMarker() {
  if (!state.facadeMarker) return;
  state.facadeMarker.removeFromParent();
  state.facadeMarker.geometry.dispose();
  state.facadeMarker.material.dispose();
  state.facadeMarker = null;
}

function updateFacadeHud() {
  if (!dom.facadeHudText || !dom.facadeHudMeta) return;
  dom.facadeHudText.textContent = state.facadeStage === 'second'
    ? t('facadeHintSecond')
    : t('facadeHintFirst');
  dom.facadeHudMeta.textContent = t('facadeHintMeta', {
    offset: Math.round(state.facadeOffset * 1000),
  });
  dom.facadeHud.setAttribute('aria-hidden', String(!state.facadeMode));
}

const FACADE_GROUP_LABEL = 'wandtrapezblezh';

function clearFacadeSheetOutline() {
  for (const child of [...facadeSelectionGroup.children]) {
    facadeSelectionGroup.remove(child);
    child.geometry?.dispose?.();
    if (child.userData?.ownsFacadeMaterial) child.material?.dispose?.();
  }
  facadeSelectionGroup.visible = false;
}

function setFacadePanelOpen(open) {
  const count = state.facadeSheets.length;
  const next = Boolean(open && count);
  const showChip = !next && count > 0;

  state.facadePanelOpen = next;
  dom.facadeElementsPanel.classList.toggle('open', next);
  dom.facadeElementsPanel.setAttribute('aria-hidden', String(!next));
  dom.btnFacadeSheets.textContent = next ? t('facadeSheetsHide') : t('facadeSheets');
  dom.btnFacadeSheets.disabled = count === 0;

  dom.facadeChipCount.textContent = String(count);
  dom.btnFacadePanelChip.classList.toggle('visible', showChip);
  dom.btnFacadePanelChip.setAttribute('aria-hidden', String(!showChip));
  dom.btnFacadePanelChip.setAttribute('aria-label', `${t('facadeElementsTitle')} · ${count}`);
}

function renderFacadeSheetPanel(openPanel = false) {
  dom.facadeGroups.replaceChildren();
  dom.facadeElementsCount.textContent = String(state.facadeSheets.length);
  dom.facadeElementsMeta.textContent = t('facadeElementsMeta', {
    n: state.facadeSheets.length,
    rows: state.facadeRows.length,
  });

  const sheetsByRow = new Map();
  for (const sheet of state.facadeSheets) {
    if (!sheetsByRow.has(sheet.row)) sheetsByRow.set(sheet.row, []);
    sheetsByRow.get(sheet.row).push(sheet);
  }

  state.facadeRows.forEach((row, rowIndex) => {
    const sheets = sheetsByRow.get(row) || [];
    if (!sheets.length) return;

    const group = document.createElement('div');
    group.className = 'facade-elements-group';
    const expanded = state.facadeExpandedRows.has(rowIndex);
    group.classList.toggle('collapsed', !expanded);

    const head = document.createElement('div');
    head.className = 'facade-elements-group-head';
    head.setAttribute('role', 'button');
    head.setAttribute('tabindex', '0');
    head.setAttribute('aria-expanded', String(expanded));

    const caret = document.createElement('button');
    caret.type = 'button';
    caret.className = 'facade-group-caret';
    caret.setAttribute('aria-label', expanded ? 'Свернуть группу' : 'Развернуть группу');
    const caretSvg = document.createElementNS(SVG_NAMESPACE, 'svg');
    caretSvg.setAttribute('viewBox', '0 0 24 24');
    caretSvg.setAttribute('aria-hidden', 'true');
    const caretUse = document.createElementNS(SVG_NAMESPACE, 'use');
    caretUse.setAttribute('href', '#i-chevron');
    caretSvg.append(caretUse);
    caret.append(caretSvg);

    const dot = document.createElement('span');
    dot.className = 'facade-elements-dot';
    dot.setAttribute('aria-hidden', 'true');

    const name = document.createElement('span');
    name.className = 'facade-elements-group-name';
    name.textContent = `${FACADE_GROUP_LABEL} ${rowIndex + 1}`;

    const count = document.createElement('span');
    count.className = 'facade-elements-group-count';
    count.textContent = String(sheets.length);

    head.append(caret, dot, name, count);

    const toggle = () => {
      if (state.facadeExpandedRows.has(rowIndex)) state.facadeExpandedRows.delete(rowIndex);
      else state.facadeExpandedRows.add(rowIndex);
      renderFacadeSheetPanel(false);
    };
    head.addEventListener('click', toggle);
    head.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggle();
      }
    });

    const rowParams = state.facadeRows[rowIndex]?.params || {};
    const rowColor = (rowParams.color || state.facadeColor).toLowerCase();
    const settings = document.createElement('div');
    settings.className = 'facade-group-settings';
    settings.addEventListener('click', (event) => event.stopPropagation());

    const offsetRow = document.createElement('label');
    offsetRow.className = 'facade-setting-row';
    const offsetLabel = document.createElement('span');
    offsetLabel.className = 'facade-setting-label';
    offsetLabel.textContent = t('facadePanelOffsetLabel');
    const offsetNumber = document.createElement('span');
    offsetNumber.className = 'facade-number';
    const offsetInput = document.createElement('input');
    offsetInput.type = 'number';
    offsetInput.min = '0';
    offsetInput.max = '2000';
    offsetInput.step = '5';
    offsetInput.value = String(Math.round((rowParams.offset ?? state.facadeOffset) * 1000));
    offsetInput.setAttribute('aria-label', `${t('facadePanelOffsetLabel')}, ${t('facadeOffsetUnit')}`);
    const offsetUnit = document.createElement('span');
    offsetUnit.textContent = t('facadeOffsetUnit');
    offsetNumber.append(offsetInput, offsetUnit);
    offsetRow.append(offsetLabel, offsetNumber);
    offsetInput.addEventListener('change', () => applyFacadeRowOffset(rowIndex, offsetInput.value));
    offsetInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      applyFacadeRowOffset(rowIndex, offsetInput.value);
      offsetInput.blur();
    });

    const colorButton = document.createElement('button');
    colorButton.type = 'button';
    colorButton.className = 'facade-color-btn';
    const colorDot = document.createElement('span');
    colorDot.className = 'facade-color-dot';
    colorDot.style.background = rowColor;
    const colorLabel = document.createElement('span');
    colorLabel.className = 'facade-setting-label';
    colorLabel.textContent = t('facadeColorLabel');
    const colorName = document.createElement('span');
    colorName.className = 'facade-color-name';
    colorName.textContent = facadeColorLabel(rowColor);
    colorButton.append(colorDot, colorLabel, colorName);
    colorButton.addEventListener('click', (event) => {
      event.stopPropagation();
      setFacadeColorOpen(true, rowIndex);
    });

    settings.append(offsetRow, colorButton);
    dot.style.background = rowColor;
    dot.style.boxShadow = `0 0 8px ${rowColor}80`;

    const list = document.createElement('div');
    list.className = 'facade-sheet-list';

    for (const sheet of sheets) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'facade-sheet-item';
      item.classList.toggle('is-selected', state.facadeSelected === sheet);

      const sheetName = document.createElement('span');
      sheetName.className = 'facade-sheet-name';
      sheetName.textContent = sheet.name;

      const length = document.createElement('span');
      length.className = 'facade-sheet-length';
      length.textContent = formatFacadeSheetLength(sheet.length);

      item.append(sheetName, length);
      item.addEventListener('click', () => selectFacadeSheet(sheet));
      list.append(item);
    }

    group.append(head, settings, list);
    dom.facadeGroups.append(group);
  });

  if (openPanel && state.facadeSheets.length) setFacadePanelOpen(true);
  else setFacadePanelOpen(state.facadePanelOpen);
}

function refreshFacadeSheets(openPanel = false) {
  state.facadeSheets = [];

  state.facadeRows.forEach((row, rowIndex) => {
    let sheetIndex = 0;
    for (const mesh of row.group.children) {
      const sheet = mesh.userData.facadeSheet;
      if (!sheet) continue;
      sheet.row = row;
      sheet.rowIndex = rowIndex;
      sheet.name = `${t('facadeSheetName')} ${sheetIndex + 1}`;
      sheetIndex += 1;
      state.facadeSheets.push(sheet);
    }
  });

  if (state.facadeSelected && !state.facadeSheets.includes(state.facadeSelected)) {
    state.facadeSelected = null;
    clearFacadeSheetOutline();
  }

  renderFacadeSheetPanel(openPanel);
}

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
  const baseWidth = state.facadeBase.width;
  const baseHeight = state.facadeBase.height;
  const basis = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);
  const group = new THREE.Group();
  group.name = 'Facade row';

  const rowLength = Number.isFinite(params.length)
    ? params.length
    : (params.count - 1) * params.effectiveWidth + params.width;

  const wallProfileRaw = buildFacadeWallTopProfile(origin, axisX, rowLength, params.bottomY);
  const wallProfile = sharpenFacadePurlinProfile(wallProfileRaw);
  const wideWallRaw = buildFacadeWallTopProfile(origin, axisX, rowLength, params.bottomY, 12);
  const wideWall = trimFacadeGableProfile(sharpenFacadePurlinProfile(wideWallRaw));
  const wallEnvelope = facadeProfileEnvelope(wideWallRaw);
  const wallGable = trimFacadeGableProfile(wallEnvelope);
  const wallIsGable = wallGable?.length === 3
    && wallGable[1].y > Math.max(wallGable[0].y, wallGable[2].y) + 0.3;

  const purlinProfileRaw = buildFacadePurlinProfile(
    origin, axisX, rowLength, params.bottomY, 2.5, wallEnvelope,
  );
  const purlinInRow = (purlinProfileRaw || [])
    .filter((point) => point.t >= -0.25 && point.t <= rowLength + 0.25);
  const purlinBase = purlinInRow.length >= 2 ? purlinInRow : (purlinProfileRaw || []);
  const purlinProfile = sharpenFacadePurlinProfile(purlinBase);
  const purlinIsGable = purlinProfile?.length === 3
    && purlinProfile[1].y > Math.max(purlinProfile[0].y, purlinProfile[2].y) + 0.3;

  let cutProfile = null;
  let cutPlane = null;

  if (purlinIsGable) {
    cutProfile = combineFacadeGableProfiles(wallIsGable ? wallGable : wideWall, purlinProfile);
  } else if (purlinBase.length >= 2) {
    const purlinLine = fitFacadeProfileLine(purlinBase);
    const purlinVariation = purlinLine ? Math.abs(purlinLine.slope) * rowLength : 0;
    let purlinRms = Infinity;

    if (purlinLine) {
      let residualSum = 0;
      for (const point of purlinBase) {
        const predicted = purlinLine.slope * point.t + purlinLine.intercept;
        const residual = point.y - predicted;
        residualSum += residual * residual;
      }
      purlinRms = Math.sqrt(residualSum / purlinBase.length);
    }

    if (purlinLine && purlinVariation > 0.03) {
      if (purlinRms <= 0.03) {
        const maxY = Math.max(...purlinBase.map((point) => point.y));
        cutProfile = [
          { t: 0, y: Math.min(maxY, purlinLine.intercept) },
          { t: rowLength, y: Math.min(maxY, purlinLine.slope * rowLength + purlinLine.intercept) },
        ];
      } else {
        cutProfile = purlinBase;
      }
    } else {
      const values = purlinBase.map((point) => point.y).sort((a, b) => a - b);
      cutPlane = { flatY: values[Math.floor(values.length * 0.85)] };
    }
  } else {
    const wallLine = fitFacadeProfileLine(wallEnvelope);
    const wallVariation = wallLine ? Math.abs(wallLine.slope) * rowLength : 0;

    if (wallIsGable) {
      cutProfile = wallGable;
    } else if (wallLine && wallVariation > 0.03) {
      cutProfile = [
        { t: 0, y: wallLine.intercept },
        { t: rowLength, y: wallLine.slope * rowLength + wallLine.intercept },
      ];
    } else if (wallEnvelope?.length) {
      const values = wallEnvelope.map((point) => point.y).sort((a, b) => a - b);
      cutPlane = { flatY: values[Math.floor(values.length * 0.85)] };
    } else if (wideWall?.length) {
      cutProfile = wideWall;
    } else if (wallProfile?.length) {
      cutProfile = wallProfile;
    } else if (purlinProfile?.length) {
      cutProfile = purlinProfile;
    }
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

  const purlinContext = {
    origin: origin.clone(),
    axisX: axisX.clone(),
    plane: cutPlane,
    profile: cutPlane ? null : cutProfile,
  };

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

    const leftPoint = new THREE.Vector3(
      origin.x + axisX.x * leftOffset,
      params.bottomY,
      origin.z + axisX.z * leftOffset,
    );
    const rightPoint = new THREE.Vector3(
      origin.x + axisX.x * rightOffset,
      params.bottomY,
      origin.z + axisX.z * rightOffset,
    );

    const sheetProfile = adjustFacadeProfilePeak(purlinContext.profile, leftOffset, params.width);
    const sheetContext = sheetProfile === purlinContext.profile
      ? purlinContext
      : { ...purlinContext, profile: sheetProfile };
    const topLeft = facadeTopAt(leftPoint.x, leftPoint.z, params.bottomY, axisZ, bounds, sheetContext);
    const topRight = facadeTopAt(rightPoint.x, rightPoint.z, params.bottomY, axisZ, bounds, sheetContext);
    if (topLeft === null || topRight === null) continue;

    const geometry = base.clone();
    const position = geometry.attributes.position;

    for (let vertex = 0; vertex < position.count; vertex++) {
      const x = THREE.MathUtils.clamp(position.getX(vertex) / baseWidth, 0, 1);
      const y = THREE.MathUtils.clamp(position.getY(vertex) / baseHeight, 0, 1);
      const t = leftOffset + x * params.width;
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

    const clipped = remaining < params.width - 0.001 && index === params.count - 1;
    const visibleWidth = clipped
      ? Math.max(0, Math.min(params.width, remaining))
      : params.width;
    const visibleStartT = leftOffset;
    const visibleEndT = leftOffset + visibleWidth;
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

    let material = rowMaterial;
    let ownsMaterial = false;

    if (clipped) {
      material = rowMaterial.clone();
      material.clippingPlanes = [
        new THREE.Plane().setFromNormalAndCoplanarPoint(
          axisX.clone().negate(),
          origin.clone().addScaledVector(axisX, rowLength),
        ),
      ];
      material.clipShadows = true;
      ownsMaterial = true;
    }

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(origin).addScaledVector(axisX, leftOffset);
    mesh.quaternion.setFromRotationMatrix(basis);
    mesh.userData.ownsFacadeMaterial = ownsMaterial;
    mesh.userData.facadeSheet = {
      mesh,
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

function handleFacadeClick(clientX, clientY, options = {}) {
  const preferSheet = Boolean(options.altKey);

  if (preferSheet) {
    const existingSheet = pickFacadeSheetAt(clientX, clientY);
    if (existingSheet) {
      selectFacadeSheet(existingSheet);
      return;
    }
  }

  const hit = pickFacadePoint(clientX, clientY);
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

  const normal = start.normal.clone().normalize();
  const raw = hit.point.clone().sub(start.point);
  const horizontal = raw.clone();
  horizontal.y = 0;
  const direction = horizontal.addScaledVector(normal, -horizontal.dot(normal));
  const length = direction.length();

  if (length < 0.2) {
    toast(t('facadeBadRow'), 'info', 2600);
    return;
  }

  direction.normalize();
  const axisZ = normal.clone();
  const axisY = new THREE.Vector3(0, 1, 0).addScaledVector(axisZ, -axisZ.y);
  if (axisY.lengthSq() < 1e-6) axisY.set(0, 1, 0);
  axisY.normalize();
  const axisX = new THREE.Vector3().crossVectors(axisY, axisZ).normalize();
  const originPoint = axisX.dot(raw) >= 0 ? start.point.clone() : hit.point.clone();

  const concreteY = findFacadeConcreteY(start.point);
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

/* ---------- render loop ---------- */

decoGroup.visible = window.innerWidth > 1180;
syncToolbar();
applyLanguage();
initLibrary();

if (new URLSearchParams(location.search).has('debug')) {
  window.__holzDebug = { state, renderer, scene, modelHolder, camera, controls, selectElement, refreshSelectionUI, computeBeamMetrics, beamScreenBounds, beamBadgeNodes, sliceElementSection, minimumAreaRectangle, measureAxis, normalizeVector, perpendicularVector, analyzeElementBox, collectElementVertices, pickFacadePoint, handleFacadeClick, findFacadeConcreteY, facadeTopAt, buildFacadeRow, buildFacadePurlinProfile, buildFacadePurlinPlane, buildFacadeWallTopProfile, sharpenFacadePurlinProfile, trimFacadeGableProfile, adjustFacadeProfilePeak, refreshFacadeSheets, makeRulerHeightResult, THREE };
}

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
    controls.update();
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

  updateFacadeMarkerScale();
  updateRulerLabels();
  updateBeamBadges();

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
