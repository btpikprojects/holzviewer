import {
  encryptBytes,
  encryptJson,
  randomBytes,
} from '../../security/crypto.js';
import { LibraryImportError } from './import-errors.js';

const GZIP_TEXT_EXTENSIONS = new Set(['dae', 'obj', 'mtl', 'xml']);
const CATALOG_AAD = 'library-catalog-v3';

export function createImportIdentity({ now = Date.now(), random = randomBytes } = {}) {
  const timestamp = Number(now());
  return {
    projectId: `imported-${timestamp}-${hex(random(8))}`,
    projectDir: `p-${hex(random(8))}`,
    version: String(timestamp),
  };
}

export function isGzipTextFile(name) {
  const match = /\.([^./\\]+)$/.exec(String(name ?? ''));
  return Boolean(match) && GZIP_TEXT_EXTENSIONS.has(match[1].toLowerCase());
}

export async function gzipForImport(bytes) {
  const source = toBytes(bytes);
  if (typeof CompressionStream !== 'function') {
    return { bytes: source, encoding: 'identity' };
  }

  try {
    const stream = new Blob([source]).stream().pipeThrough(new CompressionStream('gzip'));
    const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
    return { bytes: compressed, encoding: 'gzip' };
  } catch {
    return { bytes: source, encoding: 'identity' };
  }
}

export async function encryptImportFile(key, {
  projectId,
  projectDir,
  index,
  name,
  bytes,
  size,
}) {
  const source = toBytes(bytes);
  const prepared = isGzipTextFile(name)
    ? await gzipForImport(source)
    : { bytes: source, encoding: 'identity' };
  const encrypted = await encryptBytes(key, prepared.bytes, `${projectId}/${name}`);

  return {
    meta: {
      name,
      path: `library/${projectDir}/${String(index).padStart(3, '0')}.bin`,
      iv: encrypted.iv,
      encoding: prepared.encoding,
      size: size ?? source.length,
    },
    data: encrypted.data,
  };
}

export async function encryptImportThumbnail(key, { projectId, projectDir, blob }) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const encrypted = await encryptBytes(key, bytes, `${projectId}/thumbnail`);

  return {
    meta: {
      path: `library/${projectDir}/thumb.bin`,
      iv: encrypted.iv,
    },
    data: encrypted.data,
  };
}

export function buildProjectEntry({ projectId, name, version, files = [], thumbnail }) {
  return {
    id: projectId,
    name,
    version,
    thumbnail: { ...thumbnail },
    files: files.map((file) => ({ ...file })),
  };
}

export function mergeCatalogProject(catalog, entry) {
  const projects = Array.isArray(catalog?.projects) ? catalog.projects : [];
  if (projects.some((project) => project.id === entry.id)) {
    throw new LibraryImportError(
      'DUPLICATE_PROJECT',
      `A project with the id "${entry.id}" already exists in the library.`,
      { projectId: entry.id },
    );
  }

  const paths = new Set();
  for (const project of projects) {
    for (const path of projectPaths(project)) paths.add(path);
  }
  for (const path of projectPaths(entry)) {
    if (paths.has(path)) {
      throw new LibraryImportError(
        'DUPLICATE_PATH',
        `The library already contains the path "${path}".`,
        { path },
      );
    }
    paths.add(path);
  }

  return { ...catalog, projects: [...projects, entry] };
}

export function encryptCatalogForImport(key, catalog) {
  return encryptJson(key, catalog, CATALOG_AAD);
}

export function buildImportManifest(manifest, catalogIv) {
  const next = deepClone(manifest);
  next.catalog = { ...(next.catalog || {}), iv: catalogIv };
  return next;
}

function projectPaths(project) {
  const paths = [];
  if (project?.thumbnail?.path) paths.push(project.thumbnail.path);
  for (const file of project?.files || []) {
    if (file?.path) paths.push(file.path);
  }
  return paths;
}

function toBytes(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  return new Uint8Array(value ?? []);
}

function hex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function deepClone(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}
