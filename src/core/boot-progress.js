let bootFinished = false;

function applyBootProgress(progress, statusText, titleText) {
  const value = Math.max(0, Math.min(100, Math.round(Number(progress) || 0)));
  const fill = document.getElementById('bootProgressFill');
  const track = document.getElementById('bootProgressTrack');
  const pct = document.getElementById('bootLoaderPct');
  const status = document.getElementById('bootLoaderStatus');
  const title = document.getElementById('bootLoaderTitle');
  if (fill) fill.style.width = `${value}%`;
  if (pct) pct.textContent = `${value}%`;
  if (track) {
    track.setAttribute('aria-valuenow', String(value));
    if (statusText) track.setAttribute('aria-valuetext', statusText);
  }
  if (status && statusText) status.textContent = statusText;
  if (title && titleText) title.textContent = titleText;
}

export function setBootProgress(progress, statusText, titleText) {
  if (bootFinished) return;
  applyBootProgress(progress, statusText, titleText);
}

export function finishBootProgress(statusText) {
  if (bootFinished) return;
  applyBootProgress(100, statusText);
  bootFinished = true;
  const loader = document.getElementById('bootLoader');
  if (!loader) return;
  loader.classList.add('is-done');
  loader.setAttribute('aria-hidden', 'true');
  const hide = () => { loader.hidden = true; };
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (reducedMotion) hide();
  else window.setTimeout(hide, 320);
}
