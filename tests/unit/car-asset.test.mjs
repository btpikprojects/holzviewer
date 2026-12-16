import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const assetUrl = new URL('../../assets/vehicles/porsche-taycan-gts.glb', import.meta.url);
const readmeUrl = new URL('../../assets/vehicles/README.md', import.meta.url);
const licenseUrl = new URL('../../assets/vehicles/LICENSE.txt', import.meta.url);
const CREDIT = 'Porsche Taycan GTS 2022 (3ds Max scene, Corona.max); source archive 4782896.63b1da93103a2; preview watermark DESIGN BY DENNGUYEN (3DSMAX | DENNGUYEN); license not verified; converted MAX->FBX via AnyConv, adapted for HolzViewer (welded quad topology, rebuilt PBR materials, 6 maps applied, wheel/steering nodes, metre scale)';

function readGlb(url) {
  const buffer = readFileSync(url);
  assert.equal(buffer.toString('ascii', 0, 4), 'glTF');
  const jsonLength = buffer.readUInt32LE(12);
  const json = JSON.parse(buffer.toString('utf8', 20, 20 + jsonLength));
  const binStart = 20 + jsonLength + 8;
  return { buffer, json, bin: buffer.subarray(binStart) };
}

function imageBytes(json, bin, imageIndex) {
  const image = json.images[imageIndex];
  assert.equal(typeof image.bufferView, 'number', `image ${imageIndex} is embedded`);
  const view = json.bufferViews[image.bufferView];
  const start = view.byteOffset ?? 0;
  return bin.subarray(start, start + view.byteLength);
}

function textureImage(json, textureInfo) {
  assert.ok(textureInfo, 'texture reference exists');
  const texture = json.textures[textureInfo.index];
  assert.ok(texture, 'texture exists');
  return texture.source;
}

function pngInfo(bytes) {
  assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'PNG signature');
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    colorType: bytes[25],
  };
}

function readFloatAccessor(json, bin, index) {
  const accessor = json.accessors[index];
  const view = json.bufferViews[accessor.bufferView];
  const components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[accessor.type];
  assert.equal(accessor.componentType, 5126, 'expected float accessor');
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const stride = view.byteStride ?? components * 4;
  const rows = [];
  for (let i = 0; i < accessor.count; i += 1) {
    const row = [];
    for (let c = 0; c < components; c += 1) row.push(bin.readFloatLE(start + i * stride + c * 4));
    rows.push(row);
  }
  return rows;
}

function readIndexAccessor(json, bin, index) {
  const accessor = json.accessors[index];
  const view = json.bufferViews[accessor.bufferView];
  assert.equal(accessor.type, 'SCALAR');
  const sizes = { 5121: 1, 5123: 2, 5125: 4 };
  const size = sizes[accessor.componentType];
  assert.ok(size, 'index component type');
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const stride = view.byteStride ?? size;
  const read = { 5121: (offset) => bin.readUInt8(offset), 5123: (offset) => bin.readUInt16LE(offset), 5125: (offset) => bin.readUInt32LE(offset) }[accessor.componentType];
  const out = new Array(accessor.count);
  for (let i = 0; i < accessor.count; i += 1) out[i] = read(start + i * stride);
  return out;
}

function primitiveNormalAlignment(json, bin, meshName, materialName) {
  const mesh = json.meshes.find((item) => item.name === meshName);
  const materialIndex = json.materials.findIndex((item) => item.name === materialName);
  const primitive = mesh.primitives.find((item) => item.material === materialIndex);
  assert.ok(primitive, `primitive ${meshName}/${materialName} exists`);
  const positions = readFloatAccessor(json, bin, primitive.attributes.POSITION);
  const normals = readFloatAccessor(json, bin, primitive.attributes.NORMAL);
  const indices = readIndexAccessor(json, bin, primitive.indices);
  let corners = 0;
  let negative = 0;
  let badUnit = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = positions[indices[t]];
    const b = positions[indices[t + 1]];
    const c = positions[indices[t + 2]];
    const ux = b[0] - a[0]; const uy = b[1] - a[1]; const uz = b[2] - a[2];
    const vx = c[0] - a[0]; const vy = c[1] - a[1]; const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy; let ny = uz * vx - ux * vz; let nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-12) continue;
    nx /= length; ny /= length; nz /= length;
    for (const vertexIndex of [indices[t], indices[t + 1], indices[t + 2]]) {
      const n = normals[vertexIndex];
      const nLength = Math.hypot(n[0], n[1], n[2]);
      if (Math.abs(nLength - 1) > 1e-3) badUnit += 1;
      if (n[0] * nx + n[1] * ny + n[2] * nz < 0) negative += 1;
      corners += 1;
    }
  }
  return { corners, negative, badUnit };
}

test('Porsche Taycan GTS 2022 GLB has welded-model materials, textures, wheels, steering wheel and provenance metadata', () => {
  assert.ok(existsSync(assetUrl), 'porsche-taycan-gts.glb must exist');
  const { buffer, json, bin } = readGlb(assetUrl);
  assert.equal(buffer.length, 20479308, 'asset should be the adapted 20,479,308-byte GLB');

  assert.deepEqual(json.extensionsRequired ?? [], [], 'model must load without an external decoder');
  assert.ok(!(json.extensionsUsed || []).includes('EXT_meshopt_compression'));
  assert.ok(!(json.extensionsUsed || []).includes('KHR_draco_mesh_compression'));
  assert.equal(json.images?.length ?? 0, 6, 'six source maps are embedded in the GLB');
  assert.equal(json.textures?.length ?? 0, 6, 'six textures are referenced');
  for (const [index, image] of json.images.entries()) {
    assert.equal(image.uri, undefined, `image ${index} must be embedded, not external`);
    assert.match(image.mimeType || '', /^image\/(png|jpeg)$/);
    assert.ok(imageBytes(json, bin, index).length > 100, `image ${index} has data`);
  }

  const copyright = String(json.asset?.copyright || '');
  assert.match(copyright, /Porsche Taycan GTS 2022/);
  assert.match(copyright, /DENNGUYEN/);
  assert.match(copyright, /not verified/i);
  assert.match(copyright, /adapted/i);
  assert.match(copyright, /4782896\.63b1da93103a2/);
  assert.match(String(json.asset?.extras?.license || ''), /unknown|unverified|not verified/i);
  assert.match(String(json.asset?.extras?.source || ''), /4782896\.63b1da93103a2/);
  assert.match(String(json.asset?.extras?.author || ''), /DENNGUYEN/);
  assert.match(String(json.asset?.extras?.adaptation || ''), /welded/i);
  assert.match(String(json.asset?.extras?.adaptation || ''), /normal maps/i);

  const materialNames = json.materials.map((material) => material.name).sort();
  assert.deepEqual(materialNames, [
    'Body_Paint_Grey',
    'Brake_Caliper',
    'Brake_Disc_Brushed',
    'Chrome_Badge',
    'Crest_Logo',
    'Glass_Clear',
    'Glass_Rear_Mask',
    'Headlight_Lens',
    'Interior_Dark',
    'License_Plate',
    'Rim_Metal',
    'Taillight_Red',
    'Tire_Rubber',
    'Trim_Black',
  ]);

  const paint = json.materials.find((material) => material.name === 'Body_Paint_Grey');
  assert.ok(paint, 'body paint material exists');
  const [r, g, b, a] = paint.pbrMetallicRoughness.baseColorFactor;
  assert.equal(a, 1);
  assert.ok(r > 0.06 && r < 0.3, 'medium-dark grey paint base value');
  assert.ok(Math.max(r, g, b) - Math.min(r, g, b) < 0.03, 'paint must be neutral grey');
  assert.ok(paint.pbrMetallicRoughness.metallicFactor > 0.4, 'metallic grey finish');
  assert.ok(paint.pbrMetallicRoughness.roughnessFactor > 0.2);
  assert.ok((paint.extensions?.KHR_materials_clearcoat?.clearcoatFactor ?? 0) > 0.3, 'clearcoat paint');

  const glass = json.materials.find((material) => material.name === 'Glass_Clear');
  assert.equal(glass.alphaMode, 'BLEND');
  assert.ok(glass.pbrMetallicRoughness.baseColorFactor[3] < 0.3, 'windshield/side glass is translucent');
  assert.equal(glass.pbrMetallicRoughness.baseColorTexture, undefined);

  const rearGlass = json.materials.find((material) => material.name === 'Glass_Rear_Mask');
  assert.equal(rearGlass.alphaMode, 'BLEND');
  const rearImageIndex = textureImage(json, rearGlass.pbrMetallicRoughness.baseColorTexture);
  const rearBytes = imageBytes(json, bin, rearImageIndex);
  const rearPng = pngInfo(rearBytes);
  assert.equal(rearPng.colorType, 6, 'rear glass texture carries RGBA alpha');
  assert.equal(rearPng.width, 2000);
  assert.equal(rearPng.height, 2000);

  const plateMat = json.materials.find((material) => material.name === 'License_Plate');
  const crestMat = json.materials.find((material) => material.name === 'Crest_Logo');
  const discMat = json.materials.find((material) => material.name === 'Brake_Disc_Brushed');
  const plateImage = textureImage(json, plateMat.pbrMetallicRoughness.baseColorTexture);
  const crestImage = textureImage(json, crestMat.pbrMetallicRoughness.baseColorTexture);
  const discImage = textureImage(json, discMat.pbrMetallicRoughness.baseColorTexture);
  for (const [index, expected] of [[plateImage, [284, 65]], [crestImage, [900, 400]], [discImage, [700, 700]]]) {
    const bytes = imageBytes(json, bin, index);
    assert.equal(bytes[0], 0xff, 'source photo map stays JPEG');
    assert.equal(bytes[1], 0xd8);
    // JPEG SOF0/SOF2 dimensions
    let offset = 2;
    let dims = null;
    while (offset < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1];
      const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
      if (marker === 0xc0 || marker === 0xc2) {
        dims = [bytes.readUInt16BE(offset + 7), bytes.readUInt16BE(offset + 5)];
        break;
      }
      offset += 2 + length;
    }
    assert.deepEqual(dims, expected, `JPEG map ${index} dimensions`);
  }

  const tire = json.materials.find((material) => material.name === 'Tire_Rubber');
  const headlight = json.materials.find((material) => material.name === 'Headlight_Lens');
  const tireNormalImage = textureImage(json, tire.normalTexture);
  const headlightNormalImage = textureImage(json, headlight.normalTexture);
  assert.ok(tire.normalTexture && headlight.normalTexture, 'bump maps export as normal maps');
  assert.deepEqual(pngInfo(imageBytes(json, bin, tireNormalImage)), { width: 400, height: 400, colorType: 2 });
  assert.deepEqual(pngInfo(imageBytes(json, bin, headlightNormalImage)), { width: 44, height: 44, colorType: 2 });
  assert.equal(new Set([
    rearImageIndex,
    plateImage,
    crestImage,
    discImage,
    tireNormalImage,
    headlightNormalImage,
  ]).size, 6, 'every material map uses its own embedded image');

  const taillight = json.materials.find((material) => material.name === 'Taillight_Red');
  assert.ok(taillight.emissiveFactor, 'rear lights have a subtle emission');
  assert.ok(taillight.emissiveFactor[0] > taillight.emissiveFactor[1]);

  assert.equal(json.meshes.length, 6, 'body, steering wheel and four wheels');
  assert.equal(json.meshes.find((mesh) => mesh.name === 'Mesh_BODY').primitives.length, 12);
  assert.equal(json.meshes.find((mesh) => mesh.name === 'Mesh_STEER').primitives.length, 1);
  for (const name of ['Mesh_FL', 'Mesh_FR', 'Mesh_RL', 'Mesh_RR']) {
    assert.equal(json.meshes.find((mesh) => mesh.name === name).primitives.length, 3);
  }
  let triangles = 0;
  for (const mesh of json.meshes) {
    for (const primitive of mesh.primitives) {
      const indices = json.accessors[primitive.indices];
      triangles += indices.count / 3;
    }
  }
  assert.equal(Math.round(triangles), 689338, 'decoded triangle count of the welded car');
  for (const mesh of json.meshes) {
    for (const primitive of mesh.primitives) {
      assert.equal(primitive.attributes.TEXCOORD_0 !== undefined, true, 'primitives carry UVs');
    }
  }

  const nodes = new Map(json.nodes.map((node) => [node.name, node]));
  for (const name of [
    'Porsche_Taycan_GTS',
    'Body',
    'Wheel_FL',
    'Wheel_FR',
    'Wheel_RL',
    'Wheel_RR',
    'Steering_Wheel',
  ]) {
    assert.ok(nodes.has(name), `missing node ${name}`);
  }
  assert.equal(json.nodes.length, 7, 'no stray .001 node names');
  for (const [name, xSign, zSign] of [
    ['Wheel_FL', 1, 1],
    ['Wheel_FR', -1, 1],
    ['Wheel_RL', 1, -1],
    ['Wheel_RR', -1, -1],
  ]) {
    const node = nodes.get(name);
    assert.equal(typeof node.mesh, 'number', `${name} is a mesh node`);
    const translation = node.translation;
    assert.ok(translation, `${name} translation`);
    assert.ok(translation[0] * xSign > 0.75 && translation[0] * xSign < 0.85, `${name} track position`);
    assert.ok(translation[1] > 0.33 && translation[1] < 0.36, `${name} wheel radius height`);
    assert.ok(translation[2] * zSign > 1.3 && translation[2] * zSign < 1.5, `${name} front/rear placement`);
    assert.equal(node.rotation, undefined, `${name} must stay axis-aligned for wheel spin`);
  }
  const frontZ = nodes.get('Wheel_FL').translation[2];
  const rearZ = nodes.get('Wheel_RL').translation[2];
  assert.ok(Math.abs(frontZ - rearZ - 2.821) < 0.02, 'wheelbase matches the converted model');
  const steering = nodes.get('Steering_Wheel');
  assert.equal(typeof steering.mesh, 'number', 'steering wheel is a mesh node');
  assert.ok(steering.rotation, 'steering wheel pivot keeps its column tilt');
  assert.equal(steering.rotation.length, 4);
  const rotationNorm = steering.rotation.reduce((sum, value) => sum + value * value, 0);
  assert.ok(Math.abs(rotationNorm - 1) < 1e-4, 'steering pivot is a unit quaternion');
  assert.ok(Math.abs(steering.rotation[0]) > 0.2 && steering.rotation[3] > 0.5, 'steering pivot is tilted');
  assert.ok(steering.translation, 'steering wheel pivot translation exists');
  assert.ok(Math.abs(steering.translation[0] - 0.3935) < 0.05, 'driver side is +X');
  assert.ok(Math.abs(steering.translation[1] - 0.7626) < 0.05, 'steering wheel height');
  assert.ok(Math.abs(steering.translation[2] - 0.5004) < 0.05, 'steering wheel column position');
  assert.ok(JSON.stringify(steering.translation) !== JSON.stringify([0, 0, 0]));
});

test('car normals stay smooth and aligned with their faces after welding and export', () => {
  const { json, bin } = readGlb(assetUrl);
  const body = primitiveNormalAlignment(json, bin, 'Mesh_BODY', 'Body_Paint_Grey');
  const steering = primitiveNormalAlignment(json, bin, 'Mesh_STEER', 'Interior_Dark');
  assert.equal(body.badUnit, 0, 'body normals are unit length');
  assert.equal(steering.badUnit, 0, 'steering wheel normals are unit length');
  assert.ok(
    body.negative / body.corners < 0.0005,
    `body paint has too many flipped/corrupted normals (${body.negative}/${body.corners})`,
  );
  assert.ok(
    steering.negative / steering.corners < 0.003,
    `steering wheel has too many flipped/corrupted normals (${steering.negative}/${steering.corners})`,
  );
});

test('car docs include the provenance, license caveat and adaptation notes', () => {
  assert.ok(existsSync(readmeUrl), 'assets/vehicles/README.md must exist');
  assert.ok(existsSync(licenseUrl), 'assets/vehicles/LICENSE.txt must exist');
  const readme = readFileSync(readmeUrl, 'utf8');
  const license = readFileSync(licenseUrl, 'utf8');
  assert.ok(readme.replace(/\s+/g, ' ').includes(CREDIT), 'README should contain the credit line');
  for (const [name, text] of [['README', readme], ['LICENSE', license]]) {
    assert.match(text, /Porsche Taycan GTS 2022/);
    assert.match(text, /DENNGUYEN/);
    assert.match(text, /4782896\.63b1da93103a2/);
    assert.match(text, /not verified|unverified/i, `${name} should flag the unverified license`);
    assert.ok(!/CC BY 4\.0/.test(text), `${name} must not claim a CC BY license`);
  }
  assert.match(readme, /metallic\s+grey/i);
  assert.match(readme, /welded|weld/i);
  assert.match(readme, /14 PBR materials/i);
  assert.match(readme, /20,479,308 bytes|20479308/);
  assert.match(readme, /wheelbase 2\.821/i);
});
