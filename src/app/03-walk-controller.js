/* ---------- walk mode ---------- */

const WALK_PLAYER_RADIUS = 0.28;
const WALK_PLAYER_HEIGHT = 1.8;
const WALK_EYE_HEIGHT = 1.68;
const WALK_SUPPORT_RADIUS = WALK_PLAYER_RADIUS * 0.8;
const WALK_THIRD_PERSON_DISTANCE = 4.2;
const WALK_THIRD_PERSON_TARGET_HEIGHT = 1.35;
const WALK_GRAVITY = 20;
const WALK_JUMP_SPEED = 7;
const WALK_FLOOR_EPSILON = 0.05;
const WALK_GROUND_CLEARANCE = 0.04;
const WALK_STEP_UP = 0.32;
const WALK_CHARACTER_URL = 'assets/characters/business-man.glb';
const WALK_CHARACTER_HEIGHT = 1.8;
// Quaternius' GLB faces +Z; the walk forward vector at yaw 0 is -Z.
const WALK_CHARACTER_FACING_OFFSET = Math.PI;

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
    context.fillRect(x, y, 2, 1);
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

const walkCharacterGroup = new THREE.Group();
walkCharacterGroup.name = 'Walk character';
walkCharacterGroup.visible = false;
scene.add(walkCharacterGroup);

let walkCharacterModel = null;
let walkCharacterMixer = null;
let walkCharacterActiveAction = null;
let walkCharacterLoadPromise = null;
const walkCharacterActions = {};
const walkCameraForward = new THREE.Vector3();
const walkCameraTarget = new THREE.Vector3();
const walkCameraDirection = new THREE.Vector3();

function walkLook(dx, dy) {
  state.walkYaw -= dx * 0.0022;
  state.walkPitch = THREE.MathUtils.clamp(state.walkPitch - dy * 0.0022, -1.45, 1.45);
}

function dampWalkAngle(current, target, lambda, delta) {
  const difference = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + difference * (1 - Math.exp(-lambda * Math.max(delta, 0)));
}

function walkColliderOverlapsCircle(collider, x, z, radius) {
  const closestX = Math.max(collider.minX, Math.min(x, collider.maxX));
  const closestZ = Math.max(collider.minZ, Math.min(z, collider.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  return dx * dx + dz * dz < radius * radius;
}

function walkCollidesAt(x, z, feetY) {
  const bodyMinY = feetY + WALK_FLOOR_EPSILON;
  const bodyMaxY = feetY + WALK_PLAYER_HEIGHT;
  for (const collider of state.walkColliders) {
    if (collider.maxY <= bodyMinY || collider.minY >= bodyMaxY) continue;
    if (walkColliderOverlapsCircle(collider, x, z, WALK_PLAYER_RADIUS)) return true;
  }
  return false;
}

function addWalkMeshCollider(mesh, kind, name, colliders) {
  if (!mesh?.isMesh || !mesh.geometry?.attributes?.position) return;
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const hasClippingPlanes = materials.some((material) => (
    Array.isArray(material?.clippingPlanes) && material.clippingPlanes.length > 0
  ));
  const box = new THREE.Box3();
  if (hasClippingPlanes) {
    const points = facadeClippedMeshPoints(mesh);
    for (const point of points) box.expandByPoint(point);
  } else {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    if (!mesh.geometry.boundingBox) return;
    mesh.updateWorldMatrix(true, false);
    box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
  }
  if (box.isEmpty()) return;
  // Ground slabs and floors at walking level stay walkable.
  if (box.max.y <= state.groundY + WALK_GROUND_CLEARANCE) return;
  colliders.push({
    kind,
    name,
    minX: box.min.x,
    maxX: box.max.x,
    minY: box.min.y,
    maxY: box.max.y,
    minZ: box.min.z,
    maxZ: box.max.z,
  });
}

function addWalkElementColliders(element, colliders) {
  const root = element?.object;
  if (!root || !root.visible || !isEffectivelyVisible(root)) return;
  const name = element.displayName || element.name || root.name || 'Object';
  const visit = (node) => {
    if (!node.visible) return;
    if (node.isMesh) addWalkMeshCollider(node, 'model', name, colliders);
    for (const child of node.children) visit(child);
  };
  visit(root);
}

function addWalkFacadeColliders(colliders) {
  for (const row of state.facadeRows || []) {
    if (!isFacadeRowVisible(row)) continue;
    for (const child of row.group?.children || []) {
      const sheet = child.userData?.facadeSheet;
      if (!sheet || child.userData?.facadeProxy) continue;
      if (!isFacadeSheetVisible(sheet)) continue;
      addWalkMeshCollider(
        child,
        'facade',
        row.params?.elementId || row.params?.kind || 'facade',
        colliders,
      );
    }
  }
}

function buildWalkColliders() {
  const colliders = [];
  for (const element of state.elements || []) {
    addWalkElementColliders(element, colliders);
  }
  addWalkFacadeColliders(colliders);
  state.walkColliders = colliders;
  state.walkColliderCount = colliders.length;
  return colliders;
}

function resolveWalkAxis(from, to, isFree) {
  if (isFree(to)) return to;
  if (!isFree(from)) return from;
  let free = from;
  let blocked = to;
  for (let step = 0; step < 7; step += 1) {
    const middle = (free + blocked) * 0.5;
    if (isFree(middle)) free = middle;
    else blocked = middle;
  }
  return free;
}

function walkSupportBelow(x, z, maxTop) {
  let support = state.groundY;
  for (const collider of state.walkColliders) {
    if (collider.maxY > maxTop) continue;
    if (collider.maxY < state.groundY - 0.01) continue;
    if (!walkColliderOverlapsCircle(collider, x, z, WALK_SUPPORT_RADIUS)) continue;
    if (collider.maxY > support) support = collider.maxY;
  }
  return support;
}

function walkLandingHeight(x, z, feetY, nextY) {
  let landing = null;
  for (const collider of state.walkColliders) {
    if (collider.maxY > feetY + 0.02 || collider.maxY < nextY) continue;
    if (!walkColliderOverlapsCircle(collider, x, z, WALK_SUPPORT_RADIUS)) continue;
    if (landing === null || collider.maxY > landing) landing = collider.maxY;
  }
  return landing;
}

function walkCeilingHeight(x, z, headY) {
  let ceiling = Infinity;
  for (const collider of state.walkColliders) {
    if (collider.minY < headY - 0.05) continue;
    if (!walkColliderOverlapsCircle(collider, x, z, WALK_SUPPORT_RADIUS)) continue;
    if (collider.minY < ceiling) ceiling = collider.minY;
  }
  return Number.isFinite(ceiling) ? ceiling : null;
}

function walkStepUpHeight(x, z, feetY) {
  const limit = feetY + WALK_STEP_UP;
  const heights = [];
  for (const collider of state.walkColliders) {
    if (collider.maxY <= feetY + 0.02 || collider.maxY > limit) continue;
    if (collider.minY >= feetY + WALK_PLAYER_HEIGHT) continue;
    if (!walkColliderOverlapsCircle(collider, x, z, WALK_PLAYER_RADIUS)) continue;
    if (!heights.includes(collider.maxY)) heights.push(collider.maxY);
  }
  heights.sort((a, b) => a - b);
  for (const height of heights) {
    if (!walkCollidesAt(x, z, height)) return height;
  }
  return null;
}

function walkRayBoxEntry(origin, direction, maxDistance, pad) {
  let nearest = maxDistance;
  const origins = [origin.x, origin.y, origin.z];
  const directions = [direction.x, direction.y, direction.z];
  for (const collider of state.walkColliders) {
    const mins = [collider.minX - pad, collider.minY - pad, collider.minZ - pad];
    const maxs = [collider.maxX + pad, collider.maxY + pad, collider.maxZ + pad];
    let near = 0;
    let far = nearest;
    let hit = true;
    for (let axis = 0; axis < 3; axis += 1) {
      const dir = directions[axis];
      const originValue = origins[axis];
      if (Math.abs(dir) < 1e-9) {
        if (originValue < mins[axis] || originValue > maxs[axis]) {
          hit = false;
          break;
        }
        continue;
      }
      let t1 = (mins[axis] - originValue) / dir;
      let t2 = (maxs[axis] - originValue) / dir;
      if (t1 > t2) [t1, t2] = [t2, t1];
      near = Math.max(near, t1);
      far = Math.min(far, t2);
      if (near > far) {
        hit = false;
        break;
      }
    }
    if (hit && near > 0.001 && near < nearest) nearest = near;
  }
  return nearest;
}

function walkCameraClearance(target, direction, maxDistance) {
  const hit = walkRayBoxEntry(target, direction, maxDistance, 0.18);
  if (hit >= maxDistance) return maxDistance;
  return Math.max(0.12, hit - 0.1);
}

function updateWalkCamera() {
  if (!state.walkThirdPerson) {
    camera.position.set(state.walkPlayerX, state.walkFeetY + WALK_EYE_HEIGHT, state.walkPlayerZ);
    camera.rotation.set(state.walkPitch, state.walkYaw, 0, 'YXZ');
    return;
  }
  const cosPitch = Math.cos(state.walkPitch);
  walkCameraForward.set(
    -Math.sin(state.walkYaw) * cosPitch,
    Math.sin(state.walkPitch),
    -Math.cos(state.walkYaw) * cosPitch,
  );
  walkCameraTarget.set(
    state.walkPlayerX,
    state.walkFeetY + WALK_THIRD_PERSON_TARGET_HEIGHT,
    state.walkPlayerZ,
  );
  walkCameraDirection.copy(walkCameraForward).multiplyScalar(-1);
  const distance = walkCameraClearance(
    walkCameraTarget,
    walkCameraDirection,
    WALK_THIRD_PERSON_DISTANCE,
  );
  camera.position.copy(walkCameraTarget).addScaledVector(walkCameraDirection, distance);
  const minimumY = state.groundY + 0.25;
  if (camera.position.y < minimumY) camera.position.y = minimumY;
  camera.lookAt(walkCameraTarget);
}

function updateWalkCharacterTransform() {
  walkCharacterGroup.position.set(state.walkPlayerX, state.walkFeetY, state.walkPlayerZ);
  walkCharacterGroup.rotation.y = state.walkFacing + WALK_CHARACTER_FACING_OFFSET;
  walkCharacterGroup.visible = Boolean(
    state.walkMode && state.walkThirdPerson && state.walkCharacterLoaded,
  );
}

function refreshWalkCharacterShadows() {
  if (!walkCharacterModel) return;
  const active = shadowsActive();
  walkCharacterModel.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = active;
    child.receiveShadow = active;
  });
}

function findWalkAnimationClip(clips, names) {
  for (const name of names) {
    const match = clips.find((clip) => {
      const tail = String(clip.name || '').split('|').pop().toLowerCase();
      return tail === name.toLowerCase();
    });
    if (match) return match;
  }
  return null;
}

function setWalkAnimation(name) {
  const nextName = name === 'walk' || name === 'run' ? name : 'idle';
  state.walkAnimation = nextName;
  if (!walkCharacterMixer) return;
  const next = walkCharacterActions[nextName] || walkCharacterActions.idle;
  if (!next || next === walkCharacterActiveAction) return;
  const previous = walkCharacterActiveAction;
  next.reset().setEffectiveTimeScale(nextName === 'run' ? 1.2 : 1).setEffectiveWeight(1);
  if (previous) {
    next.fadeIn(0.16).play();
    previous.fadeOut(0.16);
  } else {
    next.play();
  }
  walkCharacterActiveAction = next;
}

function ensureWalkCharacter() {
  if (walkCharacterLoadPromise) return walkCharacterLoadPromise;
  const loader = new GLTFLoader();
  walkCharacterLoadPromise = loader.loadAsync(WALK_CHARACTER_URL).then((gltf) => {
    const model = gltf.scene || gltf.scenes?.[0];
    if (!model) throw new Error('Walk character has no scene');
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const height = Math.max(box.max.y - box.min.y, 1e-4);
    model.scale.multiplyScalar(WALK_CHARACTER_HEIGHT / height);
    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    model.position.x -= (scaledBox.min.x + scaledBox.max.x) * 0.5;
    model.position.z -= (scaledBox.min.z + scaledBox.max.z) * 0.5;
    model.position.y -= scaledBox.min.y;
    model.traverse((child) => {
      if (!child.isMesh) return;
      if (child.isSkinnedMesh) child.frustumCulled = false;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        if (!material?.isMeshStandardMaterial) continue;
        // FBX2glTF exports Phong materials with metalness 0.4; fabric and skin
        // should stay matte under the studio environment.
        material.metalness = Math.min(material.metalness ?? 0, 0.04);
        material.roughness = Math.max(material.roughness ?? 1, 0.72);
      }
    });
    walkCharacterGroup.add(model);
    walkCharacterModel = model;
    refreshWalkCharacterShadows();

    const mixer = new THREE.AnimationMixer(model);
    const clips = gltf.animations || [];
    const createAction = (clip) => (clip ? mixer.clipAction(clip) : null);
    walkCharacterActions.idle = createAction(
      findWalkAnimationClip(clips, ['Idle_Neutral', 'Idle']),
    );
    walkCharacterActions.walk = createAction(findWalkAnimationClip(clips, ['Walk']));
    walkCharacterActions.run = createAction(findWalkAnimationClip(clips, ['Run']));
    walkCharacterActions.walk = walkCharacterActions.walk || walkCharacterActions.idle;
    walkCharacterActions.run = walkCharacterActions.run
      || walkCharacterActions.walk
      || walkCharacterActions.idle;
    walkCharacterMixer = mixer;
    walkCharacterActiveAction = null;
    state.walkCharacterLoaded = true;
    state.walkCharacterError = false;
    setWalkAnimation(state.walkMode ? state.walkAnimation : 'idle');
    updateWalkCharacterTransform();
    return model;
  }).catch((error) => {
    state.walkCharacterError = true;
    console.warn('Walk character failed to load', error);
    return null;
  });
  return walkCharacterLoadPromise;
}

function requestWalkJump() {
  if (!state.walkMode || !state.walkGrounded) return false;
  state.walkGrounded = false;
  state.walkVelocityY = WALK_JUMP_SPEED;
  return true;
}

function syncWalkViewUi() {
  if (dom.btnWalkView) {
    const thirdPerson = Boolean(state.walkThirdPerson);
    dom.btnWalkView.textContent = t(thirdPerson ? 'walkViewThird' : 'walkViewFirst');
    dom.btnWalkView.title = t('walkViewToggle');
    dom.btnWalkView.setAttribute('aria-label', t('walkViewToggle'));
    dom.btnWalkView.setAttribute('aria-pressed', String(thirdPerson));
  }
  document.body.classList.toggle(
    'walk-third-person',
    Boolean(state.walkMode && state.walkThirdPerson),
  );
}

function toggleWalkPerspective() {
  if (!state.walkMode) return;
  state.walkThirdPerson = !state.walkThirdPerson;
  syncWalkViewUi();
  updateWalkCamera();
  updateWalkCharacterTransform();
}

function updateWalk(delta) {
  const dt = Math.min(Math.max(delta, 0), 0.05);

  let strafe = 0;
  let forwardMove = 0;
  const keys = state.walkKeys;
  if (keys.has('KeyW') || keys.has('ArrowUp')) forwardMove += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) forwardMove -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;

  let moving = false;
  if (strafe || forwardMove) {
    const length = Math.hypot(strafe, forwardMove);
    strafe /= length;
    forwardMove /= length;
    const forwardX = -Math.sin(state.walkYaw);
    const forwardZ = -Math.cos(state.walkYaw);
    const rightX = Math.cos(state.walkYaw);
    const rightZ = -Math.sin(state.walkYaw);
    const moveX = forwardX * forwardMove + rightX * strafe;
    const moveZ = forwardZ * forwardMove + rightZ * strafe;
    moving = true;
    const speed = state.walkRun ? 5.2 : 2.6;
    const step = speed * dt;
    const limit = state.walkBounds;

    const targetX = THREE.MathUtils.clamp(state.walkPlayerX + moveX * step, -limit, limit);
    if (targetX !== state.walkPlayerX) {
      if (!walkCollidesAt(targetX, state.walkPlayerZ, state.walkFeetY)) {
        state.walkPlayerX = targetX;
      } else {
        const stepY = state.walkGrounded
          ? walkStepUpHeight(targetX, state.walkPlayerZ, state.walkFeetY)
          : null;
        if (stepY !== null) {
          state.walkPlayerX = targetX;
          state.walkFeetY = stepY;
        } else {
          state.walkPlayerX = resolveWalkAxis(
            state.walkPlayerX,
            targetX,
            (value) => !walkCollidesAt(value, state.walkPlayerZ, state.walkFeetY),
          );
        }
      }
    }
    const targetZ = THREE.MathUtils.clamp(state.walkPlayerZ + moveZ * step, -limit, limit);
    if (targetZ !== state.walkPlayerZ) {
      if (!walkCollidesAt(state.walkPlayerX, targetZ, state.walkFeetY)) {
        state.walkPlayerZ = targetZ;
      } else {
        const stepY = state.walkGrounded
          ? walkStepUpHeight(state.walkPlayerX, targetZ, state.walkFeetY)
          : null;
        if (stepY !== null) {
          state.walkPlayerZ = targetZ;
          state.walkFeetY = stepY;
        } else {
          state.walkPlayerZ = resolveWalkAxis(
            state.walkPlayerZ,
            targetZ,
            (value) => !walkCollidesAt(state.walkPlayerX, value, state.walkFeetY),
          );
        }
      }
    }
    state.walkFacing = dampWalkAngle(
      state.walkFacing,
      Math.atan2(-moveX, -moveZ),
      14,
      dt,
    );
  }

  let feetY = state.walkFeetY;
  let velocityY = state.walkVelocityY;
  if (state.walkGrounded) {
    const support = walkSupportBelow(
      state.walkPlayerX,
      state.walkPlayerZ,
      feetY + WALK_FLOOR_EPSILON,
    );
    if (support >= feetY - 0.08) {
      feetY = support;
      velocityY = 0;
    } else {
      state.walkGrounded = false;
      velocityY = 0;
    }
  }

  if (!state.walkGrounded) {
    velocityY -= WALK_GRAVITY * dt;
    const nextY = feetY + velocityY * dt;
    if (velocityY > 0) {
      const ceiling = walkCeilingHeight(
        state.walkPlayerX,
        state.walkPlayerZ,
        feetY + WALK_PLAYER_HEIGHT,
      );
      if (ceiling !== null && nextY + WALK_PLAYER_HEIGHT > ceiling) {
        feetY = ceiling - WALK_PLAYER_HEIGHT;
        velocityY = 0;
      } else {
        feetY = nextY;
      }
    } else {
      const landing = walkLandingHeight(state.walkPlayerX, state.walkPlayerZ, feetY, nextY);
      if (landing !== null && nextY <= landing) {
        feetY = landing;
        velocityY = 0;
        state.walkGrounded = true;
      } else {
        feetY = nextY;
      }
    }
    if (feetY <= state.groundY) {
      feetY = state.groundY;
      velocityY = 0;
      state.walkGrounded = true;
    }
  }

  state.walkFeetY = feetY;
  state.walkVelocityY = velocityY;

  updateWalkCamera();
  updateWalkCharacterTransform();
  setWalkAnimation(moving ? (state.walkRun ? 'run' : 'walk') : 'idle');
  if (walkCharacterMixer) walkCharacterMixer.update(dt);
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
  state.walkVelocityY = 0;
  state.walkGrounded = true;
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
  state.walkPlayerX = direction.x * distance;
  state.walkPlayerZ = direction.z * distance;
  state.walkFeetY = state.groundY;

  camera.fov = 70;
  camera.near = 0.05;
  camera.far = Math.max(state.radius * 50, 2000);
  camera.updateProjectionMatrix();
  camera.position.set(state.walkPlayerX, state.groundY + WALK_EYE_HEIGHT, state.walkPlayerZ);
  camera.rotation.order = 'YXZ';
  camera.lookAt(0, state.groundY + Math.min(2.4, Math.max(0.8, state.height * 0.3)), 0);
  const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
  state.walkYaw = euler.y;
  state.walkPitch = euler.x;
  state.walkFacing = state.walkYaw;

  buildWalkColliders();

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
  syncWalkViewUi();
  refreshWalkCharacterShadows();
  ensureWalkCharacter();
  updateWalkCharacterTransform();
  updateWalkCamera();
  setWalkAnimation('idle');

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
  state.walkVelocityY = 0;
  state.walkGrounded = true;
  state.walkColliders = [];
  state.walkColliderCount = 0;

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
  walkCharacterGroup.visible = false;
  setWalkAnimation('idle');

  document.body.classList.remove('walk-mode');
  syncWalkViewUi();
  dom.walkHud.setAttribute('aria-hidden', 'true');
  dom.walkLockHint.hidden = true;
  dom.canvas.style.cursor = '';
  syncToolbar();
}
