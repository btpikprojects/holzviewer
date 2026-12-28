import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptJson,
  deriveKey,
  encryptBytes,
  encryptJson,
  textBytes,
  toBase64,
} from '../../src/security/crypto.js';
import {
  TRASH_RETENTION_DAYS,
  TRASH_RETENTION_MS,
  isTrashEntryExpired,
  purgeExpiredTrash,
  purgeTrashedProject,
  restoreLibraryProject,
  trashDaysLeft,
  trashLibraryProject,
} from '../../src/library/project-trash.js';

const PASSPHRASE = 'library test passphrase';
const SALT = 'AAAAAAAAAAAAAAAAAAAAAA==';
const DAY = 24 * 60 * 60 * 1000;

async function makeFixture(catalog, iterations = 1000) {
  const encryption = { kdf: 'PBKDF2-SHA256', iterations, salt: SALT };
  const key = await deriveKey(PASSPHRASE, encryption);
  const check = await encryptBytes(key, textBytes('holzviewer-check-v1'), 'library-check');
  encryption.check = { iv: check.iv, data: toBase64(check.data) };
  const encrypted = await encryptJson(key, catalog, 'library-catalog-v3');
  const manifest = {
    version: 3,
    encryption,
    catalog: { path: 'library/catalog.bin', iv: encrypted.iv },
  };
  return { key, manifest, catalogBytes: encrypted.data, catalog };
}

function createApi(fixture) {
  const calls = { bases: 0, blobs: new Map(), trees: [], commits: [], updates: [] };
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
      calls.updates.push(sha);
      // Keep the fake repository in sync so a follow-up action reads the new base.
      const tree = calls.trees[calls.trees.length - 1];
      const manifestEntry = tree.entries.find((item) => item.path === 'library/projects.json');
      const catalogEntry = tree.entries.find((item) => item.path === 'library/catalog.bin');
      if (manifestEntry && catalogEntry) {
        fixture.manifest = JSON.parse(
          Buffer.from(calls.blobs.get(manifestEntry.sha), 'base64').toString('utf8'),
        );
        fixture.catalogBytes = new Uint8Array(
          Buffer.from(calls.blobs.get(catalogEntry.sha), 'base64'),
        );
      }
    },
  };
}

async function committedCatalog(fixture, api) {
  const tree = api.calls.trees[api.calls.trees.length - 1];
  const manifestEntry = tree.entries.find((item) => item.path === 'library/projects.json');
  const catalogEntry = tree.entries.find((item) => item.path === 'library/catalog.bin');
  const manifest = JSON.parse(
    Buffer.from(api.calls.blobs.get(manifestEntry.sha), 'base64').toString('utf8'),
  );
  const catalogBytes = Buffer.from(api.calls.blobs.get(catalogEntry.sha), 'base64');
  return decryptJson(
    fixture.key,
    manifest.catalog.iv,
    new Uint8Array(catalogBytes),
    'library-catalog-v3',
  );
}

function project(id, overrides = {}) {
  return {
    id,
    name: id.toUpperCase(),
    version: 'v1',
    thumbnail: { path: `library/p-${id}/thumb.bin`, iv: 'thumb-iv' },
    files: [
      { name: 'model.dae', path: `library/p-${id}/000.bin`, iv: 'iv', encoding: 'identity', size: 10 },
    ],
    ...overrides,
  };
}

function facade(id, baseProjectId, overrides = {}) {
  return {
    id,
    name: id.toUpperCase(),
    version: 'v1',
    baseProjectId,
    files: [],
    facade: { rows: [] },
    thumbnail: { path: `library/p-${id}/thumb.bin`, iv: 'thumb-iv' },
    ...overrides,
  };
}

test('trash retention helpers use 30 days', () => {
  assert.equal(TRASH_RETENTION_DAYS, 30);
  assert.equal(TRASH_RETENTION_MS, 30 * DAY);
  const now = 1_000_000_000_000;
  assert.equal(isTrashEntryExpired({ deletedAt: now - 29 * DAY }, now), false);
  assert.equal(isTrashEntryExpired({ deletedAt: now - 30 * DAY }, now), true);
  assert.equal(isTrashEntryExpired({ deletedAt: now }, now), false);
  assert.equal(isTrashEntryExpired({}, now), false);
  assert.equal(trashDaysLeft({ deletedAt: now - 29.5 * DAY }, now), 1);
  assert.equal(trashDaysLeft({ deletedAt: now - 10 * DAY }, now), 20);
  assert.equal(trashDaysLeft({ deletedAt: now - 31 * DAY }, now), 0);
});

test('trashing a base project moves its active facade projects to the trash too', async () => {
  const now = 1_700_000_000_000;
  const fixture = await makeFixture({
    version: 3,
    projects: [project('a'), facade('fa', 'a'), project('b')],
    trash: [],
  });
  const api = createApi(fixture);

  const result = await trashLibraryProject({ projectId: 'a', key: fixture.key, api, now });

  assert.equal(result.commitSha, 'commit-1');
  assert.deepEqual(result.catalog.projects.map((entry) => entry.id), ['b']);
  assert.deepEqual(result.catalog.trash.map((entry) => entry.id).sort(), ['a', 'fa']);
  assert.ok(result.catalog.trash.every((entry) => entry.deletedAt === now));
  assert.deepEqual(result.trashedIds.sort(), ['a', 'fa']);
  assert.deepEqual(result.deletePaths, []);
  const tree = api.calls.trees[0];
  assert.equal(tree.entries.length, 2);
  assert.ok(tree.entries.every((entry) => entry.sha !== null));
  assert.equal(api.calls.commits[0].message, 'Move to trash: A');

  const stored = await committedCatalog(fixture, api);
  assert.deepEqual(stored.projects.map((entry) => entry.id), ['b']);
  assert.deepEqual(stored.trash.map((entry) => entry.id).sort(), ['a', 'fa']);
});

test('trashing a facade project leaves its base project active', async () => {
  const now = 1_700_000_000_000;
  const fixture = await makeFixture({
    version: 3,
    projects: [project('a'), facade('fa', 'a')],
  });
  const api = createApi(fixture);

  const result = await trashLibraryProject({ projectId: 'fa', key: fixture.key, api, now });

  assert.deepEqual(result.catalog.projects.map((entry) => entry.id), ['a']);
  assert.deepEqual(result.catalog.trash.map((entry) => entry.id), ['fa']);
  assert.deepEqual(result.trashedIds, ['fa']);
});

test('restoring returns a project to the library and enforces base ordering', async () => {
  const now = 1_700_000_000_000;
  const deletedAt = now - 5 * DAY;
  const fixture = await makeFixture({
    version: 3,
    projects: [project('b')],
    trash: [
      { ...project('a'), deletedAt },
      { ...facade('fa', 'a'), deletedAt },
    ],
  });
  const api = createApi(fixture);

  await assert.rejects(
    restoreLibraryProject({ projectId: 'fa', key: fixture.key, api, now }),
    (error) => error.code === 'BASE_NOT_FOUND',
  );
  assert.equal(api.calls.updates.length, 0);

  const restoredBase = await restoreLibraryProject({ projectId: 'a', key: fixture.key, api, now });
  assert.deepEqual(restoredBase.catalog.projects.map((entry) => entry.id).sort(), ['a', 'b']);
  assert.deepEqual(restoredBase.catalog.trash.map((entry) => entry.id), ['fa']);
  assert.equal(restoredBase.project.deletedAt, undefined);
  assert.equal(api.calls.commits[0].message, 'Restore library project: A');

  const restoredFacade = await restoreLibraryProject({ projectId: 'fa', key: fixture.key, api, now });
  assert.deepEqual(restoredFacade.catalog.projects.map((entry) => entry.id).sort(), ['a', 'b', 'fa']);
  assert.deepEqual(restoredFacade.catalog.trash, []);
});

test('purge deletes only unreferenced library files and removes the trash entry', async () => {
  const now = 1_700_000_000_000;
  const fixture = await makeFixture({
    version: 3,
    projects: [
      project('b', {
        files: [
          { name: 'model.dae', path: 'library/p-a/000.bin', iv: 'iv', encoding: 'identity', size: 10 },
        ],
      }),
    ],
    trash: [{ ...project('a'), deletedAt: now - DAY }],
  });
  const api = createApi(fixture);

  const result = await purgeTrashedProject({ projectId: 'a', key: fixture.key, api, now });

  assert.equal(api.calls.commits[0].message, 'Delete permanently: A');
  assert.deepEqual(result.deletePaths, ['library/p-a/thumb.bin']);
  const tree = api.calls.trees[0];
  const deletions = tree.entries.filter((entry) => entry.sha === null).map((entry) => entry.path);
  assert.deepEqual(deletions, ['library/p-a/thumb.bin']);
  assert.deepEqual(result.catalog.trash, []);
  assert.deepEqual(result.removedIds, ['a']);
});

test('purging a trashed base project also purges its trashed facade projects', async () => {
  const now = 1_700_000_000_000;
  const fixture = await makeFixture({
    version: 3,
    projects: [project('b')],
    trash: [
      { ...project('a'), deletedAt: now - 10 * DAY },
      { ...facade('fa', 'a'), deletedAt: now - 10 * DAY },
    ],
  });
  const api = createApi(fixture);

  const result = await purgeTrashedProject({ projectId: 'a', key: fixture.key, api, now });

  assert.deepEqual(result.catalog.trash, []);
  assert.deepEqual(result.removedIds.sort(), ['a', 'fa']);
  assert.deepEqual(result.deletePaths, [
    'library/p-a/000.bin',
    'library/p-a/thumb.bin',
    'library/p-fa/thumb.bin',
  ]);
  const deletions = api.calls.trees[0].entries
    .filter((entry) => entry.sha === null)
    .map((entry) => entry.path)
    .sort();
  assert.deepEqual(deletions, [
    'library/p-a/000.bin',
    'library/p-a/thumb.bin',
    'library/p-fa/thumb.bin',
  ]);
});

test('purgeExpiredTrash removes entries older than 30 days and cascades facades', async () => {
  const now = 1_700_000_000_000;
  const fixture = await makeFixture({
    version: 3,
    projects: [project('active')],
    trash: [
      { ...project('old'), deletedAt: now - 31 * DAY },
      { ...facade('fold', 'old'), deletedAt: now - 5 * DAY },
      { ...project('recent'), deletedAt: now - 10 * DAY },
    ],
  });
  const api = createApi(fixture);

  const result = await purgeExpiredTrash({ key: fixture.key, api, now });

  assert.equal(result.commitSha, 'commit-1');
  assert.deepEqual(result.removedIds.sort(), ['fold', 'old']);
  assert.deepEqual(result.catalog.trash.map((entry) => entry.id), ['recent']);
  assert.deepEqual(result.catalog.projects.map((entry) => entry.id), ['active']);
  assert.deepEqual(result.deletePaths, [
    'library/p-fold/thumb.bin',
    'library/p-old/000.bin',
    'library/p-old/thumb.bin',
  ]);
  assert.equal(api.calls.commits[0].message, 'Purge expired trash (2)');

  const clean = await purgeExpiredTrash({ key: fixture.key, api, now: now + 19 * DAY });
  assert.equal(clean.commitSha, null);
  assert.deepEqual(clean.removedIds, []);
  assert.equal(api.calls.updates.length, 1);
});

test('trashing uses the current time when now is the default clock function', async () => {
  const fixture = await makeFixture({ version: 3, projects: [project('a')] });
  const api = createApi(fixture);
  const before = Date.now();
  const result = await trashLibraryProject({ projectId: 'a', key: fixture.key, api });
  assert.equal(typeof result.catalog.trash[0].deletedAt, 'number');
  assert.ok(result.catalog.trash[0].deletedAt >= before);
  assert.ok(result.catalog.trash[0].deletedAt <= Date.now());
});

test('trashing also cleans expired trash entries in the same commit', async () => {
  const now = 1_700_000_000_000;
  const fixture = await makeFixture({
    version: 3,
    projects: [project('a')],
    trash: [{ ...project('old'), deletedAt: now - 40 * DAY }],
  });
  const api = createApi(fixture);

  const result = await trashLibraryProject({ projectId: 'a', key: fixture.key, api, now });

  assert.deepEqual(result.expiredIds, ['old']);
  assert.deepEqual(result.trashedIds, ['a']);
  assert.deepEqual(result.catalog.trash.map((entry) => entry.id), ['a']);
  assert.deepEqual(result.deletePaths, ['library/p-old/000.bin', 'library/p-old/thumb.bin']);
  const deletions = api.calls.trees[0].entries
    .filter((entry) => entry.sha === null)
    .map((entry) => entry.path)
    .sort();
  assert.deepEqual(deletions, ['library/p-old/000.bin', 'library/p-old/thumb.bin']);
});
