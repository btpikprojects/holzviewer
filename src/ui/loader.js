import * as THREE from '../core/three.js';
import { dom } from '../core/dom.js';
import { formatBytes } from '../core/utils.js';
import { hideToast } from './toast.js';

export function showLoader(file) {
  hideToast();
  document.body.classList.add('loading');
  dom.loaderFile.textContent = file.size
    ? `${file.name} · ${formatBytes(file.size)}`
    : file.name;
  dom.loaderNote.textContent = file.size > 120 * 1024 * 1024
    ? 'Большой файл — разбор может занять несколько минут.'
    : '';
  dom.loader.classList.add('show');
  dom.loader.setAttribute('aria-hidden', 'false');
  setLoaderStatus('Чтение файла');
  setRing(0, false);
}

export function hideLoader() {
  document.body.classList.remove('loading');
  dom.loader.classList.remove('show');
  dom.loader.setAttribute('aria-hidden', 'true');
}

export function setLoaderStatus(text) {
  dom.loaderStatus.textContent = text;
}

export function setRing(progress, indeterminate) {
  dom.loaderRing.classList.toggle('indeterminate', indeterminate);
  dom.loaderRing.style.setProperty('--p', String(THREE.MathUtils.clamp(progress, 0, 100)));
  dom.loaderPct.textContent = indeterminate ? '' : `${Math.round(progress)}%`;
}

export function nextPaint() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
}
