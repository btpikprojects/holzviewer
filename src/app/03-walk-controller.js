/* ---------- walk mode ---------- */

const WALK_PLAYER_RADIUS = 0.24;
const WALK_PLAYER_HEIGHT = 1.8;
const WALK_EYE_HEIGHT = 1.68;
const WALK_SUPPORT_RADIUS = WALK_PLAYER_RADIUS + 0.03;
const WALK_COLLISION_SKIN = 0.002;
const WALK_GRID_CELL_SIZE = 2;
const WALK_GRID_MAX_CELLS = 64;
const WALK_THIRD_PERSON_DISTANCE = 4.2;
const WALK_THIRD_PERSON_TARGET_HEIGHT = 1.35;
const WALK_GRAVITY = 20;
const WALK_JUMP_SPEED = 7;
const WALK_FLOOR_EPSILON = 0.08;
const WALK_STEP_UP = 0.32;
const WALK_CHARACTER_URL = 'assets/characters/business-man.glb';
const WALK_ANIMATIONS_URL = 'assets/characters/mixamo-animations.json';
const WALK_JUMP_CLIP_START = 0.8;
const WALK_JUMP_CLIP_END = 1.2;
const WALK_JUMP_AIRTIME = (2 * WALK_JUMP_SPEED) / WALK_GRAVITY;
const WALK_ANIMATION_TIME_SCALES = {
  idle: 1,
  walk: 2,
  run: 1.05,
  jump: (WALK_JUMP_CLIP_END - WALK_JUMP_CLIP_START) / WALK_JUMP_AIRTIME,
};
const WALK_CHARACTER_HEIGHT = 1.8;
// The rigged GLB faces +Z; the walk forward vector at yaw 0 is -Z.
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

function makeGrassGroundTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  let seed = 0x51a7e329;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const hash = (ix, iy) => {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const noise = (u, v, period) => {
    const fx = u * period;
    const fy = v * period;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const x0 = ((ix % period) + period) % period;
    const y0 = ((iy % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const a = hash(x0, y0);
    const b = hash(x1, y0);
    const c = hash(x0, y1);
    const d = hash(x1, y1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const image = context.createImageData(size, size);
  const data = image.data;
  const dark = [21, 37, 17];
  const light = [46, 64, 29];
  let cursor = 0;
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const broad = 0.48 * noise(u, v, 4)
        + 0.3 * noise(u, v, 11)
        + 0.22 * noise(u, v, 27);
      const fine = noise(u, v, 96);
      let t = 0.16 + broad * 0.46 + (fine - 0.5) * 0.26;
      t = Math.max(0, Math.min(1, t));
      data[cursor] = Math.round(dark[0] + (light[0] - dark[0]) * t);
      data[cursor + 1] = Math.round(dark[1] + (light[1] - dark[1]) * t);
      data[cursor + 2] = Math.round(dark[2] + (light[2] - dark[2]) * t);
      data[cursor + 3] = 255;
      cursor += 4;
    }
  }
  context.putImageData(image, 0, 0);

  const palette = [
    'rgb(30, 56, 22)',
    'rgb(38, 66, 25)',
    'rgb(46, 76, 29)',
    'rgb(54, 86, 33)',
    'rgb(62, 94, 37)',
    'rgb(72, 102, 42)',
    'rgb(82, 108, 47)',
    'rgb(92, 112, 52)',
    'rgb(100, 110, 58)',
  ];
  context.lineCap = 'round';
  const strokeBlade = (x, y, angle, length, width, color, alpha) => {
    const pad = length + 6;
    const dx = Math.cos(angle) * length;
    const dy = Math.sin(angle) * length;
    const bend = (random() - 0.5) * length * 0.35;
    for (const ox of [-size, 0, size]) {
      if (x + ox + pad < 0 || x + ox - pad > size) continue;
      for (const oy of [-size, 0, size]) {
        if (y + oy + pad < 0 || y + oy - pad > size) continue;
        const px = x + ox;
        const py = y + oy;
        context.strokeStyle = color;
        context.globalAlpha = alpha;
        context.lineWidth = width;
        context.beginPath();
        context.moveTo(px, py);
        context.quadraticCurveTo(
          px + dx * 0.5 - (dy / length) * bend,
          py + dy * 0.5 + (dx / length) * bend,
          px + dx,
          py + dy,
        );
        context.stroke();
      }
    }
  };
  const layer = (count, minLen, maxLen, minW, maxW, alpha) => {
    for (let i = 0; i < count; i += 1) {
      const x = random() * size;
      const y = random() * size;
      const angle = random() * Math.PI * 2;
      const length = minLen + random() * (maxLen - minLen);
      const width = minW + random() * (maxW - minW);
      const color = palette[Math.floor(random() * palette.length)];
      strokeBlade(x, y, angle, length, width, color, alpha);
    }
  };
  layer(1200, 12, 24, 1.4, 2.4, 0.5);
  layer(1600, 9, 19, 1, 1.9, 0.6);
  layer(1000, 6, 14, 0.8, 1.5, 0.66);
  context.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

const walkSidewalkGroundTexture = makeSidewalkTexture();
const walkGrassGroundTexture = makeGrassGroundTexture();

const walkGround = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshStandardMaterial({
    map: walkSidewalkGroundTexture,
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

function applyWalkGroundAppearance(groundSize) {
  const grass = state.walkGrass === true;
  const map = grass ? walkGrassGroundTexture : walkSidewalkGroundTexture;
  walkGround.material.map = map;
  walkGround.material.roughness = grass ? 0.96 : 0.94;
  walkGround.material.envMapIntensity = grass ? 0.22 : 0.35;
  walkGround.material.needsUpdate = true;
  const tile = groundSize / (grass ? 1.8 : 2.4);
  map.repeat.set(tile, tile);
}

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

let walkCollisionWorld = null;
const WALK_SUPPORT_OFFSETS = [
  [0, 0],
  [1, 0],
  [0.70710678, 0.70710678],
  [0, 1],
  [-0.70710678, 0.70710678],
  [-1, 0],
  [-0.70710678, -0.70710678],
  [0, -1],
  [0.70710678, -0.70710678],
];

function walkGridKey(ix, iz) {
  return (ix & 0xffff) * 65536 + (iz & 0xffff);
}

function addWalkTriangle(triangles, stats, kind, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const acx = cx - ax;
  const acy = cy - ay;
  const acz = cz - az;
  const nx = aby * acz - abz * acy;
  const ny = abz * acx - abx * acz;
  const nz = abx * acy - aby * acx;
  if (nx * nx + ny * ny + nz * nz < 1e-18) return;
  const minX = Math.min(ax, bx, cx);
  const maxX = Math.max(ax, bx, cx);
  const minY = Math.min(ay, by, cy);
  const maxY = Math.max(ay, by, cy);
  const minZ = Math.min(az, bz, cz);
  const maxZ = Math.max(az, bz, cz);
  triangles.push({
    ax, ay, az, bx, by, bz, cx, cy, cz,
    minX, maxX, minY, maxY, minZ, maxZ,
  });
  if (kind === 'model') stats.modelTriangles += 1;
  else stats.facadeTriangles += 1;
  const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ);
  if (span > stats.maxTriangleSpan) stats.maxTriangleSpan = span;
}

function walkClipPolygonPlane(poly, plane) {
  const count = poly.length / 3;
  if (!count) return poly;
  const nx = plane.normal.x;
  const ny = plane.normal.y;
  const nz = plane.normal.z;
  const constant = plane.constant;
  const out = [];
  let px = poly[(count - 1) * 3];
  let py = poly[(count - 1) * 3 + 1];
  let pz = poly[(count - 1) * 3 + 2];
  let pd = nx * px + ny * py + nz * pz + constant;
  let pin = pd >= -1e-6;
  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const cx = poly[i3];
    const cy = poly[i3 + 1];
    const cz = poly[i3 + 2];
    const cd = nx * cx + ny * cy + nz * cz + constant;
    const cin = cd >= -1e-6;
    if (cin) {
      if (!pin) {
        const t = pd / (pd - cd);
        out.push(px + (cx - px) * t, py + (cy - py) * t, pz + (cz - pz) * t);
      }
      out.push(cx, cy, cz);
    } else if (pin) {
      const t = pd / (pd - cd);
      out.push(px + (cx - px) * t, py + (cy - py) * t, pz + (cz - pz) * t);
    }
    px = cx;
    py = cy;
    pz = cz;
    pd = cd;
    pin = cin;
  }
  return out;
}

function walkClipPolygonY(poly, limit, sign) {
  const count = poly.length / 3;
  if (!count) return poly;
  const out = [];
  let px = poly[(count - 1) * 3];
  let py = poly[(count - 1) * 3 + 1];
  let pz = poly[(count - 1) * 3 + 2];
  let pd = (py - limit) * sign;
  let pin = pd >= -1e-6;
  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const cx = poly[i3];
    const cy = poly[i3 + 1];
    const cz = poly[i3 + 2];
    const cd = (cy - limit) * sign;
    const cin = cd >= -1e-6;
    if (cin) {
      if (!pin) {
        const t = pd / (pd - cd);
        out.push(px + (cx - px) * t, py + (cy - py) * t, pz + (cz - pz) * t);
      }
      out.push(cx, cy, cz);
    } else if (pin) {
      const t = pd / (pd - cd);
      out.push(px + (cx - px) * t, py + (cy - py) * t, pz + (cz - pz) * t);
    }
    px = cx;
    py = cy;
    pz = cz;
    pd = cd;
    pin = cin;
  }
  return out;
}

function addWalkPolygonTriangles(poly, triangles, stats, kind) {
  const count = poly.length / 3;
  if (count < 3) return;
  const ax = poly[0];
  const ay = poly[1];
  const az = poly[2];
  for (let i = 1; i < count - 1; i += 1) {
    const b = i * 3;
    const c = (i + 1) * 3;
    addWalkTriangle(
      triangles, stats, kind,
      ax, ay, az,
      poly[b], poly[b + 1], poly[b + 2],
      poly[c], poly[c + 1], poly[c + 2],
    );
  }
}

function addWalkMeshTriangles(mesh, kind, stats, triangles) {
  if (!mesh?.isMesh || !mesh.geometry?.attributes?.position) return;
  const geometry = mesh.geometry;
  const position = geometry.attributes.position;
  const count = position.count;
  if (!count) return;

  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const planes = [];
  for (const material of materials) {
    if (!Array.isArray(material?.clippingPlanes)) continue;
    for (const plane of material.clippingPlanes) {
      if (plane?.normal) planes.push(plane);
    }
  }

  mesh.updateWorldMatrix(true, false);
  const matrix = mesh.matrixWorld.elements;
  const world = new Float64Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const offset = i * 3;
    world[offset] = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12];
    world[offset + 1] = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13];
    world[offset + 2] = matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14];
  }

  const indices = geometry.index;
  const triangleCount = Math.floor((indices ? indices.count : count) / 3);
  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const ia = (indices ? indices.getX(triangle * 3) : triangle * 3) * 3;
    const ib = (indices ? indices.getX(triangle * 3 + 1) : triangle * 3 + 1) * 3;
    const ic = (indices ? indices.getX(triangle * 3 + 2) : triangle * 3 + 2) * 3;
    if (!planes.length) {
      addWalkTriangle(
        triangles, stats, kind,
        world[ia], world[ia + 1], world[ia + 2],
        world[ib], world[ib + 1], world[ib + 2],
        world[ic], world[ic + 1], world[ic + 2],
      );
      continue;
    }
    let poly = [
      world[ia], world[ia + 1], world[ia + 2],
      world[ib], world[ib + 1], world[ib + 2],
      world[ic], world[ic + 1], world[ic + 2],
    ];
    for (const plane of planes) {
      poly = walkClipPolygonPlane(poly, plane);
      if (poly.length < 9) break;
    }
    if (poly.length >= 9) addWalkPolygonTriangles(poly, triangles, stats, kind);
  }
}

function addWalkElementTriangles(element, triangles, stats) {
  const root = element?.object;
  if (!root || !root.visible || !isEffectivelyVisible(root)) return;
  const visit = (node) => {
    if (!node.visible) return;
    if (node.isMesh) addWalkMeshTriangles(node, 'model', stats, triangles);
    for (const child of node.children) visit(child);
  };
  visit(root);
}

function addWalkFacadeTriangles(triangles, stats) {
  for (const row of state.facadeRows || []) {
    if (!isFacadeRowVisible(row)) continue;
    for (const child of row.group?.children || []) {
      const sheet = child.userData?.facadeSheet;
      if (!sheet || child.userData?.facadeProxy) continue;
      if (!isFacadeSheetVisible(sheet)) continue;
      addWalkMeshTriangles(child, 'facade', stats, triangles);
    }
  }
}

function buildWalkCollisionGrid(triangles) {
  const grid = new Map();
  const large = [];
  const cell = WALK_GRID_CELL_SIZE;
  for (let index = 0; index < triangles.length; index += 1) {
    const tri = triangles[index];
    const ix0 = Math.floor(tri.minX / cell);
    const ix1 = Math.floor(tri.maxX / cell);
    const iz0 = Math.floor(tri.minZ / cell);
    const iz1 = Math.floor(tri.maxZ / cell);
    if ((ix1 - ix0 + 1) * (iz1 - iz0 + 1) > WALK_GRID_MAX_CELLS) {
      large.push(index);
      continue;
    }
    for (let ix = ix0; ix <= ix1; ix += 1) {
      for (let iz = iz0; iz <= iz1; iz += 1) {
        const key = walkGridKey(ix, iz);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(index);
      }
    }
  }
  return {
    triangles,
    grid,
    large,
    cell,
    stamps: new Uint32Array(triangles.length),
    queryId: 0,
  };
}

function buildWalkColliders() {
  const triangles = [];
  const stats = {
    modelTriangles: 0,
    facadeTriangles: 0,
    totalTriangles: 0,
    maxTriangleSpan: 0,
  };
  for (const element of state.elements || []) {
    addWalkElementTriangles(element, triangles, stats);
  }
  addWalkFacadeTriangles(triangles, stats);
  stats.totalTriangles = triangles.length;
  walkCollisionWorld = buildWalkCollisionGrid(triangles);
  if (typeof resetWalkGrassCover === 'function') resetWalkGrassCover();
  state.walkCollisionInfo = stats;
  state.walkColliderCount = triangles.length;
  return stats;
}

function walkQueryTriangles(world, minX, maxX, minZ, maxZ, visit) {
  if (!world || !world.triangles.length) return false;
  let queryId = world.queryId + 1;
  if (queryId > 0xfffffffe) {
    world.stamps.fill(0);
    queryId = 1;
  }
  world.queryId = queryId;
  const cell = world.cell;
  const ix0 = Math.floor(minX / cell);
  const ix1 = Math.floor(maxX / cell);
  const iz0 = Math.floor(minZ / cell);
  const iz1 = Math.floor(maxZ / cell);
  const triangles = world.triangles;
  const stamps = world.stamps;
  for (let ix = ix0; ix <= ix1; ix += 1) {
    for (let iz = iz0; iz <= iz1; iz += 1) {
      const bucket = world.grid.get(walkGridKey(ix, iz));
      if (!bucket) continue;
      for (let index = 0; index < bucket.length; index += 1) {
        const triangleIndex = bucket[index];
        if (stamps[triangleIndex] === queryId) continue;
        stamps[triangleIndex] = queryId;
        if (visit(triangles[triangleIndex])) return true;
      }
    }
  }
  for (let index = 0; index < world.large.length; index += 1) {
    const triangleIndex = world.large[index];
    if (stamps[triangleIndex] === queryId) continue;
    stamps[triangleIndex] = queryId;
    if (visit(triangles[triangleIndex])) return true;
  }
  return false;
}

function walkCircleSegment2D(ax, az, bx, bz, x, z, radiusSq) {
  const ex = bx - ax;
  const ez = bz - az;
  const lengthSq = ex * ex + ez * ez;
  let closestX = ax;
  let closestZ = az;
  if (lengthSq > 1e-18) {
    let t = ((x - ax) * ex + (z - az) * ez) / lengthSq;
    if (t > 1) t = 1;
    else if (t < 0) t = 0;
    closestX = ax + ex * t;
    closestZ = az + ez * t;
  }
  const dx = x - closestX;
  const dz = z - closestZ;
  return dx * dx + dz * dz < radiusSq;
}

function walkCircleTriangle2D(ax, az, bx, bz, cx, cz, x, z, radiusSq) {
  let dx = ax - x;
  let dz = az - z;
  if (dx * dx + dz * dz < radiusSq) return true;
  dx = bx - x;
  dz = bz - z;
  if (dx * dx + dz * dz < radiusSq) return true;
  dx = cx - x;
  dz = cz - z;
  if (dx * dx + dz * dz < radiusSq) return true;
  if (walkCircleSegment2D(ax, az, bx, bz, x, z, radiusSq)) return true;
  if (walkCircleSegment2D(bx, bz, cx, cz, x, z, radiusSq)) return true;
  if (walkCircleSegment2D(cx, cz, ax, az, x, z, radiusSq)) return true;
  const area2 = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  if (Math.abs(area2) < 1e-12) return false;
  const c1 = (bx - ax) * (z - az) - (bz - az) * (x - ax);
  const c2 = (cx - bx) * (z - bz) - (cz - bz) * (x - bx);
  const c3 = (ax - cx) * (z - cz) - (az - cz) * (x - cx);
  return (c1 > 0 && c2 > 0 && c3 > 0) || (c1 < 0 && c2 < 0 && c3 < 0);
}

function walkCircleConvexPolygon2D(poly, x, z, radiusSq) {
  const count = poly.length / 3;
  if (count < 3) return false;
  let area2 = 0;
  let allPos = true;
  let allNeg = true;
  let prevX = poly[(count - 1) * 3];
  let prevZ = poly[(count - 1) * 3 + 2];
  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const cx = poly[i3];
    const cz = poly[i3 + 2];
    const dx = cx - x;
    const dz = cz - z;
    if (dx * dx + dz * dz < radiusSq) return true;
    if (walkCircleSegment2D(prevX, prevZ, cx, cz, x, z, radiusSq)) return true;
    const ex = cx - prevX;
    const ez = cz - prevZ;
    const cross = ex * (z - prevZ) - ez * (x - prevX);
    if (cross > 1e-10) allNeg = false;
    else if (cross < -1e-10) allPos = false;
    area2 += prevX * cz - cx * prevZ;
    prevX = cx;
    prevZ = cz;
  }
  return (area2 > 1e-10 && allPos) || (area2 < -1e-10 && allNeg);
}

function walkCylinderTriangle(tri, x, z, y0, y1, radiusSq) {
  if (tri.maxY <= y0 + 1e-4 || tri.minY >= y1 - 1e-4) return false;
  if (tri.minY >= y0 && tri.maxY <= y1) {
    return walkCircleTriangle2D(
      tri.ax, tri.az, tri.bx, tri.bz, tri.cx, tri.cz, x, z, radiusSq,
    );
  }
  let poly = [
    tri.ax, tri.ay, tri.az,
    tri.bx, tri.by, tri.bz,
    tri.cx, tri.cy, tri.cz,
  ];
  poly = walkClipPolygonY(poly, y0, 1);
  if (poly.length < 9) return false;
  poly = walkClipPolygonY(poly, y1, -1);
  if (poly.length < 9) return false;
  return walkCircleConvexPolygon2D(poly, x, z, radiusSq);
}

function walkCylinderCollides(x, z, y0, y1, radius) {
  const world = walkCollisionWorld;
  if (!world || !world.triangles.length) return false;
  const radiusSq = radius * radius;
  return walkQueryTriangles(world, x - radius, x + radius, z - radius, z + radius, (tri) => {
    if (tri.maxY <= y0 + 1e-4 || tri.minY >= y1 - 1e-4) return false;
    if (tri.maxX < x - radius || tri.minX > x + radius) return false;
    if (tri.maxZ < z - radius || tri.minZ > z + radius) return false;
    return walkCylinderTriangle(tri, x, z, y0, y1, radiusSq);
  });
}

function walkCollidesAt(x, z, feetY) {
  const radius = Math.max(0.01, WALK_PLAYER_RADIUS - WALK_COLLISION_SKIN);
  return walkCylinderCollides(
    x,
    z,
    feetY + 1e-4,
    feetY + WALK_PLAYER_HEIGHT - 1e-4,
    radius,
  );
}

function walkRayDownY(x, z, maxY) {
  const world = walkCollisionWorld;
  if (!world || !world.triangles.length) return -Infinity;
  let best = -Infinity;
  const test = (tri) => {
    if (tri.minY > maxY + 1e-4) return;
    if (tri.maxX < x - 1e-5 || tri.minX > x + 1e-5) return;
    if (tri.maxZ < z - 1e-5 || tri.minZ > z + 1e-5) return;
    const ax = tri.ax;
    const az = tri.az;
    const bx = tri.bx;
    const bz = tri.bz;
    const cx = tri.cx;
    const cz = tri.cz;
    const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(det) < 1e-12) return;
    const px = x - ax;
    const pz = z - az;
    const u = (px * (cz - az) - (cx - ax) * pz) / det;
    const v = ((bx - ax) * pz - px * (bz - az)) / det;
    const w = 1 - u - v;
    if (u < -1e-5 || v < -1e-5 || w < -1e-5) return;
    const y = w * tri.ay + u * tri.by + v * tri.cy;
    if (y > maxY + 1e-4 || y <= best) return;
    best = y;
  };
  const cell = world.cell;
  const bucket = world.grid.get(
    walkGridKey(Math.floor(x / cell), Math.floor(z / cell)),
  );
  if (bucket) {
    for (let i = 0; i < bucket.length; i += 1) test(world.triangles[bucket[i]]);
  }
  for (let i = 0; i < world.large.length; i += 1) test(world.triangles[world.large[i]]);
  return best;
}

function walkSupportHeightAt(x, z, maxY) {
  let height = state.groundY;
  for (const [dx, dz] of WALK_SUPPORT_OFFSETS) {
    const y = walkRayDownY(
      x + dx * WALK_SUPPORT_RADIUS,
      z + dz * WALK_SUPPORT_RADIUS,
      maxY,
    );
    if (y > height) height = y;
  }
  const carSupport = walkCarSupportHeightAt(x, z, maxY);
  if (carSupport > height) height = carSupport;
  return height;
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

function walkStepUpHeight(x, z, feetY) {
  const limit = feetY + WALK_STEP_UP;
  const surface = walkSupportHeightAt(x, z, limit);
  if (surface <= feetY + 0.02 || surface > limit + 1e-3) return null;
  // Ignore climbable steps within one step height of the landing surface so
  // narrow stair treads do not block the raised cylinder as walls would.
  if (walkCollidesAt(x, z, surface + WALK_STEP_UP)) return null;
  return surface;
}

function walkCameraBlocked(x, y, z, radius) {
  if (y < state.groundY + 0.2) return false;
  return walkCylinderCollides(x, z, y - radius, y + radius, radius);
}

function walkCameraClearance(target, direction, maxDistance) {
  const steps = 12;
  for (let i = 1; i <= steps; i += 1) {
    const distance = (maxDistance * i) / steps;
    const x = target.x + direction.x * distance;
    const y = target.y + direction.y * distance;
    const z = target.z + direction.z * distance;
    if (walkCameraBlocked(x, y, z, 0.16)) {
      return Math.max(0.12, (maxDistance * (i - 1)) / steps - 0.08);
    }
  }
  return maxDistance;
}

function updateWalkCamera() {
  if (state.walkCarOccupied) {
    updateWalkCarCamera();
    return;
  }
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
    state.walkMode && state.walkThirdPerson && !state.walkCarOccupied && state.walkCharacterLoaded,
  );
}

function refreshWalkCharacterShadows() {
  refreshWalkCarShadows();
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

function createWalkIdleClip(walkClip) {
  if (!walkClip?.tracks?.length) return null;
  const clipDuration = 4;
  const keyCount = 17;
  const times = new Float32Array(keyCount);
  for (let i = 0; i < keyCount; i += 1) {
    times[i] = (clipDuration * i) / (keyCount - 1);
  }
  const tracks = [];
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const baseQ = new THREE.Quaternion();
  const deltaQ = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const osc = (time, period, phase = 0) => Math.sin((time / period) * Math.PI * 2 + phase);

  for (const track of walkClip.tracks) {
    const isQuaternion = track.name.endsWith('.quaternion');
    const isPosition = track.name.endsWith('.position');
    if (!isQuaternion && !isPosition) continue;
    const trackTimes = track.times;
    if (!trackTimes?.length) continue;
    const start = trackTimes[0];
    const middle = start + (trackTimes[trackTimes.length - 1] - start) * 0.5;
    const interpolant = track.createInterpolant();
    const a = Array.from(interpolant.evaluate(start));
    const b = Array.from(interpolant.evaluate(middle));
    const bone = track.name.split('.')[0];
    const valueSize = isQuaternion ? 4 : 3;
    const base = isQuaternion ? null : a.map((value, index) => (value + b[index]) * 0.5);
    if (isQuaternion) {
      qa.fromArray(a);
      qb.fromArray(b);
      if (qa.dot(qb) < 0) qb.set(-qb.x, -qb.y, -qb.z, -qb.w);
      baseQ.copy(qa).slerp(qb, 0.5).normalize();
    }
    const values = new Float32Array(keyCount * valueSize);
    for (let key = 0; key < keyCount; key += 1) {
      const time = times[key];
      if (isQuaternion) {
        const q = baseQ.clone();
        let ax = 0;
        let ay = 0;
        let az = 0;
        if (bone === 'Spine' || bone === 'Spine01' || bone === 'Spine02') {
          ax = 0.006 * osc(time, 2, bone === 'Spine' ? 0 : 0.35);
          az = 0.0025 * osc(time, 4, 0);
        } else if (bone === 'Head' || bone === 'neck') {
          ax = 0.008 * osc(time, 2, 0.8);
          az = 0.006 * osc(time, 4, 0.5);
        } else if (bone === 'LeftArm' || bone === 'RightArm') {
          ax = 0.005 * osc(time, 2, 1.2);
        } else if (bone === 'Hips') {
          ay = 0.004 * osc(time, 4, 0);
          az = 0.003 * osc(time, 4, 0.6);
        }
        if (ax || ay || az) {
          euler.set(ax, ay, az, 'XYZ');
          deltaQ.setFromEuler(euler);
          q.multiply(deltaQ);
        }
        q.normalize().toArray(values, key * 4);
      } else {
        let y = base[1];
        if (bone === 'Hips') {
          const amplitude = Math.max(0.01, Math.abs(base[1]) * 0.0035);
          y += amplitude * osc(time, 2, -Math.PI / 2);
        }
        values[key * 3] = base[0];
        values[key * 3 + 1] = y;
        values[key * 3 + 2] = base[2];
      }
    }
    tracks.push(isQuaternion
      ? new THREE.QuaternionKeyframeTrack(track.name, times, values)
      : new THREE.VectorKeyframeTrack(track.name, times, values));
  }
  return tracks.length ? new THREE.AnimationClip('Idle', clipDuration, tracks) : null;
}

function createWalkClipFromData(name, data) {
  if (!data?.tracks?.length) return null;
  const tracks = data.tracks.map((track) => (
    track.type === 'quaternion'
      ? new THREE.QuaternionKeyframeTrack(track.name, track.times, track.values)
      : new THREE.VectorKeyframeTrack(track.name, track.times, track.values)
  ));
  return new THREE.AnimationClip(name, data.duration, tracks);
}

function setWalkAnimation(name) {
  const nextName = name === 'walk' || name === 'run' || name === 'jump' ? name : 'idle';
  state.walkAnimation = nextName;
  if (!walkCharacterMixer) return;
  const next = walkCharacterActions[nextName] || walkCharacterActions.idle;
  if (!next || next === walkCharacterActiveAction) return;
  const previous = walkCharacterActiveAction;
  const timeScale = WALK_ANIMATION_TIME_SCALES[nextName] || 1;
  if (nextName === 'jump') {
    next.reset().setLoop(THREE.LoopOnce, 1).setEffectiveTimeScale(timeScale).setEffectiveWeight(1);
    next.clampWhenFinished = true;
    next.time = WALK_JUMP_CLIP_START;
  } else {
    next.reset().setLoop(THREE.LoopRepeat, Infinity).setEffectiveTimeScale(timeScale).setEffectiveWeight(1);
  }
  if (previous) {
    previous.paused = false;
    next.fadeIn(0.16).play();
    previous.fadeOut(0.16);
  } else {
    next.play();
  }
  walkCharacterActiveAction = next;
}

function ensureWalkCharacter() {
  if (walkCharacterLoadPromise) return walkCharacterLoadPromise;  const loader = new GLTFLoader();
  const animationDataPromise = fetch(WALK_ANIMATIONS_URL)
    .then((response) => (response.ok ? response.json() : null))
    .catch(() => null);
  walkCharacterLoadPromise = Promise.all([
    loader.loadAsync(WALK_CHARACTER_URL),
    animationDataPromise,
  ]).then(([gltf, animationData]) => {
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
    });
    walkCharacterGroup.add(model);
    walkCharacterModel = model;
    refreshWalkCharacterShadows();

    const mixer = new THREE.AnimationMixer(model);
    const clips = gltf.animations || [];
    const dataClips = animationData?.clips || {};
    const walkClip = createWalkClipFromData('Walk', dataClips.Walk)
      || findWalkAnimationClip(clips, ['Walk']);
    const runClip = createWalkClipFromData('Run', dataClips.Run)
      || findWalkAnimationClip(clips, ['Run']);
    const idleClip = createWalkClipFromData('Idle', dataClips.Idle)
      || findWalkAnimationClip(clips, ['Idle_Neutral', 'Idle'])
      || createWalkIdleClip(walkClip);
    const jumpClip = createWalkClipFromData('Jump', dataClips.Jump)
      || findWalkAnimationClip(clips, ['Jump']);
    const createAction = (clip) => (clip ? mixer.clipAction(clip) : null);
    walkCharacterActions.idle = createAction(idleClip);
    walkCharacterActions.walk = createAction(walkClip);
    walkCharacterActions.run = createAction(runClip);
    walkCharacterActions.jump = createAction(jumpClip);
    walkCharacterActions.walk = walkCharacterActions.walk || walkCharacterActions.idle;
    walkCharacterActions.run = walkCharacterActions.run
      || walkCharacterActions.walk
      || walkCharacterActions.idle;
    walkCharacterActions.jump = walkCharacterActions.jump || walkCharacterActions.idle;
    walkCharacterMixer = mixer;
    walkCharacterActiveAction = null;
    state.walkCharacterClipNames = [idleClip, walkClip, runClip, jumpClip]
      .filter(Boolean)
      .map((clip) => clip.name);
    state.walkCharacterClipDurations = {
      Idle: idleClip?.duration ?? 0,
      Walk: walkClip?.duration ?? 0,
      Run: runClip?.duration ?? 0,
      Jump: jumpClip?.duration ?? 0,
    };
    state.walkCharacterAnimationSource = dataClips.Idle ? 'mixamo' : 'native';
    state.walkCharacterLoaded = true;
    state.walkCharacterError = false;
    setWalkAnimation(state.walkMode ? state.walkAnimation : 'idle');
    updateWalkCharacterTransform();
    return model;
  }).catch((error) => {
    state.walkCharacterError = true;
    walkCharacterLoadPromise = null;
    console.warn('Walk character failed to load', error);
    return null;
  });
  return walkCharacterLoadPromise;
}

let walkAssetsPreloadStarted = false;

// Warm the walk assets while the app is idle so entering walk mode shows the
// character and the car immediately instead of after their download and parse.
function preloadWalkAssets() {
  if (walkAssetsPreloadStarted) return;
  walkAssetsPreloadStarted = true;
  ensureWalkCar();
  ensureWalkCharacter();
}

function scheduleWalkAssetsPreload() {
  // Debug pages are used by the automated tests; preloading there would make
  // every test page download the walk assets.
  if (new URLSearchParams(location.search).has('debug')) return;
  if (walkAssetsPreloadStarted) return;
  setTimeout(() => {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(() => preloadWalkAssets(), { timeout: 5000 });
    } else {
      preloadWalkAssets();
    }
  }, 2500);
}

function requestWalkJump() {
  if (!state.walkMode || state.walkCarOccupied || !state.walkGrounded) return false;
  state.walkGrounded = false;
  state.walkJumping = true;
  state.walkVelocityY = WALK_JUMP_SPEED;
  setWalkAnimation('jump');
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
  if (dom.btnWalkGrass) {
    const grass = state.walkGrass === true;
    dom.btnWalkGrass.textContent = t(grass ? 'walkGrassOn' : 'walkGrassOff');
    dom.btnWalkGrass.title = t('walkGrassToggle');
    dom.btnWalkGrass.setAttribute('aria-label', t('walkGrassToggle'));
    dom.btnWalkGrass.setAttribute('aria-pressed', String(grass));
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

function toggleWalkGrass(force) {
  const next = typeof force === 'boolean' ? force : state.walkGrass !== true;
  if (state.walkGrass === next) return;
  state.walkGrass = next;
  syncWalkViewUi();
  if (!state.walkMode) return;
  applyWalkGroundAppearance(walkGround.scale.x);
  if (state.walkGrass) enterWalkGrass();
  else exitWalkGrass();
}

function updateWalk(delta) {
  const dt = Math.min(Math.max(delta, 0), 0.05);

  if (state.walkCarOccupied) {
    updateWalkCar(dt);
    updateWalkCarUi();
    updateWalkCamera();
    updateWalkCharacterTransform();
    if (walkCharacterMixer) walkCharacterMixer.update(dt);
    return;
  }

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
      if (!walkBlocksPlayerAt(targetX, state.walkPlayerZ, state.walkFeetY)) {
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
            (value) => !walkBlocksPlayerAt(value, state.walkPlayerZ, state.walkFeetY),
          );
        }
      }
    }
    const targetZ = THREE.MathUtils.clamp(state.walkPlayerZ + moveZ * step, -limit, limit);
    if (targetZ !== state.walkPlayerZ) {
      if (!walkBlocksPlayerAt(state.walkPlayerX, targetZ, state.walkFeetY)) {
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
            (value) => !walkBlocksPlayerAt(state.walkPlayerX, value, state.walkFeetY),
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
    const support = walkSupportHeightAt(
      state.walkPlayerX,
      state.walkPlayerZ,
      feetY + WALK_FLOOR_EPSILON,
    );
    if (support >= feetY - WALK_FLOOR_EPSILON) {
      feetY = support;
      velocityY = 0;
    } else {
      state.walkGrounded = false;
      velocityY = 0;
    }
  }

  if (!state.walkGrounded) {
    velocityY -= WALK_GRAVITY * dt;
    if (velocityY > 0) {
      const nextY = feetY + velocityY * dt;
      const blockedUpward = (y) => walkCollidesAt(state.walkPlayerX, state.walkPlayerZ, y)
        || walkCarBlocksPlayer(state.walkPlayerX, state.walkPlayerZ, y);
      if (blockedUpward(nextY)) {
        let free = feetY;
        let blocked = nextY;
        for (let step = 0; step < 6; step += 1) {
          const middle = (free + blocked) * 0.5;
          if (blockedUpward(middle)) blocked = middle;
          else free = middle;
        }
        feetY = free;
        velocityY = 0;
      } else {
        feetY = nextY;
      }
    } else {
      const nextY = feetY + velocityY * dt;
      const surface = walkSupportHeightAt(
        state.walkPlayerX,
        state.walkPlayerZ,
        feetY + WALK_FLOOR_EPSILON,
      );
      if (nextY <= surface) {
        feetY = surface;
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
  if (state.walkGrounded) state.walkJumping = false;

  updateWalkCar(dt);
  updateWalkCarUi();
  updateWalkCamera();
  updateWalkCharacterTransform();
  const jumping = !state.walkGrounded && state.walkJumping;
  setWalkAnimation(jumping ? 'jump' : (moving ? (state.walkRun ? 'run' : 'walk') : 'idle'));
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
  if (state.sidewalkMode) exitSidewalkMode();
  if (typeof clearSidewalkSelection === 'function') clearSidewalkSelection();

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
  state.walkJumping = false;
  state.walkThirdPerson = false;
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
  if (gridHelper) gridHelper.visible = false;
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
  applyWalkGroundAppearance(groundSize);
  if (typeof updateSidewalkWalkModeLift === 'function') updateSidewalkWalkModeLift();
  state.walkBounds = Math.max(groundSize * 0.5 - 2, 5);

  state.walkCarOccupied = false;
  ensureWalkCar();
  resetWalkCarForWalkMode();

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
  updateWalkCarUi();
  updateWalkCamera();
  if (state.walkGrass) enterWalkGrass();
  else exitWalkGrass();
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
  state.walkJumping = false;
  state.walkThirdPerson = false;
  state.walkCarOccupied = false;
  state.walkCarSpeed = 0;
  state.walkCarSteer = 0;
  state.walkCarWheelSpin = 0;
  state.walkCarNear = false;
  updateWalkCarTransform();
  updateWalkCarUi();
  walkCollisionWorld = null;
  if (typeof resetWalkGrassCover === 'function') resetWalkGrassCover();
  state.walkCollisionInfo = null;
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
  if (typeof updateSidewalkWalkModeLift === 'function') updateSidewalkWalkModeLift();
  exitWalkGrass();
  setWalkAnimation('idle');

  document.body.classList.remove('walk-mode');
  syncWalkViewUi();
  dom.walkHud.setAttribute('aria-hidden', 'true');
  dom.walkLockHint.hidden = true;
  dom.canvas.style.cursor = '';
  syncToolbar();
}
