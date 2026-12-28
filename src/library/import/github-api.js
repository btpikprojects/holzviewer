import { fromBase64 } from '../../security/crypto.js';
import { LibraryImportError } from './import-errors.js';

export const GITHUB_OWNER = 'btpikprojects';
export const GITHUB_REPO = 'holzviewer';

/**
 * Tokens are frequently pasted with a `Bearer ` prefix, line breaks or
 * invisible characters from chat clients and password managers. GitHub answers
 * all of those with 401 "Bad credentials", so normalize the credential before
 * it is used anywhere. Tokens never contain whitespace, so it is safe to strip.
 */
export function normalizeGitHubToken(value) {
  return String(value ?? '')
    .trim()
    .replace(/^bearer\s+/i, '')
    .replace(/[\s\u200B-\u200D\uFEFF]+/g, '');
}

const API_ROOT = 'https://api.github.com';
const GITHUB_ACCEPT = 'application/vnd.github+json';
const API_VERSION = '2022-11-28';

const STATUS_ERRORS = {
  401: ['TOKEN_INVALID', 'The GitHub token is invalid or has expired.'],
  403: ['TOKEN_FORBIDDEN', 'The GitHub token cannot write to this repository.'],
  404: ['REPO_NOT_FOUND', 'The GitHub repository, branch or file was not found.'],
  409: ['REF_CONFLICT', 'The branch changed while the import was being published.'],
  413: ['FILE_TOO_LARGE', 'The file is too large for the GitHub contents API.'],
  429: ['RATE_LIMIT', 'The GitHub API rate limit was exceeded. Try again later.'],
};

export function createGitHubImportClient({
  token,
  fetchImpl = fetch,
  owner = GITHUB_OWNER,
  repo = GITHUB_REPO,
  branch = 'main',
} = {}) {
  const accessToken = normalizeGitHubToken(token);
  if (!accessToken) {
    throw new LibraryImportError('TOKEN_INVALID', 'A GitHub token is required.');
  }
  if (typeof fetchImpl !== 'function') {
    throw new LibraryImportError('GITHUB_ERROR', 'No fetch implementation is available.');
  }

  const repository = `/repos/${owner}/${repo}`;

  async function request(path, {
    method = 'GET',
    body,
    allowNotFound = false,
    conflictStatuses = [],
  } = {}) {
    const headers = {
      Authorization: `Bearer ${accessToken}`,
      Accept: GITHUB_ACCEPT,
      'X-GitHub-Api-Version': API_VERSION,
    };
    const init = { method, headers, cache: 'no-store' };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetchImpl(`${API_ROOT}${path}`, init);
    } catch (error) {
      if (error instanceof LibraryImportError) throw error;
      throw new LibraryImportError('GITHUB_ERROR', 'Could not reach the GitHub API.', {
        cause: redact(error?.message, accessToken),
      });
    }

    const data = await readJson(response);
    const ok = typeof response?.ok === 'boolean'
      ? response.ok
      : isSuccessStatus(response?.status);

    if (!ok) {
      if (allowNotFound && response?.status === 404) return null;
      throw statusError(response?.status, data, conflictStatuses);
    }
    return data;
  }

  function statusError(status, data, conflictStatuses = []) {
    const numericStatus = Number(status);
    const known = STATUS_ERRORS[numericStatus];
    const conflict = conflictStatuses.includes(numericStatus);
    let code = known ? known[0] : 'GITHUB_ERROR';
    if (conflict) code = 'REF_CONFLICT';
    let message;
    if (conflict) message = STATUS_ERRORS[409][1];
    else if (known) message = known[1];
    else message = `The GitHub API request failed with status ${status}.`;
    const details = { status: numericStatus };
    if (typeof data?.message === 'string' && data.message) {
      details.githubMessage = redact(data.message, accessToken);
    }
    return new LibraryImportError(code, message, details);
  }

  async function verify() {
    const data = await request(repository);
    const permissions = data?.permissions || {};
    if (!permissions.push && !permissions.admin && !permissions.maintain) {
      throw new LibraryImportError(
        'TOKEN_FORBIDDEN',
        'The GitHub token does not have write access to this repository.',
        { owner, repo },
      );
    }
    return data;
  }

  async function getBase() {
    const ref = await request(`${repository}/git/ref/heads/${branch}`);
    const commitSha = ref?.object?.sha;
    if (typeof commitSha !== 'string' || !commitSha) {
      throw new LibraryImportError('GITHUB_ERROR', 'GitHub did not return a base commit.');
    }

    const commit = await request(`${repository}/git/commits/${commitSha}`);
    const treeSha = commit?.tree?.sha;
    if (typeof treeSha !== 'string' || !treeSha) {
      throw new LibraryImportError('GITHUB_ERROR', 'GitHub did not return a base tree.');
    }

    return { commitSha, treeSha };
  }

  async function getFile(path, ref) {
    const query = ref ? `?ref=${encodeURIComponent(ref)}` : '';
    const data = await request(`${repository}/contents/${path}${query}`);
    if (typeof data?.content === 'string' && data.content) {
      return fromBase64(data.content.replace(/\s+/g, ''));
    }
    // The Contents API only inlines files up to 1 MB; larger files (such as
    // library/catalog.bin once the library grows) return metadata with an
    // empty content field, but the Git Blob API streams their bytes.
    if (typeof data?.sha === 'string' && data.sha) {
      const blob = await request(`${repository}/git/blobs/${data.sha}`);
      if (typeof blob?.content === 'string' && blob.content) {
        return fromBase64(blob.content.replace(/\s+/g, ''));
      }
    }
    throw new LibraryImportError(
      'FILE_TOO_LARGE',
      `The file "${path}" is too large for the GitHub API.`,
      { path },
    );
  }

  async function createBlob(base64) {
    const data = await request(`${repository}/git/blobs`, {
      method: 'POST',
      body: { content: base64, encoding: 'base64' },
    });
    return requireSha(data, 'blob');
  }

  async function createTree(baseTree, entries) {
    // A null sha removes the path from the resulting tree (used when trashed
    // projects are purged permanently).
    const tree = Array.from(entries || [], (entry) => ({
      path: entry.path,
      mode: '100644',
      type: 'blob',
      sha: entry.sha === null ? null : entry.sha,
    }));
    const data = await request(`${repository}/git/trees`, {
      method: 'POST',
      body: { base_tree: baseTree, tree },
    });
    return requireSha(data, 'tree');
  }

  async function createCommit({ message, tree, parents }) {
    const data = await request(`${repository}/git/commits`, {
      method: 'POST',
      body: { message, tree, parents },
    });
    return requireSha(data, 'commit');
  }

  function updateRef(sha) {
    return request(`${repository}/git/refs/heads/${branch}`, {
      method: 'PATCH',
      body: { sha, force: false },
      conflictStatuses: [409, 422],
    });
  }

  /**
   * Commits one file on top of the current branch. A concurrent writer makes
   * the ref update conflict, so the whole blob/tree/commit sequence is rebuilt
   * from the fresh base and retried.
   */
  async function commitFile(path, base64, message) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const base = await getBase();
      const sha = await createBlob(base64);
      const tree = await createTree(base.treeSha, [{ path, sha }]);
      const commit = await createCommit({ message, tree, parents: [base.commitSha] });
      try {
        await updateRef(commit);
        return commit;
      } catch (error) {
        if (error?.code === 'REF_CONFLICT' && attempt < 3) continue;
        throw error;
      }
    }
    throw new LibraryImportError(
      'REF_CONFLICT',
      'The branch changed while the token was being saved.',
    );
  }

  function getPagesBuild() {
    return request(`${repository}/pages/builds/latest`, { allowNotFound: true });
  }

  return {
    owner,
    repo,
    branch,
    verify,
    getBase,
    getFile,
    createBlob,
    createTree,
    createCommit,
    updateRef,
    commitFile,
    getPagesBuild,
  };
}

function requireSha(data, kind) {
  if (typeof data?.sha !== 'string' || !data.sha) {
    throw new LibraryImportError('GITHUB_ERROR', `GitHub did not return a ${kind} sha.`);
  }
  return data.sha;
}

async function readJson(response) {
  if (typeof response?.json === 'function') {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }
  return response?.json ?? null;
}

function isSuccessStatus(status) {
  return Number(status) >= 200 && Number(status) < 300;
}

function redact(value, secret) {
  if (typeof value !== 'string' || !value) return '';
  if (!secret) return value;
  return value.split(secret).join('[redacted]');
}
