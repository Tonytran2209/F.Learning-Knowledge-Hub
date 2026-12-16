// Shared client for every page: JSON API calls + active-time heartbeat.
// The circular app launcher is always available; interacting with a page dismisses its expanded menu.
if (window.top !== window) {
  document.documentElement.classList.add('embedded');
  const closeNav = () => parent.postMessage({ closeNav: 1 }, location.origin);
  addEventListener('pointerdown', closeNav, { passive: true });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeNav(); });
}
// SVG paths are fixed UI assets, never user-provided markup.
window.HubIcon = name => {
  const paths={plus:'M12 5v14M5 12h14',external:'M14 3h7v7M21 3l-9 9M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5',back:'M19 12H5M11 6l-6 6 6 6',next:'M5 12h14M13 6l6 6-6 6',edit:'M17 3a2.83 2.83 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z M15 5l4 4',close:'M6 6l12 12M18 6L6 18',download:'M12 3v12M7 10l5 5 5-5M5 21h14',save:'M5 3h11l3 3v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2ZM8 3v5h7V3M8 21v-7h8v7',publish:'M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5M12 15V3M7 8l5-5 5 5',sparkle:'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9ZM19 17v4M17 19h4',file:'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8ZM14 3v5h5M9 13h6M9 17h4'};
  return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${paths[name]||paths.next}"/></svg>`;
};
window.API = {
  async call(method, path, body, {signal} = {}) {
    const r = await fetch(path, { method, signal, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && !/\/api\/(login|learner)$/.test(path)) { window.top.location.reload(); throw new Error('auth'); }
    if (!r.ok) throw Object.assign(new Error(data.error || 'Có lỗi xảy ra'), {status:r.status});
    return data;
  },
  get: p => API.call('GET', p),
  post: (p, b = {}, options) => API.call('POST', p, b, options),
  put: (p, b) => API.call('PUT', p, b),
  // Counts a 30-second block only if the learner touched this page in the last 60 s (hidden iframes never count).
  heartbeat(page, onMinutes) {
    let last = 0;
    ['pointerdown', 'keydown', 'scroll', 'input', 'mousemove'].forEach(e => addEventListener(e, () => { last = Date.now(); }, { passive: true }));
    setInterval(() => {
      if (document.visibilityState !== 'visible' || Date.now() - last > 60e3) return;
      API.post('/api/beat', { page }).then(r => onMinutes && onMinutes(r.todayMin)).catch(() => {});
    }, 30e3);
  },
};
