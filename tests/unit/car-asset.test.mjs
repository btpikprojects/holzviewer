import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const assetUrl = new URL('../../assets/vehicles/executive-sedan.glb', import.meta.url);
const readmeUrl = new URL('../../assets/vehicles/README.md', import.meta.url);
const licenseUrl = new URL('../../assets/vehicles/LICENSE.txt', import.meta.url);

function readGlbJson(url) {
  const buffer = readFileSync(url);
  assert.equal(buffer.toString('ascii', 0, 4), 'glTF');
  const jsonLength = buffer.readUInt32LE(12);
  return JSON.parse(buffer.toString('utf8', 20, 20 + jsonLength));
}

test('Executive Sedan GLB has the four rolling wheels, steering wheel and CC BY metadata', () => {
  assert.ok(existsSync(assetUrl), 'executive-sedan.glb must exist');
  const buffer = readFileSync(assetUrl);
  assert.equal(buffer.length, 3810216, 'asset should be the unmodified 3,810,216-byte download');

  const json = readGlbJson(assetUrl);
  const copyright = String(json.asset?.copyright || '');
  assert.match(copyright, /Executive Sedan/);
  assert.match(copyright, /vinish\.dev/);
  assert.match(copyright, /CC BY 4\.0/);

  const nodes = new Map(json.nodes.map((node) => [node.name, node]));
  for (const name of ['Body', 'Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR', 'Steering_Wheel']) {
    assert.ok(nodes.has(name), `missing node ${name}`);
  }
  for (const [name, zSign, xSign] of [
    ['Wheel_FL', 1, 1],
    ['Wheel_FR', 1, -1],
    ['Wheel_RL', -1, 1],
    ['Wheel_RR', -1, -1],
  ]) {
    const translation = nodes.get(name).translation;
    assert.ok(translation, `${name} translation`);
    assert.ok(translation[2] * zSign > 1, `${name} front/rear placement`);
    assert.ok(translation[0] * xSign > 0.7 && translation[0] * xSign < 0.9, `${name} track position`);
    assert.ok(Math.abs(translation[1] - 0.345) < 0.01, `${name} wheel radius height`);
  }
  const steering = nodes.get('Steering_Wheel').translation;
  assert.ok(steering[0] > 0.3 && steering[0] < 0.45, 'driver side +X steering wheel');
});

test('car docs include the required CC BY 4.0 credit', () => {
  assert.ok(existsSync(readmeUrl), 'assets/vehicles/README.md must exist');
  assert.ok(existsSync(licenseUrl), 'assets/vehicles/LICENSE.txt must exist');
  const credit = '"Executive Sedan" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0';
  for (const url of [readmeUrl, licenseUrl]) {
    const text = readFileSync(url, 'utf8');
    assert.ok(text.includes(credit), `${url.pathname} should contain the credit line`);
  }
});
