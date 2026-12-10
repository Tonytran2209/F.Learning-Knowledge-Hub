// Self-check of the rules that matter for the pilot: XP once per item, module at ≥70%, streak, report periods.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-'));
const { periodRange, streak, moduleError, moduleInfo } = await import('../lib.js');
const { db, recordEvent, buildMe, buildReport, beat, learnerAuth, seedAdmins, magicStart, magicFinish, mail, limited, mergeUsers, ai, askPip } = await import('../server.js');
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
  assert.deepEqual(me.modules[0], { id: 'comm-m1', unit: 'comm-inner', title: 'Khóa Giao tiếp · Module 1: Xây dựng nền tảng nội tâm', total: 13, target: 10, n: 10, done: true });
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

test('learner signs up with email + nickname + team, signs back in only with the same nickname', () => {
  assert.equal(learnerAuth({ email: 'hoc@f.vn', nickname: 'Mèo Con' }).status, 400); // team required on sign-up
  assert.equal(learnerAuth({ email: 'hoc@f.vn', nickname: 'Mèo Con', team: 'Không có' }).status, 400);
  const a = learnerAuth({ email: 'Hoc@F.vn', nickname: 'Mèo Con', team: 'BD' });
  assert.ok(a.created);
  assert.equal(learnerAuth({ email: 'hoc@f.vn', nickname: 'mèo con ' }).id, a.id);
  assert.equal(learnerAuth({ email: 'hoc@f.vn', nickname: 'Cún' }).status, 401);
  assert.equal(learnerAuth({ email: 'hoc@f.vn', nickname: 'Cún' }).error, 'Email hoặc nickname chưa khớp với tài khoản đã đăng ký');
  assert.equal(learnerAuth({ email: 'sai', nickname: 'Cún' }).status, 400);
  assert.equal(db.prepare('SELECT team FROM users WHERE id=?').get(a.id).team, 'BD');
  db.prepare(`UPDATE users SET team='' WHERE id=?`).run(a.id); // simulate an account created before teams were asked
});

test('admins are pre-seeded, cannot use the learner flow, and are dropped when removed from the list', () => {
  assert.equal(seedAdmins('ld@f.vn|L&D Hà|matkhau123; bad|x|1'), 1);
  assert.equal(db.prepare(`SELECT role FROM users WHERE email='ld@f.vn'`).get().role, 'admin');
  assert.equal(learnerAuth({ email: 'ld@f.vn', nickname: 'L&D Hà' }).status, 401); // same reply as a wrong nickname
  const adminView = buildReport({ role: 'admin' }, { team: 'all' });
  assert.ok(!adminView.memberRows.some(m => m.name === 'L&D Hà')); // admins are not learners in reports
  assert.equal(buildReport({ role: 'admin' }, { team: 'none' }).members, 1); // the unassigned learner above
  seedAdmins('');
  assert.equal(db.prepare(`SELECT role FROM users WHERE email='ld@f.vn'`).get().role, 'learner');
});

test('magic link: sign-up details travel in a one-time token, admins get nothing', async () => {
  const outbox = []; mail.enabled = true; mail.send = async m => outbox.push(m);
  assert.equal((await magicStart({ email: 'moi@f.vn' })).status, 400); // new email needs nickname + team
  assert.ok((await magicStart({ email: 'moi@f.vn', nickname: 'Mới', team: 'BD' })).sent);
  assert.equal(db.prepare(`SELECT COUNT(*) c FROM users WHERE email='moi@f.vn'`).get().c, 0); // not created until the link is used
  const token = /t=([a-f0-9]{64})/.exec(outbox[0].text)[1];
  const id = magicFinish(token);
  assert.equal(db.prepare('SELECT name, team FROM users WHERE id=?').get(id).team, 'BD');
  assert.equal(magicFinish(token), null); // single use
  assert.ok((await magicStart({ email: 'moi@f.vn' })).sent); // returning learner: email only
  assert.equal(magicFinish(/t=([a-f0-9]{64})/.exec(outbox[1].text)[1]), id);
  seedAdmins('boss@f.vn|Boss|matkhau123');
  assert.ok((await magicStart({ email: 'boss@f.vn' })).sent);
  assert.equal(outbox.length, 2);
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
