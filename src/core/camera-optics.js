// Camera catalog and pure optical projection helpers.
// Lens-local frame: +Z is the optical axis, +Y is up, image right is -X.
// The minus-X right axis matches a right-handed Three.js camera looking +Z.

export const CAMERA_ITEMS = [
  {
    id: 'turret-8mp',
    kind: 'camera',
    model: 'turret',
    productName: 'Hikvision 8MP AcuSense Smart Hybrid Light Fixed Turret Netzwerkkamera DS-2CD2383G2LI2U(2.8mm)(O-STD)',
    aliases: ['DS2CD2383G2LI2U', 'DS-2CD2383G2LI2U', '2.8mm', 'AcuSense', 'Hybrid Light'],
    label: {
      ru: 'Turret 8 Мп · 2.8 мм',
      de: 'Turret 8 MP · 2,8 mm',
      en: 'Turret 8 MP · 2.8 mm',
    },
    badge: { ru: 'Камера · Turret', de: 'Kamera · Turret', en: 'Camera · Turret' },
    summary: {
      ru: '2.8 мм · 3840×2160 · H 108° / V 59° / D 127°',
      de: '2,8 mm · 3840×2160 · H 108° / V 59° / D 127°',
      en: '2.8 mm · 3840×2160 · H 108° / V 59° / D 127°',
    },
    dimensions: { ru: 'Ø127.3 × 96.3 мм', de: 'Ø127,3 × 96,3 mm', en: 'Ø127.3 × 96.3 mm' },
    aim: { panMin: -35, panMax: 45, tiltMin: -180, tiltMax: 180, step: 15 },
    optics: {
      projection: 'rectilinear',
      hfov: 108,
      vfov: 59,
      dfov: 127,
      aspect: 3840 / 2160,
      resolution: [3840, 2160],
      focalMm: 2.8,
    },
  },
  {
    id: 'mount-zj130',
    kind: 'mount',
    model: 'mount130',
    productName: 'Hikvision DS-1273ZJ130-TRL – Wandarmhalterung für Hikvision-Kameras Produktnummer: DS1273ZJ-130-TRL',
    aliases: ['DS1273ZJ-130-TRL', 'DS-1273ZJ-130-TRL', 'Wandarmhalterung'],
    label: {
      ru: 'Кронштейн DS-1273ZJ-130-TRL',
      de: 'Wandhalterung DS-1273ZJ-130-TRL',
      en: 'Wall mount DS-1273ZJ-130-TRL',
    },
    badge: { ru: 'Кронштейн · 130', de: 'Halterung · 130', en: 'Mount · 130' },
    summary: {
      ru: 'Алюминий · 132 × 183.5 × 228.5 мм · 900 г',
      de: 'Aluminium · 132 × 183,5 × 228,5 mm · 900 g',
      en: 'Aluminium · 132 × 183.5 × 228.5 mm · 900 g',
    },
    dimensions: { ru: '132 × 183.5 × 228.5 мм', de: '132 × 183,5 × 228,5 mm', en: '132 × 183.5 × 228.5 mm' },
    aim: null,
    optics: null,
  },
  {
    id: 'panorama-180',
    kind: 'camera',
    model: 'panorama',
    productName: 'Hikvision 8MP 180° Weitwinkel Panorama AcuSense Fixed Turret Netzwerkkamera Produktnummer: DS-2CD2383G2PLISU/SL(180°)(O-STD)',
    aliases: ['DS2CD2383G2PLISU', 'DS-2CD2383G2P-LISU/SL', '180°', 'Panorama'],
    label: {
      ru: 'Panorama 180° · 8 Мп',
      de: 'Panorama 180° · 8 MP',
      en: 'Panorama 180° · 8 MP',
    },
    badge: { ru: 'Камера · 180° панорама', de: 'Kamera · 180° Panorama', en: 'Camera · 180° panorama' },
    summary: {
      ru: '2 мм · 4256×1888 · H 180° / V 77° · 2 сенсора',
      de: '2 mm · 4256×1888 · H 180° / V 77° · 2 Sensoren',
      en: '2 mm · 4256×1888 · H 180° / V 77° · dual sensor',
    },
    dimensions: { ru: 'Ø138.6 × 125 мм', de: 'Ø138,6 × 125 mm', en: 'Ø138.6 × 125 mm' },
    aim: { panMin: -15, panMax: 15, tiltMin: -45, tiltMax: 45, step: 10 },
    optics: {
      projection: 'cylindrical',
      hfov: 180,
      vfov: 77,
      dfov: 180,
      aspect: 4256 / 1888,
      resolution: [4256, 1888],
      focalMm: 2,
    },
  },
  {
    id: 'mount-zj140',
    kind: 'mount',
    model: 'mount140',
    productName: 'Hikvision DS-1273ZJ140 – Wandarmhalterung für Dome-Kameras Produktnummer: DS1273ZJ-140',
    aliases: ['DS1273ZJ-140', 'DS-1273ZJ-140', 'Dome-Kameras', 'Wandarmhalterung'],
    label: {
      ru: 'Кронштейн DS-1273ZJ-140',
      de: 'Wandhalterung DS-1273ZJ-140',
      en: 'Wall mount DS-1273ZJ-140',
    },
    badge: { ru: 'Кронштейн · 140', de: 'Halterung · 140', en: 'Mount · 140' },
    summary: {
      ru: 'Алюминий · Ø140 × 183.5 × 232 мм · 703 г',
      de: 'Aluminium · Ø140 × 183,5 × 232 mm · 703 g',
      en: 'Aluminium · Ø140 × 183.5 × 232 mm · 703 g',
    },
    dimensions: { ru: 'Ø140 × 183.5 × 232 мм', de: 'Ø140 × 183,5 × 232 mm', en: 'Ø140 × 183.5 × 232 mm' },
    aim: null,
    optics: null,
  },
  {
    id: 'fisheye-12mp',
    kind: 'camera',
    model: 'fisheye',
    productName: 'Hikvision 12MP Fisheye-Kamera 1,29mm Produktnummer: DS-2CD63C5G1IVS(1.29mm)(O-STD)',
    aliases: ['DS2CD63C5G1IVS', 'DS-2CD63C5G1-IVS', '1.29mm', 'Fisheye'],
    label: {
      ru: 'Fisheye 12 Мп · 1.29 мм',
      de: 'Fisheye 12 MP · 1,29 mm',
      en: 'Fisheye 12 MP · 1.29 mm',
    },
    badge: { ru: 'Камера · Fisheye 360°', de: 'Kamera · Fisheye 360°', en: 'Camera · Fisheye 360°' },
    summary: {
      ru: '1.29 мм · 4000×3000 · H 180° / V 180° · объектив «рыбий глаз»',
      de: '1,29 mm · 4000×3000 · H 180° / V 180° · Fisheye-Objektiv',
      en: '1.29 mm · 4000×3000 · H 180° / V 180° · fisheye lens',
    },
    dimensions: { ru: 'Ø140.3 × 59.4 мм', de: 'Ø140,3 × 59,4 mm', en: 'Ø140.3 × 59.4 mm' },
    aim: null,
    optics: {
      projection: 'fisheye',
      hfov: 180,
      vfov: 180,
      dfov: 180,
      aspect: 4000 / 3000,
      resolution: [4000, 3000],
      focalMm: 1.29,
    },
  },
  {
    id: 'minidome-8mp',
    kind: 'camera',
    model: 'minidome',
    productName: 'Hikvision 8MP MiniDome-Kamera 2,8mm Produktnummer: DS-2CD2586G2IS(2.8mm)(C)',
    aliases: ['DS2CD2586G2IS', 'DS-2CD2586G2-IS', '2.8mm', 'MiniDome'],
    label: {
      ru: 'Mini Dome 8 Мп · 2.8 мм',
      de: 'Mini Dome 8 MP · 2,8 mm',
      en: 'Mini Dome 8 MP · 2.8 mm',
    },
    badge: { ru: 'Камера · Mini Dome', de: 'Kamera · Mini Dome', en: 'Camera · Mini Dome' },
    summary: {
      ru: '2.8 мм · 3840×2160 · H 110° / V 56.7° / D 134.1°',
      de: '2,8 mm · 3840×2160 · H 110° / V 56,7° / D 134,1°',
      en: '2.8 mm · 3840×2160 · H 110° / V 56.7° / D 134.1°',
    },
    dimensions: { ru: 'Ø113.6 × 72.6 мм', de: 'Ø113,6 × 72,6 mm', en: 'Ø113.6 × 72.6 mm' },
    aim: { panMin: -35, panMax: 45, tiltMin: -180, tiltMax: 180, step: 15 },
    optics: {
      projection: 'rectilinear',
      hfov: 110,
      vfov: 56.7,
      dfov: 134.1,
      aspect: 3840 / 2160,
      resolution: [3840, 2160],
      focalMm: 2.8,
    },
  },
];

export const CAMERA_ITEM_BY_ID = new Map(CAMERA_ITEMS.map((item) => [item.id, item]));

export function getCameraItem(itemId) {
  return CAMERA_ITEM_BY_ID.get(itemId) || null;
}

export function cameraAspect(itemOrOptics) {
  const optics = itemOrOptics?.optics ?? itemOrOptics;
  const aspect = Number(optics?.aspect);
  return Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9;
}

export function cameraFeedSize(item, baseWidth = 480) {
  const optics = item?.optics;
  if (!optics) return null;
  const width = Math.max(64, Math.round(baseWidth));
  const height = Math.max(36, Math.round(width / cameraAspect(optics)));
  return { width, height };
}

export function cameraProjectionBounds(optics, near = 0.05) {
  const tanH = Math.tan((optics.hfov * Math.PI) / 360);
  const tanV = Math.tan((optics.vfov * Math.PI) / 360);
  return {
    left: -tanH * near,
    right: tanH * near,
    top: tanV * near,
    bottom: -tanV * near,
    near,
  };
}

// Returns a unit direction in the lens-local frame for normalized image
// coordinates nx, ny in [-1, 1]. Returns null for pixels outside a fisheye
// image circle (the black corners of the raw fisheye frame).
export function projectCameraRay(optics, nx, ny) {
  if (!optics) return null;
  const x = Number(nx) || 0;
  const y = Number(ny) || 0;

  if (optics.projection === 'cylindrical') {
    const halfH = (optics.hfov * Math.PI) / 360;
    const halfV = (optics.vfov * Math.PI) / 360;
    const yaw = -x * halfH;
    const pitch = Math.atan(y * Math.tan(halfV));
    const cp = Math.cos(pitch);
    return {
      x: Math.sin(yaw) * cp,
      y: Math.sin(pitch),
      z: Math.cos(yaw) * cp,
    };
  }

  if (optics.projection === 'fisheye') {
    const radius = Math.hypot(x, y);
    if (radius > 1 + 1e-9) return null;
    if (radius < 1e-9) return { x: 0, y: 0, z: 1 };
    const theta = radius * Math.PI * 0.5;
    const scale = Math.sin(theta) / radius;
    return {
      x: -x * scale,
      y: y * scale,
      z: Math.cos(theta),
    };
  }

  const tanH = Math.tan((optics.hfov * Math.PI) / 360);
  const tanV = Math.tan((optics.vfov * Math.PI) / 360);
  const vx = -x * tanH;
  const vy = y * tanV;
  const length = Math.hypot(vx, vy, 1) || 1;
  return { x: vx / length, y: vy / length, z: 1 / length };
}

export function cameraSupportsAim(itemOrModel) {
  const item = typeof itemOrModel === 'string' ? CAMERA_ITEM_BY_ID.get(itemOrModel) : itemOrModel;
  return Boolean(item?.aim);
}

export function cameraOpticsText(item) {
  const o = item?.optics;
  if (!o) return '';
  return `${o.focalMm} · ${o.hfov}° × ${o.vfov}°`;
}
