// A checked activity counts once toward participation; its latest result is tracked separately.
export function freshPractice(p) {
  const answers = { rank: { order: [] }, match: { pairs: {} }, mc: { choice: null }, fill: { blanks: {} }, reflect: { text: '' } };
  return { done: 0, attempted: false, result: null, ...answers[p.type] };
}
export function practiceCorrect(p, s) {
  if (p.type === 'rank') return s.order.length === p.order.length && s.order.every((v, i) => v === p.order[i]);
  if (p.type === 'match') return p.terms.every(([id]) => s.pairs[id] === p.answer[id]);
  if (p.type === 'mc') return s.choice === p.ans;
  if (p.type === 'fill') return p.ans.every((v, k) => s.blanks[k] === v);
  return null;
}
export function practiceReady(p, s) {
  if (p.type === 'rank') return s.order.length === Object.keys(p.items).length;
  if (p.type === 'match') return p.terms.every(([id]) => p.defs.some(([d]) => d === s.pairs[id]));
  if (p.type === 'mc') return p.opts.some(([id]) => id === s.choice);
  if (p.type === 'fill') return p.ans.every((_, k) => p.bank.includes(s.blanks[k]));
  return false;
}
export function restorePractice(p, saved) {
  // Older MC state was the answer string; other types used done without an explicit result.
  const old = p.type === 'mc' && typeof saved === 'string' ? { choice: saved, done: 1 } : saved;
  const s = { ...freshPractice(p), ...(old && typeof old === 'object' ? old : {}) };
  s.attempted = !!(s.attempted || s.done);
  if (s.done && typeof s.result !== 'boolean') s.result = practiceCorrect(p, s);
  return s;
}
export const practiceAttempted = s => !!(s.attempted || s.done);
