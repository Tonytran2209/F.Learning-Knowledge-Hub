import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setImmediate } from 'node:timers/promises';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-work-'));
const { db, server, pinLogin, verifyCode, seedAdmins, sendCode, mail, backupTo } = await import('../server.js');

test('async server work preserves credentials, single-use codes and complete backups', async t => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    db.close(); fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  const created = await post('/api/learner/verify', { email: 'async@test.vn', nickname: 'Async', team: 'BD', pin: '482917' });
  assert.equal(created.status, 200); assert.match(created.headers.get('set-cookie'), /sid=/);
  const user = db.prepare("SELECT * FROM users WHERE email='async@test.vn'").get();
  let settled = false;
  const signingIn = pinLogin({ email: user.email, pin: '482917' }).finally(() => { settled = true; });
  await setImmediate();
  assert.equal(settled, false, 'scrypt leaves the event loop available');
  db.prepare("UPDATE users SET hash='' WHERE id=?").run(user.id); // L&D resets PIN while sign-in is hashing
  assert.equal((await signingIn).status, 401);

  const outbox = []; mail.enabled = true; mail.send = async m => outbox.push(m);
  await sendCode({ email: 'otp@test.vn', purpose: 'signup', nickname: 'OTP', team: 'BD' });
  const otp = /\d{6}/.exec(outbox[0].subject)[0];
  const results = await Promise.all(['593017', '204816'].map(pin => verifyCode({ email: 'otp@test.vn', otp, pin })));
  assert.equal(results.filter(r => r.id).length, 1, 'concurrent requests cannot reuse one code');
  assert.equal(results.filter(r => r.status === 401).length, 1);
  const winner = results[0].id ? '593017' : '204816';
  assert.ok((await pinLogin({ email: 'otp@test.vn', pin: winner })).id);
  mail.enabled = false;

  await seedAdmins('admin@test.vn|Admin|password123');
  const admin = await post('/api/login', { email: 'admin@test.vn', password: 'password123' });
  assert.equal(admin.status, 200);
  assert.equal((await post('/api/login', { email: 'admin@test.vn', password: 'wrong' })).status, 401);
  const cookie = admin.headers.get('set-cookie').split(';')[0];

  db.exec('CREATE TABLE backup_probe(id INTEGER PRIMARY KEY, data TEXT)');
  const insert = db.prepare('INSERT INTO backup_probe(data) VALUES(?)');
  db.exec('BEGIN');
  for (let i = 0; i < 1024; i++) insert.run('x'.repeat(4096));
  db.exec('COMMIT');
  const dest = path.join(process.env.DATA_DIR, 'snapshot.db');
  fs.writeFileSync(dest, 'last good snapshot');
  const copying = backupTo(dest);
  assert.equal(fs.readFileSync(dest, 'utf8'), 'last good snapshot', 'do not publish partial copies');
  assert.equal((await fetch(base + '/api/health')).status, 200);
  await copying;
  const copy = new DatabaseSync(dest);
  assert.equal(copy.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.equal(copy.prepare('SELECT COUNT(*) n FROM backup_probe').get().n, 1024);
  copy.close();
  const download = await fetch(base + '/api/admin/backup', { headers: { Cookie: cookie } });
  assert.equal(download.status, 200);
  const bytes = Buffer.from(await download.arrayBuffer());
  assert.equal(bytes.subarray(0, 15).toString(), 'SQLite format 3');
  const missing = path.join(process.env.DATA_DIR, 'missing', 'snapshot.db');
  await assert.rejects(backupTo(missing));
  assert.equal(fs.readdirSync(process.env.DATA_DIR).some(f => f.endsWith('.tmp')), false);

  const payload = { text: 'nội dung '.repeat(2000) };
  const token = 'b'.repeat(64); db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token, user.id, Date.now());
  const headers = { Cookie: `sid=${token}`, 'Content-Type': 'application/json', 'Accept-Encoding': 'gzip' };
  assert.equal((await fetch(base + '/api/state/test', { method: 'PUT', headers, body: JSON.stringify(payload) })).status, 200);
  const r = await fetch(base + '/api/state/test', { headers });
  assert.equal(r.headers.get('content-encoding'), 'gzip');
  assert.deepEqual(await r.json(), payload);
  assert.equal((await fetch(base + '/missing.html')).status, 404);
});
