import { state } from '../core/state.js';
import { dom } from '../core/dom.js';
import { language, t } from '../ui/i18n.js';
import { toast } from '../ui/toast.js';
import { KEYS, idbDelete, idbGet, idbPut } from '../security/idb.js';
import { exportRawKey, importDecryptKey, verifyKey } from '../security/crypto.js';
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
  buildViewLink,
  copyText,
  encodeViewToken,
  requestedProjectId,
  requestedViewLink,
  syncProjectUrl,
} from '../core/share-link.js';
import {
  isTrashEntryExpired,
  purgeExpiredTrash,
  purgeTrashedProject,
  restoreLibraryProject,
  trashDaysLeft,
  trashEntries,
  trashLibraryProject,
} from './project-trash.js';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const IMPORT_BUTTON_ID = 'btnImportProject';
const freshThumbs = new Map();
const decryptedThumbCache = new Map();
let pendingProjectId = null;
let pendingViewLink = null;
let libraryTrashView = false;
let libraryActionBusy = false;
let pendingConfirm = null;
let trashPurgeRunning = false;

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
  if (button) button.hidden = !state.libraryUnlocked || state.viewOnly;
  updateLibraryTrashButton();
}

function setViewOnly(active) {
  state.viewOnly = active === true;
  document.body.classList.toggle('view-only', state.viewOnly);
  if (!state.viewOnly) state.viewLinkToken = null;
}

/**
 * Returns the view-only token for the current library key. In a view-only tab
 * the token from the URL fragment is reused; a normal unlocked tab exports the
 * key once and caches it for the rest of the session.
 */
async function currentViewLinkToken() {
  if (state.viewLinkToken) return state.viewLinkToken;
  const key = state.libraryKey;
  if (!key) return null;
  try {
    const token = encodeViewToken(await exportRawKey(key));
    state.viewLinkToken = token;
    return token;
  } catch (error) {
    console.warn('Could not export the library key for a view link', error);
    return null;
  }
}

async function copyProjectViewLink(projectId) {
  const id = typeof projectId === 'string' ? projectId.trim() : '';
  if (!id) return false;
  const token = await currentViewLinkToken();
  if (!token) {
    toast(t('viewLinkUnavailable'), 'warn', 5200);
    return false;
  }
  const url = buildViewLink(location.href, id, token);
  const ok = await copyText(url);
  toast(
    ok ? t('viewLinkCopied') : t('libraryLinkCopyFailed'),
    ok ? 'ok' : 'warn',
    3000,
  );
  return ok;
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
  closeLibraryConfirm();
  libraryTrashView = false;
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
  dom.librarySubtitle.textContent = state.viewOnly ? t('viewOnlySubtitle') : t('librarySubtitle');
  dom.btnLibraryLock.hidden = !state.libraryUnlocked || state.viewOnly;
  if (!dom.libraryGrid.childElementCount) renderLibrary(state.libraryProjects);
  updateLibraryTrashButton();
}

function updateLibraryTrashButton() {
  if (!dom.btnLibraryTrash) return;
  const unlocked = state.libraryUnlocked === true && state.viewOnly !== true;
  const count = trashEntries(state.libraryCatalog).length;
  dom.btnLibraryTrash.hidden = !unlocked;
  dom.btnLibraryTrash.textContent = count > 0
    ? `${t('libraryTrash')} · ${count}`
    : t('libraryTrash');
  const active = unlocked && libraryTrashView;
  dom.btnLibraryTrash.classList.toggle('active', active);
  dom.btnLibraryTrash.setAttribute('aria-pressed', String(active));
  dom.btnLibraryTrash.title = t('libraryTrash');
}

function fillProjectThumb(image, project) {
  const fresh = freshThumbs.get(project.id);
  if (fresh) {
    const url = URL.createObjectURL(fresh);
    state.libraryThumbUrls.push(url);
    image.src = url;
  } else if (typeof project.thumbnail === 'string') {
    image.src = project.thumbnail;
  } else if (project.thumbnail?.path && state.libraryKey) {
    const cacheKey = `${project.id}|${project.thumbnail.path}|${project.thumbnail.iv || ''}`;
    const cached = decryptedThumbCache.get(cacheKey);
    if (cached) {
      const url = URL.createObjectURL(cached);
      state.libraryThumbUrls.push(url);
      image.src = url;
      return;
    }
    decryptThumbnail(state.libraryKey, project).then((blob) => {
      decryptedThumbCache.set(cacheKey, blob);
      if (!image.isConnected) return;
      const url = URL.createObjectURL(blob);
      state.libraryThumbUrls.push(url);
      image.src = url;
    }).catch(() => { image.style.display = 'none'; });
  } else {
    image.style.display = 'none';
  }
}

function createProjectThumb(project, { withStatus = false } = {}) {
  const thumb = document.createElement('span');
  thumb.className = 'project-thumb';

  const image = document.createElement('img');
  image.alt = project.name;
  image.loading = 'lazy';
  image.draggable = false;
  image.addEventListener('error', () => { image.style.display = 'none'; });
  fillProjectThumb(image, project);

  const badge = document.createElement('span');
  badge.className = project.baseProjectId ? 'project-badge facade' : 'project-badge';
  badge.textContent = project.baseProjectId ? t('facadeBadge') : '3D';

  thumb.append(image, badge);
  if (withStatus) {
    const status = document.createElement('span');
    status.className = 'project-status';
    const spinner = document.createElement('span');
    spinner.className = 'project-spinner';
    const statusLabel = document.createElement('span');
    statusLabel.textContent = t('libraryLoading');
    status.append(spinner, statusLabel);
    thumb.append(status);
  }
  return thumb;
}

function projectDateLabel(timestamp) {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return '—';
  const locale = language === 'de' ? 'de-DE' : (language === 'en' ? 'en-GB' : 'ru-RU');
  return date.toLocaleDateString(locale);
}

function trashMetaText(entry) {
  const deletedAt = Number(entry.deletedAt);
  if (!Number.isFinite(deletedAt)) return '';
  const deleted = t('libraryTrashDeletedAt', { date: projectDateLabel(deletedAt) });
  const days = trashDaysLeft(entry);
  const left = days > 0 ? t('libraryTrashDaysLeft', { days }) : t('libraryTrashExpired');
  return `${deleted} · ${left}`;
}

function createTrashCard(entry, activeIds) {
  const card = document.createElement('div');
  card.className = 'trash-card';
  card.dataset.project = entry.id || entry.name;

  const thumb = createProjectThumb(entry);

  const name = document.createElement('span');
  name.className = 'trash-name';
  name.textContent = entry.name;
  name.title = entry.name;

  const meta = document.createElement('p');
  meta.className = 'trash-meta';
  meta.textContent = trashMetaText(entry);

  const actions = document.createElement('div');
  actions.className = 'trash-actions';

  const restore = document.createElement('button');
  restore.type = 'button';
  restore.className = 'trash-btn trash-restore';
  restore.textContent = t('libraryTrashRestore');
  const baseMissing = Boolean(entry.baseProjectId && !activeIds.has(entry.baseProjectId));
  restore.disabled = baseMissing || isTrashEntryExpired(entry);
  if (baseMissing) restore.title = t('libraryTrashRestoreBaseFirst');
  restore.addEventListener('click', () => { void restoreTrashedProject(entry); });

  const purge = document.createElement('button');
  purge.type = 'button';
  purge.className = 'trash-btn trash-purge';
  purge.textContent = t('libraryTrashPurge');
  purge.addEventListener('click', () => confirmPurgeProject(entry));

  actions.append(restore, purge);
  card.append(thumb, name, meta, actions);
  return card;
}

function renderLibrary(projects) {
  revokeThumbnails();
  dom.libraryGrid.replaceChildren();
  const trashView = libraryTrashView === true;
  const list = trashView
    ? trashEntries(state.libraryCatalog)
    : (Array.isArray(projects) ? projects : []);
  dom.libraryGrid.classList.toggle('trash-view', trashView);
  dom.libraryEmpty.hidden = list.length > 0;
  dom.libraryEmptyTitle.textContent = trashView ? t('libraryTrashEmptyTitle') : t('libraryEmptyTitle');
  dom.libraryEmptyText.textContent = trashView ? t('libraryTrashEmptyText') : t('libraryEmptyText');

  const libraryWindow = dom.libraryOverlay.querySelector('.library-window');
  if (libraryWindow) {
    libraryWindow.style.maxWidth = Math.min(1120, Math.max(560, 260 + list.length * 290)) + 'px';
  }

  if (trashView) {
    const activeIds = new Set((state.libraryProjects || []).map((entry) => entry.id));
    for (const entry of list) {
      dom.libraryGrid.append(createTrashCard(entry, activeIds));
    }
    updateLibraryTrashButton();
    return;
  }

  const readOnly = state.viewOnly === true;
  for (const project of list) {
    const card = document.createElement('div');
    card.className = 'project-card';
    card.dataset.project = project.id || project.name;
    card.title = project.name;
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-label', project.name);

    const thumb = createProjectThumb(project, { withStatus: true });

    const nameRow = document.createElement('span');
    nameRow.className = 'project-name';
    const name = document.createElement('span');
    name.className = 'project-name-text';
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

    if (readOnly) {
      nameRow.append(name, arrow);
    } else {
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

      const viewLink = document.createElement('button');
      viewLink.type = 'button';
      viewLink.className = 'project-view-link';
      viewLink.title = t('viewLinkCopy');
      viewLink.setAttribute('aria-label', `${t('viewLinkCopy')}: ${project.name}`);
      viewLink.append(eyeIcon());
      viewLink.addEventListener('click', (event) => {
        event.stopPropagation();
        void copyProjectViewLink(project.id || project.name);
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

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'project-delete';
      remove.title = t('libraryDeleteProject');
      remove.setAttribute('aria-label', `${t('libraryDeleteProject')}: ${project.name}`);
      remove.append(trashIcon());
      remove.addEventListener('click', (event) => {
        event.stopPropagation();
        confirmTrashProject(project);
      });

      nameRow.append(name, link, viewLink, rename, remove, arrow);
    }

    card.append(thumb, nameRow);
    card.addEventListener('click', (event) => {
      if (event.target.closest('.project-link, .project-view-link, .project-rename, .project-rename-input, .project-delete')) return;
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
  updateLibraryTrashButton();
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

function eyeIcon() {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NAMESPACE, 'use');
  use.setAttribute('href', '#i-eye');
  svg.append(use);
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

function trashIcon() {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of [
    'M3 6h18',
    'M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2',
    'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
    'M10 11v6M14 11v6',
  ]) {
    const path = document.createElementNS(SVG_NAMESPACE, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

function applyCatalogChange(result) {
  if (!result?.catalog) return;
  state.libraryCatalog = result.catalog;
  state.libraryProjects = Array.isArray(result.catalog.projects) ? result.catalog.projects : [];
  if (result.manifest) state.libraryManifest = result.manifest;
}

function libraryActionError(error) {
  if (error?.code === 'BASE_NOT_FOUND') return t('libraryTrashRestoreBaseFirst');
  if (error?.code === 'PROJECT_NOT_FOUND' || error?.code === 'TRASH_NOT_FOUND') {
    return t('libraryProjectMissing');
  }
  if (error?.code === 'KEY_MISMATCH') return t('libraryActionLocked');
  return error?.message || t('libraryActionFailed');
}

function updateLibraryBusyUi(busy, labelKey = '') {
  if (dom.libraryOverlay) dom.libraryOverlay.classList.toggle('library-busy', busy);
  if (!dom.libraryBusy) return;
  dom.libraryBusy.hidden = !busy;
  dom.libraryBusyText.textContent = busy ? t(labelKey) : '';
}

function restoreLibraryState(previous) {
  state.libraryCatalog = previous.catalog;
  state.libraryProjects = previous.projects;
  state.libraryManifest = previous.manifest;
}

function optimisticTrashCatalog(catalog, projectId) {
  const projects = Array.isArray(catalog?.projects) ? catalog.projects : [];
  const project = projects.find((entry) => entry.id === projectId);
  if (!project) return null;
  const ids = new Set([project.id]);
  if (!project.baseProjectId) {
    for (const entry of projects) {
      if (entry.baseProjectId === project.id) ids.add(entry.id);
    }
  }
  const moved = projects
    .filter((entry) => ids.has(entry.id))
    .map((entry) => ({ ...entry, deletedAt: Date.now() }));
  const trash = trashEntries(catalog);
  return {
    ...catalog,
    projects: projects.filter((entry) => !ids.has(entry.id)),
    trash: [...trash.filter((entry) => !ids.has(entry.id)), ...moved],
  };
}

function optimisticRestoreCatalog(catalog, projectId) {
  const trash = trashEntries(catalog);
  const entry = trash.find((item) => item.id === projectId);
  if (!entry) return null;
  const projects = Array.isArray(catalog?.projects) ? catalog.projects : [];
  if (entry.baseProjectId && !projects.some((item) => item.id === entry.baseProjectId)) return null;
  const { deletedAt, ...restored } = entry;
  return {
    ...catalog,
    projects: [...projects, restored],
    trash: trash.filter((item) => item.id !== projectId),
  };
}

function optimisticPurgeCatalog(catalog, projectId) {
  const trash = trashEntries(catalog);
  const entry = trash.find((item) => item.id === projectId);
  if (!entry) return null;
  const ids = new Set([entry.id]);
  if (!entry.baseProjectId) {
    for (const item of trash) {
      if (item.baseProjectId === entry.id) ids.add(item.id);
    }
  }
  return { ...catalog, trash: trash.filter((item) => !ids.has(item.id)) };
}

/**
 * Runs a library mutation with an immediate optimistic UI update and a visible
 * busy indicator while the GitHub commit is in flight. The previous state is
 * restored if the commit fails.
 */
async function runLibraryAction(action, { optimistic = null, busyKey = 'libraryActionBusyTrash' } = {}) {
  if (state.viewOnly || libraryActionBusy) return false;
  if (!state.libraryKey) {
    toast(t('libraryActionLocked'), 'warn', 4000);
    return false;
  }
  const previous = {
    catalog: state.libraryCatalog,
    projects: state.libraryProjects,
    manifest: state.libraryManifest,
  };
  libraryActionBusy = true;
  updateLibraryBusyUi(true, busyKey);

  let optimisticApplied = false;
  if (typeof optimistic === 'function' && state.libraryCatalog) {
    try {
      const nextCatalog = optimistic(state.libraryCatalog);
      if (nextCatalog) {
        state.libraryCatalog = nextCatalog;
        state.libraryProjects = Array.isArray(nextCatalog.projects) ? nextCatalog.projects : [];
        optimisticApplied = true;
        renderLibrary(state.libraryProjects);
      }
    } catch (error) {
      console.warn('Could not apply the optimistic library change', error);
      optimisticApplied = false;
    }
  }

  try {
    const token = await ensureImportToken();
    const api = createGitHubImportClient({ token });
    const result = await action(api);
    if (!result) {
      if (optimisticApplied) {
        restoreLibraryState(previous);
        renderLibrary(state.libraryProjects);
      }
      return false;
    }
    applyCatalogChange(result);
    renderLibrary(state.libraryProjects);
    return result;
  } catch (error) {
    console.warn('Library action failed', error);
    if (optimisticApplied) {
      restoreLibraryState(previous);
      renderLibrary(state.libraryProjects);
    }
    toast(libraryActionError(error), 'warn', 6000);
    return false;
  } finally {
    libraryActionBusy = false;
    updateLibraryBusyUi(false);
  }
}

function preloadImportToken() {
  if (state.viewOnly || !state.libraryUnlocked || !state.libraryKey) return;
  void ensureImportToken().catch(() => {});
}

function closeLibraryConfirm() {
  pendingConfirm = null;
  if (!dom.libraryConfirmOverlay) return;
  dom.libraryConfirmOverlay.hidden = true;
  dom.libraryConfirmOverlay.setAttribute('aria-hidden', 'true');
  if (dom.libraryConfirmOk) dom.libraryConfirmOk.disabled = false;
  if (dom.libraryConfirmCancel) dom.libraryConfirmCancel.disabled = false;
}

function openLibraryConfirm({ title, text, okLabel, onConfirm }) {
  pendingConfirm = onConfirm;
  dom.libraryConfirmTitle.textContent = title;
  dom.libraryConfirmText.textContent = text;
  dom.libraryConfirmOk.textContent = okLabel;
  dom.libraryConfirmOk.disabled = false;
  dom.libraryConfirmCancel.disabled = false;
  dom.libraryConfirmOverlay.hidden = false;
  dom.libraryConfirmOverlay.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => dom.libraryConfirmCancel.focus({ preventScroll: true }));
}

function confirmTrashProject(project) {
  if (state.viewOnly) return;
  const activeFacades = (state.libraryProjects || [])
    .filter((entry) => entry.baseProjectId === project.id);
  const text = activeFacades.length
    ? t('libraryDeleteConfirmTextWithFacades', { name: project.name, count: activeFacades.length })
    : t('libraryDeleteConfirmText', { name: project.name });
  openLibraryConfirm({
    title: t('libraryDeleteConfirmTitle'),
    text,
    okLabel: t('libraryDeleteConfirmAction'),
    onConfirm: async () => {
      const result = await runLibraryAction((api) => trashLibraryProject({
        projectId: project.id,
        key: state.libraryKey,
        api,
      }), {
        optimistic: (catalog) => optimisticTrashCatalog(catalog, project.id),
        busyKey: 'libraryActionBusyTrash',
      });
      if (!result) return;
      if (result.trashedIds?.includes(state.libraryProject?.id)) {
        state.libraryProject = null;
        app?.updateFileHeading?.();
      }
      toast(t('libraryTrashMoved', { name: project.name }), 'ok', 4200);
    },
  });
}

async function restoreTrashedProject(entry) {
  if (state.viewOnly) return;
  const result = await runLibraryAction((api) => restoreLibraryProject({
    projectId: entry.id,
    key: state.libraryKey,
    api,
  }), {
    optimistic: (catalog) => optimisticRestoreCatalog(catalog, entry.id),
    busyKey: 'libraryActionBusyRestore',
  });
  if (!result) return;
  toast(t('libraryTrashRestored', { name: entry.name }), 'ok', 4200);
}

function confirmPurgeProject(entry) {
  if (state.viewOnly) return;
  openLibraryConfirm({
    title: t('libraryPurgeConfirmTitle'),
    text: t('libraryPurgeConfirmText', { name: entry.name }),
    okLabel: t('libraryPurgeConfirmAction'),
    onConfirm: async () => {
      const result = await runLibraryAction((api) => purgeTrashedProject({
        projectId: entry.id,
        key: state.libraryKey,
        api,
      }), {
        optimistic: (catalog) => optimisticPurgeCatalog(catalog, entry.id),
        busyKey: 'libraryActionBusyPurge',
      });
      if (!result) return;
      if (result.removedIds?.includes(state.libraryProject?.id)) {
        state.libraryProject = null;
        app?.updateFileHeading?.();
      }
      for (const id of result.removedIds || []) {
        freshThumbs.delete(id);
        for (const cacheKey of [...decryptedThumbCache.keys()]) {
          if (cacheKey.startsWith(`${id}|`)) decryptedThumbCache.delete(cacheKey);
        }
      }
      toast(t('libraryTrashPurged', { name: entry.name }), 'ok', 4200);
    },
  });
}

function scheduleTrashExpiryPurge() {
  if (state.viewOnly || trashPurgeRunning || !state.libraryUnlocked || !state.libraryKey) return;
  const expired = trashEntries(state.libraryCatalog).some((entry) => isTrashEntryExpired(entry));
  if (!expired) return;
  trashPurgeRunning = true;
  void (async () => {
    try {
      const token = await ensureImportToken();
      const api = createGitHubImportClient({ token });
      const result = await purgeExpiredTrash({ key: state.libraryKey, api });
      if (!result) return;
      applyCatalogChange(result);
      renderLibrary(state.libraryProjects);
      if (result.commitSha && result.removedIds?.length) {
        toast(t('libraryTrashAutoPurged', { count: result.removedIds.length }), 'info', 4200);
      }
    } catch (error) {
      console.warn('Could not purge expired trash', error);
    } finally {
      trashPurgeRunning = false;
    }
  })();
}

function applyLibraryLanguage() {
  if (!dom.btnLibraryTrash) return;
  updateLibraryTrashButton();
  dom.libraryConfirmCancel.textContent = t('libraryConfirmCancel');
  dom.librarySubtitle.textContent = state.viewOnly
    ? t('viewOnlySubtitle')
    : (state.libraryUnlocked ? t('librarySubtitle') : t('libraryLockedSubtitle'));
  if (pendingConfirm) closeLibraryConfirm();
  if (state.libraryUnlocked) {
    renderLibrary(state.libraryProjects);
  } else {
    dom.libraryEmptyTitle.textContent = t('libraryEmptyTitle');
    dom.libraryEmptyText.textContent = t('libraryEmptyText');
  }
}

window.addEventListener('holz-language-changed', applyLibraryLanguage);

function beginRename(card, project) {
  if (state.viewOnly || card.querySelector('.project-rename-input')) return;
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
  if (state.viewOnly) return;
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
  if (state.viewOnly || state.libraryUnlocking || !password) return;

  setLibraryBusy(true);
  setLibraryLockError('');

  try {
    const result = await unlockCatalog(state.libraryManifest, password);
    setViewOnly(false);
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

    libraryTrashView = false;
    dom.libraryPassword.value = '';
    showLibraryContent();
    if (isEncryptedCatalog(state.libraryManifest)) pruneCache(state.libraryProjects);
    if (pendingProjectId) await openPendingProject();
    preloadImportToken();
    scheduleTrashExpiryPurge();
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
    const trashed = trashEntries(state.libraryCatalog).find((entry) => (
      entry.id === id || (!entry.id && entry.name === id)
    ));
    toast(
      trashed ? t('libraryProjectInTrash') : t('libraryProjectMissing'),
      'warn',
      6000,
    );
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
  scheduleTrashExpiryPurge();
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

  if (state.libraryUnlocked) {
    showLibraryContent();
    preloadImportToken();
    scheduleTrashExpiryPurge();
  } else {
    showLibraryLock();
  }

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
    closeLibraryConfirm();
    if (dom.libraryOverlay.contains(document.activeElement)) {
      if (state.viewOnly) document.activeElement?.blur?.();
      else dom.btnLibrary.focus({ preventScroll: true });
    }
  }
}

async function lockLibrary() {
  if (state.viewOnly || state.libraryLoading) return;
  state.libraryKey = null;
  state.libraryCatalog = null;
  state.libraryProjects = [];
  state.libraryUnlocked = false;
  state.viewLinkToken = null;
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
    copyViewLink: copyProjectViewLink,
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
  pendingViewLink = requestedViewLink();

  dom.btnLibrary.addEventListener('click', openLibrary);
  dom.btnLibraryClose.addEventListener('click', () => setLibraryOpen(false));
  dom.libraryOverlay.addEventListener('click', (event) => {
    if (event.target === dom.libraryOverlay) setLibraryOpen(false);
  });
  dom.libraryUnlockForm.addEventListener('submit', (event) => {
    event.preventDefault();
    unlockLibrary(dom.libraryPassword.value, dom.libraryRemember.checked);
  });
  dom.btnLibraryTrash.addEventListener('click', () => {
    if (!state.libraryUnlocked || state.viewOnly) return;
    libraryTrashView = !libraryTrashView;
    renderLibrary(state.libraryProjects);
  });
  dom.libraryConfirmCancel.addEventListener('click', closeLibraryConfirm);
  dom.libraryConfirmOverlay.addEventListener('click', (event) => {
    if (event.target === dom.libraryConfirmOverlay) closeLibraryConfirm();
  });
  dom.libraryConfirmOk.addEventListener('click', async () => {
    const action = pendingConfirm;
    if (!action) return;
    closeLibraryConfirm();
    await action();
  });
  dom.btnLibraryLock.addEventListener('click', lockLibrary);
  dom.libraryRemember.addEventListener('change', async () => {
    if (state.viewOnly) return;
    try {
      if (dom.libraryRemember.checked && state.libraryKey) await idbPut(KEYS, 'libraryKey', state.libraryKey);
      if (!dom.libraryRemember.checked) await idbDelete(KEYS, 'libraryKey');
    } catch (error) {
      console.warn('Could not update the remembered library key', error);
    }
  });

  bootstrap().catch((error) => {
    console.warn('Library is unavailable', error);
    if (state.viewOnly) {
      state.libraryKey = null;
      state.libraryCatalog = null;
      state.libraryUnlocked = false;
      state.viewLinkToken = null;
      setViewOnly(false);
    }
    showLibraryLock();
    setLibraryLockError(t('libraryError'));
    if (!state.hasModel) setLibraryOpen(true);
    else finishBootProgress(t('bootReady'));
  });
}

function clearInvalidViewHash() {
  try {
    const url = new URL(location.href);
    if (!url.hash) return;
    history.replaceState(history.state, '', `${url.pathname}${url.search}`);
  } catch {
    // History may be unavailable in embedded contexts.
  }
}

/**
 * Verifies the key embedded in a view-only link against the manifest and loads
 * the catalog with decrypt-only permissions. Returns the error text when the
 * link is malformed or does not match the current library key.
 */
async function tryViewOnlyUnlock(link) {
  if (!link?.bytes) return t('viewLinkInvalid');
  let key = null;
  if (state.libraryManifest.encryption) {
    try {
      key = await importDecryptKey(link.bytes);
      if (!(await verifyKey(key, state.libraryManifest.encryption))) {
        return t('viewLinkInvalid');
      }
    } catch {
      return t('viewLinkInvalid');
    }
  }
  state.libraryKey = key;
  state.libraryUnlocked = true;
  state.viewLinkToken = link.token;
  setViewOnly(true);
  if (isEncryptedCatalog(state.libraryManifest)) {
    try {
      const catalog = await decryptCatalogWithKey(state.libraryManifest, key);
      state.libraryCatalog = catalog;
      state.libraryProjects = Array.isArray(catalog.projects) ? catalog.projects : [];
    } catch (error) {
      console.warn('Could not decrypt the view-only library catalog', error);
      state.libraryKey = null;
      state.libraryCatalog = null;
      state.libraryUnlocked = false;
      state.viewLinkToken = null;
      setViewOnly(false);
      state.libraryProjects = Array.isArray(state.libraryManifest.projects)
        ? state.libraryManifest.projects
        : [];
      return t('viewLinkInvalid');
    }
  }
  return null;
}

async function bootstrap() {
  setBootProgress(72, t('bootLoadingProjects'));
  state.libraryManifest = await fetchManifest();
  setBootProgress(88, t('bootPreparingProjects'));
  state.libraryProjects = Array.isArray(state.libraryManifest.projects)
    ? state.libraryManifest.projects
    : [];

  let viewLinkError = null;
  if (pendingViewLink) {
    viewLinkError = await tryViewOnlyUnlock(pendingViewLink);
    pendingViewLink = null;
    if (state.viewOnly) {
      libraryTrashView = false;
      if (pendingProjectId) {
        const opened = await openPendingProject();
        if (opened) return;
      }
      showLibraryContent();
      if (!state.hasModel) setLibraryOpen(true);
      else finishBootProgress(t('bootReady'));
      return;
    }
    clearInvalidViewHash();
  }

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
        // Keys remembered by older versions are not extractable and therefore
        // cannot produce view-only links; ask for the password once again.
        if (remembered.extractable === true
          && await verifyKey(remembered, state.libraryManifest.encryption)) {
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
    libraryTrashView = false;
    if (isEncryptedCatalog(state.libraryManifest)) pruneCache(state.libraryProjects);
    if (pendingProjectId) {
      const opened = await openPendingProject();
      if (opened) {
        preloadImportToken();
        scheduleTrashExpiryPurge();
        return;
      }
    }
    showLibraryContent();
    preloadImportToken();
    scheduleTrashExpiryPurge();
  } else {
    showLibraryLock();
    if (viewLinkError) setLibraryLockError(viewLinkError);
  }

  if (!state.hasModel) setLibraryOpen(true);
  else finishBootProgress(t('bootReady'));
}
