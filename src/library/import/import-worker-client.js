import { toBase64 } from '../../security/crypto.js';
import { LibraryImportError } from './import-errors.js';
import { encryptImportFile } from './import-crypto.js';

export function createMainThreadEncryptor(key) {
  return async ({ projectId, projectDir, index, file }) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { meta, data } = await encryptImportFile(key, {
      projectId,
      projectDir,
      index,
      name: file.name,
      bytes,
      size: bytes.byteLength,
    });
    return { meta, base64: toBase64(data) };
  };
}

function defaultWorkerFactory() {
  return new Worker(new URL('./import-worker.js', import.meta.url), { type: 'module' });
}

/**
 * Creates a small worker pool that encrypts imported files off the main thread.
 *
 * The CryptoKey is structured-cloned to every worker, never transferred, so the
 * page keeps a usable key for the catalog and thumbnail. When workers are not
 * available, or a worker cannot be spawned, every file is encrypted on the main
 * thread instead.
 */
export function createImportWorkerPool({
  key,
  concurrency = 2,
  workerFactory = defaultWorkerFactory,
}) {
  const limit = Math.max(1, Math.floor(Number(concurrency)) || 1);
  const encryptOnMainThread = createMainThreadEncryptor(key);
  const queue = [];
  const pending = new Map();
  const workers = [];
  let nextId = 1;
  let started = false;
  let useMainThread = typeof Worker === 'undefined';
  let draining = false;
  let terminated = false;

  function start() {
    if (started) return;
    started = true;
    if (useMainThread) return;

    try {
      for (let index = 0; index < limit; index += 1) workers.push(spawnWorker());
    } catch {
      stopWorkers();
      useMainThread = true;
    }
  }

  function spawnWorker() {
    const worker = workerFactory();
    worker.addEventListener('message', (event) => onMessage(worker, event.data));
    worker.addEventListener('error', () => onWorkerError(worker));
    return worker;
  }

  function onMessage(worker, message) {
    worker.jobId = null;
    const job = pending.get(message?.id);
    if (job) {
      pending.delete(message.id);
      if (message.error) {
        job.reject(new LibraryImportError(
          message.error.code ?? 'ENCRYPTION_FAILED',
          message.error.message ?? 'The import worker could not encrypt the file.',
        ));
      } else {
        job.resolve({ meta: message.meta, base64: message.base64 });
      }
    }
    pump();
  }

  function onWorkerError(worker) {
    removeWorker(worker);
    const job = worker.jobId == null ? null : pending.get(worker.jobId);
    if (job) {
      pending.delete(worker.jobId);
      job.reject(new LibraryImportError(
        'ENCRYPTION_FAILED',
        'The import worker stopped unexpectedly.',
      ));
    }
    if (workers.length === 0) useMainThread = true;
    pump();
  }

  function pump() {
    if (terminated) return;
    start();

    if (useMainThread) {
      drainMainThread();
      return;
    }

    while (queue.length > 0) {
      const worker = workers.find((candidate) => candidate.jobId == null);
      if (!worker) break;
      const job = queue.shift();
      const id = nextId;
      nextId += 1;
      worker.jobId = id;
      pending.set(id, job);
      worker.postMessage({
        id,
        key,
        projectId: job.request.projectId,
        projectDir: job.request.projectDir,
        index: job.request.index,
        file: job.request.file,
      });
    }
  }

  async function drainMainThread() {
    if (draining) return;
    draining = true;

    try {
      while (queue.length > 0 && !terminated) {
        const job = queue.shift();
        try {
          job.resolve(await encryptOnMainThread(job.request));
        } catch (error) {
          job.reject(error);
        }
      }
    } finally {
      draining = false;
    }
  }

  function removeWorker(worker) {
    worker.terminate?.();
    const index = workers.indexOf(worker);
    if (index !== -1) workers.splice(index, 1);
  }

  function stopWorkers() {
    for (const worker of workers.splice(0)) worker.terminate?.();
  }

  function encryptFile(request) {
    if (terminated) {
      return Promise.reject(new LibraryImportError(
        'CANCELLED',
        'The import worker pool has been terminated.',
      ));
    }

    return new Promise((resolve, reject) => {
      queue.push({ request, resolve, reject });
      pump();
    });
  }

  function terminate() {
    if (terminated) return;
    terminated = true;

    for (const job of queue.splice(0)) {
      job.reject(new LibraryImportError(
        'CANCELLED',
        'The import worker pool has been terminated.',
      ));
    }
    for (const job of pending.values()) {
      job.reject(new LibraryImportError(
        'CANCELLED',
        'The import worker pool has been terminated.',
      ));
    }
    pending.clear();
    stopWorkers();
  }

  return { encryptFile, terminate };
}
