import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildProjectLink, readProjectLink } from '../../src/core/share-link.js';

test('buildProjectLink adds and replaces the project parameter', () => {
  assert.equal(
    buildProjectLink('https://example.test/holzviewer/', 'imported-123'),
    'https://example.test/holzviewer/?project=imported-123',
  );
  assert.equal(
    buildProjectLink('https://example.test/holzviewer/?project=old&debug=1#frag', 'new id'),
    'https://example.test/holzviewer/?project=new+id&debug=1',
  );
});

test('buildProjectLink removes the parameter for empty ids', () => {
  assert.equal(
    buildProjectLink('https://example.test/holzviewer/?project=old&debug=1', ''),
    'https://example.test/holzviewer/?debug=1',
  );
  assert.equal(
    buildProjectLink('https://example.test/holzviewer/?debug=1', null),
    'https://example.test/holzviewer/?debug=1',
  );
});

test('readProjectLink parses and trims the project id', () => {
  assert.equal(readProjectLink('?project=%20abc-1%20'), 'abc-1');
  assert.equal(readProjectLink('?debug&project=id'), 'id');
  assert.equal(readProjectLink('?debug'), null);
  assert.equal(readProjectLink('?project='), null);
  assert.equal(readProjectLink(''), null);
});
