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
import { saveFacadeProject } from '../../src/library/save-facade-project.js';

const PASSPHRASE = 'library test passphrase';
const SALT = 'AAAAAAAAAAAAAAAAAAAAAA==';

const baseProject = {
  id: 'base-1',
  name: 'Gable base',
  version: 'v1',
  thumbnail: { path: 'library/p-base/thumb.bin', iv: 'thumb-iv' },
  files: [
    {
      name: 'gable.obj',
      path: 'library/p-base/000.bin',
      iv: 'file-iv',
      encoding: 'identity',
      size: 10,
    },
  ],
};

const facadeProject = {
  id: 'facade-1',
  name: 'Old facade',
  version: 'v1',
  baseProjectId: 'base-1',
  facade: {
    schema: 1,
    color: '#c7d0da',
    offset: 0.07,
    rows: [
      {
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
      },
    ],
  },
  thumbnail: { path: 'library/p-old/thumb.bin', iv: 'old-iv' },
  files: [],
};

const facade = {
  schema: 1,
  color: '#ffffff',
  offset: 0.08,
  rows: [
    {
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
    },
  ],
};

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

async function readCommittedCatalog(api, key) {
  const nextManifest = JSON.parse(committed(api, 'library/projects.json').toString('utf8'));
  return {
    manifest: nextManifest,
    catalog: await decryptJson(
      key,
      nextManifest.catalog.iv,
      fromBase64(committed(api, 'library/catalog.bin').toString('base64')),
      'library-catalog-v3',
    ),
  };
}

function save(api, fixture, overrides = {}) {
  return saveFacadeProject({
    projectId: null,
    baseProjectId: 'base-1',
    name: 'Gable facade',
    facade,
    key: fixture.key,
    api,
    thumbnailBlob: new Blob([new Uint8Array([1, 2, 3])]),
    now: () => 123456,
    random: (length) => new Uint8Array(length).fill(7),
    ...overrides,
  });
}

test('creates a facade project with only a thumbnail, catalog and manifest', async () => {
  const fixture = await makeFixture([baseProject]);
  const api = createApi(fixture);

  const result = await save(api, fixture);

  assert.equal(result.created, true);
  assert.equal(result.project.id, 'imported-123456-0707070707070707');
  assert.equal(result.project.name, 'Gable facade');
  assert.equal(result.project.version, '123456');
  assert.equal(result.project.baseProjectId, 'base-1');
  assert.deepEqual(result.project.files, []);
  assert.equal(result.project.facade.rows.length, 1);
  assert.equal(result.project.facade.color, '#ffffff');
  assert.equal(result.catalog.projects.length, 2);

  const paths = api.calls.trees[0].entries.map((entry) => entry.path).sort();
  assert.deepEqual(paths, [
    'library/catalog.bin',
    'library/p-0707070707070707/thumb.bin',
    'library/projects.json',
  ]);
  assert.equal(paths.some((path) => path.endsWith('000.bin')), false);
  assert.equal(api.calls.blobs.size, 3);

  const committedCatalog = await readCommittedCatalog(api, fixture.key);
  assert.equal(committedCatalog.catalog.projects.length, 2);
  assert.equal(committedCatalog.catalog.projects[1].baseProjectId, 'base-1');
  assert.equal(committedCatalog.catalog.projects[1].files.length, 0);
});

test('updates the same facade project and keeps its thumbnail path', async () => {
  const fixture = await makeFixture([baseProject, facadeProject]);
  const api = createApi(fixture);

  const result = await save(api, fixture, {
    projectId: 'facade-1',
    name: 'Renamed facade',
    facade: { ...facade, color: '#111111', offset: 0.12 },
  });

  assert.equal(result.created, false);
  assert.equal(result.catalog.projects.length, 2);
  assert.equal(result.project.id, 'facade-1');
  assert.equal(result.project.name, 'Renamed facade');
  assert.equal(result.project.baseProjectId, 'base-1');
  assert.equal(result.project.version, '123456');
  assert.deepEqual(result.project.files, []);
  assert.equal(result.project.thumbnail.path, 'library/p-old/thumb.bin');

  const paths = api.calls.trees[0].entries.map((entry) => entry.path).sort();
  assert.deepEqual(paths, [
    'library/catalog.bin',
    'library/p-old/thumb.bin',
    'library/projects.json',
  ]);

  const committedCatalog = await readCommittedCatalog(api, fixture.key);
  assert.notEqual(committedCatalog.manifest.catalog.iv, fixture.manifest.catalog.iv);
  assert.equal(committedCatalog.catalog.projects[1].name, 'Renamed facade');
  assert.equal(committedCatalog.catalog.projects[1].facade.color, '#111111');
});

test('refuses a missing base project', async () => {
  const fixture = await makeFixture([baseProject]);
  const api = createApi(fixture);

  await assert.rejects(
    save(api, fixture, { baseProjectId: 'missing' }),
    (error) => error.code === 'BASE_NOT_FOUND',
  );
});

test('refuses a base project that is itself a facade', async () => {
  const fixture = await makeFixture([{ ...baseProject, baseProjectId: 'other' }]);
  const api = createApi(fixture);

  await assert.rejects(
    save(api, fixture),
    (error) => error.code === 'BASE_INVALID',
  );
});

test('refuses a base project without files', async () => {
  const fixture = await makeFixture([{ ...baseProject, files: [] }]);
  const api = createApi(fixture);

  await assert.rejects(
    save(api, fixture),
    (error) => error.code === 'BASE_INVALID',
  );
});

test('refuses an unknown facade project', async () => {
  const fixture = await makeFixture([baseProject]);
  const api = createApi(fixture);

  await assert.rejects(
    save(api, fixture, { projectId: 'missing' }),
    (error) => error.code === 'PROJECT_NOT_FOUND',
  );
});

test('refuses an empty facade payload', async () => {
  const fixture = await makeFixture([baseProject]);
  const api = createApi(fixture);

  await assert.rejects(
    save(api, fixture, { facade: { schema: 1, rows: [] } }),
    (error) => error.code === 'FACADE_EMPTY',
  );
});

test('refuses invalid names', async () => {
  const fixture = await makeFixture([baseProject]);
  const api = createApi(fixture);

  await assert.rejects(
    save(api, fixture, { name: '   ' }),
    (error) => error.code === 'NAME_REQUIRED',
  );
  await assert.rejects(
    save(api, fixture, { name: 'x'.repeat(81) }),
    (error) => error.code === 'NAME_TOO_LONG',
  );
});

test('retries a ref conflict from the fresh base', async () => {
  const fixture = await makeFixture([baseProject]);
  const api = createApi(fixture, { conflicts: 1 });

  const result = await save(api, fixture);

  assert.equal(result.created, true);
  assert.equal(api.calls.bases, 2);
  assert.equal(api.calls.commits.length, 2);
  assert.equal(api.calls.commits.at(-1).parents[0], 'base-2');
  assert.equal(result.commitSha, 'commit-2');
});

test('recovers from several ref conflicts with the extended retry budget', async () => {
  const fixture = await makeFixture([baseProject]);
  const api = createApi(fixture, { conflicts: 4 });

  const result = await save(api, fixture);

  assert.equal(result.created, true);
  assert.equal(api.calls.bases, 5);
  assert.equal(api.calls.commits.length, 5);
  assert.equal(result.commitSha, 'commit-5');
});

test('commits the new Blende rows into the saved catalog', async () => {
  const fixture = await makeFixture([baseProject]);
  const api = createApi(fixture);
  const rows = [
    ...facade.rows,
    {
      kind: 'blende',
      elementId: 'bsh4',
      origin: [0, 3.57, 15.885],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 1.1293,
      height: 1,
      rowHeight: 0.44,
      effectiveWidth: 1.0804,
      count: 5,
      length: 5.2,
      bottomY: 3.57,
      color: '#383e42',
      offset: -0.02,
      hidden: true,
      hiddenSheets: [1],
    },
    {
      kind: 'blende',
      elementId: 'bsh1',
      strip: true,
      origin: [0, 3.55, 15.88],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 3.55,
      height: 0.1219,
      rowHeight: 0.1219,
      effectiveWidth: 3.43,
      count: 2,
      length: 6.16,
      bottomY: 3.55,
      color: '#383e42',
      offset: -0.02,
    },
    {
      kind: 'blende',
      elementId: 'bsh3',
      strip: true,
      cap: true,
      origin: [0, 3.64, 15.88],
      axisX: [1, 0, 0],
      axisY: [0, 1, 0],
      axisZ: [0, 0, 1],
      width: 3.55,
      height: 0.13,
      rowHeight: 0.13,
      effectiveWidth: 3.45,
      count: 2,
      length: 6.16,
      bottomY: 3.51,
      color: '#383e42',
      offset: 0,
    },
  ];

  await save(api, fixture, { facade: { ...facade, rows } });

  const committedCatalog = await readCommittedCatalog(api, fixture.key);
  const savedProject = committedCatalog.catalog.projects.find((project) => project.baseProjectId === 'base-1');
  const savedRows = savedProject.facade.rows;
  assert.deepEqual(savedRows.map((row) => row.elementId), ['wandtrapezblech', 'bsh4', 'bsh1', 'bsh3']);
  assert.equal(savedRows[1].kind, 'blende');
  assert.equal(savedRows[1].rowHeight, 0.44);
  assert.equal(savedRows[1].offset, -0.02);
  assert.equal(savedRows[1].hidden, true);
  assert.deepEqual(savedRows[1].hiddenSheets, [1]);
  assert.equal(savedRows[2].kind, 'blende');
  assert.equal(savedRows[2].strip, true);
  assert.equal(savedRows[2].offset, -0.02);
  assert.equal(savedRows[3].kind, 'blende');
  assert.equal(savedRows[3].strip, true);
  assert.equal(savedRows[3].cap, true);
});
