/* ---------- walk mode car ---------- */

const WALK_CAR_URL = 'assets/vehicles/executive-sedan.glb';
const WALK_CAR_RADIUS = 1.05;
const WALK_CAR_HEIGHT = 1.5;
const WALK_CAR_WHEEL_RADIUS = 0.345;
const WALK_CAR_WHEELBASE = 2.98;
const WALK_CAR_ENTER_DISTANCE = 4.2;
const WALK_CAR_MAX_FORWARD = 12;
const WALK_CAR_MAX_REVERSE = 4;
const WALK_CAR_ACCEL = 6;
const WALK_CAR_BRAKE = 11;
const WALK_CAR_REVERSE_ACCEL = 4.5;
const WALK_CAR_DRAG = 1.4;
const WALK_CAR_MAX_STEER = 0.55;
const WALK_CAR_STEER_RATE = 2.4;
const WALK_CAR_STEER_RETURN = 3.2;
const WALK_CAR_CHASE_DISTANCE = 5.4;
const WALK_CAR_CHASE_ELEVATION = 0.14;
const WALK_CAR_CHASE_TARGET_HEIGHT = 1.05;
const WALK_CAR_TERRAIN_LOOKAHEAD = 1.9;
const WALK_CAR_BODY_CLEARANCE = 0.26;
const WALK_CAR_MAX_CLIMB = 0.34;
const WALK_CAR_DRIVABLE_NORMAL_Y = 0.55;
const WALK_CAR_STEER_WHEEL_RATIO = 4;
const WALK_CAR_DRIVER_CAMERA = new THREE.Vector3(0.37, 1.08, -0.12);
const WALK_CAR_FOOTPRINT_OFFSETS = [-1.55, 0, 1.55];
const WALK_CAR_TERRAIN_PROBES = [
  [-0.45, -1.49], [0, -1.49], [0.45, -1.49],
  [-0.45, 0], [0, 0], [0.45, 0],
  [-0.45, 1.49], [0, 1.49], [0.45, 1.49],
];
const WALK_CAR_TERRAIN_LIMIT_PROBES = [
  [-0.7, -2.45], [0, -2.45], [0.7, -2.45],
  [-0.7, 2.45], [0, 2.45], [0.7, 2.45],
];
const WALK_CAR_SPAWN_CANDIDATES = [
  [2.6, 2.2],
  [3.0, 1.8],
  [4.5, -0.8],
  [3.2, -3.0],
  [-3.2, 1.8],
  [5.5, 1.0],
  [-4.5, 0],
  [0, -5.0],
  [0, 5.0],
];

const walkCarGroup = new THREE.Group();
walkCarGroup.name = 'Walk car';
walkCarGroup.visible = false;
scene.add(walkCarGroup);

let walkCarModel = null;
let walkCarLoadPromise = null;
let walkCarWheels = [];
let walkCarSteeringWheel = null;
let walkCarHintText = '';
let walkCarHintHidden = true;

function ensureWalkCar() {
  if (walkCarLoadPromise) return walkCarLoadPromise;
  walkCarLoadPromise = new GLTFLoader().loadAsync(WALK_CAR_URL)
    .then((gltf) => {
      const model = gltf.scene || gltf.scenes?.[0];
      if (!model) throw new Error('Walk car has no scene');
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      // Keep the car's real-world metre scale; only center its footprint and rest it on y = 0.
      model.position.x -= (box.min.x + box.max.x) * 0.5;
      model.position.z -= (box.min.z + box.max.z) * 0.5;
      model.position.y -= box.min.y;
      model.traverse((child) => {
        if (!child.isMesh) return;
        child.frustumCulled = false;
      });
      walkCarGroup.add(model);
      walkCarModel = model;
      walkCarWheels = ['FL', 'FR', 'RL', 'RR'].map((suffix) => {
        const node = model.getObjectByName(`Wheel_${suffix}`);
        if (!node) return null;
        node.rotation.reorder('YXZ');
        return {
          suffix,
          node,
          baseY: node.rotation.y,
          front: suffix.startsWith('F'),
          sideSign: suffix.endsWith('L') ? 1 : -1,
        };
      }).filter(Boolean);
      const steering = model.getObjectByName('Steering_Wheel');
      walkCarSteeringWheel = steering
        ? { node: steering, baseQuaternion: steering.quaternion.clone() }
        : null;

      state.walkCarLoaded = true;
      state.walkCarError = false;
      refreshWalkCarShadows();
      updateWalkCarTransform();
      updateWalkCarUi();
      return model;
    })
    .catch((error) => {
      state.walkCarError = true;
      state.walkCarLoaded = false;
      walkCarLoadPromise = null;
      walkCarGroup.visible = false;
      console.warn('Walk car failed to load', error);
      updateWalkCarUi();
      return null;
    });
  return walkCarLoadPromise;
}

function refreshWalkCarShadows() {
  if (!walkCarModel) return;
  const active = shadowsActive();
  walkCarModel.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = active;
    child.receiveShadow = active;
  });
}

function walkCarFootprintOffsets(x, z, yaw) {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return WALK_CAR_FOOTPRINT_OFFSETS.map((offset) => ({
    x: x + sin * offset,
    z: z + cos * offset,
  }));
}

function walkCarCylinderCollides(x, z, y0, y1, radius) {
  const world = walkCollisionWorld;
  if (!world || !world.triangles.length) return false;
  const radiusSq = radius * radius;
  return walkQueryTriangles(world, x - radius, x + radius, z - radius, z + radius, (tri) => {
    if (tri.maxY <= y0 + 1e-4 || tri.minY >= y1 - 1e-4) return false;
    if (tri.maxX < x - radius || tri.minX > x + radius) return false;
    if (tri.maxZ < z - radius || tri.minZ > z + radius) return false;
    const abx = tri.bx - tri.ax;
    const aby = tri.by - tri.ay;
    const abz = tri.bz - tri.az;
    const acx = tri.cx - tri.ax;
    const acy = tri.cy - tri.ay;
    const acz = tri.cz - tri.az;
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-9) return false;
    // Near-horizontal/ramp surfaces are drivable terrain, not walls.
    if (Math.abs(ny / length) >= WALK_CAR_DRIVABLE_NORMAL_Y) return false;
    return walkCylinderTriangle(tri, x, z, y0, y1, radiusSq);
  });
}

function walkStaticSurfaceHeightAt(x, z, maxY) {
  const hit = walkRayDownY(x, z, maxY);
  return Number.isFinite(hit) ? Math.max(hit, state.groundY) : state.groundY;
}

function walkCarCurrentY() {
  return Number.isFinite(state.walkCarY) ? state.walkCarY : state.groundY;
}

function sampleWalkCarTerrain(x, z, yaw, currentY) {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const maxY = currentY + WALK_CAR_TERRAIN_LOOKAHEAD;
  const sample = ([localX, localZ]) => walkStaticSurfaceHeightAt(
    x + localX * cos + localZ * sin,
    z - localX * sin + localZ * cos,
    maxY,
  );
  const heights = WALK_CAR_TERRAIN_PROBES.map(sample);
  const limitHeights = WALK_CAR_TERRAIN_LIMIT_PROBES.map(sample);
  const frontH = Math.max(heights[6], heights[7], heights[8]);
  const midH = Math.max(heights[3], heights[4], heights[5]);
  const rearH = Math.max(heights[0], heights[1], heights[2]);
  const leftH = Math.max(heights[2], heights[5], heights[8]);
  const rightH = Math.max(heights[0], heights[3], heights[6]);
  return {
    frontH,
    midH,
    rearH,
    leftH,
    rightH,
    maxH: Math.max(frontH, midH, rearH, ...limitHeights),
    targetY: Math.max(midH, (frontH + rearH) / 2),
  };
}

function evaluateWalkCarPose(x, z, yaw, currentY, maxClimb) {
  const limit = Math.max(state.walkBounds - WALK_CAR_RADIUS, 0.5);
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  for (const offset of WALK_CAR_FOOTPRINT_OFFSETS) {
    const cx = x + sin * offset;
    const cz = z + cos * offset;
    if (Math.abs(cx) > limit || Math.abs(cz) > limit) return null;
  }
  const terrain = sampleWalkCarTerrain(x, z, yaw, currentY);
  if (terrain.targetY > currentY + maxClimb) return null;
  const radius = Math.max(0.01, WALK_CAR_RADIUS - WALK_COLLISION_SKIN);
  const base = terrain.maxH + WALK_CAR_BODY_CLEARANCE;
  for (const offset of WALK_CAR_FOOTPRINT_OFFSETS) {
    const cx = x + sin * offset;
    const cz = z + cos * offset;
    if (walkCarCylinderCollides(cx, cz, base, base + WALK_CAR_HEIGHT, radius)) return null;
  }
  return {
    x,
    z,
    yaw,
    targetY: terrain.targetY,
    targetPitch: THREE.MathUtils.clamp(
      -Math.atan2(terrain.frontH - terrain.rearH, WALK_CAR_WHEELBASE),
      -0.6,
      0.6,
    ),
    targetRoll: THREE.MathUtils.clamp(
      Math.atan2(terrain.leftH - terrain.rightH, 0.9),
      -0.3,
      0.3,
    ),
  };
}

function walkCarCollidesAt(x, z, yaw, baseY) {
  const currentY = Number.isFinite(baseY) ? baseY : walkCarCurrentY();
  return !evaluateWalkCarPose(x, z, yaw, currentY, WALK_CAR_MAX_CLIMB + 0.06);
}

function walkCarFootprintOverlapsCircle(x, z, yaw, px, pz, radius) {
  const reach = WALK_CAR_RADIUS + radius;
  const reachSq = reach * reach;
  for (const center of walkCarFootprintOffsets(x, z, yaw)) {
    const dx = px - center.x;
    const dz = pz - center.z;
    if (dx * dx + dz * dz < reachSq) return true;
  }
  return false;
}

function walkCarBlocksPlayer(x, z, feetY) {
  if (!state.walkCarLoaded || state.walkCarError || !state.walkMode || state.walkCarOccupied) {
    return false;
  }
  const roof = walkCarCurrentY() + WALK_CAR_HEIGHT;
  if (feetY >= roof - 0.06) return false;
  return walkCarFootprintOverlapsCircle(
    state.walkCarX,
    state.walkCarZ,
    state.walkCarYaw,
    x,
    z,
    Math.max(0.01, WALK_PLAYER_RADIUS - WALK_COLLISION_SKIN),
  );
}

function walkCarSupportHeightAt(x, z, maxY) {
  if (!state.walkMode || !state.walkCarLoaded || state.walkCarError || state.walkCarOccupied) {
    return -Infinity;
  }
  const roof = walkCarCurrentY() + WALK_CAR_HEIGHT;
  if (maxY < roof - 1e-4) return -Infinity;
  const overlaps = walkCarFootprintOverlapsCircle(
    state.walkCarX,
    state.walkCarZ,
    state.walkCarYaw,
    x,
    z,
    Math.max(0.01, WALK_PLAYER_RADIUS - WALK_COLLISION_SKIN),
  );
  return overlaps ? roof : -Infinity;
}

function walkBlocksPlayerAt(x, z, feetY) {
  return walkCollidesAt(x, z, feetY) || walkCarBlocksPlayer(x, z, feetY);
}

function spawnWalkCar() {
  const forwardX = -Math.sin(state.walkYaw);
  const forwardZ = -Math.cos(state.walkYaw);
  const rightX = Math.cos(state.walkYaw);
  const rightZ = -Math.sin(state.walkYaw);
  const yaw = state.walkYaw;
  let spot = null;
  for (const [right, forward] of WALK_CAR_SPAWN_CANDIDATES) {
    const x = state.walkPlayerX + rightX * right + forwardX * forward;
    const z = state.walkPlayerZ + rightZ * right + forwardZ * forward;
    if (!walkCarCollidesAt(x, z, yaw)) {
      spot = { x, z };
      break;
    }
  }
  if (!spot) {
    spot = {
      x: state.walkPlayerX - rightX * 4.5,
      z: state.walkPlayerZ - rightZ * 4.5,
    };
  }
  state.walkCarX = spot.x;
  state.walkCarZ = spot.z;
  state.walkCarY = state.groundY;
  state.walkCarYaw = yaw;
  state.walkCarPitch = 0;
  state.walkCarRoll = 0;
  updateWalkCarTransform();
}

function resetWalkCarForWalkMode() {
  state.walkCarOccupied = false;
  state.walkCarSpeed = 0;
  state.walkCarSteer = 0;
  state.walkCarWheelSpin = 0;
  state.walkCarNear = false;
  spawnWalkCar();
  updateWalkCarUi();
}

function updateWalkCarTransform() {
  walkCarGroup.position.set(state.walkCarX, walkCarCurrentY(), state.walkCarZ);
  walkCarGroup.rotation.set(
    state.walkCarPitch || 0,
    state.walkCarYaw,
    state.walkCarRoll || 0,
    'YXZ',
  );
  walkCarGroup.visible = Boolean(
    state.walkMode && state.walkCarLoaded && !state.walkCarError,
  );
}

function updateWalkCarUi() {
  if (!dom.walkCarHint) return;
  let text = '';
  let visible = false;
  if (state.walkMode && state.walkCarLoaded && !state.walkCarError) {
    if (state.walkCarOccupied) {
      text = t('walkCarExit');
      visible = true;
      state.walkCarNear = false;
    } else {
      const distance = Math.hypot(
        state.walkPlayerX - state.walkCarX,
        state.walkPlayerZ - state.walkCarZ,
      );
      state.walkCarNear = distance <= WALK_CAR_ENTER_DISTANCE;
      if (state.walkCarNear) {
        text = t('walkCarEnter');
        visible = true;
      }
    }
  } else {
    state.walkCarNear = false;
  }
  const hidden = !visible;
  if (text !== walkCarHintText) {
    walkCarHintText = text;
    dom.walkCarHint.textContent = text;
  }
  if (hidden !== walkCarHintHidden) {
    walkCarHintHidden = hidden;
    dom.walkCarHint.hidden = hidden;
  }
}

function findWalkCarExitSpot() {
  const sin = Math.sin(state.walkCarYaw);
  const cos = Math.cos(state.walkCarYaw);
  const offsets = [
    [1.6, 0],
    [-1.6, 0],
    [0, -3.6],
    [0, 3.6],
  ];
  const maxY = walkCarCurrentY() + 1.3;
  for (const [localX, localZ] of offsets) {
    const x = state.walkCarX + cos * localX + sin * localZ;
    const z = state.walkCarZ - sin * localX + cos * localZ;
    if (Math.abs(x) > state.walkBounds || Math.abs(z) > state.walkBounds) continue;
    const feetY = walkSupportHeightAt(x, z, maxY);
    if (walkCollidesAt(x, z, feetY)) continue;
    return { x, z, feetY };
  }
  const fallbackX = state.walkCarX + cos * 1.8;
  const fallbackZ = state.walkCarZ - sin * 1.8;
  return {
    x: fallbackX,
    z: fallbackZ,
    feetY: walkStaticSurfaceHeightAt(fallbackX, fallbackZ, maxY),
  };
}

function toggleWalkCar() {
  if (!state.walkMode || !state.walkCarLoaded || state.walkCarError) return false;
  if (!state.walkCarOccupied) {
    const distance = Math.hypot(
      state.walkPlayerX - state.walkCarX,
      state.walkPlayerZ - state.walkCarZ,
    );
    if (distance > WALK_CAR_ENTER_DISTANCE) return false;
    state.walkCarOccupied = true;
    state.walkCarSpeed = 0;
    state.walkCarSteer = 0;
    state.walkCarWheelSpin = 0;
    state.walkKeys.clear();
    state.walkJumping = false;
    state.walkGrounded = true;
    state.walkVelocityY = 0;
    state.walkFeetY = state.groundY;
    state.walkYaw = state.walkCarYaw + Math.PI;
    state.walkPitch = 0;
    updateWalkCarTransform();
    updateWalkCharacterTransform();
    syncWalkViewUi();
    updateWalkCamera();
    updateWalkCarUi();
    return true;
  }

  const spot = findWalkCarExitSpot();
  state.walkCarOccupied = false;
  state.walkCarSpeed = 0;
  state.walkCarSteer = 0;
  state.walkKeys.clear();
  state.walkPlayerX = spot.x;
  state.walkPlayerZ = spot.z;
  state.walkFeetY = spot.feetY;
  state.walkVelocityY = 0;
  state.walkGrounded = true;
  state.walkJumping = false;
  state.walkFacing = state.walkCarYaw + Math.PI;
  updateWalkCarTransform();
  updateWalkCharacterTransform();
  syncWalkViewUi();
  updateWalkCamera();
  updateWalkCarUi();
  return true;
}

function updateWalkCar(dt) {
  if (!state.walkCarLoaded || state.walkCarError) {
    updateWalkCarTransform();
    return;
  }
  if (!state.walkCarOccupied) {
    state.walkCarSpeed = 0;
    state.walkCarSteer = 0;
  } else {
    const keys = state.walkKeys;
    const throttle = keys.has('KeyW') || keys.has('ArrowUp');
    const brake = keys.has('KeyS') || keys.has('ArrowDown');
    let speed = state.walkCarSpeed;
    if (throttle) {
      speed += (speed < 0 ? WALK_CAR_BRAKE : WALK_CAR_ACCEL) * dt;
    } else if (brake) {
      speed -= (speed > 0 ? WALK_CAR_BRAKE : WALK_CAR_REVERSE_ACCEL) * dt;
    } else if (speed !== 0) {
      const decel = (WALK_CAR_DRAG + Math.abs(speed) * 0.25) * dt;
      speed = speed > 0 ? Math.max(0, speed - decel) : Math.min(0, speed + decel);
    }
    speed = THREE.MathUtils.clamp(speed, -WALK_CAR_MAX_REVERSE, WALK_CAR_MAX_FORWARD);

    const steerInput = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)
      - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
    let steer = state.walkCarSteer;
    if (steerInput) {
      const target = steerInput * WALK_CAR_MAX_STEER / (1 + Math.abs(speed) * 0.045);
      const maxDelta = WALK_CAR_STEER_RATE * dt;
      steer += THREE.MathUtils.clamp(target - steer, -maxDelta, maxDelta);
    } else {
      const maxDelta = WALK_CAR_STEER_RETURN * dt;
      steer += THREE.MathUtils.clamp(-steer, -maxDelta, maxDelta);
    }

    let yaw = state.walkCarYaw;
    if (Math.abs(speed) > 0.001 && Math.abs(steer) > 0.001) {
      const deltaYaw = (speed / WALK_CAR_WHEELBASE) * Math.tan(steer) * dt;
      yaw += deltaYaw;
      state.walkYaw += deltaYaw;
    }

    let x = state.walkCarX;
    let z = state.walkCarZ;
    const currentY = walkCarCurrentY();
    const move = speed * dt;
    const maxClimb = WALK_CAR_MAX_CLIMB + Math.abs(move) * 1.2;
    let pose = null;
    if (move !== 0) {
      const dx = Math.sin(yaw) * move;
      const dz = Math.cos(yaw) * move;
      pose = evaluateWalkCarPose(x + dx, z + dz, yaw, currentY, maxClimb);
      if (!pose && dx !== 0) {
        pose = evaluateWalkCarPose(x + dx, z, yaw, currentY, maxClimb);
        if (pose) speed *= 0.6;
      }
      if (!pose && dz !== 0) {
        pose = evaluateWalkCarPose(x, z + dz, yaw, currentY, maxClimb);
        if (pose) speed *= 0.6;
      }
      if (!pose) speed = 0;
    } else {
      pose = evaluateWalkCarPose(x, z, yaw, currentY, WALK_CAR_MAX_CLIMB);
    }
    if (pose) {
      x = pose.x;
      z = pose.z;
      const blendY = Math.min(1, dt * 20);
      state.walkCarY = currentY + (pose.targetY - currentY) * blendY;
      const blendRot = Math.min(1, dt * 12);
      const pitch = state.walkCarPitch || 0;
      const roll = state.walkCarRoll || 0;
      state.walkCarPitch = pitch + (pose.targetPitch - pitch) * blendRot;
      state.walkCarRoll = roll + (pose.targetRoll - roll) * blendRot;
    }

    state.walkCarX = x;
    state.walkCarZ = z;
    state.walkCarYaw = yaw;
    state.walkCarSpeed = speed;
    state.walkCarSteer = steer;
    state.walkCarWheelSpin += (speed * dt) / WALK_CAR_WHEEL_RADIUS;
  }
  applyWalkCarWheelPose();
  updateWalkCarTransform();
}

function applyWalkCarWheelPose() {
  if (!walkCarModel) return;
  const spin = state.walkCarWheelSpin;
  const steer = state.walkCarSteer;
  for (const wheel of walkCarWheels) {
    wheel.node.rotation.set(
      wheel.sideSign * spin,
      wheel.baseY + (wheel.front ? steer : 0),
      0,
      'YXZ',
    );
  }
  if (walkCarSteeringWheel) {
    walkCarSteeringWheel.node.quaternion.copy(walkCarSteeringWheel.baseQuaternion);
    const turn = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 0, 1),
      -steer * WALK_CAR_STEER_WHEEL_RATIO,
    );
    walkCarSteeringWheel.node.quaternion.multiply(turn);
  }
}

const walkCarCameraTarget = new THREE.Vector3();
const walkCarCameraOffset = new THREE.Vector3();
const walkCarCameraDirection = new THREE.Vector3();
const walkCarCameraEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const walkCarCameraQuaternion = new THREE.Quaternion();

function updateWalkCarCamera() {
  if (!state.walkMode) return;
  const carY = walkCarCurrentY();
  const carPitch = state.walkCarPitch || 0;
  const carRoll = state.walkCarRoll || 0;
  if (!state.walkThirdPerson) {
    walkCarCameraEuler.set(carPitch, state.walkCarYaw, carRoll, 'YXZ');
    walkCarCameraQuaternion.setFromEuler(walkCarCameraEuler);
    camera.position.copy(WALK_CAR_DRIVER_CAMERA)
      .applyQuaternion(walkCarCameraQuaternion)
      .add(new THREE.Vector3(state.walkCarX, carY, state.walkCarZ));
    camera.rotation.set(
      state.walkPitch - carPitch,
      state.walkYaw,
      carRoll,
      'YXZ',
    );
    return;
  }
  walkCarCameraTarget.set(
    state.walkCarX,
    carY + WALK_CAR_CHASE_TARGET_HEIGHT,
    state.walkCarZ,
  );
  const elevation = THREE.MathUtils.clamp(
    WALK_CAR_CHASE_ELEVATION - state.walkPitch,
    -0.3,
    1.15,
  );
  const cosElevation = Math.cos(elevation);
  const sinElevation = Math.sin(elevation);
  const yaw = state.walkYaw;
  walkCarCameraOffset.set(
    Math.sin(yaw) * cosElevation,
    sinElevation,
    Math.cos(yaw) * cosElevation,
  ).multiplyScalar(WALK_CAR_CHASE_DISTANCE);
  const distance = walkCarCameraOffset.length();
  walkCarCameraDirection.copy(walkCarCameraOffset).normalize();
  const clearance = walkCameraClearance(
    walkCarCameraTarget,
    walkCarCameraDirection,
    distance,
  );
  camera.position.copy(walkCarCameraTarget).addScaledVector(
    walkCarCameraDirection,
    clearance,
  );
  const minimumY = state.groundY + 0.4;
  if (camera.position.y < minimumY) camera.position.y = minimumY;
  camera.lookAt(walkCarCameraTarget);
}
