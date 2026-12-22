// Pure triangle-mesh duplicate and intersection detection used by the clash audit.
// No DOM or three.js dependencies: inputs are world-space triangles in metres.
// detectIntersections accepts optional exclude keys and an ignore(a, b) predicate.

const AREA2_EPS = 1e-16;
const PLANE_EPS = 1e-9;
const SEGMENT_EPS = 1e-6;
const AABB_EPS = 1e-7;
const INSIDE_EPS = 1e-9;

export const DUPLICATE_TOLERANCE = 0.001;
export const INTERSECTION_TOLERANCE = 0.001;

const RAY_DIRS = [
  normalize3(0.7361, 0.4823, 0.4767),
  normalize3(-0.2917, 0.8631, 0.4129),
];

function normalize3(x, y, z) {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

/**
 * Converts raw world-space triangles (9 floats per triangle) into a prepared
 * mesh with per-triangle AABBs, normalized normals and plane constants.
 * Degenerate triangles are dropped.
 */
export function prepareTriangleSet(source) {
  const input = source instanceof Float64Array
    ? source
    : (source instanceof Float32Array ? source : Float64Array.from(source || []));
  const maxCount = Math.floor(input.length / 9);
  const cleaned = new Float64Array(maxCount * 9);
  const normals = new Float64Array(maxCount * 3);
  const planes = new Float64Array(maxCount);
  let count = 0;

  for (let t = 0; t < maxCount; t++) {
    const o = t * 9;
    const ax = input[o]; const ay = input[o + 1]; const az = input[o + 2];
    const bx = input[o + 3]; const by = input[o + 4]; const bz = input[o + 5];
    const cx = input[o + 6]; const cy = input[o + 7]; const cz = input[o + 8];
    const e1x = bx - ax; const e1y = by - ay; const e1z = bz - az;
    const e2x = cx - ax; const e2y = cy - ay; const e2z = cz - az;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    const area2 = nx * nx + ny * ny + nz * nz;
    if (!(area2 > AREA2_EPS)) continue;
    const invLen = 1 / Math.sqrt(area2);
    const no = count * 3;
    normals[no] = nx * invLen;
    normals[no + 1] = ny * invLen;
    normals[no + 2] = nz * invLen;
    planes[count] = (nx * ax + ny * ay + nz * az) * invLen;
    const co = count * 9;
    cleaned[co] = ax; cleaned[co + 1] = ay; cleaned[co + 2] = az;
    cleaned[co + 3] = bx; cleaned[co + 4] = by; cleaned[co + 5] = bz;
    cleaned[co + 6] = cx; cleaned[co + 7] = cy; cleaned[co + 8] = cz;
    count++;
  }

  const triangles = cleaned.slice(0, count * 9);
  const triMin = new Float64Array(count * 3);
  const triMax = new Float64Array(count * 3);
  let minX = Infinity; let minY = Infinity; let minZ = Infinity;
  let maxX = -Infinity; let maxY = -Infinity; let maxZ = -Infinity;

  for (let i = 0; i < count; i++) {
    const o = i * 9;
    const x0 = triangles[o]; const y0 = triangles[o + 1]; const z0 = triangles[o + 2];
    const x1 = triangles[o + 3]; const y1 = triangles[o + 4]; const z1 = triangles[o + 5];
    const x2 = triangles[o + 6]; const y2 = triangles[o + 7]; const z2 = triangles[o + 8];
    const lx = Math.min(x0, x1, x2); const hx = Math.max(x0, x1, x2);
    const ly = Math.min(y0, y1, y2); const hy = Math.max(y0, y1, y2);
    const lz = Math.min(z0, z1, z2); const hz = Math.max(z0, z1, z2);
    const to = i * 3;
    triMin[to] = lx; triMin[to + 1] = ly; triMin[to + 2] = lz;
    triMax[to] = hx; triMax[to + 1] = hy; triMax[to + 2] = hz;
    if (lx < minX) minX = lx; if (ly < minY) minY = ly; if (lz < minZ) minZ = lz;
    if (hx > maxX) maxX = hx; if (hy > maxY) maxY = hy; if (hz > maxZ) maxZ = hz;
  }
  if (count === 0) {
    minX = minY = minZ = 0;
    maxX = maxY = maxZ = 0;
  }

  return {
    triangles,
    count,
    triMin,
    triMax,
    normals,
    planes,
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
  };
}

/* ---------- duplicates ---------- */

function pairsWithinTolerance(a, b, tolerance) {
  return Math.abs(a - b) <= tolerance + 1e-9;
}

function uniqueVerticesOf(set) {
  if (set._uniqueVertices) return set._uniqueVertices;
  const t = set.triangles;
  const count = t.length / 3;
  const points = new Array(count);
  for (let i = 0; i < count; i++) {
    points[i] = [t[i * 3], t[i * 3 + 1], t[i * 3 + 2]];
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const eps2 = 1e-10; // (0.01 mm)^2
  const kept = [];
  let ref = null;
  for (const v of points) {
    if (ref) {
      const dx = v[0] - ref[0]; const dy = v[1] - ref[1]; const dz = v[2] - ref[2];
      if (dx * dx + dy * dy + dz * dz <= eps2) continue;
    }
    kept.push(v);
    ref = v;
  }
  const flat = new Float64Array(kept.length * 3);
  for (let i = 0; i < kept.length; i++) {
    flat[i * 3] = kept[i][0];
    flat[i * 3 + 1] = kept[i][1];
    flat[i * 3 + 2] = kept[i][2];
  }
  set._uniqueVertices = flat;
  return flat;
}

function vertexSetsMatch(a, b, tolerance) {
  // `a` and `b` are flat unique vertex arrays (3 numbers per vertex).
  if (a.length !== b.length || a.length === 0) return a.length === b.length;
  const tol = Math.max(tolerance, 1e-6);
  const cells = new Map();
  const cellKey = (x, y, z) => `${x}|${y}|${z}`;
  const qx = (v) => Math.floor(v / tol);
  for (let i = 0; i < b.length; i += 3) {
    const key = cellKey(qx(b[i]), qx(b[i + 1]), qx(b[i + 2]));
    let bucket = cells.get(key);
    if (!bucket) { bucket = []; cells.set(key, bucket); }
    bucket.push(i);
  }
  const used = new Uint8Array(b.length / 3);
  for (let i = 0; i < a.length; i += 3) {
    const ax = a[i]; const ay = a[i + 1]; const az = a[i + 2];
    const cx = qx(ax); const cy = qx(ay); const cz = qx(az);
    let matched = false;
    for (let dx = -1; dx <= 1 && !matched; dx++) {
      for (let dy = -1; dy <= 1 && !matched; dy++) {
        for (let dz = -1; dz <= 1 && !matched; dz++) {
          const bucket = cells.get(cellKey(cx + dx, cy + dy, cz + dz));
          if (!bucket) continue;
          for (const bi of bucket) {
            if (used[bi / 3]) continue;
            if (pairsWithinTolerance(ax, b[bi], tolerance)
              && pairsWithinTolerance(ay, b[bi + 1], tolerance)
              && pairsWithinTolerance(az, b[bi + 2], tolerance)) {
              used[bi / 3] = 1;
              matched = true;
              break;
            }
          }
        }
      }
    }
    if (!matched) return false;
  }
  return true;
}

export function detectDuplicateGroups(sets, { tolerance = DUPLICATE_TOLERANCE } = {}) {
  const tol = Math.max(0, Number(tolerance) || 0);
  const n = sets.length;
  const order = [];
  for (let i = 0; i < n; i++) {
    if (sets[i] && sets[i].count > 0) order.push(i);
  }
  order.sort((a, b) => (
    sets[a].min[0] - sets[b].min[0]
    || sets[a].min[1] - sets[b].min[1]
    || sets[a].min[2] - sets[b].min[2]
  ));

  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (x) => {
    let root = x;
    while (parent[root] !== root) root = parent[root];
    let cur = x;
    while (parent[cur] !== cur) {
      const next = parent[cur];
      parent[cur] = root;
      cur = next;
    }
    return root;
  };
  const union = (a, b) => {
    const ra = find(a); const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let oi = 0; oi < order.length; oi++) {
    const i = order[oi];
    const A = sets[i];
    for (let oj = oi + 1; oj < order.length; oj++) {
      const j = order[oj];
      const B = sets[j];
      if (B.min[0] - A.min[0] > tol + 1e-9) break;
      if (Math.abs(A.min[1] - B.min[1]) > tol + 1e-9) continue;
      if (Math.abs(A.min[2] - B.min[2]) > tol + 1e-9) continue;
      if (!pairsWithinTolerance(A.max[0], B.max[0], tol)) continue;
      if (!pairsWithinTolerance(A.max[1], B.max[1], tol)) continue;
      if (!pairsWithinTolerance(A.max[2], B.max[2], tol)) continue;
      const aVerts = uniqueVerticesOf(A);
      const bVerts = uniqueVerticesOf(B);
      if (aVerts.length !== bVerts.length) continue;
      if (vertexSetsMatch(aVerts, bVerts, tol)) union(i, j);
    }
  }

  const grouped = new Map();
  for (let i = 0; i < n; i++) {
    if (!sets[i] || sets[i].count === 0) continue;
    const root = find(i);
    let group = grouped.get(root);
    if (!group) { group = []; grouped.set(root, group); }
    group.push(i);
  }
  return Array.from(grouped.values()).filter((group) => group.length > 1);
}

/* ---------- intersections ---------- */

function planeSection(triangles, offset, d0, d1, d2, out) {
  let count = 0;
  const x0 = triangles[offset]; const y0 = triangles[offset + 1]; const z0 = triangles[offset + 2];
  const x1 = triangles[offset + 3]; const y1 = triangles[offset + 4]; const z1 = triangles[offset + 5];
  const x2 = triangles[offset + 6]; const y2 = triangles[offset + 7]; const z2 = triangles[offset + 8];
  if (Math.abs(d0) <= PLANE_EPS) { out[count * 3] = x0; out[count * 3 + 1] = y0; out[count * 3 + 2] = z0; count++; }
  if (Math.abs(d1) <= PLANE_EPS) { out[count * 3] = x1; out[count * 3 + 1] = y1; out[count * 3 + 2] = z1; count++; }
  if (Math.abs(d2) <= PLANE_EPS) { out[count * 3] = x2; out[count * 3 + 1] = y2; out[count * 3 + 2] = z2; count++; }
  if ((d0 > PLANE_EPS && d1 < -PLANE_EPS) || (d0 < -PLANE_EPS && d1 > PLANE_EPS)) {
    const f = d0 / (d0 - d1);
    out[count * 3] = x0 + (x1 - x0) * f;
    out[count * 3 + 1] = y0 + (y1 - y0) * f;
    out[count * 3 + 2] = z0 + (z1 - z0) * f;
    count++;
  }
  if ((d1 > PLANE_EPS && d2 < -PLANE_EPS) || (d1 < -PLANE_EPS && d2 > PLANE_EPS)) {
    const f = d1 / (d1 - d2);
    out[count * 3] = x1 + (x2 - x1) * f;
    out[count * 3 + 1] = y1 + (y2 - y1) * f;
    out[count * 3 + 2] = z1 + (z2 - z1) * f;
    count++;
  }
  if ((d2 > PLANE_EPS && d0 < -PLANE_EPS) || (d2 < -PLANE_EPS && d0 > PLANE_EPS)) {
    const f = d2 / (d2 - d0);
    out[count * 3] = x2 + (x0 - x2) * f;
    out[count * 3 + 1] = y2 + (y0 - y2) * f;
    out[count * 3 + 2] = z2 + (z0 - z2) * f;
    count++;
  }
  return count;
}

const sectionA = new Float64Array(9);
const sectionB = new Float64Array(9);

function triangleCrossingSegment(A, ai, B, bi, out) {
  const at = A.triangles; const ao = ai * 9;
  const bt = B.triangles; const bo = bi * 9;
  const anx = A.normals[ai * 3]; const any = A.normals[ai * 3 + 1]; const anz = A.normals[ai * 3 + 2];
  const ad = A.planes[ai];
  const bnx = B.normals[bi * 3]; const bny = B.normals[bi * 3 + 1]; const bnz = B.normals[bi * 3 + 2];
  const bd = B.planes[bi];

  // signed distances of A's vertices to B's plane
  const da0 = bnx * at[ao] + bny * at[ao + 1] + bnz * at[ao + 2] - bd;
  const da1 = bnx * at[ao + 3] + bny * at[ao + 4] + bnz * at[ao + 5] - bd;
  const da2 = bnx * at[ao + 6] + bny * at[ao + 7] + bnz * at[ao + 8] - bd;
  if (da0 > PLANE_EPS && da1 > PLANE_EPS && da2 > PLANE_EPS) return false;
  if (da0 < -PLANE_EPS && da1 < -PLANE_EPS && da2 < -PLANE_EPS) return false;
  if (Math.abs(da0) <= PLANE_EPS && Math.abs(da1) <= PLANE_EPS && Math.abs(da2) <= PLANE_EPS) return false;

  // signed distances of B's vertices to A's plane
  const db0 = anx * bt[bo] + any * bt[bo + 1] + anz * bt[bo + 2] - ad;
  const db1 = anx * bt[bo + 3] + any * bt[bo + 4] + anz * bt[bo + 5] - ad;
  const db2 = anx * bt[bo + 6] + any * bt[bo + 7] + anz * bt[bo + 8] - ad;
  if (db0 > PLANE_EPS && db1 > PLANE_EPS && db2 > PLANE_EPS) return false;
  if (db0 < -PLANE_EPS && db1 < -PLANE_EPS && db2 < -PLANE_EPS) return false;
  if (Math.abs(db0) <= PLANE_EPS && Math.abs(db1) <= PLANE_EPS && Math.abs(db2) <= PLANE_EPS) return false;

  // line direction = nA x nB
  const dx = any * bnz - anz * bny;
  const dy = anz * bnx - anx * bnz;
  const dz = anx * bny - any * bnx;
  const dlen = Math.hypot(dx, dy, dz);
  if (dlen < 1e-10) return false;
  const ux = dx / dlen; const uy = dy / dlen; const uz = dz / dlen;

  const na = planeSection(at, ao, da0, da1, da2, sectionA);
  if (na < 2) return false;
  const nb = planeSection(bt, bo, db0, db1, db2, sectionB);
  if (nb < 2) return false;

  let aMinS = Infinity; let aMaxS = -Infinity;
  let aMinX = 0; let aMinY = 0; let aMinZ = 0; let aMaxX = 0; let aMaxY = 0; let aMaxZ = 0;
  for (let i = 0; i < na; i++) {
    const x = sectionA[i * 3]; const y = sectionA[i * 3 + 1]; const z = sectionA[i * 3 + 2];
    const s = x * ux + y * uy + z * uz;
    if (s < aMinS) { aMinS = s; aMinX = x; aMinY = y; aMinZ = z; }
    if (s > aMaxS) { aMaxS = s; aMaxX = x; aMaxY = y; aMaxZ = z; }
  }
  let bMinS = Infinity; let bMaxS = -Infinity;
  for (let i = 0; i < nb; i++) {
    const x = sectionB[i * 3]; const y = sectionB[i * 3 + 1]; const z = sectionB[i * 3 + 2];
    const s = x * ux + y * uy + z * uz;
    if (s < bMinS) bMinS = s;
    if (s > bMaxS) bMaxS = s;
  }
  const lo = Math.max(aMinS, bMinS);
  const hi = Math.min(aMaxS, bMaxS);
  if (hi - lo <= SEGMENT_EPS) return false;
  const span = aMaxS - aMinS;
  if (span <= 1e-12) return false;
  const t0 = (lo - aMinS) / span;
  const t1 = (hi - aMinS) / span;
  const sx = aMaxX - aMinX; const sy = aMaxY - aMinY; const sz = aMaxZ - aMinZ;
  const x0 = aMinX + sx * t0; const y0 = aMinY + sy * t0; const z0 = aMinZ + sz * t0;
  const x1 = aMinX + sx * t1; const y1 = aMinY + sy * t1; const z1 = aMinZ + sz * t1;
  if (Math.hypot(x1 - x0, y1 - y0, z1 - z0) <= SEGMENT_EPS) return false;
  out[0] = x0; out[1] = y0; out[2] = z0;
  out[3] = x1; out[4] = y1; out[5] = z1;
  return true;
}

const crossingOut = new Float64Array(6);

function rayTriangleParity(set, px, py, pz, dir) {
  const dx = dir[0]; const dy = dir[1]; const dz = dir[2];
  const T = set.triangles;
  let hits = 0;
  let ambiguous = false;
  for (let i = 0; i < set.count; i++) {
    const o = i * 9;
    const ax = T[o]; const ay = T[o + 1]; const az = T[o + 2];
    const e1x = T[o + 3] - ax; const e1y = T[o + 4] - ay; const e1z = T[o + 5] - az;
    const e2x = T[o + 6] - ax; const e2y = T[o + 7] - ay; const e2z = T[o + 8] - az;
    const pvx = dy * e2z - dz * e2y;
    const pvy = dz * e2x - dx * e2z;
    const pvz = dx * e2y - dy * e2x;
    const det = e1x * pvx + e1y * pvy + e1z * pvz;
    if (Math.abs(det) < 1e-14) continue;
    const inv = 1 / det;
    const tx = px - ax; const ty = py - ay; const tz = pz - az;
    const u = (tx * pvx + ty * pvy + tz * pvz) * inv;
    if (u < -INSIDE_EPS || u > 1 + INSIDE_EPS) continue;
    const qx = ty * e1z - tz * e1y;
    const qy = tz * e1x - tx * e1z;
    const qz = tx * e1y - ty * e1x;
    const v = (dx * qx + dy * qy + dz * qz) * inv;
    if (v < -INSIDE_EPS || u + v > 1 + INSIDE_EPS) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t <= 1e-9) continue;
    if (u < 1e-6 || v < 1e-6 || u + v > 1 - 1e-6) {
      ambiguous = true;
      continue;
    }
    hits++;
  }
  return { inside: hits % 2 === 1, ambiguous };
}

function pointInsideSet(set, px, py, pz) {
  const first = rayTriangleParity(set, px, py, pz, RAY_DIRS[0]);
  if (!first.ambiguous) return first.inside;
  const second = rayTriangleParity(set, px, py, pz, RAY_DIRS[1]);
  return second.inside;
}

function pointTriangleDistanceSq(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const abx = bx - ax; const aby = by - ay; const abz = bz - az;
  const acx = cx - ax; const acy = cy - ay; const acz = cz - az;
  const apx = px - ax; const apy = py - ay; const apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
  const bpx = px - bx; const bpy = py - by; const bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    const qx = ax + abx * v - px; const qy = ay + aby * v - py; const qz = az + abz * v - pz;
    return qx * qx + qy * qy + qz * qz;
  }
  const cpx = px - cx; const cpy = py - cy; const cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    const qx = ax + acx * w - px; const qy = ay + acy * w - py; const qz = az + acz * w - pz;
    return qx * qx + qy * qy + qz * qz;
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    const qx = bx + (cx - bx) * w - px; const qy = by + (cy - by) * w - py; const qz = bz + (cz - bz) * w - pz;
    return qx * qx + qy * qy + qz * qz;
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom; const w = vc * denom;
  const qx = ax + abx * v + acx * w - px;
  const qy = ay + aby * v + acy * w - py;
  const qz = az + abz * v + acz * w - pz;
  return qx * qx + qy * qy + qz * qz;
}

function distancePointToSet(set, px, py, pz) {
  const T = set.triangles;
  const triMin = set.triMin; const triMax = set.triMax;
  let best = Infinity;
  for (let i = 0; i < set.count; i++) {
    const to = i * 3;
    let dx = 0;
    if (px < triMin[to]) dx = triMin[to] - px;
    else if (px > triMax[to]) dx = px - triMax[to];
    let dy = 0;
    if (py < triMin[to + 1]) dy = triMin[to + 1] - py;
    else if (py > triMax[to + 1]) dy = py - triMax[to + 1];
    let dz = 0;
    if (pz < triMin[to + 2]) dz = triMin[to + 2] - pz;
    else if (pz > triMax[to + 2]) dz = pz - triMax[to + 2];
    if (dx * dx + dy * dy + dz * dz >= best) continue;
    const o = i * 9;
    const d2 = pointTriangleDistanceSq(
      px, py, pz,
      T[o], T[o + 1], T[o + 2],
      T[o + 3], T[o + 4], T[o + 5],
      T[o + 6], T[o + 7], T[o + 8],
    );
    if (d2 < best) best = d2;
  }
  return best === Infinity ? 0 : Math.sqrt(best);
}

function pointStrictlyInsideBox(set, x, y, z, margin) {
  return x > set.min[0] + margin && x < set.max[0] - margin
    && y > set.min[1] + margin && y < set.max[1] - margin
    && z > set.min[2] + margin && z < set.max[2] - margin;
}

function edgeInsideDepth(fromSet, intoSet) {
  // Samples boundary points of `fromSet` (vertices and inside-edge interval
  // midpoints) that lie inside `intoSet`; returns the largest distance from
  // such a sample to `intoSet`'s surface.
  let best = 0;
  const FT = fromSet.triangles;
  const IT = intoSet.triangles;
  const inMin = intoSet.min; const inMax = intoSet.max;

  for (let i = 0; i < fromSet.count; i++) {
    const fo = i * 9;
    for (let e = 0; e < 3; e++) {
      const p0 = fo + e * 3;
      const p1 = (e === 2) ? fo : fo + (e + 1) * 3;
      const px = FT[p0]; const py = FT[p0 + 1]; const pz = FT[p0 + 2];
      const qx = FT[p1]; const qy = FT[p1 + 1]; const qz = FT[p1 + 2];
      const exMinX = Math.min(px, qx); const exMaxX = Math.max(px, qx);
      const exMinY = Math.min(py, qy); const exMaxY = Math.max(py, qy);
      const exMinZ = Math.min(pz, qz); const exMaxZ = Math.max(pz, qz);
      if (exMaxX <= inMin[0] + AABB_EPS || exMinX >= inMax[0] - AABB_EPS
        || exMaxY <= inMin[1] + AABB_EPS || exMinY >= inMax[1] - AABB_EPS
        || exMaxZ <= inMin[2] + AABB_EPS || exMinZ >= inMax[2] - AABB_EPS) continue;

      const dirx = qx - px; const diry = qy - py; const dirz = qz - pz;
      const edgeLen = Math.hypot(dirx, diry, dirz);
      if (edgeLen < 1e-9) continue;
      const ts = [];
      for (let j = 0; j < intoSet.count; j++) {
        const tmin = intoSet.triMin; const tmax = intoSet.triMax;
        const jo = j * 3;
        if (exMaxX < tmin[jo] - AABB_EPS || exMinX > tmax[jo] + AABB_EPS
          || exMaxY < tmin[jo + 1] - AABB_EPS || exMinY > tmax[jo + 1] + AABB_EPS
          || exMaxZ < tmin[jo + 2] - AABB_EPS || exMinZ > tmax[jo + 2] + AABB_EPS) continue;
        const io = j * 9;
        const ax = IT[io]; const ay = IT[io + 1]; const az = IT[io + 2];
        const e1x = IT[io + 3] - ax; const e1y = IT[io + 4] - ay; const e1z = IT[io + 5] - az;
        const e2x = IT[io + 6] - ax; const e2y = IT[io + 7] - ay; const e2z = IT[io + 8] - az;
        const hx = diry * e2z - dirz * e2y;
        const hy = dirz * e2x - dirx * e2z;
        const hz = dirx * e2y - diry * e2x;
        const det = e1x * hx + e1y * hy + e1z * hz;
        if (Math.abs(det) < 1e-14) continue;
        const inv = 1 / det;
        const sx = px - ax; const sy = py - ay; const sz = pz - az;
        const u = (sx * hx + sy * hy + sz * hz) * inv;
        if (u < 0 || u > 1) continue;
        const cxp = sy * e1z - sz * e1y;
        const cyp = sz * e1x - sx * e1z;
        const czp = sx * e1y - sy * e1x;
        const v = (dirx * cxp + diry * cyp + dirz * czp) * inv;
        if (v < 0 || u + v > 1) continue;
        const t = (e2x * cxp + e2y * cyp + e2z * czp) * inv;
        if (t > 1e-7 && t < 1 - 1e-7) ts.push(t);
      }
      if (!ts.length) continue;
      ts.sort((a, b) => a - b);
      let prev = 0;
      const segments = [];
      for (const t of ts) {
        if (t - prev > 1e-7) segments.push([prev, t]);
        prev = t;
      }
      if (1 - prev > 1e-7) segments.push([prev, 1]);
      for (const [a, b] of segments) {
        const mid = (a + b) / 2;
        const mx = px + dirx * mid; const my = py + diry * mid; const mz = pz + dirz * mid;
        if (!pointInsideSet(intoSet, mx, my, mz)) continue;
        const d = distancePointToSet(intoSet, mx, my, mz);
        if (d > best) best = d;
      }
    }
  }

  // Vertices of fromSet strictly inside intoSet (also catches tiny pieces
  // whose edges never leave intoSet).
  for (let i = 0; i < fromSet.count; i++) {
    const fo = i * 9;
    for (let v = 0; v < 3; v++) {
      const px = FT[fo + v * 3]; const py = FT[fo + v * 3 + 1]; const pz = FT[fo + v * 3 + 2];
      if (!pointStrictlyInsideBox(intoSet, px, py, pz, 1e-6)) continue;
      if (!pointInsideSet(intoSet, px, py, pz)) continue;
      const d = distancePointToSet(intoSet, px, py, pz);
      if (d > best) best = d;
    }
  }

  // Shallow crossings can hide aligned partial overlaps where every boundary
  // sample of fromSet lies on intoSet's surface (same cross-section shifted
  // along an axis). Sample triangle centroids only when nothing deeper was
  // found yet so the common case stays fast.
  if (best < 0.002) {
    for (let i = 0; i < fromSet.count; i++) {
      const fo = i * 9;
      const px = (FT[fo] + FT[fo + 3] + FT[fo + 6]) / 3;
      const py = (FT[fo + 1] + FT[fo + 4] + FT[fo + 7]) / 3;
      const pz = (FT[fo + 2] + FT[fo + 5] + FT[fo + 8]) / 3;
      if (!pointStrictlyInsideBox(intoSet, px, py, pz, 1e-6)) continue;
      if (!pointInsideSet(intoSet, px, py, pz)) continue;
      const d = distancePointToSet(intoSet, px, py, pz);
      if (d > best) best = d;
    }
  }
  return best;
}

function pairSpreadSegment(segments) {
  // Returns [x,y,z] centroid of the segment endpoints, or null when empty.
  if (!segments.length) return null;
  let x = 0; let y = 0; let z = 0;
  for (let i = 0; i < segments.length; i += 6) {
    x += segments[i] + segments[i + 3];
    y += segments[i + 1] + segments[i + 4];
    z += segments[i + 2] + segments[i + 5];
  }
  const n = segments.length / 3;
  return [x / n, y / n, z / n];
}

function aabbContains(outer, inner, eps = 1e-6) {
  return inner.min[0] >= outer.min[0] - eps
    && inner.min[1] >= outer.min[1] - eps
    && inner.min[2] >= outer.min[2] - eps
    && inner.max[0] <= outer.max[0] + eps
    && inner.max[1] <= outer.max[1] + eps
    && inner.max[2] <= outer.max[2] + eps;
}

function findContainment(A, B, tol) {
  // No strict surface crossing: look for vertices of one element inside the
  // other (fully contained piece).
  const threshold = Math.max(tol, 1e-6);
  let best = 0;
  let point = null;
  for (const [from, into] of [[A, B], [B, A]]) {
    const FT = from.triangles;
    for (let i = 0; i < from.count; i++) {
      const fo = i * 9;
      for (let v = 0; v < 3; v++) {
        const px = FT[fo + v * 3]; const py = FT[fo + v * 3 + 1]; const pz = FT[fo + v * 3 + 2];
        if (!pointStrictlyInsideBox(into, px, py, pz, 1e-6)) continue;
        if (!pointInsideSet(into, px, py, pz)) continue;
        const d = distancePointToSet(into, px, py, pz);
        if (d > threshold && d > best) {
          best = d;
          point = [px, py, pz];
        }
      }
      if (point) break;
    }
  }
  return point ? { depth: best, point } : null;
}

function testElementPair(A, B, indexA, indexB, tol) {
  const segments = [];
  const aTriMin = A.triMin; const aTriMax = A.triMax;
  const bTriMin = B.triMin; const bTriMax = B.triMax;

  for (let i = 0; i < A.count; i++) {
    const io = i * 3;
    const aminX = aTriMin[io]; const aminY = aTriMin[io + 1]; const aminZ = aTriMin[io + 2];
    const amaxX = aTriMax[io]; const amaxY = aTriMax[io + 1]; const amaxZ = aTriMax[io + 2];
    for (let j = 0; j < B.count; j++) {
      const jo = j * 3;
      if (amaxX < bTriMin[jo] - AABB_EPS || aminX > bTriMax[jo] + AABB_EPS
        || amaxY < bTriMin[jo + 1] - AABB_EPS || aminY > bTriMax[jo + 1] + AABB_EPS
        || amaxZ < bTriMin[jo + 2] - AABB_EPS || aminZ > bTriMax[jo + 2] + AABB_EPS) continue;
      if (triangleCrossingSegment(A, i, B, j, crossingOut)) {
        for (let k = 0; k < 6; k++) segments.push(crossingOut[k]);
      }
    }
  }

  if (segments.length) {
    let depth = 0;
    const d1 = edgeInsideDepth(A, B);
    if (d1 > depth) depth = d1;
    const d2 = edgeInsideDepth(B, A);
    if (d2 > depth) depth = d2;
    if (tol > 0 && !(depth > tol)) return null;
    const flat = new Float32Array(segments.length);
    for (let i = 0; i < segments.length; i++) flat[i] = segments[i];
    return {
      a: indexA,
      b: indexB,
      depth,
      segments: flat,
      point: pairSpreadSegment(segments),
    };
  }

  // A fully contained element always has its bounding box inside the other.
  if (!aabbContains(A, B) && !aabbContains(B, A)) return null;
  const contained = findContainment(A, B, tol);
  if (!contained) return null;
  return {
    a: indexA,
    b: indexB,
    depth: contained.depth,
    segments: new Float32Array(0),
    point: contained.point,
  };
}

export function detectIntersections(sets, {
  tolerance = INTERSECTION_TOLERANCE,
  exclude = null,
  ignore = null,
} = {}) {
  const tol = Math.max(0, Number(tolerance) || 0);
  const n = sets.length;
  const order = [];
  for (let i = 0; i < n; i++) {
    if (sets[i] && sets[i].count > 0) order.push(i);
  }
  order.sort((a, b) => (
    sets[a].min[0] - sets[b].min[0]
    || sets[a].min[1] - sets[b].min[1]
    || sets[a].min[2] - sets[b].min[2]
  ));

  const results = [];
  const active = [];
  for (const i of order) {
    const A = sets[i];
    for (let k = active.length - 1; k >= 0; k--) {
      if (sets[active[k]].max[0] <= A.min[0] + AABB_EPS) {
        active.splice(k, 1);
      }
    }
    for (const j of active) {
      const B = sets[j];
      if (B.max[1] <= A.min[1] + AABB_EPS || A.max[1] <= B.min[1] + AABB_EPS) continue;
      if (B.max[2] <= A.min[2] + AABB_EPS || A.max[2] <= B.min[2] + AABB_EPS) continue;
      const lo = Math.min(i, j); const hi = Math.max(i, j);
      if (exclude && exclude.has(lo * n + hi)) continue;
      if (ignore && ignore(lo, hi)) continue;
      const pair = testElementPair(A, B, lo, hi, tol);
      if (pair) results.push(pair);
    }
    active.push(i);
  }
  return results;
}
