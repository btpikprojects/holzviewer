import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import {
  createAdminTokenRecord,
  decryptAutoAdminToken,
  readAdminTokenRecord,
} from '../src/library/import/admin-token.js';
import { decryptJson, deriveKey } from '../src/security/crypto.js';

const password = process.env.LIBRARY_PASSWORD;
const IMPORT_UI = '/src/library/import/import-ui.js';
const GABLE = ['tests/fixtures/gable/gable.obj', 'tests/fixtures/gable/gable.mtl'];
const SECRET = 'github_pat_test_secret_value';
const ORIGIN = 'http://127.0.0.1:8123';
const TEST_PASSWORD = 'import-test-password';
const TEST_LIBRARY_SALT = 'AAAAAAAAAAAAAAAAAAAAAA==';
const TEST_TOKEN = 'github_pat_import_test_token';

/**
 * The app locks the library (and therefore closes the import dialog) while it
 * bootstraps, so the dialog may only be opened once that has settled.
 */
async function waitForLibrary(page) {
  await page.waitForFunction(() => globalThis.document.body.classList.contains('library-open'));
}

/**
 * Opens the import dialog through the module API. The dialog is available to
 * every library user; the library button that opens it needs an unlocked
 * library.
 */
async function openImportDialog(page) {
  await page.goto('/');
  await waitForLibrary(page);
  await page.evaluate(async (moduleUrl) => {
    const module = await import(moduleUrl);
    module.initLibraryImport({ getKey: () => null, getManifest: () => null });
    module.openImportDialog();
  }, IMPORT_UI);
  await expect(page.locator('#importDialog')).toBeVisible();
}

test('import is available without the admin flag', async ({ page }) => {
  await page.goto('/');
  await waitForLibrary(page);
  await page.evaluate(async () => {
    const { state } = await import('/src/core/state.js');
    const libraryUi = await import('/src/library/library-ui.js');
    state.libraryUnlocked = true;
    libraryUi.syncImportButton();
  });

  await expect(page.locator('#btnImportProject')).toBeVisible();
  await page.locator('#btnImportProject').click();
  await expect(page.locator('#importDialog')).toBeVisible();
});

test('admin import stays hidden while the library is locked', async ({ page }) => {
  await page.goto('/');
  await waitForLibrary(page);
  await expect(page.locator('#btnImportProject')).toHaveCount(1);
  await expect(page.locator('#btnImportProject')).toBeHidden();
  await expect(page.locator('#importDialog')).toHaveCount(0);
});

test('admin import button appears for an unlocked library and opens the dialog', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const { state } = await import('/src/core/state.js');
    const libraryUi = await import('/src/library/library-ui.js');
    state.libraryUnlocked = true;
    libraryUi.syncImportButton();
  });

  await expect(page.locator('#btnImportProject')).toBeVisible();
  await page.locator('#btnImportProject').click();
  await expect(page.locator('#importDialog')).toBeVisible();
  await expect(page.locator('#importToken')).toBeVisible();
});

test('admin import allows the GitHub API in the content security policy', async ({ page }) => {
  await page.goto('/');
  const policy = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content');
  const connectSrc = policy
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('connect-src'));
  expect(connectSrc).toContain('https://api.github.com');
});

test('admin import token field is masked and never persisted', async ({ page }) => {
  await openImportDialog(page);

  const token = page.locator('#importToken');
  await expect(token).toHaveAttribute('type', 'password');
  await expect(token).toHaveAttribute('autocomplete', 'off');
  await token.fill(SECRET);

  const leak = await page.evaluate(() => {
    const dump = (storage) => {
      const entries = [];
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        entries.push(`${key}=${storage.getItem(key)}`);
      }
      return entries.join('|');
    };
    return {
      local: dump(globalThis.localStorage),
      session: dump(globalThis.sessionStorage),
      cookie: globalThis.document.cookie,
      url: globalThis.location.href,
      dialog: globalThis.document.getElementById('importDialog').textContent,
    };
  });
  expect(leak.local).not.toContain(SECRET);
  expect(leak.session).not.toContain(SECRET);
  expect(leak.cookie).not.toContain(SECRET);
  expect(leak.url).not.toContain(SECRET);
  expect(leak.dialog).not.toContain(SECRET);

  await page.locator('#btnImportClose').click();
  await expect(page.locator('#importDialog')).toBeHidden();
  await page.evaluate(async (moduleUrl) => {
    const module = await import(moduleUrl);
    module.openImportDialog();
  }, IMPORT_UI);
  await expect(page.locator('#importToken')).toHaveValue('');

  await page.reload();
  await waitForLibrary(page);
  await page.evaluate(async (moduleUrl) => {
    const module = await import(moduleUrl);
    module.openImportDialog();
  }, IMPORT_UI);
  await expect(page.locator('#importToken')).toHaveValue('');
});

test('admin import token check verifies the repository and hides the token', async ({ page }) => {
  await openImportDialog(page);

  await page.evaluate(() => {
    globalThis.__importFetchCalls = [];
    globalThis.fetch = async (url, init) => {
      globalThis.__importFetchCalls.push({
        url: String(url),
        authorization: init?.headers?.Authorization ?? '',
      });
      return new globalThis.Response(
        JSON.stringify({ full_name: 'btpikprojects/holzviewer', permissions: { push: true } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    };
  });

  await page.locator('#importToken').fill(`Bearer ${SECRET}`);
  await page.locator('#importTokenCheck').click();

  await expect(page.locator('#importTokenStatus')).toContainText('btpikprojects/holzviewer');
  await expect(page.locator('#importDialog')).not.toContainText(SECRET);

  const calls = await page.evaluate(() => globalThis.__importFetchCalls);
  expect(calls).toHaveLength(1);
  expect(calls[0].url).toBe('https://api.github.com/repos/btpikprojects/holzviewer');
  expect(calls[0].authorization).toBe(`Bearer ${SECRET}`);
});

test('admin import token check without a token fails without a request', async ({ page }) => {
  await openImportDialog(page);

  const requests = [];
  page.on('request', (request) => {
    if (request.url().includes('api.github.com')) requests.push(request.url());
  });

  await page.locator('#importTokenCheck').click();
  await expect(page.locator('#importTokenStatus')).toContainText('token is required');
  expect(requests).toEqual([]);
});

test('admin import fills the file list and picks the main model', async ({ page }) => {
  await openImportDialog(page);
  await page.locator('#importFiles').setInputFiles(GABLE);

  await expect(page.locator('#importFileList li')).toHaveCount(2);
  await expect(page.locator('#importFileList li').first()).toContainText('gable.obj');
  await expect(page.locator('#importModel')).toHaveValue('gable.obj');
  await expect(page.locator('#importModel option')).toHaveCount(1);
  await expect(page.locator('#importName')).toBeEnabled();
  await expect(page.locator('#importName')).not.toHaveValue('');
  await expect(page.locator('#importWarnings')).toBeEmpty();
  await expect(page.locator('#btnImportStart')).toBeEnabled();
});

test('admin import reads a selected folder', async ({ page }) => {
  await openImportDialog(page);
  await page.locator('#importFolder').setInputFiles('tests/fixtures/gable');

  await expect(page.locator('#importFileList li')).toHaveCount(2);
  await expect(page.locator('#importFileList')).toContainText('gable/gable.obj');
  await expect(page.locator('#importFileList')).toContainText('gable/gable.mtl');
  await expect(page.locator('#importModel')).toHaveValue('gable.obj');
  await expect(page.locator('#importName')).toHaveValue('gable');
  await expect(page.locator('#btnImportStart')).toBeEnabled();
});

test('admin import refuses duplicate basenames', async ({ page }) => {
  await openImportDialog(page);
  await page.locator('#importFiles').setInputFiles([
    {
      name: 'gable.obj',
      mimeType: 'text/plain',
      buffer: readFileSync('tests/fixtures/gable/gable.obj'),
    },
    {
      name: 'gable.mtl',
      mimeType: 'text/plain',
      buffer: readFileSync('tests/fixtures/gable/gable.mtl'),
    },
    { name: 'dup.png', mimeType: 'image/png', buffer: Buffer.from('first') },
    { name: 'dup.png', mimeType: 'image/png', buffer: Buffer.from('second') },
  ]);

  expect(await page.locator('#importFiles').evaluate((input) => input.files.length)).toBe(4);
  await expect(page.locator('#importWarnings')).toContainText('Duplicate file names');
  await expect(page.locator('#importWarnings')).toContainText('dup.png');
  await expect(page.locator('#btnImportStart')).toBeDisabled();
});

test('admin import warns about a missing texture reference', async ({ page }) => {
  await openImportDialog(page);
  await page.locator('#importFiles').setInputFiles([
    'tests/fixtures/textured/test.obj',
    'tests/fixtures/textured/test.mtl',
  ]);

  await expect(page.locator('#importModel')).toHaveValue('test.obj');
  await expect(page.locator('#importWarnings')).toContainText('test.png');
  await expect(page.locator('#btnImportStart')).toBeEnabled();
});

test('admin import shows a generated thumbnail preview', async ({ page }) => {
  test.setTimeout(90000);
  await openImportDialog(page);
  await page.locator('#importFiles').setInputFiles(GABLE);

  const preview = page.locator('#importPreview');
  await expect(preview).toBeVisible();
  await expect
    .poll(() => preview.evaluate((image) => image.naturalWidth), { timeout: 45000 })
    .toBeGreaterThan(0);
  expect((await preview.getAttribute('src'))?.startsWith('blob:')).toBe(true);

  const thumbnail = await page.evaluate(async () => {
    const module = await import('/src/library/import/import-thumbnail.js');
    const toFile = async (path, name) => {
      const response = await fetch(`/${path}`);
      return new File([await response.blob()], name);
    };
    const files = [
      await toFile('tests/fixtures/gable/gable.obj', 'gable.obj'),
      await toFile('tests/fixtures/gable/gable.mtl', 'gable.mtl'),
    ];
    const blob = await module.createProjectThumbnail({
      files,
      mainModel: files[0],
      projectName: 'Gable',
    });
    return { type: blob.type, size: blob.size };
  });

  expect(thumbnail.type).toBe('image/jpeg');
  expect(thumbnail.size).toBeGreaterThan(1000);
});

test.describe('admin import with the unlocked library', () => {
  test.skip(!password, 'LIBRARY_PASSWORD is not set');

  test('the import button appears after unlock and opens the dialog', async ({ page }) => {
    await page.goto('/');
    await page.locator('#libraryPassword').fill(password);
    await page.locator('#libraryUnlockButton').click();
    await expect(page.locator('#libraryGrid')).toBeVisible({ timeout: 30000 });

    await expect(page.locator('#btnImportProject')).toBeVisible();
    await page.locator('#btnImportProject').click();
    await expect(page.locator('#importDialog')).toBeVisible();

    await page.locator('#importFiles').setInputFiles(GABLE);
    await expect(page.locator('#importModel')).toHaveValue('gable.obj');
    await expect(page.locator('#btnImportStart')).toBeEnabled();
  });

  test('locking the library clears the import token', async ({ page }) => {
    await page.goto('/');
    await page.locator('#libraryPassword').fill(password);
    await page.locator('#libraryUnlockButton').click();
    await expect(page.locator('#libraryGrid')).toBeVisible({ timeout: 30000 });

    await page.locator('#btnImportProject').click();
    await page.locator('#importToken').fill(SECRET);
    // The modal covers the library, so the lock action is triggered directly.
    await page.evaluate(() => globalThis.document.getElementById('btnLibraryLock').click());

    await expect(page.locator('#btnImportProject')).toBeHidden();
    await expect(page.locator('#importDialog')).toBeHidden();
    await expect(page.locator('#importToken')).toHaveValue('');
  });
});

/* ------------------------------------------------------------------------- *
 * Publishing tests
 *
 * These create a synthetic encrypted library in the browser and mock the
 * GitHub API, so the full publish flow is covered without the real password.
 * ------------------------------------------------------------------------- */

async function installSyntheticLibrary(page, projects = []) {
  await page.goto('/');
  return page.evaluate(async ({ password, salt, projects: seeded }) => {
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
      { version: 3, projects: seeded },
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
  }, { password: TEST_PASSWORD, salt: TEST_LIBRARY_SALT, projects });
}

async function installLibraryRoutes(page, library) {
  const state = {
    commitSha: 'base-commit-0001',
    treeSha: 'base-tree-0001',
    sequence: 0,
    blobs: new Map(),
    blobPaths: new Map(),
    pendingTree: [],
    requests: [],
    blobPayloads: [],
    rawBodies: [],
    treePaths: [],
    pagesStatus: 'building',
    verifyStatus: 200,
    adminTokenRecord: null,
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

async function unlockSyntheticLibrary(page) {
  await page.goto('/');
  await waitForLibrary(page);
  await page.locator('#libraryPassword').fill(TEST_PASSWORD);
  await page.locator('#libraryUnlockButton').click();
  await expect(page.locator('#libraryGrid')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#btnImportProject')).toBeVisible();
}

async function prepareImport(page) {
  await page.locator('#btnImportProject').click();
  await expect(page.locator('#importDialog')).toBeVisible();
  await page.locator('#importToken').fill(TEST_TOKEN);
  await page.locator('#importFiles').setInputFiles(GABLE);
  await page.locator('#importName').fill('Gable');
  await expect(page.locator('#btnImportStart')).toBeEnabled();
}

test.describe('admin import publishing', () => {
  test('publishes encrypted blobs and adds the card after Pages', async ({ page }) => {
    test.setTimeout(120000);
    const library = await installSyntheticLibrary(page);
    const github = await installLibraryRoutes(page, library);
    await unlockSyntheticLibrary(page);
    await prepareImport(page);

    await page.locator('#btnImportStart').click();
    await expect(page.locator('#importStatus')).toContainText(/Published|rebuild/i, {
      timeout: 60000,
    });
    await expect(page.locator('#importCommit')).toBeVisible();
    await expect(page.locator('#libraryGrid')).not.toContainText('Gable');

    expect(github.treePaths).toContain('library/catalog.bin');
    expect(github.treePaths).toContain('library/projects.json');
    expect(github.treePaths.some((path) => /^library\/p-[0-9a-f]+\/000\.bin$/.test(path)))
      .toBe(true);
    expect(github.blobPayloads.length).toBeGreaterThanOrEqual(4);

    for (const payload of github.blobPayloads) {
      expect(Buffer.from(payload, 'base64').includes(Buffer.from('mtllib'))).toBe(false);
    }
    for (const raw of github.rawBodies) expect(raw).not.toContain(TEST_TOKEN);

    github.setPages('built');
    await expect(page.locator('#libraryGrid')).toContainText('Gable', { timeout: 30000 });
    await expect(page.locator('#importDialog')).toBeHidden();
  });

  test('an invalid token stops before any blob or commit request', async ({ page }) => {
    test.setTimeout(120000);
    const library = await installSyntheticLibrary(page);
    const github = await installLibraryRoutes(page, library);
    github.verifyStatus = 401;
    await unlockSyntheticLibrary(page);
    await prepareImport(page);

    await page.locator('#btnImportStart').click();
    await expect(page.locator('#importStatus')).toContainText('invalid', { timeout: 30000 });
    await expect(page.locator('#importStatus')).toContainText('Bad credentials');
    expect(github.count('POST', '/git/blobs')).toBe(0);
    expect(github.count('PATCH', '/git/refs/heads/main')).toBe(0);
    await expect(page.locator('#btnImportStart')).toBeEnabled();
  });

  test('falls back to a manual library refresh when Pages cannot be polled', async ({ page }) => {
    test.setTimeout(120000);
    const library = await installSyntheticLibrary(page);
    const github = await installLibraryRoutes(page, library);
    github.setPages('missing');
    await unlockSyntheticLibrary(page);
    await prepareImport(page);

    await page.locator('#btnImportStart').click();
    await expect(page.locator('#btnImportRefresh')).toBeVisible({ timeout: 60000 });
    await expect(page.locator('#libraryGrid')).not.toContainText('Gable');

    github.setPages('built');
    await page.locator('#btnImportRefresh').click();
    await expect(page.locator('#libraryGrid')).toContainText('Gable', { timeout: 30000 });
    await expect(page.locator('#importDialog')).toBeHidden();
  });
});

/* ------------------------------------------------------------------------- *
 * Saved admin token
 *
 * The record is produced in Node with the real crypto module, so these tests
 * exercise the same ciphertext the repository will hold.
 * ------------------------------------------------------------------------- */

const ADMIN_PASSPHRASE = 'saved token test passphrase';
const ADMIN_CORS = {
  'access-control-allow-origin': ORIGIN,
  'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type, accept, x-github-api-version',
  'access-control-max-age': '600',
};

async function libraryKeyForTest() {
  return deriveKey(TEST_PASSWORD, { salt: TEST_LIBRARY_SALT, iterations: 600000 });
}

async function routeSavedToken(page, record) {
  await page.route(/\/library\/admin-token\.json(\?.*)?$/, (route) => route.fulfill({
    status: 200,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify(record),
  }));
}

async function routeTokenVerify(page, requests) {
  await page.route('https://api.github.com/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: ADMIN_CORS, body: '' });
      return;
    }
    requests.push(request.headers().authorization || '');
    await route.fulfill({
      status: 200,
      headers: { ...ADMIN_CORS, 'content-type': 'application/json' },
      body: JSON.stringify({
        full_name: 'btpikprojects/holzviewer',
        permissions: { push: true },
      }),
    });
  });
}

test.describe('admin saved token', () => {
  test('loads a saved token without putting it in the DOM', async ({ page }) => {
    const libraryKey = await libraryKeyForTest();
    const { record } = await createAdminTokenRecord({
      token: TEST_TOKEN,
      passphrase: ADMIN_PASSPHRASE,
      libraryKey,
    });
    await routeSavedToken(page, record);
    const requests = [];
    await routeTokenVerify(page, requests);

    await openImportDialog(page);
    await expect(page.locator('#importPassphrase')).toBeVisible();
    await expect(page.locator('#btnImportTokenLoad')).toBeVisible();

    await page.locator('#importPassphrase').fill(ADMIN_PASSPHRASE);
    await page.locator('#btnImportTokenLoad').click();
    await expect(page.locator('#importTokenStatus')).toContainText('Saved token loaded');
    await expect(page.locator('#importToken')).toHaveValue('');

    await page.locator('#importTokenCheck').click();
    await expect(page.locator('#importTokenStatus')).toContainText('btpikprojects/holzviewer');
    expect(requests).toContain(`Bearer ${TEST_TOKEN}`);
    await expect(page.locator('#importDialog')).not.toContainText(TEST_TOKEN);
  });

  test('loads automatically with the library key and no passphrase', async ({ page }) => {
    const library = await installSyntheticLibrary(page);
    const github = await installLibraryRoutes(page, library);
    const libraryKey = await libraryKeyForTest();
    const { record } = await createAdminTokenRecord({
      token: TEST_TOKEN,
      passphrase: ADMIN_PASSPHRASE,
      libraryKey,
    });
    github.adminTokenRecord = record;
    const requests = [];
    await routeTokenVerify(page, requests);

    await unlockSyntheticLibrary(page);
    await page.locator('#btnImportProject').click();

    await expect(page.locator('#importTokenStatus')).toContainText('Saved token loaded');
    await expect(page.locator('#importToken')).toHaveValue('');
    await page.locator('#importTokenCheck').click();
    await expect(page.locator('#importTokenStatus')).toContainText('btpikprojects/holzviewer');
    expect(requests).toContain(`Bearer ${TEST_TOKEN}`);
  });

  test('a wrong library key falls back to the passphrase', async ({ page }) => {
    const library = await installSyntheticLibrary(page);
    const github = await installLibraryRoutes(page, library);
    const otherKey = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
    const { record } = await createAdminTokenRecord({
      token: TEST_TOKEN,
      passphrase: ADMIN_PASSPHRASE,
      libraryKey: otherKey,
    });
    github.adminTokenRecord = record;

    await unlockSyntheticLibrary(page);
    await page.locator('#btnImportProject').click();
    await expect(page.locator('#importTokenStatus')).toContainText('library key');

    await page.locator('#importPassphrase').fill(ADMIN_PASSPHRASE);
    await page.locator('#btnImportTokenLoad').click();
    await expect(page.locator('#importTokenStatus')).toContainText('Saved token loaded');
    await expect(page.locator('#importToken')).toHaveValue('');
  });

  test('a wrong passphrase does not load the token or call GitHub', async ({ page }) => {
    const libraryKey = await libraryKeyForTest();
    const { record } = await createAdminTokenRecord({
      token: TEST_TOKEN,
      passphrase: ADMIN_PASSPHRASE,
      libraryKey,
    });
    await routeSavedToken(page, record);
    const requests = [];
    await routeTokenVerify(page, requests);

    await openImportDialog(page);
    await page.locator('#importPassphrase').fill('wrong passphrase value');
    await page.locator('#btnImportTokenLoad').click();

    await expect(page.locator('#importTokenStatus')).toContainText('Wrong admin passphrase');
    await expect(page.locator('#importToken')).toHaveValue('');
    expect(requests).toEqual([]);
  });

  test('a missing token file opens the first-time flow without an error', async ({ page }) => {
    await page.route(/\/library\/admin-token\.json(\?.*)?$/, (route) => route.fulfill({
      status: 404,
      body: '',
    }));

    await openImportDialog(page);
    await expect(page.locator('#btnImportTokenLoad')).toBeHidden();
    await expect(page.locator('#importTokenStatus')).not.toContainText('Wrong');
    await expect(page.locator('#importTokenStatus')).not.toContainText('unavailable');
  });

  test('saves only ciphertext and never writes the token to storage', async ({ page }) => {
    test.setTimeout(120000);
    const library = await installSyntheticLibrary(page);
    const github = await installLibraryRoutes(page, library);
    const libraryKey = await libraryKeyForTest();
    await unlockSyntheticLibrary(page);
    await page.locator('#btnImportProject').click();
    await expect(page.locator('#importDialog')).toBeVisible();

    await page.locator('#importToken').fill(`Bearer ${TEST_TOKEN}`);
    await page.locator('#importPassphrase').fill(ADMIN_PASSPHRASE);
    await page.locator('#importPassphraseConfirm').fill(ADMIN_PASSPHRASE);
    await page.locator('#btnImportTokenSave').click();

    await expect(page.locator('#importTokenStatus')).toContainText('Token saved to the repository');
    expect(github.treePaths).toContain('library/admin-token.json');

    const committed = github.blobs.get(github.blobPaths.get('library/admin-token.json'));
    expect(committed).toBeTruthy();
    const text = Buffer.from(committed, 'base64').toString('utf8');
    expect(text).not.toContain(TEST_TOKEN);
    expect(text).not.toContain(ADMIN_PASSPHRASE);
    const record = JSON.parse(text);
    expect(record.version).toBe(2);
    expect(record.auto).toBeTruthy();
    expect((await readAdminTokenRecord(record, ADMIN_PASSPHRASE)).token).toBe(TEST_TOKEN);
    expect(await decryptAutoAdminToken(record, libraryKey)).toBe(TEST_TOKEN);
    await expect(page.locator('#importToken')).toHaveValue('');

    const leak = await page.evaluate(async () => {
      const dump = (storage) => {
        const entries = [];
        for (let index = 0; index < storage.length; index += 1) {
          const key = storage.key(index);
          entries.push(`${key}=${storage.getItem(key)}`);
        }
        return entries.join('|');
      };
      const idb = await new Promise((resolve) => {
        const request = globalThis.indexedDB.open('holzviewer-library');
        request.onerror = () => resolve('');
        request.onsuccess = () => {
          const db = request.result;
          const stores = Array.from(db.objectStoreNames);
          if (!stores.length) { db.close(); resolve(''); return; }
          const result = {};
          let pending = stores.length;
          for (const name of stores) {
            const tx = db.transaction(name, 'readonly');
            const all = tx.objectStore(name).getAll();
            const finish = () => {
              pending -= 1;
              if (!pending) { db.close(); resolve(JSON.stringify(result)); }
            };
            all.onsuccess = () => { result[name] = all.result; finish(); };
            all.onerror = finish;
          }
        };
      });
      return {
        local: dump(globalThis.localStorage),
        session: dump(globalThis.sessionStorage),
        cookie: globalThis.document.cookie,
        url: globalThis.location.href,
        dialog: globalThis.document.getElementById('importDialog').textContent,
        idb,
      };
    });
    expect(leak.local).not.toContain(TEST_TOKEN);
    expect(leak.session).not.toContain(TEST_TOKEN);
    expect(leak.cookie).not.toContain(TEST_TOKEN);
    expect(leak.url).not.toContain(TEST_TOKEN);
    expect(leak.dialog).not.toContain(TEST_TOKEN);
    expect(leak.idb).not.toContain(TEST_TOKEN);
  });

  test('a wrong passphrase refuses to overwrite the saved token', async ({ page }) => {
    test.setTimeout(120000);
    const library = await installSyntheticLibrary(page);
    const github = await installLibraryRoutes(page, library);
    await unlockSyntheticLibrary(page);
    await page.locator('#btnImportProject').click();

    await page.locator('#importToken').fill(TEST_TOKEN);
    await page.locator('#importPassphrase').fill(ADMIN_PASSPHRASE);
    await page.locator('#importPassphraseConfirm').fill(ADMIN_PASSPHRASE);
    await page.locator('#btnImportTokenSave').click();
    await expect(page.locator('#importTokenStatus')).toContainText('Token saved to the repository');

    await page.locator('#importToken').fill('github_pat_other_token');
    await page.locator('#importPassphrase').fill('different passphrase');
    await page.locator('#btnImportTokenSave').click();

    await expect(page.locator('#importTokenStatus')).toContainText('does not match the saved token');
    expect(github.treePaths.filter((path) => path === 'library/admin-token.json')).toHaveLength(1);
  });

  test('reload auto-loads with the library key', async ({ page }) => {
    test.setTimeout(120000);
    const library = await installSyntheticLibrary(page);
    const github = await installLibraryRoutes(page, library);
    await unlockSyntheticLibrary(page);
    await page.locator('#btnImportProject').click();

    await page.locator('#importToken').fill(TEST_TOKEN);
    await page.locator('#importPassphrase').fill(ADMIN_PASSPHRASE);
    await page.locator('#importPassphraseConfirm').fill(ADMIN_PASSPHRASE);
    await page.locator('#btnImportTokenSave').click();
    await expect(page.locator('#importTokenStatus')).toContainText('Token saved to the repository');

    await page.reload();
    await unlockSyntheticLibrary(page);
    await page.locator('#btnImportProject').click();

    await expect(page.locator('#importTokenStatus')).toContainText('Saved token loaded');
    await expect(page.locator('#importToken')).toHaveValue('');
    expect(github.adminTokenRecord).toBeTruthy();
  });

  test('unload clears the tab but keeps the repository copy', async ({ page }) => {
    test.setTimeout(120000);
    const library = await installSyntheticLibrary(page);
    const github = await installLibraryRoutes(page, library);
    await unlockSyntheticLibrary(page);
    await page.locator('#btnImportProject').click();

    await page.locator('#importToken').fill(TEST_TOKEN);
    await page.locator('#importPassphrase').fill(ADMIN_PASSPHRASE);
    await page.locator('#importPassphraseConfirm').fill(ADMIN_PASSPHRASE);
    await page.locator('#btnImportTokenSave').click();
    await expect(page.locator('#importTokenStatus')).toContainText('Token saved to the repository');

    await page.locator('#btnImportTokenForget').click();
    await expect(page.locator('#importTokenStatus')).toContainText('unloaded');

    await page.locator('#btnImportClose').click();
    await page.locator('#btnImportProject').click();
    await expect(page.locator('#importTokenStatus')).toContainText('Saved token loaded');
    expect(github.adminTokenRecord).toBeTruthy();
  });

  test('a corrupted token file can be replaced by the admin', async ({ page }) => {
    test.setTimeout(120000);
    const library = await installSyntheticLibrary(page);
    const github = await installLibraryRoutes(page, library);
    github.adminTokenRecord = {
      version: 1,
      kdf: 'PBKDF2-SHA256',
      iterations: 600000,
      salt: 'AAAA',
      iv: 'AAAA',
      data: 'AAAA',
    };

    await unlockSyntheticLibrary(page);
    await page.locator('#btnImportProject').click();
    await expect(page.locator('#importTokenStatus')).toContainText('damaged');
    await expect(page.locator('#btnImportTokenLoad')).toBeHidden();

    await page.locator('#importToken').fill(TEST_TOKEN);
    await page.locator('#importPassphrase').fill(ADMIN_PASSPHRASE);
    await page.locator('#importPassphraseConfirm').fill(ADMIN_PASSPHRASE);
    await page.locator('#btnImportTokenSave').click();

    await expect(page.locator('#importTokenStatus')).toContainText('Token saved to the repository');
    expect(github.treePaths).toContain('library/admin-token.json');
  });

  test('a failed reload clears the previously loaded token', async ({ page }) => {
    const libraryKey = await libraryKeyForTest();
    const first = await createAdminTokenRecord({
      token: TEST_TOKEN,
      passphrase: ADMIN_PASSPHRASE,
      libraryKey,
    });
    const second = await createAdminTokenRecord({
      token: 'github_pat_second_token',
      passphrase: 'second admin passphrase',
      libraryKey,
    });
    await routeSavedToken(page, first.record);
    const requests = [];
    await routeTokenVerify(page, requests);

    await openImportDialog(page);
    await page.locator('#importPassphrase').fill(ADMIN_PASSPHRASE);
    await page.locator('#btnImportTokenLoad').click();
    await expect(page.locator('#importTokenStatus')).toContainText('Saved token loaded');

    await routeSavedToken(page, second.record);
    await page.locator('#importPassphrase').fill('wrong passphrase value');
    await page.locator('#btnImportTokenLoad').click();
    await expect(page.locator('#importTokenStatus')).toContainText('Wrong admin passphrase');
    await page.locator('#importTokenCheck').click();
    await expect(page.locator('#importTokenStatus')).toContainText('A GitHub token is required');
    expect(requests).toEqual([]);

    await page.route(/\/library\/admin-token\.json(\?.*)?$/, (route) => route.fulfill({
      status: 404,
      body: '',
    }));
    await page.locator('#btnImportTokenLoad').click();
    await expect(page.locator('#importTokenStatus')).toContainText('No saved token yet');
    await page.locator('#importTokenCheck').click();
    await expect(page.locator('#importTokenStatus')).toContainText('A GitHub token is required');
    expect(requests).toEqual([]);
  });

  test('a slow load cannot overwrite a saved token', async ({ page }) => {
    test.setTimeout(120000);
    const library = await installSyntheticLibrary(page);
    const github = await installLibraryRoutes(page, library);
    const delayedKey = await libraryKeyForTest();
    const { record } = await createAdminTokenRecord({
      token: 'github_pat_old_token',
      passphrase: ADMIN_PASSPHRASE,
      libraryKey: delayedKey,
    });
    await page.route(/\/library\/admin-token\.json(\?.*)?$/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(record),
      });
    });

    await unlockSyntheticLibrary(page);
    await page.locator('#btnImportProject').click();
    await page.locator('#importToken').fill(TEST_TOKEN);
    await page.locator('#importPassphrase').fill(ADMIN_PASSPHRASE);
    await page.locator('#importPassphraseConfirm').fill(ADMIN_PASSPHRASE);
    await page.locator('#btnImportTokenSave').click();
    await expect(page.locator('#importTokenStatus')).toContainText('Token saved to the repository');

    await page.waitForTimeout(3000);
    await expect(page.locator('#importTokenStatus')).toContainText('Token saved to the repository');
    expect(github.adminTokenRecord).toBeTruthy();
  });

  test('downloads only the admin ciphertext after the passphrase', async ({ page }) => {
    const libraryKey = await libraryKeyForTest();
    const { record } = await createAdminTokenRecord({
      token: TEST_TOKEN,
      passphrase: ADMIN_PASSPHRASE,
      libraryKey,
    });
    await routeSavedToken(page, record);
    await openImportDialog(page);
    await expect(page.locator('#importTokenStatus')).toContainText('protected');

    await page.locator('#importPassphrase').fill(ADMIN_PASSPHRASE);
    await page.locator('#btnImportTokenDownload').click();
    await expect(page.locator('#importTokenCipherBox')).toBeVisible();

    const text = await page.locator('#importTokenCipher').inputValue();
    expect(text).not.toContain(TEST_TOKEN);
    const adminCopy = JSON.parse(text);
    expect(adminCopy.version).toBe(1);
    expect(adminCopy.auto).toBeUndefined();
    expect(adminCopy.data).toBe(record.data);
    expect((await readAdminTokenRecord(adminCopy, ADMIN_PASSPHRASE)).token).toBe(TEST_TOKEN);
    await expect(page.locator('#importDialog')).not.toContainText(TEST_TOKEN);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#btnImportTokenSaveCipher').click(),
    ]);
    expect(download.suggestedFilename()).toBe('admin-token-encrypted.json');
    const file = await download.path();
    const downloaded = JSON.parse(readFileSync(file, 'utf8'));
    expect(downloaded.data).toBe(record.data);
    expect(JSON.stringify(downloaded)).not.toContain(TEST_TOKEN);
  });

  test('a wrong passphrase does not produce ciphertext', async ({ page }) => {
    const libraryKey = await libraryKeyForTest();
    const { record } = await createAdminTokenRecord({
      token: TEST_TOKEN,
      passphrase: ADMIN_PASSPHRASE,
      libraryKey,
    });
    await routeSavedToken(page, record);
    await openImportDialog(page);

    await page.locator('#importPassphrase').fill('wrong passphrase value');
    await page.locator('#btnImportTokenDownload').click();

    await expect(page.locator('#importTokenStatus')).toContainText('Wrong admin passphrase');
    await expect(page.locator('#importTokenCipherBox')).toBeHidden();
    await expect(page.locator('#importTokenCipher')).toHaveValue('');
    await expect(page.locator('#importDialog')).not.toContainText(TEST_TOKEN);
  });

  test('saving without the library key is refused', async ({ page }) => {
    const requests = [];
    page.on('request', (request) => {
      if (request.url().startsWith('https://api.github.com/')) requests.push(request.url());
    });

    await openImportDialog(page);
    await page.locator('#importToken').fill(TEST_TOKEN);
    await page.locator('#importPassphrase').fill(ADMIN_PASSPHRASE);
    await page.locator('#btnImportTokenSave').click();

    await expect(page.locator('#importTokenStatus')).toContainText('Unlock the library');
    expect(requests).toEqual([]);
  });
});

test('renames a library project permanently', async ({ page }) => {
  test.setTimeout(120000);
  const project = {
    id: 'project-a',
    name: 'Old name',
    files: [],
    thumbnail: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',
  };
  const library = await installSyntheticLibrary(page, [project]);
  const github = await installLibraryRoutes(page, library);
  const libraryKey = await libraryKeyForTest();
  const { record } = await createAdminTokenRecord({
    token: TEST_TOKEN,
    passphrase: ADMIN_PASSPHRASE,
    libraryKey,
  });
  github.adminTokenRecord = record;

  await unlockSyntheticLibrary(page);
  const card = page.locator('.project-card[data-project="project-a"]');
  await expect(card).toContainText('Old name');
  await card.locator('.project-rename').click();

  const input = card.locator('.project-rename-input');
  await expect(input).toBeVisible();
  await input.fill('New name');
  await input.press('Enter');

  await expect(page.locator('.project-card')).toContainText('New name');
  expect(github.treePaths).toContain('library/catalog.bin');
  expect(github.treePaths).toContain('library/projects.json');

  const committed = github.blobs.get(github.blobPaths.get('library/catalog.bin'));
  const nextCatalog = await decryptJson(
    libraryKey,
    library.manifest.catalog.iv,
    Buffer.from(committed, 'base64'),
    'library-catalog-v3',
  );
  expect(nextCatalog.projects.find((item) => item.id === 'project-a').name).toBe('New name');
  expect(library.manifest.catalog.iv).toBeTruthy();
});
