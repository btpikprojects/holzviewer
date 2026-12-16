import { test, expect } from '@playwright/test';

test('boot progress bar is visible while the page module is loading and hides when the library opens', async ({ page }) => {
  let releaseMain = null;
  await page.route('**/src/main.js*', async (route) => {
    if (!releaseMain) await new Promise((resolve) => { releaseMain = resolve; });
    await route.continue();
  });
  await page.goto('/?debug', { waitUntil: 'commit' });
  await expect(page.locator('#bootLoader')).toBeVisible();
  await expect(page.locator('#bootProgressTrack')).toBeVisible();
  await expect(page.locator('#bootProgressTrack')).toHaveAttribute('role', 'progressbar');
  await expect(page.locator('#bootLoaderPct')).toHaveText(/^\d+%$/);
  expect(await page.locator('#bootLoader').getAttribute('aria-hidden')).not.toBe('true');
  await expect.poll(() => Boolean(releaseMain), { timeout: 15000 }).toBe(true);
  releaseMain();
  await expect(page.locator('#libraryOverlay')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#bootLoader')).toBeHidden();
  const hiddens = await page.evaluate(() => ({
    aria: globalThis.document.querySelector('#bootLoader')?.getAttribute('aria-hidden'),
    hidden: globalThis.document.querySelector('#bootLoader')?.hidden,
    libraryOpen: globalThis.document.body.classList.contains('library-open'),
  }));
  expect(hiddens).toEqual({ aria: 'true', hidden: true, libraryOpen: true });
});

test('boot progress bar stays visible while the project library is loading and never returns after closing it', async ({ page }) => {
  let releaseManifest = null;
  await page.route('**/library/projects.json*', async (route) => {
    await new Promise((resolve) => { releaseManifest = resolve; });
    await route.continue();
  });
  await page.goto('/?debug', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => typeof releaseManifest, { timeout: 15000 }).toBe('function');
  const loader = page.locator('#bootLoader');
  const track = page.locator('#bootProgressTrack');
  await expect(loader).toBeVisible();
  await expect(track).toBeVisible();
  await expect(page.locator('#libraryOverlay')).not.toBeVisible();
  const midway = Number(await track.getAttribute('aria-valuenow'));
  expect(midway).toBeGreaterThan(0);
  expect(midway).toBeLessThan(100);
  const fillWidth = await page.locator('#bootProgressFill').evaluate((el) => el.getBoundingClientRect().width);
  expect(fillWidth).toBeGreaterThan(0);
  releaseManifest();
  await expect(page.locator('#libraryOverlay')).toBeVisible({ timeout: 30000 });
  await expect(loader).toBeHidden();
  await expect(track).toHaveAttribute('aria-valuenow', '100');
  await page.locator('#btnLibraryClose').click();
  await expect(page.locator('#libraryOverlay')).toBeHidden();
  await expect(loader).toBeHidden();
});
