export const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const SUPPORTED_FILE = /\.(dae|obj|mtl|png|jpe?g|webp|avif|bmp|gif|tga)$/i;
export const IMAGE_FILE = /\.(png|jpe?g|webp|avif|bmp|gif|tga)$/i;
export const INTEGER = new Intl.NumberFormat('ru-RU');

export function formatBytes(bytes) {
  const units = ['Б', 'КБ', 'МБ', 'ГБ'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const formatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: unit === 0 ? 0 : 1 });
  return `${formatter.format(value)} ${units[unit]}`;
}

export function formatDimension(value) {
  const absolute = Math.abs(value);
  if (absolute > 0 && absolute < 0.01) {
    return value.toExponential(1).replace('.', ',');
  }
  const digits = absolute >= 100 ? 0 : absolute >= 10 ? 1 : absolute >= 1 ? 2 : 3;
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(value);
}

export function plural(count, forms) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return forms[1];
  return forms[2];
}

export function baseName(path) {
  return String(path).split(/[?#]/)[0].split(/[\\/]/).pop().toLowerCase();
}

export function formatTriangles(count) {
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(count >= 10000000 ? 1 : 2).replace('.', ',')}M`;
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(count >= 10000 ? 0 : 1).replace('.', ',')}k`;
  }
  return String(count);
}

export function groupColor(label) {
  let hash = 0;
  for (let i = 0; i < label.length; i++) {
    hash = (hash * 31 + label.charCodeAt(i)) % 360;
  }
  return `hsl(${hash}, 38%, 64%)`;
}
