// Shared client for every page: JSON API calls + active-time heartbeat.
// Inside the app shell the tab dock floats over the page bottom; --dock is the space to keep clear under it.
if (window.top !== window) document.documentElement.classList.add('embedded');
// Inside the shell: tell it which way the learner scrolls, so the tab dock tucks away while reading down
// and comes back on scroll up or at the end of the page.
if (window.top !== window) {
  // No local "already hidden" memory: the shell resets the dock on every tab switch, so a page that
  // remembered "hidden" would never ask to hide again. The shell ignores repeats.
  let lastY = scrollY;
  const tell = h => parent.postMessage({ dock: h ? 'hide' : 'show' }, location.origin);
  addEventListener('scroll', () => {
    const y = scrollY, d = y - lastY, atEnd = y + innerHeight >= document.documentElement.scrollHeight - 48;
    if (atEnd || y < 80 || d < -6) tell(false); else if (d > 6) tell(true);
    if (Math.abs(d) > 6) lastY = y;
  }, { passive: true });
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
