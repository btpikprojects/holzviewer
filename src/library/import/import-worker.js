import { toBase64 } from '../../security/crypto.js';
import { encryptImportFile } from './import-crypto.js';

self.onmessage = async (event) => {
  const { id, key, projectId, projectDir, index, file } = event.data ?? {};

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { meta, data } = await encryptImportFile(key, {
      projectId,
      projectDir,
      index,
      name: file.name,
      bytes,
      size: bytes.byteLength,
    });
    self.postMessage({ id, meta, base64: toBase64(data) });
  } catch (error) {
    self.postMessage({
      id,
      error: {
        code: error?.code ?? 'ENCRYPTION_FAILED',
        message: error?.message ?? String(error),
      },
    });
  }
};
