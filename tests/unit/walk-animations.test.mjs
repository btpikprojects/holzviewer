import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

const animations = JSON.parse(readFileSync(
  new URL('../../assets/characters/mixamo-animations.json', import.meta.url),
  'utf8',
));

function readGlbJson(relativePath) {
  const buffer = readFileSync(new URL(relativePath, import.meta.url));
  const jsonLength = buffer.readUInt32LE(12);
  return JSON.parse(buffer.toString('utf8', 20, 20 + jsonLength));
}

function buildTargetSkeleton() {
  const json = readGlbJson('../../assets/characters/business-man.glb');
  const objects = json.nodes.map((node) => {
    const object = new THREE.Object3D();
    object.name = node.name || '';
    if (node.translation) object.position.fromArray(node.translation);
    if (node.rotation) object.quaternion.fromArray(node.rotation);
    if (node.scale) object.scale.fromArray(node.scale);
    return object;
  });
  for (const [index, node] of json.nodes.entries()) {
    for (const child of node.children || []) objects[index].add(objects[child]);
  }
  const roots = (json.scenes?.[json.scene ?? 0]?.nodes || []).map((index) => objects[index]);
  for (const root of roots) root.updateMatrixWorld(true);
  const byName = new Map();
  for (const [index, node] of json.nodes.entries()) {
    if (!byName.has(node.name)) byName.set(node.name, objects[index]);
  }
  return { roots, byName };
}

function sampleTrack(track, time) {
  const size = track.type === 'quaternion' ? 4 : 3;
  const times = track.times;
  const values = track.values;
  const count = times.length;
  if (time <= times[0]) return values.slice(0, size);
  if (time >= times[count - 1]) return values.slice((count - 1) * size, count * size);
  let low = 0;
  let high = count - 1;
  while (low + 1 < high) {
    const middle = (low + high) >> 1;
    if (times[middle] <= time) low = middle;
    else high = middle;
  }
  const alpha = (time - times[low]) / Math.max(times[high] - times[low], 1e-9);
  const a = values.slice(low * size, (low + 1) * size);
  const b = values.slice(high * size, (high + 1) * size);
  if (track.type === 'quaternion') {
    const qa = new THREE.Quaternion().fromArray(a);
    const qb = new THREE.Quaternion().fromArray(b);
    qa.slerp(qb, alpha);
    return qa.toArray();
  }
  return a.map((value, index) => value + (b[index] - value) * alpha);
}

function poseTarget(clip, time) {
  const skeleton = buildTargetSkeleton();
  for (const track of clip.tracks) {
    const boneName = track.name.split('.')[0];
    const bone = skeleton.byName.get(boneName);
    if (!bone) continue;
    const value = sampleTrack(track, time);
    if (track.name.endsWith('.quaternion')) bone.quaternion.fromArray(value).normalize();
    else if (track.name.endsWith('.position')) bone.position.fromArray(value);
  }
  for (const root of skeleton.roots) root.updateMatrixWorld(true);
  return skeleton;
}

function worldPosition(skeleton, boneName) {
  return new THREE.Vector3().setFromMatrixPosition(skeleton.byName.get(boneName).matrixWorld);
}

test('Mixamo walk clips are present, loop cleanly and keep hands on anatomical sides', () => {
  assert.equal(animations.source, 'mixamo');
  assert.deepEqual(Object.keys(animations.clips), ['Idle', 'Walk', 'Run']);
  assert.ok(animations.clips.Idle.duration > 5);
  assert.ok(animations.clips.Walk.duration > 0.9);
  assert.ok(animations.clips.Run.duration < 0.8);

  for (const [name, clip] of Object.entries(animations.clips)) {
    assert.equal(clip.tracks.length, 23, `${name} should animate 22 bones + Hips position`);
    for (const track of clip.tracks) {
      assert.ok(track.times.length >= 2, `${name} ${track.name} keyframes`);
      assert.ok(
        track.times.every((time, index) => index === 0 || time >= track.times[index - 1]),
        `${name} ${track.name} sorted times`,
      );
      const size = track.type === 'quaternion' ? 4 : 3;
      assert.equal(track.values.length, track.times.length * size, `${name} ${track.name} values`);
      if (track.type === 'quaternion') {
        for (let i = 0; i < track.values.length; i += 4) {
          const length = Math.hypot(
            track.values[i], track.values[i + 1], track.values[i + 2], track.values[i + 3],
          );
          assert.ok(Math.abs(length - 1) < 1e-3, `${name} ${track.name} quaternion length`);
        }
        const first = track.values.slice(0, 4);
        const last = track.values.slice(track.values.length - 4);
        const dot = Math.min(1, Math.abs(
          first.reduce((sum, value, index) => sum + value * last[index], 0),
        ));
        const angleDegrees = (2 * Math.acos(dot) * 180) / Math.PI;
        assert.ok(angleDegrees < 1.5, `${name} ${track.name} loop seam ${angleDegrees}`);
      }
    }
  }

  const walk = animations.clips.Walk;
  for (const fraction of [0, 0.25, 0.5, 0.75]) {
    const skeleton = poseTarget(walk, fraction * walk.duration);
    const leftHand = worldPosition(skeleton, 'LeftHand');
    const rightHand = worldPosition(skeleton, 'RightHand');
    // A mismatched source skeleton orientation mirrors the arm axes across the torso,
    // which twists the shoulders and swaps the hands to the opposite sides.
    assert.ok(leftHand.x > 0, `Left hand must stay on the left side at ${fraction}`);
    assert.ok(rightHand.x < 0, `Right hand must stay on the right side at ${fraction}`);
  }
});
