import { t } from '../ui/i18n.js';
import { decryptBytes } from '../security/crypto.js';
import { deleteCachedBlob, getCachedBlob, putCachedBlob } from './cache.js';

function mimeType(name) {
  const extension = name.split('.').pop().toLowerCase();
  return {
    dae: 'model/vnd.collada+xml',
    obj: 'text/plain',
    mtl: 'text/plain',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    tga: 'image/x-tga',
    bmp: 'image/bmp',
    gif: 'image/gif',
    avif: 'image/avif',
  }[extension] || 'application/octet-stream';
}

export async function decryptFile(key, project, meta, blob) {
  if (!meta.iv) {
    return new File([blob], meta.name, { type: mimeType(meta.name) });
  }

  const plain = await decryptBytes(
    key,
    meta.iv,
    await blob.arrayBuffer(),
    `${project.id}/${meta.name}`,
  );
  let result = new Blob([plain]);
  if (meta.encoding === 'gzip') {
    const decompressed = await new Response(
      result.stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer();
    result = new Blob([decompressed]);
  }
  return new File([result], meta.name, { type: mimeType(meta.name) });
}

const LIBRARY_CDN_BASE = 'https://cdn.jsdelivr.net/gh/btpikprojects/holzviewer@main/';

function fetchCandidates(path) {
  if (/^https?:/i.test(path)) return [path];
  const relative = path.replace(/^\/+/, '');
  const cdn = LIBRARY_CDN_BASE + relative;
  // Encrypted project files must match the current catalog IVs. The CDN's
  // @main cache can lag behind a library save, so always try the site's own
  // current copy first; the CDN remains a fallback.
  return [relative, cdn];
}

async function fetchBlobWithRetry(path, attempts = 2) {
  const candidates = fetchCandidates(path);
  let lastError = null;

  for (const url of candidates) {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      try {
        const response = await fetch(url, {
          cache: 'default',
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('Failed to fetch ' + url);
        const blob = await response.blob();
        clearTimeout(timer);
        return blob;
      } catch (error) {
        clearTimeout(timer);
        lastError = error;
      }
    }
  }

  throw lastError || new Error('Failed to fetch ' + path);
}

export async function fetchProjectBlob(project, meta) {
  let blob = await getCachedBlob(project, meta);
  if (blob) return blob;

  blob = await fetchBlobWithRetry(meta.path);
  await putCachedBlob(project, meta, blob);
  return blob;
}

function normalizeFile(file) {
  if (typeof file === 'string') {
    return { name: file.split('/').pop(), path: file, iv: null, encoding: 'identity' };
  }
  return file;
}

export async function loadProjectFiles(key, project, card, statusLabel) {
  const metas = Array.isArray(project.files) ? project.files.map(normalizeFile) : [];
  if (!metas.length) throw new Error('Project has no files');

  statusLabel.textContent = `${t('libraryDecrypting')} 0/${metas.length}`;

  const prefetched = new Map();
  const queue = [...metas].sort((a, b) => (
    Number(b.name.endsWith('.dae')) - Number(a.name.endsWith('.dae'))
  ));
  const workerCount = Math.min(4, queue.length);

  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (queue.length) {
      const meta = queue.shift();
      let blob = await getCachedBlob(project, meta);
      if (!blob) blob = await fetchProjectBlob(project, meta);
      prefetched.set(meta, blob);
    }
  }));

  const files = [];
  for (let index = 0; index < metas.length; index += 1) {
    const meta = metas[index];
    let blob = prefetched.get(meta) || await getCachedBlob(project, meta);
    if (!blob) {
      blob = await fetchProjectBlob(project, meta);
    }

    let file;
    try {
      file = await decryptFile(key, project, meta, blob);
    } catch (error) {
      await deleteCachedBlob(project, meta);
      blob = await fetchProjectBlob(project, meta);
      try {
        file = await decryptFile(key, project, meta, blob);
      } catch (retryError) {
        throw retryError;
      }
    }

    statusLabel.textContent = `${t('libraryDecrypting')} ${index + 1}/${metas.length}`;
    files.push(file);
  }

  return files;
}
