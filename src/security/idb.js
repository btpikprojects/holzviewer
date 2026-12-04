const DB_NAME = 'holzviewer-library';
const DB_VERSION = 2;
const FILES = 'files';
const KEYS = 'keys';

let dbPromise = null;

export function openDb() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (db.objectStoreNames.contains(FILES)) db.deleteObjectStore(FILES);
      if (db.objectStoreNames.contains(KEYS)) db.deleteObjectStore(KEYS);
      db.createObjectStore(FILES);
      db.createObjectStore(KEYS);
    };
    request.onblocked = () => reject(new Error('IndexedDB upgrade is blocked. Close other tabs.'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error || new Error('IndexedDB error'));
  }).catch((error) => {
    dbPromise = null;
    throw error;
  });

  return dbPromise;
}

export function idbRequest(storeName, mode, action) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = action(tx.objectStore(storeName));
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
  }));
}

export const idbGet = (storeName, key) => idbRequest(storeName, 'readonly', (store) => store.get(key));
export const idbPut = (storeName, key, value) => idbRequest(storeName, 'readwrite', (store) => store.put(value, key));
export const idbDelete = (storeName, key) => idbRequest(storeName, 'readwrite', (store) => store.delete(key));
export const idbClear = (storeName) => idbRequest(storeName, 'readwrite', (store) => store.clear());

export { FILES, KEYS };
