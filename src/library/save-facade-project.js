import {
  encryptBytes,
  encryptJson,
  randomBytes,
  textBytes,
  toBase64,
  verifyKey,
} from '../security/crypto.js';
import { LibraryImportError } from './import/import-errors.js';
import { createImportIdentity } from './import/import-crypto.js';
import { readCatalog, readManifest } from './import/import-controller.js';
import { FacadePayloadError, normalizeFacadePayload } from './facade-payload.js';

const PROJECTS_PATH = 'library/projects.json';
const CATALOG_AAD = 'library-catalog-v3';
const MAX_ATTEMPTS = 5;
const RETRY_DELAY_MS = 250;
const MAX_NAME_LENGTH = 80;

/**
 * Creates or updates a facade project in the encrypted library catalog.
 *
 * A facade project references a normal base project by id and stores only the
 * facade rows, settings and its own thumbnail. The base model files are never
 * read, copied or uploaded here.
 */
export async function saveFacadeProject({
  projectId = null,
  baseProjectId,
  name,
  facade,
  key,
  api,
  thumbnailBlob,
  now = Date.now,
  random = randomBytes,
}) {
  const normalizedName = normalizeName(name);
  if (!key) {
    throw new LibraryImportError('KEY_MISMATCH', 'Unlock the library before saving a facade.');
  }
  if (!api) {
    throw new LibraryImportError('GITHUB_ERROR', 'The GitHub client is unavailable.');
  }
  if (!baseProjectId) {
    throw new LibraryImportError('BASE_NOT_FOUND', 'A base project is required.');
  }
  if (!thumbnailBlob || typeof thumbnailBlob.arrayBuffer !== 'function') {
    throw new LibraryImportError('FACADE_INVALID', 'A thumbnail image is required.');
  }

  const normalizedFacade = normalizeFacade(facade);
  let identity = null;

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
    const baseProject = projects.find((project) => project.id === baseProjectId);
    if (!baseProject) {
      throw new LibraryImportError(
        'BASE_NOT_FOUND',
        'The base project for this facade is no longer in the library.',
        { baseProjectId },
      );
    }
    if (baseProject.baseProjectId || !Array.isArray(baseProject.files) || !baseProject.files.length) {
      throw new LibraryImportError(
        'BASE_INVALID',
        'The base project is invalid or is itself a facade project.',
        { baseProjectId },
      );
    }

    let entry = null;
    let created = false;

    if (projectId) {
      const existing = projects.find((project) => project.id === projectId);
      if (!existing) {
        throw new LibraryImportError(
          'PROJECT_NOT_FOUND',
          'The facade project is no longer in the library.',
          { projectId },
        );
      }
      if (existing.baseProjectId !== baseProjectId) {
        throw new LibraryImportError(
          'BASE_INVALID',
          'The facade project belongs to a different base project.',
          { projectId, baseProjectId },
        );
      }
      if (!existing.thumbnail?.path) {
        throw new LibraryImportError(
          'PROJECT_NOT_FOUND',
          'The facade project has no thumbnail path.',
          { projectId },
        );
      }
      entry = {
        ...existing,
        name: normalizedName,
        version: String(Number(now())),
        baseProjectId,
        facade: normalizedFacade,
        files: [],
        thumbnail: { ...existing.thumbnail },
      };
    } else {
      identity = identity || createImportIdentity({ now, random });
      entry = {
        id: identity.projectId,
        name: normalizedName,
        version: String(Number(now())),
        baseProjectId,
        facade: normalizedFacade,
        thumbnail: { path: `library/${identity.projectDir}/thumb.bin`, iv: '' },
        files: [],
      };
      created = true;
    }

    const thumbnail = await encryptThumbnail(key, {
      projectId: entry.id,
      blob: thumbnailBlob,
    });
    entry.thumbnail = { path: entry.thumbnail.path, iv: thumbnail.iv };

    const nextCatalog = {
      ...catalog,
      projects: created
        ? [...projects, entry]
        : projects.map((project) => (project.id === entry.id ? entry : project)),
    };
    const encryptedCatalog = await encryptJson(key, nextCatalog, CATALOG_AAD);
    const nextManifest = {
      ...manifest,
      catalog: { ...manifest.catalog, iv: encryptedCatalog.iv },
    };

    const pending = [
      { path: entry.thumbnail.path, base64: toBase64(thumbnail.data) },
      { path: manifest.catalog.path, base64: toBase64(encryptedCatalog.data) },
      {
        path: PROJECTS_PATH,
        base64: toBase64(textBytes(JSON.stringify(nextManifest, null, 2))),
      },
    ];

    const entries = [];
    for (const item of pending) {
      entries.push({ path: item.path, sha: await api.createBlob(item.base64) });
    }
    const tree = await api.createTree(base.treeSha, entries);
    const commit = await api.createCommit({
      message: created
        ? `Add library project: ${entry.name}`
        : `Update facade project: ${entry.name}`,
      tree,
      parents: [base.commitSha],
    });

    try {
      await api.updateRef(commit);
      return {
        commitSha: commit,
        commitUrl: `https://github.com/${api.owner}/${api.repo}/commit/${commit}`,
        project: entry,
        catalog: nextCatalog,
        manifest: nextManifest,
        created,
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
    'The branch changed while the facade project was being saved.',
  );
}

function normalizeName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name) {
    throw new LibraryImportError('NAME_REQUIRED', 'A project name is required.');
  }
  if (name.length > MAX_NAME_LENGTH) {
    throw new LibraryImportError(
      'NAME_TOO_LONG',
      `A project name can be at most ${MAX_NAME_LENGTH} characters.`,
    );
  }
  return name;
}

function normalizeFacade(value) {
  try {
    return normalizeFacadePayload(value);
  } catch (error) {
    if (error instanceof FacadePayloadError) {
      throw new LibraryImportError(error.code, error.message, { cause: error });
    }
    throw error;
  }
}

async function encryptThumbnail(key, { projectId, blob }) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return encryptBytes(key, bytes, `${projectId}/thumbnail`);
}
