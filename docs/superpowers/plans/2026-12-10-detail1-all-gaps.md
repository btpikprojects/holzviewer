# Detail 1 All Gaps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Detail 1 mode that fills every opening between the outer vertical Blendes with one stretched piece each.

**Architecture:** A new `detail1-run` library card selects `detailMode: "span-all"`. The new `createFacadeDetailRunRow` finds the vertical Blendes between the two picked boards and calls the existing span-row construction per adjacent pair. Each created row is a normal `detail1-span` row, so the existing duplicate guard, snapshot and restore keep working.

**Tech Stack:** Vanilla JS, three.js, Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-10-detail1-all-gaps-design.md`

## Global Constraints

- Do not change the geometry of the existing single-span mode.
- New rows use `elementId: "detail1-span"` and `kind: "blende"` with `detail: true`.
- Edits go to `src/app/*.js`; run `npm run build:app` to regenerate `src/main.js`.

---

### Task 1: Failing e2e test

**Files:**
- Modify: `tests/facade.spec.js`

- [x] Add `Detail 1 fills every gap between the outer vertical Blendes`, using `tests/fixtures/detail/three-boards.obj`.
- [x] Click the two outer boards' centers, expect two rows with gap lengths, duplicate guard keeps two.
- [x] Run `playwright test tests/facade.spec.js -g "fills every gap"`; it fails because the card does not exist.

### Task 2: New card and mode flags

**Files:**
- Modify: `library/elements/elements.json`
- Modify: `src/core/state.js`
- Modify: `src/ui/i18n.js`
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/app/90-facade-rows.js`

- [x] Add the `detail1-run` element entry with `detailMode: "span-all"`.
- [x] Add `state.facadeDetailRunMode`.
- [x] Set/reset the flag in `enterFacadeMode`, `exitFacadeMode`, `selectFacadeElement`, and the cursor/HUD branches.
- [x] Add RU/DE/EN hint and toast strings.

### Task 3: Fill all gaps

**Files:**
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/app/99-render-loop.js`

- [x] Implement `facadeDetailRunBoards(startBox, endBox, frontNormal, widthAxis)` returning sorted adjacent-board pairs.
- [x] Implement `createFacadeDetailRunRow(startHit, endHit)` using `facadeDetailHorizontalBlende` and `facadeDetailRowParams` per gap, skipping duplicates.
- [x] Add the `facadeDetailRunMode` click branch and debug export.

### Task 4: Verify and commit

- [x] `npm run build:app`
- [x] `playwright test tests/facade.spec.js -g "Detail 1"` — all Detail 1 tests pass.
- [x] `npm test` and `npm run lint`.
- [x] Commit `feat: fill every gap between vertical Blendes with Detail 1`.

### Task 5: Stretch each opening and survive a missing horizontal Blende

**Files:**
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/app/90-facade-rows.js`
- Modify: `src/library/facade-payload.js`
- Add: `tests/fixtures/detail/wide-gap.obj`
- Add: `tests/fixtures/detail/no-horizontal.obj`
- Add: `tests/fixtures/detail/low-horizontal.obj`
- Modify: `tests/facade.spec.js`
- Modify: `tests/unit/facade-payload.test.mjs`

- [x] A wide-gap test proves one stretched Detail 1 spans the opening.
- [x] A no-horizontal test proves the piece falls back to the board top.
- [x] A low-horizontal test proves 120 mm boards are recognized.
- [x] `stretch` is kept in the facade payload.
- [x] Verify the real `Obertraubling.obj`: 16 openings, one stretched piece each.

### Task 6: Auto placement and grouped detail panel

**Files:**
- Modify: `src/app/90-facade-rows.js`
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/app/99-render-loop.js`
- Modify: `src/library/facade-payload.js`
- Modify: `src/ui/i18n.js`
- Modify: `styles/facade.css`
- Modify: `tests/facade.spec.js`

- [x] Add an `Авто` button to each Detail 1 library card.
- [x] Auto finds board-like Blendes, groups them into rows, places a frame on
      every board and a stretched span in every opening; one history entry.
- [x] Panel merges all Detail 1 rows into one type group and length groups
      labelled `Detail 1`, length, count; no per-row names.
- [x] Raise the facade row limit to 500 for auto-placed details.
- [x] E2E covers auto frames + spans + grouped panel + no duplicates.

### Task 7: Wandtrapezblech auto placement and detail selection

**Files:**
- Modify: `src/app/90-facade-rows.js`
- Modify: `src/app/91-facade-mode.js`
- Modify: `src/app/99-render-loop.js`
- Modify: `src/ui/i18n.js`
- Modify: `tests/facade.spec.js`

- [x] Selecting a Detail 1 in 3D expands its detail type and length group in
      the facade panel and scrolls to the selected row.
- [x] Add an `Авто` button to the Wandtrapezblech card.
- [x] Auto finds camera-facing wall spans, merges them by plane and places a
      full-height row on each; duplicate guard prevents repeats.
- [x] E2E covers one wall fixture and a repeated auto pass.
- [x] Verify the real `Obertraubling.obj`: 39 wall rows from 420 wall targets.
