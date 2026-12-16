import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createFacadePayload,
  normalizeFacadePayload,
} from '../../src/library/facade-payload.js';

const wall = {
  elementId: 'wandtrapezblech',
  origin: [0, 0.07, 0],
  axisX: [1, 0, 0],
  axisY: [0, 1, 0],
  axisZ: [0, 0, 1],
  width: 1.0839,
  height: 1,
  effectiveWidth: 1.035,
  count: 4,
  length: 4.2,
  bottomY: 0.07,
  color: '#c7d0da',
  offset: 0.07,
};

const roof = {
  kind: 'roof',
  elementId: 'trapezblech',
  origin: [0, 4.2, 0],
  axisX: [1, 0, 0],
  axisY: [0, 0.07, 1],
  axisZ: [0, -1, 0.07],
  width: 4.2,
  length: 8.4,
  bottomY: 4.2,
  sheetWidth: 1.0836,
  sheetHeight: 1,
  effectiveWidth: 1.035,
  gable: true,
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

test('creates and normalizes a wall and roof payload', () => {
  const payload = createFacadePayload({
    rows: [wall, roof],
    color: '#ffffff',
    offset: 0.08,
  });

  assert.equal(payload.schema, 1);
  assert.equal(payload.preserveBottoms, true);
  assert.equal(payload.color, '#ffffff');
  assert.equal(payload.offset, 0.08);
  assert.equal(payload.rows.length, 2);
  assert.equal(payload.rows[0].elementId, 'wandtrapezblech');
  assert.equal(payload.rows[0].count, 4);
  assert.equal(payload.rows[1].kind, 'roof');
  assert.equal(payload.rows[1].gable, true);
  assert.equal(payload.rows[1].sheetWidth, 1.0836);
});

test('returns a deep clone and drops unknown row fields', () => {
  const source = clone(wall);
  source.extra = 'drop me';
  const payload = createFacadePayload({ rows: [source] });

  assert.equal('extra' in payload.rows[0], false);
  source.origin[0] = 99;
  source.count = 1;
  assert.equal(payload.rows[0].origin[0], 0);
  assert.equal(payload.rows[0].count, 4);
});

test('falls back to a valid color and clamps the offset', () => {
  const invalidColor = createFacadePayload({ rows: [wall], color: 'red', offset: 99 });
  assert.equal(invalidColor.color, '#c7d0da');
  assert.equal(invalidColor.offset, 2);

  const negativeOffset = createFacadePayload({ rows: [wall], offset: -4 });
  assert.equal(negativeOffset.offset, 0);
});

test('rejects an empty facade', () => {
  assert.throws(
    () => normalizeFacadePayload({ schema: 1, rows: [] }),
    (error) => error.code === 'FACADE_EMPTY',
  );
});

test('normalizes the preserveBottoms flag for modern payloads', () => {
  const legacy = normalizeFacadePayload({ schema: 1, rows: [wall] });
  const modern = normalizeFacadePayload({ schema: 1, preserveBottoms: true, rows: [wall] });

  assert.equal(legacy.preserveBottoms, undefined);
  assert.equal(modern.preserveBottoms, true);
});

test('accepts far more than 500 rows', () => {
  const rows = Array.from({ length: 1200 }, (_, index) => {
    const row = clone(wall);
    row.elementId = `wall-${index}`;
    return row;
  });
  const payload = normalizeFacadePayload({ schema: 1, rows });
  assert.equal(payload.rows.length, 1200);
});

test('rejects non-finite coordinates', () => {
  const broken = clone(wall);
  broken.origin = [0, NaN, 0];
  assert.throws(
    () => normalizeFacadePayload({ schema: 1, rows: [broken] }),
    (error) => error.code === 'FACADE_INVALID',
  );
});

test('rejects a row without an element id', () => {
  const broken = clone(wall);
  delete broken.elementId;
  assert.throws(
    () => normalizeFacadePayload({ schema: 1, rows: [broken] }),
    (error) => error.code === 'FACADE_INVALID',
  );
});

test('rejects a row narrower than the minimum facade width', () => {
  const broken = clone(wall);
  broken.width = 0.01;
  assert.throws(
    () => normalizeFacadePayload({ schema: 1, rows: [broken] }),
    (error) => error.code === 'FACADE_INVALID',
  );
});

test('rejects a wall row without required wall fields', () => {
  for (const field of ['bottomY', 'count', 'effectiveWidth']) {
    const broken = clone(wall);
    delete broken[field];
    assert.throws(
      () => normalizeFacadePayload({ schema: 1, rows: [broken] }),
      (error) => error.code === 'FACADE_INVALID',
      field,
    );
  }
});

test('rejects a roof row without required roof fields', () => {
  for (const field of ['sheetWidth', 'sheetHeight', 'effectiveWidth', 'gable']) {
    const broken = clone(roof);
    delete broken[field];
    assert.throws(
      () => normalizeFacadePayload({ schema: 1, rows: [broken] }),
      (error) => error.code === 'FACADE_INVALID',
      field,
    );
  }
});

test('accepts a multi-megabyte facade payload', () => {
  const rows = Array.from({ length: 1200 }, (_, index) => {
    const row = clone(wall);
    row.elementId = `${index}-${'x'.repeat(2000)}`;
    return row;
  });
  const payload = normalizeFacadePayload({ schema: 1, rows });
  assert.equal(payload.rows.length, 1200);
});

test('rejects an unsupported schema', () => {
  assert.throws(
    () => normalizeFacadePayload({ schema: 2, rows: [wall] }),
    (error) => error.code === 'FACADE_UNSUPPORTED',
  );
});

test('keeps sorted, unique skipped sheet indices', () => {
  const payload = createFacadePayload({
    rows: [{ ...wall, skip: [3, 1, 3] }],
  });
  assert.deepEqual(payload.rows[0].skip, [1, 3]);
});

test('rejects invalid skipped sheet indices', () => {
  for (const skip of [[-1], [1.5], ['x'], '1']) {
    const broken = clone(wall);
    broken.skip = skip;
    assert.throws(
      () => normalizeFacadePayload({ schema: 1, rows: [broken] }),
      (error) => error.code === 'FACADE_INVALID',
    );
  }
});

test('keeps hidden row and sheet flags', () => {
  const payload = createFacadePayload({
    rows: [{ ...wall, hidden: true, hiddenSheets: [2, 0, 2] }],
  });
  assert.equal(payload.rows[0].hidden, true);
  assert.deepEqual(payload.rows[0].hiddenSheets, [0, 2]);
});

test('rejects invalid hidden sheet indices', () => {
  for (const hiddenSheets of [[-1], [1.5], ['x'], '1']) {
    const broken = clone(wall);
    broken.hiddenSheets = hiddenSheets;
    assert.throws(
      () => normalizeFacadePayload({ schema: 1, rows: [broken] }),
      (error) => error.code === 'FACADE_INVALID',
    );
  }
});

test('accepts old payloads without skip', () => {
  const payload = normalizeFacadePayload({ schema: 1, rows: [wall, roof] });
  assert.equal('skip' in payload.rows[0], false);
  assert.equal('skip' in payload.rows[1], false);
});

test('keeps a wall row bottom profile', () => {
  const bottomProfile = [
    { t: 0, y: 0.57 },
    { t: 5, y: 1.07 },
    { t: 9.4, y: 1.07 },
  ];
  const payload = createFacadePayload({
    rows: [{ ...wall, bottomProfile }],
  });
  assert.deepEqual(payload.rows[0].bottomProfile, bottomProfile);
});

test('keeps every manual wall cut plane', () => {
  const bottomProfile = [
    { t: 0, y: 1 },
    { t: 4, y: 1.4 },
  ];
  const cutPlanes = [
    { normal: [0, 0, 1], point: [0, 0, 0] },
    { normal: [0, 1, 0], point: [0, 3, 0] },
  ];
  const payload = createFacadePayload({
    rows: [{
      ...wall,
      bottomProfile,
      manualWall: true,
      manualHeight: 3.2,
      cutPlanes,
    }],
  });
  const row = payload.rows[0];
  assert.equal(row.manualWall, true);
  assert.equal(row.manualHeight, 3.2);
  assert.deepEqual(row.bottomProfile, bottomProfile);
  assert.deepEqual(row.cutPlanes, cutPlanes);
  assert.equal(row.cutPlane, undefined);
});

test('migrates a legacy manual wall cut plane', () => {
  const cutPlane = { normal: [0, 0, 1], point: [0, 0, 0] };
  const payload = createFacadePayload({
    rows: [{ ...wall, manualWall: true, cutPlane }],
  });
  assert.deepEqual(payload.rows[0].cutPlanes, [cutPlane]);
  assert.equal(payload.rows[0].cutPlane, undefined);
});

test('accepts an empty manual wall cut plane list', () => {
  const payload = createFacadePayload({
    rows: [{ ...wall, manualWall: true, cutPlanes: [] }],
  });
  assert.deepEqual(payload.rows[0].cutPlanes, undefined);
});

test('rejects a cut plane with a zero normal', () => {
  const broken = clone(wall);
  broken.cutPlanes = [{ normal: [0, 0, 0], point: [0, 0, 0] }];
  assert.throws(
    () => normalizeFacadePayload({ schema: 1, rows: [broken] }),
    (error) => error.code === 'FACADE_INVALID',
  );
});

test('keeps opening cuts on Wandtrapezblech and Trapezblech Dach rows', () => {
  const openingCuts = [{
    points: [[1, 1], [2.5, 1], [2.5, 2], [1, 2]],
  }];
  const wallPayload = createFacadePayload({
    rows: [{ ...wall, openingCuts }],
  });
  const roofPayload = createFacadePayload({
    rows: [{ ...roof, openingCuts }],
  });
  assert.deepEqual(wallPayload.rows[0].openingCuts, openingCuts);
  assert.deepEqual(roofPayload.rows[0].openingCuts, openingCuts);
});

test('accepts an empty opening cut list and omits it', () => {
  const payload = createFacadePayload({
    rows: [{ ...wall, openingCuts: [] }],
  });
  assert.equal(payload.rows[0].openingCuts, undefined);
});

test('keeps cut-wedge polygons on wall and roof rows', () => {
  const cutWedges = [{
    points: [[0, 0], [4, 0], [2, 2]],
  }];
  const wallPayload = createFacadePayload({
    rows: [{ ...wall, cutWedges }],
  });
  const roofPayload = createFacadePayload({
    rows: [{ ...roof, cutWedges }],
  });
  assert.deepEqual(wallPayload.rows[0].cutWedges, cutWedges);
  assert.deepEqual(roofPayload.rows[0].cutWedges, cutWedges);
});

test('rejects malformed cut-wedge polygons and unsupported rows', () => {
  for (const cutWedges of [
    [{ points: [[0, 0], [1, 0]] }],
    [{ points: [[0, 0], [1, 0], [1, 1, 0]] }],
    [{ points: [[0, 0], [1, 0], [1, Number.NaN]] }],
    [{ points: [[0, 0], [1, 0], [2, 0]] }],
    [null],
    'invalid',
  ]) {
    const broken = clone(wall);
    broken.cutWedges = cutWedges;
    assert.throws(
      () => normalizeFacadePayload({ schema: 1, rows: [broken] }),
      (error) => error.code === 'FACADE_INVALID',
    );
  }
  assert.throws(
    () => createFacadePayload({
      rows: [{ ...bsh1RotatableRow, cutWedges: [{ points: [[0, 0], [1, 0], [1, 1]] }] }],
    }),
    (error) => error.code === 'FACADE_INVALID',
  );
});

test('rejects malformed or unsupported opening cuts', () => {
  const validPoints = [[1, 1], [2, 1], [2, 2], [1, 2]];
  for (const openingCuts of [
    [{ points: validPoints.slice(0, 3) }],
    [{ points: [[1, 1, 0], [2, 1], [2, 2], [1, 2]] }],
    [{ points: [[1, Number.NaN], [2, 1], [2, 2], [1, 2]] }],
    [null],
    'invalid',
  ]) {
    const broken = clone(wall);
    broken.openingCuts = openingCuts;
    assert.throws(
      () => normalizeFacadePayload({ schema: 1, rows: [broken] }),
      (error) => error.code === 'FACADE_INVALID',
    );
  }
  const unsupported = {
    ...clone(wall),
    elementId: 'bsh4',
    openingCuts: [{ points: validPoints }],
  };
  assert.throws(
    () => normalizeFacadePayload({ schema: 1, rows: [unsupported] }),
    (error) => error.code === 'FACADE_INVALID',
  );
});

test('keeps manual roof offset and cut planes', () => {
  const cutPlanes = [
    { normal: [0, 1, 0], point: [0, 5, 0] },
    { normal: [1, 0, 0], point: [3, 0, 0] },
  ];
  const payload = createFacadePayload({
    rows: [{
      ...roof,
      manualRoof: true,
      manualOffset: -0.04,
      cutPlanes,
    }],
  });
  const row = payload.rows[0];
  assert.equal(row.manualRoof, true);
  assert.equal(row.manualOffset, -0.04);
  assert.deepEqual(row.cutPlanes, cutPlanes);
});

test('creates a blende panel payload with the board height', () => {
  const payload = createFacadePayload({
    rows: [{
      kind: 'blende',
      elementId: 'bsh4',
      origin: [0, 3.2, 0.125],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.1293,
      height: 1,
      rowHeight: 0.44,
      effectiveWidth: 1.0804,
      count: 7,
      length: 7,
      bottomY: 3.2,
      color: '#383e42',
      offset: 0,
    }],
  });
  assert.equal(payload.rows[0].kind, 'blende');
  assert.equal(payload.rows[0].elementId, 'bsh4');
  assert.equal(payload.rows[0].rowHeight, 0.44);
  assert.equal(payload.rows[0].count, 7);
  assert.equal(payload.rows[0].width, 1.1293);
  assert.equal(payload.rows[0].effectiveWidth, 1.0804);
});

test('creates a BSH1 strip payload with a bottom offset', () => {
  const payload = createFacadePayload({
    rows: [{
      kind: 'blende',
      elementId: 'bsh1',
      strip: true,
      origin: [0, 3.2, 0.125],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 3.55,
      height: 0.1219,
      rowHeight: 0.1219,
      effectiveWidth: 3.43,
      count: 2,
      length: 6.16,
      bottomY: 3.2,
      color: '#383e42',
      offset: -0.02,
      cutPlanes: [{ normal: [0, 1, 0], point: [0, 3, 0] }],
    }],
  });
  const row = payload.rows[0];
  assert.equal(row.kind, 'blende');
  assert.equal(row.elementId, 'bsh1');
  assert.equal(row.cutPlanes?.length, 1);
  assert.equal(row.strip, true);
  assert.equal(row.width, 3.55);
  assert.equal(row.effectiveWidth, 3.43);
  assert.equal(row.rowHeight, 0.1219);
  assert.equal(row.count, 2);
  assert.equal(row.offset, -0.02);
});

const bsh1RotatableRow = {
  kind: 'blende',
  elementId: 'bsh1',
  strip: true,
  origin: [0, 3.2, 0.125],
  axisX: [1, 0, 0],
  axisY: [0, 1, 0],
  axisZ: [0, 0, 1],
  width: 3.55,
  height: 0.1219,
  rowHeight: 0.1219,
  effectiveWidth: 3.43,
  count: 2,
  length: 6.16,
  bottomY: 3.2,
  color: '#383e42',
  offset: -0.02,
};

test('round-trips and normalizes an optional row rotation', () => {
  const payload = createFacadePayload({
    rows: [{ ...bsh1RotatableRow, rotation: [0, 0, 0, 2] }],
  });
  assert.deepEqual(payload.rows[0].rotation, [0, 0, 0, 1]);
});

test('omits rotation when an old row has none', () => {
  const payload = createFacadePayload({ rows: [{ ...bsh1RotatableRow }] });
  assert.equal('rotation' in payload.rows[0], false);
});

test('round-trips an optional row rotation pivot', () => {
  const payload = createFacadePayload({
    rows: [{
      ...bsh1RotatableRow,
      rotation: [0, 0, 0, 1],
      rotationPivot: [1.5, 2.5, 3.5],
    }],
  });
  assert.deepEqual(payload.rows[0].rotationPivot, [1.5, 2.5, 3.5]);
});

test('rejects a malformed row rotation pivot', () => {
  assert.throws(() => createFacadePayload({
    rows: [{ ...bsh1RotatableRow, rotationPivot: [1, 2] }],
  }), /rotationPivot/);
  assert.throws(() => createFacadePayload({
    rows: [{ ...bsh1RotatableRow, rotationPivot: [1, 2, Number.NaN] }],
  }), /rotationPivot/);
});

test('rejects malformed row rotations', () => {
  assert.throws(() => createFacadePayload({
    rows: [{ ...bsh1RotatableRow, rotation: [0, 0, 1] }],
  }), /rotation/);
  assert.throws(() => createFacadePayload({
    rows: [{ ...bsh1RotatableRow, rotation: [0, 0, 0, Number.NaN] }],
  }), /rotation/);
  assert.throws(() => createFacadePayload({
    rows: [{ ...bsh1RotatableRow, rotation: [0, 0, 0, 0] }],
  }), /rotation/);
});

test('creates a BSH3 cap payload', () => {
  const payload = createFacadePayload({
    rows: [{
      kind: 'blende',
      elementId: 'bsh3',
      strip: true,
      cap: true,
      origin: [0, 3.64, 0.06],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 3.55,
      height: 0.13,
      rowHeight: 0.13,
      effectiveWidth: 3.45,
      count: 2,
      length: 6.6,
      bottomY: 3.51,
      color: '#383e42',
      offset: 0,
    }],
  });
  const row = payload.rows[0];
  assert.equal(row.kind, 'blende');
  assert.equal(row.elementId, 'bsh3');
  assert.equal(row.strip, true);
  assert.equal(row.cap, true);
  assert.equal(row.width, 3.55);
  assert.equal(row.effectiveWidth, 3.45);
  assert.equal(row.rowHeight, 0.13);
  assert.equal(row.count, 2);
  assert.equal(row.origin[1], 3.64);
});

test('creates a BSH2 underlay payload', () => {
  const payload = createFacadePayload({
    rows: [{
      kind: 'blende',
      elementId: 'bsh2',
      strip: true,
      cap: true,
      under: true,
      origin: [0, 3.548, 15.769],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 3.55,
      height: 0.0191,
      rowHeight: 0.0191,
      effectiveWidth: 3.45,
      count: 2,
      length: 6.16,
      bottomY: 3.5289,
      color: '#383e42',
      offset: -0.022,
    }],
  });
  const row = payload.rows[0];
  assert.equal(row.kind, 'blende');
  assert.equal(row.elementId, 'bsh2');
  assert.equal(row.cap, true);
  assert.equal(row.under, true);
  assert.equal(row.offset, -0.022);
  assert.equal(row.rowHeight, 0.0191);
});

test('creates a Detail 1 frame row payload', () => {
  const payload = createFacadePayload({
    rows: [{
      kind: 'blende',
      elementId: 'detail1-blende',
      strip: true,
      cap: true,
      detail: true,
      origin: [0, 2.999, 0.04],
      axisX: [1, 0, 0],
      axisY: [0, 0, -1],
      axisZ: [0, 1, 0],
      width: 1,
      height: 0.071,
      rowHeight: 0.071,
      effectiveWidth: 1,
      count: 1,
      length: 0.55,
      bottomY: 2.999,
      color: '#383e42',
      offset: 0,
    }],
  });
  const row = payload.rows[0];
  assert.equal(row.kind, 'blende');
  assert.equal(row.elementId, 'detail1-blende');
  assert.equal(row.detail, true);
  assert.equal(row.cap, true);
  assert.equal(row.strip, true);
});

test('keeps the stretch flag on a Detail 1 span row', () => {
  const payload = createFacadePayload({
    rows: [{
      kind: 'blende',
      elementId: 'detail1-span',
      strip: true,
      cap: true,
      detail: true,
      stretch: true,
      origin: [4.35, 3, 0.031],
      axisX: [-1, 0, 0],
      axisY: [0, 0, -1],
      axisZ: [0, -1, 0],
      width: 1,
      height: 0.071,
      rowHeight: 0.071,
      effectiveWidth: 1,
      count: 1,
      length: 2.9,
      bottomY: 3,
      color: '#383e42',
      offset: 0,
    }],
  });
  const row = payload.rows[0];
  assert.equal(row.elementId, 'detail1-span');
  assert.equal(row.stretch, true);
  assert.equal(row.count, 1);
});

test('keeps the detail group key and label', () => {
  const payload = createFacadePayload({
    rows: [{
      kind: 'blende',
      elementId: 'detail4',
      strip: true,
      cap: true,
      detail: true,
      detailKey: 'detail4',
      detailLabel: 'Detail 4',
      stretch: true,
      swapLegs: true,
      origin: [0.03, -0.01, 0.041],
      axisX: [0, 1, 0],
      axisY: [0, 0, 1],
      axisZ: [0, 0, 1],
      width: 1,
      height: 0.061,
      rowHeight: 0.061,
      effectiveWidth: 1,
      count: 1,
      length: 3.01,
      bottomY: -0.01,
      color: '#383e42',
      offset: 0,
    }],
  });
  const row = payload.rows[0];
  assert.equal(row.detailKey, 'detail4');
  assert.equal(row.detailLabel, 'Detail 4');
  assert.equal(row.swapLegs, true);
});

test('rejects a blende row without the board height', () => {
  const row = {
    kind: 'blende',
    elementId: 'bsh4',
    origin: [0, 3.2, 0.125],
    axisX: [1, 0, 0],
    axisY: [0, 1, 0],
    axisZ: [0, 0, 1],
    width: 1.1293,
    height: 1,
    effectiveWidth: 1.0804,
    count: 7,
    length: 7,
    bottomY: 3.2,
    color: '#383e42',
    offset: 0,
  };
  assert.throws(
    () => normalizeFacadePayload({ schema: 1, rows: [row] }),
    (error) => error.code === 'FACADE_INVALID',
  );
});

test('normalizes gateColors on a blende row and drops invalid entries', () => {
  const row = {
    kind: 'blende',
    elementId: 'gates',
    origin: [-1.54, 0.2, -0.02],
    axisX: [1, 0, 0],
    axisY: [0, 1, 0],
    axisZ: [0, 0, 1],
    width: 3.08,
    height: 2.8,
    effectiveWidth: 3.08,
    rowHeight: 2.8,
    count: 1,
    length: 3.08,
    bottomY: 0.2,
    color: '#383e42',
    offset: 0,
    strip: true,
    cap: true,
    gateColors: {
      Elements: '#C7D0DA',
      Elements_White: '#8A8F8A',
      Gates: 'bad',
      Keyhole: '#4A5158',
      ' ': '#ffffff',
    },
  };
  const payload = normalizeFacadePayload({ schema: 1, rows: [row] });
  assert.equal(payload.rows[0].elementId, 'gates');
  assert.equal(payload.rows[0].rowHeight, 2.8);
  assert.deepEqual(payload.rows[0].gateColors, {
    Elements: '#c7d0da',
    Elements_White: '#8a8f8a',
    Keyhole: '#4a5158',
  });
});

test('creates a base profile payload with overlap and curb profile', () => {
  const bottomProfile = [
    { t: 0, y: 0.5 },
    { t: 4.8, y: 0.5 },
    { t: 4.801, y: 1 },
    { t: 9.4, y: 1 },
  ];
  const payload = createFacadePayload({
    rows: [{
      kind: 'base',
      elementId: 'sockelprofil-giebelwand-standard',
      origin: [0, 0.5, 0],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 4.5,
      length: 9.4,
      bottomY: 0.5,
      overlap: 0.21,
      seatOffset: -0.034,
      curbBottomY: 0.5,
      color: '#383e42',
      offset: 0,
      bottomProfile,
      cutPlanes: [{ normal: [0, 1, 0], point: [0, 1, 0] }],
    }],
  });
  assert.equal(payload.rows[0].kind, 'base');
  assert.equal(payload.rows[0].cutPlanes?.length, 1);
  assert.equal(payload.rows[0].overlap, 0.21);
  assert.equal(payload.rows[0].width, 4.5);
  assert.equal(payload.rows[0].seatOffset, -0.034);
  assert.equal(payload.rows[0].curbBottomY, 0.5);
  assert.deepEqual(payload.rows[0].bottomProfile, bottomProfile);
});
