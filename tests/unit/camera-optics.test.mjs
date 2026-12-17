import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_ITEMS,
  getCameraItem,
  cameraAspect,
  cameraFeedSize,
  cameraProjectionBounds,
  cameraSupportsAim,
  projectCameraRay,
} from '../../src/core/camera-optics.js';

test('camera catalog contains the four requested cameras and two Hikvision mounts', () => {
  assert.equal(CAMERA_ITEMS.length, 6);
  assert.deepEqual(
    CAMERA_ITEMS.map((item) => item.id),
    ['turret-8mp', 'mount-zj130', 'panorama-180', 'mount-zj140', 'fisheye-12mp', 'minidome-8mp'],
  );
  assert.equal(CAMERA_ITEMS.filter((item) => item.kind === 'camera').length, 4);
  assert.equal(CAMERA_ITEMS.filter((item) => item.kind === 'mount').length, 2);

  const names = CAMERA_ITEMS.map((item) => item.productName).join('\n');
  for (const needle of [
    'Hikvision 8MP AcuSense Smart Hybrid Light Fixed Turret Netzwerkkamera DS-2CD2383G2LI2U(2.8mm)(O-STD)',
    'Hikvision DS-1273ZJ130-TRL – Wandarmhalterung für Hikvision-Kameras Produktnummer: DS1273ZJ-130-TRL',
    'Hikvision 8MP 180° Weitwinkel Panorama AcuSense Fixed Turret Netzwerkkamera Produktnummer: DS-2CD2383G2PLISU/SL(180°)(O-STD)',
    'Hikvision DS-1273ZJ140 – Wandarmhalterung für Dome-Kameras Produktnummer: DS1273ZJ-140',
    'Hikvision 12MP Fisheye-Kamera 1,29mm Produktnummer: DS-2CD63C5G1IVS(1.29mm)(O-STD)',
    'Hikvision 8MP MiniDome-Kamera 2,8mm Produktnummer: DS-2CD2586G2IS(2.8mm)(C)',
  ]) {
    assert.ok(names.includes(needle), `missing product cell: ${needle}`);
  }
  assert.equal(getCameraItem('turret-8mp').optics.projection, 'rectilinear');
  assert.equal(getCameraItem('panorama-180').optics.projection, 'cylindrical');
  assert.equal(getCameraItem('fisheye-12mp').optics.projection, 'fisheye');
  assert.equal(getCameraItem('mount-zj130').optics, null);
  assert.equal(cameraSupportsAim(getCameraItem('turret-8mp')), true);
  assert.equal(cameraSupportsAim(getCameraItem('minidome-8mp')), true);
  assert.equal(cameraSupportsAim(getCameraItem('panorama-180')), true);
  assert.equal(cameraSupportsAim(getCameraItem('fisheye-12mp')), false);
  assert.equal(cameraSupportsAim(getCameraItem('mount-zj140')), false);
  const turretAim = getCameraItem('turret-8mp').aim;
  assert.deepEqual(turretAim, { panMin: -35, panMax: 45, tiltMin: -180, tiltMax: 180, step: 15 });
  assert.deepEqual(
    getCameraItem('minidome-8mp').aim,
    { panMin: -35, panMax: 45, tiltMin: -180, tiltMax: 180, step: 15 },
  );
  assert.deepEqual(
    getCameraItem('panorama-180').aim,
    { panMin: -15, panMax: 15, tiltMin: -45, tiltMax: 45, step: 10 },
  );
});

test('camera optics use the real sensor aspect, resolution and FOV', () => {
  const turret = getCameraItem('turret-8mp').optics;
  assert.equal(turret.hfov, 108);
  assert.equal(turret.vfov, 59);
  assert.deepEqual(turret.resolution, [3840, 2160]);
  assert.ok(Math.abs(cameraAspect(turret) - 16 / 9) < 1e-9);
  assert.deepEqual(cameraFeedSize(getCameraItem('turret-8mp'), 480), { width: 480, height: 270 });

  const panorama = getCameraItem('panorama-180').optics;
  assert.equal(panorama.hfov, 180);
  assert.equal(panorama.vfov, 77);
  assert.deepEqual(panorama.resolution, [4256, 1888]);
  assert.deepEqual(cameraFeedSize(getCameraItem('panorama-180'), 480), { width: 480, height: 213 });

  const fisheye = getCameraItem('fisheye-12mp').optics;
  assert.equal(fisheye.hfov, 180);
  assert.equal(fisheye.vfov, 180);
  assert.deepEqual(fisheye.resolution, [4000, 3000]);
  assert.deepEqual(cameraFeedSize(getCameraItem('fisheye-12mp'), 480), { width: 480, height: 360 });

  const minidome = getCameraItem('minidome-8mp').optics;
  assert.equal(minidome.hfov, 110);
  assert.equal(minidome.vfov, 56.7);
  assert.deepEqual(cameraFeedSize(getCameraItem('minidome-8mp'), 480), { width: 480, height: 270 });
});

test('rectilinear projection maps the image centre and edges to the requested angles', () => {
  const optics = getCameraItem('turret-8mp').optics;
  const center = projectCameraRay(optics, 0, 0);
  assert.ok(Math.abs(center.x) < 1e-12 && Math.abs(center.y) < 1e-12 && Math.abs(center.z - 1) < 1e-12);

  const right = projectCameraRay(optics, 1, 0);
  const rightAngle = (Math.atan2(Math.abs(right.x), right.z) * 180) / Math.PI;
  assert.ok(Math.abs(rightAngle - 54) < 1e-9);
  assert.ok(right.x < 0, 'image right maps to lens-local -X');

  const top = projectCameraRay(optics, 0, 1);
  const topAngle = (Math.atan2(top.y, top.z) * 180) / Math.PI;
  assert.ok(Math.abs(topAngle - 29.5) < 1e-9);

  const bounds = cameraProjectionBounds(optics, 0.05);
  assert.ok(Math.abs((bounds.right - bounds.left) / 0.05 / 2 - Math.tan((54 * Math.PI) / 180)) < 1e-9);
  assert.ok(Math.abs((bounds.top - bounds.bottom) / 0.05 / 2 - Math.tan((29.5 * Math.PI) / 180)) < 1e-9);
});

test('panorama projection covers a full 180° horizontally and 77° vertically without singularities', () => {
  const optics = getCameraItem('panorama-180').optics;
  for (const nx of [-1, -0.5, 0, 0.5, 1]) {
    for (const ny of [-1, 0, 1]) {
      const ray = projectCameraRay(optics, nx, ny);
      assert.ok(ray, 'cylindrical projection has no clipped corners');
      assert.ok(Math.abs(Math.hypot(ray.x, ray.y, ray.z) - 1) < 1e-9);
      assert.ok(ray.z > 0 || Math.abs(ray.z) < 1e-9);
    }
  }
  const left = projectCameraRay(optics, -1, 0);
  const right = projectCameraRay(optics, 1, 0);
  assert.ok(Math.abs((Math.atan2(left.x, left.z) * 180) / Math.PI - 90) < 1e-9);
  assert.ok(Math.abs((Math.atan2(right.x, right.z) * 180) / Math.PI + 90) < 1e-9);
  const top = projectCameraRay(optics, 0, 1);
  assert.ok(Math.abs(Math.atan2(top.y, top.z) * 180 / Math.PI - 38.5) < 1e-9);
});

test('fisheye projection is equidistant, covers 180° at the image circle and clips corners', () => {
  const optics = getCameraItem('fisheye-12mp').optics;
  assert.deepEqual(projectCameraRay(optics, 0, 0), { x: 0, y: 0, z: 1 });
  const edge = projectCameraRay(optics, 1, 0);
  assert.ok(Math.abs(edge.z) < 1e-9);
  assert.ok(Math.abs(Math.abs(edge.x) - 1) < 1e-9);
  const top = projectCameraRay(optics, 0, 1);
  assert.ok(Math.abs(top.z) < 1e-9);
  assert.ok(Math.abs(top.y - 1) < 1e-9);
  assert.equal(projectCameraRay(optics, 1, 1), null, '4:3 frame corners fall outside the 180° circle');
  const half = projectCameraRay(optics, 0.5, 0);
  assert.ok(Math.abs(Math.acos(half.z) * 180 / Math.PI - 45) < 1e-9);
});
