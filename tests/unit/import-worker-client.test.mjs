import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptBytes,
  deriveKey,
  fromBase64,
  randomBytes,
  textBytes,
  toBase64,
} from '../../src/security/crypto.js';
import {
  createImportWorkerPool,
  createMainThreadEncryptor,
} from '../../src/library/import/import-worker-client.js';

const key = await deriveKey('worker-test', {
  salt: toBase64(randomBytes(16)),
  iterations: 1000,
});

const PROJECT_ID = 'imported-1000-0000000000000000';
const PROJECT_DIR = 'p-0000000000000000';

function modelFile() {
  return new File([textBytes('<COLLADA>house</COLLADA>')], 'house.dae', {
    type: 'model/vnd.collada+xml',
  });
}

async function decryptFile(key, result, fileName) {
  const bytes = fromBase64(result.base64);
  const plain = await decryptBytes(key, result.meta.iv, bytes, `${PROJECT_ID}/${fileName}`);
  return new TextDecoder().decode(
    await new Response(
      new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer(),
  );
}

test('createMainThreadEncryptor returns encrypted bytes and file metadata', async () => {
  const encryptFile = createMainThreadEncryptor(key);
  const result = await encryptFile({
    projectId: PROJECT_ID,
    projectDir: PROJECT_DIR,
    index: 3,
    file: modelFile(),
  });

  assert.equal(result.meta.name, 'house.dae');
  assert.equal(result.meta.path, `library/${PROJECT_DIR}/003.bin`);
  assert.equal(result.meta.encoding, 'gzip');
  assert.ok(result.meta.iv);
  assert.equal(typeof result.base64, 'string');

  const encrypted = fromBase64(result.base64);
  assert.notDeepEqual(encrypted, textBytes('<COLLADA>house</COLLADA>'));
  assert.equal(
    new TextDecoder().decode(encrypted).includes('COLLADA'),
    false,
    'encrypted base64 must not contain plaintext',
  );
  assert.equal(await decryptFile(key, result, 'house.dae'), '<COLLADA>house</COLLADA>');
});

test('createImportWorkerPool dispatches files to workers and resolves their replies', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  Object.defineProperty(globalThis, 'Worker', {
    value: function Worker() {},
    configurable: true,
    writable: true,
  });

  const posted = [];
  const spawned = [];
  const workerFactory = () => {
    const worker = {
      jobId: null,
      addEventListener(type, handler) {
        worker[type] = handler;
      },
      postMessage(message) {
        posted.push(message);
        queueMicrotask(() => worker.message({
          data: {
            id: message.id,
            meta: { path: `library/${message.projectDir}/000.bin` },
            base64: 'AAAA',
          },
        }));
      },
      terminate() {},
    };
    spawned.push(worker);
    return worker;
  };

  const pool = createImportWorkerPool({ key, concurrency: 2, workerFactory });

  try {
    const results = await Promise.all([
      pool.encryptFile({
        projectId: PROJECT_ID,
        projectDir: PROJECT_DIR,
        index: 0,
        file: modelFile(),
      }),
      pool.encryptFile({
        projectId: PROJECT_ID,
        projectDir: PROJECT_DIR,
        index: 1,
        file: modelFile(),
      }),
    ]);

    assert.equal(spawned.length, 2);
    assert.equal(posted.length, 2);
    assert.deepEqual(posted.map((message) => message.id), [1, 2]);
    assert.equal(posted[0].key, key);
    assert.equal(posted[0].file.name, 'house.dae');
    assert.deepEqual(results.map((result) => result.base64), ['AAAA', 'AAAA']);
    assert.equal(results[0].meta.path, `library/${PROJECT_DIR}/000.bin`);
  } finally {
    pool.terminate();
    if (descriptor) Object.defineProperty(globalThis, 'Worker', descriptor);
    else delete globalThis.Worker;
  }
});

test('createImportWorkerPool retries an asynchronous worker failure on the main thread', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  Object.defineProperty(globalThis, 'Worker', {
    value: function Worker() {},
    configurable: true,
    writable: true,
  });

  let factoryCalls = 0;
  const pool = createImportWorkerPool({
    key,
    concurrency: 1,
    workerFactory: () => {
      factoryCalls += 1;
      const worker = {
        jobId: null,
        addEventListener(type, handler) {
          worker[type] = handler;
        },
        postMessage() {
          queueMicrotask(() => worker.error());
        },
        terminate() {},
      };
      return worker;
    },
  });

  try {
    const result = await pool.encryptFile({
      projectId: PROJECT_ID,
      projectDir: PROJECT_DIR,
      index: 2,
      file: modelFile(),
    });

    assert.equal(factoryCalls, 1);
    assert.equal(result.meta.path, `library/${PROJECT_DIR}/002.bin`);
    assert.equal(await decryptFile(key, result, 'house.dae'), '<COLLADA>house</COLLADA>');
  } finally {
    pool.terminate();
    if (descriptor) Object.defineProperty(globalThis, 'Worker', descriptor);
    else delete globalThis.Worker;
  }
});

test('createImportWorkerPool falls back to the main thread when the factory throws', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  Object.defineProperty(globalThis, 'Worker', {
    value: function Worker() {},
    configurable: true,
    writable: true,
  });

  let factoryCalls = 0;
  const pool = createImportWorkerPool({
    key,
    concurrency: 2,
    workerFactory: () => {
      factoryCalls += 1;
      throw new Error('workers unavailable');
    },
  });

  try {
    const result = await pool.encryptFile({
      projectId: PROJECT_ID,
      projectDir: PROJECT_DIR,
      index: 0,
      file: modelFile(),
    });

    assert.equal(factoryCalls, 1);
    assert.equal(result.meta.path, `library/${PROJECT_DIR}/000.bin`);
    assert.equal(await decryptFile(key, result, 'house.dae'), '<COLLADA>house</COLLADA>');
  } finally {
    pool.terminate();
    if (descriptor) Object.defineProperty(globalThis, 'Worker', descriptor);
    else delete globalThis.Worker;
  }
});

test('createImportWorkerPool falls back when Worker is unavailable', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  Object.defineProperty(globalThis, 'Worker', {
    value: undefined,
    configurable: true,
    writable: true,
  });

  const pool = createImportWorkerPool({ key });

  try {
    const result = await pool.encryptFile({
      projectId: PROJECT_ID,
      projectDir: PROJECT_DIR,
      index: 1,
      file: modelFile(),
    });

    assert.equal(result.meta.path, `library/${PROJECT_DIR}/001.bin`);
    assert.equal(await decryptFile(key, result, 'house.dae'), '<COLLADA>house</COLLADA>');
  } finally {
    pool.terminate();
    if (descriptor) Object.defineProperty(globalThis, 'Worker', descriptor);
    else delete globalThis.Worker;
  }
});
