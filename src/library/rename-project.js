import {
  encryptJson,
  textBytes,
  toBase64,
  verifyKey,
} from '../security/crypto.js';
import { LibraryImportError } from './import/import-errors.js';
import { readCatalog, readManifest } from './import/import-controller.js';

const PROJECTS_PATH = 'library/projects.json';
const CATALOG_AAD = 'library-catalog-v3';
const MAX_ATTEMPTS = 3;
const MAX_NAME_LENGTH = 80;

/**
 * Renames one project in the encrypted catalog and commits the catalog and the
 * manifest (its IV changes) as one commit. The catalog is re-read at the base
 * commit on every attempt, so concurrent imports and renames survive.
 */
export async function renameLibraryProject({ projectId, name, key, api }) {
  const normalized = typeof name === 'string' ? name.trim() : '';
  if (!normalized) {
    throw new LibraryImportError('NAME_REQUIRED', 'A project name is required.');
  }
  if (normalized.length > MAX_NAME_LENGTH) {
    throw new LibraryImportError(
      'NAME_TOO_LONG',
      `A project name can be at most ${MAX_NAME_LENGTH} characters.`,
    );
  }
  if (!key) {
    throw new LibraryImportError('KEY_MISMATCH', 'Unlock the library before renaming a project.');
  }
  if (!api) {
    throw new LibraryImportError('GITHUB_ERROR', 'The GitHub client is unavailable.');
  }

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const base = await api.getBase();
    const manifest = await readManifest(api, base.commitSha);
    if (!(await verifyKey(key, manifest.encryption))) {
      throw new LibraryImportError(
        'KEY_MISMATCH',
        'The unlocked library key does not match the library on GitHub.',
      );
    }
    const catalog = await readCatalog(api, base.commitSha, manifest, key);
    const projects = Array.isArray(catalog.projects) ? catalog.projects : [];
    const project = projects.find((entry) => entry.id === projectId);
    if (!project) {
      throw new LibraryImportError(
        'PROJECT_NOT_FOUND',
        'The project is no longer in the library.',
      );
    }
    if (project.name === normalized) {
      return { commitSha: null, catalog, manifest, renamed: false };
    }

    project.name = normalized;
    const encrypted = await encryptJson(key, catalog, CATALOG_AAD);
    const nextManifest = {
      ...manifest,
      catalog: { ...manifest.catalog, iv: encrypted.iv },
    };
    const pending = [
      { path: manifest.catalog.path, base64: toBase64(encrypted.data) },
      {
        path: PROJECTS_PATH,
        base64: toBase64(textBytes(JSON.stringify(nextManifest, null, 2))),
      },
    ];
    const treeEntries = [];
    for (const item of pending) {
      treeEntries.push({ path: item.path, sha: await api.createBlob(item.base64) });
    }

    const tree = await api.createTree(base.treeSha, treeEntries);
    const commit = await api.createCommit({
      message: 'Rename a library project',
      tree,
      parents: [base.commitSha],
    });

    try {
      await api.updateRef(commit);
      return { commitSha: commit, catalog, manifest: nextManifest, renamed: true };
    } catch (error) {
      if (error?.code === 'REF_CONFLICT' && attempt < MAX_ATTEMPTS) continue;
      throw error;
    }
  }

  throw new LibraryImportError(
    'REF_CONFLICT',
    'The branch changed while the project was being renamed.',
  );
}
