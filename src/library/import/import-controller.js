import {
  decryptJson,
  randomBytes,
  textBytes,
  toBase64,
  verifyKey,
} from '../../security/crypto.js';
import { LibraryImportError } from './import-errors.js';
import {
  buildImportManifest,
  buildProjectEntry,
  createImportIdentity,
  encryptCatalogForImport,
  encryptImportThumbnail,
  mergeCatalogProject,
} from './import-crypto.js';
import { IMPORT_LIMITS } from './import-files.js';

const PROJECTS_PATH = 'library/projects.json';
const CATALOG_PATH = 'library/catalog.bin';
const CATALOG_AAD = 'library-catalog-v3';
const MAX_ATTEMPTS = 3;

/**
 * Publishes one analysed project into the GitHub library as a single commit.
 *
 * The catalog is always re-read at the base commit, so a project that another
 * admin committed after this page loaded survives. On a ref conflict the whole
 * read/merge/encrypt sequence runs again on the fresh base while the project
 * identity and the already uploaded file blobs are reused.
 */
export async function importProjectToLibrary({
  analysis,
  projectName,
  key,
  api,
  encryptFile,
  thumbnailBlob,
  onProgress = () => {},
  signal,
  now = Date.now,
  random = randomBytes,
}) {
  if (!analysis?.mainModel) {
    throw new LibraryImportError(
      'NO_MODEL_FOUND',
      'The import has no main model to publish.',
    );
  }

  const sources = [analysis.mainModel, ...(analysis.assets || [])];
  const encryptTotal = sources.length + 1;
  const encryptedBlobs = new Map();
  const stablePaths = new Set();
  const blobShas = new Map();
  let entry = null;
  let thumbnail = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    throwIfAborted(signal);

    const base = await api.getBase();
    const manifest = await readManifest(api, base.commitSha);
    if (!(await verifyKey(key, manifest.encryption))) {
      throw new LibraryImportError(
        'KEY_MISMATCH',
        'The unlocked library key does not match the library on GitHub.',
      );
    }
    const catalog = await readCatalog(api, base.commitSha, manifest, key);

    if (!entry) {
      const identity = createImportIdentity({ now, random });
      const files = [];
      for (let index = 0; index < sources.length; index += 1) {
        const source = sources[index];
        const { meta, base64 } = await encryptFile({
          projectId: identity.projectId,
          projectDir: identity.projectDir,
          index,
          file: source,
        });
        files.push(meta);
        encryptedBlobs.set(meta.path, base64);
        stablePaths.add(meta.path);
        onProgress({
          phase: 'encrypt',
          current: index + 1,
          total: encryptTotal,
          file: source.name,
        });
        throwIfAborted(signal);
      }

      const encryptedThumbnail = await encryptImportThumbnail(key, {
        projectId: identity.projectId,
        projectDir: identity.projectDir,
        blob: thumbnailBlob,
      });
      thumbnail = encryptedThumbnail.meta;
      encryptedBlobs.set(thumbnail.path, toBase64(encryptedThumbnail.data));
      stablePaths.add(thumbnail.path);
      onProgress({
        phase: 'encrypt',
        current: encryptTotal,
        total: encryptTotal,
        file: 'thumbnail',
      });
      throwIfAborted(signal);

      entry = buildProjectEntry({
        projectId: identity.projectId,
        name: projectName,
        version: identity.version,
        files,
        thumbnail,
      });
    }

    const mergedCatalog = mergeCatalogProject(catalog, entry);
    const encryptedCatalog = await encryptCatalogForImport(key, mergedCatalog);
    const nextManifest = buildImportManifest(manifest, encryptedCatalog.iv);

    const pending = [
      ...entry.files.map((meta) => ({ path: meta.path, base64: encryptedBlobs.get(meta.path) })),
      { path: thumbnail.path, base64: encryptedBlobs.get(thumbnail.path) },
      { path: CATALOG_PATH, base64: toBase64(encryptedCatalog.data) },
      {
        path: PROJECTS_PATH,
        base64: toBase64(textBytes(JSON.stringify(nextManifest, null, 2))),
      },
    ];
    assertBlobSizes(pending);

    const entries = [];
    for (let index = 0; index < pending.length; index += 1) {
      const item = pending[index];
      let sha = stablePaths.has(item.path) ? blobShas.get(item.path) : undefined;
      if (!sha) {
        throwIfAborted(signal);
        sha = await api.createBlob(item.base64);
        if (stablePaths.has(item.path)) blobShas.set(item.path, sha);
        onProgress({
          phase: 'upload',
          current: index + 1,
          total: pending.length,
          file: item.path,
        });
      }
      entries.push({ path: item.path, sha });
    }

    throwIfAborted(signal);
    onProgress({ phase: 'commit', current: 0, total: 1 });

    const treeSha = await api.createTree(base.treeSha, entries);
    const commitSha = await api.createCommit({
      message: `Add library project: ${entry.name}`,
      tree: treeSha,
      parents: [base.commitSha],
    });

    try {
      await api.updateRef(commitSha);
    } catch (error) {
      if (error?.code === 'REF_CONFLICT' && attempt < MAX_ATTEMPTS) continue;
      throw error;
    }

    onProgress({ phase: 'commit', current: 1, total: 1 });
    return {
      commitSha,
      commitUrl: `https://github.com/${api.owner}/${api.repo}/commit/${commitSha}`,
      project: entry,
      catalog: mergedCatalog,
      manifest: nextManifest,
    };
  }

  throw new LibraryImportError(
    'REF_CONFLICT',
    'The branch changed while the import was being published.',
  );
}

export async function readManifest(api, commitSha) {
  const bytes = await api.getFile(PROJECTS_PATH, commitSha);
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new LibraryImportError(
      'GITHUB_ERROR',
      'The library manifest at the base commit could not be parsed.',
    );
  }
}

export async function readCatalog(api, commitSha, manifest, key) {
  if (!manifest?.catalog?.iv) {
    throw new LibraryImportError(
      'GITHUB_ERROR',
      'The library manifest does not describe an encrypted catalog.',
    );
  }

  const bytes = await api.getFile(CATALOG_PATH, commitSha);
  try {
    return await decryptJson(key, manifest.catalog.iv, bytes, CATALOG_AAD);
  } catch {
    throw new LibraryImportError(
      'GITHUB_ERROR',
      'The library catalog at the base commit could not be decrypted.',
    );
  }
}

function assertBlobSizes(items) {
  for (const item of items) {
    const bytes = base64ByteLength(item.base64);
    if (bytes <= IMPORT_LIMITS.maxBlobBytes) continue;
    throw new LibraryImportError(
      'FILE_TOO_LARGE',
      `The encrypted blob for "${item.path}" is ${formatMegabytes(bytes)}; the maximum is ${formatMegabytes(IMPORT_LIMITS.maxBlobBytes)}.`,
      { path: item.path, bytes },
    );
  }
}

function base64ByteLength(value) {
  const text = typeof value === 'string' ? value : '';
  if (!text) return 0;
  const padding = text.endsWith('==') ? 2 : (text.endsWith('=') ? 1 : 0);
  return Math.floor((text.length * 3) / 4) - padding;
}

function formatMegabytes(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
}

function throwIfAborted(signal) {
  if (!signal?.aborted) return;
  if (typeof DOMException === 'function') {
    throw new DOMException('The import was cancelled.', 'AbortError');
  }
  const error = new Error('The import was cancelled.');
  error.name = 'AbortError';
  throw error;
}
