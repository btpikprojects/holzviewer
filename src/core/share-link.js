// Direct project links (`?project=<id>`), view-only links and clipboard helpers.
import { fromBase64Url, toBase64Url } from '../security/crypto.js';

const VIEW_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const VIEW_TOKEN_BYTES = 32;

export function buildProjectLink(href, projectId) {
  const url = new URL(href);
  const id = typeof projectId === 'string' ? projectId.trim() : '';
  if (id) url.searchParams.set('project', id);
  else url.searchParams.delete('project');
  url.hash = '';
  return url.href;
}

export function readProjectLink(search) {
  try {
    const raw = new URLSearchParams(search || '').get('project');
    const id = raw ? raw.trim() : '';
    return id || null;
  } catch {
    return null;
  }
}

export function requestedProjectId() {
  try {
    return readProjectLink(location.search);
  } catch {
    return null;
  }
}

/**
 * Encodes the raw AES library key as a compact base64url token for the URL
 * fragment. The fragment never reaches a server through the HTTP request.
 */
export function encodeViewToken(rawBytes) {
  if (!(rawBytes instanceof Uint8Array) || rawBytes.length !== VIEW_TOKEN_BYTES) {
    throw new Error('A view link requires a 256-bit library key');
  }
  return toBase64Url(rawBytes);
}

export function decodeViewToken(token) {
  const value = typeof token === 'string' ? token.trim() : '';
  if (!VIEW_TOKEN_PATTERN.test(value)) return null;
  try {
    const bytes = fromBase64Url(value);
    return bytes.length === VIEW_TOKEN_BYTES ? bytes : null;
  } catch {
    return null;
  }
}

/**
 * Builds a read-only project link: `?project=<id>#view=<base64url key>`.
 * The project parameter and any other query parameters are preserved.
 */
export function buildViewLink(href, projectId, viewToken) {
  const url = new URL(buildProjectLink(href, projectId));
  const token = typeof viewToken === 'string' ? viewToken.trim() : '';
  url.hash = token ? `view=${token}` : '';
  return url.href;
}

/**
 * Parses the hash fragment. Returns null when there is no `view` parameter,
 * otherwise `{ token, bytes }`; `bytes` is null when the token is malformed.
 */
export function parseViewHash(hash) {
  const raw = String(hash || '').replace(/^#/, '');
  if (!raw) return null;
  let params;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return null;
  }
  if (!params.has('view')) return null;
  const token = (params.get('view') || '').trim();
  const bytes = decodeViewToken(token);
  return { token: bytes ? token : '', bytes };
}

export function requestedViewLink() {
  try {
    return parseViewHash(location.hash);
  } catch {
    return null;
  }
}

/**
 * Keeps the address bar in sync with the loaded library project so the
 * current URL can be copied or bookmarked directly. Other query parameters
 * (for example `debug`) are preserved.
 */
export function syncProjectUrl(projectId) {
  try {
    const url = new URL(location.href);
    const id = typeof projectId === 'string' ? projectId.trim() : '';
    if (id) url.searchParams.set('project', id);
    else url.searchParams.delete('project');
    history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // History may be unavailable in embedded contexts.
  }
}

export async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to the selection-based copy below.
    }
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}
