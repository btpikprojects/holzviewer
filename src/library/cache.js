import { FILES, idbClear, idbDelete, idbGet, idbPut, openDb } from '../security/idb.js';

export function cacheKey(project, file) {
  const meta = typeof file === 'string' ? { path: file, iv: null } : file;
  return `${project.version || 'v1'}|${meta.path}|${meta.iv || 'none'}`;
}

export async function getCachedBlob(project, file) {
  try {
    return await idbGet(FILES, cacheKey(project, file));
  } catch {
    return null;
  }
}

export async function putCachedBlob(project, file, blob) {
  try {
    await idbPut(FILES, cacheKey(project, file), blob);
  } catch (error) {
    console.warn('Could not cache a project file', error);
  }
}

export async function deleteCachedBlob(project, file) {
  try {
    await idbDelete(FILES, cacheKey(project, file));
  } catch {
    // A cache miss is not fatal.
  }
}

export async function clearCache() {
  try {
    await idbClear(FILES);
  } catch {
    // IndexedDB may be unavailable.
  }
}

export async function pruneCache(projects) {
  try {
    const db = await openDb();
    const valid = new Set();
    for (const project of projects) {
      for (const file of project.files || []) {
        if (file && typeof file === 'object') valid.add(cacheKey(project, file));
      }
    }

    await new Promise((resolve) => {
      const tx = db.transaction(FILES, 'readwrite');
      const store = tx.objectStore(FILES);
      const request = store.openKeyCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (!valid.has(cursor.key)) store.delete(cursor.key);
        cursor.continue();
      };
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  } catch (error) {
    console.warn('Could not prune the library cache', error);
  }
}
