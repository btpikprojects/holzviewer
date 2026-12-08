export const FACADE_SCHEMA = 1;
export const MAX_FACADE_ROWS = 200;
export const MAX_FACADE_BYTES = 300_000;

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
} = {}) {
  return normalizeFacadePayload({
    schema: FACADE_SCHEMA,
    color,
    offset,
    rows,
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
  if (!value.rows.length) {
    throw new FacadePayloadError('FACADE_EMPTY', 'A facade project needs at least one row.');
  }
  if (value.rows.length > MAX_FACADE_ROWS) {
    throw new FacadePayloadError(
      'FACADE_TOO_MANY_ROWS',
      `A facade project can have at most ${MAX_FACADE_ROWS} rows.`,
    );
  }

  const payload = {
    schema: FACADE_SCHEMA,
    color: normalizeColor(value.color),
    offset: normalizeOffset(value.offset),
    rows: value.rows.map((row, index) => normalizeRow(row, index)),
  };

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
  if (value.kind != null && !isRoof) {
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
    offset: normalizeOffset(value.offset),
  };

  const skip = normalizeSkip(value.skip, `row ${index} skip`);
  if (skip.length) row.skip = skip;

  if (isRoof) {
    row.kind = 'roof';
    row.sheetWidth = normalizePositive(value.sheetWidth, `row ${index} sheetWidth`);
    row.sheetHeight = normalizePositive(value.sheetHeight, `row ${index} sheetHeight`);
    row.effectiveWidth = normalizePositive(value.effectiveWidth, `row ${index} effectiveWidth`);
    if (typeof value.gable !== 'boolean') {
      throw invalid(`Facade row ${index} has no gable flag.`);
    }
    row.gable = value.gable;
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
  return row;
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

function normalizeOffset(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_OFFSET;
  return Math.min(MAX_OFFSET, Math.max(0, number));
}

function invalid(message) {
  return new FacadePayloadError('FACADE_INVALID', message);
}
