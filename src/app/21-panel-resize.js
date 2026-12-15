/* ---------- resizable side panels ---------- */

const PANEL_RESIZE_CONFIGS = [
  {
    panel: dom.elementsPanel,
    handle: dom.elementsPanelResize,
    storageKey: 'daeElementsPanelWidth',
    cssProperty: '--elements-panel-width',
    defaultWidth: 380,
    minWidth: 300,
    edge: 'left',
    viewportGap: 96,
  },
  {
    panel: dom.facadeElementsPanel,
    handle: dom.facadeElementsPanelResize,
    storageKey: 'daeFacadePanelWidth',
    cssProperty: '--facade-panel-width',
    defaultWidth: 420,
    minWidth: 340,
    edge: 'right',
    viewportGap: 24,
  },
];

function panelResizeMaxWidth(config) {
  return Math.max(config.minWidth, window.innerWidth - config.viewportGap);
}

function clampPanelWidth(config, width) {
  const max = panelResizeMaxWidth(config);
  return Math.min(Math.max(Number(width) || config.defaultWidth, config.minWidth), max);
}

function readPanelStoredWidth(config) {
  try {
    const raw = localStorage.getItem(config.storageKey);
    if (raw === null || raw === '') return null;
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0) return null;
    return clampPanelWidth(config, value);
  } catch {
    return null;
  }
}

function applyPanelWidth(config, width, persist = false) {
  const next = clampPanelWidth(config, width);
  config.width = next;
  config.panel.style.setProperty(config.cssProperty, `${next}px`);
  if (config.handle) {
    config.handle.setAttribute('aria-valuenow', String(Math.round(next)));
    config.handle.setAttribute('aria-valuemin', String(config.minWidth));
    config.handle.setAttribute('aria-valuemax', String(Math.round(panelResizeMaxWidth(config))));
  }
  if (persist) {
    try {
      localStorage.setItem(config.storageKey, String(Math.round(next)));
    } catch {}
  }
  return next;
}

function bindPanelResize(config) {
  if (!config.panel || !config.handle) return;
  const { handle, panel } = config;
  applyPanelWidth(config, readPanelStoredWidth(config) ?? config.defaultWidth, false);

  let lastPointerDownAt = 0;
  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const now = performance.now();
    if (now - lastPointerDownAt < 350) {
      lastPointerDownAt = 0;
      event.preventDefault();
      try { localStorage.removeItem(config.storageKey); } catch {}
      applyPanelWidth(config, config.defaultWidth, false);
      return;
    }
    lastPointerDownAt = now;

    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = panel.getBoundingClientRect().width;
    let moved = false;
    handle.classList.add('is-dragging');
    document.body.classList.add('panel-resizing');
    try { handle.setPointerCapture(event.pointerId); } catch {}

    const onMove = (moveEvent) => {
      if (moveEvent.pointerId !== event.pointerId) return;
      const delta = moveEvent.clientX - startX;
      if (Math.abs(delta) > 0.5) moved = true;
      applyPanelWidth(
        config,
        config.edge === 'left' ? startWidth - delta : startWidth + delta,
        false,
      );
    };
    const onEnd = (endEvent) => {
      if (endEvent.pointerId !== event.pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      try { handle.releasePointerCapture(event.pointerId); } catch {}
      handle.classList.remove('is-dragging');
      document.body.classList.remove('panel-resizing');
      if (moved) applyPanelWidth(config, panel.getBoundingClientRect().width, true);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  });

  handle.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 40 : 16;
    let next = null;
    if (event.key === 'ArrowLeft') {
      next = config.width + (config.edge === 'left' ? step : -step);
    } else if (event.key === 'ArrowRight') {
      next = config.width + (config.edge === 'left' ? -step : step);
    } else if (event.key === 'Home') {
      next = config.minWidth;
    } else if (event.key === 'End') {
      next = panelResizeMaxWidth(config);
    }
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    applyPanelWidth(config, next, true);
  });
}

for (const config of PANEL_RESIZE_CONFIGS) bindPanelResize(config);
