const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function toBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export function fromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function toBase64Url(bytes) {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function fromBase64Url(value) {
  const text = String(value || '').trim();
  if (!/^[A-Za-z0-9_-]+$/.test(text)) throw new Error('Invalid base64url value');
  const padded = text.replace(/-/g, '+').replace(/_/g, '/')
    .padEnd(Math.ceil(text.length / 4) * 4, '=');
  return fromBase64(padded);
}

export function randomBytes(length) {
  return crypto.getRandomValues(new Uint8Array(length));
}

export function textBytes(value) {
  return textEncoder.encode(value);
}

export function textValue(bytes) {
  return textDecoder.decode(bytes);
}

export async function deriveKey(password, config) {
  if (!crypto?.subtle) throw new Error('Web Crypto is unavailable');
  const baseKey = await crypto.subtle.importKey(
    'raw',
    textBytes(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: fromBase64(config.salt),
      iterations: config.iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    true,
    ['decrypt', 'encrypt'],
  );
}

/**
 * Exports the raw AES key so it can be embedded in a view-only link fragment.
 */
export async function exportRawKey(key) {
  const raw = await crypto.subtle.exportKey('raw', key);
  const bytes = new Uint8Array(raw);
  if (bytes.length !== 32) throw new Error('Unexpected AES key length');
  return bytes;
}

/**
 * Imports a raw AES key with decrypt-only permissions. View-only links use
 * this so nothing in that tab can encrypt or write library data.
 */
export async function importDecryptKey(raw) {
  const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw || []);
  if (bytes.length !== 32) throw new Error('Unexpected AES key length');
  return crypto.subtle.importKey(
    'raw',
    bytes,
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  );
}

export async function verifyKey(key, config) {
  if (!config?.check) return false;
  try {
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: fromBase64(config.check.iv),
        additionalData: textBytes('library-check'),
        tagLength: 128,
      },
      key,
      fromBase64(config.check.data),
    );
    return textValue(plain) === 'holzviewer-check-v1';
  } catch {
    return false;
  }
}

export async function encryptBytes(key, bytes, additionalData) {
  const iv = randomBytes(12);
  const data = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: textBytes(additionalData),
      tagLength: 128,
    },
    key,
    bytes,
  );
  return { iv: toBase64(iv), data: new Uint8Array(data) };
}

export async function decryptBytes(key, iv, data, additionalData) {
  const plain = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: fromBase64(iv),
      additionalData: textBytes(additionalData),
      tagLength: 128,
    },
    key,
    data,
  );
  return new Uint8Array(plain);
}

export async function encryptJson(key, value, additionalData) {
  return encryptBytes(key, textBytes(JSON.stringify(value)), additionalData);
}

export async function decryptJson(key, iv, data, additionalData) {
  const plain = await decryptBytes(key, iv, data, additionalData);
  return JSON.parse(textValue(plain));
}
