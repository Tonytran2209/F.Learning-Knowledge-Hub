import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';

// Run the actual shell navigation code with small DOM stand-ins.
function shell(role = 'learner', hash = '', reducedMotion = true) {
  const listeners = {}, frames = {}, buttons = {}, origin = 'http://hub.test';
  const element = () => {
    const classes = new Set(), attrs = {}, animations = [];
    return { dataset: {}, hidden: true, animations, animate() { const a = { cancel() { this.cancelled = true; } }; animations.push(a); return a; }, classList: {
      remove: c => classes.delete(c), contains: c => classes.has(c),
      toggle(c, on = !classes.has(c)) { if (on) classes.add(c); else classes.delete(c); },
      add: c => classes.add(c),
    }, getAttribute: k => attrs[k] || null, setAttribute: (k, v) => { attrs[k] = v; },
    removeAttribute: k => { delete attrs[k]; }, addEventListener() {}, focus() {},
    set src(v) { attrs.src = v; }, get src() { return attrs.src; },
    messages: [],
    };
  };
  const elements = { auth: element(), app: element(), menu: element(), acct: element(), navToggle: element() }, nav = element();
  elements.mainTabs = nav;
  for (const k of ['hub', 'course', 'report', 'admin']) {
    const f = element(); f.dataset.src = k + '.html';
    f.contentWindow = { postMessage: m => f.messages.push(m) };
    elements['f-' + k] = frames[k] = f;
    buttons[k] = element(); buttons[k].dataset.t = k;
  }
  const context = vm.createContext({
    document: { getElementById: k => elements[k], body: element(),
      querySelector: s => s === 'nav' ? nav : s === '.stage iframe.on'
        ? Object.values(frames).find(f => f.classList.contains('on'))
        : buttons[s.match(/data-t=(\w+)/)[1]],
      querySelectorAll: () => Object.values(buttons) },
    location: { hash, origin }, setAccount() {},
    matchMedia: () => ({ matches: reducedMotion }), getComputedStyle: () => ({ opacity: '1', transform: 'none' }),
    addEventListener: (k, fn) => { listeners[k] = fn; },
  });
  const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  vm.runInContext(html.slice(html.indexOf("let tabs=['hub'"), html.indexOf('const ROLE=')), context);
  vm.runInContext(`startApp({user:{role:'${role}'}})`, context);
  return { frames, nav, toggle: elements.navToggle,
    setNavigation: open => vm.runInContext(`setNavigation(${open})`, context),
    show: t => vm.runInContext(`show('${t}')`, context),
    message: (from, data, fromOrigin = origin) => listeners.message({ origin: fromOrigin, source: frames[from].contentWindow, data }),
  };
}

test('only the requested tab loads, including admin and direct links', () => {
  const { frames, show } = shell('admin');
  assert.equal(frames.hub.src, 'hub.html');
  for (const k of ['course', 'report', 'admin']) assert.equal(frames[k].src, undefined);
  show('report');
  assert.equal(frames.report.src, 'report.html');
  assert.equal(frames.admin.src, undefined);
  assert.equal(shell('admin', '#admin').frames.admin.src, 'admin.html');
  assert.equal(shell('learner', '#admin').frames.hub.src, 'hub.html');
});

test('background changes coalesce into one refresh on activation; new tabs fetch fresh data themselves', () => {
  const { frames, show, message } = shell('admin');
  show('report'); show('course');
  for (let i = 0; i < 10; i++) message('course', { refresh: 1 });
  assert.equal(frames.hub.messages.length, 0);
  assert.equal(frames.report.messages.length, 0);
  show('hub'); show('hub');
  assert.equal(frames.hub.messages.length, 1);
  show('report');
  assert.equal(frames.report.messages.length, 1);
  assert.equal(frames.admin.src, undefined);
  show('admin');
  assert.equal(frames.admin.messages.length, 0);
  message('course', { refresh: 1 }, 'https://other.test');
  assert.equal(frames.admin.messages.length, 0);
  message('course', { tab: 'course', module: 'comm-m1' });
  assert.equal(frames.course.src, 'course.html?m=comm-m1');
});

test('navigation disclosure closes after a page interaction and ignores hidden/foreign frames', () => {
  const { frames, nav, toggle, setNavigation, show, message } = shell('admin');
  assert.equal(nav.hidden, true);
  setNavigation(true);
  assert.equal(nav.hidden, false);
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  show('course');
  message('hub', { closeNav: 1 });
  assert.equal(nav.hidden, false);
  message('course', { closeNav: 1 }, 'https://other.test');
  assert.equal(nav.hidden, false);
  message('course', { closeNav: 1 });
  assert.equal(nav.hidden, true);
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(frames.course.src, 'course.html');
});

test('closing makes tabs inert immediately and an interrupted close cannot hide a reopened menu', () => {
  const { nav, setNavigation } = shell('learner', '', false);
  setNavigation(true);
  assert.equal(nav.hidden, false);
  setNavigation(false);
  const closing = nav.animations.at(-1);
  assert.equal(nav.inert, true);
  assert.equal(nav.hidden, false); // kept visible until its exit animation finishes
  setNavigation(true);
  assert.equal(closing.cancelled, true);
  closing.onfinish(); // a stale completion must not hide the reopened menu
  assert.equal(nav.hidden, false);
  assert.equal(nav.inert, false);
  nav.animations.at(-1).onfinish();
  setNavigation(false);
  nav.animations.at(-1).onfinish();
  assert.equal(nav.hidden, true);
});

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-http-'));
const { server, db } = await import('../server.js');

test('course acknowledgement preserves XP, completion and validation; local vendor files cache correctly', async t => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    db.close(); fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const u = db.prepare("INSERT INTO users(email,name,team,salt,hash,created_at) VALUES('perf@test.vn','Perf','Account','s','h',0) RETURNING *").get();
  const token = 'a'.repeat(64);
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token, u.id, Date.now());
  const call = (p, body) => fetch(base + p, { method: body ? 'POST' : 'GET',
    headers: { Cookie: `sid=${token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const module = JSON.parse(fs.readFileSync(new URL('../seed/modules/comm-m1.json', import.meta.url)));
  const acts = [...module.reads.map(r => ({ type: 'course_read', item: module.id + ':' + r.id })),
    ...module.practice.map(p => ({ type: p.type === 'reflect' ? 'reflection' : 'practice_check', item: module.id + ':' + p.id }))];
  const target = Math.ceil(acts.length * 0.7);
  for (const body of acts.slice(0, target)) {
    const r = await call('/api/events?summary=0', body);
    assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ok: true });
  }
  assert.deepEqual(await (await call('/api/events?summary=0', acts[0])).json(), { dup: true });
  assert.equal((await call('/api/events?summary=0', { type: 'module_complete', item: module.id })).status, 400);
  const me = await (await call('/api/me')).json();
  assert.ok(me.xp > 30); assert.equal(me.modules.find(m => m.id === module.id).done, true);
  const full = await (await call('/api/events', acts[0])).json();
  assert.equal(full.me.xp, me.xp);

  const hub = await (await fetch(base + '/hub.html')).text();
  const scripts = [...hub.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.equal(scripts.length, 4); assert.ok(scripts.every(s => !s.startsWith('http')));
  for (const file of scripts.filter(s => s.startsWith('vendor/'))) {
    const r = await fetch(base + '/' + file), content = await r.text();
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    const hash = crypto.createHash('sha256').update(content).digest('hex').slice(0, 12);
    assert.ok(file.endsWith('.' + hash + '.js'));
    const cached = await fetch(base + '/' + file, { headers: { 'If-None-Match': r.headers.get('etag') } });
    assert.equal(cached.status, 304);
    const gzip = await fetch(base + '/' + file, { headers: { 'Accept-Encoding': 'gzip' } });
    assert.equal(gzip.headers.get('content-encoding'), 'gzip');
    assert.equal(await gzip.text(), content);
  }
  assert.equal((await fetch(base + '/')).headers.get('cache-control'), 'no-cache');
});
