import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  prepareTriangleSet,
  detectDuplicateGroups,
  detectIntersections,
} from '../../src/core/clash-detection.js';

function boxTriangles(cx, cy, cz, sx, sy, sz, rotY = 0) {
  const hx = sx / 2; const hy = sy / 2; const hz = sz / 2;
  const local = [
    [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
    [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
  ];
  const c = Math.cos(rotY); const s = Math.sin(rotY);
  const corners = local.map(([x, y, z]) => [
    x * c + z * s + cx,
    y + cy,
    -x * s + z * c + cz,
  ]);
  const faces = [
    [0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4],
    [2, 3, 7, 6], [0, 3, 7, 4], [1, 2, 6, 5],
  ];
  const out = [];
  for (const face of faces) {
    const [a, b, c2, d] = face.map((index) => corners[index]);
    out.push(...a, ...b, ...c2, ...a, ...c2, ...d);
  }
  return Float64Array.from(out);
}

function setsOf(...triangleArrays) {
  return triangleArrays.map((triangles) => prepareTriangleSet(triangles));
}

test('prepareTriangleSet drops degenerate triangles and computes bounds', () => {
  const box = boxTriangles(1, 2, 3, 2, 4, 6);
  const degenerate = Float64Array.from([0, 0, 0, 1, 0, 0, 2, 0, 0]);
  const combined = new Float64Array(box.length + degenerate.length);
  combined.set(box, 0);
  combined.set(degenerate, box.length);
  const set = prepareTriangleSet(combined);
  assert.equal(set.count, 12);
  assert.deepEqual(set.min.map((v) => Math.round(v * 1000) / 1000), [0, 0, 0]);
  assert.deepEqual(set.max.map((v) => Math.round(v * 1000) / 1000), [2, 4, 6]);
});

test('detectDuplicateGroups finds identical copies and groups them', () => {
  const sets = setsOf(
    boxTriangles(0, 0, 0, 1, 2, 0.5),
    boxTriangles(0, 0, 0, 1, 2, 0.5),
    boxTriangles(5, 0, 0, 1, 2, 0.5),
    boxTriangles(0, 0, 0, 1, 2, 0.5),
  );
  const groups = detectDuplicateGroups(sets);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0], [0, 1, 3]);
});

test('detectDuplicateGroups respects tolerance and 180-degree rotation', () => {
  const base = boxTriangles(10, 4, -3, 0.14, 2.4, 0.14);
  const shifted = boxTriangles(10.0005, 4, -3, 0.14, 2.4, 0.14);
  const far = boxTriangles(10.003, 4, -3, 0.14, 2.4, 0.14);
  const rotated = boxTriangles(10, 4, -3, 0.14, 2.4, 0.14, Math.PI);
  assert.deepEqual(detectDuplicateGroups(setsOf(base, shifted), { tolerance: 0.001 }), [[0, 1]]);
  assert.deepEqual(detectDuplicateGroups(setsOf(base, shifted), { tolerance: 0.0002 }), []);
  assert.deepEqual(detectDuplicateGroups(setsOf(base, far), { tolerance: 0.001 }), []);
  assert.deepEqual(detectDuplicateGroups(setsOf(base, rotated), { tolerance: 0.001 }), [[0, 1]]);
});

test('detectIntersections reports crossing boxes with depth and segments', () => {
  const sets = setsOf(
    boxTriangles(0, 0, 0, 2, 0.2, 0.2),
    boxTriangles(0, 0, 0, 0.3, 2, 0.5),
    boxTriangles(8, 8, 8, 1, 1, 1),
  );
  const pairs = detectIntersections(sets);
  assert.equal(pairs.length, 1);
  const [pair] = pairs;
  assert.equal(pair.a, 0);
  assert.equal(pair.b, 1);
  assert.ok(pair.depth > 0.1 && pair.depth < 0.2, `depth ${pair.depth}`);
  assert.ok(pair.segments.length >= 6);
  assert.ok(pair.point);
  assert.ok(Math.abs(pair.point[0]) < 0.05);
  assert.ok(Math.abs(pair.point[1]) < 0.05);
  assert.ok(Math.abs(pair.point[2]) < 0.05);
});

test('touching faces and edges do not count as intersections', () => {
  const faceTouch = setsOf(
    boxTriangles(0, 0, 0, 2, 0.2, 0.2),
    boxTriangles(2, 0, 0, 2, 0.2, 0.2),
  );
  assert.deepEqual(detectIntersections(faceTouch), []);
  const edgeTouch = setsOf(
    boxTriangles(0, 0, 0, 1, 1, 1),
    boxTriangles(1, 1, 0, 1, 1, 1),
  );
  assert.deepEqual(detectIntersections(edgeTouch), []);
});

test('intersection tolerance filters shallow penetrations', () => {
  // B's bottom sinks 1.5 mm into A's top face.
  const sets = setsOf(
    boxTriangles(0, 0, 0, 2, 1, 1),
    boxTriangles(0, 0.9985, 0, 0.4, 1, 0.4),
  );
  const withTolerance = detectIntersections(sets, { tolerance: 0.001 });
  assert.equal(withTolerance.length, 1);
  assert.ok(Math.abs(withTolerance[0].depth - 0.0015) < 0.0003, `depth ${withTolerance[0].depth}`);
  assert.deepEqual(detectIntersections(sets, { tolerance: 0.002 }), []);
  assert.equal(detectIntersections(sets, { tolerance: 0 }).length, 1);
});

test('fully contained elements are found through inside vertices', () => {
  const sets = setsOf(
    boxTriangles(0, 0, 0, 2, 2, 2),
    boxTriangles(0.2, 0, 0, 0.2, 0.2, 0.2),
  );
  const pairs = detectIntersections(sets, { tolerance: 0.001 });
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].segments.length, 0);
  assert.ok(pairs[0].depth > 0.3);
  assert.ok(pairs[0].point);
  assert.deepEqual(detectIntersections(sets, { tolerance: 0.9 }), []);
});

test('aligned partial overlap keeps a positive depth', () => {
  const sets = setsOf(
    boxTriangles(0, 0, 0, 2, 1, 1),
    boxTriangles(1, 0, 0, 2, 1, 1),
  );
  const pairs = detectIntersections(sets, { tolerance: 0.001 });
  assert.equal(pairs.length, 1);
  assert.ok(pairs[0].depth > 0.3, `depth ${pairs[0].depth}`);
  assert.ok(pairs[0].segments.length > 0);
});

test('excluded pair keys are skipped', () => {
  const sets = setsOf(
    boxTriangles(0, 0, 0, 2, 0.2, 0.2),
    boxTriangles(0, 0, 0, 0.3, 2, 0.5),
  );
  const exclude = new Set([0 * 2 + 1]);
  assert.deepEqual(detectIntersections(sets, { exclude }), []);
  assert.equal(detectIntersections(sets, { ignore: (a, b) => a === 0 && b === 1 }).length, 0);
  assert.equal(detectIntersections(sets, { ignore: () => false }).length, 1);
});
