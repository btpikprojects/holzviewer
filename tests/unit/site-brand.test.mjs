import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);

function read(path) {
  return readFileSync(new URL(path, root), 'utf8');
}

test('site branding uses ParkPlan Studio across the page and UI strings', () => {
  const html = read('index.html');
  assert.match(html, /<title>ParkPlan Studio — 3D /);
  assert.match(html, /class="brand" aria-label="ParkPlan Studio"/);
  assert.match(html, /<strong>ParkPlan Studio<\/strong>/);
  assert.ok(!html.includes('DAE Studio'), 'index.html should not keep the old DAE Studio brand');
  for (const path of [
    'src/app/20-layout-help.js',
    'src/app/80-elements-panel.js',
    'src/app/91-facade-mode.js',
  ]) {
    const source = read(path);
    assert.ok(source.includes('ParkPlan Studio'), `${path} should use ParkPlan Studio`);
    assert.ok(!source.includes('DAE Studio'), `${path} should not keep DAE Studio`);
  }
  assert.match(read('README.md'), /ParkPlan Studio/);
  assert.match(read('package.json'), /ParkPlan Studio/);
});
