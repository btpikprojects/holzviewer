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
    result = await new Response(result.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
  }
  return new File([result], meta.name, { type: mimeType(meta.name) });
}

export async function fetchProjectBlob(project, meta) {
  let blob = await getCachedBlob(project, meta);
  if (blob) return blob;

  const response = await fetch(meta.path, { cache: 'no-store' });
  if (!response.ok) throw new Error('Failed to fetch ' + meta.path);
  blob = await response.blob();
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

  const files = [];
  for (let index = 0; index < metas.length; index += 1) {
    const meta = metas[index];
    let blob = await getCachedBlob(project, meta);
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
