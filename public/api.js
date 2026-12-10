// Shared client for every page: JSON API calls + active-time heartbeat.
// The circular app launcher is always available; interacting with a page dismisses its expanded menu.
if (window.top !== window) {
  document.documentElement.classList.add('embedded');
  const closeNav = () => parent.postMessage({ closeNav: 1 }, location.origin);
  addEventListener('pointerdown', closeNav, { passive: true });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeNav(); });
}
window.API = {
  async call(method, path, body) {
    const r = await fetch(path, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && !/\/api\/(login|learner)$/.test(path)) { window.top.location.reload(); throw new Error('auth'); }
    if (!r.ok) throw new Error(data.error || 'Có lỗi xảy ra');
    return data;
  },
  get: p => API.call('GET', p),
  post: (p, b = {}) => API.call('POST', p, b),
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
