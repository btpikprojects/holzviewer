import { decryptBytes, decryptJson, deriveKey, verifyKey } from '../security/crypto.js';

export async function fetchManifest() {
  const response = await fetch('library/projects.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Library manifest is unavailable');
  return response.json();
}

export async function unlockCatalog(manifest, password) {
  const key = await deriveKey(password, manifest.encryption);
  if (!(await verifyKey(key, manifest.encryption))) throw new Error('Wrong password');

  if (!manifest.catalog) {
    return { key, catalog: null, projects: Array.isArray(manifest.projects) ? manifest.projects : [] };
  }

  const response = await fetch(manifest.catalog.path, { cache: 'no-store' });
  if (!response.ok) throw new Error('Library catalog is unavailable');
  const data = await response.arrayBuffer();
  const catalog = await decryptJson(key, manifest.catalog.iv, data, 'library-catalog-v3');
  return { key, catalog, projects: Array.isArray(catalog.projects) ? catalog.projects : [] };
}

export async function decryptCatalogWithKey(manifest, key) {
  const response = await fetch(manifest.catalog.path, { cache: 'no-store' });
  if (!response.ok) throw new Error('Library catalog is unavailable');
  const data = await response.arrayBuffer();
  const catalog = await decryptJson(key, manifest.catalog.iv, data, 'library-catalog-v3');
  return catalog;
}

export async function decryptThumbnail(key, project) {
  const response = await fetch(project.thumbnail.path, { cache: 'force-cache' });
  if (!response.ok) throw new Error('Thumbnail is unavailable');
  const data = await response.arrayBuffer();
  const plain = await decryptBytes(key, project.thumbnail.iv, data, `${project.id}/thumbnail`);
  return new Blob([plain], { type: 'image/jpeg' });
}

export function isEncryptedCatalog(manifest) {
  return Boolean(manifest?.catalog?.path && manifest?.catalog?.iv);
}

export { verifyKey };
