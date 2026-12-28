import {
  decryptJson,
  deriveKey,
  encryptJson,
  fromBase64,
  randomBytes,
  toBase64,
} from '../../security/crypto.js';

export const ADMIN_TOKEN_PATH = 'library/admin-token.json';
export const ADMIN_TOKEN_AAD = 'library-admin-token-v1';
export const AUTO_TOKEN_AAD = 'library-admin-token-auto-v1';
export const ADMIN_TOKEN_ITERATIONS = 600000;
export const MIN_ADMIN_PASSPHRASE_LENGTH = 12;

const KDF = 'PBKDF2-SHA256';

export function isAdminTokenRecord(value) {
  if (!value || typeof value !== 'object') return false;
  if (value.version !== 1 && value.version !== 2) return false;
  if (value.kdf !== KDF) return false;
  if (!Number.isInteger(value.iterations) || value.iterations <= 0) return false;
  if (!['salt', 'iv', 'data'].every(
    (key) => typeof value[key] === 'string' && value[key].length > 0,
  )) return false;

  // The format fixes the salt and IV sizes, so a record that decodes to other
  // lengths is damaged rather than merely unreadable with this passphrase.
  try {
    if (fromBase64(value.salt).length !== 16) return false;
    if (fromBase64(value.iv).length !== 12) return false;
    if (fromBase64(value.data).length === 0) return false;

    if (value.version === 2) {
      const auto = value.auto;
      if (!auto || typeof auto !== 'object') return false;
      if (typeof auto.iv !== 'string' || typeof auto.data !== 'string') return false;
      if (fromBase64(auto.iv).length !== 12) return false;
      if (fromBase64(auto.data).length === 0) return false;
    }
  } catch {
    return false;
  }

  return true;
}

/**
 * Encrypts a GitHub token with a passphrase that is separate from the library
 * password. The returned record is safe to commit: it holds only the KDF
 * parameters, the salt, the IV and the AES-GCM ciphertext.
 */
export async function createAdminTokenRecord({
  token,
  passphrase,
  libraryKey,
  iterations = ADMIN_TOKEN_ITERATIONS,
  random = randomBytes,
} = {}) {
  const normalizedToken = typeof token === 'string' ? token.trim() : '';
  if (!normalizedToken) throw new Error('A GitHub token is required.');
  if (typeof passphrase !== 'string' || passphrase.length < MIN_ADMIN_PASSPHRASE_LENGTH) {
    throw new Error(
      `The admin passphrase must be at least ${MIN_ADMIN_PASSPHRASE_LENGTH} characters.`,
    );
  }
  if (!libraryKey) {
    throw new Error('The library key is required to save the token for library users.');
  }

  const salt = toBase64(random(16));
  const key = await deriveKey(passphrase, { salt, iterations });
  const encrypted = await encryptJson(key, { token: normalizedToken }, ADMIN_TOKEN_AAD);
  const auto = await encryptJson(libraryKey, { token: normalizedToken }, AUTO_TOKEN_AAD);

  return {
    key,
    record: {
      version: 2,
      kdf: KDF,
      iterations,
      salt,
      iv: encrypted.iv,
      data: toBase64(encrypted.data),
      auto: {
        iv: auto.iv,
        data: toBase64(auto.data),
      },
    },
  };
}

export async function decryptAdminTokenRecord(record, key) {
  if (!isAdminTokenRecord(record)) {
    throw new Error('The saved admin token file is not valid.');
  }
  const value = await decryptJson(key, record.iv, fromBase64(record.data), ADMIN_TOKEN_AAD);
  const token = typeof value?.token === 'string' ? value.token.trim() : '';
  if (!token) throw new Error('The saved admin token file is empty.');
  return token;
}

export async function readAdminTokenRecord(record, passphrase) {
  if (!isAdminTokenRecord(record)) {
    throw new Error('The saved admin token file is not valid.');
  }
  if (typeof passphrase !== 'string' || !passphrase) {
    throw new Error('The admin passphrase is required.');
  }
  const key = await deriveKey(passphrase, {
    salt: record.salt,
    iterations: record.iterations,
  });
  return { key, token: await decryptAdminTokenRecord(record, key) };
}

/**
 * Decrypts the copy that is encrypted with the unlocked library key. This copy
 * powers automatic imports for every library user; it is never rendered.
 */
export async function decryptAutoAdminToken(record, libraryKey) {
  if (!isAdminTokenRecord(record) || record.version !== 2 || !record.auto) {
    throw new Error('The saved admin token file has no automatic copy.');
  }
  if (!libraryKey) throw new Error('The library key is required.');
  const value = await decryptJson(
    libraryKey,
    record.auto.iv,
    fromBase64(record.auto.data),
    AUTO_TOKEN_AAD,
  );
  const token = typeof value?.token === 'string' ? value.token.trim() : '';
  if (!token) throw new Error('The saved admin token file is empty.');
  return token;
}

const RAW_LIBRARY_BASE = 'https://raw.githubusercontent.com/btpikprojects/holzviewer/main/';

/**
 * On GitHub Pages the deployed copy can keep serving a stale file for up to
 * ten minutes after the token is replaced. Raw GitHub updates immediately, so
 * on the deployed site it is tried first and the Pages path stays a fallback.
 */
function tokenRecordUrls(cacheBust, hostname) {
  const relative = `${ADMIN_TOKEN_PATH}?ts=${encodeURIComponent(cacheBust)}`;
  if (!/(^|\.)github\.io$/i.test(String(hostname || ''))) return [relative];
  const raw = `${RAW_LIBRARY_BASE}${ADMIN_TOKEN_PATH}?ts=${encodeURIComponent(cacheBust)}`;
  return [raw, relative];
}

/**
 * Reads the public record from the site itself. The cache-busting query makes a
 * freshly committed file visible before the CDN would otherwise refresh it.
 */
export async function fetchAdminTokenRecord({
  fetchImpl = fetch,
  cacheBust = Date.now(),
  hostname = globalThis.location?.hostname,
} = {}) {
  const urls = tokenRecordUrls(cacheBust, hostname);
  let lastError = null;

  for (let index = 0; index < urls.length; index += 1) {
    const url = urls[index];
    const last = index === urls.length - 1;
    let response;
    try {
      response = await fetchImpl(url, { cache: 'no-store' });
    } catch (error) {
      lastError = error;
      if (!last) continue;
      throw error;
    }

    if (response?.status === 404) {
      if (last) return null;
      continue;
    }
    if (response && response.ok === false) {
      const error = new Error('The saved token file is unavailable.');
      error.status = response.status;
      lastError = error;
      if (!last) continue;
      throw error;
    }

    try {
      return await response.json();
    } catch (error) {
      lastError = error;
      if (!last) continue;
      throw error;
    }
  }

  throw lastError || new Error('The saved token file is unavailable.');
}
