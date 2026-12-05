# DAE Studio / Holzviewer

Static 3D viewer for DAE/OBJ models with a password-protected project library.

## Run

```bash
npm install
npm run serve
```

Open <http://127.0.0.1:8123>.

The app must be served over HTTP(S). Opening `index.html` through `file://` cannot load the project library (`fetch` and Web Crypto library flow require a server; use localhost or HTTPS).

## Commands

```bash
npm run build          # vendor three.js + concatenate viewer source parts
npm run build:app      # rebuild src/main.js from src/app/*.js
npm run build:vendor   # rebuild vendor/three-bundle.js from three@0.187.0
npm run lint
npm test               # Node unit tests
npm run test:e2e       # Playwright smoke/reload tests
```

`src/main.js` is generated from `src/app/*.js` by `scripts/build-app.mjs`. Edit the source parts, then run `npm run build:app`.

True ES modules live in:

- `src/core/` — state, DOM refs, utilities, three.js wrapper
- `src/ui/` — i18n, toast, loader
- `src/security/` — WebCrypto and IndexedDB
- `src/library/` — catalog, cache, project loader, library UI

Viewer feature code is split into ordered source parts in `src/app/` and concatenated because it shares a large amount of state and rendering context. Further extraction can be done incrementally.

## Library security

The library uses:

- PBKDF2-SHA256 (600,000 iterations) → AES-GCM-256
- encrypted `library/catalog.bin` (project names, file names, paths, IVs)
- encrypted thumbnails (`thumb.bin`)
- opaque public paths (`library/p-<hash>/NNN.bin`)
- IndexedDB cache keyed by `version|path|iv`; stale cache entries are retried from the network
- a `Lock` button that clears the in-memory key, decrypted thumbnail object URLs, password field and remembered key

`library/projects.json` contains only KDF parameters and the catalog pointer. Before unlock the UI shows only the lock form.

**Important:** the current password was shared in chat, so it should be rotated. Rotation keeps the same paths and ciphertext format but re-encrypts every file with new IVs and a new salt:

```powershell
$env:LIBRARY_OLD_PASSWORD='<old>'
$env:LIBRARY_NEW_PASSWORD='<new>'
node scripts/rekey-library.mjs
```

`scripts/migrate-library.mjs` is only the one-time v2 → v3 migration tool; it is not needed for normal password rotation.

The current migration was performed with the same password and new IVs/salt. Old thumbnails and project names still exist in **git history**. Removing them requires a destructive history rewrite and force-push; see `docs/security/history-rewrite.md`. Do not run it without a backup and explicit approval.

## Facade behavior

Wall and roof targets are detected from known group names when available, with a geometry fallback (vertical/top surface area) for new models whose groups are named differently. For eave walls the roof surface is fitted as a plane and evaluated at the clicked wall, so the row reaches the roof/eave line instead of the highest purlin inside the roof. For gable walls the vertical roof ray profile is used, so the row follows the rake. Gable peaks are capped below the Koppelpfetten so the siding never rises above the purlin planes. Roof cut sampling is anchored to the model ground, not the row offset, so changing the cladding offset moves only the bottom of the row and leaves the roof cut unchanged. Purlin-like roof beams are recognized by their long/narrow geometry instead of group names, so parks with different naming, roof angles and wall heights use the same rule. Gable sheets are rendered from a 100 m blank and clipped by the roof planes; a hidden pick proxy at the visible height keeps ruler and selection measurements at the real sheet length. Cut profiles are kept within the row range; if the measured roof profile ends before the row edge, its slope continues to the edge, so the first/last sheet is cut at the roof angle instead of a horizontal step. This also stops a narrow end sheet from sticking above the rest of the row. The second click is resolved against both clicked wall planes; a corner/edge click no longer makes the row fail when the second point is on the adjacent wall.

## Tests

`tests/library.spec.js` is skipped unless `LIBRARY_PASSWORD` is set. Set it locally to run the real library flow:

```powershell
$env:LIBRARY_PASSWORD='<password>'
$env:PLAYWRIGHT_BROWSERS_PATH='D:\Tools\ms-playwright' # only if Chromium was moved off C:
npm run test:e2e
```

The library E2E test is skipped without the secret. A GitHub Actions workflow can be added once the push token has the `workflow` scope; the current repository token does not.
