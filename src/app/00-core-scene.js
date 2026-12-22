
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
  GLTFLoader,
  RoomEnvironment,
  EffectComposer,
  RenderPass,
  SSAOPass,
  OutputPass,
} from './core/three.js';

import { state } from './core/state.js';
import { $$, dom } from './core/dom.js';
import { RAL_CLASSIC_COLORS } from './core/ral-colors.js';
import { setBootProgress } from './core/boot-progress.js';
import {
  prepareTriangleSet,
  detectDuplicateGroups,
  detectIntersections,
} from './core/clash-detection.js';
import {
  buildProjectLink,
  copyText,
  syncProjectUrl,
} from './core/share-link.js';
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

import { toast, hideToast } from './ui/toast.js';
import { showLoader, hideLoader, setLoaderStatus, setRing, nextPaint } from './ui/loader.js';
import { language, setLanguage, t, countWord } from './ui/i18n.js';
import { initLibrary } from './library/library-ui.js';
import { idbGet, idbPut, KEYS } from './security/idb.js';
import {
  CAMERA_ITEMS,
  getCameraItem,
  cameraAspect,
  cameraFeedSize,
  cameraProjectionBounds,
  projectCameraRay,
} from './core/camera-optics.js';

setBootProgress(34, t('bootPreparing'), t('bootTitle'));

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
const orbitBaseDamping = controls.dampingFactor;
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
