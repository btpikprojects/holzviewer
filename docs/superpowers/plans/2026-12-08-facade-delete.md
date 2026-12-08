# Facade Row and Sheet Deletion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Do not dispatch subagents; execute inline in this session.

**Goal:** Let the user delete a whole facade row or one individual sheet, keep the resulting gap, undo it immediately, and persist the gap in a saved facade project.

**Architecture:** A row keeps its existing params and gains an optional `skip` array of original sheet/column indices. The builders skip those indices, so neighbors stay in place. Deletion replaces params and calls `rebuildFacadeRows`, which disposes and rebuilds the affected facade through the existing history system. The panel gets row and sheet trash buttons plus a Delete-key shortcut; undo is the existing history stack.

**Tech Stack:** Vanilla ES modules, Three.js, `node:test`, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-08-facade-delete-design.md`

## Global Constraints

- Deleting one sheet must leave the other sheets in their current positions; the gap is represented by `params.skip`, never by reflowing or scaling neighbors.
- `skip` is optional and backward compatible; old facade payloads without it must load exactly as before.
- Deleting a whole row removes all of its meshes and proxies; deleting the last visible sheet removes the row.
- Deletion is immediate, with a toast action `Undo`; Ctrl+Z / Cmd+Z must also restore it.
- Row and sheet deletion must work for wall rows and roof rows.
- `Delete` and `Backspace` delete the selected sheet only outside inputs and overlays; Backspace must not navigate the page.
- The catalog schema stays version 3 and the facade schema stays version 1; no re-encryption format change.
- No subagents; all work inline.
- Keep the existing tests green and keep both deployment repositories in sync.

## Review Focus

1. A tall wall row has both a visible sheet mesh and a proxy mesh; deleting the sheet must remove both through the rebuild, never leave a pickable ghost.
2. Deleting the last visible sheet must remove the row and hide the sheet panel/chip, not leave an empty group with stale counts.
3. Undo from the toast and Ctrl+Z must restore the exact gap or row, including expanded-row state and selection cleanup.
4. The Delete/Backspace shortcut must not fire while typing or while a library/save/color/offset overlay is open, and Backspace must not navigate.
5. A saved facade with `skip` must restore the same visible sheet count and gap; old payloads without `skip` must still load all sheets.

---

### Task 1: Payload Support for Skipped Sheets

**Files:**
- Modify: `src/library/facade-payload.js`
- Test: `tests/unit/facade-payload.test.mjs`

**Interfaces:**
- Consumes: existing `normalizeFacadePayload` row sanitizer.
- Produces: optional `row.skip: number[]` in normalized payloads; `createFacadePayload` preserves it.

- [ ] **Step 1: Write the failing unit tests**

Add to `tests/unit/facade-payload.test.mjs`:

```js
test('keeps sorted, unique skipped sheet indices', () => {
  const payload = createFacadePayload({
    rows: [{ ...wall, skip: [3, 1, 3] }],
  });
  assert.deepEqual(payload.rows[0].skip, [1, 3]);
});

test('rejects invalid skipped sheet indices', () => {
  for (const skip of [[-1], [1.5], ['x'], '1']) {
    const broken = clone(wall);
    broken.skip = skip;
    assert.throws(
      () => normalizeFacadePayload({ schema: 1, rows: [broken] }),
      (error) => error.code === 'FACADE_INVALID',
    );
  }
});

test('accepts old payloads without skip', () => {
  const payload = normalizeFacadePayload({ schema: 1, rows: [wall, roof] });
  assert.equal('skip' in payload.rows[0], false);
  assert.equal('skip' in payload.rows[1], false);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/unit/facade-payload.test.mjs`
Expected: the skip round-trip test fails because `skip` is dropped.

- [ ] **Step 3: Implement `normalizeSkip` in `src/library/facade-payload.js`**

- Add `normalizeSkip(value, label)`:
  - `null`/`undefined` -> `[]`;
  - must be an array;
  - every entry must be a non-negative integer;
  - deduplicate with a `Set`, sort ascending.
- Call it for every row and add `row.skip` only when the array is non-empty.
- Keep the required wall/roof fields and the byte-size limit unchanged.

- [ ] **Step 4: Run the unit tests**

Run: `node --test tests/unit/facade-payload.test.mjs`
Then: `npm test`
Expected: all unit tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/library/facade-payload.js tests/unit/facade-payload.test.mjs
git commit -m "feat: store skipped facade sheet indices"
```

---

### Task 2: Builders Honor `skip` and Expose Sheet Indices

**Files:**
- Modify: `src/app/91-facade-mode.js`
- Modify: `tests/helpers/facade-ui.js`
- Test: `tests/facade.spec.js`

**Interfaces:**
- Consumes: `row.skip` from Task 1.
- Produces:
  - every built wall sheet gets `sheet.index` equal to its original loop index;
  - every built roof sheet gets `sheet.index` equal to its roof width column;
  - `buildFacadeRow` and `buildFacadeRoof` skip indices in `params.skip`;
  - `buildFacadeRow` clips the last **visible** sheet at the row end.

- [ ] **Step 1: Write the failing Playwright test**

Add to `tests/facade.spec.js`:

```js
test('restoring a facade with skip keeps the gap', async ({ page }) => {
  test.setTimeout(120000);
  await placeGableFacadeRow(page);

  const before = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    snapshot.rows[0].skip = [1];
    return {
      sheets: d.state.facadeSheets.length,
      snapshot,
    };
  });

  const after = await page.evaluate(async (snapshot) => {
    const d = globalThis.__holzDebug;
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    return {
      sheets: d.state.facadeSheets.length,
      skip: d.state.facadeRows[0]?.params?.skip || [],
      indexes: d.state.facadeSheets.map((sheet) => sheet.index),
    };
  }, before.snapshot);

  expect(after.sheets).toBe(before.sheets - 1);
  expect(after.skip).toEqual([1]);
  expect(after.indexes).not.toContain(1);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade.spec.js -g "skip keeps the gap"`
Expected: FAIL because the builder still creates the skipped sheet.

- [ ] **Step 3: Implement wall skip and indices**

In `buildFacadeRow`:

- `const skipped = new Set(Array.isArray(params.skip) ? params.skip : []);`
- Compute `lastVisibleIndex` by scanning `params.count - 1` down to `0` for an index not in `skipped`.
- In the sheet loop, `if (skipped.has(index)) continue;`.
- Change `clipped` to require `index === lastVisibleIndex` instead of `index === params.count - 1`.
- Add `index` to the `sheetData` object.

- [ ] **Step 4: Implement roof skip and indices**

In `buildFacadeRoof`:

- `const skipped = new Set(Array.isArray(params.skip) ? params.skip : []);`
- In the column loop, `if (skipped.has(column)) continue;`.
- Add `index: column` to the roof sheet object.

- [ ] **Step 5: Add a roof helper and a roof skip test**

Add `placeGableRoofRow(page)` to `tests/helpers/facade-ui.js`, using the same roof setup as the existing `roof sheet builds a gable roof...` test: load the gable fixture, choose `Trapezblech Dach`, wait for roof mode, set the top camera, click the two roof width edges, and wait for `state.facadeRows.length === 1`.

Add to `tests/facade.spec.js`:

```js
test('restoring a roof with skip keeps the gap', async ({ page }) => {
  test.setTimeout(120000);
  await placeGableRoofRow(page);
  const before = await page.evaluate(() => {
    const d = globalThis.__holzDebug;
    const snapshot = d.createFacadeSnapshot();
    snapshot.rows[0].skip = [0];
    return { sheets: d.state.facadeSheets.length, snapshot };
  });
  const after = await page.evaluate(async (snapshot) => {
    const d = globalThis.__holzDebug;
    d.clearFacadeRows();
    await d.restoreFacadeProject(snapshot);
    return {
      sheets: d.state.facadeSheets.length,
      skip: d.state.facadeRows[0]?.params?.skip || [],
      indexes: d.state.facadeSheets.map((sheet) => sheet.index),
    };
  }, before.snapshot);
  expect(after.sheets).toBe(before.sheets - 1);
  expect(after.skip).toEqual([0]);
  expect(after.indexes).not.toContain(0);
});
```

- [ ] **Step 6: Build and run the tests**

Run: `npm run build:app`
Then: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade.spec.js`
Expected: new skip tests pass and existing facade tests stay green.

- [ ] **Step 7: Commit**

```bash
git add src/app/91-facade-mode.js tests/helpers/facade-ui.js tests/facade.spec.js
git commit -m "feat: skip removed sheets when building facades"
```

---

### Task 3: Delete Controls, History, and Keyboard Shortcut

**Files:**
- Modify: `src/app/90-facade-rows.js`
- Modify: `src/app/85-ui-events.js`
- Modify: `src/ui/i18n.js`
- Modify: `index.html`
- Modify: `styles/help.css`
- Create: `tests/facade-delete.spec.js`

**Interfaces:**
- Consumes: `sheet.index`, builder `skip` from Task 2; existing `recordHistoryAction`, `undoHistory`, `rebuildFacadeRows`, `toast`.
- Produces:
  - `deleteFacadeSheet(sheet) -> void`
  - `deleteFacadeRow(rowIndex, { label, message } = {}) -> void`
  - `#btnFacadeSave` remains unchanged; deletion is local until the project is saved.

- [ ] **Step 1: Write the failing deletion tests**

Create `tests/facade-delete.spec.js` importing `test, expect` and `placeGableFacadeRow, placeGableRoofRow` from `tests/helpers/facade-ui.js`.

Add a helper:

```js
async function expandFirstRow(page) {
  await page.locator('.facade-elements-group-head').first().click();
  await expect(page.locator('.facade-sheet-row').first()).toBeVisible();
}
```

Tests:

1. **Deletes one wall sheet and keeps neighbors in place.**
   - Place a wall facade row; expand it.
   - Record `{ count, indexes, positions }` from `__holzDebug.state.facadeSheets`.
   - Click the trash button of the second visible sheet row.
   - Expect count - 1; `state.facadeRows[0].params.skip` contains the deleted index; the deleted index is absent from `state.facadeSheets`.
   - Compare positions of remaining sheets by index with the before snapshot; they must be unchanged.
2. **Undo restores a deleted wall sheet.**
   - After the deletion from test 1, click `#toastAction` (the undo action) or press Ctrl+Z.
   - Expect the original count, no `skip`, and the same sheet indexes.
3. **Deletes a whole wall row and hides the panel.**
   - Place a row, click `.facade-group-delete` in the first group head.
   - Expect `state.facadeRows.length === 0`, `state.facadeSheets.length === 0`, `#facadeElementsPanel` not `.open`, and `#btnFacadePanelChip` not `.visible`.
   - Press Ctrl+Z or click the toast action; expect the row and sheet count restored.
4. **Deleting the last visible sheet removes the row.**
   - Place a wall row, expand, and delete visible sheets one by one until none remain.
   - Expect rows 0 and panel closed. Do not undo all deletions in this test.
5. **Delete key removes the selected sheet outside inputs.**
   - Place a row, expand, click the first sheet item to select it, press `Delete`.
   - Expect the selected sheet gone and `skip` contains its index.
   - Open the elements panel with `#btnElements`, focus the visible `#elementsSearch` input, press Delete, and confirm no additional sheet is deleted.
6. **Delete a roof sheet and keep the roof gap.**
   - Place a roof row with `placeGableRoofRow`, expand it, delete the second sheet, and assert `skip` and the reduced count.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade-delete.spec.js`
Expected: FAIL because the panel has no delete buttons.

- [ ] **Step 3: Add the trash icon and i18n strings**

- Add an `#i-trash` symbol to `index.html` next to the other sprite symbols.
- Add ru/de/en keys:
  `facadeDeleteRow`, `facadeDeleteSheet`, `facadeRowDeleted`, `facadeSheetDeleted`, `historyFacadeDeleteRow`, `historyFacadeDeleteSheet`.

- [ ] **Step 4: Implement the deletion functions in `src/app/90-facade-rows.js`**

Add:

```js
function facadeSheetIndex(row, sheet) {
  if (Number.isInteger(sheet?.index)) return sheet.index;
  const effective = Number(row?.params?.effectiveWidth) || 1;
  return Math.round((Number(sheet?.leftOffset) || 0) / effective);
}

function removeRowExpansion(rowIndex) {
  const next = new Set();
  for (const index of state.facadeExpandedRows) {
    if (index === rowIndex) continue;
    next.add(index > rowIndex ? index - 1 : index);
  }
  state.facadeExpandedRows = next;
}

function deleteFacadeRow(rowIndex, {
  label = t('historyFacadeDeleteRow'),
  message = t('facadeRowDeleted'),
} = {}) {
  const row = state.facadeRows[rowIndex];
  if (!row) return;
  recordHistoryAction(label, () => {
    if (state.facadeColorOpen) setFacadeColorOpen(false);
    removeRowExpansion(rowIndex);
    const paramsList = state.facadeRows
      .filter((_, index) => index !== rowIndex)
      .map((item) => item.params);
    const panelScroll = dom.facadeGroups.scrollTop;
    rebuildFacadeRows(paramsList, { openPanel: true });
    requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
  });
  toast(message, 'info', 6500, { label: t('undo'), onClick: undoHistory });
}

function deleteFacadeSheet(sheet) {
  if (!sheet) return;
  const rowIndex = state.facadeRows.findIndex((row) => row === sheet.row);
  if (rowIndex < 0) return;
  const row = state.facadeRows[rowIndex];
  const index = facadeSheetIndex(row, sheet);
  if (!Number.isInteger(index) || index < 0) return;

  const remaining = state.facadeSheets.filter(
    (item) => item.row === row && item !== sheet,
  ).length;
  if (!remaining) {
    deleteFacadeRow(rowIndex, {
      label: t('historyFacadeDeleteSheet'),
      message: t('facadeRowDeleted'),
    });
    return;
  }

  const skip = new Set(Array.isArray(row.params.skip) ? row.params.skip : []);
  skip.add(index);
  recordHistoryAction(t('historyFacadeDeleteSheet'), () => {
    const paramsList = state.facadeRows.map((item, itemIndex) => (
      itemIndex === rowIndex
        ? { ...item.params, skip: [...skip].sort((a, b) => a - b) }
        : item.params
    ));
    const panelScroll = dom.facadeGroups.scrollTop;
    rebuildFacadeRows(paramsList, { openPanel: true });
    requestAnimationFrame(() => { dom.facadeGroups.scrollTop = panelScroll; });
  });
  toast(t('facadeSheetDeleted'), 'info', 6500, { label: t('undo'), onClick: undoHistory });
}
```

- [ ] **Step 5: Add the row and sheet trash buttons in `renderFacadeSheetPanel`**

- Add a small helper `facadeTrashIcon()` returning an SVG with `<use href="#i-trash">`.
- In the row head, append a button:
  `facade-group-delete`, `type="button"`, aria-label `t('facadeDeleteRow') + ': ' + name.textContent`, click stops propagation and calls `deleteFacadeRow(rowIndex)`, keydown stops propagation.
- Change the row-head keydown toggle to `if (event.target !== head) return;`.
- Wrap each sheet item in `div.facade-sheet-row` containing the existing sheet button and a new `facade-sheet-delete` button. The delete button uses `t('facadeDeleteSheet') + ': ' + sheet.name`, stops propagation, and calls `deleteFacadeSheet(sheet)`.
- Keep the sheet button click selecting the sheet.

- [ ] **Step 6: Add CSS for the buttons**

In `styles/help.css`:

- `.facade-sheet-row` flex row with a 2px gap and centered items.
- `.facade-sheet-row .facade-sheet-item` grows to fill the row.
- `.facade-group-delete`, `.facade-sheet-delete`: compact transparent icon buttons, dim color, red hover background/text, `cursor:pointer`.
- Keep the row head name flexible; the count and trash button stay `flex:none`.

- [ ] **Step 7: Add the Delete/Backspace shortcut**

In `src/app/85-ui-events.js`, after the editable-target check and before the letter shortcuts:

```js
if ((event.key === 'Delete' || event.key === 'Backspace')
  && state.facadeSelected
  && !state.facadeOpen
  && dom.facadeOffsetOverlay.hidden) {
  event.preventDefault();
  deleteFacadeSheet(state.facadeSelected);
  return;
}
```

The earlier guards already return for library, help, color, walk and editable controls. Do not handle Delete when a modifier is held.

- [ ] **Step 8: Build and run the tests**

Run: `npm run build:app`
Then: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade-delete.spec.js`
Expected: all deletion tests pass.

- [ ] **Step 9: Run the surrounding suites**

Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs" tests/facade.spec.js tests/facade-project.spec.js tests/import.spec.js`
Then: `npm test` and `npm run lint`.
Expected: green; lint has 0 errors.

- [ ] **Step 10: Commit**

```bash
git add src/app/90-facade-rows.js src/app/85-ui-events.js src/ui/i18n.js index.html styles/help.css tests/facade-delete.spec.js tests/helpers/facade-ui.js
git commit -m "feat: delete facade rows and sheets with undo"
```

---

### Task 4: Final Verification, Build, and Deployment

**Files:**
- Modify: `src/main.js` (generated)
- Modify: `index.html` (generated version query)
- Modify: `.superpowers/sdd/admin-token-storage/progress.md`

**Interfaces:**
- Consumes: all previous tasks.
- Produces: deployed and verified deletion feature.

- [ ] **Step 1: Build the app bundle**

Run: `npm run build:app`
Expected: a new version hash.

- [ ] **Step 2: Run the full checks**

Run: `npm test`
Run: `npm run lint`
Run: `npx playwright test --config ".superpowers/sdd/library-import/playwright.edge.config.mjs"`
Expected: all unit tests pass, lint 0 errors, all Playwright tests pass (the existing password-dependent skips may remain).

- [ ] **Step 3: Commit generated files and docs**

```bash
git add index.html src/main.js docs/superpowers/specs/2026-12-08-facade-delete-design.md docs/superpowers/plans/2026-12-08-facade-delete.md
git commit -m "chore: build the facade deletion bundle"
```

- [ ] **Step 4: Push both repositories**

Push `HEAD:main` to `btpikprojects/holzviewer` using the same temporary token helper as the previous deployments, and to `LorenzoDrake/holzviewer-source` using the cached credential. Never print or persist the token.

Verify both remotes with `git ls-remote`.

- [ ] **Step 5: Wait for Pages and run the live deletion check**

- Poll `gh api repos/btpikprojects/holzviewer/pages/builds/latest` until `built` for the new SHA.
- Open the live `?debug` page, load the gable fixture locally, place a wall row, expand the row, delete a sheet, assert the count decreases, click the toast undo, assert the count restores.
- Delete the whole row, assert the panel closes, undo, assert the row restores.
- Assert no page errors and the live `src/main.js?v=` matches the new build.

- [ ] **Step 6: Update the ledger and stop the dev server**

Append the delete feature, test counts, commit SHAs, Pages status, and live-check result to `.superpowers/sdd/admin-token-storage/progress.md`. Stop any dev server on port 8123.

---

## Self-Review Notes

- Spec coverage: payload `skip` -> Task 1; builders/clipping/indices -> Task 2; row/sheet UI, toast undo, keyboard, history -> Task 3; verification/deploy/live check -> Task 4.
- Review Focus tests: proxy/tall rows are rebuilt in Task 3's delete tests; last-sheet row removal -> Task 3 test 4; undo/expanded/selection -> Task 3 tests 2 and 3; keyboard guard -> Task 3 test 5; saved gap restore -> Task 2 tests.
- Interface names are consistent: `skip`, `sheet.index`, `deleteFacadeSheet`, `deleteFacadeRow`, `facadeSheetIndex`, `removeRowExpansion`.
- No catalog or encryption format changes.
