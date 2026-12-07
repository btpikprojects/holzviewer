import { state } from '../core/state.js';
import { dom } from '../core/dom.js';
import { t } from '../ui/i18n.js';
import { toast } from '../ui/toast.js';
import { KEYS, idbDelete, idbGet, idbPut } from '../security/idb.js';
import { verifyKey } from '../security/crypto.js';
import {
  decryptCatalogWithKey,
  decryptThumbnail,
  fetchManifest,
  isEncryptedCatalog,
  unlockCatalog,
} from './catalog.js';
import { pruneCache } from './cache.js';
import { loadProjectFiles } from './project-loader.js';
import {
  closeImportDialog,
  initLibraryImport,
  isLibraryAdminMode,
  openImportDialog,
} from './import/import-ui.js';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const IMPORT_BUTTON_ID = 'btnImportProject';

function setLibraryLockError(message) {
  dom.libraryLockError.textContent = message;
  dom.libraryLockError.hidden = !message;
}

function setLibraryBusy(busy) {
  state.libraryUnlocking = busy;
  dom.libraryUnlockButton.disabled = busy;
}

/**
 * The admin import button only exists in `?admin=1` mode and is only shown while
 * the library is unlocked, because publishing needs the unlocked library key.
 */
export function syncImportButton() {
  const button = document.getElementById(IMPORT_BUTTON_ID);
  if (!button) return;
  button.hidden = !(isLibraryAdminMode() && state.libraryUnlocked);
}

function createImportButton() {
  if (!isLibraryAdminMode() || document.getElementById(IMPORT_BUTTON_ID)) return;

  const actions = dom.libraryOverlay.querySelector('.library-head-actions');
  if (!actions) return;

  const button = document.createElement('button');
  button.id = IMPORT_BUTTON_ID;
  button.type = 'button';
  button.className = 'library-lock-action import-action';
  button.textContent = 'Import';
  button.hidden = true;
  button.addEventListener('click', openImportDialog);
  actions.prepend(button);
}

function revokeThumbnails() {
  for (const url of state.libraryThumbUrls) URL.revokeObjectURL(url);
  state.libraryThumbUrls = [];
}

function showLibraryLock() {
  revokeThumbnails();
  closeImportDialog();
  syncImportButton();
  dom.libraryGrid.replaceChildren();
  dom.libraryPassword.value = '';
  dom.libraryRemember.checked = false;
  dom.libraryLock.hidden = false;
  dom.libraryGrid.hidden = true;
  dom.libraryEmpty.hidden = true;
  dom.librarySubtitle.textContent = t('libraryLockedSubtitle');
  dom.btnLibraryLock.hidden = true;
  setLibraryLockError('');
  requestAnimationFrame(() => dom.libraryPassword.focus({ preventScroll: true }));
}

function showLibraryContent() {
  syncImportButton();
  dom.libraryLock.hidden = true;
  dom.libraryGrid.hidden = false;
  dom.librarySubtitle.textContent = t('librarySubtitle');
  dom.btnLibraryLock.hidden = false;
  if (!dom.libraryGrid.childElementCount) renderLibrary(state.libraryProjects);
}

function renderLibrary(projects) {
  revokeThumbnails();
  dom.libraryGrid.replaceChildren();
  dom.libraryEmpty.hidden = projects.length > 0;

  const libraryWindow = dom.libraryOverlay.querySelector('.library-window');
  if (libraryWindow) {
    libraryWindow.style.maxWidth = Math.min(1120, Math.max(560, 260 + projects.length * 290)) + 'px';
  }

  for (const project of projects) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'project-card';
    card.dataset.project = project.id || project.name;
    card.title = project.name;
    card.setAttribute('aria-label', project.name);

    const thumb = document.createElement('span');
    thumb.className = 'project-thumb';

    const image = document.createElement('img');
    image.alt = project.name;
    image.loading = 'lazy';
    image.draggable = false;
    image.addEventListener('error', () => { image.style.display = 'none'; });

    if (typeof project.thumbnail === 'string') {
      image.src = project.thumbnail;
    } else if (project.thumbnail?.path && state.libraryKey) {
      decryptThumbnail(state.libraryKey, project).then((blob) => {
        if (!image.isConnected) return;
        const url = URL.createObjectURL(blob);
        state.libraryThumbUrls.push(url);
        image.src = url;
      }).catch(() => { image.style.display = 'none'; });
    } else {
      image.style.display = 'none';
    }

    const badge = document.createElement('span');
    badge.className = 'project-badge';
    badge.textContent = '3D';

    const status = document.createElement('span');
    status.className = 'project-status';
    const spinner = document.createElement('span');
    spinner.className = 'project-spinner';
    const statusLabel = document.createElement('span');
    statusLabel.textContent = t('libraryLoading');
    status.append(spinner, statusLabel);

    thumb.append(image, badge, status);

    const nameRow = document.createElement('span');
    nameRow.className = 'project-name';
    const name = document.createElement('span');
    name.textContent = project.name;
    const arrow = document.createElementNS(SVG_NAMESPACE, 'svg');
    arrow.setAttribute('viewBox', '0 0 24 24');
    arrow.setAttribute('fill', 'none');
    arrow.setAttribute('stroke', 'currentColor');
    arrow.setAttribute('stroke-width', '1.7');
    arrow.setAttribute('stroke-linecap', 'round');
    arrow.setAttribute('stroke-linejoin', 'round');
    arrow.setAttribute('aria-hidden', 'true');
    const arrowPath = document.createElementNS(SVG_NAMESPACE, 'path');
    arrowPath.setAttribute('d', 'M7 17 17 7M8 7h9v9');
    arrow.append(arrowPath);
    nameRow.append(name, arrow);

    card.append(thumb, nameRow);
    card.addEventListener('click', () => loadLibraryProject(card, project));
    dom.libraryGrid.append(card);
  }
}

async function unlockLibrary(password, remember) {
  if (state.libraryUnlocking || !password) return;

  setLibraryBusy(true);
  setLibraryLockError('');

  try {
    const result = await unlockCatalog(state.libraryManifest, password);
    state.libraryKey = result.key;
    state.libraryCatalog = result.catalog;
    state.libraryProjects = result.projects;
    state.libraryUnlocked = true;

    try {
      if (remember) await idbPut(KEYS, 'libraryKey', result.key);
      else await idbDelete(KEYS, 'libraryKey');
    } catch (error) {
      console.warn('Could not persist the library key', error);
    }

    dom.libraryPassword.value = '';
    showLibraryContent();
    if (isEncryptedCatalog(state.libraryManifest)) pruneCache(state.libraryProjects);
  } catch (error) {
    console.warn('Library unlock failed', error);
    if (error?.message === 'Wrong password') {
      setLibraryLockError(t('libraryWrongPassword'));
      dom.libraryPassword.select();
    } else {
      setLibraryLockError(t('libraryError'));
      toast(t('libraryError'), 'warn', 5000);
    }
  } finally {
    setLibraryBusy(false);
  }
}

async function loadLibraryProject(card, project) {
  if (state.libraryLoading) return;
  if (!state.libraryUnlocked) {
    showLibraryLock();
    return;
  }

  state.libraryLoading = true;
  card.classList.add('loading');
  card.setAttribute('aria-busy', 'true');

  const statusLabel = card.querySelector('.project-status span:last-child');

  try {
    const files = await loadProjectFiles(state.libraryKey, project, card, statusLabel);
    setLibraryOpen(false);
    await app.loadFiles(files);
  } catch (error) {
    console.error('Project load failed', error);
    toast(t('libraryError'), 'warn', 5000);
  } finally {
    state.libraryLoading = false;
    card.classList.remove('loading');
    card.removeAttribute('aria-busy');
  }
}

/**
 * Re-reads the public library after an import. The server copy is authoritative:
 * the catalog is fetched and decrypted with the in-memory key so the card only
 * appears once GitHub Pages actually serves the new blobs. A key that no longer
 * matches locks the library instead of rendering a catalog it cannot open.
 */
export async function refreshLibraryFromServer() {
  const manifest = await fetchManifest();
  let catalog = null;
  let projects = Array.isArray(manifest.projects) ? manifest.projects : [];

  if (manifest.encryption) {
    if (!state.libraryKey) throw new Error('The library key is not available.');

    if (!(await verifyKey(state.libraryKey, manifest.encryption))) {
      await lockLibrary();
      throw new Error('The unlocked key no longer matches the library.');
    }

    if (isEncryptedCatalog(manifest)) {
      catalog = await decryptCatalogWithKey(manifest, state.libraryKey);
      projects = Array.isArray(catalog.projects) ? catalog.projects : [];
    }
  }

  state.libraryManifest = manifest;
  state.libraryCatalog = catalog;
  state.libraryProjects = projects;

  renderLibrary(projects);
  showLibraryContent();
  return projects;
}

async function openLibrary() {
  if (state.walkMode || state.libraryLoading) return;

  try {
    if (!state.libraryManifest) {
      state.libraryManifest = await fetchManifest();
      state.libraryProjects = Array.isArray(state.libraryManifest.projects)
        ? state.libraryManifest.projects
        : [];
    }
  } catch (error) {
    console.error('Library load failed', error);
    toast(t('libraryError'), 'warn', 5000);
    return;
  }

  if (state.libraryUnlocked) showLibraryContent();
  else showLibraryLock();

  app.ruler?.exitRulerMode?.();
  setLibraryOpen(true);
}

function setLibraryOpen(open) {
  if (state.libraryOpen === open) return;
  state.libraryOpen = open;

  document.body.classList.toggle('library-open', open);
  dom.libraryOverlay.setAttribute('aria-hidden', String(!open));

  if (open) {
    app.exitFacadeMode?.();
    app.setFacadeOpen?.(false);
    app.setLangMenuOpen?.(false);
    requestAnimationFrame(() => {
      if (state.libraryUnlocked) dom.btnLibraryClose.focus({ preventScroll: true });
      else dom.libraryPassword.focus({ preventScroll: true });
    });
  } else {
    closeImportDialog();
    if (dom.libraryOverlay.contains(document.activeElement)) {
      dom.btnLibrary.focus({ preventScroll: true });
    }
  }
}

async function lockLibrary() {
  if (state.libraryLoading) return;
  state.libraryKey = null;
  state.libraryCatalog = null;
  state.libraryProjects = [];
  state.libraryUnlocked = false;
  dom.libraryPassword.value = '';
  dom.libraryRemember.checked = false;
  dom.libraryGrid.replaceChildren();
  showLibraryLock();
  try {
    await idbDelete(KEYS, 'libraryKey');
  } catch (error) {
    console.warn('Could not remove the remembered library key', error);
    toast(t('libraryError'), 'warn', 4000);
  }
}

let app;

export function initLibrary(instance) {
  app = instance;
  app.library = {
    openLibrary,
    setLibraryOpen,
    renderLibrary,
    showLibraryLock,
    showLibraryContent,
    unlockLibrary,
    lockLibrary,
    fetchManifest,
    refreshLibraryFromServer,
    syncImportButton,
  };

  initLibraryImport({
    getKey: () => state.libraryKey,
    getManifest: () => state.libraryManifest,
    onImported: () => refreshLibraryFromServer(),
  });
  createImportButton();
  syncImportButton();

  dom.btnLibrary.addEventListener('click', openLibrary);
  dom.btnLibraryClose.addEventListener('click', () => setLibraryOpen(false));
  dom.libraryOverlay.addEventListener('click', (event) => {
    if (event.target === dom.libraryOverlay) setLibraryOpen(false);
  });
  dom.libraryUnlockForm.addEventListener('submit', (event) => {
    event.preventDefault();
    unlockLibrary(dom.libraryPassword.value, dom.libraryRemember.checked);
  });
  dom.btnLibraryLock.addEventListener('click', lockLibrary);
  dom.libraryRemember.addEventListener('change', async () => {
    try {
      if (dom.libraryRemember.checked && state.libraryKey) await idbPut(KEYS, 'libraryKey', state.libraryKey);
      if (!dom.libraryRemember.checked) await idbDelete(KEYS, 'libraryKey');
    } catch (error) {
      console.warn('Could not update the remembered library key', error);
    }
  });

  bootstrap().catch((error) => {
    console.warn('Library is unavailable', error);
    showLibraryLock();
    setLibraryLockError(t('libraryError'));
    if (!state.hasModel) setLibraryOpen(true);
  });
}

async function bootstrap() {
  state.libraryManifest = await fetchManifest();
  state.libraryProjects = Array.isArray(state.libraryManifest.projects)
    ? state.libraryManifest.projects
    : [];

  if (!state.libraryManifest.encryption) {
    state.libraryUnlocked = true;
  }

  if (state.libraryManifest.encryption) {
    let remembered = null;
    try {
      remembered = await idbGet(KEYS, 'libraryKey');
    } catch {
      remembered = null;
    }

    if (remembered) {
      try {
        if (await verifyKey(remembered, state.libraryManifest.encryption)) {
          if (isEncryptedCatalog(state.libraryManifest)) {
            const catalog = await decryptCatalogWithKey(state.libraryManifest, remembered);
            state.libraryCatalog = catalog;
            state.libraryProjects = Array.isArray(catalog.projects) ? catalog.projects : [];
          }
          state.libraryKey = remembered;
          state.libraryUnlocked = true;
        } else {
          await idbDelete(KEYS, 'libraryKey');
        }
      } catch {
        try { await idbDelete(KEYS, 'libraryKey'); } catch {}
      }
    }
  }

  if (state.libraryUnlocked) {
    if (isEncryptedCatalog(state.libraryManifest)) pruneCache(state.libraryProjects);
    showLibraryContent();
  } else {
    showLibraryLock();
  }

  if (!state.hasModel) setLibraryOpen(true);
}
