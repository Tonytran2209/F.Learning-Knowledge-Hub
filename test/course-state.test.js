import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { freshPractice, practiceCorrect, practiceReady, restorePractice, practiceAttempted } from '../public/course-state.js';
const module = JSON.parse(fs.readFileSync(new URL('../seed/modules/comm-m1.json', import.meta.url)));
const answered = (p, ok) => {
  const s = freshPractice(p);
  if (p.type === 'rank') s.order = ok ? [...p.order] : [...p.order].reverse();
  if (p.type === 'match') s.pairs = Object.fromEntries(p.terms.map(([id], i) => [id, ok ? p.answer[id] : p.answer[p.terms[(i + 1) % p.terms.length][0]]]));
  if (p.type === 'mc') s.choice = ok ? p.ans : p.opts.find(([id]) => id !== p.ans)[0];
  if (p.type === 'fill') s.blanks = Object.fromEntries(p.ans.map((v, k) => [k, ok ? v : p.bank.find(w => w !== v)]));
  return s;
};
for (const type of ['rank', 'match', 'mc', 'fill']) {
  test(`${type}: selecting is not a checked attempt; retry preserves participation and last result`, () => {
    const p = module.practice.find(p => p.type === type);
    assert.equal(practiceReady(p, freshPractice(p)), false);
    const wrong = answered(p, false), right = answered(p, true);
    assert.equal(practiceReady(p, wrong), true);
    assert.equal(practiceAttempted(wrong), false);
    assert.equal(practiceCorrect(p, wrong), false);
    const checked = { ...wrong, done: 1, attempted: true, result: false };
    const retry = restorePractice(p, { ...freshPractice(p), attempted: checked.attempted, result: checked.result });
    assert.equal(retry.done, 0);
    assert.equal(practiceReady(p, retry), false);
    assert.equal(practiceAttempted(retry), true);
    assert.equal(retry.result, false);
    const corrected = restorePractice(p, { ...right, done: 1, attempted: true, result: practiceCorrect(p, right) });
    assert.equal(corrected.result, true);
    assert.equal(practiceAttempted(corrected), true);
  });
  test(`${type}: restores checked results from legacy state without losing progress`, () => {
    const p = module.practice.find(p => p.type === type);
    for (const ok of [false, true]) {
      const answer = answered(p, ok);
      const saved = type === 'mc' ? answer.choice : { ...answer, done: 1 };
      const restored = restorePractice(p, saved);
      assert.equal(restored.result, ok);
      assert.equal(practiceAttempted(restored), true);
    }
  });
}
test('reflection remains an ungraded submitted activity', () => {
  const p = module.practice.find(p => p.type === 'reflect');
  const s = restorePractice(p, { done: 1, text: 'Bài phản tư đã lưu' });
  assert.equal(s.result, null);
  assert.equal(practiceAttempted(s), true);
  assert.equal(s.text, 'Bài phản tư đã lưu');
});
