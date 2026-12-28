import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GITHUB_OWNER,
  GITHUB_REPO,
  createGitHubImportClient,
} from '../../src/library/import/github-api.js';
import { LibraryImportError } from '../../src/library/import/import-errors.js';

function jsonResponse(status, body = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function createFetch(...responses) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (!responses.length) throw new Error(`Unexpected request: ${url}`);
    const next = responses.shift();
    return typeof next === 'function' ? next(url, options) : next;
  };
  return { calls, fetchImpl };
}

function clientWith(fetchImpl, options = {}) {
  return createGitHubImportClient({ token: 'secret', fetchImpl, ...options });
}

function bodyOf(call) {
  return JSON.parse(call.options.body);
}

test('exports the repository constants and exposes client coordinates', () => {
  assert.equal(GITHUB_OWNER, 'btpikprojects');
  assert.equal(GITHUB_REPO, 'holzviewer');

  const client = clientWith(async () => jsonResponse(200));
  assert.equal(client.owner, 'btpikprojects');
  assert.equal(client.repo, 'holzviewer');
  assert.equal(client.branch, 'main');
});

test('verify sends the required GitHub headers and returns repository data', async () => {
  const { calls, fetchImpl } = createFetch(
    jsonResponse(200, { full_name: 'btpikprojects/holzviewer', permissions: { push: true } }),
  );
  const client = clientWith(fetchImpl);

  const result = await client.verify();

  assert.equal(result.full_name, 'btpikprojects/holzviewer');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.github.com/repos/btpikprojects/holzviewer');
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer secret');
  assert.equal(calls[0].options.headers.Accept, 'application/vnd.github+json');
  assert.equal(calls[0].options.headers['X-GitHub-Api-Version'], '2022-11-28');
  assert.equal(calls[0].options.cache, 'no-store');
  assert.equal(calls[0].options.body, undefined);
});

test('normalizes a pasted token before sending it', async () => {
  const { calls, fetchImpl } = createFetch(
    jsonResponse(200, { permissions: { push: true } }),
  );
  const client = createGitHubImportClient({
    token: '  Bearer  github_pat_abc \u200bdef  ',
    fetchImpl,
  });

  await client.verify();

  assert.equal(calls[0].options.headers.Authorization, 'Bearer github_pat_abcdef');
});

test('rejects a token that normalizes to nothing', () => {
  assert.throws(
    () => createGitHubImportClient({ token: ' \u200b ', fetchImpl: async () => {} }),
    (error) => error instanceof LibraryImportError && error.code === 'TOKEN_INVALID',
  );
});

test('verify rejects a token without push permission', async () => {
  const client = clientWith(
    async () => jsonResponse(200, { login: 'x', permissions: { push: false } }),
  );

  await assert.rejects(client.verify(), (error) => (
    error instanceof LibraryImportError && error.code === 'TOKEN_FORBIDDEN'
  ));
});

test('verify accepts admin or maintain permission', async () => {
  for (const permission of ['admin', 'maintain']) {
    const client = clientWith(async () => jsonResponse(200, {
      permissions: { [permission]: true },
    }));
    const result = await client.verify();
    assert.deepEqual(result.permissions, { [permission]: true });
  }
});

test('getBase reads the branch ref and then its tree', async () => {
  const { calls, fetchImpl } = createFetch(
    jsonResponse(200, { object: { sha: 'base-commit', type: 'commit' } }),
    jsonResponse(200, { sha: 'base-commit', tree: { sha: 'base-tree' } }),
  );
  const client = clientWith(fetchImpl);

  assert.deepEqual(await client.getBase(), {
    commitSha: 'base-commit',
    treeSha: 'base-tree',
  });
  assert.equal(calls[0].url, 'https://api.github.com/repos/btpikprojects/holzviewer/git/ref/heads/main');
  assert.equal(calls[1].url, 'https://api.github.com/repos/btpikprojects/holzviewer/git/commits/base-commit');
});

test('getBase honours custom owner, repo and branch options', async () => {
  const { calls, fetchImpl } = createFetch(
    jsonResponse(200, { object: { sha: 'commit' } }),
    jsonResponse(200, { tree: { sha: 'tree' } }),
  );
  const client = clientWith(fetchImpl, { owner: 'someone', repo: 'thing', branch: 'release' });

  assert.deepEqual(await client.getBase(), { commitSha: 'commit', treeSha: 'tree' });
  assert.equal(calls[0].url, 'https://api.github.com/repos/someone/thing/git/ref/heads/release');
  assert.equal(calls[1].url, 'https://api.github.com/repos/someone/thing/git/commits/commit');
});

test('getFile decodes base64 contents returned by the contents API', async () => {
  const expected = new TextEncoder().encode('{"version":3,"projects":[]}');
  const base64 = Buffer.from(expected).toString('base64');
  const wrapped = `${base64.slice(0, 8)}\n${base64.slice(8)}`;
  const { calls, fetchImpl } = createFetch(
    jsonResponse(200, { content: wrapped, encoding: 'base64' }),
  );
  const client = clientWith(fetchImpl);

  assert.deepEqual(await client.getFile('library/projects.json', 'base-sha'), expected);
  assert.equal(
    calls[0].url,
    'https://api.github.com/repos/btpikprojects/holzviewer/contents/library/projects.json?ref=base-sha',
  );
});

test('getFile falls back to the Git blob API when the contents API omits inline content', async () => {
  const expected = new TextEncoder().encode('{"version":3,"projects":[{"id":"large"}]}');
  const base64 = Buffer.from(expected).toString('base64');
  const wrapped = `${base64.slice(0, 10)}\n${base64.slice(10)}`;
  const { calls, fetchImpl } = createFetch(
    jsonResponse(200, { content: '', encoding: 'none', sha: 'blob-large', size: expected.length }),
    jsonResponse(200, { content: wrapped, encoding: 'base64', size: expected.length }),
  );
  const client = clientWith(fetchImpl);

  assert.deepEqual(await client.getFile('library/catalog.bin', 'base-sha'), expected);
  assert.equal(calls.length, 2);
  assert.equal(
    calls[0].url,
    'https://api.github.com/repos/btpikprojects/holzviewer/contents/library/catalog.bin?ref=base-sha',
  );
  assert.equal(
    calls[1].url,
    'https://api.github.com/repos/btpikprojects/holzviewer/git/blobs/blob-large',
  );
  assert.equal(calls[1].options.method, 'GET');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer secret');
});

test('getFile throws FILE_TOO_LARGE when blob content is also unavailable', async () => {
  const client = clientWith(async (url) => (
    url.includes('/contents/')
      ? jsonResponse(200, { content: '', encoding: 'none', sha: 'blob-huge' })
      : jsonResponse(200, { content: '', encoding: 'none', sha: 'blob-huge' })
  ));

  await assert.rejects(client.getFile('library/catalog.bin', 'base-sha'), (error) => (
    error instanceof LibraryImportError && error.code === 'FILE_TOO_LARGE'
  ));
});

test('createBlob posts base64 content and returns the blob sha', async () => {
  const { calls, fetchImpl } = createFetch(jsonResponse(201, { sha: 'blob-sha' }));
  const client = clientWith(fetchImpl);

  assert.equal(await client.createBlob('AQID'), 'blob-sha');
  assert.equal(calls[0].url, 'https://api.github.com/repos/btpikprojects/holzviewer/git/blobs');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.headers['Content-Type'], 'application/json');
  assert.deepEqual(bodyOf(calls[0]), { content: 'AQID', encoding: 'base64' });
});

test('createTree posts a base tree with blob entries and returns the tree sha', async () => {
  const { calls, fetchImpl } = createFetch(jsonResponse(201, { sha: 'tree-sha' }));
  const client = clientWith(fetchImpl);

  const sha = await client.createTree('base-tree', [
    { path: 'library/p-1/000.bin', sha: 'blob-1' },
    { path: 'library/catalog.bin', sha: 'blob-2' },
  ]);

  assert.equal(sha, 'tree-sha');
  assert.equal(calls[0].url, 'https://api.github.com/repos/btpikprojects/holzviewer/git/trees');
  assert.equal(calls[0].options.method, 'POST');
  assert.deepEqual(bodyOf(calls[0]), {
    base_tree: 'base-tree',
    tree: [
      { path: 'library/p-1/000.bin', mode: '100644', type: 'blob', sha: 'blob-1' },
      { path: 'library/catalog.bin', mode: '100644', type: 'blob', sha: 'blob-2' },
    ],
  });
});

test('createTree marks entries with a null sha for deletion', async () => {
  const { calls, fetchImpl } = createFetch(jsonResponse(201, { sha: 'tree-sha' }));
  const client = clientWith(fetchImpl);

  await client.createTree('base-tree', [
    { path: 'library/p-1/000.bin', sha: null },
    { path: 'library/catalog.bin', sha: 'blob-2' },
  ]);

  assert.deepEqual(bodyOf(calls[0]).tree, [
    { path: 'library/p-1/000.bin', mode: '100644', type: 'blob', sha: null },
    { path: 'library/catalog.bin', mode: '100644', type: 'blob', sha: 'blob-2' },
  ]);
});

test('createTree keeps a 422 response as GITHUB_ERROR rather than a ref conflict', async () => {
  const client = clientWith(async () => jsonResponse(422, { message: 'Invalid tree' }));

  await assert.rejects(client.createTree('base-tree', []), (error) => (
    error instanceof LibraryImportError && error.code === 'GITHUB_ERROR'
  ));
});

test('createCommit posts the message, tree and parents and returns the commit sha', async () => {
  const { calls, fetchImpl } = createFetch(jsonResponse(201, { sha: 'commit-sha' }));
  const client = clientWith(fetchImpl);

  const sha = await client.createCommit({
    message: 'Add imported project',
    tree: 'tree-sha',
    parents: ['base-commit'],
  });

  assert.equal(sha, 'commit-sha');
  assert.equal(calls[0].url, 'https://api.github.com/repos/btpikprojects/holzviewer/git/commits');
  assert.equal(calls[0].options.method, 'POST');
  assert.deepEqual(bodyOf(calls[0]), {
    message: 'Add imported project',
    tree: 'tree-sha',
    parents: ['base-commit'],
  });
});

test('updateRef patches the branch with force false', async () => {
  const { calls, fetchImpl } = createFetch(jsonResponse(200, { object: { sha: 'commit-sha' } }));
  const client = clientWith(fetchImpl);

  await client.updateRef('commit-sha');

  assert.equal(calls[0].url, 'https://api.github.com/repos/btpikprojects/holzviewer/git/refs/heads/main');
  assert.equal(calls[0].options.method, 'PATCH');
  assert.deepEqual(bodyOf(calls[0]), { sha: 'commit-sha', force: false });
});

test('updateRef maps a 409 response to REF_CONFLICT', async () => {
  const client = clientWith(
    async () => jsonResponse(409, { message: 'Update is not a fast forward' }),
  );

  await assert.rejects(client.updateRef('commit-sha'), (error) => (
    error instanceof LibraryImportError && error.code === 'REF_CONFLICT'
  ));
});

test('updateRef maps a 422 non-fast-forward response to REF_CONFLICT', async () => {
  const client = clientWith(
    async () => jsonResponse(422, { message: 'Update is not a fast forward' }),
  );

  await assert.rejects(client.updateRef('commit-sha'), (error) => (
    error instanceof LibraryImportError && error.code === 'REF_CONFLICT'
  ));
});

test('getPagesBuild returns the latest build, or null when Pages is unavailable', async () => {
  const build = { status: 'built', commit: 'abc123' };
  const success = clientWith(async () => jsonResponse(200, build));
  assert.deepEqual(await success.getPagesBuild(), build);

  const missing = clientWith(async () => jsonResponse(404, { message: 'Not Found' }));
  assert.equal(await missing.getPagesBuild(), null);
});

test('maps GitHub status codes to library import error codes', async (t) => {
  const cases = [
    [401, 'TOKEN_INVALID'],
    [403, 'TOKEN_FORBIDDEN'],
    [404, 'REPO_NOT_FOUND'],
    [429, 'RATE_LIMIT'],
    [500, 'GITHUB_ERROR'],
    [502, 'GITHUB_ERROR'],
    [503, 'GITHUB_ERROR'],
  ];

  for (const [status, code] of cases) {
    await t.test(`${status} -> ${code}`, async () => {
      const client = clientWith(async () => jsonResponse(status, { message: 'nope' }));
      await assert.rejects(client.verify(), (error) => (
        error instanceof LibraryImportError
        && error.code === code
        && error.details.status === status
      ));
    });
  }
});

test('maps a network failure to GITHUB_ERROR', async () => {
  const client = clientWith(async () => {
    throw new TypeError('Failed to fetch');
  });

  await assert.rejects(client.verify(), (error) => (
    error instanceof LibraryImportError && error.code === 'GITHUB_ERROR'
  ));
});

test('never includes the token in error messages or details', async () => {
  const token = 'github_pat_super_secret_value';
  const client = createGitHubImportClient({
    token,
    fetchImpl: async () => jsonResponse(403, { message: `Bad credentials for ${token}` }),
  });

  await assert.rejects(client.verify(), (error) => {
    assert.ok(!error.message.includes(token));
    assert.ok(!JSON.stringify(error.details).includes(token));
    return true;
  });
});

test('commitFile retries the whole sequence on a ref conflict', async () => {
  const { calls, fetchImpl } = createFetch(
    jsonResponse(200, { object: { sha: 'base-1' } }),
    jsonResponse(200, { sha: 'base-1', tree: { sha: 'tree-1' } }),
    jsonResponse(201, { sha: 'blob-1' }),
    jsonResponse(201, { sha: 'new-tree-1' }),
    jsonResponse(201, { sha: 'commit-1' }),
    jsonResponse(409, { message: 'Update is not a fast forward' }),
    jsonResponse(200, { object: { sha: 'base-2' } }),
    jsonResponse(200, { sha: 'base-2', tree: { sha: 'tree-2' } }),
    jsonResponse(201, { sha: 'blob-2' }),
    jsonResponse(201, { sha: 'new-tree-2' }),
    jsonResponse(201, { sha: 'commit-2' }),
    jsonResponse(200, { object: { sha: 'commit-2' } }),
  );
  const client = clientWith(fetchImpl);

  const sha = await client.commitFile(
    'library/admin-token.json',
    'AQID',
    'Store encrypted import token',
  );

  assert.equal(sha, 'commit-2');
  assert.equal(calls.length, 12);
  assert.deepEqual(bodyOf(calls[4]), {
    message: 'Store encrypted import token',
    tree: 'new-tree-1',
    parents: ['base-1'],
  });
  assert.deepEqual(bodyOf(calls[8]), { content: 'AQID', encoding: 'base64' });
  assert.deepEqual(bodyOf(calls[10]), {
    message: 'Store encrypted import token',
    tree: 'new-tree-2',
    parents: ['base-2'],
  });
});
