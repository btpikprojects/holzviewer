import {
  analyzeImportFiles,
  collectTextureReferences,
  missingTextureNames,
} from './import-files.js';
import { createGitHubImportClient, normalizeGitHubToken } from './github-api.js';
import {
  ADMIN_TOKEN_PATH,
  MIN_ADMIN_PASSPHRASE_LENGTH,
  createAdminTokenRecord,
  decryptAutoAdminToken,
  fetchAdminTokenRecord,
  isAdminTokenRecord,
  readAdminTokenRecord,
} from './admin-token.js';
import { textBytes, toBase64 } from '../../security/crypto.js';
import { createProjectThumbnail, createPlaceholderThumbnail } from './import-thumbnail.js';
import { importProjectToLibrary } from './import-controller.js';
import { createImportWorkerPool } from './import-worker-client.js';
import { state } from '../../core/state.js';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const TOKEN_PLACEHOLDER = 'github_pat_…';
const TOKEN_PLACEHOLDER_SAVED = 'Saved token active — leave empty to use it';
const TEXT_SCAN_LIMIT = 64 * 1024 * 1024;
const NAME_PREVIEW_DELAY = 350;
const PAGES_POLL_INTERVAL = 5000;
const PAGES_POLL_LIMIT = 2 * 60 * 1000;

let options = {};
let initialized = false;
let elements = null;
let token = '';
let savedToken = '';
let tokenRecord = null;
let tokenRun = 0;
let savingToken = false;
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
let pool = null;
let controller = null;
let publish = null;
let busy = false;
let runId = 0;

export function initLibraryImport(nextOptions = {}) {
  options = { ...options, ...nextOptions };
  if (initialized) return;
  initialized = true;
  globalThis.addEventListener?.('pagehide', clearToken);
  globalThis.addEventListener?.('beforeunload', clearToken);
}

/**
 * The import UI is available to every library user. Publishing still needs the
 * unlocked library key and the saved GitHub token; the admin passphrase only
 * gates the encrypted-copy download and replacement.
 */
export function openImportDialog() {
  if (state.viewOnly) return;
  ensureDialog();
  if (!elements.root.hidden) return;

  resetImportState();
  elements.root.hidden = false;
  elements.root.classList.add('open');
  elements.root.setAttribute('aria-hidden', 'false');
  elements.token.focus({ preventScroll: true });
  void loadSavedToken();
}

export function closeImportDialog() {
  stopImport();
  clearToken();
  resetImportState();
  if (!elements) return;
  elements.root.hidden = true;
  elements.root.classList.remove('open');
  elements.root.setAttribute('aria-hidden', 'true');
}

/* ---------- state ---------- */

function stopImport() {
  runId += 1;
  try {
    controller?.abort();
  } catch {
    // The controller may already be aborted.
  }
  controller = null;
  try {
    pool?.terminate();
  } catch {
    // The worker pool may already be terminated.
  }
  pool = null;
  publish = null;
  busy = false;
}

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
  elements.progress.hidden = true;
  elements.commit.hidden = true;
  elements.commit.removeAttribute('href');
  elements.refresh.hidden = true;
  elements.cancel.hidden = true;
  elements.passphrase.value = '';
  elements.passphraseConfirm.value = '';
  elements.passphraseConfirm.hidden = false;
  clearCipher();
  setStatus('');
  render();
}

function clearToken() {
  tokenRun += 1;
  token = '';
  savedToken = '';
  tokenRecord = null;
  if (!elements) return;
  elements.token.value = '';
  elements.passphrase.value = '';
  elements.passphraseConfirm.value = '';
  elements.passphraseConfirm.hidden = false;
  clearCipher();
  setTokenStatus('', '');
  elements.tokenCheck.disabled = false;
  updateTokenSaveState();
}

function revokePreview() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
}

function projectName() {
  return elements ? elements.name.value.trim() : '';
}

function canStart() {
  if (busy) return false;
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

function currentToken() {
  const typed = elements ? normalizeGitHubToken(elements.token.value) : '';
  return typed || savedToken;
}

/**
 * Loads the encrypted record from the site and decrypts it into memory only.
 * The token is never written back to the input, so it stays out of the DOM.
 */
async function loadSavedToken() {
  const run = ++tokenRun;
  if (!elements) return;
  if (!savedToken) setTokenStatus('Loading the saved token…', 'busy');

  let record;
  try {
    record = await fetchAdminTokenRecord();
  } catch {
    if (run !== tokenRun) return;
    setTokenStatus('The saved token file is unavailable.', 'error');
    return;
  }
  if (run !== tokenRun) return;

  if (record && !isAdminTokenRecord(record)) {
    tokenRecord = null;
    savedToken = '';
    elements.loadSaved.hidden = true;
    elements.passphraseConfirm.hidden = false;
    updateTokenSaveState();
    setTokenStatus('The saved token file is damaged. Paste a token to replace it.', 'error');
    return;
  }

  tokenRecord = record;
  elements.passphraseConfirm.hidden = Boolean(record);
  updateTokenSaveState();
  if (!record) {
    savedToken = '';
    elements.loadSaved.hidden = true;
    setTokenStatus('No saved token yet. Paste one to save it encrypted.', '');
    return;
  }

  const passphrase = elements.passphrase.value;
  const libraryKey = options.getKey?.() ?? null;

  if (record.version === 2 && record.auto && libraryKey) {
    try {
      const value = await decryptAutoAdminToken(record, libraryKey);
      if (run !== tokenRun) return;
      savedToken = normalizeGitHubToken(value);
      elements.loadSaved.hidden = true;
      setTokenStatus('Saved token loaded — imports use it automatically.', 'ok');
      return;
    } catch {
      if (run !== tokenRun) return;
      savedToken = '';
      if (!passphrase) {
        elements.loadSaved.hidden = false;
        setTokenStatus(
          'The token could not be decrypted with this library key. Enter the admin passphrase.',
          '',
        );
        return;
      }
    }
  }

  elements.loadSaved.hidden = false;
  if (!passphrase) {
    setTokenStatus('The saved token is protected. Enter the admin passphrase.', '');
    return;
  }

  try {
    const read = await readAdminTokenRecord(record, passphrase);
    if (run !== tokenRun) return;
    savedToken = normalizeGitHubToken(read.token);
    setTokenStatus('Saved token loaded — imports use it automatically.', 'ok');
  } catch {
    if (run !== tokenRun) return;
    savedToken = '';
    setTokenStatus('Wrong admin passphrase or the saved token is damaged.', 'error');
  }
}

/**
 * Returns the active import token for another library action, such as a rename.
 * It uses the same v2 auto copy as imports and never touches the dialog DOM.
 */
export async function ensureImportToken() {
  if (state.viewOnly) throw new Error('Import is unavailable in view-only mode.');
  if (savedToken) return savedToken;

  const libraryKey = options.getKey?.() ?? null;
  if (!libraryKey) {
    throw new Error('Unlock the library before using the saved token.');
  }

  const record = await fetchAdminTokenRecord();
  if (!record || !isAdminTokenRecord(record) || record.version !== 2 || !record.auto) {
    throw new Error('Open Import and load the saved token with the admin passphrase first.');
  }

  savedToken = normalizeGitHubToken(await decryptAutoAdminToken(record, libraryKey));
  tokenRecord = record;
  return savedToken;
}

function updateTokenSaveState() {
  if (!elements) return;
  const typed = normalizeGitHubToken(elements.token.value);
  elements.saveToken.disabled = savingToken
    || !typed
    || elements.passphrase.value.length < MIN_ADMIN_PASSPHRASE_LENGTH;
}

/**
 * Encrypts the pasted token with the admin passphrase and commits only the
 * ciphertext. The passphrase and the plaintext token never enter the commit.
 */
async function saveAdminToken() {
  if (savingToken) return;
  tokenRun += 1;

  const typed = normalizeGitHubToken(elements.token.value);
  if (!typed) {
    setTokenStatus('Paste the GitHub token you want to save.', 'error');
    return;
  }

  const passphrase = elements.passphrase.value;
  if (passphrase.length < MIN_ADMIN_PASSPHRASE_LENGTH) {
    setTokenStatus(
      `The admin passphrase must be at least ${MIN_ADMIN_PASSPHRASE_LENGTH} characters.`,
      'error',
    );
    return;
  }

  const libraryKey = options.getKey?.() ?? null;
  if (!libraryKey) {
    setTokenStatus('Unlock the library before saving the token.', 'error');
    return;
  }

  if (tokenRecord && isAdminTokenRecord(tokenRecord)) {
    try {
      await readAdminTokenRecord(tokenRecord, passphrase);
    } catch {
      setTokenStatus('The passphrase does not match the saved token.', 'error');
      return;
    }
  } else if (elements.passphraseConfirm.value !== passphrase) {
    setTokenStatus('The two passphrases do not match.', 'error');
    return;
  }

  token = typed;
  savingToken = true;
  updateTokenSaveState();
  setTokenStatus('Checking the token…', 'busy');

  try {
    const api = createGitHubImportClient({ token: typed });
    await api.verify();

    const { record } = await createAdminTokenRecord({ token: typed, passphrase, libraryKey });
    const base64 = toBase64(textBytes(JSON.stringify(record, null, 2)));
    await api.commitFile(ADMIN_TOKEN_PATH, base64, 'Store encrypted import token');

    tokenRecord = record;
    savedToken = typed;
    elements.token.value = '';
    elements.passphrase.value = '';
    elements.passphraseConfirm.value = '';
    elements.passphraseConfirm.hidden = true;
    elements.loadSaved.hidden = true;
    clearCipher();

    setTokenStatus('Token saved to the repository.', 'ok');
  } catch (error) {
    setTokenStatus(importErrorMessage(error), 'error');
  } finally {
    savingToken = false;
    updateTokenSaveState();
  }
}

function clearCipher() {
  if (!elements?.cipher) return;
  elements.cipher.value = '';
  elements.cipherBox.hidden = true;
}

function downloadCipherFile() {
  if (!elements?.cipher?.value) return;
  const blob = new Blob([elements.cipher.value], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'admin-token-encrypted.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * The site deliberately exposes only the admin-encrypted copy. The plaintext
 * stays in memory for imports and is never written into this block.
 */
async function downloadEncryptedToken() {
  if (!tokenRecord) {
    setTokenStatus('Save the token first.', 'error');
    return;
  }

  const passphrase = elements.passphrase.value;
  if (!passphrase) {
    setTokenStatus('Enter the admin passphrase to download the encrypted token.', 'error');
    return;
  }

  try {
    await readAdminTokenRecord(tokenRecord, passphrase);
  } catch {
    clearCipher();
    setTokenStatus('Wrong admin passphrase.', 'error');
    return;
  }

  const adminCopy = {
    version: 1,
    kdf: tokenRecord.kdf,
    iterations: tokenRecord.iterations,
    salt: tokenRecord.salt,
    iv: tokenRecord.iv,
    data: tokenRecord.data,
  };
  elements.cipher.value = JSON.stringify(adminCopy, null, 2);
  elements.cipherBox.hidden = false;
  elements.passphrase.value = '';
  updateTokenSaveState();
  setTokenStatus('Encrypted token ready. Download it and decrypt it with the local program.', 'ok');
}

async function forgetSavedToken() {
  tokenRun += 1;
  savedToken = '';
  token = '';
  elements.token.value = '';
  elements.passphrase.value = '';
  elements.passphraseConfirm.value = '';
  elements.passphraseConfirm.hidden = Boolean(tokenRecord);
  elements.loadSaved.hidden = false;
  clearCipher();
  setTokenStatus('Token unloaded from this tab. The encrypted copy stays in the repository.', '');
  updateTokenSaveState();
}

async function checkToken() {
  const value = currentToken();
  if (!value) {
    setTokenStatus('A GitHub token is required.', 'error');
    return;
  }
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
    setTokenStatus(importErrorMessage(error), 'error');
  } finally {
    elements.tokenCheck.disabled = false;
  }
}

/* ---------- start ---------- */

/* ---------- publish ---------- */

async function startImport() {
  if (!canStart()) return;

  const key = options.getKey?.() ?? null;
  if (!key) {
    setStatus('Unlock the library before importing.');
    return;
  }

  const value = currentToken();
  if (!value) {
    setStatus('Enter the GitHub token.');
    return;
  }
  token = value;

  const run = ++runId;
  const abort = new AbortController();
  const workerPool = createImportWorkerPool({ key });
  controller = abort;
  pool = workerPool;
  publish = null;
  busy = true;

  elements.start.disabled = true;
  elements.cancel.hidden = false;
  elements.refresh.hidden = true;
  elements.commit.hidden = true;
  elements.progress.hidden = false;
  renderProgress({ phase: 'verify' });
  setStatus('Checking the GitHub token…');

  try {
    const api = createGitHubImportClient({ token: value });
    await api.verify();
    if (run !== runId) return;

    const blob = thumbnailBlob
      || await createPlaceholderThumbnail(projectName() || 'Project');
    if (run !== runId) return;

    const result = await importProjectToLibrary({
      analysis,
      projectName: projectName(),
      key,
      api,
      encryptFile: workerPool.encryptFile,
      thumbnailBlob: blob,
      onProgress: (progress) => {
        if (run !== runId) return;
        if (progress.phase === 'commit') elements.cancel.hidden = true;
        renderProgress(progress);
      },
      signal: abort.signal,
    });
    if (run !== runId) return;

    workerPool.terminate();
    pool = null;
    publish = { api, result };
    elements.cancel.hidden = true;
    elements.commit.href = result.commitUrl;
    elements.commit.hidden = false;
    setStatus('Published. Waiting for GitHub Pages to rebuild…');
    renderProgress({ phase: 'pages' });
    void waitForPages(run, api, result, abort.signal);
  } catch (error) {
    if (run !== runId) return;
    renderProgress({ phase: 'error' });
    settleFailure(run, error);
  }
}

function settleFailure(run, error) {
  if (run !== runId) return;
  try {
    pool?.terminate();
  } catch {
    // Ignore a pool that is already gone.
  }
  pool = null;
  busy = false;
  elements.cancel.hidden = true;
  elements.start.disabled = !canStart();
  setStatus(error?.name === 'AbortError'
    ? 'Import cancelled.'
    : importErrorMessage(error));
}

async function waitForPages(run, api, result, signal) {
  const deadline = Date.now() + PAGES_POLL_LIMIT;

  while (Date.now() < deadline) {
    if (run !== runId || signal.aborted) return;

    try {
      const build = await api.getPagesBuild();
      if (!build) break;
      if (build.status === 'built') {
        await refreshAfterImport(run, result);
        return;
      }
      if (build.status === 'errored' || build.status === 'cancelled') break;
    } catch {
      // Without `Pages: Read` the build cannot be polled; use the manual refresh.
      break;
    }

    setStatus('Published. GitHub Pages is rebuilding…');
    await delay(PAGES_POLL_INTERVAL);
  }

  if (run !== runId) return;
  elements.refresh.hidden = false;
  setStatus('Published. Use "Refresh library" when GitHub Pages has finished.');
}

async function refreshAfterImport(run, result) {
  if (run !== runId) return;

  renderProgress({ phase: 'refresh' });
  setStatus('GitHub Pages is live. Reloading the library…');

  try {
    const projects = typeof options.onImported === 'function'
      ? await options.onImported(result)
      : null;
    if (run !== runId) return;

    if (Array.isArray(projects)) {
      const imported = projects.some((project) => project.id === result.project.id);
      if (!imported) {
        elements.refresh.hidden = false;
        setStatus('GitHub Pages has not published the project yet. Try again in a moment.');
        return;
      }
    }

    closeImportDialog();
  } catch (error) {
    if (run !== runId) return;
    elements.refresh.hidden = false;
    renderProgress({ phase: 'error' });
    setStatus(importErrorMessage(error));
  }
}

function importErrorMessage(error) {
  const githubMessage = error?.details?.githubMessage;
  const message = String(error?.message || 'The import failed.');
  let text = githubMessage ? `${message} (GitHub: ${githubMessage})` : message;
  if (error?.code === 'TOKEN_INVALID') {
    text += ' Create a new fine-grained token for btpikprojects/holzviewer with Contents: Read and write and Metadata: Read.';
  }
  const secret = normalizeGitHubToken(token);
  return secret ? text.split(secret).join('[redacted]') : text;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function renderProgress({ phase, current = 0, total = 1, file = '' } = {}) {
  if (!elements) return;

  const safeTotal = Math.max(1, Number(total) || 1);
  const safeCurrent = Math.min(Math.max(0, Number(current) || 0), safeTotal);
  elements.progressBar.max = safeTotal;
  elements.progressBar.value = safeCurrent;

  const labels = {
    verify: 'Verifying the token…',
    encrypt: 'Encrypting',
    upload: 'Uploading',
    commit: 'Committing',
    pages: 'Waiting for GitHub Pages…',
    refresh: 'Reloading the library…',
    error: 'Import stopped.',
  };

  let label = labels[phase] || 'Preparing the import…';
  if ((phase === 'encrypt' || phase === 'upload') && safeCurrent > 0) {
    label = `${labels[phase]} ${safeCurrent}/${safeTotal}${file ? ` · ${file}` : ''}`;
  }
  elements.progressLabel.textContent = label;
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

function updateTokenIndicator() {
  if (!elements) return;
  const active = Boolean(savedToken);
  elements.token.dataset.saved = active ? '1' : '0';
  elements.token.placeholder = active ? TOKEN_PLACEHOLDER_SAVED : TOKEN_PLACEHOLDER;
}

function setTokenStatus(message, kind) {
  if (!elements) return;
  elements.tokenStatus.textContent = message;
  elements.tokenStatus.className = `import-token-status${kind ? ` ${kind}` : ''}`;
  updateTokenIndicator();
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
    passphrase: root.querySelector('#importPassphrase'),
    passphraseConfirm: root.querySelector('#importPassphraseConfirm'),
    loadSaved: root.querySelector('#btnImportTokenLoad'),
    saveToken: root.querySelector('#btnImportTokenSave'),
    forgetToken: root.querySelector('#btnImportTokenForget'),
    downloadEncrypted: root.querySelector('#btnImportTokenDownload'),
    cipherBox: root.querySelector('#importTokenCipherBox'),
    cipher: root.querySelector('#importTokenCipher'),
    saveCipher: root.querySelector('#btnImportTokenSaveCipher'),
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
    progress: root.querySelector('#importProgress'),
    progressBar: root.querySelector('#importProgressBar'),
    progressLabel: root.querySelector('#importProgressLabel'),
    cancel: root.querySelector('#btnImportCancel'),
    commit: root.querySelector('#importCommit'),
    refresh: root.querySelector('#btnImportRefresh'),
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
  eyebrow.textContent = 'DAE Studio · Import';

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
    buildPassphraseRow(),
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
  input.placeholder = TOKEN_PLACEHOLDER;
  input.dataset.saved = '0';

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

function buildPassphraseRow() {
  const row = document.createElement('div');
  row.className = 'import-row';

  const label = document.createElement('label');
  label.className = 'import-label';
  label.htmlFor = 'importPassphrase';
  label.textContent = 'Admin passphrase';

  const line = document.createElement('div');
  line.className = 'import-line';

  const input = document.createElement('input');
  input.id = 'importPassphrase';
  input.className = 'import-input';
  input.type = 'password';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.placeholder = 'Admin passphrase';

  const load = document.createElement('button');
  load.id = 'btnImportTokenLoad';
  load.type = 'button';
  load.className = 'import-button';
  load.textContent = 'Load saved token';
  load.hidden = true;

  const save = document.createElement('button');
  save.id = 'btnImportTokenSave';
  save.type = 'button';
  save.className = 'import-button';
  save.textContent = 'Save encrypted token';
  save.disabled = true;

  const forget = document.createElement('button');
  forget.id = 'btnImportTokenForget';
  forget.type = 'button';
  forget.className = 'import-button';
  forget.textContent = 'Unload token';

  const download = document.createElement('button');
  download.id = 'btnImportTokenDownload';
  download.type = 'button';
  download.className = 'import-button';
  download.textContent = 'Download encrypted token';

  const confirmLine = document.createElement('div');
  confirmLine.className = 'import-line';

  const confirm = document.createElement('input');
  confirm.id = 'importPassphraseConfirm';
  confirm.className = 'import-input';
  confirm.type = 'password';
  confirm.autocomplete = 'off';
  confirm.spellcheck = false;
  confirm.placeholder = 'Repeat the admin passphrase';
  confirmLine.append(confirm);

  const hint = document.createElement('p');
  hint.className = 'import-meta';
  hint.textContent = 'The token loads automatically for library users. The passphrase is only needed to download the encrypted copy or replace the token.';

  const cipherBox = document.createElement('div');
  cipherBox.id = 'importTokenCipherBox';
  cipherBox.className = 'import-cipher';
  cipherBox.hidden = true;

  const cipher = document.createElement('textarea');
  cipher.id = 'importTokenCipher';
  cipher.className = 'import-cipher-text';
  cipher.readOnly = true;
  cipher.spellcheck = false;
  cipher.rows = 7;
  cipher.setAttribute('aria-label', 'Encrypted admin token');

  const saveCipher = document.createElement('button');
  saveCipher.id = 'btnImportTokenSaveCipher';
  saveCipher.type = 'button';
  saveCipher.className = 'import-button';
  saveCipher.textContent = 'Download file';

  cipherBox.append(cipher, saveCipher);

  line.append(input, load, save, forget, download);
  row.append(label, line, confirmLine, hint, cipherBox);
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

  const progress = document.createElement('div');
  progress.id = 'importProgress';
  progress.className = 'import-progress';
  progress.hidden = true;

  const progressBar = document.createElement('progress');
  progressBar.id = 'importProgressBar';
  progressBar.className = 'import-progress-bar';
  progressBar.max = 1;
  progressBar.value = 0;

  const progressLabel = document.createElement('span');
  progressLabel.id = 'importProgressLabel';
  progressLabel.className = 'import-progress-label';

  progress.append(progressBar, progressLabel);

  const status = document.createElement('p');
  status.id = 'importStatus';
  status.className = 'import-status';

  const actions = document.createElement('div');
  actions.className = 'import-actions';

  const commit = document.createElement('a');
  commit.id = 'importCommit';
  commit.className = 'import-commit';
  commit.hidden = true;
  commit.target = '_blank';
  commit.rel = 'noopener noreferrer';
  commit.textContent = 'View the commit';

  const refresh = document.createElement('button');
  refresh.id = 'btnImportRefresh';
  refresh.type = 'button';
  refresh.className = 'import-button';
  refresh.textContent = 'Refresh library';
  refresh.hidden = true;

  const cancel = document.createElement('button');
  cancel.id = 'btnImportCancel';
  cancel.type = 'button';
  cancel.className = 'import-button import-cancel';
  cancel.textContent = 'Cancel';
  cancel.hidden = true;

  const start = document.createElement('button');
  start.id = 'btnImportStart';
  start.type = 'button';
  start.className = 'import-start';
  start.textContent = 'Start import';
  start.disabled = true;

  actions.append(commit, refresh, cancel, start);
  foot.append(confirmRow, progress, status, actions);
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
    updateTokenSaveState();
  });
  elements.tokenCheck.addEventListener('click', () => {
    void checkToken();
  });
  elements.loadSaved.addEventListener('click', () => {
    void loadSavedToken();
  });
  elements.saveToken.addEventListener('click', () => {
    void saveAdminToken();
  });
  elements.forgetToken.addEventListener('click', () => {
    void forgetSavedToken();
  });
  elements.downloadEncrypted.addEventListener('click', () => {
    void downloadEncryptedToken();
  });
  elements.saveCipher.addEventListener('click', downloadCipherFile);
  elements.passphrase.addEventListener('input', updateTokenSaveState);
  elements.passphraseConfirm.addEventListener('input', updateTokenSaveState);
  elements.passphrase.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void loadSavedToken();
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
  elements.start.addEventListener('click', () => {
    void startImport();
  });
  elements.cancel.addEventListener('click', () => {
    stopImport();
    elements.cancel.hidden = true;
    elements.start.disabled = !canStart();
    renderProgress({ phase: 'error' });
    setStatus('Import cancelled.');
  });
  elements.refresh.addEventListener('click', () => {
    if (!publish) return;
    const run = runId;
    const result = publish.result;
    elements.refresh.disabled = true;
    void refreshAfterImport(run, result).finally(() => {
      elements.refresh.disabled = false;
    });
  });
}
