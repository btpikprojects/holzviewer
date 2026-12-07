import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptJson,
  deriveKey,
  encryptBytes,
  encryptJson,
  fromBase64,
  textBytes,
  toBase64,
} from '../../src/security/crypto.js';
import { renameLibraryProject } from '../../src/library/rename-project.js';

const PASSPHRASE = 'library test passphrase';
const SALT = 'AAAAAAAAAAAAAAAAAAAAAA==';

async function makeFixture(projects, iterations = 1000) {
  const encryption = { kdf: 'PBKDF2-SHA256', iterations, salt: SALT };
  const key = await deriveKey(PASSPHRASE, encryption);
  const check = await encryptBytes(key, textBytes('holzviewer-check-v1'), 'library-check');
  encryption.check = { iv: check.iv, data: toBase64(check.data) };

  const catalog = { version: 3, projects };
  const encrypted = await encryptJson(key, catalog, 'library-catalog-v3');
  const manifest = {
    version: 3,
    encryption,
    catalog: { path: 'library/catalog.bin', iv: encrypted.iv },
  };
  return { key, manifest, catalogBytes: encrypted.data };
}

function createApi(fixture, { conflicts = 0 } = {}) {
  const calls = {
    bases: 0,
    blobs: new Map(),
    trees: [],
    commits: [],
    updates: [],
  };
  return {
    calls,
    async getBase() {
      calls.bases += 1;
      return { commitSha: `base-${calls.bases}`, treeSha: `tree-${calls.bases}` };
    },
    async getFile(path) {
      if (path.endsWith('projects.json')) {
        return textBytes(JSON.stringify(fixture.manifest));
      }
      if (path.endsWith('catalog.bin')) return fixture.catalogBytes;
      throw new Error(`Unexpected file: ${path}`);
    },
    async createBlob(base64) {
      const sha = `blob-${calls.blobs.size + 1}`;
      calls.blobs.set(sha, base64);
      return sha;
    },
    async createTree(base, entries) {
      calls.trees.push({ base, entries });
      return `tree-new-${calls.bases}`;
    },
    async createCommit(input) {
      calls.commits.push(input);
      return `commit-${calls.bases}`;
    },
    async updateRef(sha) {
      if (calls.updates.length < conflicts) {
        calls.updates.push(sha);
        const error = new Error('conflict');
        error.code = 'REF_CONFLICT';
        throw error;
      }
      calls.updates.push(sha);
    },
  };
}

function committed(api, path) {
  const tree = api.calls.trees[api.calls.trees.length - 1];
  const entry = tree.entries.find((item) => item.path === path);
  return Buffer.from(api.calls.blobs.get(entry.sha), 'base64');
}

test('renames a project and updates the manifest IV', async () => {
  const fixture = await makeFixture([{ id: 'a', name: 'Old', files: [] }]);
  const api = createApi(fixture);

  const result = await renameLibraryProject({
    projectId: 'a',
    name: '  New name  ',
    key: fixture.key,
    api,
  });

  assert.equal(result.renamed, true);
  assert.equal(result.catalog.projects[0].name, 'New name');
  assert.equal(api.calls.bases, 1);
  assert.equal(api.calls.trees[0].entries.length, 2);
  assert.deepEqual(
    api.calls.trees[0].entries.map((entry) => entry.path).sort(),
    ['library/catalog.bin', 'library/projects.json'],
  );
  assert.equal(api.calls.commits[0].message, 'Rename a library project');
  assert.equal(api.calls.commits[0].parents[0], 'base-1');

  const nextManifest = JSON.parse(committed(api, 'library/projects.json').toString('utf8'));
  assert.notEqual(nextManifest.catalog.iv, fixture.manifest.catalog.iv);
  const nextCatalog = await decryptJson(
    fixture.key,
    nextManifest.catalog.iv,
    fromBase64(committed(api, 'library/catalog.bin').toString('base64')),
    'library-catalog-v3',
  );
  assert.equal(nextCatalog.projects[0].name, 'New name');
});

test('retries on a ref conflict from the fresh base', async () => {
  const fixture = await makeFixture([
    { id: 'a', name: 'Old', files: [] },
    { id: 'b', name: 'Other', files: [] },
  ]);
  const api = createApi(fixture, { conflicts: 1 });

  const result = await renameLibraryProject({
    projectId: 'a',
    name: 'Renamed',
    key: fixture.key,
    api,
  });

  assert.equal(result.renamed, true);
  assert.equal(api.calls.bases, 2);
  assert.equal(api.calls.commits.at(-1).parents[0], 'base-2');
  assert.deepEqual(
    result.catalog.projects.map((project) => project.name),
    ['Renamed', 'Other'],
  );
});

test('does not commit an unchanged or invalid name', async () => {
  const fixture = await makeFixture([{ id: 'a', name: 'Old', files: [] }]);
  const api = createApi(fixture);

  const unchanged = await renameLibraryProject({
    projectId: 'a',
    name: 'Old',
    key: fixture.key,
    api,
  });
  assert.equal(unchanged.renamed, false);
  assert.equal(api.calls.blobs.size, 0);

  await assert.rejects(
    renameLibraryProject({ projectId: 'a', name: '   ', key: fixture.key, api }),
    (error) => error.code === 'NAME_REQUIRED',
  );
  await assert.rejects(
    renameLibraryProject({ projectId: 'a', name: 'x'.repeat(81), key: fixture.key, api }),
    (error) => error.code === 'NAME_TOO_LONG',
  );
  await assert.rejects(
    renameLibraryProject({ projectId: 'missing', name: 'New', key: fixture.key, api }),
    (error) => error.code === 'PROJECT_NOT_FOUND',
  );
});

test('rejects a key that does not match the library', async () => {
  const fixture = await makeFixture([{ id: 'a', name: 'Old', files: [] }]);
  const api = createApi(fixture);
  const otherKey = await deriveKey('another passphrase', { salt: SALT, iterations: 1000 });

  await assert.rejects(
    renameLibraryProject({ projectId: 'a', name: 'New', key: otherKey, api }),
    (error) => error.code === 'KEY_MISMATCH',
  );
  assert.equal(api.calls.blobs.size, 0);
});
