import {
  analyzeImportFiles,
  collectTextureReferences,
  missingTextureNames,
} from './import-files.js';
import { createGitHubImportClient } from './github-api.js';
import { createProjectThumbnail } from './import-thumbnail.js';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const TEXT_SCAN_LIMIT = 64 * 1024 * 1024;
const NAME_PREVIEW_DELAY = 350;

let options = {};
let initialized = false;
let elements = null;
let token = '';
let files = [];
let analysis = null;
let textureWarnings = [];
let textureRun = 0;
let previewRun = 0;
let previewUrl = null;
let previewFailed = false;
let thumbnailBlob = null;
let nameTouched = false;
let nameTimer = null;

/**
 * The import UI is only reachable with `?admin=1` in the URL. It is a hidden
 * convenience for the maintainer, never a security boundary: publishing still
 * needs a GitHub token with write access and the unlocked library key.
 */
export function isLibraryAdminMode() {
  try {
    return new URLSearchParams(globalThis.location?.search ?? '').get('admin') === '1';
  } catch {
    return false;
  }
}

export function initLibraryImport(nextOptions = {}) {
  options = { ...options, ...nextOptions };
  if (initialized) return;
  initialized = true;
  globalThis.addEventListener?.('pagehide', clearToken);
  globalThis.addEventListener?.('beforeunload', clearToken);
}

export function openImportDialog() {
  if (!isLibraryAdminMode()) return;
  ensureDialog();
  if (!elements.root.hidden) return;

  resetImportState();
  elements.root.hidden = false;
  elements.root.classList.add('open');
  elements.root.setAttribute('aria-hidden', 'false');
  elements.token.focus({ preventScroll: true });
}

export function closeImportDialog() {
  clearToken();
  resetImportState();
  if (!elements) return;
  elements.root.hidden = true;
  elements.root.classList.remove('open');
  elements.root.setAttribute('aria-hidden', 'true');
}

/* ---------- state ---------- */

function resetImportState() {
  files = [];
  analysis = null;
  textureWarnings = [];
  textureRun += 1;
  previewRun += 1;
  thumbnailBlob = null;
  previewFailed = false;
  nameTouched = false;
  if (nameTimer) {
    clearTimeout(nameTimer);
    nameTimer = null;
  }
  revokePreview();

  if (!elements) return;
  elements.name.value = '';
  elements.confirm.checked = false;
  elements.folder.value = '';
  elements.files.value = '';
  setStatus('');
  render();
}

function clearToken() {
  token = '';
  if (!elements) return;
  elements.token.value = '';
  setTokenStatus('', '');
  elements.tokenCheck.disabled = false;
}

function revokePreview() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
}

function projectName() {
  return elements ? elements.name.value.trim() : '';
}

function canStart() {
  if (!elements || !analysis || !analysis.canImport) return false;
  if (analysis.errors.length) return false;
  if (!projectName()) return false;
  if (analysis.requiresConfirmation && !elements.confirm.checked) return false;
  return true;
}

/* ---------- file selection ---------- */

function setFiles(list) {
  files = Array.from(list || []);
  analysis = analyzeImportFiles(files);
  textureWarnings = [];
  if (!nameTouched) elements.name.value = defaultProjectName();
  render();
  void refreshTextures();
  void refreshPreview();
}

function defaultProjectName() {
  const relative = String(files[0]?.webkitRelativePath || '');
  const folder = relative.includes('/') ? relative.split('/')[0] : '';
  if (folder) return folder;
  const model = analysis?.mainModel?.name || '';
  return model.replace(/\.[^.]+$/, '');
}

function selectMainModel(name) {
  analysis = analyzeImportFiles(files, { mainModelName: name });
  render();
  void refreshTextures();
  void refreshPreview();
}

async function pickFolder() {
  const picker = globalThis.showDirectoryPicker;
  if (typeof picker === 'function') {
    try {
      setFiles(await readDirectory(await picker.call(globalThis)));
      return;
    } catch (error) {
      if (error?.name === 'AbortError') return;
    }
  }
  elements.folder.value = '';
  elements.folder.click();
}

async function readDirectory(handle, prefix = '') {
  const collected = [];
  for await (const entry of handle.values()) {
    if (entry.kind === 'file') {
      const file = await entry.getFile();
      defineRelativePath(file, `${prefix}${entry.name}`);
      collected.push(file);
    } else if (entry.kind === 'directory') {
      collected.push(...await readDirectory(entry, `${prefix}${entry.name}/`));
    }
  }
  return collected;
}

function defineRelativePath(file, value) {
  try {
    Object.defineProperty(file, 'webkitRelativePath', { value, configurable: true });
  } catch {
    // The browser refused the override; the basename is still usable.
  }
}

/* ---------- analysis extras ---------- */

async function refreshTextures() {
  const run = ++textureRun;
  textureWarnings = [];
  const main = analysis?.mainModel;
  if (!main) {
    renderWarnings();
    return;
  }

  const skipped = [];
  const readScanText = async (file) => {
    if ((Number(file.size) || 0) > TEXT_SCAN_LIMIT) {
      skipped.push(
        `TEXTURE_SCAN_SKIPPED: "${file.name}" is too large to scan for texture references.`,
      );
      return '';
    }
    return file.text();
  };

  try {
    const daeText = /\.dae$/i.test(main.name || '') ? await readScanText(main) : '';
    const mtlTexts = [];
    for (const entry of files) {
      if (!/\.mtl$/i.test(entry.name || '')) continue;
      mtlTexts.push(await readScanText(entry));
    }
    const references = collectTextureReferences({ daeText, mtlTexts });
    const missing = missingTextureNames(references, files);
    if (run !== textureRun) return;
    textureWarnings = [
      ...skipped,
      ...missing.map(
        (name) => `MISSING_TEXTURE: "${name}" is referenced by the model but is not selected.`,
      ),
    ];
  } catch {
    if (run !== textureRun) return;
    textureWarnings = ['TEXTURE_SCAN_FAILED: The texture references could not be read.'];
  }
  renderWarnings();
}

async function refreshPreview() {
  const run = ++previewRun;
  revokePreview();
  thumbnailBlob = null;
  previewFailed = false;
  const main = analysis?.mainModel;
  if (!main) {
    renderPreview();
    return;
  }

  renderPreview();
  try {
    const blob = await createProjectThumbnail({
      files,
      mainModel: main,
      projectName: projectName() || defaultProjectName(),
    });
    if (run !== previewRun) return;
    thumbnailBlob = blob;
    previewUrl = URL.createObjectURL(blob);
  } catch {
    if (run !== previewRun) return;
    previewFailed = true;
  }
  renderPreview();
}

/* ---------- token ---------- */

async function checkToken() {
  const value = elements.token.value.trim();
  token = value;
  elements.tokenCheck.disabled = true;
  setTokenStatus('Checking the token…', 'busy');

  try {
    const client = createGitHubImportClient({ token: value });
    const data = await client.verify();
    const permissions = data?.permissions || {};
    const scope = permissions.admin ? 'admin' : permissions.maintain ? 'maintain' : 'push';
    const repository = data?.full_name || `${client.owner}/${client.repo}`;
    setTokenStatus(`Token verified for ${repository} (${scope}).`, 'ok');
  } catch (error) {
    setTokenStatus(error?.message || 'The token could not be verified.', 'error');
  } finally {
    elements.tokenCheck.disabled = false;
  }
}

/* ---------- start ---------- */

/**
 * Publishing is wired in the follow-up task. Until then the prepared request is
 * handed to `onPublish` when the host provides one, and nothing leaves the page.
 */
function startImport() {
  if (!canStart()) return;

  const request = {
    analysis,
    files,
    projectName: projectName(),
    thumbnailBlob,
    token,
    key: options.getKey?.() ?? null,
    manifest: options.getManifest?.() ?? null,
  };

  if (typeof options.onPublish === 'function') {
    options.onPublish(request);
    return;
  }
  setStatus('Publishing is not wired yet.');
}

/* ---------- rendering ---------- */

function render() {
  if (!elements) return;
  renderFiles();
  renderModels();
  renderWarnings();
  renderPreview();
  updateStartState();
}

function renderFiles() {
  const items = files.map((entry) => {
    const item = document.createElement('li');
    item.className = 'import-file';
    item.dataset.file = entry.name;

    const name = document.createElement('span');
    name.className = 'import-file-name';
    name.textContent = entry.webkitRelativePath || entry.name;

    const size = document.createElement('span');
    size.className = 'import-file-size';
    size.textContent = formatBytes(entry.size);

    if (analysis?.mainModel === entry) item.classList.add('main');
    else if (analysis?.skippedModels?.includes(entry)) item.classList.add('skipped');

    item.append(name, size);
    return item;
  });
  elements.fileList.replaceChildren(...items);

  const total = files.reduce((sum, entry) => sum + (Number(entry.size) || 0), 0);
  elements.meta.textContent = files.length
    ? `${files.length} file${files.length === 1 ? '' : 's'} · ${formatBytes(total)}`
    : 'No files selected.';
}

function renderModels() {
  const models = analysis?.models || [];
  const modelOptions = models.map((entry) => {
    const option = document.createElement('option');
    option.value = entry.name;
    option.textContent = entry.name;
    return option;
  });
  elements.model.replaceChildren(...modelOptions);
  elements.model.disabled = models.length === 0;
  if (analysis?.mainModel) elements.model.value = analysis.mainModel.name;
}

function renderWarnings() {
  if (!elements) return;
  const entries = [
    ...(analysis?.errors || []).map((message) => ({ kind: 'error', message })),
    ...(analysis?.warnings || []).map((message) => ({ kind: 'warning', message })),
    ...textureWarnings.map((message) => ({ kind: 'warning', message })),
  ];

  elements.warnings.replaceChildren(...entries.map((entry) => {
    const item = document.createElement('li');
    item.className = `import-message ${entry.kind}`;
    item.textContent = entry.message;
    return item;
  }));
}

function renderPreview() {
  if (!elements) return;
  const { preview, previewNote } = elements;
  if (previewUrl) {
    preview.src = previewUrl;
    preview.hidden = false;
    previewNote.textContent = '';
    return;
  }
  preview.removeAttribute('src');
  preview.hidden = true;
  if (!analysis?.mainModel) previewNote.textContent = 'The preview appears when a model is selected.';
  else if (previewFailed) previewNote.textContent = 'The preview could not be generated.';
  else previewNote.textContent = 'Generating preview…';
}

function updateStartState() {
  const needsConfirmation = Boolean(analysis?.requiresConfirmation);
  elements.confirmRow.hidden = !needsConfirmation;
  if (!needsConfirmation) elements.confirm.checked = false;
  elements.start.disabled = !canStart();
}

function setTokenStatus(message, kind) {
  if (!elements) return;
  elements.tokenStatus.textContent = message;
  elements.tokenStatus.className = `import-token-status${kind ? ` ${kind}` : ''}`;
}

function setStatus(message) {
  if (!elements) return;
  elements.status.textContent = message;
}

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

/* ---------- dialog construction ---------- */

function ensureDialog() {
  if (elements) return;
  const root = document.createElement('section');
  root.id = 'importDialog';
  root.className = 'import-overlay';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-hidden', 'true');
  root.setAttribute('aria-labelledby', 'importTitle');

  const frame = document.createElement('div');
  frame.className = 'import-window';

  frame.append(
    buildHeader(),
    buildBody(),
    buildFooter(),
  );
  root.append(frame);
  document.body.append(root);

  elements = {
    root,
    close: root.querySelector('#btnImportClose'),
    token: root.querySelector('#importToken'),
    tokenCheck: root.querySelector('#importTokenCheck'),
    tokenStatus: root.querySelector('#importTokenStatus'),
    folder: root.querySelector('#importFolder'),
    files: root.querySelector('#importFiles'),
    folderButton: root.querySelector('#btnImportFolder'),
    filesButton: root.querySelector('#btnImportFiles'),
    fileList: root.querySelector('#importFileList'),
    meta: root.querySelector('#importMeta'),
    model: root.querySelector('#importModel'),
    name: root.querySelector('#importName'),
    preview: root.querySelector('#importPreview'),
    previewNote: root.querySelector('#importPreviewNote'),
    warnings: root.querySelector('#importWarnings'),
    confirmRow: root.querySelector('#importConfirmRow'),
    confirm: root.querySelector('#importConfirm'),
    status: root.querySelector('#importStatus'),
    start: root.querySelector('#btnImportStart'),
  };

  bindDialogEvents();
  render();
}

function buildHeader() {
  const head = document.createElement('header');
  head.className = 'library-head';

  const heading = document.createElement('div');
  heading.className = 'library-heading';

  const eyebrow = document.createElement('p');
  eyebrow.className = 'library-eyebrow';
  eyebrow.textContent = 'DAE Studio · Admin';

  const title = document.createElement('h2');
  title.id = 'importTitle';
  title.textContent = 'Import a project';

  const subtitle = document.createElement('p');
  subtitle.className = 'library-subtitle';
  subtitle.textContent = 'The project is encrypted in this browser and committed to the library.';

  heading.append(eyebrow, title, subtitle);

  const close = document.createElement('button');
  close.id = 'btnImportClose';
  close.type = 'button';
  close.className = 'library-close';
  close.setAttribute('aria-label', 'Close the import dialog');
  close.append(closeIcon());

  head.append(heading, close);
  return head;
}

function buildBody() {
  const body = document.createElement('div');
  body.className = 'import-body';

  body.append(
    buildTokenRow(),
    buildPickerRow(),
    buildModelRow(),
    buildNameRow(),
    buildPreviewRow(),
  );
  return body;
}

function buildTokenRow() {
  const row = document.createElement('div');
  row.className = 'import-row';

  const label = document.createElement('label');
  label.className = 'import-label';
  label.htmlFor = 'importToken';
  label.textContent = 'GitHub token';

  const line = document.createElement('div');
  line.className = 'import-line';

  const input = document.createElement('input');
  input.id = 'importToken';
  input.className = 'import-input';
  input.type = 'password';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('autocapitalize', 'off');
  input.setAttribute('autocorrect', 'off');
  input.placeholder = 'github_pat_…';

  const check = document.createElement('button');
  check.id = 'importTokenCheck';
  check.type = 'button';
  check.className = 'import-button';
  check.textContent = 'Check token';

  const status = document.createElement('p');
  status.id = 'importTokenStatus';
  status.className = 'import-token-status';

  line.append(input, check);
  row.append(label, line, status);
  return row;
}

function buildPickerRow() {
  const row = document.createElement('div');
  row.className = 'import-row';

  const label = document.createElement('span');
  label.className = 'import-label';
  label.textContent = 'Project files';

  const line = document.createElement('div');
  line.className = 'import-line';

  const folderButton = document.createElement('button');
  folderButton.id = 'btnImportFolder';
  folderButton.type = 'button';
  folderButton.className = 'import-button';
  folderButton.textContent = 'Choose folder';

  const filesButton = document.createElement('button');
  filesButton.id = 'btnImportFiles';
  filesButton.type = 'button';
  filesButton.className = 'import-button';
  filesButton.textContent = 'Choose files';

  const folder = document.createElement('input');
  folder.id = 'importFolder';
  folder.type = 'file';
  folder.multiple = true;
  folder.hidden = true;
  folder.setAttribute('webkitdirectory', '');

  const input = document.createElement('input');
  input.id = 'importFiles';
  input.type = 'file';
  input.multiple = true;
  input.hidden = true;

  const list = document.createElement('ul');
  list.id = 'importFileList';
  list.className = 'import-file-list';

  const meta = document.createElement('p');
  meta.id = 'importMeta';
  meta.className = 'import-meta';
  meta.textContent = 'No files selected.';

  line.append(folderButton, filesButton, folder, input);
  row.append(label, line, list, meta);
  return row;
}

function buildModelRow() {
  const row = document.createElement('div');
  row.className = 'import-row';

  const label = document.createElement('label');
  label.className = 'import-label';
  label.htmlFor = 'importModel';
  label.textContent = 'Main model';

  const select = document.createElement('select');
  select.id = 'importModel';
  select.className = 'import-select';
  select.disabled = true;

  row.append(label, select);
  return row;
}

function buildNameRow() {
  const row = document.createElement('div');
  row.className = 'import-row';

  const label = document.createElement('label');
  label.className = 'import-label';
  label.htmlFor = 'importName';
  label.textContent = 'Project name';

  const input = document.createElement('input');
  input.id = 'importName';
  input.className = 'import-input';
  input.type = 'text';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.placeholder = 'Project name';

  row.append(label, input);
  return row;
}

function buildPreviewRow() {
  const row = document.createElement('div');
  row.className = 'import-preview-row';

  const previewBox = document.createElement('div');
  previewBox.className = 'import-preview-box';

  const preview = document.createElement('img');
  preview.id = 'importPreview';
  preview.className = 'import-preview';
  preview.alt = 'Thumbnail preview';
  preview.hidden = true;

  const note = document.createElement('p');
  note.id = 'importPreviewNote';
  note.className = 'import-preview-note';
  note.textContent = 'The preview appears when a model is selected.';

  previewBox.append(preview, note);

  const warnings = document.createElement('ul');
  warnings.id = 'importWarnings';
  warnings.className = 'import-warnings';

  row.append(previewBox, warnings);
  return row;
}

function buildFooter() {
  const foot = document.createElement('footer');
  foot.className = 'import-foot';

  const confirmRow = document.createElement('label');
  confirmRow.id = 'importConfirmRow';
  confirmRow.className = 'import-confirm';
  confirmRow.hidden = true;

  const confirm = document.createElement('input');
  confirm.id = 'importConfirm';
  confirm.type = 'checkbox';

  const confirmText = document.createElement('span');
  confirmText.textContent = 'The selection is large; import it anyway.';

  confirmRow.append(confirm, confirmText);

  const status = document.createElement('p');
  status.id = 'importStatus';
  status.className = 'import-status';

  const start = document.createElement('button');
  start.id = 'btnImportStart';
  start.type = 'button';
  start.className = 'import-start';
  start.textContent = 'Start import';
  start.disabled = true;

  foot.append(confirmRow, status, start);
  return foot;
}

function closeIcon() {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('class', 'icon-svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NAMESPACE, 'use');
  use.setAttribute('href', '#i-close');
  svg.append(use);
  return svg;
}

function bindDialogEvents() {
  const { root } = elements;

  elements.close.addEventListener('click', closeImportDialog);
  root.addEventListener('click', (event) => {
    if (event.target === root) closeImportDialog();
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeImportDialog();
  });

  elements.token.addEventListener('input', () => {
    token = elements.token.value;
  });
  elements.tokenCheck.addEventListener('click', () => {
    void checkToken();
  });

  elements.folderButton.addEventListener('click', () => {
    void pickFolder();
  });
  elements.filesButton.addEventListener('click', () => {
    elements.files.value = '';
    elements.files.click();
  });
  elements.folder.addEventListener('change', () => {
    if (elements.folder.files?.length) setFiles(elements.folder.files);
  });
  elements.files.addEventListener('change', () => {
    if (elements.files.files?.length) setFiles(elements.files.files);
  });

  elements.model.addEventListener('change', () => {
    selectMainModel(elements.model.value);
  });

  elements.name.addEventListener('input', () => {
    nameTouched = true;
    updateStartState();
    if (nameTimer) clearTimeout(nameTimer);
    nameTimer = setTimeout(() => {
      nameTimer = null;
      void refreshPreview();
    }, NAME_PREVIEW_DELAY);
  });

  elements.confirm.addEventListener('change', updateStartState);
  elements.start.addEventListener('click', startImport);
}
