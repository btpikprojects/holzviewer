// Direct project links (`?project=<id>`) and clipboard helpers.

export function buildProjectLink(href, projectId) {
  const url = new URL(href);
  const id = typeof projectId === 'string' ? projectId.trim() : '';
  if (id) url.searchParams.set('project', id);
  else url.searchParams.delete('project');
  url.hash = '';
  return url.href;
}

export function readProjectLink(search) {
  try {
    const raw = new URLSearchParams(search || '').get('project');
    const id = raw ? raw.trim() : '';
    return id || null;
  } catch {
    return null;
  }
}

export function requestedProjectId() {
  try {
    return readProjectLink(location.search);
  } catch {
    return null;
  }
}

/**
 * Keeps the address bar in sync with the loaded library project so the
 * current URL can be copied or bookmarked directly. Other query parameters
 * (for example `debug`) are preserved.
 */
export function syncProjectUrl(projectId) {
  try {
    const url = new URL(location.href);
    const id = typeof projectId === 'string' ? projectId.trim() : '';
    if (id) url.searchParams.set('project', id);
    else url.searchParams.delete('project');
    history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // History may be unavailable in embedded contexts.
  }
}

export async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to the selection-based copy below.
    }
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}
