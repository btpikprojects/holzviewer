function textureAverageColor(texture) {
  if (!texture || !texture.image) return null;
  if (textureColorCache.has(texture)) return textureColorCache.get(texture);

  const image = texture.image;
  if (!image.width || !image.height) return null;

  if (!colorSampleCanvas) {
    colorSampleCanvas = document.createElement('canvas');
    colorSampleCanvas.width = 16;
    colorSampleCanvas.height = 16;
    colorSampleContext = colorSampleCanvas.getContext('2d', { willReadFrequently: true });
  }

  try {
    colorSampleContext.clearRect(0, 0, 16, 16);
    colorSampleContext.drawImage(image, 0, 0, 16, 16);
    const data = colorSampleContext.getImageData(0, 0, 16, 16).data;
    let r = 0, g = 0, b = 0, count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      count++;
    }
    if (!count) return null;
    const color = { r: r / count / 255, g: g / count / 255, b: b / count / 255 };
    textureColorCache.set(texture, color);
    return color;
  } catch {
    return null;
  }
}

function materialAverageColor(material) {
  if (!material) return null;
  if (material.map) {
    const sampled = textureAverageColor(material.map);
    if (sampled) return sampled;
  }
  if (material.color) {
    return { r: material.color.r, g: material.color.g, b: material.color.b };
  }
  return null;
}

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h / 6, s, l };
}

function hslToRgb(h, s, l) {
  if (s === 0) return { r: l, g: l, b: l };
  const hue2rgb = (p, q, value) => {
    let t = value;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return { r: hue2rgb(p, q, h + 1 / 3), g: hue2rgb(p, q, h), b: hue2rgb(p, q, h - 1 / 3) };
}

function dominantSelectionColor(elements) {
  let r = 0, g = 0, b = 0, weightSum = 0;

  for (const element of elements) {
    element.object.traverse((mesh) => {
      if (!mesh.isMesh || !mesh.geometry) return;
      const position = mesh.geometry.attributes.position;
      const index = mesh.geometry.index;
      const triangleWeight = Math.max(1, index ? index.count : position ? position.count : 1);
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const weight = triangleWeight / Math.max(1, materials.length);

      for (const material of materials) {
        const color = materialAverageColor(material);
        if (!color) continue;
        r += color.r * weight;
        g += color.g * weight;
        b += color.b * weight;
        weightSum += weight;
      }
    });
  }

  if (weightSum > 0) {
    r /= weightSum;
    g /= weightSum;
    b /= weightSum;
  } else {
    r = g = b = 0.6;
  }

  const hsl = rgbToHsl(r, g, b);
  const isGray = hsl.s < 0.12;
  let hue = (hsl.h + 0.5) % 1;
  if (isGray) hue = hsl.l > 0.52 ? 0.62 : 0.2;
  const lightness = hsl.l > 0.55 ? 0.5 : 0.7;
  const rgb = hslToRgb(hue, 0.95, lightness);
  const hex = '#' + [rgb.r, rgb.g, rgb.b]
    .map((channel) => Math.round(Math.max(0, Math.min(1, channel)) * 255).toString(16).padStart(2, '0'))
    .join('');
  return hex;
}

const beamBadgeNodes = [];
const MAX_BEAM_BADGES = 40;

function collectElementVertices(element) {
  const points = [];
  element.object.updateWorldMatrix(true, true);

  element.object.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;
    const position = mesh.geometry.attributes.position;
    const index = mesh.geometry.index;
    const matrix = mesh.matrixWorld.elements;
    const total = index ? index.count : position.count;
    const stride = Math.max(1, Math.ceil(total / 24000));

    for (let i = 0; i < total; i += stride) {
      const vertex = index ? index.getX(i) : i;
      const x = position.getX(vertex);
      const y = position.getY(vertex);
      const z = position.getZ(vertex);
      points.push([
        matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
        matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
        matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
      ]);
    }
  });

  return points;
}

function normalizeVector(vector) {
  const length = Math.hypot(vector[0], vector[1], vector[2]);
  if (length < 1e-9) return null;
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

function perpendicularVector(axis) {
  const candidate = Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const projection = candidate[0] * axis[0] + candidate[1] * axis[1] + candidate[2] * axis[2];
  return normalizeVector(candidate.map((value, index) => value - axis[index] * projection)) || [0, 0, 1];
}

function convexHull2D(points) {
  const unique = [];
  const seen = new Set();

  for (const point of points) {
    const key = `${point[0].toFixed(5)}:${point[1].toFixed(5)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(point);
  }

  if (unique.length <= 2) return unique;

  unique.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (origin, a, b) =>
    (a[0] - origin[0]) * (b[1] - origin[1]) - (a[1] - origin[1]) * (b[0] - origin[0]);

  const lower = [];
  for (const point of unique) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) {
      lower.pop();
    }
    lower.push(point);
  }

  const upper = [];
  for (let i = unique.length - 1; i >= 0; i--) {
    const point = unique[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) {
      upper.pop();
    }
    upper.push(point);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function analyzeElementBox(points) {
  const count = points.length;
  if (count < 3) return null;

  const mean = [0, 0, 0];
  for (const point of points) {
    mean[0] += point[0];
    mean[1] += point[1];
    mean[2] += point[2];
  }
  mean[0] /= count;
  mean[1] /= count;
  mean[2] /= count;

  const covariance = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const point of points) {
    const x = point[0] - mean[0];
    const y = point[1] - mean[1];
    const z = point[2] - mean[2];
    covariance[0][0] += x * x;
    covariance[0][1] += x * y;
    covariance[0][2] += x * z;
    covariance[1][1] += y * y;
    covariance[1][2] += y * z;
    covariance[2][2] += z * z;
  }
  covariance[1][0] = covariance[0][1];
  covariance[2][0] = covariance[0][2];
  covariance[2][1] = covariance[1][2];

  const multiply = (matrix, vector) => [
    matrix[0][0] * vector[0] + matrix[0][1] * vector[1] + matrix[0][2] * vector[2],
    matrix[1][0] * vector[0] + matrix[1][1] * vector[1] + matrix[1][2] * vector[2],
    matrix[2][0] * vector[0] + matrix[2][1] * vector[1] + matrix[2][2] * vector[2],
  ];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  const axes = [];
  const work = covariance.map((row) => row.slice());

  for (let axisIndex = 0; axisIndex < 2; axisIndex++) {
    let vector = axisIndex === 0 ? [1, 0, 0] : perpendicularVector(axes[0]);

    for (let iteration = 0; iteration < 36; iteration++) {
      let next = multiply(work, vector);
      for (const axis of axes) {
        const projection = dot(next, axis);
        next = next.map((value, index) => value - axis[index] * projection);
      }
      const normalized = normalizeVector(next);
      if (!normalized) break;
      vector = normalized;
    }

    vector = normalizeVector(vector) || perpendicularVector(axes[0] || [0, 1, 0]);
    axes.push(vector);

    const lambda = dot(vector, multiply(covariance, vector));
    for (let row = 0; row < 3; row++) {
      for (let column = 0; column < 3; column++) {
        work[row][column] -= lambda * vector[row] * vector[column];
      }
    }
  }

  const third = normalizeVector([
    axes[0][1] * axes[1][2] - axes[0][2] * axes[1][1],
    axes[0][2] * axes[1][0] - axes[0][0] * axes[1][2],
    axes[0][0] * axes[1][1] - axes[0][1] * axes[1][0],
  ]) || [0, 0, 1];
  axes.push(third);

  const boxes = axes.map((axis) => {
    let min = Infinity;
    let max = -Infinity;
    for (const point of points) {
      const value = dot(point, axis);
      if (value < min) min = value;
      if (value > max) max = value;
    }
    return { axis, min, max, extent: max - min, mid: (min + max) / 2 };
  });

  boxes.sort((a, b) => b.extent - a.extent);
  if (!(boxes[0].extent > 0)) return null;

  const center = new THREE.Vector3();
  for (const box of boxes) {
    center.addScaledVector(new THREE.Vector3(box.axis[0], box.axis[1], box.axis[2]), box.mid);
  }

  return {
    length: boxes[0].extent,
    width: boxes[1].extent,
    depth: boxes[2].extent,
    sectionExtentA: boxes[1].extent,
    sectionExtentB: boxes[2].extent,
    center,
    lengthAxis: boxes[0].axis,
    sectionAxisA: boxes[1].axis,
    sectionAxisB: boxes[2].axis,
  };
}

function projectSectionHull(points, axisA, axisB) {
  const projected = points.map((point) => [
    point[0] * axisA[0] + point[1] * axisA[1] + point[2] * axisA[2],
    point[0] * axisB[0] + point[1] * axisB[1] + point[2] * axisB[2],
  ]);

  let hull = convexHull2D(projected);
  if (hull.length >= 3) return hull;

  const valuesA = projected.map((point) => point[0]);
  const valuesB = projected.map((point) => point[1]);
  const minA = Math.min(...valuesA);
  const maxA = Math.max(...valuesA);
  const minB = Math.min(...valuesB);
  const maxB = Math.max(...valuesB);
  return [[minA, minB], [maxA, minB], [maxA, maxB], [minA, maxB]];
}

function minimumAreaRectangle(hull) {
  if (hull.length < 3) return null;

  let best = null;
  for (let index = 0; index < hull.length; index++) {
    const a = hull[index];
    const b = hull[(index + 1) % hull.length];
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const [x, y] of hull) {
      const rotatedX = x * cos - y * sin;
      const rotatedY = x * sin + y * cos;
      if (rotatedX < minX) minX = rotatedX;
      if (rotatedX > maxX) maxX = rotatedX;
      if (rotatedY < minY) minY = rotatedY;
      if (rotatedY > maxY) maxY = rotatedY;
    }

    const width = maxX - minX;
    const height = maxY - minY;
    const area = width * height;
    if (!best || area < best.area) {
      best = { angle, minX, maxX, minY, maxY, width, height, area };
    }
  }

  return best;
}

function alignSectionHull(hull, rectangle) {
  const cos = Math.cos(-rectangle.angle);
  const sin = Math.sin(-rectangle.angle);
  return hull.map(([x, y]) => [
    x * cos - y * sin - rectangle.minX,
    x * sin + y * cos - rectangle.minY,
  ]);
}

function sliceElementSection(element, center, normal) {
  const axisA = perpendicularVector(normal);
  const axisB = normalizeVector([
    normal[1] * axisA[2] - normal[2] * axisA[1],
    normal[2] * axisA[0] - normal[0] * axisA[2],
    normal[0] * axisA[1] - normal[1] * axisA[0],
  ]) || [0, 0, 1];
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
    new THREE.Vector3(normal[0], normal[1], normal[2]),
    center,
  );
  const points = [];
  const maxTriangles = 120000;
  let triangleCount = 0;

  element.object.updateWorldMatrix(true, true);

  element.object.traverse((mesh) => {
    if (triangleCount >= maxTriangles) return;
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;

    const position = mesh.geometry.attributes.position;
    const index = mesh.geometry.index;
    const total = index ? index.count : position.count;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const next = new THREE.Vector3();

    const readVertex = (target, offset) => {
      const vertex = index ? index.getX(offset) : offset;
      return target.fromBufferAttribute(position, vertex).applyMatrix4(mesh.matrixWorld);
    };

    for (let i = 0; i + 2 < total; i += 3) {
      readVertex(a, i);
      readVertex(b, i + 1);
      readVertex(c, i + 2);

      const da = plane.distanceToPoint(a);
      const db = plane.distanceToPoint(b);
      const dc = plane.distanceToPoint(c);
      const distances = [da, db, dc];
      const vertices = [a, b, c];

      for (let edge = 0; edge < 3; edge++) {
        const d1 = distances[edge];
        const d2 = distances[(edge + 1) % 3];
        if ((d1 <= 0 && d2 > 0) || (d1 > 0 && d2 <= 0)) {
          const t = d1 / (d1 - d2);
          next.copy(vertices[edge]).lerp(vertices[(edge + 1) % 3], t);
          points.push([next.x, next.y, next.z]);
        }
      }

      triangleCount += 1;
      if (triangleCount >= maxTriangles) break;
    }
  });

  if (points.length < 3) return null;

  const hull = projectSectionHull(points, axisA, axisB);
  if (hull.length < 3) return null;

  return hull;
}

function measureAxis(points, axis) {
  let min = Infinity;
  let max = -Infinity;
  for (const point of points) {
    const value = point[0] * axis[0] + point[1] * axis[1] + point[2] * axis[2];
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return { axis, min, max, extent: max - min, mid: (min + max) / 2 };
}

function computeBeamMetrics(element) {
  if (element.beamMetrics) return element.beamMetrics;

  const points = collectElementVertices(element);
  const metrics = analyzeElementBox(points);
  if (!metrics) return null;

  element.object.updateWorldMatrix(true, true);
  const candidates = [];
  const addCandidate = (axis) => {
    const normal = normalizeVector(axis);
    if (!normal) return;
    if (candidates.some((candidate) => Math.abs(
      candidate[0] * normal[0] + candidate[1] * normal[1] + candidate[2] * normal[2],
    ) > 0.9999)) return;
    candidates.push(normal);
  };

  addCandidate(metrics.lengthAxis);
  addCandidate(metrics.sectionAxisA);
  addCandidate(metrics.sectionAxisB);

  const matrix = element.object.matrixWorld.elements;
  addCandidate([matrix[0], matrix[1], matrix[2]]);
  addCandidate([matrix[4], matrix[5], matrix[6]]);
  addCandidate([matrix[8], matrix[9], matrix[10]]);

  let best = null;
  for (const normal of candidates) {
    const hull = sliceElementSection(element, metrics.center, normal);
    if (!hull || hull.length < 3) continue;

    const rectangle = minimumAreaRectangle(hull);
    if (!rectangle || !(rectangle.width > 0) || !(rectangle.height > 0)) continue;

    const length = measureAxis(points, normal).extent;
    const area = rectangle.width * rectangle.height;
    const better = !best
      || area < best.area * 0.995
      || (area <= best.area * 1.005 && length > best.length);

    if (better) {
      best = { normal, hull, rectangle, length, area };
    }
  }

  if (best) {
    const normal = best.normal;
    const axisA = perpendicularVector(normal);
    const axisB = normalizeVector([
      normal[1] * axisA[2] - normal[2] * axisA[1],
      normal[2] * axisA[0] - normal[0] * axisA[2],
      normal[0] * axisA[1] - normal[1] * axisA[0],
    ]) || [0, 0, 1];
    const lengthInfo = measureAxis(points, normal);
    const sectionInfoA = measureAxis(points, axisA);
    const sectionInfoB = measureAxis(points, axisB);

    metrics.length = lengthInfo.extent;
    metrics.lengthAxis = normal;
    metrics.sectionAxisA = axisA;
    metrics.sectionAxisB = axisB;
    metrics.sectionExtentA = sectionInfoA.extent;
    metrics.sectionExtentB = sectionInfoB.extent;
    metrics.center = new THREE.Vector3();
    for (const info of [lengthInfo, sectionInfoA, sectionInfoB]) {
      metrics.center.addScaledVector(
        new THREE.Vector3(info.axis[0], info.axis[1], info.axis[2]),
        info.mid,
      );
    }

    metrics.hull = alignSectionHull(best.hull, best.rectangle);
    metrics.width = Math.max(best.rectangle.width, best.rectangle.height);
    metrics.depth = Math.min(best.rectangle.width, best.rectangle.height);
  } else {
    const hull = projectSectionHull(points, metrics.sectionAxisA, metrics.sectionAxisB);
    const rectangle = minimumAreaRectangle(hull);
    if (rectangle && rectangle.width > 0 && rectangle.height > 0) {
      metrics.hull = alignSectionHull(hull, rectangle);
      metrics.width = Math.max(rectangle.width, rectangle.height);
      metrics.depth = Math.min(rectangle.width, rectangle.height);
    } else {
      metrics.hull = hull;
    }
  }

  element.beamMetrics = metrics;
  return metrics;
}

function formatBeamSize(metrics) {
  const formatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
  const width = Math.max(1, Math.round(metrics.width * 1000));
  const depth = Math.max(1, Math.round(metrics.depth * 1000));
  return `${formatter.format(width)} × ${formatter.format(depth)} ${t('rulerUnitMm')}`;
}

function formatBeamLength(meters) {
  if (meters >= 1) {
    return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(meters)} ${t('rulerUnitM')}`;
  }
  if (meters >= 0.01) {
    return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(meters * 100)} ${t('rulerUnitCm')}`;
  }
  return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(meters * 1000)} ${t('rulerUnitMm')}`;
}

function formatFacadeSheetLength(meters) {
  if (meters >= 1) {
    return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 }).format(meters)} ${t('rulerUnitM')}`;
  }
  if (meters >= 0.01) {
    return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(meters * 100)} ${t('rulerUnitCm')}`;
  }
  return `L = ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(meters * 1000)} ${t('rulerUnitMm')}`;
}

function createSectionSvg(metrics) {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('viewBox', '0 0 64 44');
  svg.setAttribute('aria-hidden', 'true');

  const hull = metrics.hull;
  const xs = hull.map((point) => point[0]);
  const ys = hull.map((point) => point[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const width = Math.max(maxX - minX, 1e-6);
  const height = Math.max(maxY - minY, 1e-6);
  const padding = 6;
  const scale = Math.min((64 - padding * 2) / width, (44 - padding * 2) / height);
  const offsetX = (64 - width * scale) / 2;
  const offsetY = (44 - height * scale) / 2;

  const polygon = document.createElementNS(SVG_NAMESPACE, 'polygon');
  polygon.setAttribute('points', hull.map(([x, y]) =>
    `${offsetX + (x - minX) * scale},${offsetY + (y - minY) * scale}`).join(' '));
  polygon.setAttribute('fill', 'rgba(255, 138, 0, .16)');
  polygon.setAttribute('stroke', '#ff9a3c');
  polygon.setAttribute('stroke-width', '1.4');
  polygon.setAttribute('stroke-linejoin', 'round');
  svg.append(polygon);

  return svg;
}

function clearBeamBadges() {
  beamBadgeNodes.length = 0;
  dom.beamBadges.replaceChildren();
  dom.beamLeaders.replaceChildren();
}

function rebuildBeamBadges() {
  if (state.walkMode || state.rulerMode) {
    clearBeamBadges();
    return;
  }

  const selected = state.selectedElements.filter((element) => element.object.visible);

  if (!selected.length || selected.length > MAX_BEAM_BADGES) {
    if (beamBadgeNodes.length) clearBeamBadges();
    return;
  }

  clearBeamBadges();

  for (const element of selected) {
    const metrics = computeBeamMetrics(element);
    if (!metrics) continue;

    const badge = document.createElement('div');
    badge.className = 'beam-badge';

    const copy = document.createElement('div');
    copy.className = 'beam-badge-copy';

    const size = document.createElement('span');
    size.className = 'beam-badge-size';
    size.textContent = formatBeamSize(metrics);

    const length = document.createElement('span');
    length.className = 'beam-badge-length';
    length.textContent = formatBeamLength(metrics.length);

    copy.append(size, length);
    badge.append(createSectionSvg(metrics), copy);
    dom.beamBadges.append(badge);

    const leader = document.createElementNS(SVG_NAMESPACE, 'line');
    leader.classList.add('beam-leader');
    const dot = document.createElementNS(SVG_NAMESPACE, 'circle');
    dot.classList.add('beam-leader-dot');
    dot.setAttribute('r', '4.5');
    dom.beamLeaders.append(leader, dot);

    beamBadgeNodes.push({
      node: badge,
      leader,
      dot,
      metrics,
      position: metrics.center.clone(),
      width: badge.offsetWidth || 160,
      height: badge.offsetHeight || 52,
    });
  }

  updateBeamBadges();
}

const beamScreenProjected = new THREE.Vector3();
const beamScreenForward = new THREE.Vector3();
const beamScreenToPoint = new THREE.Vector3();
const beamCorner = new THREE.Vector3();

function beamScreenBounds(metrics, viewportWidth, viewportHeight) {
  const axes = [metrics.lengthAxis, metrics.sectionAxisA, metrics.sectionAxisB];
  const half = [
    metrics.length / 2,
    (metrics.sectionExtentA ?? metrics.width) / 2,
    (metrics.sectionExtentB ?? metrics.depth) / 2,
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let cornerIndex = 0; cornerIndex < 8; cornerIndex++) {
    const signs = [
      cornerIndex & 1 ? 1 : -1,
      cornerIndex & 2 ? 1 : -1,
      cornerIndex & 4 ? 1 : -1,
    ];

    let x = metrics.center.x;
    let y = metrics.center.y;
    let z = metrics.center.z;

    for (let axisIndex = 0; axisIndex < 3; axisIndex++) {
      const distance = half[axisIndex] * signs[axisIndex];
      const axis = axes[axisIndex];
      x += axis[0] * distance;
      y += axis[1] * distance;
      z += axis[2] * distance;
    }

    beamCorner.set(x, y, z).project(camera);
    if (beamCorner.z < -1 || beamCorner.z > 1) return null;

    const screenX = (beamCorner.x * 0.5 + 0.5) * viewportWidth;
    const screenY = (-beamCorner.y * 0.5 + 0.5) * viewportHeight;
    if (screenX < minX) minX = screenX;
    if (screenX > maxX) maxX = screenX;
    if (screenY < minY) minY = screenY;
    if (screenY > maxY) maxY = screenY;
  }

  return { minX, maxX, minY, maxY };
}

function rectanglesOverlap(a, b) {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

function hideBeamLeader(item) {
  if (item.leader) item.leader.style.display = 'none';
  if (item.dot) item.dot.style.display = 'none';
}

function updateBeamBadges() {
  if (!beamBadgeNodes.length || state.walkMode || state.rulerMode) return;

  camera.updateMatrixWorld();
  camera.getWorldDirection(beamScreenForward);

  const width = window.innerWidth;
  const height = window.innerHeight;
  const placed = [];
  const gap = 22;
  const beamObstacles = beamBadgeNodes
    .map((item) => beamScreenBounds(item.metrics, width, height))
    .filter(Boolean)
    .map((bounds) => ({
      left: bounds.minX,
      right: bounds.maxX,
      top: bounds.minY,
      bottom: bounds.maxY,
    }));

  for (const item of beamBadgeNodes) {
    hideBeamLeader(item);

    beamScreenToPoint.copy(item.position).sub(camera.position);
    if (beamScreenToPoint.dot(beamScreenForward) <= 0) {
      item.node.style.display = 'none';
      continue;
    }

    const bounds = beamScreenBounds(item.metrics, width, height);
    if (!bounds) {
      item.node.style.display = 'none';
      continue;
    }

    if (bounds.maxX < 0 || bounds.minX > width || bounds.maxY < 0 || bounds.minY > height) {
      item.node.style.display = 'none';
      continue;
    }

    const badgeWidth = item.width || 160;
    const badgeHeight = item.height || 52;
    const centerX = THREE.MathUtils.clamp(
      (bounds.minX + bounds.maxX) / 2,
      8 + badgeWidth / 2,
      width - 8 - badgeWidth / 2,
    );
    const centerY = THREE.MathUtils.clamp(
      (bounds.minY + bounds.maxY) / 2,
      8 + badgeHeight / 2,
      height - 8 - badgeHeight / 2,
    );

    const candidates = [];
    const horizontalOffsets = [0, -90, 90, -180, 180];
    const verticalOffsets = [0, -60, 60, -120, 120];

    const topY = bounds.minY - gap;
    if (topY - badgeHeight >= 8) {
      for (const offsetX of horizontalOffsets) {
        const x = THREE.MathUtils.clamp(
          centerX + offsetX,
          8 + badgeWidth / 2,
          width - 8 - badgeWidth / 2,
        );
        candidates.push({
          x,
          y: topY,
          transform: 'translate(-50%, -100%)',
          rect: {
            left: x - badgeWidth / 2,
            right: x + badgeWidth / 2,
            top: topY - badgeHeight,
            bottom: topY,
          },
        });
      }
    }

    const bottomY = bounds.maxY + gap;
    if (bottomY + badgeHeight <= height - 8) {
      for (const offsetX of horizontalOffsets) {
        const x = THREE.MathUtils.clamp(
          centerX + offsetX,
          8 + badgeWidth / 2,
          width - 8 - badgeWidth / 2,
        );
        candidates.push({
          x,
          y: bottomY,
          transform: 'translate(-50%, 0)',
          rect: {
            left: x - badgeWidth / 2,
            right: x + badgeWidth / 2,
            top: bottomY,
            bottom: bottomY + badgeHeight,
          },
        });
      }
    }

    const rightX = bounds.maxX + gap;
    if (rightX + badgeWidth <= width - 8) {
      for (const offsetY of verticalOffsets) {
        const y = THREE.MathUtils.clamp(
          centerY + offsetY,
          8 + badgeHeight / 2,
          height - 8 - badgeHeight / 2,
        );
        candidates.push({
          x: rightX,
          y,
          transform: 'translate(0, -50%)',
          rect: {
            left: rightX,
            right: rightX + badgeWidth,
            top: y - badgeHeight / 2,
            bottom: y + badgeHeight / 2,
          },
        });
      }
    }

    const leftX = bounds.minX - gap;
    if (leftX - badgeWidth >= 8) {
      for (const offsetY of verticalOffsets) {
        const y = THREE.MathUtils.clamp(
          centerY + offsetY,
          8 + badgeHeight / 2,
          height - 8 - badgeHeight / 2,
        );
        candidates.push({
          x: leftX,
          y,
          transform: 'translate(-100%, -50%)',
          rect: {
            left: leftX - badgeWidth,
            right: leftX,
            top: y - badgeHeight / 2,
            bottom: y + badgeHeight / 2,
          },
        });
      }
    }

    const freeCandidates = candidates.filter((candidate) =>
      !beamObstacles.some((rectangle) => rectanglesOverlap(candidate.rect, rectangle)));

    if (!freeCandidates.length) {
      item.node.style.display = 'none';
      continue;
    }

    let target = null;
    for (const candidate of freeCandidates) {
      if (!placed.some((rectangle) => rectanglesOverlap(candidate.rect, rectangle))) {
        target = candidate;
        break;
      }
    }

    if (!target) target = freeCandidates[0];

    item.node.style.display = '';
    item.node.style.transform = target.transform;
    item.node.style.left = `${target.x}px`;
    item.node.style.top = `${target.y}px`;
    placed.push(target.rect);

    beamScreenToPoint.copy(item.position).sub(camera.position);
    if (beamScreenToPoint.dot(beamScreenForward) > 0) {
      beamScreenProjected.copy(item.position).project(camera);
      if (beamScreenProjected.z >= -1 && beamScreenProjected.z <= 1) {
        const anchorX = (beamScreenProjected.x * 0.5 + 0.5) * width;
        const anchorY = (-beamScreenProjected.y * 0.5 + 0.5) * height;
        if (anchorX >= 0 && anchorX <= width && anchorY >= 0 && anchorY <= height) {
          const badgeX = (target.rect.left + target.rect.right) / 2;
          const badgeY = (target.rect.top + target.rect.bottom) / 2;
          item.leader.setAttribute('x1', String(badgeX));
          item.leader.setAttribute('y1', String(badgeY));
          item.leader.setAttribute('x2', String(anchorX));
          item.leader.setAttribute('y2', String(anchorY));
          item.dot.setAttribute('cx', String(anchorX));
          item.dot.setAttribute('cy', String(anchorY));
          item.leader.style.display = '';
          item.dot.style.display = '';
        }
      }
    }
  }
}

