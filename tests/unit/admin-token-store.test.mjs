import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearCachedAdminTokenKey,
  loadCachedAdminTokenKey,
  saveCachedAdminTokenKey,
} from '../../src/library/import/admin-token-store.js';

test('the key cache degrades gracefully without IndexedDB', async () => {
  assert.equal(await loadCachedAdminTokenKey('salt'), null);
  await saveCachedAdminTokenKey({ type: 'secret' }, 'salt');
  await clearCachedAdminTokenKey();
});
