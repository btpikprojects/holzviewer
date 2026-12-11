import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

const files = [
  'studio_small_03_1k.hdr',
  'studio_small_09_1k.hdr',
  'autumn_field_puresky_1k.hdr',
  'sunset_jhbcentral_1k.hdr',
];

for (const file of files) {
  test(`HDR asset ${file} is a valid Radiance file`, () => {
    const path = new URL(`../../assets/env/${file}`, import.meta.url);
    assert.ok(existsSync(path), `${file} is missing`);
    assert.ok(statSync(path).size > 500_000, `${file} is too small`);
    const head = readFileSync(path).subarray(0, 256).toString('ascii');
    assert.match(head, /^#\?RADIANCE\n/);
    assert.match(head, /FORMAT=32-bit_rle_rgbe/);
    assert.match(head, /-Y \d+ \+X \d+/);
  });
}
