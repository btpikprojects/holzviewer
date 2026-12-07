import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const password = process.env.LIBRARY_PASSWORD;
const IMPORT_UI = '/src/library/import/import-ui.js';
const GABLE = ['tests/fixtures/gable/gable.obj', 'tests/fixtures/gable/gable.mtl'];
const SECRET = 'github_pat_test_secret_value';

/**
 * The app locks the library (and therefore closes the import dialog) while it
 * bootstraps, so the dialog may only be opened once that has settled.
 */
async function waitForLibrary(page) {
  await page.waitForFunction(() => globalThis.document.body.classList.contains('library-open'));
}

/**
 * Opens the import dialog through the module API, so the dialog behaviour can be
 * verified without unlocking the real library. The dialog itself stays gated by
 * `?admin=1`; only the library button that opens it needs an unlocked library.
 */
async function openImportDialog(page) {
  await page.goto('/?admin=1');
  await waitForLibrary(page);
  await page.evaluate(async (moduleUrl) => {
    const module = await import(moduleUrl);
    module.initLibraryImport({ getKey: () => null, getManifest: () => null });
    module.openImportDialog();
  }, IMPORT_UI);
  await expect(page.locator('#importDialog')).toBeVisible();
}

test('admin import is absent without the admin flag', async ({ page }) => {
  await page.goto('/?admin=0');
  await expect(page.locator('#btnImportProject')).toHaveCount(0);
  await expect(page.locator('#importDialog')).toHaveCount(0);
});

test('admin import stays hidden while the library is locked', async ({ page }) => {
  await page.goto('/?admin=1');
  await waitForLibrary(page);
  await expect(page.locator('#btnImportProject')).toHaveCount(1);
  await expect(page.locator('#btnImportProject')).toBeHidden();
  await expect(page.locator('#importDialog')).toHaveCount(0);
});

test('admin import button appears for an unlocked library and opens the dialog', async ({ page }) => {
  await page.goto('/?admin=1');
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
  await page.goto('/?admin=1');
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

  await page.locator('#importToken').fill(SECRET);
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
    await page.goto('/?admin=1');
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
    await page.goto('/?admin=1');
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
