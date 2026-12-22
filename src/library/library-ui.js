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
import { finishBootProgress, setBootProgress } from '../core/boot-progress.js';
import { loadProjectFiles } from './project-loader.js';
import {
  closeImportDialog,
  ensureImportToken,
  initLibraryImport,
  openImportDialog,
} from './import/import-ui.js';
import { createGitHubImportClient } from './import/github-api.js';
import { renameLibraryProject } from './rename-project.js';
import { initFacadeSave } from './facade-save-ui.js';
import {
  buildProjectLink,
  copyText,
  requestedProjectId,
  syncProjectUrl,
} from '../core/share-link.js';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const IMPORT_BUTTON_ID = 'btnImportProject';
const freshThumbs = new Map();
let pendingProjectId = null;

function setLibraryLockError(message) {
  dom.libraryLockError.textContent = message;
  dom.libraryLockError.hidden = !message;
}

function setLibraryBusy(busy) {
  state.libraryUnlocking = busy;
  dom.libraryUnlockButton.disabled = busy;
}

/**
 * The import button is shown to every unlocked library user, because publishing
 * needs the unlocked library key.
 */
export function syncImportButton() {
  const button = document.getElementById(IMPORT_BUTTON_ID);
  if (!button) return;
  button.hidden = !state.libraryUnlocked;
}

function createImportButton() {
  if (document.getElementById(IMPORT_BUTTON_ID)) return;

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
    const card = document.createElement('div');
    card.className = 'project-card';
    card.dataset.project = project.id || project.name;
    card.title = project.name;
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-label', project.name);

    const thumb = document.createElement('span');
    thumb.className = 'project-thumb';

    const image = document.createElement('img');
    image.alt = project.name;
    image.loading = 'lazy';
    image.draggable = false;
    image.addEventListener('error', () => { image.style.display = 'none'; });

    const fresh = freshThumbs.get(project.id);
    if (fresh) {
      const url = URL.createObjectURL(fresh);
      state.libraryThumbUrls.push(url);
      image.src = url;
    } else if (typeof project.thumbnail === 'string') {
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
    badge.className = project.baseProjectId ? 'project-badge facade' : 'project-badge';
    badge.textContent = project.baseProjectId ? t('facadeBadge') : '3D';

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
    name.className = 'project-name-text';
    name.textContent = project.name;

    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'project-link';
    link.title = t('libraryCopyLink');
    link.setAttribute('aria-label', `${t('libraryCopyLink')}: ${project.name}`);
    link.append(linkIcon());
    link.addEventListener('click', async (event) => {
      event.stopPropagation();
      const url = buildProjectLink(location.href, project.id || project.name);
      const ok = await copyText(url);
      toast(
        ok ? t('libraryLinkCopied') : t('libraryLinkCopyFailed'),
        ok ? 'ok' : 'warn',
        3000,
      );
    });

    const rename = document.createElement('button');
    rename.type = 'button';
    rename.className = 'project-rename';
    rename.title = 'Rename project';
    rename.setAttribute('aria-label', `Rename ${project.name}`);
    rename.append(pencilIcon());
    rename.addEventListener('click', (event) => {
      event.stopPropagation();
      beginRename(card, project);
    });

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
    nameRow.append(name, link, rename, arrow);

    card.append(thumb, nameRow);
    card.addEventListener('click', (event) => {
      if (event.target.closest('.project-link, .project-rename, .project-rename-input')) return;
      loadLibraryProject(card, project);
    });
    card.addEventListener('keydown', (event) => {
      if (event.target !== card) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      loadLibraryProject(card, project);
    });
    dom.libraryGrid.append(card);
  }
}

function pencilIcon() {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NAMESPACE, 'path');
  path.setAttribute('d', 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z');
  svg.append(path);
  return svg;
}

function linkIcon() {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const first = document.createElementNS(SVG_NAMESPACE, 'path');
  first.setAttribute('d', 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71');
  const second = document.createElementNS(SVG_NAMESPACE, 'path');
  second.setAttribute('d', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71');
  svg.append(first, second);
  return svg;
}

function beginRename(card, project) {
  if (card.querySelector('.project-rename-input')) return;
  const nameRow = card.querySelector('.project-name');
  if (!nameRow) return;

  const input = document.createElement('input');
  input.className = 'project-rename-input';
  input.value = project.name;
  input.maxLength = 80;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-label', 'New project name');
  nameRow.replaceChildren(input);
  input.focus();
  input.select();
  input.addEventListener('click', (event) => event.stopPropagation());

  let done = false;
  input.addEventListener('blur', () => {
    if (done || input.dataset.busy) return;
    done = true;
    renderLibrary(state.libraryProjects);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      done = true;
      renderLibrary(state.libraryProjects);
      return;
    }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    input.dataset.busy = '1';
    done = true;
    void commitRename(project, input.value, input);
  });
}

async function commitRename(project, value, input) {
  const name = String(value || '').trim();
  input.disabled = true;
  if (!name || name === project.name) {
    renderLibrary(state.libraryProjects);
    return;
  }

  const key = state.libraryKey;
  if (!key) {
    renderLibrary(state.libraryProjects);
    toast('Unlock the library before renaming a project.', 'warn', 5000);
    return;
  }

  try {
    const token = await ensureImportToken();
    const api = createGitHubImportClient({ token });
    const result = await renameLibraryProject({
      projectId: project.id,
      name,
      key,
      api,
    });

    state.libraryCatalog = result.catalog;
    state.libraryProjects = Array.isArray(result.catalog.projects) ? result.catalog.projects : [];
    if (state.libraryProject?.id === project.id) {
      state.libraryProject = state.libraryProjects.find((entry) => entry.id === project.id)
        || { ...state.libraryProject, name };
      app?.updateFileHeading?.();
    }
    renderLibrary(state.libraryProjects);
    toast(
      'Project renamed. GitHub Pages will show the new name after the rebuild.',
      'ok',
      5200,
    );
  } catch (error) {
    console.warn('Project rename failed', error);
    renderLibrary(state.libraryProjects);
    toast(error?.message || 'The project could not be renamed.', 'warn', 6000);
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
    if (pendingProjectId) await openPendingProject();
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

function findProjectCard(project) {
  const key = project?.id || project?.name;
  if (!key) return null;
  return Array.from(dom.libraryGrid.querySelectorAll('.project-card'))
    .find((element) => element.dataset.project === key) || null;
}

async function loadLibraryProject(card, project) {
  if (state.libraryLoading) return false;
  if (!state.libraryUnlocked) {
    showLibraryLock();
    return false;
  }

  state.libraryLoading = true;
  card?.classList.add('loading');
  card?.setAttribute('aria-busy', 'true');

  const statusLabel = card?.querySelector('.project-status span:last-child')
    || document.createElement('span');

  try {
    const baseProject = project.baseProjectId
      ? state.libraryProjects.find((entry) => entry.id === project.baseProjectId)
      : project;

    if (!baseProject) {
      toast(t('libraryBaseMissing'), 'warn', 6000);
      return false;
    }
    if (
      !Array.isArray(baseProject.files)
      || !baseProject.files.length
      || baseProject.baseProjectId
    ) {
      toast(t('libraryBaseInvalid'), 'warn', 6000);
      return false;
    }

    const files = await loadProjectFiles(state.libraryKey, baseProject, card, statusLabel);
    setLibraryOpen(false);
    finishBootProgress(t('bootReady'));
    const loaded = await app.loadFiles(files, {
      libraryProject: project,
      facade: project.facade || null,
    });
    return loaded === true;
  } catch (error) {
    console.error('Project load failed', error);
    toast(t('libraryError'), 'warn', 5000);
    return false;
  } finally {
    state.libraryLoading = false;
    card?.classList.remove('loading');
    card?.removeAttribute('aria-busy');
  }
}

/**
 * Opens the project requested by `?project=<id>` after the library becomes
 * available (remembered key or a successful password unlock).
 */
async function openPendingProject() {
  const id = pendingProjectId;
  pendingProjectId = null;
  if (!id) return false;
  const project = state.libraryProjects.find((entry) => (
    entry.id === id || (!entry.id && entry.name === id)
  ));
  if (!project) {
    syncProjectUrl(null);
    toast(t('libraryProjectMissing'), 'warn', 6000);
    return false;
  }
  setBootProgress(94, t('libraryLoading'), t('bootTitle'));
  return loadLibraryProject(findProjectCard(project), project);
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
    finishBootProgress(t('bootReady'));
    app.exitFacadeMode?.();
    app.sidewalk?.exitSidewalkMode?.();
    app.sidewalk?.clearSidewalkSelection?.();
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
  initFacadeSave({
    app,
    getKey: () => state.libraryKey,
    onSaved: ({ result, thumbnailBlob }) => {
      state.libraryCatalog = result.catalog;
      state.libraryProjects = result.catalog.projects;
      state.libraryProject = result.project;
      freshThumbs.set(result.project.id, thumbnailBlob);
      app.updateFileHeading?.();
      renderLibrary(state.libraryProjects);
    },
  });
  createImportButton();
  syncImportButton();
  pendingProjectId = requestedProjectId();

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
    else finishBootProgress(t('bootReady'));
  });
}

async function bootstrap() {
  setBootProgress(72, t('bootLoadingProjects'));
  state.libraryManifest = await fetchManifest();
  setBootProgress(88, t('bootPreparingProjects'));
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
    if (pendingProjectId) {
      const opened = await openPendingProject();
      if (opened) return;
    }
    showLibraryContent();
  } else {
    showLibraryLock();
  }

  if (!state.hasModel) setLibraryOpen(true);
  else finishBootProgress(t('bootReady'));
}
