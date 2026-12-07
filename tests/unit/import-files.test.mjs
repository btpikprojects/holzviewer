import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LibraryImportError } from '../../src/library/import/import-errors.js';
import {
  IMPORT_LIMITS,
  analyzeImportFiles,
  collectTextureReferences,
  missingTextureNames,
} from '../../src/library/import/import-files.js';

function file(name, size, relativePath = '') {
  return { name, size, webkitRelativePath: relativePath };
}

test('prefers DAE, picks the shallowest model and skips other models', () => {
  const files = [
    file('house.dae', 1200, 'house/house.dae'),
    file('detail.obj', 400, 'house/detail.obj'),
    file('wall.jpg', 200, 'house/textures/wall.jpg'),
  ];
  const result = analyzeImportFiles(files);
  assert.equal(result.mainModel.name, 'house.dae');
  assert.deepEqual(result.skippedModels.map((f) => f.name), ['detail.obj']);
  assert.equal(result.canImport, true);
});

test('honours an explicit main model and reports duplicate basenames', () => {
  const files = [
    file('a/model.dae', 100, 'a/model.dae'),
    file('b/model.dae', 100, 'b/model.dae'),
    file('model.dae', 10, 'model.dae'),
  ];
  const result = analyzeImportFiles(files, { mainModelName: 'b/model.dae' });
  assert.equal(result.mainModel.webkitRelativePath, 'b/model.dae');
  assert.ok(result.errors.some((e) => e.includes('model.dae')));
  assert.ok(result.duplicateNames.map((name) => name.toLowerCase()).includes('model.dae'));
  assert.equal(result.canImport, false);
});

test('collects DAE/MTL texture references and finds missing ones', () => {
  const refs = collectTextureReferences({
    daeText: '<init_from>textures/wall.jpg</init_from><init_from>wood.png</init_from>',
    mtlTexts: ['map_Kd roof.jpg'],
  });
  assert.deepEqual(refs.sort(), ['roof.jpg', 'wall.jpg', 'wood.png']);
  const missing = missingTextureNames(refs, [file('wall.jpg', 1)]);
  assert.deepEqual(missing.sort(), ['roof.jpg', 'wood.png']);
});

test('ignores COLLADA surface image bindings and keeps real image filenames', () => {
  const refs = collectTextureReferences({
    daeText: [
      '<library_images>',
      '  <image id="Image1" name="wall">',
      '    <init_from>textures/wall.jpg</init_from>',
      '  </image>',
      '</library_images>',
      '<library_effects>',
      '  <effect id="wall-effect">',
      '    <profile_COMMON>',
      '      <newparam sid="wall-surface">',
      '        <surface type="2D">',
      '          <init_from>Image1</init_from>',
      '        </surface>',
      '      </newparam>',
      '    </profile_COMMON>',
      '  </effect>',
      '</library_effects>',
    ].join('\n'),
  });
  assert.deepEqual(refs, ['wall.jpg']);
  assert.deepEqual(missingTextureNames(refs, [file('wall.jpg', 1)]), []);
});

test('sorts DAE models before OBJ and prefers shallower paths before size', () => {
  const files = [
    file('deep.dae', 9000, 'house/rooms/deep.dae'),
    file('house.dae', 100, 'house.dae'),
    file('detail.obj', 5000, 'house/detail.obj'),
    file('house.mtl', 10, 'house/house.mtl'),
  ];
  const result = analyzeImportFiles(files);
  assert.deepEqual(result.models.map((f) => f.name), ['house.dae', 'deep.dae', 'detail.obj']);
  assert.equal(result.mainModel.name, 'house.dae');
  assert.deepEqual(result.skippedModels.map((f) => f.name), ['deep.dae', 'detail.obj']);
  assert.deepEqual(result.assets.map((f) => f.name), ['house.mtl']);
  assert.ok(result.warnings.some((warning) => warning.includes('deep.dae')));
  assert.ok(result.warnings.some((warning) => warning.includes('detail.obj')));
});

test('uses the largest model when two candidates have the same depth', () => {
  const files = [
    file('small.dae', 1000, 'house/small.dae'),
    file('large.dae', 8000, 'house/large.dae'),
  ];
  const result = analyzeImportFiles(files);
  assert.equal(result.mainModel.name, 'large.dae');
});

test('falls back to the first OBJ when the folder has no DAE', () => {
  const files = [
    file('furniture.obj', 200, 'furniture.obj'),
    file('furniture.mtl', 20, 'furniture.mtl'),
  ];
  const result = analyzeImportFiles(files);
  assert.equal(result.mainModel.name, 'furniture.obj');
  assert.equal(result.canImport, true);
});

test('reports a missing folder model', () => {
  const result = analyzeImportFiles([file('readme.txt', 10, 'readme.txt')]);
  assert.equal(result.mainModel, null);
  assert.deepEqual(result.models, []);
  assert.equal(result.canImport, false);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /\.dae|\.obj|model/i);
});

test('reports an unknown explicit main model', () => {
  const result = analyzeImportFiles([file('house.dae', 100, 'house.dae')], {
    mainModelName: 'missing.dae',
  });
  assert.equal(result.mainModel, null);
  assert.equal(result.canImport, false);
  assert.ok(result.errors.some((error) => error.includes('MAIN_MODEL_NOT_FOUND')));
  assert.ok(result.errors.some((error) => error.includes('missing.dae')));
});

test('rejects more than 500 files', () => {
  const files = [file('house.dae', 10, 'house.dae')];
  for (let index = 0; index < IMPORT_LIMITS.maxFiles; index += 1) {
    files.push(file(`texture-${index}.jpg`, 1, `textures/texture-${index}.jpg`));
  }
  const result = analyzeImportFiles(files);
  assert.equal(result.canImport, false);
  assert.ok(result.errors.some((error) => error.includes(String(IMPORT_LIMITS.maxFiles))));
  assert.ok(result.errors.some((error) => error.includes('TOO_MANY_FILES')));
});

test('rejects a non-text asset larger than 95 MB', () => {
  const files = [
    file('house.dae', 100, 'house.dae'),
    file('huge.png', IMPORT_LIMITS.maxBlobBytes + 1, 'textures/huge.png'),
  ];
  const result = analyzeImportFiles(files);
  assert.equal(result.canImport, false);
  assert.ok(result.errors.some((error) => error.includes('huge.png')));
  assert.ok(result.errors.some((error) => error.includes('FILE_TOO_LARGE')));
});

test('warns instead of rejecting a large text file that gzip can shrink', () => {
  const files = [
    file('house.dae', IMPORT_LIMITS.maxBlobBytes + 1024, 'house.dae'),
    file('wall.jpg', 100, 'textures/wall.jpg'),
  ];
  const result = analyzeImportFiles(files);
  assert.equal(result.canImport, true);
  assert.ok(result.errors.length === 0);
  assert.ok(result.warnings.some((warning) => warning.includes('house.dae')));
});

test('refuses an import whose total size is over 500 MB', () => {
  const oversized = 260 * 1024 * 1024;
  const files = [
    file('house.dae', oversized, 'house.dae'),
    file('house.mtl', oversized, 'house.mtl'),
  ];
  const result = analyzeImportFiles(files);
  assert.equal(result.canImport, false);
  assert.ok(result.errors.some((error) => error.includes('TOTAL_SIZE_TOO_LARGE')));
  assert.ok(result.errors.some((error) => error.includes('500 MB')));
});

test('warns and asks for confirmation above 300 MB total', () => {
  const files = [
    file('house.dae', 320 * 1024 * 1024, 'house.dae'),
    file('house.mtl', 10, 'house.mtl'),
  ];
  const result = analyzeImportFiles(files);
  assert.equal(result.canImport, true);
  assert.equal(result.requiresConfirmation, true);
  assert.ok(result.warnings.some((warning) => warning.includes('300 MB')));
  assert.ok(result.errors.length === 0);
});

test('decodes and de-duplicates texture references from DAE and MTL', () => {
  const refs = collectTextureReferences({
    daeText: [
      '<init_from>textures/My%20Wall.jpg</init_from>',
      '<init_from>textures/wood.png</init_from>',
      '<init_from>textures/wood.png</init_from>',
    ].join('\n'),
    objText: 'mtllib house.mtl\nusemtl wood',
    mtlTexts: [
      'map_Kd -s 1 1 1 roof.jpg',
      'map_Bump textures/My Wall.jpg',
      'newmtl wood\nmap_Kd roof.jpg',
    ],
  });
  assert.deepEqual(refs.sort(), ['My Wall.jpg', 'roof.jpg', 'wood.png']);
});

test('compares texture names case-insensitively and ignores paths', () => {
  const files = [
    file('Wall.JPG', 1, 'textures/Wall.JPG'),
    file('wood.png', 1, 'textures/wood.png'),
  ];
  const missing = missingTextureNames(
    ['textures/wall.jpg', 'Wood.PNG', 'missing.png', 'missing.png'],
    files,
  );
  assert.deepEqual(missing, ['missing.png']);
});

test('creates LibraryImportError with a code, message and details', () => {
  const error = new LibraryImportError('SOMETHING', 'Something went wrong', { name: 'x' });
  assert.ok(error instanceof Error);
  assert.equal(error.name, 'LibraryImportError');
  assert.equal(error.code, 'SOMETHING');
  assert.equal(error.message, 'Something went wrong');
  assert.deepEqual(error.details, { name: 'x' });
  assert.deepEqual(new LibraryImportError('SOMETHING', 'Message').details, {});
});
