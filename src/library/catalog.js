import { decryptBytes, decryptJson, deriveKey, verifyKey } from '../security/crypto.js';

const LIBRARY_RAW_BASE = 'https://raw.githubusercontent.com/btpikprojects/holzviewer/main/';

function libraryFetchCandidates(path) {
  if (/^https?:/i.test(path)) return [path];
  const relative = path.replace(/^\/+/, '');
  const raw = `${LIBRARY_RAW_BASE}${relative}?t=${Date.now()}`;
  // A facade save commits straight to main; the Pages copy can lag behind.
  // On the deployed site read the raw branch first, then fall back to Pages.
  const isGitHubPages = /(^|\.)github\.io$/i.test(location.hostname);
  return isGitHubPages ? [raw, relative] : [relative, raw];
}

async function fetchLibraryResponse(path, label) {
  let lastError = null;
  for (const url of libraryFetchCandidates(path)) {
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (response.ok) return response;
      lastError = new Error(`${label} is unavailable`);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error(`${label} is unavailable`);
}

export async function fetchManifest() {
  const response = await fetchLibraryResponse('library/projects.json', 'Library manifest');
  return response.json();
}

export async function unlockCatalog(manifest, password) {
  const key = await deriveKey(password, manifest.encryption);
  if (!(await verifyKey(key, manifest.encryption))) throw new Error('Wrong password');

  if (!manifest.catalog) {
    return { key, catalog: null, projects: Array.isArray(manifest.projects) ? manifest.projects : [] };
  }

  const response = await fetchLibraryResponse(manifest.catalog.path, 'Library catalog');
  const data = await response.arrayBuffer();
  const catalog = await decryptJson(key, manifest.catalog.iv, data, 'library-catalog-v3');
  return { key, catalog, projects: Array.isArray(catalog.projects) ? catalog.projects : [] };
}

export async function decryptCatalogWithKey(manifest, key) {
  const response = await fetchLibraryResponse(manifest.catalog.path, 'Library catalog');
  const data = await response.arrayBuffer();
  const catalog = await decryptJson(key, manifest.catalog.iv, data, 'library-catalog-v3');
  return catalog;
}

export async function decryptThumbnail(key, project) {
  const response = await fetchLibraryResponse(project.thumbnail.path, 'Thumbnail');
  const data = await response.arrayBuffer();
  const plain = await decryptBytes(key, project.thumbnail.iv, data, `${project.id}/thumbnail`);
  return new Blob([plain], { type: 'image/jpeg' });
}

export function isEncryptedCatalog(manifest) {
  return Boolean(manifest?.catalog?.path && manifest?.catalog?.iv);
}

export { verifyKey };
