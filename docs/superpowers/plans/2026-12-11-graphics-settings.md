# Graphics Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a top-bar settings panel with HDR presets/custom upload, HDR on/off, directional light on/off, soft shadows, and SSAO, all persisted between reloads.

**Architecture:** A new `02-graphics-settings.js` source part owns settings persistence, light/shadow state, the shadow catcher, the SSAO composer and the shared `renderFrame()`. `01-hdr-environment.js` becomes a reusable HDR loader with four PMREM-cached presets and custom-buffer support. The UI is a compact popover in the existing top bar, styled like the language menu, with all strings in the existing i18n table.

**Tech Stack:** Three.js r187, `EffectComposer`/`RenderPass`/`SSAOPass`/`OutputPass`, IndexedDB, localStorage, Playwright, Node test runner.

**Spec:** `docs/superpowers/specs/2026-12-11-graphics-settings-design.md`

## Global Constraints

- Defaults: HDR on, preset `studio-small-03`, directional light on, shadows off, SSAO off.
- HDR off uses the neutral `RoomEnvironment`, never `scene.environment = null`.
- Only the key `keyLight` casts shadows; `fillLight`/`rimLight` remain unchanged.
- Shadows and SSAO are off by default and must not change the current look until enabled.
- Custom HDR limits: 64 MB compressed and 4096×2048 decoded.
- Settings persist in `localStorage`; custom HDR bytes persist in IndexedDB store `KEYS` under `settingsCustomHdr`.
- The settings panel must match the existing `.library-btn` / `.lang-menu` visual language.
- Do not change facade geometry, facade project storage, library import, or existing roughness behavior.
- Existing facade tests must keep passing except the known flakes `BSH4 row height handles snap to wood edges` and `BSH3 automatically caps the garage front side`.
- All user-facing strings go through `src/ui/i18n.js` in RU/DE/EN.

## Review Focus

- A damaged, truncated, wrong-orientation or oversized custom HDR must leave the previous environment active and show a clear error. Test in Task 3.
- An IndexedDB write failure must still apply the custom HDR for the current session without overwriting the last persisted choice. Test in Task 3.
- Rapid HDR preset switching must not let a stale async load replace the newest selection. Test in Task 2.
- Shadows enabled before a model is loaded, or with directional light off, must keep state consistent and apply/remove flags when the model arrives. Test in Task 5.
- SSAO toggled with no model or after a resize must create/resize the composer safely and must not break rendering. Test in Task 6.

---

### Task 1: HDR preset assets and asset guard

**Files:**
- Create: `assets/env/studio_small_09_1k.hdr`
- Create: `assets/env/autumn_field_puresky_1k.hdr`
- Create: `assets/env/sunset_jhbcentral_1k.hdr`
- Modify: `assets/env/README.md`
- Test: `tests/unit/hdr-assets.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces: four files in `assets/env/` that the HDR loader in Task 2 can fetch by URL.

- [ ] **Step 1: Write the failing asset test**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

const files = [
  'studio_small_03_1k.hdr',
  'studio_small_09_1k.hdr',
  'autumn_field_puresky_1k.hdr',
  'sunset_jhbcentral_1k.hdr',
];

for (const file of files) {
  test(`HDR asset ${file} is a valid Radiance file`, () => {
    const path = new URL(`../../assets/env/${file}`, import.meta.url);
    assert.ok(existsSync(path), `${file} is missing`);
    assert.ok(statSync(path).size > 500_000, `${file} is too small`);
    const head = readFileSync(path).subarray(0, 256).toString('ascii');
    assert.match(head, /^#\?RADIANCE\n/);
    assert.match(head, /FORMAT=32-bit_rle_rgbe/);
    assert.match(head, /-Y \d+ \+X \d+/);
  });
}
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/unit/hdr-assets.test.mjs`
Expected: three failures for missing files (`studio_small_09`, `autumn_field`, `sunset`).

- [ ] **Step 3: Download the three CC0 Poly Haven HDRs**

```powershell
Invoke-WebRequest -Uri 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_09_1k.hdr' -OutFile 'assets/env/studio_small_09_1k.hdr'
Invoke-WebRequest -Uri 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/autumn_field_puresky_1k.hdr' -OutFile 'assets/env/autumn_field_puresky_1k.hdr'
Invoke-WebRequest -Uri 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/sunset_jhbcentral_1k.hdr' -OutFile 'assets/env/sunset_jhbcentral_1k.hdr'
```

- [ ] **Step 4: Update `assets/env/README.md`**

Document all four files with their Poly Haven source URLs and the CC0 license. Keep the existing note about `01-hdr-environment.js` and PMREM.

- [ ] **Step 5: Run the test to verify it passes**

Run: `node --test tests/unit/hdr-assets.test.mjs`
Expected: 4 tests pass.

- [ ] **Step 6: Commit**

```bash
git add assets/env tests/unit/hdr-assets.test.mjs docs/superpowers/plans/2026-12-11-graphics-settings.md
git commit -m "feat: add HDR environment presets"
```

---

### Task 2: HDR presets, on/off and startup persistence

**Files:**
- Modify: `src/core/state.js`
- Modify: `src/app/01-hdr-environment.js`
- Create: `src/app/02-graphics-settings.js`
- Modify: `src/app/99-render-loop.js`
- Create: `tests/settings.spec.js`

**Interfaces:**
- Consumes: preset URLs from Task 1.
- Produces:
  - `HDR_PRESETS: Array<{ id: string; label: string; url: string }>` in `01-hdr-environment.js`.
  - `setHdrPreset(id: string): Promise<boolean>`
  - `setHdrEnabled(enabled: boolean): Promise<boolean>`
  - `initGraphicsSettings(): Promise<void>`
  - `state.hdrEnabled`, `state.hdrPreset`, `state.hdrSource` (`"room" | "preset" | "custom"`), `state.hdrEnvironmentLoaded`, `state.hdrLoading`, `state.hdrError`.
  - Debug exports: `setHdrPreset`, `setHdrEnabled`, `HDR_PRESETS`.

- [ ] **Step 1: Write the failing HDR preset test**

Create `tests/settings.spec.js`:

```js
import { test, expect } from '@playwright/test';

async function openDebug(page) {
  await page.goto('/?debug');
  await page.locator('#btnLibraryClose').click();
  await page.waitForFunction(() => Boolean(globalThis.__holzDebug), null, { timeout: 60000 });
}

test('HDR presets switch and can be disabled', async ({ page }) => {
  test.setTimeout(90000);
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );
  const initial = await page.evaluate(() => ({
    preset: globalThis.__holzDebug.state.hdrPreset,
    source: globalThis.__holzDebug.state.hdrSource,
    environment: Boolean(globalThis.__holzDebug.scene.environment),
  }));
  expect(initial).toEqual({ preset: 'studio-small-03', source: 'preset', environment: true });

  await page.evaluate(() => globalThis.__holzDebug.setHdrPreset('studio-small-09'));
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrPreset === 'studio-small-09'
      && globalThis.__holzDebug.state.hdrSource === 'preset',
    null,
    { timeout: 30000 },
  );

  await page.evaluate(() => globalThis.__holzDebug.setHdrEnabled(false));
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrSource === 'room'
      && globalThis.__holzDebug.state.hdrEnvironmentLoaded === false,
    null,
    { timeout: 30000 },
  );
  expect(await page.evaluate(() => Boolean(globalThis.__holzDebug.scene.environment))).toBe(true);

  await page.evaluate(() => globalThis.__holzDebug.setHdrEnabled(true));
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrSource === 'preset'
      && globalThis.__holzDebug.state.hdrPreset === 'studio-small-09',
    null,
    { timeout: 30000 },
  );

  await page.reload();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );
  expect(await page.evaluate(() => globalThis.__holzDebug.state.hdrPreset)).toBe('studio-small-09');
});

test('rapid HDR switching keeps the last selection', async ({ page }) => {
  test.setTimeout(90000);
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );
  await page.evaluate(() => Promise.all([
    globalThis.__holzDebug.setHdrPreset('autumn-field'),
    globalThis.__holzDebug.setHdrPreset('sunset'),
  ]));
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrPreset === 'sunset'
      && globalThis.__holzDebug.state.hdrSource === 'preset'
      && globalThis.__holzDebug.state.hdrLoading === false,
    null,
    { timeout: 30000 },
  );
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx playwright test tests/settings.spec.js -g "HDR" --reporter=list`
Expected: FAIL because `setHdrPreset` / `setHdrEnabled` do not exist.

- [ ] **Step 3: Implement the HDR loader and settings startup**

In `src/app/01-hdr-environment.js`:

- Replace the single `FACADE_HDR_URL` constant with `HDR_PRESETS`:

```js
const HDR_PRESETS = [
  { id: 'studio-small-03', label: 'Studio Small 03', url: 'assets/env/studio_small_03_1k.hdr' },
  { id: 'studio-small-09', label: 'Studio Small 09', url: 'assets/env/studio_small_09_1k.hdr' },
  { id: 'autumn-field', label: 'Autumn Field', url: 'assets/env/autumn_field_puresky_1k.hdr' },
  { id: 'sunset', label: 'Sunset', url: 'assets/env/sunset_jhbcentral_1k.hdr' },
];
```

- Keep `decodeRgbe` unchanged.
- Add `const hdrEnvironmentCache = new Map();` and `let roomEnvironment = null;`.
- `getRoomEnvironment()` lazily creates the current RoomEnvironment PMREM once.
- `createHdrEnvironment(buffer)` decodes, creates a `DataTexture`, runs PMREM, and returns the texture; dispose the source texture and PMREM generator as the current code does.
- `loadPresetEnvironment(id)` fetches the preset URL, caches the PMREM by id, and returns it.
- Remove the top-level `loadFacadeHdrEnvironment()` call. HDR loading now starts from `initGraphicsSettings()`.

In `src/core/state.js` add:

```js
hdrEnabled: true,
hdrPreset: 'studio-small-03',
hdrCustomName: '',
hdrSource: 'room',
hdrEnvironmentLoaded: false,
hdrLoading: false,
hdrError: '',
```

In new `src/app/02-graphics-settings.js`:

- Storage keys:
  - `daeGraphicsHdr`
  - `daeGraphicsHdrPreset`
- Helpers `readBool(key, fallback)`, `readString(key, fallback)`, `writeString(key, value)`.
- `let hdrLoadToken = 0;` and a no-op `function refreshSettingsUi() {}` (Task 4 fills it in).
- `setHdrPreset(id)`:
  - finds the preset; returns `false` for unknown id;
  - increments `hdrLoadToken` and remembers it as `token`;
  - sets `state.hdrLoading = true`;
  - loads the PMREM, and **only if `token === hdrLoadToken`** sets
    `scene.environment`, `state.hdrEnabled = true`,
    `state.hdrPreset = id`, `state.hdrSource = 'preset'`,
    `state.hdrEnvironmentLoaded = true`;
  - persists `daeGraphicsHdr=1` and `daeGraphicsHdrPreset=id`;
  - catches errors, sets `state.hdrError`, keeps the previous environment,
    returns `false`;
  - only the token that is still current clears `state.hdrLoading` and calls
    `refreshSettingsUi()`;
  - on success clears `state.hdrError`.
- `setHdrEnabled(enabled)`:
  - `false`: `scene.environment = getRoomEnvironment()`,
    `state.hdrSource = 'room'`, `state.hdrEnvironmentLoaded = false`;
  - `true`: reapply `state.hdrPreset` via `setHdrPreset`, or the last custom source in Task 3;
  - persists `daeGraphicsHdr`.
- `initGraphicsSettings()`:
  - reads `daeGraphicsHdr` (default `true`) and `daeGraphicsHdrPreset`
    (default `studio-small-03`);
  - if HDR is off, installs RoomEnvironment;
  - otherwise calls `setHdrPreset(savedPreset)`;
  - clears `state.hdrLoading` when done.
- Call `initGraphicsSettings()` near the end of `src/app/99-render-loop.js`, before `requestAnimationFrame(animate)`.

In `src/app/99-render-loop.js` add `setHdrPreset`, `setHdrEnabled`, `HDR_PRESETS` to `window.__holzDebug`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx playwright test tests/settings.spec.js -g "HDR" --reporter=list`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/state.js src/app/01-hdr-environment.js src/app/02-graphics-settings.js src/app/99-render-loop.js tests/settings.spec.js
git commit -m "feat: add switchable HDR environments"
```

---

### Task 3: Custom HDR upload and IndexedDB persistence

**Files:**
- Modify: `src/app/00-core-scene.js` (import `idbGet`, `idbPut`, `idbDelete`, `KEYS`)
- Modify: `src/app/02-graphics-settings.js`
- Modify: `src/app/01-hdr-environment.js` (shared custom-buffer decoder)
- Modify: `src/app/99-render-loop.js` (debug export)
- Modify: `tests/settings.spec.js`

**Interfaces:**
- Consumes: `createHdrEnvironment`, `setHdrEnabled`, state from Task 2.
- Produces:
  - `setCustomHdr(bytes: ArrayBuffer | Uint8Array, name: string): Promise<boolean>`
  - `state.hdrCustomName`, `state.hdrSource = "custom"`.
  - IndexedDB record `{ name, bytes, size, savedAt }` under `KEYS` / `settingsCustomHdr`.
  - Debug export `setCustomHdr`.

- [ ] **Step 1: Write the failing custom-HDR tests**

Append to `tests/settings.spec.js`:

```js
test('custom HDR applies, persists and rejects invalid bytes', async ({ page }) => {
  test.setTimeout(90000);
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );

  const applied = await page.evaluate(async () => {
    const buffer = await (await fetch('assets/env/autumn_field_puresky_1k.hdr')).arrayBuffer();
    return globalThis.__holzDebug.setCustomHdr(buffer, 'my-autumn.hdr');
  });
  expect(applied).toBe(true);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrSource === 'custom'
      && globalThis.__holzDebug.state.hdrPreset === 'custom',
    null,
    { timeout: 30000 },
  );
  expect(await page.evaluate(() => globalThis.__holzDebug.state.hdrCustomName)).toBe('my-autumn.hdr');

  await page.reload();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.hdrSource === 'custom'
      && globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );
  expect(await page.evaluate(() => globalThis.__holzDebug.state.hdrCustomName)).toBe('my-autumn.hdr');

  const invalid = await page.evaluate(() => globalThis.__holzDebug.setCustomHdr(
    new Uint8Array([1, 2, 3, 4]),
    'broken.hdr',
  ));
  expect(invalid).toBe(false);
  const tooLarge = await page.evaluate(() => globalThis.__holzDebug.setCustomHdr(
    new ArrayBuffer(64 * 1024 * 1024 + 1),
    'huge.hdr',
  ));
  expect(tooLarge).toBe(false);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.hdrSource)).toBe('custom');
});

test('custom HDR still applies when IndexedDB is unavailable', async ({ page }) => {
  test.setTimeout(90000);
  await page.addInitScript(() => {
    const originalOpen = indexedDB.open.bind(indexedDB);
    indexedDB.open = (...args) => {
      if (args[0] === 'holzviewer-library') throw new Error('IDB blocked for test');
      return originalOpen(...args);
    };
  });
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );
  const applied = await page.evaluate(async () => {
    const buffer = await (await fetch('assets/env/sunset_jhbcentral_1k.hdr')).arrayBuffer();
    return globalThis.__holzDebug.setCustomHdr(buffer, 'session-only.hdr');
  });
  expect(applied).toBe(true);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.hdrSource)).toBe('custom');
  expect(await page.evaluate(() => localStorage.getItem('daeGraphicsHdrPreset')))
    .toBe('studio-small-03');
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx playwright test tests/settings.spec.js -g "custom HDR" --reporter=list`
Expected: FAIL because `setCustomHdr` does not exist.

- [ ] **Step 3: Implement custom HDR persistence**

In `src/app/01-hdr-environment.js` add:

- Extend `decodeRgbe(buffer, maxPixels = Infinity)` so the
  `width * height > maxPixels` check happens **before** allocating the
  `Float32Array`. Preset loads call it without a cap; custom loads call it
  with `8_388_608`.

```js
async function createCustomHdrEnvironment(bytes) {
  const arrayBuffer = bytes instanceof ArrayBuffer ? bytes : bytes.buffer;
  const { pixels, width, height } = decodeRgbe(arrayBuffer, 8_388_608);
  if (width > 4096 || height > 2048) {
    throw new Error('HDR dimensions are too large');
  }
  // same DataTexture + PMREM path as createHdrEnvironment
}
```

Refactor `createHdrEnvironment` and the custom path to share one
`createEnvironmentFromBuffer(buffer)` helper.

In `src/app/02-graphics-settings.js` add:

- `const CUSTOM_HDR_KEY = 'settingsCustomHdr';`
- `let customHdrEnvironment = null;`
- `async function readCustomHdrRecord()` using `idbGet(KEYS, CUSTOM_HDR_KEY)`.
- `async function setCustomHdr(bytes, name)`:
  - validate `name` and bytes non-empty; cap compressed size at 64 MB;
  - create the PMREM environment;
  - replace and dispose the previous custom PMREM;
  - set `scene.environment`, `state.hdrEnabled = true`, `state.hdrPreset = 'custom'`,
    `state.hdrSource = 'custom'`, `state.hdrCustomName = name`,
    `state.hdrEnvironmentLoaded = true`;
  - try `idbPut(KEYS, CUSTOM_HDR_KEY, { name, bytes, size, savedAt })`;
  - on success persist `daeGraphicsHdr=1`, `daeGraphicsHdrPreset=custom`,
    `daeGraphicsCustomHdrName=name`;
  - on failure show a warning toast and do **not** overwrite those three
    localStorage values;
  - return `true` if the environment was applied, `false` for validation or
    decoding errors; set `state.hdrError` on failure and clear it on success.
- In `setHdrEnabled(true)`: if `state.hdrPreset === 'custom'`, read the IDB
  record and apply it; if missing, fall back to `setHdrPreset('studio-small-03')`.
- In `initGraphicsSettings()`: when the saved preset is `custom`, read the
  record and apply it before falling back to `studio-small-03`.
- Add `setCustomHdr` to `window.__holzDebug`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx playwright test tests/settings.spec.js -g "custom HDR" --reporter=list`
Expected: 2 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/app/00-core-scene.js src/app/01-hdr-environment.js src/app/02-graphics-settings.js src/app/99-render-loop.js tests/settings.spec.js
git commit -m "feat: support custom HDR uploads"
```

---

### Task 4: Settings popover and HDR controls

**Files:**
- Modify: `index.html`
- Modify: `styles/app.css`
- Create: `styles/settings.css`
- Modify: `src/core/dom.js`
- Modify: `src/ui/i18n.js`
- Modify: `src/app/02-graphics-settings.js` (`refreshSettingsUi`)
- Modify: `src/app/20-layout-help.js` (`applyLanguage`)
- Modify: `src/app/85-ui-events.js`
- Modify: `tests/settings.spec.js`

**Interfaces:**
- Consumes: HDR functions/state from Tasks 2–3.
- Produces:
  - `setSettingsOpen(open: boolean): void`
  - `refreshSettingsUi(): void`
  - DOM ids: `#btnSettings`, `#settingsMenu`, `#settingsHdrToggle`,
    `#settingsHdrPreset`, `#settingsHdrUpload`, `#settingsHdrInput`,
    `#settingsHdrCustomName`, `#settingsHdrStatus`.
  - i18n keys for all labels/hints/errors.

- [ ] **Step 1: Write the failing UI tests**

Append to `tests/settings.spec.js`:

```js
test('settings popover opens, closes and switches HDR', async ({ page }) => {
  test.setTimeout(90000);
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );

  await page.locator('#btnSettings').click();
  await expect(page.locator('#settingsMenu')).toHaveAttribute('aria-hidden', 'false');
  await expect(page.locator('#settingsHdrPreset option')).toHaveCount(5);
  await expect(page.locator('#settingsHdrPreset')).toHaveValue('studio-small-03');

  await page.locator('#settingsHdrPreset').selectOption('studio-small-09');
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrPreset === 'studio-small-09',
    null,
    { timeout: 30000 },
  );

  await page.locator('#settingsHdrToggle').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrSource === 'room',
    null,
    { timeout: 30000 },
  );
  await page.locator('#settingsHdrToggle').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrSource === 'preset',
    null,
    { timeout: 30000 },
  );

  await page.keyboard.press('Escape');
  await expect(page.locator('#settingsMenu')).toHaveAttribute('aria-hidden', 'true');
  await page.locator('#btnSettings').click();
  await page.locator('#scene').click({ position: { x: 10, y: 10 } });
  await expect(page.locator('#settingsMenu')).toHaveAttribute('aria-hidden', 'true');
});

test('settings upload applies a custom HDR file', async ({ page }) => {
  test.setTimeout(90000);
  await openDebug(page);
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrEnvironmentLoaded === true,
    null,
    { timeout: 30000 },
  );
  await page.locator('#btnSettings').click();
  await page.locator('#settingsHdrInput').setInputFiles('assets/env/autumn_field_puresky_1k.hdr');
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.hdrSource === 'custom'
      && globalThis.__holzDebug.state.hdrPreset === 'custom',
    null,
    { timeout: 30000 },
  );
  expect(await page.evaluate(() => globalThis.__holzDebug.state.hdrCustomName))
    .toBe('autumn_field_puresky_1k.hdr');
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx playwright test tests/settings.spec.js -g "settings popover" --reporter=list`
Expected: FAIL because `#btnSettings` does not exist.

- [ ] **Step 3a: Add the settings markup and icon**

In `index.html`:

- Add symbol `#i-settings` with a stroked gear/cog path.
- Add a `.settings-switch` wrapper after the Facade button and before the open button:
  - `#btnSettings` (`library-btn`, icon + `#btnSettingsLabel`).
  - `#settingsMenu` with `aria-hidden="true"`, sections:
    - `#settingsHdrToggle` (`role="switch"`, `aria-checked`),
    - `#settingsHdrPreset` (`select`; options generated at runtime),
    - `#settingsHdrUpload` button + hidden `#settingsHdrInput`
      (`accept=".hdr"`),
    - `#settingsHdrCustomName`, `#settingsHdrStatus`.
- Add `#settingsDirectionalToggle`, `#settingsShadowsToggle`,
  `#settingsSsaoToggle` placeholders now; they are wired in Tasks 5–6.

- [ ] **Step 3b: Add the popover styles**

In `styles/settings.css`:

- Panel anchored under `.settings-switch`, same glass/border/radius/accent as
  `.lang-menu`, width `min(360px, calc(100vw - 24px))`.
- Toggle switch styled as a button with a sliding knob; `.is-on` uses
  `var(--accent)`.
- Styled `select`, upload button, status text, section dividers.
- `@media (max-width: 720px)` keeps the panel inside the viewport.

Import `./settings.css` in `styles/app.css`.

- [ ] **Step 3c: Add DOM references, translations and UI refresh**

In `src/core/dom.js` add all new ids.

In `src/ui/i18n.js` add RU/DE/EN keys:
`settings`, `settingsTitle`, `settingsSubtitle`, `settingsHdr`,
`settingsHdrHint`, `settingsHdrPreset`, `settingsHdrUpload`,
`settingsHdrCustom`, `settingsHdrLoading`, `settingsHdrError`,
`settingsHdrTooLarge`, `settingsDirectional`, `settingsDirectionalHint`,
`settingsShadows`, `settingsShadowsHint`, `settingsSsao`, `settingsSsaoHint`.

In `src/app/20-layout-help.js` `applyLanguage()` set all settings labels,
button title/aria-label, and call `refreshSettingsUi()`.

In `src/app/02-graphics-settings.js` replace the Task 2 no-op
`refreshSettingsUi()` with the real implementation:

- toggle `is-on` and `aria-checked` on all three switches;
- populate `#settingsHdrPreset` with `HDR_PRESETS` plus a custom option
  (`settingsHdrCustom`), preserving the current selection;
- set the select value to `state.hdrPreset` (`custom` when applicable);
- show `state.hdrCustomName` or the custom hint;
- show loading/error text from `state.hdrLoading` / `state.hdrError`;
- disable the shadows switch when `state.directionalLightEnabled === false`.

- [ ] **Step 3d: Add open/close and HDR toggle handlers**

In `src/app/85-ui-events.js`:

- `setSettingsOpen(open)` toggles `.open` on `#settingsSwitch`, sets
  `aria-expanded`/`aria-hidden`, closes the language menu when opening.
- Click on `#btnSettings` toggles; click outside `#settingsSwitch` closes;
  Escape closes.
- `#settingsHdrToggle` calls `setHdrEnabled(!state.hdrEnabled)`.

- [ ] **Step 3e: Add preset and upload handlers**

In `src/app/85-ui-events.js`:

- `#settingsHdrPreset` change:
  - if value is `custom` and `state.hdrCustomName` is empty, open
    `#settingsHdrInput` and restore the previous selection if cancelled;
  - otherwise call `setHdrPreset(value)` or reapply the custom record.
- `#settingsHdrUpload` clicks `#settingsHdrInput`.
- `#settingsHdrInput` change calls `setCustomHdr` with the selected file;
  clear the input afterwards.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx playwright test tests/settings.spec.js -g "settings" --reporter=list`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add index.html styles/app.css styles/settings.css src/core/dom.js src/ui/i18n.js src/app/02-graphics-settings.js src/app/20-layout-help.js src/app/85-ui-events.js tests/settings.spec.js
git commit -m "feat: add graphics settings popover"
```

---

### Task 5: Directional light and soft shadows

**Files:**
- Modify: `src/core/state.js`
- Modify: `src/app/00-core-scene.js`
- Modify: `src/app/02-graphics-settings.js`
- Modify: `src/app/20-layout-help.js`
- Modify: `src/app/40-elements-history.js`
- Modify: `src/app/80-elements-panel.js`
- Modify: `src/app/90-facade-rows.js`
- Modify: `src/app/85-ui-events.js`
- Modify: `src/app/99-render-loop.js`
- Modify: `tests/settings.spec.js`

**Interfaces:**
- Consumes: settings UI from Task 4.
- Produces:
  - `state.directionalLightEnabled` (default `true`), `state.shadowsEnabled` (default `false`).
  - `setDirectionalLightEnabled(enabled: boolean): void`
  - `setShadowsEnabled(enabled: boolean): void`
  - `shadowsActive(): boolean` = `state.shadowsEnabled && state.directionalLightEnabled`.
  - `applyModelShadowFlags(root: Object3D): void`
  - `refreshFacadeShadowFlags(): void`
  - `updateShadowCamera(): void`
  - DOM/debug: `keyLight`, `shadowCatcher`, `contactShadow`, `walkShadow`.

- [ ] **Step 1: Write the failing shadow tests**

Append to `tests/settings.spec.js`:

```js
test('soft shadows apply before and after model load', async ({ page }) => {
  test.setTimeout(120000);
  await openDebug(page);
  await page.locator('#btnSettings').click();
  await page.locator('#settingsShadowsToggle').click();
  expect(await page.evaluate(() => globalThis.__holzDebug.state.shadowsEnabled)).toBe(true);

  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await page.waitForFunction(() => document.body.classList.contains('has-model'), null, { timeout: 30000 });
  await page.evaluate(() => {
    globalThis.document.querySelector('#btnCloseElements')?.click();
  });
  await page.waitForTimeout(500);

  const enabled = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    return {
      shadowMap: d.renderer.shadowMap.enabled,
      castShadow: d.keyLight.castShadow,
      mapSize: d.keyLight.shadow.mapSize.x,
      catcher: d.shadowCatcher.visible,
      contactShadow: d.contactShadow.visible,
      batches: d.state.batches.length,
      batchesCast: d.state.batches.every((batch) => batch.castShadow && batch.receiveShadow),
    };
  });
  expect(enabled.shadowMap).toBe(true);
  expect(enabled.castShadow).toBe(true);
  expect(enabled.mapSize).toBe(2048);
  expect(enabled.catcher).toBe(true);
  expect(enabled.contactShadow).toBe(false);
  expect(enabled.batches).toBeGreaterThan(0);
  expect(enabled.batchesCast).toBe(true);

  await page.locator('#settingsDirectionalToggle').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.directionalLightEnabled === false,
    null,
    { timeout: 15000 },
  );
  expect(await page.evaluate(() => globalThis.__holzDebug.renderer.shadowMap.enabled)).toBe(false);
  expect(await page.evaluate(() => globalThis.__holzDebug.shadowCatcher.visible)).toBe(false);
  expect(await page.evaluate(() => globalThis.__holzDebug.contactShadow.visible)).toBe(true);
  expect(await page.evaluate(() => globalThis.__holzDebug.state.shadowsEnabled)).toBe(true);

  await page.locator('#settingsDirectionalToggle').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug.renderer.shadowMap.enabled === true,
    null,
    { timeout: 15000 },
  );
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx playwright test tests/settings.spec.js -g "soft shadows" --reporter=list`
Expected: FAIL because `#settingsShadowsToggle` is not wired and `shadowMap` is off.

- [ ] **Step 3a: Add shadow state, catcher and decoration visibility**

In `src/core/state.js` add:

```js
directionalLightEnabled: true,
shadowsEnabled: false,
```

In `src/app/00-core-scene.js`:

- Set `renderer.shadowMap.type = THREE.PCFSoftShadowMap`.
- Keep `renderer.shadowMap.enabled = false` initially; settings apply later.
- In `enterWalkMode()` use `walkShadow.visible = !shadowsActive();`.

In `src/app/20-layout-help.js`:

- Create `shadowCatcher` (`PlaneGeometry(1,1)`, `ShadowMaterial({ opacity: 0.28 })`,
  `receiveShadow = true`, rotation `-Math.PI/2`, `visible = false`),
  add it to `stageGroup` just above `stageDisc`.

In `src/app/40-elements-history.js`:

- Extract the contact-shadow calculation into
  `refreshContactShadowVisibility()` using the existing `total`/`hidden`
  values and `!shadowsActive()`.
- Call it from `updateVisibilitySummary()`.

In `src/app/80-elements-panel.js` `updateStage()`:

- Size/position `shadowCatcher` with the model footprint, like
  `contactShadow`.
- Call `refreshShadowDecorations()` at the end.

- [ ] **Step 3b: Add light/shadow settings functions**

In `src/app/02-graphics-settings.js` add:

- Storage keys `daeGraphicsDirectional`, `daeGraphicsShadows`; read them in
  `initGraphicsSettings()` with defaults `true`/`false`.
- `function shadowsActive() { return state.shadowsEnabled && state.directionalLightEnabled; }`
- `function refreshShadowDecorations()`:
  - `shadowCatcher.visible = shadowsActive() && state.hasModel && stageGroup.visible;`
  - `walkShadow.visible = state.walkMode ? !shadowsActive() : false;`
  - call `refreshContactShadowVisibility()`.
- `setDirectionalLightEnabled(enabled)`:
  - set state, `keyLight.visible = enabled`, persist;
  - call `updateShadowState()`, `refreshShadowDecorations()`,
    `refreshSettingsUi()`.
- `setShadowsEnabled(enabled)`:
  - set state, persist; call `updateShadowState()`,
    `refreshShadowDecorations()`, `refreshSettingsUi()`.
- `updateShadowState()`:
  - `const active = shadowsActive();`
  - `renderer.shadowMap.enabled = active;`
  - `keyLight.castShadow = active;`
  - `keyLight.shadow.mapSize.set(2048, 2048)` at initialization, before the
    first shadow render;
  - `keyLight.shadow.bias` / `normalBias` tuned visually;
  - call `updateShadowCamera()`.
- `updateShadowCamera()` uses `state.radius`/`state.height`:
  - `camera.left/right = ∓radius * 2.2`, `top/bottom = ±radius * 2.2`,
    `near = 0.1`, `far = radius * 10`, `camera.updateProjectionMatrix()`.
- Define `function resizeGraphicsComposer() {}` as a no-op for now; Task 6
  replaces it.

- [ ] **Step 3c: Apply shadow flags to models, batches and facade rows**

In `src/app/02-graphics-settings.js` add:

- `applyModelShadowFlags(root)` traverses meshes and sets
  `castShadow = shadowsActive()`, `receiveShadow = shadowsActive()`.
- `refreshFacadeShadowFlags()` traverses `facadeGroup` and applies the same
  flags.

In `src/app/80-elements-panel.js`:

- In `buildBatches()` set `batch.castShadow = shadowsActive();`
  `batch.receiveShadow = shadowsActive();`.
- In `commitModel()` call `applyModelShadowFlags(object)` after adding the
  model and after batch creation.
- In `updateLights()` call `updateShadowCamera()` after positioning the light.
- In `onResize()` call `resizeGraphicsComposer()`.

In `src/app/90-facade-rows.js` call `refreshFacadeShadowFlags()` at the end of
`refreshFacadeSheets()`.

- [ ] **Step 3d: Wire the UI and debug exports**

In `src/app/85-ui-events.js` wire `#settingsDirectionalToggle` and
`#settingsShadowsToggle` to `setDirectionalLightEnabled` /
`setShadowsEnabled`.

In `src/app/99-render-loop.js` export `keyLight`, `shadowCatcher`,
`contactShadow`, `walkShadow`, `setDirectionalLightEnabled`,
`setShadowsEnabled`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx playwright test tests/settings.spec.js -g "soft shadows" --reporter=list`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/state.js src/app/00-core-scene.js src/app/02-graphics-settings.js src/app/20-layout-help.js src/app/40-elements-history.js src/app/80-elements-panel.js src/app/90-facade-rows.js src/app/85-ui-events.js src/app/99-render-loop.js tests/settings.spec.js
git commit -m "feat: add soft shadows and directional light toggle"
```

---

### Task 6: SSAO composer

**Files:**
- Modify: `scripts/build-vendor.mjs`
- Regenerate: `vendor/three-bundle.js`
- Modify: `src/app/00-core-scene.js`
- Modify: `src/app/02-graphics-settings.js`
- Modify: `src/app/80-elements-panel.js`
- Modify: `src/app/85-ui-events.js`
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/app/99-render-loop.js`
- Modify: `tests/settings.spec.js`

**Interfaces:**
- Consumes: settings UI and state from Tasks 4–5.
- Produces:
  - `state.ssaoEnabled` (default `false`).
  - `renderFrame(): void` — direct renderer when SSAO off, composer when on.
  - `resizeGraphicsComposer(): void`
  - `setSsaoEnabled(enabled: boolean): void`
  - Debug exports `settingsComposer`, `ssaoPass`.

- [ ] **Step 1: Write the failing SSAO tests**

Append to `tests/settings.spec.js`:

```js
test('SSAO composer toggles, resizes and survives reload', async ({ page }) => {
  test.setTimeout(120000);
  await openDebug(page);
  await page.locator('#btnSettings').click();
  await page.locator('#settingsSsaoToggle').click();
  await page.waitForFunction(
    () => globalThis.__holzDebug.state.ssaoEnabled === true
      && Boolean(globalThis.__holzDebug.settingsComposer),
    null,
    { timeout: 30000 },
  );

  const composer = await page.evaluate(() => ({
    passes: globalThis.__holzDebug.settingsComposer.passes.length,
    hasSsao: Boolean(globalThis.__holzDebug.ssaoPass),
    width: globalThis.__holzDebug.settingsComposer.renderTarget1.width,
    drawingWidth: globalThis.__holzDebug.renderer.domElement.width,
  }));
  expect(composer.passes).toBe(3);
  expect(composer.hasSsao).toBe(true);
  expect(composer.width).toBe(composer.drawingWidth);

  await page.setViewportSize({ width: 900, height: 600 });
  await page.waitForTimeout(500);
  const resized = await page.evaluate(() => ({
    width: globalThis.__holzDebug.settingsComposer.renderTarget1.width,
    drawingWidth: globalThis.__holzDebug.renderer.domElement.width,
  }));
  expect(resized.width).toBe(resized.drawingWidth);

  await page.locator('#fileInput').setInputFiles('tests/fixtures/detail/board.obj');
  await page.waitForFunction(() => document.body.classList.contains('has-model'), null, { timeout: 30000 });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => globalThis.__holzDebug.renderer.info.render.calls)).toBeGreaterThan(0);

  await page.reload();
  await page.waitForFunction(
    () => globalThis.__holzDebug?.state?.ssaoEnabled === true
      && Boolean(globalThis.__holzDebug.settingsComposer),
    null,
    { timeout: 30000 },
  );
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx playwright test tests/settings.spec.js -g "SSAO composer" --reporter=list`
Expected: FAIL because the SSAO switch/composer does not exist.

- [ ] **Step 3a: Add the postprocessing vendor exports**

In `scripts/build-vendor.mjs` add:

```js
export { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
export { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
export { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
export { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
```

Run `npm run build:vendor`.

In `src/app/00-core-scene.js` import these four names from `./core/three.js`.

- [ ] **Step 3b: Add the composer and renderFrame**

In `src/app/02-graphics-settings.js`:

- Add `state.ssaoEnabled` and storage key `daeGraphicsSsao`.
- `let graphicsComposer = null; let graphicsSsaoPass = null;`
- `ensureGraphicsComposer()` creates `EffectComposer`, adds
  `RenderPass(scene, camera)`, `SSAOPass(scene, camera, width, height)`, and
  `OutputPass()`; sets `ssaoPass.kernelRadius` from `state.radius`
  (`THREE.MathUtils.clamp(state.radius * 0.035, 0.05, 0.8)`), `minDistance`,
  `maxDistance`, and calls `resizeGraphicsComposer()`.
- When created, assign `window.__holzDebug.settingsComposer = graphicsComposer`
  and `window.__holzDebug.ssaoPass = graphicsSsaoPass` (debug only).
- `resizeGraphicsComposer()` replaces the Task 5 no-op: sets composer size and
  pixel ratio from the renderer; no-op when the composer is absent.
- `renderFrame()` calls `ensureGraphicsComposer()` + `composer.render()` when
  `state.ssaoEnabled`, otherwise `renderer.render(scene, camera)`.
- `setSsaoEnabled(enabled)` sets state, persists `daeGraphicsSsao`, calls
  `refreshSettingsUi()`, and ensures/disables the composer.
- In `initGraphicsSettings()` read `daeGraphicsSsao` (default `false`) and
  apply it after the other settings.

- [ ] **Step 3c: Route all main-scene renders through renderFrame**

In `src/app/99-render-loop.js`:

- Replace both `renderer.render(scene, camera)` calls with `renderFrame()`.
- Keep the debug composer exports assigned in `ensureGraphicsComposer()`.

In `src/app/80-elements-panel.js`:

- Replace `renderer.render(scene, camera)` in `downloadPreview()` with
  `renderFrame()`.
- Call `resizeGraphicsComposer()` at the end of `onResize()`.
- After `renderer.setSize` in `commitModel()` call `resizeGraphicsComposer()`.

In `src/app/91-facade-mode.js`:

- In `captureFacadeThumbnail()` replace `renderer.render(scene, camera)` with
  `renderFrame()`; call `resizeGraphicsComposer()` after `renderer.setSize`
  and rely on `onResize()` in the `finally` block to restore it.

- [ ] **Step 3d: Wire the SSAO switch**

In `src/app/85-ui-events.js` wire `#settingsSsaoToggle` to `setSsaoEnabled`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx playwright test tests/settings.spec.js -g "SSAO composer" --reporter=list`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/build-vendor.mjs vendor/three-bundle.js src/app/00-core-scene.js src/app/02-graphics-settings.js src/app/80-elements-panel.js src/app/85-ui-events.js src/app/91-facade-mode.js src/app/99-render-loop.js tests/settings.spec.js
git commit -m "feat: add SSAO toggle"
```

---

### Task 7: Documentation, regression suite and live verification

**Files:**
- Modify: `README.md` (settings section)
- Modify: `assets/env/README.md` if Task 1 missed any preset note
- Verify: all changed files

**Interfaces:**
- Consumes: everything from Tasks 1–6.
- Produces: documented, tested, deployed feature.

- [ ] **Step 1: Update the README**

Add a short “Graphics settings” section: settings button, HDR presets/custom
upload, directional light, soft shadows, SSAO, defaults and persistence.
Mention that custom HDR files are stored locally in IndexedDB and are not part
of a facade project.

- [ ] **Step 2: Run unit tests and lint**

```bash
npm test
npm run lint
```

Expected: unit tests pass; lint has 0 errors (existing warnings allowed).

- [ ] **Step 3: Run the new settings suite**

```bash
npm run build:app
npx playwright test tests/settings.spec.js --reporter=list
```

Expected: all settings tests pass.

- [ ] **Step 4: Run the full facade suite**

```bash
npx playwright test tests/facade.spec.js --reporter=list
```

Expected: no new failures. Allowed known flakes only:
`BSH4 row height handles snap to wood edges` (pre-existing on base) and
`BSH3 automatically caps the garage front side` (retry once).

- [ ] **Step 5: Build and live smoke test**

```bash
npm run build:app
git status --short
```

On the live site verify after deploy:
- gear button opens the panel;
- HDR preset switch changes reflections;
- HDR off/on works;
- custom `.hdr` upload applies and survives reload;
- directional light off/on;
- shadows toggle changes the scene and hides the fake contact shadow;
- SSAO toggle visibly changes the scene and the canvas keeps its transparent
  background;
- no console errors.

- [ ] **Step 6: Commit documentation and any final fixes**

```bash
git add README.md assets/env/README.md
git commit -m "docs: document graphics settings"
```

- [ ] **Step 7: Deploy using the existing repository workflow**

Follow the repo’s existing deployment procedure (commit, fetch/push `HEAD:main`,
verify Pages build and live assets). Do not paste any token into the
repository; use the existing saved-token workflow.
