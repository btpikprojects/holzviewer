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
    // GLTFLoader sanitizes node names (dropping the colon in mixamorig:Hips).
    object.name = THREE.PropertyBinding.sanitizeNodeName(node.name || '');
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
    const name = objects[index].name;
    if (!byName.has(name)) byName.set(name, objects[index]);
  }
  return { json, roots, byName };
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

test('Mixamo character model exposes the full 65-joint Mixamo rig with fingers', () => {
  const { json } = buildTargetSkeleton();
  assert.equal(json.skins.length, 1);
  const jointNames = json.skins[0].joints.map((index) => json.nodes[index].name);
  assert.equal(jointNames.length, 65);
  assert.ok(jointNames.includes('mixamorig:Hips'));
  assert.ok(jointNames.includes('mixamorig:Head'));
  for (const side of ['Left', 'Right']) {
    for (const finger of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
      for (let joint = 1; joint <= 4; joint += 1) {
        assert.ok(
          jointNames.includes(`mixamorig:${side}Hand${finger}${joint}`),
          `missing ${side} ${finger} joint ${joint}`,
        );
      }
    }
  }
  const skinnedMeshes = json.nodes.filter((node) => node.skin !== undefined && node.mesh !== undefined);
  assert.ok(skinnedMeshes.length >= 5, 'character should have skinned mesh parts');
});

test('Mixamo clips match requested sources, loop cleanly and keep hands on anatomical sides', () => {
  assert.equal(animations.source, 'mixamo');
  assert.deepEqual(Object.keys(animations.clips), ['Idle', 'Walk', 'Run', 'Jump']);
  assert.equal(animations.clipSources.Idle.prompt, 'Breathing Idle');
  assert.equal(animations.clipSources.Walk.prompt, 'Swagger Walk');
  assert.equal(animations.clipSources.Walk.description, 'Walking With A Swagger');
  assert.equal(animations.clipSources.Jump.prompt, 'Forward Jump');
  assert.equal(animations.clipSources.Run.prompt, 'Run Forward');

  const { Idle, Walk, Run, Jump } = animations.clips;
  assert.ok(Math.abs(Idle.duration - 9.933333) < 0.01);
  assert.ok(Math.abs(Walk.duration - 2.8) < 0.01);
  assert.ok(Math.abs(Run.duration - 0.6) < 0.01);
  assert.ok(Math.abs(Jump.duration - 2.433333) < 0.01);

  const loopClips = new Set(['Idle', 'Walk', 'Run']);
  for (const [name, clip] of Object.entries(animations.clips)) {
    assert.equal(clip.tracks.length, 53, `${name} should animate 52 bones + Hips position`);
    const hipsPosition = clip.tracks.find((track) => track.name === 'mixamorigHips.position');
    assert.ok(hipsPosition, `${name} Hips position track`);
    for (const track of clip.tracks) {
      const isQuaternion = track.name.endsWith('.quaternion');
      assert.ok(isQuaternion || track.name === 'mixamorigHips.position', `${name} ${track.name} type`);
      assert.equal(track.type, isQuaternion ? 'quaternion' : 'vector');
      assert.ok(track.times.length >= 2, `${name} ${track.name} keyframes`);
      assert.ok(
        track.times.every((time, index) => index === 0 || time >= track.times[index - 1]),
        `${name} ${track.name} sorted times`,
      );
      const size = isQuaternion ? 4 : 3;
      assert.equal(track.values.length, track.times.length * size, `${name} ${track.name} values`);
      assert.ok(track.values.every(Number.isFinite), `${name} ${track.name} finite values`);
      if (isQuaternion) {
        for (let i = 0; i < track.values.length; i += 4) {
          const length = Math.hypot(
            track.values[i], track.values[i + 1], track.values[i + 2], track.values[i + 3],
          );
          assert.ok(Math.abs(length - 1) < 1e-3, `${name} ${track.name} quaternion length`);
        }
        if (loopClips.has(name)) {
          const first = track.values.slice(0, 4);
          const last = track.values.slice(track.values.length - 4);
          const dot = Math.min(1, Math.abs(
            first.reduce((sum, value, index) => sum + value * last[index], 0),
          ));
          const angleDegrees = (2 * Math.acos(dot) * 180) / Math.PI;
          assert.ok(angleDegrees < 0.5, `${name} ${track.name} loop seam ${angleDegrees}`);
        }
      }
    }
  }

  // Walk root motion must be stripped so the Hips stay near the player origin.
  const walkHips = Walk.tracks.find((track) => track.name === 'mixamorigHips.position');
  for (let i = 0; i < walkHips.values.length; i += 3) {
    assert.ok(Math.abs(walkHips.values[i]) < 20, 'Walk lateral sway stays bounded');
    assert.ok(Math.abs(walkHips.values[i + 1]) < 20, 'Walk forward root motion is stripped');
  }

  for (const name of ['Idle', 'Walk', 'Run', 'Jump']) {
    const clip = animations.clips[name];
    for (const fraction of [0, 0.25, 0.5, 0.75]) {
      const skeleton = poseTarget(clip, fraction * clip.duration);
      const leftHand = worldPosition(skeleton, 'mixamorigLeftHand');
      const rightHand = worldPosition(skeleton, 'mixamorigRightHand');
      // Real Mixamo clips on Joe's matching rig must keep arms on their own sides.
      assert.ok(leftHand.x > 0, `${name} left hand must stay on the left side at ${fraction}`);
      assert.ok(rightHand.x < 0, `${name} right hand must stay on the right side at ${fraction}`);
      assert.ok(Number.isFinite(leftHand.y) && Number.isFinite(rightHand.y));
    }
  }
});
