import { diagramError, blocksError } from './public/learning-diagrams.js';
// Pure rules shared by the server and tests: points, dates (Asia/Ho_Chi_Minh), streak, badges, pilot course.

// Course modules live in the DB (seeded from seed/modules/*.json, edited by L&D in the admin tab).
export const PASS = 0.7; // a module counts as done at ≥70% of its actions
export const PRACTICE_TYPES = ['rank', 'match', 'mc', 'fill', 'reflect'];

// Validates a module as L&D writes it; returns an error string or null.
export function moduleError(m) {
  const ID = /^[\w-]{1,30}$/, txt = v => typeof v === 'string' && v.trim().length > 0;
  if (!m || typeof m !== 'object') return 'Module phải là một object JSON';
  if (!/^[a-z0-9-]{2,23}$/.test(m.id || '')) return 'id module: 2–23 ký tự a-z, 0-9, dấu gạch ngang';
  if (!txt(m.title)) return 'Thiếu title';
  if (!Array.isArray(m.reads) || !Array.isArray(m.practice)) return 'Cần có mảng reads và practice';
  if (m.teams !== undefined && !(Array.isArray(m.teams) && m.teams.length <= 20 && m.teams.every(t => typeof t === 'string' && t.trim()))) return 'teams phải là mảng tên team (để trống = mọi team)';
  const seen = new Set();
  for (const r of m.reads) {
    if (!ID.test(r?.id || '') || seen.has(r.id)) return `reads: id "${r?.id}" thiếu, sai dạng hoặc bị trùng`;
    seen.add(r.id);
    if (!txt(r.title)) return `reads ${r.id}: thiếu title`;
    const error = diagramError(r.diagram); if(error)return `reads ${r.id}: ${error}`;
    const berr = blocksError(r.blocks); if(berr)return `reads ${r.id}: ${berr}`;
  }
  for (const p of m.practice) {
    const at = `practice ${p?.id}`;
    if (!ID.test(p?.id || '') || seen.has(p.id)) return `practice: id "${p?.id}" thiếu, sai dạng hoặc bị trùng`;
    seen.add(p.id);
    if (!PRACTICE_TYPES.includes(p.type)) return `${at}: type phải là một trong ${PRACTICE_TYPES.join(', ')}`;
    const pairs = v => Array.isArray(v) && v.length > 0 && v.every(x => Array.isArray(x) && x.length === 2);
    if (p.type === 'reflect') { if (!txt(p.title) || !txt(p.prompt)) return `${at}: cần title và prompt`; continue; }
    if (p.type !== 'fill' && !txt(p.q)) return `${at}: thiếu câu hỏi q`;
    if (p.type === 'rank' && !(p.items && Array.isArray(p.order) && p.order.length === Object.keys(p.items).length && p.order.every(k => k in p.items))) return `${at}: order phải liệt kê đủ các khóa của items`;
    if (p.type === 'match' && !(pairs(p.terms) && pairs(p.defs) && p.answer && p.terms.every(([t]) => p.defs.some(([d]) => d === p.answer[t])))) return `${at}: terms/defs/answer chưa khớp`;
    if (p.type === 'mc' && !(pairs(p.opts) && p.opts.some(([o]) => o === p.ans))) return `${at}: ans phải là id của một lựa chọn trong opts`;
    if (p.type === 'fill' && !(txt(p.tpl) && Array.isArray(p.bank) && Array.isArray(p.ans) && (p.tpl.match(/\{\d+\}/g) || []).length === p.ans.length && p.ans.every(a => p.bank.includes(a)))) return `${at}: số chỗ trống {0},{1}… phải bằng số đáp án, và đáp án phải có trong bank`;
  }
  if (m.more !== undefined) { // Đọc thêm: optional, no XP, shown as title · source · description
    if (!Array.isArray(m.more) || m.more.length > 20) return 'more (Đọc thêm) phải là mảng, tối đa 20 mục';
    for (const [i, x] of m.more.entries()) {
      if (!x || typeof x !== 'object' || !txt(x.t)) return `more ${i + 1}: thiếu tiêu đề t`;
      if ((x.s != null && typeof x.s !== 'string') || (x.d != null && typeof x.d !== 'string')) return `more ${i + 1}: s (nguồn) và d (mô tả) phải là chữ`;
    }
  }
  if (!seen.size) return 'Module cần ít nhất một hoạt động';
  return null;
}
// Derived ids/labels the server needs for XP, completion and reports.
export function moduleInfo(m) {
  const checks = m.practice.filter(p => p.type !== 'reflect');
  const total = m.reads.length + m.practice.length;
  return {
    id: m.id, unit: m.unit || '', title: [m.course, m.title].filter(Boolean).join(' · '), teams: m.teams || [],
    reads: m.reads.map(r => r.id), checks: checks.map(p => p.id), reflections: m.practice.filter(p => p.type === 'reflect').map(p => p.id),
    labels: Object.fromEntries(checks.map(p => [p.id, [p.report || p.label || p.id, p.hint || '']])),
    total, target: Math.ceil(total * PASS),
  };
}

// Proposal: one currency (XP) for Hub and Course. XP only for finishing real learning, never for time online.
// Each (user, type, item) earns XP once; time is tracked separately (minutes) and drives the daily goal + streak.
export const XP_RULES = {
  ai_read: 5,          // đọc xong một bài Làm việc với AI
  course_read: 5,      // đọc xong một tình huống trong khóa
  unit_complete: 10,   // hoàn thành một đơn vị kiến thức trong Hub
  practice_check: 10,  // làm một bài thực hành (tính dù đúng hay sai)
  reflection: 10,      // nộp một bài phản tư
  apply: 20,           // viết kế hoạch áp dụng sau lộ trình / bài tích hợp
  path_complete: 20,   // xong mọi phần của một lộ trình / bài tích hợp
  module_complete: 30, // xong ≥70% hành động của module (server tự cộng)
  share_validated: 15, // tài liệu chia sẻ được L&D duyệt (chỉ admin tạo)
};
export const TRACK_ONLY = new Set(['ask', 'ask_gap', 'more_read']); // tracked, 0 XP, always recorded

const TZ = 7 * 3600e3;
export const vnDay = (t = Date.now()) => new Date(t + TZ).toISOString().slice(0, 10);
export const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const isWeekend = d => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return w === 0 || w === 6; };
export const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(new Date(s + 'T00:00:00Z'));

export function periodRange(period, d) {
  if (period === 'day') return [d, d];
  if (period === 'week') { const dow = (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7; const s = addDays(d, -dow); return [s, addDays(s, 6)]; }
  const s = d.slice(0, 8) + '01';
  return [s, addDays(addDays(s, 32).slice(0, 8) + '01', -1)];
}
export function daysBetween(a, b) { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; }
export const GOAL_DAYS = { day: 1, week: 3, month: 12 }; // goal-days needed to count as "đạt mục tiêu" in a period

// Weekend days never break a streak (but count when learned).
export function streak(days, today = vnDay()) {
  const set = new Set(days); let d = today, n = 0;
  if (!set.has(d)) d = addDays(d, -1);
  for (let i = 0; i < 400; i++) { if (set.has(d)) n++; else if (!isWeekend(d)) break; d = addDays(d, -1); }
  return n;
}
export function longestStreak(days) {
  const sorted = [...new Set(days)].sort(); let best = 0;
  for (const d of sorted) best = Math.max(best, streak(sorted.filter(x => x <= d), d));
  return best;
}

export const BADGES = [
  ['first', 'Ngày học đầu tiên', 'Ngày đầu tiên bạn học'],
  ['ai3', 'Nhà thám hiểm AI', 'Đọc xong 3 bài về AI'],
  ['module', 'Xong module đầu tiên', 'Hoàn thành một module khóa học'],
  ['connector', 'Người kết nối kiến thức', 'Hoàn thành một bài học tích hợp'],
  ['streak7', 'Chuỗi 7 ngày', '7 ngày học liên tiếp'],
  ['contrib', 'Người đóng góp', 'Chia sẻ tài liệu được L&D duyệt'],
  ['habit30', 'Thói quen 30 ngày', '30 ngày học liên tiếp'],
];
export function badgesFor({ days, aiReads, modules, integrated, validated, curStreak }) {
  const b = [];
  if (days > 0) b.push('first');
  if (aiReads >= 3) b.push('ai3');
  if (modules > 0) b.push('module');
  if (integrated > 0) b.push('connector');
  if (curStreak >= 7) b.push('streak7');
  if (validated > 0) b.push('contrib');
  if (curStreak >= 30) b.push('habit30');
  return b;
}
