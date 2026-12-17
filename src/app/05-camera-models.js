/* ---------- camera models (procedural, real-world metres) ---------- */

const CAMERA_AXIS_X = new THREE.Vector3(1, 0, 0);
const CAMERA_AXIS_Y = new THREE.Vector3(0, 1, 0);
const CAMERA_AXIS_Z = new THREE.Vector3(0, 0, 1);
const CAMERA_MODEL_YAW_STEP = Math.PI / 12;

let cameraSharedMaterials = null;

function getCameraMaterials() {
  if (cameraSharedMaterials) return cameraSharedMaterials;
  cameraSharedMaterials = {
    white: new THREE.MeshPhysicalMaterial({
      color: 0xeef0ed,
      roughness: 0.46,
      metalness: 0.05,
      clearcoat: 0.22,
      clearcoatRoughness: 0.55,
      envMapIntensity: 0.95,
      side: THREE.DoubleSide,
    }),
    bracket: new THREE.MeshPhysicalMaterial({
      color: 0xe5e8e6,
      roughness: 0.5,
      metalness: 0.18,
      clearcoat: 0.12,
      clearcoatRoughness: 0.65,
      envMapIntensity: 1.0,
      side: THREE.DoubleSide,
    }),
    glassDark: new THREE.MeshPhysicalMaterial({
      color: 0x070c14,
      roughness: 0.12,
      metalness: 0.38,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.35,
      side: THREE.DoubleSide,
    }),
    lensGlass: new THREE.MeshPhysicalMaterial({
      color: 0x14233d,
      roughness: 0.04,
      metalness: 0.5,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.85,
      side: THREE.DoubleSide,
    }),
    darkPlastic: new THREE.MeshStandardMaterial({
      color: 0x151a21,
      roughness: 0.62,
      metalness: 0.15,
      envMapIntensity: 0.65,
      side: THREE.DoubleSide,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0x0d1015,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.45,
      side: THREE.DoubleSide,
    }),
    screw: new THREE.MeshStandardMaterial({
      color: 0xb9bec4,
      roughness: 0.38,
      metalness: 0.65,
      envMapIntensity: 1.05,
      side: THREE.DoubleSide,
    }),
    led: new THREE.MeshStandardMaterial({
      color: 0xd9d7ca,
      roughness: 0.34,
      metalness: 0.1,
      emissive: 0x1b1a14,
      emissiveIntensity: 0.6,
      side: THREE.DoubleSide,
    }),
  };
  return cameraSharedMaterials;
}

function cameraRoundedShape(width, height, radius) {
  const w = Math.max(width, 1e-4);
  const h = Math.max(height, 1e-4);
  const r = Math.max(0.0001, Math.min(radius, w * 0.5 - 1e-5, h * 0.5 - 1e-5));
  const x = -w * 0.5;
  const y = -h * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

function cameraRoundedBoxGeometry(width, height, depth, radius = 0.01, bevel = 0.002) {
  const bevelSize = Math.min(bevel, depth * 0.25, radius * 0.5);
  const shape = cameraRoundedShape(width, height, radius);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(depth - bevelSize * 2, 0.0005),
    bevelEnabled: true,
    bevelSize,
    bevelThickness: bevelSize,
    bevelSegments: 2,
    curveSegments: 6,
    steps: 1,
  });
  geometry.computeBoundingBox();
  geometry.translate(0, 0, -geometry.boundingBox.min.z);
  geometry.computeVertexNormals();
  return geometry;
}

function cameraCylinderZ(radiusTop, radiusBottom, depth, segments = 32, openEnded = false) {
  const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, depth, segments, 1, openEnded);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

function cameraLatheZ(profile, segments = 40) {
  const points = profile.map(([radius, along]) => new THREE.Vector2(Math.max(0, radius), along));
  const geometry = new THREE.LatheGeometry(points, segments);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

function cameraLatheY(profile, segments = 40) {
  const points = profile.map(([radius, along]) => new THREE.Vector2(Math.max(0, radius), along));
  return new THREE.LatheGeometry(points, segments);
}

function cameraHemisphereZ(radius, widthSegments = 36, heightSegments = 20) {
  const geometry = new THREE.SphereGeometry(radius, widthSegments, heightSegments, 0, Math.PI * 2, 0, Math.PI * 0.5);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

function cameraAddMesh(parent, geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function cameraAddScrew(parent, materialSet, x, y, z, facing = 'z') {
  if (facing === 'z') {
    cameraAddMesh(parent, cameraCylinderZ(0.0058, 0.0058, 0.003, 18), materialSet.screw, x, y, z + 0.0015);
    cameraAddMesh(parent, cameraCylinderZ(0.0024, 0.0024, 0.0034, 6), materialSet.darkPlastic, x, y, z + 0.002);
  } else {
    const head = cameraAddMesh(parent, new THREE.CylinderGeometry(0.0058, 0.0058, 0.003, 18), materialSet.screw, x, y, z);
    head.rotation.x = Math.PI / 2;
    const pin = cameraAddMesh(parent, new THREE.CylinderGeometry(0.0024, 0.0024, 0.0034, 6), materialSet.darkPlastic, x, y, z);
    pin.rotation.x = Math.PI / 2;
  }
}

function cameraMakeLensNode(parent, x, y, z, rx = 0) {
  const lens = new THREE.Object3D();
  lens.name = 'CameraLens';
  lens.position.set(x, y, z);
  lens.rotation.x = rx;
  parent.add(lens);
  return lens;
}

function cameraAddLensAssembly(parent, mats, x, y, z, ringRadius, glassRadius, isDual = false) {
  cameraAddMesh(parent, cameraCylinderZ(ringRadius, ringRadius, 0.010, 28), mats.darkPlastic, x, y, z);
  cameraAddMesh(parent, cameraCylinderZ(ringRadius * 0.78, ringRadius * 0.78, 0.011, 28), mats.glassDark, x, y, z + 0.001);
  cameraAddMesh(parent, cameraCylinderZ(glassRadius, glassRadius, 0.012, 24), mats.lensGlass, x, y, z + 0.002);
  if (isDual) {
    cameraAddMesh(parent, new THREE.TorusGeometry(ringRadius * 0.94, 0.0018, 8, 28), mats.white, x, y, z + 0.0055);
  }
}

function cameraDisposeModel(model) {
  model.traverse?.((child) => {
    if (child.geometry) child.geometry.dispose();
  });
}

function buildTurretCameraModel() {
  const mats = getCameraMaterials();
  const group = new THREE.Group();
  group.name = 'DS-2CD2383G2LI2U';
  group.userData.cameraModel = 'turret';

  // Mounting foot and pivot adapter against the wall / ceiling.
  cameraAddMesh(group, cameraCylinderZ(0.054, 0.054, 0.010, 36), mats.white, 0, 0, 0.005);
  cameraAddMesh(group, cameraCylinderZ(0.045, 0.049, 0.018, 36), mats.white, 0, 0, 0.021);
  cameraAddMesh(group, cameraCylinderZ(0.036, 0.041, 0.010, 32), mats.bracket, 0, 0, 0.034);
  cameraAddMesh(group, new THREE.SphereGeometry(0.027, 24, 16), mats.white, 0, 0, 0.047);
  cameraAddMesh(group, cameraCylinderZ(0.019, 0.022, 0.020, 24), mats.white, 0, 0, 0.059);

  const head = new THREE.Group();
  head.name = 'TurretHead';
  head.position.set(0, 0.004, 0.068);
  head.rotation.x = 0.13;
  group.add(head);

  const shell = cameraLatheZ([
    [0.0, -0.036],
    [0.038, -0.036],
    [0.052, -0.033],
    [0.0605, -0.026],
    [0.0635, -0.013],
    [0.0635, 0.017],
    [0.0615, 0.028],
    [0.057, 0.035],
    [0.050, 0.040],
    [0.0, 0.042],
  ], 44);
  cameraAddMesh(head, shell, mats.white, 0, 0, 0.010);
  cameraAddMesh(head, cameraCylinderZ(0.061, 0.061, 0.004, 40), mats.bracket, 0, 0, 0.020);

  // Black optical face with the central lens and hybrid-light ring.
  cameraAddMesh(head, cameraCylinderZ(0.047, 0.049, 0.006, 40), mats.glassDark, 0, 0, 0.050);
  cameraAddMesh(head, cameraCylinderZ(0.027, 0.029, 0.008, 32), mats.darkPlastic, 0, 0, 0.054);
  cameraAddMesh(head, cameraCylinderZ(0.017, 0.019, 0.008, 28), mats.glassDark, 0, 0, 0.057);
  cameraAddMesh(head, cameraCylinderZ(0.0115, 0.0125, 0.007, 24), mats.lensGlass, 0, 0, 0.061);
  cameraAddMesh(head, new THREE.TorusGeometry(0.030, 0.0022, 8, 32), mats.darkPlastic, 0, 0, 0.0535);

  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2 + Math.PI / 8;
    const radius = 0.0365;
    const led = cameraAddMesh(
      head,
      cameraCylinderZ(0.0048, 0.0048, 0.004, 14),
      index % 4 === 0 ? mats.led : mats.darkPlastic,
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      0.0525,
    );
    led.castShadow = false;
  }
  cameraAddMesh(head, new THREE.TorusGeometry(0.051, 0.0018, 6, 40), mats.rubber, 0, 0, 0.0505);

  group.userData.lensNode = cameraMakeLensNode(head, 0, 0, 0.050);
  group.userData.aimMode = 'head';
  group.userData.aimHead = head;
  group.userData.aimBaseTilt = 0.13;
  return group;
}

function buildPanoramicCameraModel() {
  const mats = getCameraMaterials();
  const group = new THREE.Group();
  group.name = 'DS-2CD2383G2P-LISU/SL';
  group.userData.cameraModel = 'panorama';

  cameraAddMesh(group, cameraCylinderZ(0.058, 0.058, 0.011, 36), mats.white, 0, 0, 0.0055);
  cameraAddMesh(group, cameraCylinderZ(0.047, 0.052, 0.018, 36), mats.white, 0, 0, 0.022);
  cameraAddMesh(group, cameraCylinderZ(0.038, 0.043, 0.010, 32), mats.bracket, 0, 0, 0.036);
  cameraAddMesh(group, new THREE.SphereGeometry(0.03, 24, 16), mats.white, 0, 0, 0.05);
  cameraAddMesh(group, cameraCylinderZ(0.024, 0.027, 0.022, 26), mats.white, 0, 0, 0.063);

  const head = new THREE.Group();
  head.name = 'PanoramaHead';
  head.position.set(0, 0.004, 0.074);
  head.rotation.x = 0.085;
  group.add(head);

  // Wide pill-shaped panoramic turret body.
  const bodyGeometry = new THREE.CapsuleGeometry(0.0425, 0.062, 8, 28);
  bodyGeometry.rotateZ(Math.PI / 2);
  cameraAddMesh(head, bodyGeometry, mats.white, 0, 0, 0.008);
  cameraAddMesh(head, cameraRoundedBoxGeometry(0.148, 0.016, 0.048, 0.008, 0.002), mats.white, 0, 0.041, 0.019);
  cameraAddMesh(head, cameraRoundedBoxGeometry(0.148, 0.012, 0.038, 0.006, 0.0015), mats.white, 0, -0.038, 0.008);

  // Black panoramic face plate with two independent lenses.
  cameraAddMesh(head, cameraRoundedBoxGeometry(0.124, 0.060, 0.010, 0.024, 0.0015), mats.glassDark, 0, 0, 0.045);
  cameraAddLensAssembly(head, mats, -0.034, 0, 0.054, 0.0225, 0.0135, true);
  cameraAddLensAssembly(head, mats, 0.034, 0, 0.054, 0.0225, 0.0135, true);
  cameraAddMesh(head, new THREE.TorusGeometry(0.055, 0.0018, 6, 36), mats.rubber, 0, 0, 0.0505);
  cameraAddMesh(head, new THREE.TorusGeometry(0.055, 0.0018, 6, 36), mats.rubber, 0, 0, 0.0505).scale.set(1, 0.5, 1);

  for (const [x, y] of [[0, 0.021], [0, -0.021], [-0.012, 0.022], [0.012, 0.022]]) {
    const led = cameraAddMesh(head, cameraCylinderZ(0.0036, 0.0036, 0.004, 14), mats.led, x, y, 0.053);
    led.castShadow = false;
  }

  group.userData.lensNode = cameraMakeLensNode(head, 0, 0, 0.055);
  group.userData.aimMode = 'head';
  group.userData.aimHead = head;
  group.userData.aimBaseTilt = 0.085;
  return group;
}

function buildFisheyeCameraModel() {
  const mats = getCameraMaterials();
  const group = new THREE.Group();
  group.name = 'DS-2CD63C5G1-IVS';
  group.userData.cameraModel = 'fisheye';

  // Flat round ceiling plate (Ø140.3 mm) with a shallow dark fisheye dome.
  cameraAddMesh(group, cameraCylinderZ(0.0702, 0.0702, 0.012, 52), mats.white, 0, 0, 0.006);
  cameraAddMesh(group, new THREE.TorusGeometry(0.0662, 0.0034, 10, 52), mats.bracket, 0, 0, 0.0118);

  const ring = cameraLatheZ([
    [0.0702, 0.009],
    [0.0702, 0.022],
    [0.0665, 0.030],
    [0.060, 0.034],
    [0.053, 0.034],
  ], 52);
  cameraAddMesh(group, ring, mats.white);

  const domeGeometry = cameraHemisphereZ(0.058, 44, 24);
  domeGeometry.scale(1, 1, 0.45);
  cameraAddMesh(group, domeGeometry, mats.glassDark, 0, 0, 0.032);
  cameraAddMesh(group, new THREE.TorusGeometry(0.053, 0.003, 8, 44), mats.bracket, 0, 0, 0.0315);
  cameraAddMesh(group, new THREE.TorusGeometry(0.019, 0.0024, 8, 32), mats.darkPlastic, 0, 0, 0.0555);
  cameraAddMesh(group, cameraCylinderZ(0.014, 0.016, 0.010, 28), mats.darkPlastic, 0, 0, 0.0575);
  cameraAddMesh(group, cameraCylinderZ(0.0105, 0.0115, 0.007, 26), mats.lensGlass, 0, 0, 0.0615);
  cameraAddMesh(group, cameraCylinderZ(0.0045, 0.0045, 0.006, 20), mats.darkPlastic, 0, 0, 0.0645);

  for (let index = 0; index < 4; index += 1) {
    const angle = Math.PI * 0.25 + index * Math.PI * 0.5;
    cameraAddScrew(group, mats, Math.cos(angle) * 0.062, Math.sin(angle) * 0.062, 0.012, 'z');
  }

  group.userData.lensNode = cameraMakeLensNode(group, 0, 0, 0.064);
  return group;
}

function buildMiniDomeCameraModel() {
  const mats = getCameraMaterials();
  const group = new THREE.Group();
  group.name = 'DS-2CD2586G2-IS';
  group.userData.cameraModel = 'minidome';

  // Round white base (Ø113.6 mm) and smoked mini-dome bubble.
  cameraAddMesh(group, cameraCylinderZ(0.0568, 0.0568, 0.020, 48), mats.white, 0, 0, 0.010);
  cameraAddMesh(group, new THREE.TorusGeometry(0.0525, 0.0042, 10, 48), mats.bracket, 0, 0, 0.0195);
  cameraAddMesh(group, cameraLatheZ([
    [0.0505, 0.016],
    [0.0505, 0.024],
    [0.047, 0.028],
    [0.043, 0.028],
  ], 48), mats.white);
  cameraAddMesh(group, new THREE.TorusGeometry(0.046, 0.0022, 8, 44), mats.rubber, 0, 0, 0.0265);

  const domeGeometry = cameraHemisphereZ(0.0465, 44, 24);
  cameraAddMesh(group, domeGeometry, mats.glassDark, 0, 0, 0.0255);
  cameraAddMesh(group, new THREE.TorusGeometry(0.0155, 0.0022, 8, 28), mats.darkPlastic, 0, 0, 0.0675);
  cameraAddMesh(group, cameraCylinderZ(0.0105, 0.0125, 0.008, 26), mats.darkPlastic, 0, 0, 0.069);
  cameraAddMesh(group, cameraCylinderZ(0.008, 0.009, 0.006, 24), mats.lensGlass, 0, 0, 0.072);
  cameraAddMesh(group, cameraCylinderZ(0.0032, 0.0032, 0.005, 18), mats.darkPlastic, 0, 0, 0.0745);

  for (let index = 0; index < 4; index += 1) {
    const angle = Math.PI * 0.25 + index * Math.PI * 0.5;
    cameraAddScrew(group, mats, Math.cos(angle) * 0.05, Math.sin(angle) * 0.05, 0.02, 'z');
  }

  const lensNode = cameraMakeLensNode(group, 0, 0, 0.071);
  group.userData.lensNode = lensNode;
  group.userData.aimMode = 'lens';
  group.userData.aimHead = lensNode;
  return group;
}

function buildMount130Model() {
  const mats = getCameraMaterials();
  const group = new THREE.Group();
  group.name = 'DS-1273ZJ-130-TRL';
  group.userData.cameraModel = 'mount130';

  // Wall junction plate 132 × 183.5 mm and its ribbed gusset.
  cameraAddMesh(group, cameraRoundedBoxGeometry(0.132, 0.1835, 0.030, 0.014, 0.003), mats.bracket, 0, 0, 0);
  cameraAddMesh(group, cameraRoundedBoxGeometry(0.112, 0.160, 0.007, 0.012, 0.0015), mats.bracket, 0, 0, 0.0295);
  for (const x of [-0.048, 0.048]) {
    for (const y of [-0.072, 0.072]) cameraAddScrew(group, mats, x, y, 0.036, 'z');
  }
  for (const x of [-0.027, -0.009, 0.009, 0.027]) {
    cameraAddMesh(group, cameraRoundedBoxGeometry(0.009, 0.098, 0.028, 0.004, 0.0012), mats.bracket, x, -0.03, 0.031);
  }
  cameraAddMesh(group, cameraRoundedBoxGeometry(0.088, 0.058, 0.038, 0.018, 0.003), mats.bracket, 0, 0.038, 0.029);

  // Rounded arm, elbow and Ø130 mm dome-shaped mounting head.
  const armGeometry = new THREE.CapsuleGeometry(0.032, 0.118, 7, 24);
  armGeometry.rotateX(Math.PI / 2);
  cameraAddMesh(group, armGeometry, mats.white, 0, 0.060, 0.108);
  cameraAddMesh(group, cameraCylinderZ(0.041, 0.041, 0.030, 32), mats.white, 0, 0.060, 0.030);
  cameraAddMesh(group, new THREE.CylinderGeometry(0.036, 0.036, 0.062, 32), mats.white, 0, 0.030, 0.19);
  cameraAddMesh(group, new THREE.TorusGeometry(0.0365, 0.0028, 8, 32), mats.bracket, 0, 0.001, 0.19, Math.PI / 2);

  const cap = cameraLatheY([
    [0.006, 0.062],
    [0.036, 0.052],
    [0.055, 0.030],
    [0.0655, 0.012],
    [0.0655, -0.008],
    [0.058, -0.017],
    [0.048, -0.021],
    [0.0, -0.021],
  ], 44);
  cameraAddMesh(group, cap, mats.white, 0, -0.004, 0.19);
  cameraAddMesh(group, new THREE.CylinderGeometry(0.044, 0.046, 0.006, 36), mats.darkPlastic, 0, -0.026, 0.19);
  cameraAddMesh(group, new THREE.CylinderGeometry(0.016, 0.018, 0.005, 28), mats.glassDark, 0, -0.0295, 0.19);

  group.userData.mountDock = {
    dome: new THREE.Vector3(0, -0.031, 0.19),
    turret: new THREE.Vector3(0, -0.048, 0.172),
  };
  return group;
}

function buildMount140Model() {
  const mats = getCameraMaterials();
  const group = new THREE.Group();
  group.name = 'DS-1273ZJ-140';
  group.userData.cameraModel = 'mount140';

  cameraAddMesh(group, cameraRoundedBoxGeometry(0.140, 0.1835, 0.026, 0.012, 0.003), mats.bracket, 0, 0, 0);
  cameraAddMesh(group, cameraRoundedBoxGeometry(0.120, 0.162, 0.006, 0.012, 0.0015), mats.bracket, 0, 0, 0.0255);
  for (const x of [-0.050, 0.050]) {
    for (const y of [-0.073, 0.073]) cameraAddScrew(group, mats, x, y, 0.031, 'z');
  }
  for (const x of [-0.022, 0, 0.022]) {
    cameraAddMesh(group, cameraRoundedBoxGeometry(0.011, 0.099, 0.028, 0.0045, 0.0012), mats.bracket, x, -0.032, 0.028);
  }
  cameraAddMesh(group, cameraRoundedBoxGeometry(0.104, 0.066, 0.046, 0.022, 0.003), mats.bracket, 0, 0.044, 0.028);

  const armGeometry = new THREE.CapsuleGeometry(0.043, 0.082, 7, 26);
  armGeometry.rotateX(Math.PI / 2);
  cameraAddMesh(group, armGeometry, mats.white, 0, 0.058, 0.098);
  cameraAddMesh(group, new THREE.CylinderGeometry(0.045, 0.045, 0.068, 32), mats.white, 0, 0.026, 0.172);
  cameraAddMesh(group, new THREE.TorusGeometry(0.0455, 0.003, 8, 32), mats.bracket, 0, -0.003, 0.172, Math.PI / 2);

  const cap = cameraLatheY([
    [0.006, 0.074],
    [0.042, 0.064],
    [0.064, 0.038],
    [0.0705, 0.016],
    [0.0705, -0.008],
    [0.063, -0.018],
    [0.052, -0.022],
    [0.0, -0.022],
  ], 44);
  cameraAddMesh(group, cap, mats.white, 0, -0.004, 0.172);
  cameraAddMesh(group, new THREE.CylinderGeometry(0.048, 0.050, 0.006, 36), mats.darkPlastic, 0, -0.027, 0.172);
  cameraAddMesh(group, new THREE.CylinderGeometry(0.017, 0.019, 0.005, 28), mats.glassDark, 0, -0.0305, 0.172);

  group.userData.mountDock = {
    dome: new THREE.Vector3(0, -0.033, 0.172),
    turret: new THREE.Vector3(0, -0.052, 0.154),
  };
  return group;
}

function cameraApplyModelAim(model, yaw = 0, pitch = 0) {
  const head = model?.userData?.aimHead;
  const mode = model?.userData?.aimMode;
  if (!head || mode === 'fixed') return;
  if (mode === 'head') {
    head.rotation.set((model.userData.aimBaseTilt || 0) + pitch, yaw, 0, 'YXZ');
  } else if (mode === 'lens') {
    head.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  }
}

function buildCameraModel(modelName) {
  switch (modelName) {
    case 'turret': return buildTurretCameraModel();
    case 'panorama': return buildPanoramicCameraModel();
    case 'fisheye': return buildFisheyeCameraModel();
    case 'minidome': return buildMiniDomeCameraModel();
    case 'mount130': return buildMount130Model();
    case 'mount140': return buildMount140Model();
    default: return new THREE.Group();
  }
}
