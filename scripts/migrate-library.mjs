import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  decryptBytes,
  deriveKey,
  encryptBytes,
  encryptJson,
  randomBytes,
  textBytes,
  toBase64,
  verifyKey,
} from '../src/security/crypto.js';

const oldPassword = process.env.LIBRARY_OLD_PASSWORD;
const newPassword = process.env.LIBRARY_NEW_PASSWORD;
const root = process.env.LIBRARY_ROOT || 'library';

if (!oldPassword || !newPassword) {
  throw new Error('Set LIBRARY_OLD_PASSWORD and LIBRARY_NEW_PASSWORD');
}

const manifestPath = join(root, 'projects.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
if (!manifest.projects?.length) throw new Error('Only v2 project libraries can be migrated');

const oldKey = await deriveKey(oldPassword, manifest.encryption);
if (!(await verifyKey(oldKey, manifest.encryption))) {
  throw new Error('Old password does not unlock the library');
}

const salt = randomBytes(16);
const iterations = 600000;
const newConfig = { salt: toBase64(salt), iterations };
const newKey = await deriveKey(newPassword, newConfig);

const check = await encryptBytes(newKey, textBytes('holzviewer-check-v1'), 'library-check');
const catalogProjects = [];

for (const project of manifest.projects) {
  const hash = createHash('sha256').update(project.id).digest('hex').slice(0, 10);
  const projectDir = `p-${hash}`;
  const publicDir = join(root, projectDir);
  await mkdir(publicDir, { recursive: true });

  const files = [];
  const oldFiles = [...(project.files || [])].sort((a, b) => a.name.localeCompare(b.name));
  for (let index = 0; index < oldFiles.length; index += 1) {
    const meta = oldFiles[index];
    const encrypted = await readFile(meta.path);
    const plain = await decryptBytes(oldKey, meta.iv, encrypted, `${project.id}/${meta.name}`);
    const next = await encryptBytes(newKey, plain, `${project.id}/${meta.name}`);
    const fileName = `${String(index).padStart(3, '0')}.bin`;
    const outputPath = join(publicDir, fileName);
    await writeFile(outputPath, next.data);
    files.push({
      name: meta.name,
      path: `${root}/${projectDir}/${fileName}`,
      iv: next.iv,
      encoding: meta.encoding || 'identity',
      size: meta.size,
    });
  }

  const thumbBytes = await readFile(project.thumbnail);
  const thumb = await encryptBytes(newKey, thumbBytes, `${project.id}/thumbnail`);
  const thumbName = 'thumb.bin';
  await writeFile(join(publicDir, thumbName), thumb.data);

  catalogProjects.push({
    id: project.id,
    name: project.name,
    version: `${project.version || 'v1'}-v3`,
    thumbnail: {
      path: `${root}/${projectDir}/${thumbName}`,
      iv: thumb.iv,
    },
    files,
  });
}

const catalog = { version: 3, projects: catalogProjects };
const encryptedCatalog = await encryptJson(newKey, catalog, 'library-catalog-v3');
await writeFile(join(root, 'catalog.bin'), encryptedCatalog.data);

const nextManifest = {
  version: 3,
  encryption: {
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: newConfig.salt,
    check: { iv: check.iv, data: toBase64(check.data) },
  },
  catalog: {
    path: `${root}/catalog.bin`,
    iv: encryptedCatalog.iv,
  },
};
await writeFile(manifestPath, `${JSON.stringify(nextManifest, null, 2)}\n`, 'utf8');

for (const project of manifest.projects) {
  await rm(project.thumbnail, { force: true });
  const oldDir = join(root, project.id);
  try {
    const info = await stat(oldDir);
    if (info.isDirectory()) await rm(oldDir, { recursive: true, force: true });
  } catch {
    // Old directory may already be gone.
  }
}

// Remove stray old thumbnails and empty project directories from v2.
for (const entry of await readdir(root, { withFileTypes: true })) {
  if (!entry.isDirectory() || !/^(obertraubling|buseck)$/i.test(entry.name)) continue;
  await rm(join(root, entry.name), { recursive: true, force: true });
}

console.log(`Migrated ${catalogProjects.length} projects to ${root}/catalog.bin`);
