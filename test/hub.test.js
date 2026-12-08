// Self-check of the rules that matter for the pilot: XP once per item, module at ≥70%, streak, report periods.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-'));
const { periodRange, streak, COURSE } = await import('../lib.js');
const { db, recordEvent, buildMe, buildReport, beat, learnerAuth, seedAdmins } = await import('../server.js');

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
  const mk = (email, team, role = 'learner') => db.prepare(`INSERT INTO users(email,name,team,role,salt,hash,created_at) VALUES(?,?,?,?, 's','h',0) RETURNING *`).get(email, email.split('@')[0], team, role);
  const a = mk('a@f.vn', 'Account'), lead = mk('lead@f.vn', 'Account', 'lead'), other = mk('b@f.vn', 'BD');
  assert.ok(recordEvent(a, { type: 'ai_read', item: 'ai-long' }).ok);
  assert.ok(recordEvent(a, { type: 'ai_read', item: 'ai-long' }).dup);
  assert.equal(buildMe(a).xp, 5);
  assert.ok(recordEvent(a, { type: 'share_validated', item: 'x' }).error);
  assert.ok(recordEvent(a, { type: 'unit_complete', item: COURSE.unit }).error);
  assert.ok(recordEvent(a, { type: 'path_complete', item: 'path:x', meta: { ids: ['x-silent'] } }).error);
  const acts = [...COURSE.reads.map(i => ['course_read', i]), ...COURSE.checks.map(i => ['practice_check', i])];
  acts.slice(0, COURSE.target - 1).forEach(([type, item], k) => recordEvent(a, { type, item, correct: k % 2 === 0 }));
  assert.equal(buildMe(a).moduleDone, false);
  recordEvent(a, { type: acts[COURSE.target - 1][0], item: acts[COURSE.target - 1][1], correct: false });
  const me = buildMe(a);
  assert.equal(me.moduleDone, true);
  assert.ok(me.done[COURSE.unit]);
  assert.equal(me.xp, 5 + 3 * 5 + 7 * 10 + 30);
  beat(a, 'course');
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
  assert.equal(learnerAuth({ email: 'sai', nickname: 'Cún' }).status, 400);
  assert.equal(db.prepare('SELECT team FROM users WHERE id=?').get(a.id).team, 'BD');
  db.prepare(`UPDATE users SET team='' WHERE id=?`).run(a.id); // simulate an account created before teams were asked
});

test('admins are pre-seeded, cannot use the learner flow, and are dropped when removed from the list', () => {
  assert.equal(seedAdmins('ld@f.vn|L&D Hà|matkhau123; bad|x|1'), 1);
  assert.equal(db.prepare(`SELECT role FROM users WHERE email='ld@f.vn'`).get().role, 'admin');
  assert.equal(learnerAuth({ email: 'ld@f.vn', nickname: 'L&D Hà' }).status, 403);
  const adminView = buildReport({ role: 'admin' }, { team: 'all' });
  assert.ok(!adminView.memberRows.some(m => m.name === 'L&D Hà')); // admins are not learners in reports
  assert.equal(buildReport({ role: 'admin' }, { team: 'none' }).members, 1); // the unassigned learner above
  seedAdmins('');
  assert.equal(db.prepare(`SELECT role FROM users WHERE email='ld@f.vn'`).get().role, 'learner');
});
