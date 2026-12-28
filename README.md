# ParkPlan Studio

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

## Project links and project names

Every library card has a copy-link button (chain icon next to rename) and a
view-only link button (eye icon), and the bottom file card has the same two
buttons whenever the open model came from the library. A direct link is the
current page URL with `?project=<project id>`.

Opening a `?project=<id>` link:

- with the library password remembered on this computer (`Запомнить на этом
  компьютере`), loads the project automatically without opening the library;
- otherwise shows the library lock screen; after entering the password the
  requested project opens automatically, without picking the card in the grid;
- for an unknown id shows a warning and leaves the unlocked library open; the
  invalid `project` query parameter is removed.

The address bar stays in sync with the loaded project: `?project=<id>` is set
when a library project opens and cleared when a local file is opened. The
bottom file card and page title show the library project name for library
projects and the model file name for locally opened files; renaming the current
project or saving a facade project updates the displayed name.

### View-only links

The eye button copies a read-only link of the form
`?project=<project id>#view=<base64url library key>`. The key lives in the URL
fragment, so the browser never sends it to GitHub Pages or any other server.

Opening a view-only link needs no password: the page imports the key as a
decrypt-only AES-GCM key, verifies it against `library/projects.json`, decrypts
the catalog and opens the requested project (facade projects restore their base
model and saved facade automatically). When no language has been chosen on that
browser yet, view-only links default to German (`de`) regardless of browser
locale; the language menu still switches and remembers RU/DE/EN. In this mode:

- available: orbit/zoom, ruler, Elements panel, hide-mode, wireframe, grid,
  walk mode, preview download, clash audits, help, graphics settings and
  language;
- unavailable and hidden: Library, Import, Facade editor, Sidewalk editor,
  Cameras, "Open model" buttons and drag-and-drop file loading; facade rows and
  sidewalks cannot be selected, edited or deleted.

Security note: all library projects share one encryption key, so the `#view`
token is cryptographically equivalent to the library key for decryption - it
lets anyone who has the link decrypt the library files through the public
repository, even though the UI limits that tab to viewing the linked project.
The token cannot encrypt or commit anything (the imported key only allows
`decrypt`). Share view-only links only with people who may see the library
contents, and treat a leaked link like a leaked library password.

## Project deletion and trash

Each library card has a delete button (trash icon). Deleting never removes the
project immediately: it is moved to the trash (`catalog.trash`) in one commit.
Deleting a base project also moves all active facade projects that reference
it to the trash in the same commit. Files stay in the repository while the
project is in the trash.

The **Корзина** (trash) button in the library header switches the grid to the
trash view. Each trashed card shows the deletion date and remaining days and
offers:

- **Восстановить** (restore / re-import into the library) — puts the project
  back into the active catalog with its original files and thumbnail. A
  trashed facade project can only be restored after its base project is active
  again; the button is disabled with a hint until then.
- **Удалить навсегда** (delete forever) — removes the trashed entry together
  with its project files and encrypted thumbnail (unreferenced `library/…`
  paths are deleted from the git tree in the same commit). Purging a base
  project also purges its trashed facade projects.

Trashed projects are kept for 30 days. When the library is unlocked (or opened
while unlocked), expired entries are purged automatically through the saved
import token in a single commit; if no token is available the entries stay
visible with an expired-retention label and can be purged manually. Trashing,
restoring and purging also clean up expired entries in the same commit.

Trash actions update the grid immediately (optimistically) and show a
"Перемещение… / Восстановление… / Удаление…" indicator in the library header
while the GitHub commit is in flight; if the commit fails the previous catalog
is restored and an error toast is shown. The commit reads the manifest and
catalog in parallel and creates both encrypted blobs in parallel, and decrypted
thumbnails are cached for the session so re-rendering the grid is instant.

## Importing projects

Unlock the library and use **Import**. The dialog encrypts the project in the browser with the unlocked library key and commits it to `main` through the GitHub API; no plaintext model, texture or thumbnail is ever uploaded. The library password is not involved and is not changed. Opening a saved project with a facade keeps the loading screen up (with a progress ring and the current metal element) until every facade element of the project has been fetched and rebuilt.

The token must be a fine-grained personal access token for `btpikprojects/holzviewer` with:

- **Contents:** Read and write
- **Metadata:** Read
- **Pages:** Read (optional; without it the import falls back to the manual refresh button)

The token is saved permanently in `library/admin-token.json` in two encrypted copies. The `auto` copy is encrypted with the unlocked library key, so the token works for every library user without a password; the site decrypts it into memory for imports and never displays the plaintext. The import dialog loads this copy automatically when the library is unlocked and marks the empty token field with a green highlight and the placeholder "Saved token active — leave empty to use it" (the token value itself is never written to the DOM). On `*.github.io` the file is read from `raw.githubusercontent.com` first, falling back to the Pages copy, so a freshly replaced token is picked up before the Pages/CDN cache expires. The `data` copy is encrypted with a separate admin passphrase (at least 12 characters), which is required only to **download the encrypted token** and to **replace** it. The site never stores the passphrase.

**Download encrypted token** verifies the passphrase and returns only the admin-encrypted JSON. Paste it into the local decryptor program with the same passphrase to see the token. The downloaded file, like the repository file, contains no plaintext. The `auto` copy is protected only by the library password, so anyone who knows that password can decrypt the token; keep the token scoped to this repository and rotate it if it may have leaked. An invalid or read-only token stops the import before any upload.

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

View-only links embed the raw library key in the URL fragment (see "View-only links" above). That tab imports a decrypt-only key, hides every editing and import control, and blocks file loading and facade/sidewalk/camera edits; the library key itself is unchanged.

The library password is managed outside this repository. Only encrypted assets, KDF parameters and the catalog pointer are stored here.

`scripts/migrate-library.mjs` is the one-time library migration tool. `scripts/rekey-library.mjs` can re-encrypt the library if the password is changed.

## Object audit

The right-hand tool rail has two audit buttons (enabled once a model is loaded):

- **Дубликаты** (`D`, copy icon) finds visible Elements-panel objects occupying
  the same place with the same shape: world bounding boxes and unique vertex
  sets must match within 1 mm. Matching objects are outlined and tinted violet;
  the audit panel lists each group (`N × name`, group label) and clicking a row
  focuses the camera on it.
- **Пересечения** (`I`, overlapping-circles icon) finds pairs of visible
  Elements-panel objects whose surfaces strictly cross (touching faces/edges
  are ignored) and whose penetration depth exceeds the tolerance field
  (`Погрешность, мм`, default `1`, range `0…500`; `0` disables depth
  filtering). Penetration depth is the largest distance from inside boundary
  samples of one object to the surface of the other. Intersection segments are
  drawn as glowing red lines with a red point at each pair centroid; the panel
  lists pairs sorted by depth (first 200 rows, with a note when truncated) and
  a row click focuses both objects. Changing the tolerance re-filters cached
  results instantly.

Duplicate pairs are excluded from the intersection list, and OSB-on-timber
pairs are skipped there as well: OSB elements (the `OSB` group, `Board…`
names and names containing `OSB`, e.g. `Floor layer T1 OSB 22mm`) are not
reported against wood elements; OSB-on-OSB and duplicates still are. Hidden
objects (eye off) are skipped; hiding or showing objects while a tool is
active refreshes results automatically. Loading another model clears both
tools and overlays; the audit panel's close button or `Esc` turns them off.

## Facade behavior

Wall and roof targets are detected from known group names when available, with a geometry fallback (vertical/top surface area) for new models whose groups are named differently. For eave walls the roof surface is fitted as a plane and evaluated at the clicked wall, so the row reaches the roof/eave line instead of the highest purlin inside the roof. For gable walls the vertical roof ray profile is used, so the row follows the rake. Gable rows are cut at the intersection of the purlin top planes (Koppelpfetten): one plane is fitted through the upper faces on each slope and the sheet apex is where those planes meet, so the angle matches the roof and the peak is sharp. The cut is independent of the row offset; the offset only moves the sheet bottom. Roof cut sampling is anchored to the model ground, not the row offset, so changing the cladding offset moves only the bottom of the row and leaves the roof cut unchanged. Wall sheet bottoms are sampled from the curb (Bordüre), not the lower concrete slab. Older saved facades whose rows still stored the concrete level are lifted to the local curb when the project is restored, and their corner profiles keep the same top edge. Purlin-like roof beams are recognized by their long/narrow geometry instead of group names, so parks with different naming, roof angles and wall heights use the same rule. Gable sheets are rendered from a 100 m blank and clipped by the roof planes; a hidden pick proxy at the visible height keeps ruler and selection measurements at the real sheet length. Cut profiles are kept within the row range; if the measured roof profile ends before the row edge, its slope continues to the edge, so the first/last sheet is cut at the roof angle instead of a horizontal step. This also stops a narrow end sheet from sticking above the rest of the row. The second click is resolved against both clicked wall planes; a corner/edge click no longer makes the row fail when the second point is on the adjacent wall.

Profil Außenecke can be placed manually on Wandtrapezblech, BSH4 or BSH3 sheets; in this mode the picker ignores the wooden model and other facade elements in front of the sheet, and the hovered or picked sheet is outlined in orange until the corner is placed or the mode is closed. The profile bends to any non-parallel corner angle by rotating its two wings onto the wall planes, using the exact rotated sheet outer plane. Its AUTO action pairs Wandtrapezblech rows with BSH4 or BSH3 caps and other wall rows at any angle, skips existing profiles, and covers front, rear and gable corners in one history step.

Wandtrapezblech and Trapezblech Dach default to RAL 9006 (`#c7d0da`) from the element manifest, even when the saved global metal color is different. Every facade library card has a color swatch that opens the color picker and sets a session-only color for future rows of that element; existing rows are not recolored and the choice is not persisted across reloads. The picker offers the full RAL Classic palette (217 colors) with search by code or name, plus Epoxy, White and a custom color input; the same picker is shared by the metal color, group color and gate material controls. Torblende Senkrecht and Torblechkappe follow the nearest wall/roof row and use the single-pitch high-side rule for boards above the eave. Torblechkappe searches the nearest concrete surface below its Blende board, so boards on upper floors land on that floor's slab; when no concrete layer is recognised it keeps the previous ground-level fallback.

Every element group in the Elements panel has a `Текстура` control that overrides the material for all elements in that group at once, without touching other groups. It offers the original model material, four bundled ready-made PBR wood sets from Poly Haven (`Дуб`, `Сосна`, `Тёмное дерево`, `Серое дерево` in `assets/textures/wood-pbr/` with albedo, normal and roughness maps), four procedural wood textures generated in the browser with scale, contrast and pattern reseed controls, and a solid color mode without any texture; its color button opens the same RAL palette and custom color picker as the metal color control. All override modes expose roughness and an `Imperfection` slider that injects object-space scratches, stains, wear and roughness variation into the material shader. Meshes without UVs get a projected fallback UV when a group texture is applied; batching is rebuilt with the new materials while preserving element visibility. `Сбросить` restores the original materials.

The facade elements panel can hide whole element types, rows or individual sheets and has a `Показать всё` button that restores every hidden row and sheet. Hidden sheets are ignored by 3D picking, selection outlines, handles, corner placement/AUTO, duplicate checks and orientation hints, so they do not block or interfere with other facade tools.

Every facade row gets its own polygon-offset depth layer (in depth-buffer units), so rows mounted flush against each other no longer bleed through one another when the camera moves away; the near plane also stays proportional to the orbit distance to keep depth precision at every zoom level. Plain `LMB` drag orbits around the cursor with a radius kept near the current focus distance, and the full requested rotation is applied on release, so the same drag turns the view by the same angle at any frame rate; OrbitControls pan and zoom damping are scaled by frame time for the same reason.

The `Ворота` facade card places the metal gate between two wooden Blendes picked in 3D: the two picks define the gate plane and the horizontal opening width, the bottom snaps to the concrete below, and the top is detected from the horizontal top Blende (falling back to the top of the selected boards). Its normalized OBJ preserves four material groups (`Elements`, `Elements_White`, `Gates`, `Keyhole`) and loads the gate keyhole texture from `library/elements/gates/gates_texture.jpg`. `Gates` and `Elements_White` default to RAL 9006 (`#c7d0da`); each of the four materials can be recolored through the RAL palette in the row settings, and the gate card swatches set session defaults for future gates; material colors are saved in the facade payload.

Wandtrapezblech and BSH4 cards also have a manual row mode. Two snapped points define the sloped bottom line, a translucent line-and-wall preview follows the cursor, and the height is chosen with a live preview and a millimetre field. Manual placement accepts any visible non-concrete model element, including beams and boards in front of a wall, not only a Blende. Manual rows show length handles at both ends, one wall-distance handle in the middle, and top/bottom height handles: the top arrow extends the sheet upward, the bottom arrow lowers the bottom edge while keeping the top fixed. The Cut action is available on the row header and in the expanded row settings; it previews the picked model plane and the line where every sheet in the row will be cut, then keeps the clicked side. Cuts accumulate: top/bottom faces trim height, left/right faces trim width (including sloped sides), Esc ends the cut session, and all cut planes are stored in the facade payload. The sheet length shown in the facade panel follows the visible clipped geometry, and removing the cuts restores the original length. Wandtrapezblech and Trapezblech Dach rows also get a separate `Подрез проёма` action: four picked points define a convex quadrilateral opening contour projected onto the row plane, and the sheets are cut around the opening; points snap to model vertices and edges with the same ruler cursor and hit highlight as manual sheet placement. Openings are stored in row-local coordinates as `openingCuts`, persist in the facade payload, and are removed independently from the classic plane cuts. `Подрез по 2 плоскостям` picks two roof slopes of a gable roof, then a third click chooses the side that remains; the kept side is read from the visible row sheet (or the row plane when clicking outside the sheet), so neither wood behind it nor the sheet's corrugation depth at a grazing camera angle can flip the choice. Clicking below both slopes keeps the gable wedge (stored in `cutPlanes`); clicking above the roof, as when cladding an upper wall above a lower gable roof, removes the gable wedge below both slopes and keeps everything outside it (stored as a row-local `cutWedges` polygon, just like opening subtraction). Both kinds are appended in one history action and removed by Remove all cuts; the classic single-plane Cut button, session, and saved `cutPlanes` remain unchanged.

Trapezblech Dach automatic placement now uses the first visible purlin: in models with purlins, clicking OSB, a wall, or bracing does not create a roof, and the purlin profile stays within the clicked roof section. The card also has a manual roof mode: two snapped clicks along the eave and a third click define the slope plane; the third point may be anywhere, including below the eave, on wood, concrete, OSB, or empty space. Manual roof rows show width handles at both eave ends, length handles at the eave and ridge, and one normal-offset handle toward/away from the wood. The same repeatable Cut action, preview, count, remove-all, and save/restore apply; a gable is two manual rows. Manual roof width and length can grow to 500 m (about 483 sheets).

BSH3 and Einlaufblech can cap any visible timber, not only a Blende: click any point on the member and the profile sits on its top edge, following the member's real direction even when it is rotated in plan. The side of the board that was clicked decides which way the profile points; the `Развернуть` button in the HUD (during placement) or in the row settings flips a placed row around. Both still repeat with their overlap and keep cuts, handles and save/restore.

BSH4 and BSH1 rows can also be placed on any visible timber, not only on Blende-shaped boards: the picker accepts every non-concrete model element with a usable vertical face, and follows the member's real direction for rotated boards.

The `Pulthaube`, `Ortganghaube A/B` and `Firsthaube` sheet trims are placed by picking cladding sheets (the hovered row is outlined first): Pulthaube and Ortganghaube take a roof sheet (Trapezblech Dach) and then a wall sheet (Wandtrapezblech), while Firsthaube takes the two slopes of a gable. Pulthaube sits on the exact intersection of the clicked roof plane and the selected wall's outer plane, spanning the whole wall width and raised 5 mm along the roof normal, so it stays on the picked wall whether the roof meets it at the low or high edge. Ortganghaube runs up the gable slope at the picked side with its wide flange turned towards the roof interior for both mirrored profiles A and B. Firsthaube sits on the exact ridge line 2 mm above the roof planes, and its wings are bent around the ridge line (without stretching) so the left wing follows the left roof pitch and the right wing the right roof pitch. All repeat with a 150 mm overlap and have a `Развернуть` flip in the HUD or the row settings. `Metal Coping` places over a whole picked face with one click on the card, or between two points in its manual mode, centered across the member with a 40 mm standoff; on vertical faces it mounts vertically. Every trim row can be moved, rotated, resized and cut like any facade row; BSH1, BSH3 and Einlaufblech rows now expose the same length handles, and cap rows have a single offset handle along their mounting normal.

Selecting any facade row/detail shows a bottom action panel: `Переместить`, `Длина/ширина`, `Поворот`, and `Подрез`. Move shows only a green universal up/down handle pair and hides the existing type-specific handles; Length/width restores the row's own handles; Rotate shows three 3D rings for the row's local X/Y/Z axes and adds X/Y/Z degree fields to the expanded coordinates section. Detail length groups get a group rotation block that rotates every row in the group. Rotation is around the row centre, keeps cuts attached, and is one undo step per ring drag or numeric apply. Every facade row, including Torblechkappe, Torblende, Detail, corner, wall, base, and roof, can be moved, rotated, and cut. The expanded row settings include world X/Y/Z coordinates in metres and local X/Y/Z in millimetres along that row's axes, plus numeric length/width. Numeric edits move only the selected facade row and are one undo step; saved projects are not migrated or changed until an edit is applied.

After a Move, Length/width, or Rotate handle drag, the row change panel opens with the delta just applied in millimetres or degrees. Typing another value rebuilds the change from the pre-drag state, so the drag and panel edit remain one undo step; Enter, Close, or a click outside commits, while Esc or Ctrl+Z cancels and restores the pre-drag row. Numeric fields in the expanded settings do not open this panel. The rotation rings use a radius of 8% of the row's largest base dimension, clamped to 0.08–0.7 m (about five times smaller than before), with unchanged screen-space line thickness.

Selecting a facade element in 3D selects its whole row first (every sheet of the row is outlined and marked in the panel); clicking the same row again narrows the selection down to the single sheet under the cursor. Clicking a row head in the facade elements panel also selects the whole row, while clicking one sheet entry selects that sheet. Right-clicking a facade element in 3D or in the panel opens a context menu styled like the rest of the UI with `Изменить цвет`, `Переместить`, `Длина/Ширина`, `Подрез` and `Удалить`; they open the RAL picker for the row, switch the edit mode, start the classic cut session, or delete the row (undoable).

### Facade row rotation contract

Every facade row supports local X/Y/Z rotation through the generic row transform. A row stores an optional `rotation` quaternion and a `rotationPivot` point in its params; `buildFacadeAnyRow` builds the row in its base `origin`/axes and then applies the rotation to the finished group, rotating internal clipping planes with it. New row builders must build in the base frame and must not bake the rotation into their own geometry; they inherit rotation, persistence, rings, and fields by going through `buildFacadeAnyRow`. Any plane that must stay in world space is marked `userCut`; UI that reads row positions uses `facadeRowFrame`/`facadeRowBaseRay`. Old payloads without `rotation`/`rotationPivot` load unchanged.

The `Obere Metallkappe` facade card places a 3.7 m upper metal cap on the top face of a wooden member, centered across the member width, with a 100 mm overlap (3.6 m effective pitch). In normal mode a single click on the top face fills the member's whole length automatically; the card's manual row button starts the two-point mode, where both points snap to model vertices and edges and the snapped length is filled with the row. The placed row can be resized like a Blende row: start/end handles change its length and top/bottom handles change the hanging profile height while the top stays on the timber, and the row settings expose length/width fields (editing the width also updates the pitch and the physical sheet width). Both modes store a regular facade cap row (centered profile, RAL 7016 default) that can be restored from saved facade projects.

## Cameras

The `Камеры` library places Hikvision turret, panorama, fisheye and mini-dome cameras plus wall mounts on model surfaces, ceilings, ground or mounts. Plain `LMB` drag always orbits the 3D view around the cursor, including while a camera is being placed. `Alt+LMB` drag rotates a camera's view (pan/tilt for adjustable heads; on fixed cameras it turns the base around Z), `Alt+Shift+LMB` (or `Alt+LMB` on fixed cameras) turns the camera base around its local Z axis by a full 360° for every camera type, including fisheye and mini-dome, and `Q`/`E` (plus arrows for aim, `Shift+Q`/`E` for base rotation) adjust placement. Every live view tile has base-rotation buttons in addition to pan/tilt for adjustable cameras, and a fixed fisheye also offers base rotation and reset. Pan limits are −35°…+45° for turret/mini-dome and −15°…+15° for panorama; tilt limits are ±180° and ±45° respectively.

A placed camera or mount can be selected by clicking it in 3D; after deselecting and selecting it again, the selection bar still provides base-rotation buttons, `Alt+LMB` view rotation, `Alt+Shift+LMB` base rotation, and `Переставить` to move the same camera to another surface by clicking it (original hidden until commit, `Esc` cancels). Camera base rotation, aim and moves are captured in the undo/redo history.

## Walk mode

`F` enters walk mode in first person on a sidewalk around the model. Movement uses `WASD` or the arrow keys, `Shift` runs, the mouse looks around, `Space` jumps, `V` (or the HUD view button) switches between first and third person, and `Esc` exits. Watch for the `E` hint near the Porsche Taycan GTS: `E` gets in and out; while driving `W` accelerates, `S` brakes/reverses, `A`/`D` steer, and `V` switches between the cockpit and chase views. The player has gravity, lands back on floors and collider tops, and can step over curbs up to 32 cm.

The walk character and the Porsche are preloaded in the background (idle callback a couple of seconds after a model loads), so entering walk mode shows them right away instead of waiting for their GLB download and parse. The preload is skipped on `?debug` pages so the automated test suite stays deterministic.

Walk collision is built when entering walk mode from the actual visible triangles of all model meshes in `state.elements` and all visible, non-proxy facade sheets. Hidden elements, hidden rows/sheets and proxies are skipped, and clipped facade sheets (including 100 m gable blanks and cut profiles) are clipped per triangle before collision. Players move as a 24 cm radius cylinder against the triangle mesh with a uniform spatial grid and vertical support rays, so openings, gaps and rotated shapes stay passable while walls, posts and sheets block exactly where their meshes are. Movement is resolved per axis with wall sliding, curb step-up and landing on mesh surfaces.

The third-person avatar is Mixamo's realistic rigged **Joe** businessman model in `assets/characters/business-man.glb` (65-joint Mixamo skeleton with all finger joints; license, source and optimization notes in `assets/characters/README.md`). It is normalized to 1.8 m, placed at the player's feet, turns toward the movement direction, and plays real Mixamo clips stored in `assets/characters/mixamo-animations.json`: `Idle` (**Breathing Idle**), `Walk` (**Walking With A Swagger**), `Run` (**Run Forward**) and one-shot `Jump` (**Forward Jump**) triggered by `Space` and synced to the jump airtime. The hands and fingers are original Mixamo skinning/animation with no manual hand posing. Foot-grounding is baked into the Hips tracks so soles touch the sidewalk on contact frames while Run and Jump keep their airborne phases. The third-person camera pulls in when a wall is behind the player, and the avatar is hidden in first person. Review sheets: `docs/walk-animation-check/`.

Walk mode also spawns the drivable **Porsche Taycan GTS** in `assets/vehicles/porsche-taycan-gts.glb` (Porsche Taycan GTS 2022, converted from the user-provided 3ds Max scene archive `4782896.63b1da93103a2`; preview watermark "DESIGN BY DENNGUYEN (3DSMAX | DENNGUYEN)", source license not verified; welded quad topology, 14 PBR materials and all six `maps/` textures rebuilt in Blender, including license plates, crests, brushed brake discs, tyre/headlight normal maps and an alpha-blended rear-glass mask; details, dimensions and license caveat in `assets/vehicles/README.md`). It is loaded locally and reset to a collision-free spot near the player on each walk-mode entry. The car uses the same walk collision world and bounds; it samples the surface under its body to drive up and down ramps and stepped concrete ramps, pitching and rolling with the slope while still stopping at walls without tunneling. Mouse look rotates the camera while driving in both cockpit (look around) and chase view (orbit around the car). A blocked move stops the car without tunneling, and the parked car blocks the player on foot. On foot, step-up climbs ramps and steps up to 32 cm without jumping, and the first-person/third-person cameras keep working as before. Review sheets: `docs/walk-car-check/`.

## Graphics settings

The gear button in the top bar opens a compact graphics panel:

- **HDR** can be switched on/off, chosen from four bundled CC0 Poly Haven
  environments, or replaced with a local `.hdr` file. A custom file is stored
  in IndexedDB on this device and is never uploaded or written into a facade
  project.
- **Directional light** toggles the main key light.
- **Soft shadows** enables PCF soft shadows from that light, with a shadow
  catcher on the ground and the decorative contact shadow hidden while active.
- **SSAO** enables the screen-space ambient occlusion pass.

Defaults are HDR on (`studio-small-03`), directional light off, shadows off and
SSAO off. Selections persist in `localStorage`; the custom HDR has a 64 MB
compressed / 4096×2048 decoded limit.

SSAO is a full-frame post-process. Opaque model colors match the direct render,
but the decorative ground/stage gradient can shift slightly in tone while SSAO
is enabled because the composer tone-maps the whole frame.

## Tests

`tests/library.spec.js` is skipped unless `LIBRARY_PASSWORD` is set. Set it locally to run the real library flow:

```powershell
$env:LIBRARY_PASSWORD='<password>'
$env:PLAYWRIGHT_BROWSERS_PATH='D:\Tools\ms-playwright' # only if Chromium was moved off C:
npm run test:e2e
```

The library E2E test is skipped without the secret. A GitHub Actions workflow can be added once the push token has the `workflow` scope; the current repository token does not.
