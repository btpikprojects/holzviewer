import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptBytes,
  decryptJson,
  deriveKey,
  randomBytes,
  textBytes,
  toBase64,
} from '../../src/security/crypto.js';
import { LibraryImportError } from '../../src/library/import/import-errors.js';
import {
  buildImportManifest,
  buildProjectEntry,
  createImportIdentity,
  encryptCatalogForImport,
  encryptImportFile,
  encryptImportThumbnail,
  gzipForImport,
  isGzipTextFile,
  mergeCatalogProject,
} from '../../src/library/import/import-crypto.js';

const key = await deriveKey('import-test', {
  salt: toBase64(randomBytes(16)),
  iterations: 1000,
});

async function gunzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function projectIdentity() {
  return createImportIdentity({ now: () => 1000, random: (length) => new Uint8Array(length) });
}

function catalogEntry(id, name, projectDir) {
  return {
    id,
    name,
    version: '1',
    thumbnail: { path: `library/${projectDir}/thumb.bin`, iv: 'thumb-iv' },
    files: [
      {
        name: 'model.dae',
        path: `library/${projectDir}/000.bin`,
        iv: 'file-iv',
        encoding: 'gzip',
        size: 6,
      },
    ],
  };
}

test('createImportIdentity builds a timestamped id and a 16-hex project directory', () => {
  const project = projectIdentity();
  assert.deepEqual(project, {
    projectId: 'imported-1000-0000000000000000',
    projectDir: 'p-0000000000000000',
    version: '1000',
  });
});

test('isGzipTextFile matches the compressible text extensions', () => {
  assert.equal(isGzipTextFile('model.dae'), true);
  assert.equal(isGzipTextFile('MODEL.OBJ'), true);
  assert.equal(isGzipTextFile('material.mtl'), true);
  assert.equal(isGzipTextFile('scene.xml'), true);
  assert.equal(isGzipTextFile('texture.jpg'), false);
  assert.equal(isGzipTextFile('archive.zip'), false);
  assert.equal(isGzipTextFile('README'), false);
});

test('gzipForImport compresses bytes into a valid gzip stream', async () => {
  const original = textBytes('<dae/>'.repeat(20));
  const { bytes, encoding } = await gzipForImport(original);

  assert.equal(encoding, 'gzip');
  assert.ok(bytes instanceof Uint8Array);
  assert.deepEqual([...bytes.subarray(0, 2)], [0x1f, 0x8b]);
  assert.equal(new TextDecoder().decode(await gunzip(bytes)), '<dae/>'.repeat(20));
});

test('gzipForImport falls back to identity when CompressionStream is unavailable', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'CompressionStream');
  Object.defineProperty(globalThis, 'CompressionStream', {
    value: undefined,
    configurable: true,
    writable: true,
  });

  try {
    const original = textBytes('plain bytes');
    const { bytes, encoding } = await gzipForImport(original);
    assert.equal(encoding, 'identity');
    assert.deepEqual(bytes, original);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'CompressionStream', descriptor);
    else delete globalThis.CompressionStream;
  }
});

test('encrypted file round-trips with the project/file AAD and gzip metadata', async () => {
  const project = projectIdentity();
  const { meta, data } = await encryptImportFile(key, {
    projectId: project.projectId,
    projectDir: project.projectDir,
    index: 0,
    name: 'model.dae',
    bytes: textBytes('<dae/>'),
    size: 6,
  });

  assert.equal(meta.path, `library/${project.projectDir}/000.bin`);
  assert.equal(meta.name, 'model.dae');
  assert.equal(meta.encoding, 'gzip');
  assert.equal(meta.size, 6);
  assert.ok(meta.iv);
  assert.ok(data instanceof Uint8Array);

  const plain = await decryptBytes(key, meta.iv, data, `${project.projectId}/model.dae`);
  const text = await new Response(new Blob([plain]).stream()
    .pipeThrough(new DecompressionStream('gzip'))).text();
  assert.equal(text, '<dae/>');
});

test('encryptImportFile stores binary assets as identity with a padded blob name', async () => {
  const project = projectIdentity();
  const bytes = new Uint8Array([1, 2, 3, 4]);
  const { meta, data } = await encryptImportFile(key, {
    projectId: project.projectId,
    projectDir: project.projectDir,
    index: 12,
    name: 'texture.png',
    bytes,
    size: bytes.length,
  });

  assert.equal(meta.path, `library/${project.projectDir}/012.bin`);
  assert.equal(meta.encoding, 'identity');
  assert.deepEqual(await decryptBytes(key, meta.iv, data, `${project.projectId}/texture.png`), bytes);
});

test('encryptImportThumbnail uses the thumbnail AAD and thumb.bin path', async () => {
  const project = projectIdentity();
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  const { meta, data } = await encryptImportThumbnail(key, {
    projectId: project.projectId,
    projectDir: project.projectDir,
    blob: new Blob([bytes], { type: 'image/jpeg' }),
  });

  assert.equal(meta.path, `library/${project.projectDir}/thumb.bin`);
  assert.ok(meta.iv);
  assert.deepEqual(
    await decryptBytes(key, meta.iv, data, `${project.projectId}/thumbnail`),
    bytes,
  );
});

test('buildProjectEntry exposes the id, name, version, thumbnail and files', () => {
  const files = [
    {
      name: 'model.dae',
      path: 'library/p-abc/000.bin',
      iv: 'iv-0',
      encoding: 'gzip',
      size: 10,
    },
    {
      name: 'texture.jpg',
      path: 'library/p-abc/001.bin',
      iv: 'iv-1',
      encoding: 'identity',
      size: 20,
    },
  ];
  const thumbnail = { path: 'library/p-abc/thumb.bin', iv: 'thumb-iv' };

  const entry = buildProjectEntry({
    projectId: 'imported-1000-abc',
    name: 'House',
    version: '1000',
    files,
    thumbnail,
  });

  assert.deepEqual(entry, {
    id: 'imported-1000-abc',
    name: 'House',
    version: '1000',
    thumbnail,
    files,
  });
});

test('mergeCatalogProject appends a project without mutating the catalog', () => {
  const catalog = { version: 3, projects: [catalogEntry('old', 'Old', 'p-old')] };
  const entry = catalogEntry('new', 'New', 'p-new');

  const merged = mergeCatalogProject(catalog, entry);

  assert.notEqual(merged, catalog);
  assert.notEqual(merged.projects, catalog.projects);
  assert.equal(merged.version, 3);
  assert.deepEqual(merged.projects.map((project) => project.id), ['old', 'new']);
  assert.deepEqual(merged.projects[0], catalog.projects[0]);
  assert.equal(catalog.projects.length, 1);
});

test('mergeCatalogProject rejects a duplicate project id', () => {
  const catalog = { version: 3, projects: [catalogEntry('old', 'Old', 'p-old')] };
  const duplicate = catalogEntry('old', 'Other', 'p-other');

  assert.throws(
    () => mergeCatalogProject(catalog, duplicate),
    (error) => error instanceof LibraryImportError && error.code === 'DUPLICATE_PROJECT',
  );
});

test('mergeCatalogProject rejects a duplicate file path', () => {
  const catalog = { version: 3, projects: [catalogEntry('old', 'Old', 'p-old')] };
  const duplicate = catalogEntry('new', 'New', 'p-old');

  assert.throws(
    () => mergeCatalogProject(catalog, duplicate),
    (error) => error instanceof LibraryImportError && error.code === 'DUPLICATE_PATH',
  );
});

test('mergeCatalogProject rejects a duplicate thumbnail path', () => {
  const catalog = { version: 3, projects: [catalogEntry('old', 'Old', 'p-old')] };
  const duplicate = catalogEntry('new', 'New', 'p-new');
  duplicate.thumbnail = { path: 'library/p-old/thumb.bin', iv: 'other-thumb-iv' };

  assert.throws(
    () => mergeCatalogProject(catalog, duplicate),
    (error) => error instanceof LibraryImportError && error.code === 'DUPLICATE_PATH',
  );
});

test('encryptCatalogForImport round-trips with library-catalog-v3', async () => {
  const catalog = { version: 3, projects: [catalogEntry('old', 'Old', 'p-old')] };
  const { iv, data } = await encryptCatalogForImport(key, catalog);

  assert.deepEqual(await decryptJson(key, iv, data, 'library-catalog-v3'), catalog);
  await assert.rejects(() => decryptJson(key, iv, data, 'other-catalog'));
});

test('buildImportManifest deep-clones the manifest and updates only catalog.iv', () => {
  const manifest = {
    version: 3,
    encryption: {
      kdf: 'PBKDF2-SHA256',
      iterations: 1000,
      salt: 'salt-value',
      check: { iv: 'check-iv', data: 'check-data' },
    },
    catalog: { path: 'library/catalog.bin', iv: 'old-iv' },
  };

  const next = buildImportManifest(manifest, 'new-iv');

  assert.notEqual(next, manifest);
  assert.notEqual(next.encryption, manifest.encryption);
  assert.deepEqual(next.encryption, manifest.encryption);
  assert.equal(next.catalog.iv, 'new-iv');
  assert.equal(next.catalog.path, 'library/catalog.bin');
  assert.equal(manifest.catalog.iv, 'old-iv');
  assert.deepEqual({ ...next, catalog: { ...next.catalog, iv: 'old-iv' } }, manifest);
});
