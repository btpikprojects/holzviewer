import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  decryptBytes,
  decryptJson,
  deriveKey,
  encryptBytes,
  randomBytes,
  textBytes,
  toBase64,
  verifyKey,
} from '../../src/security/crypto.js';

test('v2 library migration produces a v3 catalog and opaque paths', async () => {
  const work = await mkdtemp(join(tmpdir(), 'holzviewer-migrate-'));
  const library = join(work, 'library');
  const oldDir = join(library, 'fixture');
  await mkdir(oldDir, { recursive: true });

  const oldConfig = { salt: toBase64(randomBytes(16)), iterations: 1000 };
  const oldKey = await deriveKey('old-password', oldConfig);
  const fileBytes = textBytes('hello model');
  const encryptedFile = await encryptBytes(oldKey, fileBytes, 'fixture/file.txt');
  await writeFile(join(oldDir, '000.bin'), encryptedFile.data);
  const thumbBytes = textBytes('thumbnail');
  await writeFile(join(oldDir, 'thumb.jpg'), thumbBytes);

  const check = await encryptBytes(oldKey, textBytes('holzviewer-check-v1'), 'library-check');
  const v2 = {
    version: 2,
    encryption: {
      kdf: 'PBKDF2-SHA256',
      iterations: 1000,
      salt: oldConfig.salt,
      check: { iv: check.iv, data: toBase64(check.data) },
    },
    projects: [{
      id: 'fixture',
      name: 'Fixture',
      version: 'v1',
      thumbnail: 'library/fixture/thumb.jpg',
      files: [{
        name: 'file.txt',
        path: 'library/fixture/000.bin',
        iv: encryptedFile.iv,
        encoding: 'identity',
        size: fileBytes.length,
      }],
    }],
  };
  await writeFile(join(library, 'projects.json'), JSON.stringify(v2));

  execFileSync(process.execPath, [join(process.cwd(), 'scripts/migrate-library.mjs')], {
    cwd: work,
    env: {
      ...process.env,
      LIBRARY_OLD_PASSWORD: 'old-password',
      LIBRARY_NEW_PASSWORD: 'new-password',
      LIBRARY_ROOT: 'library',
      LIBRARY_BACKUP_DIR: join(work, 'backup'),
    },
    stdio: 'pipe',
  });

  const manifest = JSON.parse(await readFile(join(library, 'projects.json'), 'utf8'));
  assert.equal(manifest.version, 3);
  assert.equal(manifest.projects, undefined);
  assert.equal(manifest.catalog.path, 'library/catalog.bin');

  const newKey = await deriveKey('new-password', manifest.encryption);
  assert.equal(await verifyKey(newKey, manifest.encryption), true);
  const catalog = await decryptJson(
    newKey,
    manifest.catalog.iv,
    await readFile(join(work, 'library/catalog.bin')),
    'library-catalog-v3',
  );
  const project = catalog.projects[0];
  assert.equal(project.name, 'Fixture');
  assert.match(project.thumbnail.path, /^library\/p-[0-9a-f]+\/thumb\.bin$/);
  assert.match(project.files[0].path, /^library\/p-[0-9a-f]+\/000\.bin$/);
  assert.deepEqual(
    Buffer.from(await decryptBytes(
      newKey,
      project.files[0].iv,
      await readFile(join(work, project.files[0].path)),
      'fixture/file.txt',
    )),
    Buffer.from(fileBytes),
  );

  await rm(work, { recursive: true, force: true });
});
