// CC0 HDRIs from Poly Haven. The radiance data is decoded in place and
// prefiltered with PMREM so the facade metal gets bright, directional
// reflections instead of the flat room environment.

const HDR_PRESETS = [
  {
    id: 'studio-small-03',
    label: 'Studio Small 03',
    url: 'assets/env/studio_small_03_1k.hdr',
  },
  {
    id: 'studio-small-09',
    label: 'Studio Small 09',
    url: 'assets/env/studio_small_09_1k.hdr',
  },
  {
    id: 'autumn-field',
    label: 'Autumn Field',
    url: 'assets/env/autumn_field_puresky_1k.hdr',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    url: 'assets/env/sunset_jhbcentral_1k.hdr',
  },
];

const hdrEnvironmentCache = new Map();
let roomEnvironment = null;

function hdrHeaderEnd(bytes) {
  for (let index = 0; index + 1 < bytes.length; index += 1) {
    if (bytes[index] === 10 && bytes[index + 1] === 10) return index + 2;
    if (index + 3 < bytes.length
      && bytes[index] === 13 && bytes[index + 1] === 10
      && bytes[index + 2] === 13 && bytes[index + 3] === 10) return index + 4;
  }
  return -1;
}

function decodeRgbe(buffer, maxPixels = Infinity) {
  const bytes = new Uint8Array(buffer);
  const headerEnd = hdrHeaderEnd(bytes);
  if (headerEnd < 0) throw new Error('HDR header is missing');
  let lineEnd = headerEnd;
  while (lineEnd < bytes.length && bytes[lineEnd] !== 10) lineEnd += 1;
  const resolution = new TextDecoder('ascii')
    .decode(bytes.subarray(headerEnd, lineEnd))
    .trim();
  const match = /^([+-])Y\s+(\d+)\s+([+-])X\s+(\d+)$/.exec(resolution);
  if (!match || match[1] !== '-' || match[3] !== '+') {
    throw new Error(`Unsupported HDR orientation: ${resolution}`);
  }
  const height = Number(match[2]);
  const width = Number(match[4]);
  if (!(width > 0 && height > 0)) throw new Error('HDR size is invalid');
  if (width > 4096 || height > 2048 || width * height > maxPixels) {
    throw new Error('HDR dimensions are too large');
  }

  const pixels = new Float32Array(width * height * 4);
  const scanline = new Uint8Array(width * 4);
  let offset = lineEnd + 1;

  for (let y = 0; y < height; y += 1) {
    const rle = width >= 8 && width < 32768
      && offset + 4 <= bytes.length
      && bytes[offset] === 2 && bytes[offset + 1] === 2
      && ((bytes[offset + 2] << 8) | bytes[offset + 3]) === width;
    if (rle) {
      offset += 4;
      for (let channel = 0; channel < 4; channel += 1) {
        let x = 0;
        while (x < width) {
          if (offset >= bytes.length) throw new Error('HDR scanline is truncated');
          const count = bytes[offset];
          offset += 1;
          if (count > 128) {
            const run = count - 128;
            if (offset >= bytes.length) throw new Error('HDR scanline is truncated');
            const value = bytes[offset];
            offset += 1;
            if (x + run > width) throw new Error('HDR run is too long');
            for (let index = 0; index < run; index += 1) {
              scanline[(x + index) * 4 + channel] = value;
            }
            x += run;
          } else {
            if (count === 0 || x + count > width || offset + count > bytes.length) {
              throw new Error('HDR literal is invalid');
            }
            for (let index = 0; index < count; index += 1) {
              scanline[(x + index) * 4 + channel] = bytes[offset + index];
            }
            offset += count;
            x += count;
          }
        }
      }
    } else {
      if (offset + width * 4 > bytes.length) throw new Error('HDR data is truncated');
      scanline.set(bytes.subarray(offset, offset + width * 4));
      offset += width * 4;
    }

    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const exponent = scanline[x * 4 + 3];
      if (exponent === 0) {
        pixels[index + 3] = 1;
        continue;
      }
      const scale = Math.pow(2, exponent - 128) / 256;
      pixels[index] = (scanline[x * 4] + 0.5) * scale;
      pixels[index + 1] = (scanline[x * 4 + 1] + 0.5) * scale;
      pixels[index + 2] = (scanline[x * 4 + 2] + 0.5) * scale;
      pixels[index + 3] = 1;
    }
  }

  return { pixels, width, height };
}

function createEnvironmentFromPixels(pixels, width, height) {
  const texture = new THREE.DataTexture(
    pixels,
    width,
    height,
    THREE.RGBAFormat,
    THREE.FloatType,
  );
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  try {
    return pmrem.fromEquirectangular(texture).texture;
  } finally {
    texture.dispose();
    pmrem.dispose();
  }
}

function createEnvironmentFromBuffer(buffer, maxPixels = Infinity) {
  const { pixels, width, height } = decodeRgbe(buffer, maxPixels);
  return createEnvironmentFromPixels(pixels, width, height);
}

function createCustomHdrEnvironment(bytes) {
  const arrayBuffer = bytes instanceof ArrayBuffer
    ? bytes
    : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const decoded = decodeRgbe(arrayBuffer, 8_388_608);
  if (decoded.width > 4096 || decoded.height > 2048) {
    throw new Error('HDR dimensions are too large');
  }
  return createEnvironmentFromPixels(decoded.pixels, decoded.width, decoded.height);
}

function getRoomEnvironment() {
  if (roomEnvironment) return roomEnvironment;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  try {
    roomEnvironment = pmrem.fromScene(room, 0.04).texture;
  } finally {
    room.dispose?.();
    pmrem.dispose();
  }
  return roomEnvironment;
}

async function loadPresetEnvironment(id) {
  const preset = HDR_PRESETS.find((item) => item.id === id);
  if (!preset) throw new Error(`Unknown HDR preset: ${id}`);
  if (hdrEnvironmentCache.has(id)) return hdrEnvironmentCache.get(id);

  const response = await fetch(preset.url, { cache: 'force-cache' });
  if (!response.ok) throw new Error(`HDR is unavailable: ${response.status}`);
  const environment = createEnvironmentFromBuffer(await response.arrayBuffer());
  hdrEnvironmentCache.set(id, environment);
  return environment;
}
