import {
  decryptJson,
  encryptJson,
  textBytes,
  toBase64,
  verifyKey,
} from '../security/crypto.js';
import { LibraryImportError } from './import/import-errors.js';

const PROJECTS_PATH = 'library/projects.json';
const CATALOG_PATH = 'library/catalog.bin';
const CATALOG_AAD = 'library-catalog-v3';
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 200;
const DAY_MS = 24 * 60 * 60 * 1000;

export const TRASH_RETENTION_DAYS = 30;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * DAY_MS;

export function trashEntries(catalog) {
  return Array.isArray(catalog?.trash) ? catalog.trash : [];
}

export function isTrashEntryExpired(entry, now = Date.now(), retentionMs = TRASH_RETENTION_MS) {
  const deletedAt = Number(entry?.deletedAt);
  return Number.isFinite(deletedAt) && now - deletedAt >= retentionMs;
}

export function trashDaysLeft(entry, now = Date.now(), retentionMs = TRASH_RETENTION_MS) {
  const deletedAt = Number(entry?.deletedAt);
  if (!Number.isFinite(deletedAt)) return 0;
  return Math.max(0, Math.ceil((deletedAt + retentionMs - now) / DAY_MS));
}

function resolveNow(now) {
  const value = typeof now === 'function' ? now() : now;
  return Number.isFinite(Number(value)) ? Number(value) : Date.now();
}

function projectPaths(project) {
  const paths = new Set();
  if (typeof project?.thumbnail?.path === 'string') paths.add(project.thumbnail.path);
  for (const file of project?.files || []) {
    if (typeof file === 'string') paths.add(file);
    else if (typeof file?.path === 'string') paths.add(file.path);
  }
  return paths;
}

function unreferencedLibraryPaths(catalogAfter, removedProjects) {
  const referenced = new Set();
  for (const project of [...(catalogAfter?.projects || []), ...trashEntries(catalogAfter)]) {
    for (const path of projectPaths(project)) referenced.add(path);
  }
  const result = new Set();
  for (const project of removedProjects) {
    for (const path of projectPaths(project)) {
      if (!referenced.has(path) && path.startsWith('library/')) result.add(path);
    }
  }
  return [...result].sort();
}

function collectExpired(catalog, now, keepId = null) {
  const trash = trashEntries(catalog);
  const expired = new Set(trash
    .filter((entry) => entry.id !== keepId && isTrashEntryExpired(entry, now))
    .map((entry) => entry.id));
  if (!expired.size) return { catalog, removed: [] };
  for (const entry of trash) {
    if (entry.id === keepId) continue;
    if (entry.baseProjectId && expired.has(entry.baseProjectId)) expired.add(entry.id);
  }
  const removed = trash.filter((entry) => expired.has(entry.id));
  return {
    catalog: { ...catalog, trash: trash.filter((entry) => !expired.has(entry.id)) },
    removed,
  };
}

/**
 * Fetches the manifest and catalog bytes concurrently at the base commit
 * (one network roundtrip less than reading them one after another).
 */
async function readManifestAndCatalogBytes(api, commitSha) {
  const [manifestBytes, catalogBytes] = await Promise.all([
    api.getFile(PROJECTS_PATH, commitSha),
    api.getFile(CATALOG_PATH, commitSha),
  ]);
  let manifest;
  try {
    manifest = JSON.parse(new TextDecoder().decode(manifestBytes));
  } catch {
    throw new LibraryImportError(
      'GITHUB_ERROR',
      'The library manifest at the base commit could not be parsed.',
    );
  }
  if (!manifest?.catalog?.iv) {
    throw new LibraryImportError(
      'GITHUB_ERROR',
      'The library manifest does not describe an encrypted catalog.',
    );
  }
  return { manifest, catalogBytes };
}

async function readDecryptedCatalog(api, commitSha, manifest, catalogBytes, key) {
  let bytes = catalogBytes;
  if (manifest.catalog.path && manifest.catalog.path !== CATALOG_PATH) {
    bytes = await api.getFile(manifest.catalog.path, commitSha);
  }
  try {
    return await decryptJson(key, manifest.catalog.iv, bytes, CATALOG_AAD);
  } catch {
    throw new LibraryImportError(
      'GITHUB_ERROR',
      'The library catalog at the base commit could not be decrypted.',
    );
  }
}

async function commitCatalogChange({ key, api, message, apply }) {
  if (!key) {
    throw new LibraryImportError(
      'KEY_MISMATCH',
      'Unlock the library before changing projects.',
    );
  }
  if (!api) {
    throw new LibraryImportError('GITHUB_ERROR', 'The GitHub client is unavailable.');
  }

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const base = await api.getBase();
    const { manifest, catalogBytes } = await readManifestAndCatalogBytes(api, base.commitSha);
    if (!(await verifyKey(key, manifest.encryption))) {
      throw new LibraryImportError(
        'KEY_MISMATCH',
        'The unlocked library key does not match the library on GitHub.',
      );
    }
    const catalog = await readDecryptedCatalog(
      api,
      base.commitSha,
      manifest,
      catalogBytes,
      key,
    );
    const plan = await apply(catalog);
    const result = plan.result || {};
    if (!plan.catalog || plan.changed === false) {
      return {
        commitSha: null,
        catalog: plan.catalog || catalog,
        manifest,
        ...result,
      };
    }

    const nextCatalog = plan.catalog;
    const encrypted = await encryptJson(key, nextCatalog, CATALOG_AAD);
    const nextManifest = {
      ...manifest,
      catalog: { ...manifest.catalog, iv: encrypted.iv },
    };
    const [catalogSha, manifestSha] = await Promise.all([
      api.createBlob(toBase64(encrypted.data)),
      api.createBlob(toBase64(textBytes(JSON.stringify(nextManifest, null, 2)))),
    ]);
    const entries = [
      { path: manifest.catalog.path, sha: catalogSha },
      { path: PROJECTS_PATH, sha: manifestSha },
    ];
    for (const path of plan.deletePaths || []) {
      entries.push({ path, sha: null });
    }
    const tree = await api.createTree(base.treeSha, entries);
    const commitMessage = typeof message === 'function' ? message(plan, result) : message;
    const commit = await api.createCommit({
      message: commitMessage,
      tree,
      parents: [base.commitSha],
    });

    try {
      await api.updateRef(commit);
      return {
        commitSha: commit,
        catalog: nextCatalog,
        manifest: nextManifest,
        ...result,
      };
    } catch (error) {
      if (error?.code === 'REF_CONFLICT' && attempt < MAX_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS * attempt));
        continue;
      }
      throw error;
    }
  }

  throw new LibraryImportError(
    'REF_CONFLICT',
    'The branch changed while the library was being updated.',
  );
}

/**
 * Moves a project to the trash. Deleting a base project also moves every
 * active facade project that references it in the same commit. Files stay in
 * the repository until the trash entry is purged or expires.
 */
export async function trashLibraryProject({ projectId, key, api, now = Date.now }) {
  const timestamp = resolveNow(now);
  return commitCatalogChange({
    key,
    api,
    message: (plan) => `Move to trash: ${plan.result?.project?.name || projectId}`,
    apply: (catalog) => {
      const cleaned = collectExpired(catalog, timestamp);
      const current = cleaned.catalog;
      const projects = Array.isArray(current.projects) ? current.projects : [];
      const trash = trashEntries(current);
      const project = projects.find((entry) => entry.id === projectId);
      if (!project) {
        throw new LibraryImportError(
          'PROJECT_NOT_FOUND',
          'The project is no longer in the library.',
        );
      }

      const ids = new Set([project.id]);
      if (!project.baseProjectId) {
        for (const entry of projects) {
          if (entry.baseProjectId === project.id) ids.add(entry.id);
        }
      }
      const moved = projects
        .filter((entry) => ids.has(entry.id))
        .map((entry) => ({ ...entry, deletedAt: timestamp }));
      const nextProjects = projects.filter((entry) => !ids.has(entry.id));
      const nextTrash = [
        ...trash.filter((entry) => !ids.has(entry.id)),
        ...moved,
      ];
      const nextCatalog = { ...current, projects: nextProjects, trash: nextTrash };
      const deletePaths = unreferencedLibraryPaths(nextCatalog, cleaned.removed);
      return {
        catalog: nextCatalog,
        deletePaths,
        result: {
          project,
          trashedIds: moved.map((entry) => entry.id),
          expiredIds: cleaned.removed.map((entry) => entry.id),
          deletePaths,
        },
      };
    },
  });
}

/**
 * Restores a trashed project (re-imports it into the library). A facade
 * project can only be restored while its base project is active.
 */
export async function restoreLibraryProject({ projectId, key, api, now = Date.now }) {
  const timestamp = resolveNow(now);
  return commitCatalogChange({
    key,
    api,
    message: (plan) => `Restore library project: ${plan.result?.project?.name || projectId}`,
    apply: (catalog) => {
      const cleaned = collectExpired(catalog, timestamp, projectId);
      const current = cleaned.catalog;
      const trash = trashEntries(current);
      const entry = trash.find((item) => item.id === projectId);
      if (!entry || isTrashEntryExpired(entry, timestamp)) {
        throw new LibraryImportError(
          'TRASH_NOT_FOUND',
          'The project is no longer in the trash.',
        );
      }
      const projects = Array.isArray(current.projects) ? current.projects : [];
      if (projects.some((item) => item.id === entry.id)) {
        throw new LibraryImportError(
          'PROJECT_EXISTS',
          'The project is already in the library.',
        );
      }
      if (entry.baseProjectId && !projects.some((item) => item.id === entry.baseProjectId)) {
        throw new LibraryImportError(
          'BASE_NOT_FOUND',
          'Restore the base project first.',
        );
      }

      const { deletedAt, ...restored } = entry;
      const nextProjects = [...projects, restored];
      const nextTrash = trash.filter((item) => item.id !== projectId);
      const nextCatalog = { ...current, projects: nextProjects, trash: nextTrash };
      const deletePaths = unreferencedLibraryPaths(nextCatalog, cleaned.removed);
      return {
        catalog: nextCatalog,
        deletePaths,
        result: {
          project: restored,
          trashedIds: [],
          expiredIds: cleaned.removed.map((item) => item.id),
          deletePaths,
        },
      };
    },
  });
}

/**
 * Permanently deletes one trashed project and its unreferenced library files
 * (project files + encrypted thumbnail). Purging a trashed base project also
 * purges its trashed facade projects.
 */
export async function purgeTrashedProject({ projectId, key, api, now = Date.now }) {
  const timestamp = resolveNow(now);
  return commitCatalogChange({
    key,
    api,
    message: (plan) => `Delete permanently: ${plan.result?.project?.name || projectId}`,
    apply: (catalog) => {
      const cleaned = collectExpired(catalog, timestamp, projectId);
      const current = cleaned.catalog;
      const trash = trashEntries(current);
      const entry = trash.find((item) => item.id === projectId);
      if (!entry) {
        throw new LibraryImportError(
          'TRASH_NOT_FOUND',
          'The project is no longer in the trash.',
        );
      }
      const activeProjects = Array.isArray(current.projects) ? current.projects : [];
      if (!entry.baseProjectId && activeProjects.some((item) => item.baseProjectId === entry.id)) {
        throw new LibraryImportError(
          'PROJECT_IN_USE',
          'Facade projects still use this base project.',
        );
      }

      const removedIds = new Set([entry.id]);
      if (!entry.baseProjectId) {
        for (const item of trash) {
          if (item.baseProjectId === entry.id) removedIds.add(item.id);
        }
      }
      const removedEntries = trash.filter((item) => removedIds.has(item.id));
      const nextTrash = trash.filter((item) => !removedIds.has(item.id));
      const nextCatalog = { ...current, trash: nextTrash };
      const allRemoved = [...cleaned.removed, ...removedEntries];
      const deletePaths = unreferencedLibraryPaths(nextCatalog, allRemoved);
      return {
        catalog: nextCatalog,
        deletePaths,
        result: {
          project: entry,
          removedIds: [...removedIds],
          expiredIds: cleaned.removed.map((item) => item.id),
          deletePaths,
        },
      };
    },
  });
}

/**
 * Permanently deletes every trashed project older than the retention period
 * (and trashed facades of an expired base). Returns commitSha null when no
 * entry has expired.
 */
export async function purgeExpiredTrash({
  key,
  api,
  now = Date.now(),
  retentionMs = TRASH_RETENTION_MS,
}) {
  const timestamp = resolveNow(now);
  return commitCatalogChange({
    key,
    api,
    message: (plan) => `Purge expired trash (${plan.result?.removedIds?.length || 0})`,
    apply: (catalog) => {
      const trash = trashEntries(catalog);
      const expired = new Set(trash
        .filter((entry) => {
          const deletedAt = Number(entry?.deletedAt);
          return Number.isFinite(deletedAt) && timestamp - deletedAt >= retentionMs;
        })
        .map((entry) => entry.id));
      if (!expired.size) {
        return {
          changed: false,
          catalog,
          result: { removedIds: [], expiredIds: [], deletePaths: [] },
        };
      }
      for (const entry of trash) {
        if (entry.baseProjectId && expired.has(entry.baseProjectId)) expired.add(entry.id);
      }
      const removed = trash.filter((entry) => expired.has(entry.id));
      const nextCatalog = {
        ...catalog,
        trash: trash.filter((entry) => !expired.has(entry.id)),
      };
      const deletePaths = unreferencedLibraryPaths(nextCatalog, removed);
      return {
        catalog: nextCatalog,
        deletePaths,
        result: {
          removedIds: removed.map((entry) => entry.id),
          expiredIds: removed.map((entry) => entry.id),
          deletePaths,
        },
      };
    },
  });
}
