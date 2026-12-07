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

## Importing projects (admin)

Open the site with `?admin=1`, unlock the library, and use **Import**. The dialog encrypts the project in the browser with the unlocked library key and commits it to `main` through the GitHub API; no plaintext model, texture or thumbnail is ever uploaded. The library password is not involved and is not changed.

The token must be a fine-grained personal access token for `btpikprojects/holzviewer` with:

- **Contents:** Read and write
- **Metadata:** Read
- **Pages:** Read (optional; without it the import falls back to the manual refresh button)

The token can be saved permanently. **Save encrypted token** writes `library/admin-token.json`, which contains only an AES-GCM-256 ciphertext plus the PBKDF2 salt, IV and iteration count. The token and the admin passphrase never appear in the commit, the DOM, `localStorage`, `sessionStorage`, the URL or logs. The key is derived from a separate admin passphrase (at least 12 characters), not the library password, so library clients cannot decrypt it. **Remember on this browser** stores only the non-extractable derived key in IndexedDB; **Forget saved token** removes that key and the in-memory token but leaves the encrypted repository copy. The ciphertext is public, so use a long passphrase that differs from the library password. After the save commit, other devices can load the token once GitHub Pages has rebuilt. An invalid or read-only token stops the import before any upload.

Select a folder (or individual files). Only the selected main `.dae`/`.obj` is imported; other models are skipped with a warning. Duplicate basenames are refused, and missing textures are reported before publishing. Defaults:

- at most 500 files;
- at most 95 MB per encrypted blob;
- a warning above 300 MB total and a refusal above 500 MB.

Each import is one commit to `main`. The catalog is re-read at the base commit before merging, so an import published by another admin in the meantime is preserved. GitHub Pages then rebuilds; the card appears only after the build finishes (or after **Refresh library**), so a card never opens a 404. If the unlocked key no longer matches the library, the library locks instead of showing a catalog it cannot decrypt.

## Library security

The library uses:

- PBKDF2-SHA256 (600,000 iterations) → AES-GCM-256
- encrypted `library/catalog.bin` (project names, file names, paths, IVs)
- encrypted thumbnails (`thumb.bin`)
- opaque public paths (`library/p-<hash>/NNN.bin`)
- IndexedDB cache keyed by `version|path|iv`; stale cache entries are retried from the network
- a `Lock` button that clears the in-memory key, decrypted thumbnail object URLs, password field and remembered key

`library/projects.json` contains only KDF parameters and the catalog pointer. Before unlock the UI shows only the lock form.

The library password is managed outside this repository. Only encrypted assets, KDF parameters and the catalog pointer are stored here.

`scripts/migrate-library.mjs` is the one-time library migration tool. `scripts/rekey-library.mjs` can re-encrypt the library if the password is changed.

## Facade behavior

Wall and roof targets are detected from known group names when available, with a geometry fallback (vertical/top surface area) for new models whose groups are named differently. For eave walls the roof surface is fitted as a plane and evaluated at the clicked wall, so the row reaches the roof/eave line instead of the highest purlin inside the roof. For gable walls the vertical roof ray profile is used, so the row follows the rake. Gable rows are cut at the intersection of the purlin top planes (Koppelpfetten): one plane is fitted through the upper faces on each slope and the sheet apex is where those planes meet, so the angle matches the roof and the peak is sharp. The cut is independent of the row offset; the offset only moves the sheet bottom. Roof cut sampling is anchored to the model ground, not the row offset, so changing the cladding offset moves only the bottom of the row and leaves the roof cut unchanged. Purlin-like roof beams are recognized by their long/narrow geometry instead of group names, so parks with different naming, roof angles and wall heights use the same rule. Gable sheets are rendered from a 100 m blank and clipped by the roof planes; a hidden pick proxy at the visible height keeps ruler and selection measurements at the real sheet length. Cut profiles are kept within the row range; if the measured roof profile ends before the row edge, its slope continues to the edge, so the first/last sheet is cut at the roof angle instead of a horizontal step. This also stops a narrow end sheet from sticking above the rest of the row. The second click is resolved against both clicked wall planes; a corner/edge click no longer makes the row fail when the second point is on the adjacent wall.

## Tests

`tests/library.spec.js` is skipped unless `LIBRARY_PASSWORD` is set. Set it locally to run the real library flow:

```powershell
$env:LIBRARY_PASSWORD='<password>'
$env:PLAYWRIGHT_BROWSERS_PATH='D:\Tools\ms-playwright' # only if Chromium was moved off C:
npm run test:e2e
```

The library E2E test is skipped without the secret. A GitHub Actions workflow can be added once the push token has the `workflow` scope; the current repository token does not.
