// Self-check of the rules that matter for the pilot: XP once per item, module at ≥70%, streak, report periods.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-'));
const { periodRange, streak, moduleError, moduleInfo } = await import('../lib.js');
const { db, recordEvent, buildMe, buildReport, beat, seedAdmins, pinLogin, sendCode, verifyCode, pinError, mail, limited, mergeUsers, ai, askPip, digestEmail, runDigests } = await import('../server.js');
const M1 = JSON.parse(fs.readFileSync(new URL('../seed/modules/comm-m1.json', import.meta.url)));
const COURSE = moduleInfo(M1);
const mk = (email, team, role = 'learner') => db.prepare(`INSERT INTO users(email,name,team,role,salt,hash,created_at) VALUES(?,?,?,?, 's','h',0) RETURNING *`).get(email, email.split('@')[0], team, role);

test('period ranges', () => {
  assert.deepEqual(periodRange('week', '2026-12-10'), ['2026-12-07', '2026-12-13']); // Thu → Mon..Sun
  assert.deepEqual(periodRange('month', '2026-02-15'), ['2026-02-01', '2026-02-28']);
  assert.deepEqual(periodRange('day', '2026-12-10'), ['2026-12-10', '2026-12-10']);
});

test('weekend does not break streak', () => {
  assert.equal(streak(['2026-12-04', '2026-12-07'], '2026-12-07'), 2); // Fri + Mon
  assert.equal(streak(['2026-12-03', '2026-12-07'], '2026-12-07'), 1); // Fri missing breaks it
});

test('XP once per item, module auto-completes at 70%, report aggregates', () => {
  const a = mk('a@f.vn', 'Account'), lead = mk('lead@f.vn', 'Account', 'lead'), other = mk('b@f.vn', 'BD');
  assert.ok(recordEvent(a, { type: 'ai_read', item: 'ai-long' }).ok);
  assert.ok(recordEvent(a, { type: 'ai_read', item: 'ai-long' }).dup);
  assert.equal(buildMe(a).xp, 5);
  assert.ok(recordEvent(a, { type: 'share_validated', item: 'x' }).error);
  assert.ok(recordEvent(a, { type: 'unit_complete', item: COURSE.unit }).error);
  assert.ok(recordEvent(a, { type: 'path_complete', item: 'path:x', meta: { ids: ['x-silent'] } }).error);
  assert.equal(COURSE.total, 13); assert.equal(COURSE.target, 10);
  assert.ok(recordEvent(a, { type: 'course_read', item: 'r1' }).error); // items carry the module prefix
  const acts = [...COURSE.reads.map(i => ['course_read', 'comm-m1:' + i]), ...COURSE.checks.map(i => ['practice_check', 'comm-m1:' + i])];
  acts.slice(0, COURSE.target - 1).forEach(([type, item], k) => recordEvent(a, { type, item, correct: k % 2 === 0 }));
  assert.equal(buildMe(a).modules[0].done, false);
  recordEvent(a, { type: acts[COURSE.target - 1][0], item: acts[COURSE.target - 1][1], correct: false });
  const me = buildMe(a);
  assert.deepEqual(me.modules[0], { id: 'comm-m1', unit: 'comm-inner', title: 'Khóa Giao tiếp · Module 1: Xây dựng nền tảng nội tâm', total: 13, target: 10, n: 10, done: true, team: 0, publishedAt: 0 });
  assert.ok(me.done[COURSE.unit]);
  assert.equal(me.xp, 5 + 3 * 5 + 7 * 10 + 30);
  beat(a, 'comm-m1');
  recordEvent(other, { type: 'ask_gap', meta: { text: 'ngoài team' } });
  recordEvent(a, { type: 'ask_gap', meta: { text: 'Cách ước giá animation' } });
  const r = buildReport(lead, { period: 'week' });
  assert.equal(r.team, 'Account');
  assert.equal(r.members, 2);
  assert.equal(r.active, 1);
  assert.equal(r.courseProgress.completed, 1);
  assert.equal(r.checks.length, 3);
  assert.deepEqual(r.gaps, [['Cách ước giá animation', 1]]);
  assert.equal(buildReport({ role: 'admin' }, { period: 'month', team: 'all' }).members, 3);
});

test('without email: sign up with nickname + team + PIN, sign in with email + PIN, reset with nickname', async () => {
  mail.enabled = false;
  assert.equal((await verifyCode({ email: 'hoc@f.vn', nickname: 'Mèo Con', team: 'BD', pin: '482917' })).status, undefined);
  assert.equal((await pinLogin({ email: 'Hoc@F.vn', pin: '482917' })).id > 0, true);
  assert.equal((await pinLogin({ email: 'hoc@f.vn', pin: '111111' })).status, 401);
  assert.equal((await pinLogin({ email: 'khongco@f.vn', pin: '482917' })).error, (await pinLogin({ email: 'hoc@f.vn', pin: '000001' })).error); // same reply
  assert.equal((await verifyCode({ email: 'hoc@f.vn', nickname: 'Cún', pin: '593017' })).status, 401); // wrong nickname cannot reset
  assert.ok((await verifyCode({ email: 'hoc@f.vn', nickname: 'mèo con', pin: '593017' })).id);
  assert.equal((await pinLogin({ email: 'hoc@f.vn', pin: '482917' })).status, 401);
  assert.ok((await pinLogin({ email: 'hoc@f.vn', pin: '593017' })).id);
  assert.equal((await verifyCode({ email: 'moi2@f.vn', nickname: 'A B', team: 'Không có', pin: '593017' })).status, 400);
  assert.ok(pinError('123456') && pinError('777777') && pinError('12345') && !pinError('593017'));
  const id = (await pinLogin({ email: 'hoc@f.vn', pin: '593017' })).id;
  db.prepare(`UPDATE users SET team='' WHERE id=?`).run(id); // simulate an account created before teams were asked
});

test('admins are pre-seeded, cannot use the learner flow, and are dropped when removed from the list', async () => {
  assert.equal(await seedAdmins('ld@f.vn|L&D Hà|matkhau123; bad|x|1'), 1);
  assert.equal(db.prepare(`SELECT role FROM users WHERE email='ld@f.vn'`).get().role, 'admin');
  assert.equal((await pinLogin({ email: 'ld@f.vn', pin: '593017' })).status, 401); // admins cannot use the learner sign-in
  const adminView = buildReport({ role: 'admin' }, { team: 'all' });
  assert.ok(!adminView.memberRows.some(m => m.name === 'L&D Hà')); // admins are not learners in reports
  assert.equal(buildReport({ role: 'admin' }, { team: 'none' }).members, 1); // the unassigned learner above
  await seedAdmins('');
  assert.equal(db.prepare(`SELECT role FROM users WHERE email='ld@f.vn'`).get().role, 'learner');
});

test('with email: a 6-digit code confirms sign-up and PIN reset; admins get no code', async () => {
  const outbox = []; mail.enabled = true; mail.send = async m => outbox.push(m);
  const otp = () => /(\d{6})/.exec(outbox.at(-1).subject)[1];
  assert.equal((await sendCode({ email: 'moi@f.vn', purpose: 'signup' })).status, 400); // nickname + team needed
  assert.ok((await sendCode({ email: 'moi@f.vn', purpose: 'signup', nickname: 'Mới', team: 'BD' })).sent);
  assert.equal(db.prepare(`SELECT COUNT(*) c FROM users WHERE email='moi@f.vn'`).get().c, 0); // not created until the code is used
  assert.equal((await verifyCode({ email: 'moi@f.vn', otp: '000000', pin: '593017' })).status, 401);
  const code1 = otp();
  const r = (await verifyCode({ email: 'moi@f.vn', otp: code1, pin: '593017' }));
  assert.ok(r.created);
  assert.equal(db.prepare('SELECT team FROM users WHERE id=?').get(r.id).team, 'BD');
  assert.equal((await verifyCode({ email: 'moi@f.vn', otp: code1, pin: '204816' })).status, 401); // single use
  assert.equal((await pinLogin({ email: 'moi@f.vn', pin: '593017' })).id, r.id);
  assert.ok((await sendCode({ email: 'moi@f.vn', purpose: 'reset' })).sent); // forgot PIN
  assert.equal((await verifyCode({ email: 'moi@f.vn', otp: otp(), pin: '204816' })).id, r.id);
  assert.equal((await pinLogin({ email: 'moi@f.vn', pin: '204816' })).id, r.id);
  const n = outbox.length;
  assert.ok((await sendCode({ email: 'khongco@f.vn', purpose: 'reset' })).sent); // same reply, no mail
  await seedAdmins('boss@f.vn|Boss|matkhau123');
  assert.ok((await sendCode({ email: 'boss@f.vn', purpose: 'reset' })).sent);
  assert.equal(outbox.length, n);
  mail.enabled = false;
});

test('rate limit, merge keeps XP once, module validation', () => {
  for (let i = 0; i < 5; i++) assert.equal(limited('t:x', 5), false);
  assert.equal(limited('t:x', 5), true);
  const a = mk('dup1@f.vn', 'BD'), b = mk('dup2@f.vn', 'BD');
  recordEvent(a, { type: 'ai_read', item: 'ai-recap' }); recordEvent(b, { type: 'ai_read', item: 'ai-recap' }); recordEvent(a, { type: 'ai_read', item: 'ai-critic' });
  beat(a, 'hub');
  mergeUsers(a.id, b.id);
  assert.equal(buildMe(b).xp, 10);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM users WHERE id=?').get(a.id).c, 0);
  assert.equal(moduleError(M1), null);
  assert.match(moduleError({ ...M1, practice: [...M1.practice, { id: 'mcx', type: 'mc', q: 'Q?', opts: [['a', 'A']], ans: 'b' }] }), /ans/);
  assert.match(moduleError({ ...M1, reads: [...M1.reads, M1.reads[0]] }), /trùng/);
  assert.equal(moduleError({ ...M1, more: [] }), null);
  assert.match(moduleError({ ...M1, more: [{ s: 'Nguồn' }] }), /more 1: thiếu tiêu đề/);
  assert.match(moduleError({ ...M1, more: [{ t: 'Bài', d: 5 }] }), /more 1: s \(nguồn\)/);
  assert.match(moduleError({ ...M1, more: 'x' }), /more \(Đọc thêm\)/);
});

test('Pip AI: only visible catalogue ids survive, no pick means a recorded learning need', async () => {
  const u = mk('pip@f.vn', 'BD');
  let sent;
  ai.complete = async (messages) => { sent = messages; return { say: 'Bài này hợp nhất.', picks: [{ id: 'comm-inner', why: 'Đúng chủ đề tự tin' }, { id: 'ai-long', why: 'đã ẩn' }, { id: 'khong-co', why: 'bịa' }], need: false }; };
  const r = await askPip(u, { text: 'Tôi hay run khi thuyết trình', history: [{ from: 'me', text: 'chào' }] });
  assert.deepEqual(r.recs.map(x => x.id), ['comm-inner']); // hidden sample and invented ids are dropped
  assert.ok(!JSON.stringify(sent).includes('pip@f.vn')); // the learner's identity never goes to the model
  assert.ok(sent[0].content.includes('comm-inner') && !sent[0].content.includes('ai-long'));
  ai.complete = async () => ({ say: 'Chưa có.', picks: [], need: true });
  const g = await askPip(u, { text: 'Cách ước giá dự án 3D' });
  assert.ok(g.gap);
  assert.equal(db.prepare(`SELECT COUNT(*) c FROM events WHERE user_id=? AND type='ask_gap'`).get(u.id).c, 1);
  assert.equal((await askPip(u, { text: 'a' })).status, 400);
});

test('report digests: Monday 9:00 weekly and the 1st monthly, leads get their team, admins all, never twice', async () => {
  const outbox = []; mail.enabled = true; mail.send = async m => outbox.push(m);
  await seedAdmins('ld2@f.vn|L&D Hai|matkhau123');
  db.prepare(`UPDATE users SET role='lead' WHERE email='lead@f.vn'`).run(); // Account team lead from the first test
  const t = d => Date.parse(d + '+07:00');
  assert.deepEqual(await runDigests(t('2026-12-14T08:59:00')), []); // Monday, before 9:00
  const sent = await runDigests(t('2026-12-14T09:05:00'));
  assert.ok(sent.includes('week:lead@f.vn') && sent.includes('week:ld2@f.vn'));
  const lead = outbox.find(m => /Team Account/.test(m.subject));
  assert.match(lead.subject, /tuần 07\/12 – 13\/12/);
  assert.ok(lead.html.includes('Xem báo cáo đầy đủ') && !lead.html.includes('Team BD'));
  assert.ok(outbox.some(m => /Tất cả team/.test(m.subject)));
  assert.deepEqual(await runDigests(t('2026-12-14T10:00:00')), []); // already sent this week
  assert.deepEqual(await runDigests(t('2026-12-15T09:30:00')), []); // Tuesday: nothing due
  const monthly = await runDigests(t('2027-01-01T09:00:00'));
  assert.ok(monthly.every(x => x.startsWith('month:')) && monthly.length > 0);
  assert.match(outbox.at(-1).subject, /tháng 12\/2026/);
  mail.enabled = false;
});

test('retrying a checked practice never grants extra XP or rewrites first-attempt reporting', () => {
  const u = mk('retry@f.vn', 'Retry'), item = 'comm-m1:' + COURSE.checks[0];
  assert.ok(recordEvent(u, { type: 'practice_check', item, correct: false }).ok);
  assert.ok(recordEvent(u, { type: 'practice_check', item, correct: true }).dup);
  const me = buildMe(u);
  assert.equal(me.xp, 10);
  assert.equal(me.modules[0].n, 1);
  const ev = db.prepare("SELECT correct FROM events WHERE user_id=? AND type='practice_check'").all(u.id);
  assert.deepEqual(ev.map(e => e.correct), [0]);
});
