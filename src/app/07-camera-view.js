/* ---------- camera live views: optical feed renderer and monitor window ---------- */

const CAMERA_FEED_BASE_WIDTH = 960;
const CAMERA_FEED_MAX_PIXEL_SIZE = 1600;
const CAMERA_FEED_CUBE_SIZE = 768;
const CAMERA_FEED_RENDER_FILTER = 'contrast(1.05) saturate(1.05)';
const CAMERA_FEED_Y_FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

const cameraViewState = {
  skyTexture: null,
  cubeTarget: null,
  cubeCamera: null,
  fxScene: null,
  fxCamera: null,
  fxMaterial: null,
  directCamera: null,
  renderedFeeds: new Set(),
  lastClockSecond: -1,
  resourcesFailed: false,
  aimDrag: null,
};

function markCameraFeedDirty(id) {
  if (id) cameraViewState.renderedFeeds.delete(id);
  else cameraViewState.renderedFeeds.clear();
}

function markAllCameraFeedsDirty() {
  cameraViewState.renderedFeeds.clear();
}

function createCameraSkyTexture() {
  const width = 2048;
  const height = 1024;
  const scale = width / 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');

  // Daylight sky dome with a hazy horizon, below-horizon ground fallback and
  // soft procedural clouds so exterior camera views read as real daylight.
  const skyGradient = context.createLinearGradient(0, 0, 0, height);
  skyGradient.addColorStop(0.0, '#25558f');
  skyGradient.addColorStop(0.17, '#3f73af');
  skyGradient.addColorStop(0.35, '#6f9fd0');
  skyGradient.addColorStop(0.455, '#a9c9e5');
  skyGradient.addColorStop(0.497, '#d6e2ec');
  skyGradient.addColorStop(0.515, '#aab4bb');
  skyGradient.addColorStop(0.68, '#7f8991');
  skyGradient.addColorStop(1.0, '#555e66');
  context.fillStyle = skyGradient;
  context.fillRect(0, 0, width, height);

  const horizontal = (x, y, radius, inner, outer) => {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, inner);
    gradient.addColorStop(1, outer);
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  };

  // Warm sun glow above the horizon.
  horizontal(width * 0.72, height * 0.235, 210 * scale, 'rgba(255, 243, 211, .5)', 'rgba(255, 243, 211, 0)');
  horizontal(width * 0.72, height * 0.235, 58 * scale, 'rgba(255, 251, 236, .9)', 'rgba(255, 251, 236, 0)');

  let seed = 20261216;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Clouds are drawn with horizontal copies so the equirectangular wrap at
  // u=0 / u=1 is seamless.
  for (let index = 0; index < 34; index += 1) {
    const cx = random() * width;
    const cy = height * (0.24 + random() * 0.21);
    const spread = (36 + random() * 76) * scale;
    const alpha = 0.1 + random() * 0.15;
    for (let puff = 0; puff < 5; puff += 1) {
      const px = cx + (random() - 0.5) * spread * 2.1;
      const py = cy + (random() - 0.5) * spread * 0.5;
      const radius = spread * (0.5 + random() * 0.65);
      for (const wrapOffset of [-width, 0, width]) {
        context.save();
        context.translate(px + wrapOffset, py);
        context.scale(1, 0.42);
        const gradient = context.createRadialGradient(0, 0, 0, 0, 0, radius);
        gradient.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
        gradient.addColorStop(0.55, `rgba(246, 250, 255, ${alpha * 0.42})`);
        gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(0, 0, radius, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
    }
  }

  // Soft haze just above the horizon and subtle texture below it.
  const haze = context.createLinearGradient(0, height * 0.44, 0, height * 0.55);
  haze.addColorStop(0, 'rgba(232, 240, 247, 0)');
  haze.addColorStop(0.55, 'rgba(232, 240, 247, .38)');
  haze.addColorStop(1, 'rgba(166, 177, 186, 0)');
  context.fillStyle = haze;
  context.fillRect(0, height * 0.44, width, height * 0.11);

  const groundBand = context.createLinearGradient(0, height * 0.52, 0, height);
  groundBand.addColorStop(0, 'rgba(78, 86, 94, .28)');
  groundBand.addColorStop(0.5, 'rgba(58, 66, 74, .5)');
  groundBand.addColorStop(1, 'rgba(36, 42, 50, .85)');
  context.fillStyle = groundBand;
  context.fillRect(0, height * 0.515, width, height * 0.485);

  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function ensureCameraFeedResources() {
  if (cameraViewState.resourcesFailed) return false;
  if (cameraViewState.skyTexture && cameraViewState.fxMaterial) return true;
  try {
    cameraViewState.skyTexture = createCameraSkyTexture();

    const cubeTarget = new THREE.WebGLCubeRenderTarget(CAMERA_FEED_CUBE_SIZE, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    cameraViewState.cubeTarget = cubeTarget;
    cameraViewState.cubeCamera = new THREE.CubeCamera(0.03, 5000, cubeTarget);

    const fxMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tCube: { value: cubeTarget.texture },
        uLensQuat: { value: new THREE.Quaternion() },
        uMode: { value: 0 },
        uHalfH: { value: Math.PI * 0.5 },
        uHalfV: { value: THREE.MathUtils.degToRad(38.5) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform samplerCube tCube;
        uniform vec4 uLensQuat;
        uniform float uMode;
        uniform float uHalfH;
        uniform float uHalfV;
        varying vec2 vUv;

        vec3 rotateByQuat(vec3 v, vec4 q) {
          vec3 t = 2.0 * cross(q.xyz, v);
          return v + q.w * t + cross(q.xyz, t);
        }

        void main() {
          vec2 ndc = vUv * 2.0 - 1.0;
          vec3 dir;
          if (uMode < 0.5) {
            float yaw = -ndc.x * uHalfH;
            float pitch = atan(ndc.y * tan(uHalfV));
            float cp = cos(pitch);
            dir = vec3(sin(yaw) * cp, sin(pitch), cos(yaw) * cp);
          } else {
            float radius = length(ndc);
            if (radius > 1.0) {
              gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
              return;
            }
            float theta = radius * 1.5707963267948966;
            float scale = radius > 1e-5 ? sin(theta) / radius : 1.5707963267948966;
            dir = vec3(-ndc.x * scale, ndc.y * scale, cos(theta));
          }
          vec3 worldDir = normalize(rotateByQuat(dir, uLensQuat));
          gl_FragColor = vec4(textureCube(tCube, worldDir).rgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      depthTest: false,
      depthWrite: false,
      toneMapped: true,
    });
    const fxScene = new THREE.Scene();
    const fxCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const fxQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fxMaterial);
    fxQuad.frustumCulled = false;
    fxScene.add(fxQuad);
    cameraViewState.fxScene = fxScene;
    cameraViewState.fxCamera = fxCamera;
    cameraViewState.fxMaterial = fxMaterial;
    cameraViewState.directCamera = new THREE.PerspectiveCamera(40, 16 / 9, 0.02, 1000);
    return true;
  } catch (error) {
    console.warn('Camera feed renderer unavailable', error);
    cameraViewState.resourcesFailed = true;
    return false;
  }
}

function cameraFormatNumber(value) {
  const text = Number.isInteger(value) ? String(value) : String(Number(value.toFixed(1)));
  return language === 'de' ? text.replace('.', ',') : text;
}

function cameraProjectionLabel(item) {
  const optics = item?.optics;
  if (!optics) return '';
  const key = optics.projection === 'fisheye'
    ? 'cameraProjectionFisheye'
    : optics.projection === 'cylindrical'
      ? 'cameraProjectionCylindrical'
      : 'cameraProjectionRectilinear';
  return t(key, { h: cameraFormatNumber(optics.hfov), v: cameraFormatNumber(optics.vfov) });
}

function cameraFeedSuspendScene(record) {
  const restore = {
    background: scene.background,
    fog: scene.fog,
    hidden: [],
  };
  const hide = (object) => {
    if (!object) return;
    restore.hidden.push([object, object.visible]);
    object.visible = false;
  };
  scene.background = cameraViewState.skyTexture;
  scene.fog = null;
  hide(stageGroup);
  hide(decoGroup);
  hide(rulerGroup);
  hide(hoverHighlightGroup);
  hide(selectionOutline);
  hide(selectionTint);
  hide(facadeBaseHandleGroup);
  hide(facadeBlendeHandleGroup);
  hide(facadeWallHandleGroup);
  hide(facadeRoofHandleGroup);
  hide(facadeElevationHandleGroup);
  hide(facadeRotationHandleGroup);
  hide(walkGround);
  hide(walkShadow);
  hide(walkCharacterGroup);
  hide(walkCarGroup);
  hide(cameraSelectionBoxHelper);
  hide(cameraPlacementGhost);
  hide(cameraPlacementRing);
  hide(cameraCoverageGroup);
  if (record?.group) hide(record.group);
  return restore;
}

function cameraFeedRestoreScene(restore) {
  scene.background = restore.background;
  scene.fog = restore.fog;
  for (const [object, visible] of restore.hidden) object.visible = visible;
}

function cameraFeedRenderPlan(item) {
  const aspect = cameraAspect(item.optics);
  const cssWidth = Math.max(1, dom.canvas.clientWidth || window.innerWidth);
  const cssHeight = Math.max(1, dom.canvas.clientHeight || window.innerHeight);
  const dpr = Math.max(1, renderer.getPixelRatio());
  let viewportWidth = Math.min(cssWidth, 1600);
  let viewportHeight = viewportWidth / aspect;
  if (viewportHeight > cssHeight) {
    viewportHeight = cssHeight;
    viewportWidth = viewportHeight * aspect;
  }
  viewportWidth = Math.max(32, Math.floor(viewportWidth));
  viewportHeight = Math.max(18, Math.round(viewportWidth / aspect));
  if (viewportHeight > cssHeight) {
    viewportHeight = Math.max(18, Math.floor(cssHeight));
    viewportWidth = Math.max(32, Math.round(viewportHeight * aspect));
  }
  let targetWidth = Math.max(1, Math.round(viewportWidth * dpr));
  let targetHeight = Math.max(1, Math.round(viewportHeight * dpr));
  if (targetWidth > CAMERA_FEED_MAX_PIXEL_SIZE) {
    targetWidth = CAMERA_FEED_MAX_PIXEL_SIZE;
    targetHeight = Math.max(1, Math.round(targetWidth / aspect));
  }
  if (targetHeight > CAMERA_FEED_MAX_PIXEL_SIZE) {
    targetHeight = CAMERA_FEED_MAX_PIXEL_SIZE;
    targetWidth = Math.max(1, Math.round(targetHeight * aspect));
  }
  return { viewportWidth, viewportHeight, targetWidth, targetHeight, aspect };
}

function renderCameraFeed(record) {
  if (!record || record.kind !== 'camera') return false;
  const item = getCameraItem(record.itemId);
  if (!item?.optics || !record.lensNode) return false;
  if (!ensureCameraFeedResources()) return false;

  const tile = dom.cameraFeeds?.querySelector(`.camera-tile[data-camera-id="${record.id}"]`);
  const canvas = tile?.querySelector('canvas.camera-feed-canvas');
  if (!canvas) return false;

  const plan = cameraFeedRenderPlan(item);
  if (canvas.width !== plan.targetWidth || canvas.height !== plan.targetHeight) {
    canvas.width = plan.targetWidth;
    canvas.height = plan.targetHeight;
  }

  record.group.updateMatrixWorld(true);
  const lensPosition = new THREE.Vector3();
  const lensQuaternion = new THREE.Quaternion();
  record.lensNode.getWorldPosition(lensPosition);
  record.lensNode.getWorldQuaternion(lensQuaternion);

  const cssWidth = dom.canvas.clientWidth || window.innerWidth;
  const cssHeight = dom.canvas.clientHeight || window.innerHeight;
  const viewportWidth = plan.viewportWidth;
  const viewportHeight = plan.viewportHeight;
  const viewportTop = Math.max(0, cssHeight - viewportHeight);

  const previousAutoClear = renderer.autoClear;
  const previousClearColor = renderer.getClearColor(new THREE.Color());
  const previousClearAlpha = renderer.getClearAlpha();
  const restoreScene = cameraFeedSuspendScene(record);
  let rendered = false;

  try {
    const optics = item.optics;
    if (optics.projection === 'rectilinear') {
      const feedCamera = cameraViewState.directCamera;
      feedCamera.position.copy(lensPosition);
      feedCamera.quaternion.copy(lensQuaternion).multiply(CAMERA_FEED_Y_FLIP).normalize();
      feedCamera.near = 0.02;
      feedCamera.far = Math.max((state.radius || 1) * 80, 800);
      const bounds = cameraProjectionBounds(optics, feedCamera.near);
      feedCamera.projectionMatrix.makePerspective(
        bounds.left,
        bounds.right,
        bounds.top,
        bounds.bottom,
        feedCamera.near,
        feedCamera.far,
      );
      feedCamera.projectionMatrixInverse.copy(feedCamera.projectionMatrix).invert();
      feedCamera.updateMatrixWorld(true);

      renderer.setRenderTarget(null);
      renderer.setScissorTest(true);
      renderer.setViewport(0, viewportTop, viewportWidth, viewportHeight);
      renderer.setScissor(0, viewportTop, viewportWidth, viewportHeight);
      renderer.setClearColor(0x05080c, 1);
      renderer.autoClear = true;
      renderer.render(scene, feedCamera);
      rendered = true;
    } else {
      const cubeCamera = cameraViewState.cubeCamera;
      const cubeFar = Math.max((state.radius || 1) * 80, 800);
      for (const child of cubeCamera.children) {
        child.near = 0.03;
        child.far = cubeFar;
        child.updateProjectionMatrix();
      }
      cubeCamera.position.copy(lensPosition);
      cubeCamera.quaternion.identity();
      cubeCamera.updateMatrixWorld(true);

      renderer.setRenderTarget(null);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, cssWidth, cssHeight);
      renderer.setScissor(0, 0, cssWidth, cssHeight);
      renderer.setClearColor(0x05080c, 1);
      renderer.autoClear = true;
      cubeCamera.update(renderer, scene);
      renderer.setRenderTarget(null);

      const uniforms = cameraViewState.fxMaterial.uniforms;
      uniforms.tCube.value = cameraViewState.cubeTarget.texture;
      uniforms.uLensQuat.value.copy(lensQuaternion);
      uniforms.uMode.value = optics.projection === 'fisheye' ? 1 : 0;
      uniforms.uHalfH.value = THREE.MathUtils.degToRad(optics.hfov * 0.5);
      uniforms.uHalfV.value = THREE.MathUtils.degToRad(optics.vfov * 0.5);

      renderer.setScissorTest(true);
      renderer.setViewport(0, viewportTop, viewportWidth, viewportHeight);
      renderer.setScissor(0, viewportTop, viewportWidth, viewportHeight);
      renderer.setClearColor(0x000000, 1);
      renderer.autoClear = true;
      renderer.render(cameraViewState.fxScene, cameraViewState.fxCamera);
      rendered = true;
    }

    if (rendered) {
      const context = canvas.getContext('2d');
      const dpr = renderer.getPixelRatio();
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      const supportsFilter = typeof context.filter === 'string';
      if (supportsFilter) context.filter = CAMERA_FEED_RENDER_FILTER;
      context.drawImage(
        renderer.domElement,
        0,
        0,
        Math.max(1, Math.round(viewportWidth * dpr)),
        Math.max(1, Math.round(viewportHeight * dpr)),
        0,
        0,
        canvas.width,
        canvas.height,
      );
      if (supportsFilter) context.filter = 'none';
      cameraViewState.renderedFeeds.add(record.id);
    }
  } catch (error) {
    console.warn('Camera feed failed', error);
  } finally {
    cameraFeedRestoreScene(restoreScene);
    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, cssWidth, cssHeight);
    renderer.setScissor(0, 0, cssWidth, cssHeight);
    renderer.autoClear = previousAutoClear;
    renderer.setClearColor(previousClearColor, previousClearAlpha);
  }
  return rendered;
}

function renderAllCameraFeeds(force = false) {
  if (!state.cameraViewOpen || state.walkMode) return 0;
  const cameras = cameraRecordsOfKind('camera');
  if (!cameras.length) return 0;
  const focusId = state.cameraViewFocusedId;
  let rendered = 0;
  for (const record of cameras) {
    if (focusId && record.id !== focusId) continue;
    if (!force && cameraViewState.renderedFeeds.has(record.id)) continue;
    if (renderCameraFeed(record)) rendered += 1;
  }
  if (rendered) updateCameraOsdClock(performance.now(), true);
  return rendered;
}

function updateCameraFeeds(now = performance.now()) {
  if (!state.cameraViewOpen || state.walkMode) return;
  const focusId = state.cameraViewFocusedId;
  for (const record of cameraRecordsOfKind('camera')) {
    if (focusId && record.id !== focusId) continue;
    if (!cameraViewState.renderedFeeds.has(record.id)) renderCameraFeed(record);
  }
  updateCameraOsdClock(now, false);
}

function updateCameraOsdClock(now = performance.now(), force = false) {
  if (!dom.cameraFeeds) return;
  const second = Math.floor(now / 1000);
  if (!force && second === cameraViewState.lastClockSecond) return;
  cameraViewState.lastClockSecond = second;
  const locale = language === 'ru' ? 'ru-RU' : language === 'de' ? 'de-DE' : 'en-GB';
  const stamp = new Date().toLocaleString(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  for (const node of dom.cameraFeeds.querySelectorAll('.camera-osd-time')) {
    node.textContent = stamp;
  }
}

function cameraMakeIconUse(id, className = 'icon-svg') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#${id}`);
  svg.append(use);
  return svg;
}

function cameraMakeAimButton(action, iconId, label, className = 'camera-aim-btn') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.dataset.cameraAction = action;
  button.title = label;
  button.setAttribute('aria-label', label);
  button.append(cameraMakeIconUse(iconId));
  return button;
}

function updateCameraAimUi(record) {
  if (!record) return;
  const tile = dom.cameraFeeds?.querySelector(`.camera-tile[data-camera-id="${record.id}"]`);
  if (!tile) return;
  const aimNode = tile.querySelector('.camera-osd-aim');
  if (aimNode) aimNode.textContent = cameraAimReadout(record);
}

function applyCameraAimLive(record, yaw, pitch, roll = record?.roll || 0) {
  return cameraApplyViewLive(record, yaw, pitch, roll);
}

function onCameraFeedAimPointerDown(event) {
  if (event.button !== 0) return;
  const screen = event.target.closest?.('.camera-feed-screen.is-adjustable');
  if (!screen) return;
  const tile = screen.closest('.camera-tile');
  const record = cameraRecordById(tile?.dataset.cameraId);
  const item = record ? getCameraItem(record.itemId) : null;
  if (!record || !item?.aim) return;
  event.preventDefault();
  cameraViewState.aimDrag = {
    pointerId: event.pointerId,
    id: record.id,
    x: event.clientX,
    y: event.clientY,
    startYaw: record.aimYaw || 0,
    startPitch: record.aimPitch || 0,
    moved: false,
    before: captureHistoryState(),
    screen,
  };
  screen.classList.add('is-dragging');
  try {
    screen.setPointerCapture?.(event.pointerId);
  } catch {}
}

function onCameraFeedAimPointerMove(event) {
  const drag = cameraViewState.aimDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 3) return;
  drag.moved = true;
  const record = cameraRecordById(drag.id);
  const item = record ? getCameraItem(record.itemId) : null;
  if (!record || !item?.aim) return;
  event.preventDefault();
  applyCameraAimLive(
    record,
    drag.startYaw - dx * CAMERA_AIM_DRAG_RADIANS_PER_PX,
    drag.startPitch + dy * CAMERA_AIM_DRAG_RADIANS_PER_PX * 0.75,
  );
}

function onCameraFeedAimPointerUp(event) {
  const drag = cameraViewState.aimDrag;
  if (!drag) return;
  if (event.pointerId !== undefined && event.pointerId !== drag.pointerId) return;
  cameraViewState.aimDrag = null;
  drag.screen?.classList.remove('is-dragging');
  try {
    if (drag.pointerId !== undefined) drag.screen?.releasePointerCapture?.(drag.pointerId);
  } catch {}
  if (drag.moved) {
    markCameraFeedDirty(drag.id);
    recordHistoryStateChange(t('historyCameraAim'), drag.before);
  }
}

function registerCameraFeedAimInteractions() {
  dom.cameraFeeds?.addEventListener('pointerdown', onCameraFeedAimPointerDown);
  window.addEventListener('pointermove', onCameraFeedAimPointerMove, { passive: false });
  window.addEventListener('pointerup', onCameraFeedAimPointerUp);
  window.addEventListener('pointercancel', onCameraFeedAimPointerUp);
  window.addEventListener('resize', () => {
    if (state.cameraViewOpen) markAllCameraFeedsDirty();
  });
}

function renderCameraViewUi() {
  if (!dom.cameraFeeds) return;
  dom.cameraViewTitle.textContent = t('cameraViewTitle');
  dom.cameraViewSubtitle.textContent = t('cameraViewSubtitle');
  dom.btnCameraViewAddLabel.textContent = t('cameraViewAdd');
  dom.btnCameraViewClose.setAttribute('aria-label', t('cameraViewClose'));
  dom.cameraViewEmptyTitle.textContent = t('cameraViewEmptyTitle');
  dom.cameraViewEmptyText.textContent = t('cameraViewEmptyText');
  dom.btnCameraViewEmptyAdd.textContent = t('cameraViewEmptyAction');
  dom.cameraViewLiveNote.textContent = t('cameraViewLiveNote');

  const cameras = cameraRecordsOfKind('camera');
  markAllCameraFeedsDirty();
  if (state.cameraViewFocusedId) {
    const focused = cameras.find((record) => record.id === state.cameraViewFocusedId);
    if (!focused) state.cameraViewFocusedId = null;
  }

  dom.cameraFeeds.textContent = '';
  const empty = cameras.length === 0;
  dom.cameraViewEmpty.hidden = !empty;
  dom.cameraFeeds.dataset.count = String(Math.min(cameras.length, 6));
  dom.cameraFeeds.classList.toggle('has-focus', Boolean(state.cameraViewFocusedId));
  dom.cameraFeeds.classList.toggle('is-empty', empty);
  updateCameraCounts();

  if (empty) {
    if (state.cameraViewOpen) updateCameraOsdClock(performance.now(), true);
    return;
  }

  cameras.forEach((record, index) => {
    const item = getCameraItem(record.itemId);
    if (!item) return;
    const size = cameraFeedSize(item, CAMERA_FEED_BASE_WIDTH);
    const channel = `CAM ${String(index + 1).padStart(2, '0')}`;
    const focused = state.cameraViewFocusedId === record.id;

    const tile = document.createElement('article');
    tile.className = `camera-tile${focused ? ' is-focused' : ''}`;
    tile.dataset.cameraId = record.id;
    tile.style.setProperty('--cam-ratio', String(cameraAspect(item.optics)));
    if (item.aim) tile.classList.add('has-aim');

    const head = document.createElement('header');
    head.className = 'camera-tile-head';
    const title = document.createElement('div');
    title.className = 'camera-tile-title';
    const channelBadge = document.createElement('span');
    channelBadge.className = 'camera-tile-channel';
    channelBadge.textContent = channel;
    const name = document.createElement('span');
    name.textContent = cameraItemLabel(item);
    title.append(channelBadge, name);

    const actions = document.createElement('div');
    actions.className = 'camera-tile-actions';
    const focusButton = document.createElement('button');
    focusButton.type = 'button';
    focusButton.className = 'camera-tile-btn camera-tile-focus';
    focusButton.dataset.cameraAction = 'focus';
    focusButton.title = focused ? t('cameraViewAll') : t('cameraViewFocus');
    focusButton.setAttribute('aria-label', focusButton.title);
    focusButton.setAttribute('aria-pressed', String(focused));
    focusButton.append(cameraMakeIconUse(focused ? 'i-camera-view' : 'i-expand'));
    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'camera-tile-btn camera-tile-delete';
    deleteButton.dataset.cameraAction = 'delete';
    deleteButton.title = t('cameraViewDelete');
    deleteButton.setAttribute('aria-label', t('cameraViewDelete'));
    deleteButton.append(cameraMakeIconUse('i-trash'));
    actions.append(focusButton, deleteButton);
    head.append(title, actions);

    const screen = document.createElement('div');
    screen.className = `camera-feed-screen${item.aim ? ' is-adjustable' : ''}`;
    screen.dataset.cameraId = record.id;
    screen.style.setProperty('--cam-aspect', `${size.width} / ${size.height}`);
    screen.style.setProperty('--cam-ratio', String(cameraAspect(item.optics)));
    if (item.aim) screen.title = t('cameraAimHint');
    const canvas = document.createElement('canvas');
    canvas.className = 'camera-feed-canvas';
    canvas.width = size.width;
    canvas.height = size.height;
    canvas.setAttribute('aria-label', `${channel} — ${cameraItemLabel(item)}`);
    const osd = document.createElement('div');
    osd.className = 'camera-feed-osd';
    const osdTop = document.createElement('div');
    osdTop.className = 'camera-osd-row';
    const osdLeft = document.createElement('span');
    osdLeft.className = 'camera-osd-spec';
    const live = document.createElement('span');
    live.className = 'camera-osd-live';
    live.append(document.createElement('i'));
    live.append(document.createTextNode('LIVE'));
    osdLeft.append(live, document.createTextNode(`  ${channel}`));
    const osdTime = document.createElement('span');
    osdTime.className = 'camera-osd-time';
    if (item.aim) {
      const osdAim = document.createElement('span');
      osdAim.className = 'camera-osd-aim';
      osdAim.textContent = cameraAimReadout(record);
      osdTop.append(osdLeft, osdAim, osdTime);
    } else {
      osdTop.append(osdLeft, osdTime);
    }

    const osdBottom = document.createElement('div');
    osdBottom.className = 'camera-osd-row';
    const focalSpec = item.optics
      ? `${cameraFormatNumber(item.optics.focalMm)} mm · ${item.optics.resolution[0]}×${item.optics.resolution[1]}`
      : item.productName;
    const osdSpec = document.createElement('span');
    osdSpec.className = 'camera-osd-spec';
    osdSpec.textContent = focalSpec;
    const osdProjection = document.createElement('span');
    osdProjection.className = 'camera-osd-proj';
    osdProjection.textContent = cameraProjectionLabel(item);
    osdBottom.append(osdSpec, osdProjection);
    osd.append(osdTop, osdBottom);
    screen.append(canvas, osd);

    const foot = document.createElement('footer');
    foot.className = 'camera-tile-foot';
    const product = document.createElement('span');
    product.className = 'camera-tile-product';
    product.textContent = item.productName;
    product.title = item.productName;
    const aimControls = document.createElement('div');
    aimControls.className = 'camera-tile-aim';
    if (item.aim) {
      aimControls.append(
        cameraMakeAimButton('aim-left', 'i-arrow-left', t('cameraAimLeft')),
        cameraMakeAimButton('aim-up', 'i-arrow-up', t('cameraAimUp')),
        cameraMakeAimButton('aim-down', 'i-arrow-down', t('cameraAimDown')),
        cameraMakeAimButton('aim-right', 'i-arrow-right', t('cameraAimRight')),
      );
    }
    aimControls.append(
      cameraMakeAimButton('roll-left', 'i-rotate-left', t('cameraRollLeft'), 'camera-roll-btn'),
      cameraMakeAimButton('roll-right', 'i-rotate-right', t('cameraRollRight'), 'camera-roll-btn'),
    );
    aimControls.append(
      item.aim
        ? cameraMakeAimButton('aim-reset', 'i-reset', t('cameraAimReset'))
        : cameraMakeAimButton('aim-reset', 'i-reset', t('cameraAimReset'), 'camera-roll-btn'),
    );
    foot.append(product);
    if (!item.aim) {
      const meta = document.createElement('span');
      meta.className = 'camera-tile-meta';
      meta.textContent = `${t('cameraAimFixed')} · H ${cameraFormatNumber(item.optics.hfov)}° / V ${cameraFormatNumber(item.optics.vfov)}°`;
      foot.append(meta);
    }
    foot.append(aimControls);

    tile.append(head, screen, foot);
    dom.cameraFeeds.append(tile);
  });

  if (state.cameraViewOpen) {
    updateCameraOsdClock(performance.now(), true);
    renderAllCameraFeeds(true);
  }
}

function setCameraViewFocus(id) {
  const record = id ? cameraRecordById(id) : null;
  const next = record?.kind === 'camera' ? record.id : null;
  if (state.cameraViewFocusedId === next) return;
  state.cameraViewFocusedId = next;
  for (const tile of dom.cameraFeeds?.querySelectorAll('.camera-tile') || []) {
    const focused = tile.dataset.cameraId === next;
    tile.classList.toggle('is-focused', focused);
    const button = tile.querySelector('[data-camera-action="focus"]');
    if (button) {
      button.title = focused ? t('cameraViewAll') : t('cameraViewFocus');
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(focused));
      button.textContent = '';
      button.append(cameraMakeIconUse(focused ? 'i-camera-view' : 'i-expand'));
    }
  }
  dom.cameraFeeds?.classList.toggle('has-focus', Boolean(next));
  if (state.cameraViewOpen) renderAllCameraFeeds(true);
}

function handleCameraFeedsClick(event) {
  const tile = event.target.closest?.('.camera-tile');
  if (!tile) return;
  const id = tile.dataset.cameraId;
  const actionButton = event.target.closest?.('[data-camera-action]');
  const action = actionButton?.dataset.cameraAction;
  if (action === 'focus') {
    setCameraViewFocus(state.cameraViewFocusedId === id ? null : id);
    return;
  }
  if (action === 'delete') {
    deleteCameraObject(id);
    return;
  }
  if (action === 'roll-left' || action === 'roll-right' || action === 'aim-reset') {
    const record = cameraRecordById(id);
    if (!record || record.kind !== 'camera') return;
    recordHistoryAction(
      t(action === 'aim-reset' ? 'historyCameraAim' : 'historyCameraRoll'),
      () => {
        if (action === 'aim-reset') {
          applyCameraAimLive(record, 0, 0, 0);
          return;
        }
        const delta = (action === 'roll-left' ? -1 : 1) * CAMERA_ROLL_STEP_RADIANS;
        applyCameraAimLive(record, record.aimYaw || 0, record.aimPitch || 0, (record.roll || 0) + delta);
      },
      { force: true },
    );
    markCameraFeedDirty(id);
    renderCameraFeed(record);
    return;
  }
  if (action && action.startsWith('aim-')) {
    const record = cameraRecordById(id);
    const item = record ? getCameraItem(record.itemId) : null;
    if (!record || !item?.aim) return;
    recordHistoryAction(
      t('historyCameraAim'),
      () => {
        const step = cameraAimStep(item);
        let yaw = record.aimYaw || 0;
        let pitch = record.aimPitch || 0;
        if (action === 'aim-left') yaw += step;
        else if (action === 'aim-right') yaw -= step;
        else if (action === 'aim-up') pitch -= step;
        else if (action === 'aim-down') pitch += step;
        applyCameraAimLive(record, yaw, pitch);
      },
      { force: true },
    );
    markCameraFeedDirty(id);
    renderCameraFeed(record);
  }
}

function setCameraViewOpen(open, options = {}) {
  if (open && state.viewOnly) return;
  const next = Boolean(open);
  if (next) {
    cancelCameraPlacement();
    if (state.cameraLibraryOpen) setCameraLibraryOpen(false);
    if (state.walkMode) exitWalkMode();
    if (state.rulerMode) exitRulerMode();
    if (state.facadeMode) exitFacadeMode();
    if (state.sidewalkMode) exitSidewalkMode();
    if (typeof clearSidewalkSelection === 'function') clearSidewalkSelection();
    if (state.helpOpen) setHelpOpen(false);
    setSettingsOpen(false);
    setLangMenuOpen(false);
    hideToast();
    if (options && Object.prototype.hasOwnProperty.call(options, 'focusId')) {
      const focusRecord = options.focusId ? cameraRecordById(options.focusId) : null;
      state.cameraViewFocusedId = focusRecord?.kind === 'camera' ? focusRecord.id : null;
    } else if (state.cameraViewFocusedId) {
      const focusRecord = cameraRecordById(state.cameraViewFocusedId);
      if (focusRecord?.kind !== 'camera') state.cameraViewFocusedId = null;
    }
    ensureCameraFeedResources();
    cameraViewState.lastClockSecond = -1;
    cameraViewState.aimDrag = null;
    cameraViewState.renderedFeeds.clear();
  } else {
    state.cameraViewFocusedId = null;
    cameraViewState.aimDrag = null;
    cameraViewState.renderedFeeds.clear();
  }
  state.cameraViewOpen = next;
  document.body.classList.toggle('camera-view-open', next);
  dom.cameraViewOverlay?.setAttribute('aria-hidden', String(!next));
  dom.btnCameraView?.setAttribute('aria-expanded', String(next));
  dom.btnCameraView?.classList.toggle('active', next);
  renderCameraViewUi();
  if (next) {
    requestAnimationFrame(() => dom.btnCameraViewClose?.focus());
  }
}
