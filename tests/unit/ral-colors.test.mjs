import test from 'node:test';
import assert from 'node:assert/strict';
import { RAL_CLASSIC_COLORS } from '../../src/core/ral-colors.js';

test('RAL Classic palette contains all 217 colors with unique ids and hex values', () => {
  assert.ok(Array.isArray(RAL_CLASSIC_COLORS));
  assert.equal(RAL_CLASSIC_COLORS.length, 217, 'full RAL Classic palette');
  const ids = new Set();
  const colors = new Set();
  for (const option of RAL_CLASSIC_COLORS) {
    assert.match(option.id, /^ral\d{4}$/, `RAL id format: ${option.id}`);
    assert.match(option.label, /^RAL \d{4}$/, `RAL label format: ${option.label}`);
    assert.match(option.color, /^#[0-9a-f]{6}$/, `lowercase hex color: ${option.color}`);
    assert.ok(option.name && option.name.trim().length > 0, `${option.label} has a name`);
    ids.add(option.id);
    colors.add(option.color);
  }
  assert.equal(ids.size, 217, 'RAL ids are unique');
  assert.equal(colors.size, 217, 'RAL colors do not collide with each other');
  assert.ok(!colors.has('#4a5158'), 'RAL palette does not collide with the Epoxy swatch');
  assert.ok(!colors.has('#ffffff'), 'RAL palette does not collide with the White swatch');
  const codes = RAL_CLASSIC_COLORS.map((option) => option.id.slice(3));
  assert.equal(codes[0], '1000');
  assert.equal(codes[codes.length - 1], '9023');
  for (const code of ['1000', '2000', '3000', '4001', '5000', '6000', '7000', '8000', '9001']) {
    assert.ok(codes.includes(code), `contains RAL ${code}`);
  }
  for (const [code, hex] of [
    ['9006', '#c7d0da'],
    ['7016', '#383e42'],
    ['7001', '#8a8f8a'],
    ['9005', '#0a0a0a'],
    ['7026', '#374447'],
  ]) {
    const option = RAL_CLASSIC_COLORS.find((item) => item.id === `ral${code}`);
    assert.ok(option, `existing RAL ${code} entry is preserved`);
    assert.equal(option.color, hex, `existing RAL ${code} hex is preserved`);
  }
});
