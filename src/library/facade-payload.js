export const FACADE_SCHEMA = 1;
// The row count is intentionally unbounded: large roofs legitimately need
// thousands of rows. The byte guard only protects the library from a runaway
// payload; it is far above any real facade project.
export const MAX_FACADE_BYTES = 50 * 1024 * 1024;

const DEFAULT_COLOR = '#c7d0da';
const DEFAULT_OFFSET = 0.07;
const MAX_OFFSET = 2;
const MIN_SIZE = 0.05;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

export class FacadePayloadError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'FacadePayloadError';
    this.code = code;
  }
}

/**
 * Builds the small, versioned payload that a facade project stores in the
 * library catalog. Only fields the facade builder reads are kept.
 */
export function createFacadePayload({
  rows,
  color = DEFAULT_COLOR,
  offset = DEFAULT_OFFSET,
  preserveBottoms = true,
  model = null,
  sidewalks = null,
} = {}) {
  return normalizeFacadePayload({
    schema: FACADE_SCHEMA,
    preserveBottoms,
    color,
    offset,
    rows,
    ...(model ? { model } : {}),
    ...(Array.isArray(sidewalks) && sidewalks.length ? { sidewalks } : {}),
  });
}

export function normalizeFacadePayload(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw invalid('The facade payload must be an object.');
  }

  const schema = value.schema == null ? FACADE_SCHEMA : Number(value.schema);
  if (schema !== FACADE_SCHEMA) {
    throw new FacadePayloadError(
      'FACADE_UNSUPPORTED',
      `Unsupported facade schema: ${String(value.schema)}.`,
    );
  }

  if (!Array.isArray(value.rows)) {
    throw invalid('The facade rows must be an array.');
  }
  const sidewalks = normalizeSidewalks(value.sidewalks);
  if (!value.rows.length && !sidewalks.length) {
    throw new FacadePayloadError('FACADE_EMPTY', 'A facade project needs at least one row.');
  }
  const payload = {
    schema: FACADE_SCHEMA,
    color: normalizeColor(value.color),
    offset: normalizeOffset(value.offset),
    rows: value.rows.map((row, index) => normalizeRow(row, index)),
  };
  if (value.preserveBottoms === true) payload.preserveBottoms = true;
  const model = normalizeModelState(value.model);
  if (model) payload.model = model;
  if (sidewalks.length) payload.sidewalks = sidewalks;

  const bytes = new TextEncoder().encode(JSON.stringify(payload)).length;
  if (bytes > MAX_FACADE_BYTES) {
    throw new FacadePayloadError(
      'FACADE_TOO_LARGE',
      `The facade payload is ${bytes} bytes; the maximum is ${MAX_FACADE_BYTES}.`,
    );
  }

  return payload;
}

function normalizeRow(value, index) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw invalid(`Facade row ${index} must be an object.`);
  }

  const isRoof = value.kind === 'roof';
  const isBase = value.kind === 'base';
  const isBlende = value.kind === 'blende';
  if (value.kind != null && !isRoof && !isBase && !isBlende) {
    throw invalid(`Facade row ${index} has an unsupported kind.`);
  }

  const elementId = typeof value.elementId === 'string' ? value.elementId.trim() : '';
  if (!elementId) {
    throw invalid(`Facade row ${index} has no element id.`);
  }

  const row = {
    elementId,
    origin: normalizeVector(value.origin, `row ${index} origin`),
    axisX: normalizeVector(value.axisX, `row ${index} axisX`),
    axisY: normalizeVector(value.axisY, `row ${index} axisY`),
    axisZ: normalizeVector(value.axisZ, `row ${index} axisZ`),
    width: normalizeSize(value.width, `row ${index} width`),
    length: normalizeSize(value.length, `row ${index} length`),
    bottomY: normalizeFinite(value.bottomY, `row ${index} bottomY`),
    color: normalizeColor(value.color),
    offset: normalizeOffset(value.offset, value.kind === 'blende'),
  };

  const rotation = normalizeRotation(value.rotation, `row ${index}`);
  if (rotation) row.rotation = rotation;
  const rotationPivot = normalizeRotationPivot(value.rotationPivot, `row ${index}`);
  if (rotationPivot) row.rotationPivot = rotationPivot;

  const skip = normalizeSkip(value.skip, `row ${index} skip`);
  if (skip.length) row.skip = skip;

  if (value.hidden === true) row.hidden = true;
  const hiddenSheets = normalizeSkip(value.hiddenSheets, `row ${index} hiddenSheets`);
  if (hiddenSheets.length) row.hiddenSheets = hiddenSheets;
  if (value.gateColors && typeof value.gateColors === 'object' && !Array.isArray(value.gateColors)) {
    const gateColors = {};
    for (const [key, color] of Object.entries(value.gateColors)) {
      if (!key.trim() || typeof color !== 'string' || !COLOR_PATTERN.test(color)) continue;
      gateColors[key.trim()] = color.toLowerCase();
    }
    if (Object.keys(gateColors).length) row.gateColors = gateColors;
  }

  if (isRoof) {
    row.kind = 'roof';
    row.sheetWidth = normalizePositive(value.sheetWidth, `row ${index} sheetWidth`);
    row.sheetHeight = normalizePositive(value.sheetHeight, `row ${index} sheetHeight`);
    row.effectiveWidth = normalizePositive(value.effectiveWidth, `row ${index} effectiveWidth`);
    if (typeof value.gable !== 'boolean') {
      throw invalid(`Facade row ${index} has no gable flag.`);
    }
    row.gable = value.gable;
    if (value.manualRoof === true) row.manualRoof = true;
    if (value.manualOffset != null) {
      row.manualOffset = normalizeFinite(value.manualOffset, `row ${index} manualOffset`);
    }
    const roofCutPlanes = normalizeCutPlanes(value, `row ${index}`);
    if (roofCutPlanes.length) row.cutPlanes = roofCutPlanes;
    const roofOpeningCuts = normalizeOpeningCuts(
      value,
      `row ${index}`,
      value.elementId === 'trapezblech',
    );
    if (roofOpeningCuts.length) row.openingCuts = roofOpeningCuts;
    const roofCutWedges = normalizeCutWedges(value, `row ${index}`, true);
    if (roofCutWedges.length) row.cutWedges = roofCutWedges;
    return row;
  }

  if (isBase) {
    row.kind = 'base';
    const overlap = value.overlap == null
      ? 0.21
      : normalizeFinite(value.overlap, `row ${index} overlap`);
    if (!(overlap > 0) || overlap >= row.width) {
      throw invalid(`Facade row ${index} has an invalid profile overlap.`);
    }
    row.overlap = overlap;
    if (value.seatOffset != null) {
      row.seatOffset = normalizeFinite(value.seatOffset, `row ${index} seatOffset`);
    }
    if (value.curbBottomY != null) {
      row.curbBottomY = normalizeFinite(value.curbBottomY, `row ${index} curbBottomY`);
    }
    if (value.height != null) {
      row.height = normalizePositive(value.height, `row ${index} height`);
    }
    const bottomProfile = normalizeBottomProfile(value.bottomProfile, `row ${index} bottomProfile`);
    if (bottomProfile) row.bottomProfile = bottomProfile;
    const baseCutPlanes = normalizeCutPlanes(value, `row ${index}`);
    if (baseCutPlanes.length) row.cutPlanes = baseCutPlanes;
    normalizeOpeningCuts(value, `row ${index}`, false);
    normalizeCutWedges(value, `row ${index}`, false);
    return row;
  }

  if (isBlende) {
    row.kind = 'blende';
    const count = Number(value.count);
    if (!Number.isInteger(count) || count < 1 || count > 200) {
      throw invalid(`Facade row ${index} has an invalid sheet count.`);
    }
    row.count = count;
    row.effectiveWidth = normalizePositive(value.effectiveWidth, `row ${index} effectiveWidth`);
    row.rowHeight = normalizePositive(value.rowHeight, `row ${index} rowHeight`);
    if (value.strip === true) row.strip = true;
    if (value.cap === true) row.cap = true;
    if (value.under === true) row.under = true;
    if (value.detail === true) row.detail = true;
    if (typeof value.detailKey === 'string' && value.detailKey.trim()) {
      row.detailKey = value.detailKey.trim();
    }
    if (typeof value.detailLabel === 'string' && value.detailLabel.trim()) {
      row.detailLabel = value.detailLabel.trim();
    }
    if (value.stretch === true) row.stretch = true;
    if (value.swapLegs === true || value.extendShortLeg === true) row.swapLegs = true;
    if (value.centeredTopCap === true) row.centeredTopCap = true;
    if (value.sheetTrim === true) row.sheetTrim = true;
    if (value.flipCap === true) row.flipCap = true;
    if (value.height != null) {
      row.height = normalizePositive(value.height, `row ${index} height`);
    }
    if (value.cornerBendAngle != null) {
      const bend = normalizeFinite(value.cornerBendAngle, `row ${index} cornerBendAngle`);
      if (Math.abs(bend) > 1e-6) row.cornerBendAngle = bend;
    }
    if (value.capBendPos != null) {
      const bend = normalizeFinite(value.capBendPos, `row ${index} capBendPos`);
      if (Math.abs(bend) > 1e-6) row.capBendPos = bend;
    }
    if (value.capBendNeg != null) {
      const bend = normalizeFinite(value.capBendNeg, `row ${index} capBendNeg`);
      if (Math.abs(bend) > 1e-6) row.capBendNeg = bend;
    }
    const blendeCutPlanes = normalizeCutPlanes(value, `row ${index}`);
    if (blendeCutPlanes.length) row.cutPlanes = blendeCutPlanes;
    normalizeOpeningCuts(value, `row ${index}`, false);
    normalizeCutWedges(value, `row ${index}`, false);
    return row;
  }

  const count = Number(value.count);
  if (!Number.isInteger(count) || count < 1 || count > 200) {
    throw invalid(`Facade row ${index} has an invalid sheet count.`);
  }
  row.count = count;
  row.effectiveWidth = normalizePositive(value.effectiveWidth, `row ${index} effectiveWidth`);

  if (value.height != null) {
    row.height = normalizePositive(value.height, `row ${index} height`);
  }

  const bottomProfile = normalizeBottomProfile(value.bottomProfile, `row ${index} bottomProfile`);
  if (bottomProfile) row.bottomProfile = bottomProfile;
  if (value.manualWall === true) row.manualWall = true;
  if (value.manualHeight != null) {
    row.manualHeight = normalizePositive(value.manualHeight, `row ${index} manualHeight`);
  }
  const cutPlanes = normalizeCutPlanes(value, `row ${index}`);
  if (cutPlanes.length) row.cutPlanes = cutPlanes;
  const openingCuts = normalizeOpeningCuts(
    value,
    `row ${index}`,
    value.elementId === 'wandtrapezblech',
  );
  if (openingCuts.length) row.openingCuts = openingCuts;
  const cutWedges = normalizeCutWedges(value, `row ${index}`, true);
  if (cutWedges.length) row.cutWedges = cutWedges;
  return row;
}

function normalizeRotation(value, label) {
  if (value == null) return null;
  if (!Array.isArray(value) || value.length !== 4) {
    throw invalid(`Facade ${label} rotation must have four components.`);
  }
  const quaternion = value.map((entry, component) => (
    normalizeFinite(entry, `${label} rotation[${component}]`)
  ));
  const length = Math.hypot(...quaternion);
  if (!(length > 1e-8)) {
    throw invalid(`Facade ${label} rotation must have a length.`);
  }
  return quaternion.map((entry) => entry / length);
}

function normalizeRotationPivot(value, label) {
  if (value == null) return null;
  if (!Array.isArray(value) || value.length !== 3) {
    throw invalid(`Facade ${label} rotationPivot must have three coordinates.`);
  }
  return value.map((entry, component) => (
    normalizeFinite(entry, `${label} rotationPivot[${component}]`)
  ));
}

function normalizeOpeningCuts(value, label, supported) {
  if (value.openingCuts == null) return [];
  if (!Array.isArray(value.openingCuts)) {
    throw invalid(`Facade ${label} openingCuts must be an array.`);
  }
  if (!value.openingCuts.length) return [];
  if (!supported) {
    throw invalid(`Facade ${label} does not support openingCuts.`);
  }
  if (value.openingCuts.length > 200) {
    throw invalid(`Facade ${label} openingCuts has too many openings.`);
  }
  return value.openingCuts.map((opening, openingIndex) => {
    const openingLabel = `${label} openingCuts[${openingIndex}]`;
    if (!opening || typeof opening !== 'object' || Array.isArray(opening)) {
      throw invalid(`Facade ${openingLabel} must be an object.`);
    }
    if (!Array.isArray(opening.points) || opening.points.length !== 4) {
      throw invalid(`Facade ${openingLabel} must have four points.`);
    }
    return {
      points: opening.points.map((point, pointIndex) => {
        if (!Array.isArray(point) || point.length !== 2) {
          throw invalid(`Facade ${openingLabel} point ${pointIndex} must have two coordinates.`);
        }
        return [
          normalizeFinite(point[0], `${openingLabel} point ${pointIndex} t`),
          normalizeFinite(point[1], `${openingLabel} point ${pointIndex} y`),
        ];
      }),
    };
  });
}

function normalizeCutWedges(value, label, supported) {
  if (value.cutWedges == null) return [];
  if (!Array.isArray(value.cutWedges)) {
    throw invalid(`Facade ${label} cutWedges must be an array.`);
  }
  if (!value.cutWedges.length) return [];
  if (!supported) throw invalid(`Facade ${label} does not support cutWedges.`);
  if (value.cutWedges.length > 200) {
    throw invalid(`Facade ${label} cutWedges has too many wedges.`);
  }
  return value.cutWedges.map((wedge, wedgeIndex) => {
    const wedgeLabel = `${label} cutWedges[${wedgeIndex}]`;
    if (!wedge || typeof wedge !== 'object' || Array.isArray(wedge)) {
      throw invalid(`Facade ${wedgeLabel} must be an object.`);
    }
    if (!Array.isArray(wedge.points) || wedge.points.length < 3 || wedge.points.length > 16) {
      throw invalid(`Facade ${wedgeLabel} must have 3 to 16 points.`);
    }
    const points = wedge.points.map((point, pointIndex) => {
      if (!Array.isArray(point) || point.length !== 2) {
        throw invalid(`Facade ${wedgeLabel} point ${pointIndex} must have two coordinates.`);
      }
      return [
        normalizeFinite(point[0], `${wedgeLabel} point ${pointIndex} t`),
        normalizeFinite(point[1], `${wedgeLabel} point ${pointIndex} y`),
      ];
    });
    let area = 0;
    for (let index = 0; index < points.length; index += 1) {
      const a = points[index];
      const b = points[(index + 1) % points.length];
      area += a[0] * b[1] - b[0] * a[1];
    }
    if (Math.abs(area) < 1e-8) {
      throw invalid(`Facade ${wedgeLabel} must have a non-zero area.`);
    }
    return { points };
  });
}

function normalizeCutPlanes(value, label) {
  if (Array.isArray(value.cutPlanes)) {
    return value.cutPlanes.map((plane, planeIndex) => (
      normalizeCutPlane(plane, `${label} cutPlanes[${planeIndex}]`)
    ));
  }
  if (value.cutPlane != null) {
    return [normalizeCutPlane(value.cutPlane, `${label} cutPlane`)];
  }
  return [];
}

function normalizeCutPlane(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw invalid(`Facade ${label} must be an object.`);
  }
  const normal = normalizeVector(value.normal, `${label} normal`);
  const length = Math.hypot(normal[0], normal[1], normal[2]);
  if (!(length >= 0.5)) {
    throw invalid(`Facade ${label} normal must have a length.`);
  }
  return {
    normal: normal.map((entry) => entry / length),
    point: normalizeVector(value.point, `${label} point`),
  };
}

function normalizeBottomProfile(value, label) {
  if (value == null) return null;
  if (!Array.isArray(value) || value.length < 2 || value.length > 2000) {
    throw invalid(`Facade ${label} must be an array of at least two points.`);
  }

  const points = value.map((point, pointIndex) => {
    if (!point || typeof point !== 'object' || Array.isArray(point)) {
      throw invalid(`Facade ${label} point ${pointIndex} must be an object.`);
    }
    return {
      t: normalizeFinite(point.t, `${label} point ${pointIndex} t`),
      y: normalizeFinite(point.y, `${label} point ${pointIndex} y`),
    };
  });
  points.sort((a, b) => a.t - b.t);

  const unique = [];
  for (const point of points) {
    const previous = unique[unique.length - 1];
    if (previous && Math.abs(point.t - previous.t) < 1e-6) unique[unique.length - 1] = point;
    else unique.push(point);
  }
  if (unique.length < 2) {
    throw invalid(`Facade ${label} must have at least two distinct positions.`);
  }
  return unique;
}

function normalizeVector(value, label) {
  if (!Array.isArray(value) || value.length !== 3) {
    throw invalid(`Facade ${label} must have three coordinates.`);
  }
  return value.map((entry) => normalizeFinite(entry, `${label} component`));
}

function normalizeSkip(value, label) {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    throw invalid(`Facade ${label} must be an array.`);
  }

  const indexes = new Set();
  for (const entry of value) {
    const index = Number(entry);
    if (!Number.isInteger(index) || index < 0) {
      throw invalid(`Facade ${label} must contain non-negative integers.`);
    }
    indexes.add(index);
  }

  return [...indexes].sort((a, b) => a - b);
}

function normalizeFinite(value, label) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw invalid(`Facade ${label} must be a finite number.`);
  }
  return number;
}

function normalizePositive(value, label) {
  const number = normalizeFinite(value, label);
  if (number <= 0) {
    throw invalid(`Facade ${label} must be positive.`);
  }
  return number;
}

function normalizeSize(value, label) {
  const number = normalizeFinite(value, label);
  if (number < MIN_SIZE) {
    throw invalid(`Facade ${label} must be at least ${MIN_SIZE}.`);
  }
  return number;
}

function normalizeColor(value) {
  return typeof value === 'string' && COLOR_PATTERN.test(value)
    ? value.toLowerCase()
    : DEFAULT_COLOR;
}

function normalizeOffset(value, allowNegative = false) {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_OFFSET;
  const minimum = allowNegative ? -MAX_OFFSET : 0;
  return Math.min(MAX_OFFSET, Math.max(minimum, number));
}

function normalizeSidewalks(value) {
  if (!Array.isArray(value)) return [];
  const result = [];
  for (const item of value.slice(0, 500)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const point = (raw) => (
      Array.isArray(raw) && raw.length === 3 && raw.every((entry) => Number.isFinite(Number(entry)))
        ? raw.map(Number)
        : null
    );
    const a = point(item.a);
    const b = point(item.b);
    if (!a || !b) continue;
    const width = Number(item.width);
    if (!Number.isFinite(width) || width < 0.05) continue;
    let normal = null;
    if (Array.isArray(item.normal) && item.normal.length === 3
      && Number.isFinite(Number(item.normal[0])) && Number.isFinite(Number(item.normal[2]))) {
      const nx = Number(item.normal[0]);
      const nz = Number(item.normal[2]);
      const length = Math.hypot(nx, nz);
      if (length > 1e-6) normal = [nx / length, 0, nz / length];
    }
    if (!normal) {
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const length = Math.hypot(dx, dz);
      if (!(length > 1e-6)) continue;
      normal = [-dz / length, 0, dx / length];
    }
    result.push({
      a,
      b,
      width: Math.min(100, width),
      normal,
      ...(item.hidden === true ? { hidden: true } : {}),
    });
  }
  return result;
}

function normalizeModelState(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const groups = [];
  if (Array.isArray(value.groups)) {
    for (const item of value.groups.slice(0, 500)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const key = typeof item.key === 'string' ? item.key.slice(0, 500) : '';
      const label = typeof item.label === 'string' ? item.label.slice(0, 200) : '';
      if (!key && !label) continue;
      const shader = normalizeModelShader(item.shader);
      if (!shader) continue;
      groups.push({ key, label, shader });
    }
  }
  const hiddenElements = [];
  if (Array.isArray(value.hiddenElements)) {
    for (const item of value.hiddenElements.slice(0, 5000)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const group = typeof item.group === 'string' ? item.group.slice(0, 500) : '';
      const groupLabel = typeof item.groupLabel === 'string' ? item.groupLabel.slice(0, 200) : '';
      const name = typeof item.name === 'string' ? item.name.slice(0, 300) : '';
      const displayName = typeof item.displayName === 'string' ? item.displayName.slice(0, 300) : '';
      if (!name && !displayName) continue;
      hiddenElements.push({ group, groupLabel, name, displayName });
    }
  }
  if (!groups.length && !hiddenElements.length) return null;
  return { groups, hiddenElements };
}

function normalizeModelShader(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const preset = typeof value.preset === 'string' && value.preset.trim()
    ? value.preset.trim().slice(0, 80)
    : 'original';
  if (preset === 'original') return null;
  const clamp = (raw, min, max, fallback) => {
    const number = Number(raw);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, number));
  };
  const roughnessValue = Number(value.roughness);
  const roughness = value.roughness == null || !Number.isFinite(roughnessValue)
    ? null
    : Math.min(1, Math.max(0, roughnessValue));
  return {
    preset,
    scale: clamp(value.scale, 0.25, 4, 1),
    contrast: clamp(value.contrast, 0, 1, 0.65),
    seed: Math.round(clamp(value.seed, 1, 24, 3)),
    roughness,
    color: typeof value.color === 'string' && COLOR_PATTERN.test(value.color)
      ? value.color.toLowerCase()
      : '#b08968',
    imperfection: clamp(value.imperfection, 0, 1, 0),
  };
}

function invalid(message) {
  return new FacadePayloadError('FACADE_INVALID', message);
}
