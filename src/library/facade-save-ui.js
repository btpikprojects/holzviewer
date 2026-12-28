import { state } from '../core/state.js';
import { dom } from '../core/dom.js';
import { t } from '../ui/i18n.js';
import { toast } from '../ui/toast.js';
import { ensureImportToken } from './import/import-ui.js';
import { createGitHubImportClient } from './import/github-api.js';
import { createPlaceholderThumbnail } from './import/import-thumbnail.js';
import { saveFacadeProject } from './save-facade-project.js';

let app = null;
let getKey = () => null;
let onSaved = () => {};
let busy = false;
let baseProjectId = null;
let editingProjectId = null;
let eventsBound = false;

export function initFacadeSave({
  app: appInstance,
  getKey: keyProvider,
  onSaved: savedHandler,
}) {
  app = appInstance;
  getKey = typeof keyProvider === 'function' ? keyProvider : () => null;
  onSaved = typeof savedHandler === 'function' ? savedHandler : () => {};
  if (eventsBound) return;
  eventsBound = true;

  dom.btnFacadeSave.addEventListener('click', openFacadeSaveDialog);
  dom.facadeSaveForm.addEventListener('submit', handleSubmit);
  dom.btnFacadeSaveCancel.addEventListener('click', closeFacadeSaveDialog);
  dom.facadeSaveOverlay.addEventListener('click', (event) => {
    if (event.target === dom.facadeSaveOverlay) closeFacadeSaveDialog();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || dom.facadeSaveOverlay.hidden) return;
    event.preventDefault();
    closeFacadeSaveDialog();
  });
}

export function openFacadeSaveDialog() {
  if (state.viewOnly || busy) return;
  if (!state.hasModel) {
    toast(t('facadeNoModel'), 'warn', 3200);
    return;
  }
  if (!state.facadeRows.length) {
    toast(t('facadeSaveEmpty'), 'warn', 3600);
    return;
  }

  const project = state.libraryProject;
  if (!project) {
    toast(t('facadeSaveLocalOnly'), 'warn', 5600);
    return;
  }
  if (!getKey()) {
    toast(t('facadeSaveLocked'), 'warn', 4600);
    return;
  }

  const updating = Boolean(project.baseProjectId);
  const baseId = project.baseProjectId || project.id;
  const base = state.libraryProjects.find((entry) => entry.id === baseId);
  const baseName = base?.name || project.name;

  baseProjectId = baseId;
  editingProjectId = updating ? project.id : null;

  dom.facadeSaveTitle.textContent = t(
    updating ? 'facadeSaveUpdateTitle' : 'facadeSaveCreateTitle',
  );
  dom.facadeSaveSubtitle.textContent = t('facadeSaveSubtitle', { base: baseName });
  dom.facadeSaveName.value = updating
    ? project.name
    : t('facadeSaveDefaultName', { name: baseName });
  dom.btnFacadeSaveSubmit.textContent = t(
    updating ? 'facadeSaveUpdateAction' : 'facadeSaveCreateAction',
  );
  dom.facadeSaveError.textContent = '';
  dom.facadeSaveError.hidden = true;
  setBusy(false);

  dom.facadeSaveOverlay.hidden = false;
  dom.facadeSaveOverlay.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => {
    dom.facadeSaveName.focus({ preventScroll: true });
    dom.facadeSaveName.select();
  });
}

export function closeFacadeSaveDialog() {
  if (busy) return;
  dom.facadeSaveOverlay.hidden = true;
  dom.facadeSaveOverlay.setAttribute('aria-hidden', 'true');
  dom.facadeSaveError.textContent = '';
  dom.facadeSaveError.hidden = true;
}

async function handleSubmit(event) {
  event.preventDefault();
  if (state.viewOnly || busy) return;

  const name = dom.facadeSaveName.value.trim();
  let facade = null;
  try {
    facade = app.createFacadeSnapshot();
  } catch (error) {
    showError(t('facadeSaveFailed', { message: error?.message || 'Unknown error' }));
    return;
  }
  if (!facade) {
    showError(t('facadeSaveEmpty'));
    return;
  }

  const key = getKey();
  if (!key) {
    showError(t('facadeSaveLocked'));
    return;
  }

  setBusy(true);
  let saved = false;

  try {
    let thumbnailBlob = null;
    try {
      thumbnailBlob = await app.captureFacadeThumbnail({ projectName: name });
    } catch (error) {
      console.warn('Could not capture the facade thumbnail', error);
      thumbnailBlob = await createPlaceholderThumbnail(name || 'Facade');
    }

    const token = await ensureImportToken();
    const api = createGitHubImportClient({ token });
    const result = await saveFacadeProject({
      projectId: editingProjectId,
      baseProjectId,
      name,
      facade,
      key,
      api,
      thumbnailBlob,
    });

    saved = true;
    try {
      onSaved({ result, thumbnailBlob });
    } catch (error) {
      console.warn('Could not update the local library view', error);
    }
    showSavedToast(result);
  } catch (error) {
    showError(t('facadeSaveFailed', { message: error?.message || 'Unknown error' }));
  } finally {
    setBusy(false);
  }

  if (saved) closeFacadeSaveDialog();
}

function showSavedToast(result) {
  toast(
    t(result?.created ? 'facadeSaveCreated' : 'facadeSaveUpdated'),
    'ok',
    4200,
  );
}

function showError(message) {
  dom.facadeSaveError.textContent = message;
  dom.facadeSaveError.hidden = !message;
}

function setBusy(value) {
  busy = Boolean(value);
  dom.facadeSaveName.disabled = busy;
  dom.btnFacadeSaveSubmit.disabled = busy;
  dom.btnFacadeSaveCancel.disabled = busy;
  if (busy) dom.facadeSaveError.hidden = true;
}
