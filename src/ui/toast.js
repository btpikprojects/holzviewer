import { dom } from '../core/dom.js';

let toastTimer = null;

function clearToastAction() {
  dom.toastAction.hidden = true;
  dom.toastAction.textContent = '';
  dom.toastAction.onclick = null;
}

export function toast(message, kind = 'info', duration = 5200, action = null) {
  dom.toastText.textContent = message;
  dom.toast.className = `toast show ${kind}`;
  clearToastAction();

  if (action && typeof action.onClick === 'function') {
    dom.toastAction.hidden = false;
    dom.toastAction.textContent = action.label || 'Вернуть';
    dom.toastAction.onclick = () => {
      const handler = action.onClick;
      hideToast();
      handler();
    };
  }

  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    dom.toast.classList.remove('show');
    clearToastAction();
  }, duration);
}

export function hideToast() {
  window.clearTimeout(toastTimer);
  dom.toast.classList.remove('show');
  clearToastAction();
}
