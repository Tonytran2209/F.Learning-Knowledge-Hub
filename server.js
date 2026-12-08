// F.Learning Knowledge Hub — pilot server. Zero dependencies: node:http + node:sqlite (Node ≥ 24).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { COURSE, CHECK_LABELS, XP_RULES, TRACK_ONLY, vnDay, periodRange, daysBetween, isDay, GOAL_DAYS, streak, longestStreak, badgesFor, BADGES } from './lib.js';

const PORT = +process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || './data';
const PILOT_CODE = process.env.PILOT_CODE || '';
const list = v => (v || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const LEADS = list(process.env.LEAD_EMAILS);
const TEAMS = (process.env.TEAMS || 'Account,BD,Production,L&D,Khác').split(',').map(s => s.trim()).filter(Boolean);
const SHOW_MEMBERS = process.env.SHOW_MEMBERS !== '0'; // brief decision #1: member table in the lead report
const PUBLIC = path.resolve('public');

fs.mkdirSync(DATA_DIR, { recursive: true });
export const db = new DatabaseSync(path.join(DATA_DIR, 'hub.db'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, team TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'learner', salt TEXT NOT NULL, hash TEXT NOT NULL, goal INTEGER NOT NULL DEFAULT 10, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, type TEXT NOT NULL,
  item TEXT NOT NULL DEFAULT '', xp INTEGER NOT NULL DEFAULT 0, correct INTEGER, meta TEXT, day TEXT NOT NULL, ts INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ev_user ON events(user_id, type, item);
CREATE INDEX IF NOT EXISTS ev_day ON events(day);
CREATE TABLE IF NOT EXISTS activity(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, day TEXT NOT NULL, page TEXT NOT NULL,
  seconds INTEGER NOT NULL DEFAULT 0, last_ts INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id, day, page));
CREATE TABLE IF NOT EXISTS state(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY(user_id, key));
CREATE TABLE IF NOT EXISTS shares(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL);`);

const q = (sql, ...a) => db.prepare(sql).all(...a);
const one = (sql, ...a) => db.prepare(sql).get(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);

/* ---------- auth ---------- */
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const learnerRole = email => LEADS.includes(email) ? 'lead' : 'learner';
const normNick = s => s.normalize('NFC').trim().toLowerCase();

// Admin accounts are created ahead of time from ADMIN_ACCOUNTS ("email|Tên|mật khẩu", separated by ";" or new lines).
// Re-applied on every boot: changing a password in Railway updates it; removing a line demotes that admin to learner.
export function seedAdmins(spec = '') {
  const rows = spec.split(/[;\n]/).map(l => l.split('|').map(x => x.trim())).filter(r => r[0]);
  const keep = [];
  for (const [rawEmail, name, pw] of rows) {
    const email = rawEmail.toLowerCase();
    if (!EMAIL_RE.test(email) || !pw || pw.length < 8) { console.warn(`ADMIN_ACCOUNTS: bỏ qua "${rawEmail}" (email không hợp lệ hoặc mật khẩu < 8 ký tự)`); continue; }
    const salt = crypto.randomBytes(16).toString('hex'), hash = hashPw(pw, salt);
    run(`INSERT INTO users(email,name,team,role,salt,hash,created_at) VALUES(?,?,'L&D','admin',?,?,?)
         ON CONFLICT(email) DO UPDATE SET role='admin', name=excluded.name, salt=excluded.salt, hash=excluded.hash`, email, name || email.split('@')[0], salt, hash, Date.now());
    keep.push(email);
  }
  q(`SELECT id, email FROM users WHERE role='admin'`).filter(u => !keep.includes(u.email)).forEach(u => {
    run(`UPDATE users SET role=?, salt='', hash='' WHERE id=?`, learnerRole(u.email), u.id);
    run('DELETE FROM sessions WHERE user_id=?', u.id);
  });
  return keep.length;
}

// Learners: email + nickname (+ team on first sign-up). A new email creates the account; a known email signs in when the nickname matches.
// shortcut: no password — the nickname is the only check, fine for an internal pilot; add email magic links if it goes wider.
export function learnerAuth({ email, nickname, code, team } = {}) {
  email = str(email, 120).toLowerCase(); nickname = str(nickname, 40);
  if (!EMAIL_RE.test(email)) return { status: 400, error: 'Email chưa hợp lệ' };
  if (nickname.length < 2) return { status: 400, error: 'Nickname cần ít nhất 2 ký tự' };
  const u = one('SELECT * FROM users WHERE email=?', email);
  if (u) {
    if (u.role === 'admin') return { status: 403, error: 'Email này là tài khoản quản trị — dùng "Đăng nhập quản trị"' };
    if (normNick(u.name) !== normNick(nickname)) return { status: 401, error: 'Email này đã đăng ký với nickname khác' };
    const role = learnerRole(email); if (role !== u.role) run('UPDATE users SET role=? WHERE id=?', role, u.id);
    return { id: u.id };
  }
  if (PILOT_CODE && code !== PILOT_CODE) return { status: 403, error: 'Mã tham gia pilot không đúng' };
  team = str(team, 40);
  if (!TEAMS.includes(team)) return { status: 400, error: 'Hãy chọn team của bạn để đăng ký' };
  const r = run(`INSERT INTO users(email,name,team,role,salt,hash,created_at) VALUES(?,?,?,?,'','',?)`, email, nickname, team, learnerRole(email), Date.now());
  return { id: Number(r.lastInsertRowid), created: true };
}
function newSession(res, req, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  run('INSERT INTO sessions VALUES(?,?,?)', token, userId, Date.now());
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${90 * 86400}${secure}`);
}
function currentUser(req) {
  const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '');
  return m && one('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?', m[1]);
}
const pub = u => ({ id: u.id, name: u.name, email: u.email, team: u.team, role: u.role, goal: u.goal });

/* ---------- learner state ---------- */
const DONE_TYPES = `'ai_read','unit_complete','apply'`;
function learnDays(uid) {
  return q(`SELECT day FROM activity WHERE user_id=? GROUP BY day HAVING SUM(seconds)>=60
            UNION SELECT day FROM events WHERE user_id=? AND xp>0`, uid, uid).map(r => r.day);
}
export function buildMe(u) {
  const today = vnDay(), [ws, we] = periodRange('week', today);
  const xp = one('SELECT COALESCE(SUM(xp),0) v FROM events WHERE user_id=?', u.id).v;
  const weekXp = one('SELECT COALESCE(SUM(xp),0) v FROM events WHERE user_id=? AND day BETWEEN ? AND ?', u.id, ws, we).v;
  const days = learnDays(u.id), cur = streak(days, today);
  const done = {};
  q(`SELECT item, MIN(ts) ts FROM events WHERE user_id=? AND type IN (${DONE_TYPES}) GROUP BY item`, u.id).forEach(r => done[r.item] = r.ts);
  const modules = one(`SELECT COUNT(*) v FROM events WHERE user_id=? AND type='module_complete'`, u.id).v;
  if (modules) done[COURSE.unit] = 1;
  const courseDone = q(`SELECT DISTINCT item FROM events WHERE user_id=? AND type IN ('course_read','practice_check','reflection')`, u.id).map(r => r.item);
  const stats = {
    days: days.length, curStreak: cur, modules,
    aiReads: one(`SELECT COUNT(DISTINCT item) v FROM events WHERE user_id=? AND type='ai_read'`, u.id).v,
    integrated: one(`SELECT COUNT(*) v FROM events WHERE user_id=? AND type='path_complete' AND meta LIKE '%"kind":"integrated"%'`, u.id).v,
    validated: one(`SELECT COUNT(*) v FROM shares WHERE user_id=? AND status='validated'`, u.id).v,
  };
  const peers = q(`SELECT u.id, u.name, COALESCE(SUM(e.xp),0) xp FROM users u LEFT JOIN events e ON e.user_id=u.id AND e.day BETWEEN ? AND ?
                   WHERE u.team=? AND u.role!='admin' GROUP BY u.id ORDER BY xp DESC, u.name`, ws, we, u.team).map(p => ({ name: p.name, xp: p.xp, you: p.id === u.id }));
  return {
    user: pub(u), xp, weekXp, days, streak: cur, longest: longestStreak(days),
    todayMin: Math.floor(one('SELECT COALESCE(SUM(seconds),0) v FROM activity WHERE user_id=? AND day=?', u.id, today).v / 60),
    done, courseDone, moduleDone: !!modules, badges: badgesFor(stats),
    recent: q(`SELECT item FROM events WHERE user_id=? AND type IN ('ai_read','unit_complete') GROUP BY item ORDER BY MAX(ts) DESC LIMIT 8`, u.id).map(r => r.item),
    shares: q('SELECT id, text, status, created_at FROM shares WHERE user_id=? ORDER BY id DESC', u.id),
    gaps: q(`SELECT meta, day FROM events WHERE user_id=? AND type='ask_gap' ORDER BY id DESC LIMIT 20`, u.id).map(r => ({ t: JSON.parse(r.meta || '{}').text || '', d: r.day })),
    peers, course: { total: COURSE.total, target: COURSE.target },
  };
}

/* ---------- events ---------- */
const COURSE_ITEMS = { course_read: COURSE.reads, practice_check: COURSE.checks, reflection: COURSE.reflections };
const ITEM_RE = /^[\w:.\-]{1,80}$/;
export function recordEvent(u, { type, item = '', meta = null, correct = null }) {
  if (!(type in XP_RULES) && !TRACK_ONLY.has(type)) return { error: 'Loại sự kiện không hợp lệ' };
  if (type === 'share_validated' || type === 'module_complete') return { error: 'Sự kiện này do hệ thống tạo' };
  item = String(item || '').slice(0, 80);
  if (item && !ITEM_RE.test(item)) return { error: 'Mã nội dung không hợp lệ' };
  if (COURSE_ITEMS[type] && !COURSE_ITEMS[type].includes(item)) return { error: 'Không thuộc khóa học' };
  if (type === 'unit_complete' && item === COURSE.unit) return { error: 'Đơn vị này hoàn thành qua khóa học' };
  const metaStr = meta == null ? null : JSON.stringify(meta).slice(0, 2000);
  if (type === 'path_complete') {
    const ids = Array.isArray(meta?.ids) ? meta.ids : [];
    const me = buildMe(u);
    if (!ids.length || !ids.every(i => me.done[i])) return { error: 'Chưa xong hết các phần' };
  }
  let xp = XP_RULES[type] || 0;
  if (!TRACK_ONLY.has(type) && one('SELECT 1 v FROM events WHERE user_id=? AND type=? AND item=?', u.id, type, item)) return { dup: true };
  const now = Date.now(), day = vnDay(now);
  run('INSERT INTO events(user_id,type,item,xp,correct,meta,day,ts) VALUES(?,?,?,?,?,?,?,?)', u.id, type, item, xp,
    correct == null ? null : correct ? 1 : 0, metaStr, day, now);
  if (COURSE_ITEMS[type]) {
    const n = one(`SELECT COUNT(DISTINCT item) v FROM events WHERE user_id=? AND type IN ('course_read','practice_check','reflection')`, u.id).v;
    if (n >= COURSE.target && !one(`SELECT 1 v FROM events WHERE user_id=? AND type='module_complete' AND item=?`, u.id, COURSE.id))
      run('INSERT INTO events(user_id,type,item,xp,meta,day,ts) VALUES(?,?,?,?,?,?,?)', u.id, 'module_complete', COURSE.id, XP_RULES.module_complete, null, day, now);
  }
  return { ok: true };
}

const lastBeat = new Map(); // shortcut: in-memory rate limit, fine for a single Railway replica
export function beat(u, page) {
  page = page === 'course' ? COURSE.id : 'hub';
  const now = Date.now();
  if (now - (lastBeat.get(u.id) || 0) < 25e3) return;
  lastBeat.set(u.id, now);
  run(`INSERT INTO activity(user_id,day,page,seconds,last_ts) VALUES(?,?,?,30,?)
       ON CONFLICT(user_id,day,page) DO UPDATE SET seconds=seconds+30, last_ts=excluded.last_ts`, u.id, vnDay(now), page, now);
}

/* ---------- report (aggregated from real events + activity) ---------- */
export function buildReport(viewer, { period = 'week', date = vnDay(), team } = {}) {
  if (!['day', 'week', 'month'].includes(period)) period = 'week';
  if (!isDay(date)) date = vnDay();
  team = viewer.role === 'admin' ? (team || 'all') : viewer.team;
  const [from, to] = periodRange(period, date);
  const t = team === 'none' ? '' : team;
  const users = q(`SELECT id, name, goal FROM users WHERE role!='admin' AND (?='all' OR team=?) ORDER BY name`, t, t);
  const ids = users.map(u => u.id), none = !ids.length;
  const IN = none ? '(NULL)' : `(${ids.join(',')})`; // ids are integers from our own DB
  const act = q(`SELECT user_id, day, SUM(seconds) s FROM activity WHERE user_id IN ${IN} AND day BETWEEN ? AND ? GROUP BY user_id, day`, from, to);
  const ev = q(`SELECT user_id, type, item, xp, correct, meta, day, ts FROM events WHERE user_id IN ${IN} AND day BETWEEN ? AND ? ORDER BY ts`, from, to);

  const minByDay = Object.fromEntries(daysBetween(from, to).map(d => [d, 0]));
  const minByUser = {}, goalDays = {};
  const goal = Object.fromEntries(users.map(u => [u.id, u.goal]));
  act.forEach(a => { const m = a.s / 60; minByDay[a.day] += m; minByUser[a.user_id] = (minByUser[a.user_id] || 0) + m; if (m >= goal[a.user_id]) goalDays[a.user_id] = (goalDays[a.user_id] || 0) + 1; });
  const active = new Set([...act.filter(a => a.s >= 60).map(a => a.user_id), ...ev.filter(e => e.xp > 0 || e.type === 'ask').map(e => e.user_id)]);

  // course progress is cumulative up to the end of the period
  const cev = none ? [] : q(`SELECT user_id, type, item, MIN(day) day FROM events WHERE user_id IN ${IN} AND day<=?
     AND type IN ('course_read','practice_check','reflection','module_complete') GROUP BY user_id, type, item`, to);
  const progress = {}, completedBy = {};
  cev.forEach(e => { if (e.type === 'module_complete') completedBy[e.user_id] = e.day; else (progress[e.user_id] = progress[e.user_id] || new Set()).add(e.item); });
  const completedIds = Object.keys(completedBy).map(Number);
  const courseSec = completedIds.length ? q(`SELECT SUM(a.seconds) s FROM activity a WHERE a.page=? AND a.user_id IN (${completedIds.join(',')})`, COURSE.id)[0].s || 0 : 0;

  // first attempt per user per check within the period
  const first = {};
  ev.filter(e => e.type === 'practice_check').forEach(e => { const k = e.user_id + ':' + e.item; if (!(k in first)) first[k] = e; });
  const checks = COURSE.checks.map(c => {
    const at = Object.values(first).filter(e => e.item === c);
    return { id: c, label: CHECK_LABELS[c][0], hint: CHECK_LABELS[c][1], tried: at.length, ok: at.filter(e => e.correct === 1).length };
  }).filter(c => c.tried).sort((a, b) => a.ok / a.tried - b.ok / b.tried).slice(0, 3);

  const aiReads = ev.filter(e => e.type === 'ai_read');
  const aiCount = {}; aiReads.forEach(e => (aiCount[e.item] = aiCount[e.item] || new Set()).add(e.user_id));
  const topAi = Object.entries(aiCount).sort((a, b) => b[1].size - a[1].size)[0];
  const gapCount = {};
  ev.filter(e => e.type === 'ask_gap').forEach(e => { const t = (JSON.parse(e.meta || '{}').text || '').trim(); if (t) gapCount[t] = (gapCount[t] || 0) + 1; });
  const sharesN = none ? 0 : one(`SELECT COUNT(*) v FROM shares WHERE user_id IN ${IN} AND date(created_at/1000+25200,'unixepoch') BETWEEN ? AND ?`, from, to).v;
  const lastDay = none ? {} : Object.fromEntries(q(`SELECT user_id, MAX(day) d FROM (SELECT user_id, day FROM activity WHERE user_id IN ${IN} AND day<=? AND seconds>=60
     UNION SELECT user_id, day FROM events WHERE user_id IN ${IN} AND day<=? AND xp>0) GROUP BY user_id`, to, to).map(r => [r.user_id, r.d]));

  const worst = checks[0];
  const suggestion = worst && worst.ok / worst.tried < 0.7
    ? { text: `Dành 10 phút trong buổi họp team để cùng ôn lại: ${worst.label.replace(/^.*?: /, '')} (${worst.hint})`, why: `Chỉ ${worst.ok}/${worst.tried} người làm đúng ngay lần đầu — đây là phần team đang vướng nhiều nhất.` }
    : users.length && active.size < users.length
      ? { text: `Nhắc ${users.length - active.size} bạn chưa học trong kỳ này dành 10 phút mở Module 1.`, why: `${active.size}/${users.length} người đã học trong kỳ.` }
      : null;

  return {
    period, date, from, to, team, teams: viewer.role === 'admin' ? TEAMS : [viewer.team], course: COURSE.title,
    members: users.length, active: active.size,
    totalMin: Math.round(Object.values(minByUser).reduce((a, b) => a + b, 0)),
    goalUsers: Object.values(goalDays).filter(n => n >= GOAL_DAYS[period]).length, goalDaysNeeded: GOAL_DAYS[period],
    series: Object.entries(minByDay).map(([d, m]) => [d, Math.round(m)]),
    courseProgress: { started: Object.keys(progress).length + completedIds.filter(i => !progress[i]).length, completed: completedIds.length, total: users.length,
      avgMin: completedIds.length ? Math.round(courseSec / 60 / completedIds.length) : null },
    checks, ai: { reads: aiReads.length, top: topAi ? { item: topAi[0], users: topAi[1].size } : null, shares: sharesN },
    gaps: Object.entries(gapCount).sort((a, b) => b[1] - a[1]).slice(0, 8),
    suggestion,
    memberRows: SHOW_MEMBERS ? users.map(u => ({ name: u.name, status: completedBy[u.id] ? 'Xong' : progress[u.id] ? `Đang học (${progress[u.id].size}/${COURSE.total})` : 'Chưa bắt đầu',
      min: Math.round(minByUser[u.id] || 0), last: lastDay[u.id] || null })) : null,
  };
}

/* ---------- http ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const send = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
function readBody(req) {
  return new Promise((ok, bad) => {
    let s = ''; req.on('data', c => { s += c; if (s.length > 65536) { bad(new Error('too big')); req.destroy(); } });
    req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch { bad(new Error('bad json')); } });
  });
}
const str = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';

async function api(req, res, url) {
  const p = url.pathname, m = req.method;
  if (p === '/api/health') return send(res, 200, { ok: true });
  if (p === '/api/config') return send(res, 200, { teams: TEAMS, needCode: !!PILOT_CODE });
  if (p === '/api/learner' && m === 'POST') {
    const r = learnerAuth(await readBody(req));
    if (r.error) return send(res, r.status, { error: r.error });
    newSession(res, req, r.id);
    return send(res, 200, { ok: true, created: !!r.created });
  }
  if (p === '/api/login' && m === 'POST') { // admin only
    const b = await readBody(req);
    const u = one(`SELECT * FROM users WHERE email=? AND role='admin'`, str(b.email, 120).toLowerCase());
    const pw = typeof b.password === 'string' ? b.password : '';
    if (!u || !u.hash || !crypto.timingSafeEqual(Buffer.from(hashPw(pw, u.salt), 'hex'), Buffer.from(u.hash, 'hex'))) return send(res, 401, { error: 'Email hoặc mật khẩu quản trị không đúng' });
    newSession(res, req, u.id);
    return send(res, 200, { ok: true });
  }
  const u = currentUser(req);
  if (!u) return send(res, 401, { error: 'Chưa đăng nhập' });
  if (p === '/api/logout' && m === 'POST') {
    const tok = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1]; run('DELETE FROM sessions WHERE token=?', tok);
    res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0'); return send(res, 200, { ok: true });
  }
  if (p === '/api/me' && m === 'GET') return send(res, 200, buildMe(u));
  if (p === '/api/goal' && m === 'POST') {
    const g = +(await readBody(req)).goal; if (![5, 10, 15].includes(g)) return send(res, 400, { error: 'Mục tiêu không hợp lệ' });
    run('UPDATE users SET goal=? WHERE id=?', g, u.id); return send(res, 200, buildMe({ ...u, goal: g }));
  }
  if (p === '/api/events' && m === 'POST') {
    const r = recordEvent(u, await readBody(req));
    if (r.error) return send(res, 400, r);
    return send(res, 200, { ...r, me: buildMe(u) });
  }
  if (p === '/api/beat' && m === 'POST') {
    beat(u, (await readBody(req)).page);
    return send(res, 200, { todayMin: Math.floor(one('SELECT COALESCE(SUM(seconds),0) v FROM activity WHERE user_id=? AND day=?', u.id, vnDay()).v / 60) });
  }
  const sm = /^\/api\/state\/([a-z0-9-]{1,30})$/.exec(p);
  if (sm && m === 'GET') return send(res, 200, JSON.parse(one('SELECT json FROM state WHERE user_id=? AND key=?', u.id, sm[1])?.json || 'null'));
  if (sm && m === 'PUT') {
    const b = await readBody(req);
    run('INSERT INTO state VALUES(?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET json=excluded.json', u.id, sm[1], JSON.stringify(b));
    return send(res, 200, { ok: true });
  }
  if (p === '/api/shares' && m === 'POST') {
    const t = str((await readBody(req)).text, 1000); if (t.length < 8) return send(res, 400, { error: 'Mô tả ngắn quá' });
    run('INSERT INTO shares(user_id,text,created_at) VALUES(?,?,?)', u.id, t, Date.now()); return send(res, 200, buildMe(u));
  }
  if (p === '/api/report' && m === 'GET') {
    if (u.role === 'learner') return send(res, 403, { error: 'Báo cáo chỉ dành cho Team Lead và L&D' });
    return send(res, 200, buildReport(u, Object.fromEntries(url.searchParams)));
  }
  if (p === '/api/admin/shares' && m === 'GET') {
    if (u.role !== 'admin') return send(res, 403, { error: 'Chỉ dành cho L&D' });
    return send(res, 200, q(`SELECT s.id, s.text, s.status, s.created_at, u.name, u.team FROM shares s JOIN users u ON u.id=s.user_id ORDER BY s.status='pending' DESC, s.id DESC LIMIT 100`));
  }
  const vm = /^\/api\/admin\/shares\/(\d+)\/(validate|reject)$/.exec(p);
  if (vm && m === 'POST') {
    if (u.role !== 'admin') return send(res, 403, { error: 'Chỉ dành cho L&D' });
    const s = one('SELECT * FROM shares WHERE id=?', +vm[1]); if (!s || s.status !== 'pending') return send(res, 404, { error: 'Không tìm thấy' });
    run('UPDATE shares SET status=? WHERE id=?', vm[2] === 'validate' ? 'validated' : 'rejected', s.id);
    if (vm[2] === 'validate') { const now = Date.now(); run('INSERT INTO events(user_id,type,item,xp,day,ts) VALUES(?,?,?,?,?,?)', s.user_id, 'share_validated', 'share:' + s.id, XP_RULES.share_validated, vnDay(now), now); }
    return send(res, 200, { ok: true });
  }
  if (p === '/api/admin/users' && m === 'GET') {
    if (u.role !== 'admin') return send(res, 403, { error: 'Chỉ dành cho L&D' });
    return send(res, 200, q(`SELECT u.id, u.name, u.email, u.team, u.role, u.created_at, COALESCE(SUM(e.xp),0) xp, MAX(e.day) last
      FROM users u LEFT JOIN events e ON e.user_id=u.id WHERE u.role!='admin' GROUP BY u.id ORDER BY u.team='' DESC, u.team, u.name`));
  }
  const um = /^\/api\/admin\/users\/(\d+)$/.exec(p);
  if (um && m === 'POST') {
    if (u.role !== 'admin') return send(res, 403, { error: 'Chỉ dành cho L&D' });
    const team = str((await readBody(req)).team, 40);
    if (team && !TEAMS.includes(team)) return send(res, 400, { error: 'Team không có trong danh sách' });
    const r = run(`UPDATE users SET team=? WHERE id=? AND role!='admin'`, team, +um[1]);
    return r.changes ? send(res, 200, { ok: true }) : send(res, 404, { error: 'Không tìm thấy học viên' });
  }
  if (p === '/api/badges') return send(res, 200, BADGES);
  send(res, 404, { error: 'Không tìm thấy' });
}

function serveStatic(req, res, url) {
  let f = path.join(PUBLIC, path.normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, ''));
  if (!f.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Không tìm thấy'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

seedAdmins(process.env.ADMIN_ACCOUNTS || '');

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else serveStatic(req, res, url);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 400, { error: 'Yêu cầu không hợp lệ' });
  }
});
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  server.listen(PORT, () => console.log(`Knowledge Hub on :${PORT}`));
  // Railway stops the old container with SIGTERM on every deploy: finish open requests, close SQLite cleanly, exit 0
  // (dying on the signal made the replaced deployment show as "Crashed" / "Deployment failed").
  const stop = sig => {
    console.log(`${sig} received, shutting down`);
    server.close(() => { db.close(); process.exit(0); });
    server.closeIdleConnections?.();
    setTimeout(() => { db.close(); process.exit(0); }, 8000).unref();
  };
  process.once('SIGTERM', () => stop('SIGTERM'));
  process.once('SIGINT', () => stop('SIGINT'));
}
