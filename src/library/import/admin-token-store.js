import { KEYS, idbDelete, idbGet, idbPut } from '../../security/idb.js';

const CACHE_KEY = 'adminTokenKey';

/**
 * Caches only the derived, non-extractable AES-GCM key for this browser. The
 * passphrase and the token are never stored here. A key is valid for one salt;
 * a new save uses a new salt, so a stale key is ignored.
 */
export async function loadCachedAdminTokenKey(salt) {
  try {
    const stored = await idbGet(KEYS, CACHE_KEY);
    if (!stored || stored.salt !== salt || !stored.key) return null;
    return stored.key;
  } catch {
    return null;
  }
}

export async function saveCachedAdminTokenKey(key, salt) {
  try {
    await idbPut(KEYS, CACHE_KEY, { key, salt });
  } catch {
    // The token still works for this session; only the convenience cache is lost.
  }
}

export async function clearCachedAdminTokenKey() {
  try {
    await idbDelete(KEYS, CACHE_KEY);
  } catch {
    // Nothing to clear.
  }
}
