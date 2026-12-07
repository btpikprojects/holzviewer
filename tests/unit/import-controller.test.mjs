import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptBytes,
  decryptJson,
  deriveKey,
  encryptBytes,
  fromBase64,
  randomBytes,
  textBytes,
  toBase64,
} from '../../src/security/crypto.js';
import { LibraryImportError } from '../../src/library/import/import-errors.js';
import { IMPORT_LIMITS, analyzeImportFiles } from '../../src/library/import/import-files.js';
import {
  buildImportManifest,
  encryptCatalogForImport,
  encryptImportFile,
} from '../../src/library/import/import-crypto.js';
import { importProjectToLibrary } from '../../src/library/import/import-controller.js';

const PROJECTS_PATH = 'library/projects.json';
const CATALOG_PATH = 'library/catalog.bin';
const CATALOG_AAD = 'library-catalog-v3';
const CHECK_TEXT = 'holzviewer-check-v1';

const DAE_TEXT = '<COLLADA>house</COLLADA>';
const THUMB_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const TEXTURE_BYTES = new Uint8Array([1, 2, 3, 4]);

const salt = toBase64(randomBytes(16));
const key = await deriveKey('import-test', { salt, iterations: 1000 });
const otherKey = await deriveKey('other-password', { salt, iterations: 1000 });

const PROJECT_ID = 'imported-1000-0000000000000000';
const PROJECT_DIR = 'p-0000000000000000';

function mainModel() {
  return new File([textBytes(DAE_TEXT)], 'house.dae', { type: 'model/vnd.collada+xml' });
}

function textureFile() {
  return new File([TEXTURE_BYTES], 'wall.jpg', { type: 'image/jpeg' });
}

function extraModel() {
  return new File([textBytes('<COLLADA>detail</COLLADA>')], 'detail.obj', { type: 'text/plain' });
}

function thumbnailBlob() {
  return new Blob([THUMB_BYTES], { type: 'image/jpeg' });
}

function projectEntry(id, dir, name = id) {
  return {
    id,
    name,
    version: '1',
    thumbnail: { path: `library/${dir}/thumb.bin`, iv: `thumb-iv-${id}` },
    files: [
      {
        name: `${id}.dae`,
        path: `library/${dir}/000.bin`,
        iv: `file-iv-${id}`,
        encoding: 'gzip',
        size: 12,
      },
    ],
  };
}

async function buildManifest(cryptoKey) {
  const check = await encryptBytes(cryptoKey, textBytes(CHECK_TEXT), 'library-check');
  return {
    version: 3,
    encryption: {
      kdf: 'PBKDF2-SHA256',
      iterations: 1000,
      salt,
      check: { iv: check.iv, data: toBase64(check.data) },
    },
    catalog: { path: CATALOG_PATH, iv: 'stale-iv' },
  };
}

function createFakeApi() {
  const api = {
    owner: 'btpikprojects',
    repo: 'holzviewer',
    branch: 'main',
    base: { commitSha: 'base-1', treeSha: 'base-tree-1' },
    baseManifest: null,
    servedManifest: null,
    files: new Map(),
    blobs: [],
    blobBytes: new Map(),
    trees: [],
    commits: [],
    refUpdates: [],
    getFileCalls: [],
    getBaseCalls: 0,
    conflicts: [],
    get treePaths() {
      const tree = api.trees[api.trees.length - 1];
      return tree ? tree.entries.map((entry) => entry.path) : [];
    },
    async getBase() {
      api.getBaseCalls += 1;
      return { ...api.base };
    },
    async getFile(path, ref) {
      api.getFileCalls.push({ path, ref });
      const bytes = api.files.get(path);
      if (!bytes) {
        throw new LibraryImportError('REPO_NOT_FOUND', `The file "${path}" was not found.`);
      }
      return bytes;
    },
    async createBlob(base64) {
      const sha = `blob-sha-${api.blobs.length + 1}`;
      api.blobs.push(base64);
      api.blobBytes.set(sha, fromBase64(base64));
      return sha;
    },
    async createTree(baseTree, entries) {
      api.trees.push({ baseTree, entries: entries.map((entry) => ({ ...entry })) });
      return `tree-sha-${api.trees.length}`;
    },
    async createCommit(commit) {
      api.commits.push({
        message: commit.message,
        tree: commit.tree,
        parents: [...commit.parents],
      });
      return `commit-sha-${api.commits.length}`;
    },
    async updateRef(sha) {
      const conflict = api.conflicts.shift();
      if (conflict) {
        await conflict(api);
        throw new LibraryImportError(
          'REF_CONFLICT',
          'The branch changed while the import was being published.',
        );
      }
      api.refUpdates.push(sha);
      return { object: { sha } };
    },
  };
  return api;
}

async function serveBase(api, { catalog, manifest, commitSha, treeSha }) {
  const encrypted = await encryptCatalogForImport(key, catalog);
  const served = buildImportManifest(manifest, encrypted.iv);
  api.files.set(PROJECTS_PATH, textBytes(JSON.stringify(served, null, 2)));
  api.files.set(CATALOG_PATH, encrypted.data);
  api.base = { commitSha, treeSha };
  api.baseManifest = manifest;
  api.servedManifest = served;
  return served;
}

async function setupApi({ catalog, manifest } = {}) {
  const api = createFakeApi();
  await serveBase(api, {
    catalog: catalog ?? { version: 3, projects: [projectEntry('existing-1', 'p-aaaa')] },
    manifest: manifest ?? await buildManifest(key),
    commitSha: 'base-1',
    treeSha: 'base-tree-1',
  });
  return api;
}

function createEncryptor() {
  const calls = [];
  const encryptFile = async ({ projectId, projectDir, index, file }) => {
    calls.push({ projectId, projectDir, index, name: file.name });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { meta, data } = await encryptImportFile(key, {
      projectId,
      projectDir,
      index,
      name: file.name,
      bytes,
      size: file.size,
    });
    return { meta, base64: toBase64(data) };
  };
  return { calls, encryptFile };
}

function importOptions(api, overrides = {}) {
  return {
    analysis: analyzeImportFiles([mainModel(), textureFile()]),
    projectName: 'Test house',
    key,
    api,
    encryptFile: createEncryptor().encryptFile,
    thumbnailBlob: thumbnailBlob(),
    now: () => 1000,
    random: (length) => new Uint8Array(length),
    ...overrides,
  };
}

function blobBytesOf(api, treeIndex, path) {
  const entry = api.trees[treeIndex].entries.find((item) => item.path === path);
  assert.ok(entry, `The tree has no entry for ${path}`);
  return api.blobBytes.get(entry.sha);
}

function decodeText(bytes) {
  return new TextDecoder().decode(bytes);
}

async function gunzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function containsBytes(haystack, needle) {
  for (let start = 0; start + needle.length <= haystack.length; start += 1) {
    let match = true;
    for (let offset = 0; offset < needle.length; offset += 1) {
      if (haystack[start + offset] !== needle[offset]) {
        match = false;
        break;
      }
    }
    if (match) return true;
  }
  return false;
}

test('commits only the selected model and preserves existing projects', async () => {
  const api = await setupApi();

  const result = await importProjectToLibrary(importOptions(api));

  assert.equal(result.project.name, 'Test house');
  assert.equal(result.catalog.projects.length, 2); // existing + imported
  assert.ok(api.treePaths.includes('library/catalog.bin'));
  assert.ok(api.treePaths.includes('library/projects.json'));
  assert.ok(api.treePaths.some((p) => p.endsWith('/000.bin')));
});

test('imports the main model, its assets and the thumbnail and skips other models', async () => {
  const api = await setupApi();
  const encryptor = createEncryptor();

  const result = await importProjectToLibrary(importOptions(api, {
    analysis: analyzeImportFiles([mainModel(), extraModel(), textureFile()]),
    encryptFile: encryptor.encryptFile,
  }));

  assert.deepEqual(encryptor.calls.map((call) => call.name), ['house.dae', 'wall.jpg']);
  assert.deepEqual(result.project.files.map((file) => file.name), ['house.dae', 'wall.jpg']);
  assert.deepEqual(
    api.treePaths.filter((path) => path.startsWith(`library/${PROJECT_DIR}/`)).sort(),
    [
      `library/${PROJECT_DIR}/000.bin`,
      `library/${PROJECT_DIR}/001.bin`,
      `library/${PROJECT_DIR}/thumb.bin`,
    ],
  );
  assert.equal(result.project.id, PROJECT_ID);
  assert.equal(result.project.version, '1000');
  assert.deepEqual(result.catalog.projects.map((project) => project.id), ['existing-1', PROJECT_ID]);
});

test('builds one tree, commit and ref update on top of the base commit', async () => {
  const api = await setupApi();

  const result = await importProjectToLibrary(importOptions(api));

  assert.equal(api.getBaseCalls, 1);
  assert.equal(api.trees.length, 1);
  assert.equal(api.trees[0].baseTree, 'base-tree-1');
  assert.equal(api.commits.length, 1);
  assert.equal(api.commits[0].tree, 'tree-sha-1');
  assert.deepEqual(api.commits[0].parents, ['base-1']);
  assert.match(api.commits[0].message, /Test house/);
  assert.deepEqual(api.refUpdates, ['commit-sha-1']);
  assert.equal(result.commitSha, 'commit-sha-1');
  assert.equal(
    result.commitUrl,
    'https://github.com/btpikprojects/holzviewer/commit/commit-sha-1',
  );
  assert.ok(result.manifest.catalog.iv);
  assert.notEqual(result.manifest.catalog.iv, api.servedManifest.catalog.iv);
});

test('reads the catalog from the base commit instead of an in-memory catalog', async () => {
  const api = await setupApi({
    catalog: {
      version: 3,
      projects: [projectEntry('existing-1', 'p-aaaa'), projectEntry('concurrent-1', 'p-bbbb')],
    },
  });
  const staleCatalog = { version: 3, projects: [projectEntry('stale-only', 'p-cccc')] };

  const result = await importProjectToLibrary(importOptions(api, { catalog: staleCatalog }));

  assert.deepEqual(result.catalog.projects.map((project) => project.id), [
    'existing-1',
    'concurrent-1',
    PROJECT_ID,
  ]);
  assert.equal(result.catalog.projects.some((project) => project.id === 'stale-only'), false);
  assert.deepEqual(api.getFileCalls, [
    { path: PROJECTS_PATH, ref: 'base-1' },
    { path: CATALOG_PATH, ref: 'base-1' },
  ]);
});

test('uploads only encrypted bytes that decrypt with the catalog AADs', async () => {
  const api = await setupApi();

  const result = await importProjectToLibrary(importOptions(api));

  const dae = result.project.files.find((file) => file.name === 'house.dae');
  const texture = result.project.files.find((file) => file.name === 'wall.jpg');

  const daePlain = await decryptBytes(
    key,
    dae.iv,
    blobBytesOf(api, 0, dae.path),
    `${result.project.id}/house.dae`,
  );
  assert.equal(dae.encoding, 'gzip');
  assert.equal(decodeText(await gunzip(daePlain)), DAE_TEXT);

  const texturePlain = await decryptBytes(
    key,
    texture.iv,
    blobBytesOf(api, 0, texture.path),
    `${result.project.id}/wall.jpg`,
  );
  assert.deepEqual(texturePlain, TEXTURE_BYTES);

  const thumbnailPlain = await decryptBytes(
    key,
    result.project.thumbnail.iv,
    blobBytesOf(api, 0, result.project.thumbnail.path),
    `${result.project.id}/thumbnail`,
  );
  assert.deepEqual(thumbnailPlain, THUMB_BYTES);

  const committedManifest = JSON.parse(decodeText(blobBytesOf(api, 0, PROJECTS_PATH)));
  assert.equal(committedManifest.catalog.path, CATALOG_PATH);
  assert.deepEqual(committedManifest.encryption, api.servedManifest.encryption);
  assert.deepEqual(
    await decryptJson(key, committedManifest.catalog.iv, blobBytesOf(api, 0, CATALOG_PATH), CATALOG_AAD),
    result.catalog,
  );

  for (const bytes of api.blobBytes.values()) {
    assert.equal(containsBytes(bytes, textBytes(DAE_TEXT)), false);
  }
});

test('retries on a ref conflict and keeps the project committed in between', async () => {
  const api = await setupApi();
  api.conflicts.push(async (fake) => {
    await serveBase(fake, {
      catalog: {
        version: 3,
        projects: [projectEntry('existing-1', 'p-aaaa'), projectEntry('concurrent-1', 'p-bbbb')],
      },
      manifest: api.baseManifest,
      commitSha: 'base-2',
      treeSha: 'base-tree-2',
    });
  });

  const result = await importProjectToLibrary(importOptions(api));

  assert.equal(api.getBaseCalls, 2);
  assert.equal(result.project.id, PROJECT_ID);
  assert.deepEqual(result.catalog.projects.map((project) => project.id), [
    'existing-1',
    'concurrent-1',
    PROJECT_ID,
  ]);
  assert.deepEqual(api.commits.map((commit) => commit.parents), [['base-1'], ['base-2']]);
  assert.deepEqual(api.refUpdates, ['commit-sha-2']);
  assert.equal(result.commitSha, 'commit-sha-2');

  const committedManifest = JSON.parse(decodeText(blobBytesOf(api, 1, PROJECTS_PATH)));
  const committedCatalog = await decryptJson(
    key,
    committedManifest.catalog.iv,
    blobBytesOf(api, 1, CATALOG_PATH),
    CATALOG_AAD,
  );
  assert.deepEqual(committedCatalog.projects.map((project) => project.id), [
    'existing-1',
    'concurrent-1',
    PROJECT_ID,
  ]);
});

test('reuses file blobs on a retry and re-encrypts only the catalog and manifest', async () => {
  const api = await setupApi();
  api.conflicts.push(async (fake) => {
    await serveBase(fake, {
      catalog: {
        version: 3,
        projects: [projectEntry('existing-1', 'p-aaaa'), projectEntry('concurrent-1', 'p-bbbb')],
      },
      manifest: api.baseManifest,
      commitSha: 'base-2',
      treeSha: 'base-tree-2',
    });
  });
  const encryptor = createEncryptor();

  const result = await importProjectToLibrary(importOptions(api, { encryptFile: encryptor.encryptFile }));

  assert.equal(encryptor.calls.length, 2);
  assert.equal(result.project.id, PROJECT_ID);

  const first = api.trees[0].entries;
  const second = api.trees[1].entries;
  assert.deepEqual(second.map((entry) => entry.path), first.map((entry) => entry.path));
  for (const path of [
    `library/${PROJECT_DIR}/000.bin`,
    `library/${PROJECT_DIR}/001.bin`,
    `library/${PROJECT_DIR}/thumb.bin`,
  ]) {
    assert.equal(
      second.find((entry) => entry.path === path).sha,
      first.find((entry) => entry.path === path).sha,
    );
  }
  assert.notEqual(
    second.find((entry) => entry.path === CATALOG_PATH).sha,
    first.find((entry) => entry.path === CATALOG_PATH).sha,
  );
  assert.notEqual(
    second.find((entry) => entry.path === PROJECTS_PATH).sha,
    first.find((entry) => entry.path === PROJECTS_PATH).sha,
  );
  assert.equal(api.blobs.length, 7); // 2 files + thumbnail + catalog + manifest, then catalog + manifest
});

test('throws KEY_MISMATCH when the fresh manifest does not verify with the key', async () => {
  const api = await setupApi({ manifest: await buildManifest(otherKey) });
  const encryptor = createEncryptor();

  await assert.rejects(
    importProjectToLibrary(importOptions(api, { encryptFile: encryptor.encryptFile })),
    (error) => error instanceof LibraryImportError && error.code === 'KEY_MISMATCH',
  );

  assert.equal(encryptor.calls.length, 0);
  assert.equal(api.blobs.length, 0);
  assert.equal(api.commits.length, 0);
  assert.deepEqual(api.refUpdates, []);
});

test('throws AbortError when the signal is already aborted', async () => {
  const api = await setupApi();
  const encryptor = createEncryptor();
  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    importProjectToLibrary(importOptions(api, {
      encryptFile: encryptor.encryptFile,
      signal: controller.signal,
    })),
    (error) => error.name === 'AbortError',
  );

  assert.equal(api.getBaseCalls, 0);
  assert.equal(encryptor.calls.length, 0);
  assert.equal(api.blobs.length, 0);
});

test('throws AbortError when the signal is aborted during encryption', async () => {
  const api = await setupApi();
  const encryptor = createEncryptor();
  const controller = new AbortController();
  const encryptFile = async (args) => {
    const result = await encryptor.encryptFile(args);
    if (args.index === 1) controller.abort();
    return result;
  };

  await assert.rejects(
    importProjectToLibrary(importOptions(api, { encryptFile, signal: controller.signal })),
    (error) => error.name === 'AbortError',
  );

  assert.equal(api.blobs.length, 0);
  assert.equal(api.commits.length, 0);
});

test('refuses an encrypted blob over the limit before uploading anything', async () => {
  const api = await setupApi();
  const encryptor = createEncryptor();
  const oversized = 'A'.repeat(Math.ceil((IMPORT_LIMITS.maxBlobBytes + 1) / 3) * 4);
  const encryptFile = async (args) => {
    if (args.index !== 0) return encryptor.encryptFile(args);
    return {
      meta: {
        name: args.file.name,
        path: `library/${args.projectDir}/000.bin`,
        iv: 'oversized-iv',
        encoding: 'identity',
        size: args.file.size,
      },
      base64: oversized,
    };
  };

  await assert.rejects(
    importProjectToLibrary(importOptions(api, { encryptFile })),
    (error) => (
      error instanceof LibraryImportError
      && error.code === 'FILE_TOO_LARGE'
      && error.details.path === `library/${PROJECT_DIR}/000.bin`
    ),
  );

  assert.equal(api.blobs.length, 0);
  assert.equal(api.commits.length, 0);
});

test('throws DUPLICATE_PATH when a retry base already contains the project path', async () => {
  const api = await setupApi();
  api.conflicts.push(async (fake) => {
    await serveBase(fake, {
      catalog: {
        version: 3,
        projects: [projectEntry('existing-1', 'p-aaaa'), projectEntry('concurrent-1', PROJECT_DIR)],
      },
      manifest: api.baseManifest,
      commitSha: 'base-2',
      treeSha: 'base-tree-2',
    });
  });

  await assert.rejects(
    importProjectToLibrary(importOptions(api)),
    (error) => error instanceof LibraryImportError && error.code === 'DUPLICATE_PATH',
  );

  assert.deepEqual(api.refUpdates, []);
});

test('throws DUPLICATE_PROJECT when a retry base already contains the project id', async () => {
  const api = await setupApi();
  api.conflicts.push(async (fake) => {
    await serveBase(fake, {
      catalog: {
        version: 3,
        projects: [projectEntry('existing-1', 'p-aaaa'), projectEntry(PROJECT_ID, 'p-bbbb')],
      },
      manifest: api.baseManifest,
      commitSha: 'base-2',
      treeSha: 'base-tree-2',
    });
  });

  await assert.rejects(
    importProjectToLibrary(importOptions(api)),
    (error) => error instanceof LibraryImportError && error.code === 'DUPLICATE_PROJECT',
  );

  assert.deepEqual(api.refUpdates, []);
});

test('gives up after three attempts and reports the ref conflict', async () => {
  const api = await setupApi();
  const conflict = async () => {};
  api.conflicts.push(conflict, conflict, conflict, conflict);

  await assert.rejects(
    importProjectToLibrary(importOptions(api)),
    (error) => error instanceof LibraryImportError && error.code === 'REF_CONFLICT',
  );

  assert.equal(api.getBaseCalls, 3);
  assert.equal(api.commits.length, 3);
  assert.deepEqual(api.refUpdates, []);
});

test('reports encrypt, upload and commit progress', async () => {
  const api = await setupApi();
  const events = [];

  await importProjectToLibrary(importOptions(api, { onProgress: (event) => events.push(event) }));

  assert.deepEqual([...new Set(events.map((event) => event.phase))], ['encrypt', 'upload', 'commit']);
  assert.deepEqual(events.filter((event) => event.phase === 'encrypt'), [
    { phase: 'encrypt', current: 1, total: 3, file: 'house.dae' },
    { phase: 'encrypt', current: 2, total: 3, file: 'wall.jpg' },
    { phase: 'encrypt', current: 3, total: 3, file: 'thumbnail' },
  ]);
  assert.deepEqual(
    events.filter((event) => event.phase === 'upload').map((event) => [event.current, event.total, event.file]),
    [
      [1, 5, `library/${PROJECT_DIR}/000.bin`],
      [2, 5, `library/${PROJECT_DIR}/001.bin`],
      [3, 5, `library/${PROJECT_DIR}/thumb.bin`],
      [4, 5, CATALOG_PATH],
      [5, 5, PROJECTS_PATH],
    ],
  );
  assert.deepEqual(events.filter((event) => event.phase === 'commit'), [
    { phase: 'commit', current: 0, total: 1 },
    { phase: 'commit', current: 1, total: 1 },
  ]);
});
