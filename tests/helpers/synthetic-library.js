import { expect } from '@playwright/test';

export const ORIGIN = 'http://127.0.0.1:8123';
export const TEST_PASSWORD = 'import-test-password';
export const TEST_LIBRARY_SALT = 'AAAAAAAAAAAAAAAAAAAAAA==';
export const TEST_TOKEN = 'github_pat_import_test_token';

/**
 * The app locks the library (and therefore closes the import dialog) while it
 * bootstraps, so the dialog may only be opened once that has settled.
 */
export async function waitForLibrary(page) {
  await page.waitForFunction(() => globalThis.document.body.classList.contains('library-open'));
}

export async function installSyntheticLibrary(page, projects = [], { trash = [] } = {}) {
  await page.goto('/');
  return page.evaluate(async ({ password, salt, projects: seeded, trash: seededTrash }) => {
    const cryptoModule = await import('/src/security/crypto.js');
    const encryption = {
      kdf: 'PBKDF2-SHA256',
      iterations: 600000,
      salt,
    };
    const key = await cryptoModule.deriveKey(password, encryption);
    const check = await cryptoModule.encryptBytes(
      key,
      cryptoModule.textBytes('holzviewer-check-v1'),
      'library-check',
    );
    encryption.check = { iv: check.iv, data: cryptoModule.toBase64(check.data) };

    const encryptedCatalog = await cryptoModule.encryptJson(
      key,
      { version: 3, projects: seeded, trash: seededTrash },
      'library-catalog-v3',
    );
    const manifest = {
      version: 3,
      encryption,
      catalog: { path: 'library/catalog.bin', iv: encryptedCatalog.iv },
    };
    return {
      manifest,
      catalogBase64: cryptoModule.toBase64(encryptedCatalog.data),
    };
  }, { password: TEST_PASSWORD, salt: TEST_LIBRARY_SALT, projects, trash });
}

export async function installLibraryRoutes(page, library, { largeCatalog = false } = {}) {
  const state = {
    commitSha: 'base-commit-0001',
    treeSha: 'base-tree-0001',
    largeCatalog: Boolean(largeCatalog),
    sequence: 0,
    blobs: new Map(),
    blobPaths: new Map(),
    pendingTree: [],
    requests: [],
    blobPayloads: [],
    rawBodies: [],
    treePaths: [],
    deletedPaths: [],
    pagesStatus: 'building',
    verifyStatus: 200,
    adminTokenRecord: null,
    tokenRequests: 0,
    apiDelayMs: 0,
    setPages(status) {
      this.pagesStatus = status;
    },
    count(method, suffix) {
      return this.requests.filter((entry) => (
        entry.method === method && entry.path.endsWith(suffix)
      )).length;
    },
  };

  const cors = {
    'access-control-allow-origin': ORIGIN,
    'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS',
    'access-control-allow-headers': 'authorization, content-type, accept, x-github-api-version',
    'access-control-max-age': '600',
  };

  const json = (route, status, body) => route.fulfill({
    status,
    headers: { ...cors, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

  await page.route(/http:\/\/127\.0\.0\.1:8123\/library\/p-[0-9a-f]+\/.+\.bin$/, (route) => {
    const pathname = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\//, '');
    const sha = state.blobPaths.get(pathname);
    const base64 = sha ? state.blobs.get(sha) : null;
    if (!base64) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({
      status: 200,
      headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' },
      body: Buffer.from(base64, 'base64'),
    });
  });

  await page.route(`${ORIGIN}/library/projects.json`, (route) => route.fulfill({
    status: 200,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify(library.manifest),
  }));

  await page.route(`${ORIGIN}/library/catalog.bin`, (route) => route.fulfill({
    status: 200,
    headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' },
    body: Buffer.from(library.catalogBase64, 'base64'),
  }));

  await page.route(/\/library\/admin-token\.json(\?.*)?$/, (route) => {
    state.tokenRequests += 1;
    if (!state.adminTokenRecord) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({
      status: 200,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: JSON.stringify(state.adminTokenRecord),
    });
  });

  await page.route('https://api.github.com/**', async (route) => {
    const request = route.request();
    const method = request.method();
    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors, body: '' });
      return;
    }

    if (state.apiDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, state.apiDelayMs));
    }

    const path = new URL(request.url()).pathname;
    const body = method === 'GET' ? null : request.postDataJSON();
    const prefix = '/repos/btpikprojects/holzviewer';
    state.requests.push({ method, path, body });

    if (path === prefix && method === 'GET') {
      if (state.verifyStatus !== 200) {
        await json(route, state.verifyStatus, { message: 'Bad credentials' });
        return;
      }
      await json(route, 200, {
        full_name: 'btpikprojects/holzviewer',
        permissions: { push: true },
      });
      return;
    }

    if (path === `${prefix}/git/ref/heads/main` && method === 'GET') {
      await json(route, 200, { object: { sha: state.commitSha } });
      return;
    }

    if (path.startsWith(`${prefix}/git/commits/`) && method === 'GET') {
      await json(route, 200, { sha: state.commitSha, tree: { sha: state.treeSha } });
      return;
    }

    if (path === `${prefix}/contents/library/projects.json` && method === 'GET') {
      await json(route, 200, {
        content: Buffer.from(JSON.stringify(library.manifest), 'utf8').toString('base64'),
        encoding: 'base64',
      });
      return;
    }

    if (path === `${prefix}/contents/library/catalog.bin` && method === 'GET') {
      if (state.largeCatalog) {
        await json(route, 200, {
          content: '',
          encoding: 'none',
          sha: 'catalog-blob-sha',
          size: Buffer.from(library.catalogBase64, 'base64').length,
        });
      } else {
        await json(route, 200, { content: library.catalogBase64, encoding: 'base64' });
      }
      return;
    }

    if (path === `${prefix}/git/blobs/catalog-blob-sha` && method === 'GET') {
      await json(route, 200, { content: library.catalogBase64, encoding: 'base64' });
      return;
    }

    if (path === `${prefix}/git/blobs` && method === 'POST') {
      const sha = `blob-${state.sequence += 1}`;
      state.blobs.set(sha, body.content);
      state.blobPayloads.push(body.content);
      state.rawBodies.push(request.postData() || '');
      await json(route, 201, { sha });
      return;
    }

    if (path === `${prefix}/git/trees` && method === 'POST') {
      const sha = `tree-${state.sequence += 1}`;
      state.pendingTree = body.tree;
      state.treePaths.push(...body.tree.map((entry) => entry.path));
      await json(route, 201, { sha });
      return;
    }

    if (path === `${prefix}/git/commits` && method === 'POST') {
      await json(route, 201, { sha: `commit-${state.sequence += 1}` });
      return;
    }

    if (path === `${prefix}/git/refs/heads/main` && method === 'PATCH') {
      state.commitSha = body.sha;
      state.treeSha = `tree-of-${body.sha}`;
      for (const entry of state.pendingTree) {
        if (entry.sha === null) {
          state.blobPaths.delete(entry.path);
          state.deletedPaths.push(entry.path);
          continue;
        }
        const base64 = state.blobs.get(entry.sha);
        if (!base64) continue;
        state.blobPaths.set(entry.path, entry.sha);
        if (entry.path === 'library/projects.json') {
          library.manifest = JSON.parse(Buffer.from(base64, 'base64').toString('utf8'));
        } else if (entry.path === 'library/catalog.bin') {
          library.catalogBase64 = base64;
        } else if (entry.path === 'library/admin-token.json') {
          state.adminTokenRecord = JSON.parse(Buffer.from(base64, 'base64').toString('utf8'));
        }
      }
      state.pendingTree = [];
      await json(route, 200, { object: { sha: body.sha } });
      return;
    }

    if (path === `${prefix}/pages/builds/latest` && method === 'GET') {
      if (state.pagesStatus === 'missing') {
        await json(route, 404, { message: 'Not Found' });
      } else {
        await json(route, 200, { status: state.pagesStatus });
      }
      return;
    }

    await json(route, 404, { message: `Unhandled ${method} ${path}` });
  });

  return state;
}

export async function unlockSyntheticLibrary(page, path = '/') {
  await page.goto(path);
  await waitForLibrary(page);
  await page.locator('#libraryPassword').fill(TEST_PASSWORD);
  await page.locator('#libraryUnlockButton').click();
  await expect(page.locator('#libraryGrid')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#btnImportProject')).toBeVisible();
}
