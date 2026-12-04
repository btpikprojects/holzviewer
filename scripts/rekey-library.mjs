import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  decryptBytes,
  decryptJson,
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

const backupRoot = process.env.LIBRARY_BACKUP_DIR || '..';
const backup = join(backupRoot, `library-rekey-backup-${Date.now()}`);
await cp(root, backup, { recursive: true });
console.log(`Backup written to ${backup}`);

const manifestPath = join(root, 'projects.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
if (manifest.version !== 3 || !manifest.catalog) {
  throw new Error('rekey-library requires a v3 manifest');
}

const oldKey = await deriveKey(oldPassword, manifest.encryption);
if (!(await verifyKey(oldKey, manifest.encryption))) {
  throw new Error('Old password does not unlock the library');
}

const catalogBytes = await readFile(manifest.catalog.path);
const catalog = await decryptJson(oldKey, manifest.catalog.iv, catalogBytes, 'library-catalog-v3');

const salt = randomBytes(16);
const iterations = 600000;
const newConfig = { salt: toBase64(salt), iterations };
const newKey = await deriveKey(newPassword, newConfig);
const check = await encryptBytes(newKey, textBytes('holzviewer-check-v1'), 'library-check');

for (const project of catalog.projects) {
  const thumbBytes = await readFile(project.thumbnail.path);
  const thumbPlain = await decryptBytes(oldKey, project.thumbnail.iv, thumbBytes, `${project.id}/thumbnail`);
  const nextThumb = await encryptBytes(newKey, thumbPlain, `${project.id}/thumbnail`);
  await writeFile(project.thumbnail.path, nextThumb.data);
  project.thumbnail.iv = nextThumb.iv;

  for (const file of project.files) {
    const bytes = await readFile(file.path);
    const plain = await decryptBytes(oldKey, file.iv, bytes, `${project.id}/${file.name}`);
    const next = await encryptBytes(newKey, plain, `${project.id}/${file.name}`);
    await writeFile(file.path, next.data);
    file.iv = next.iv;
  }
}

const nextCatalog = await encryptJson(newKey, catalog, 'library-catalog-v3');
await writeFile(manifest.catalog.path, nextCatalog.data);
manifest.catalog.iv = nextCatalog.iv;
manifest.encryption = {
  kdf: 'PBKDF2-SHA256',
  iterations,
  salt: newConfig.salt,
  check: { iv: check.iv, data: toBase64(check.data) },
};
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

console.log(`Rekeyed ${catalog.projects.length} projects`);
