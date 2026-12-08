// Pure rules shared by the server and tests: points, dates (Asia/Ho_Chi_Minh), streak, badges, pilot course.

export const COURSE = {
  id: 'comm-m1',
  unit: 'comm-inner', // the Hub knowledge unit this module completes
  title: 'Khóa Giao tiếp · Module 1: Xây dựng nền tảng nội tâm',
  reads: ['r1', 'r2', 'r3'],
  checks: ['rank', 'match1', 'match2', 'mc1', 'mc2', 'mc3', 'fill1', 'fill2'],
  reflections: ['ref1', 'ref2'],
};
COURSE.total = COURSE.reads.length + COURSE.checks.length + COURSE.reflections.length; // 13
COURSE.target = Math.ceil(COURSE.total * 0.7); // 10 — module counts as done at ≥70% of actions

export const CHECK_LABELS = {
  rank: ['Sắp xếp các bước xử lý nhà phê bình nội tâm', 'Nhận diện → nhìn lại theo hướng khác → làm một hoạt động giúp bình tĩnh.'],
  match1: ['Nối chiến lược với mô tả', 'Mindfulness · Cognitive Restructuring · Affirmations.'],
  match2: ['Nối thành phần của Confidence Cycle', 'Belief → Action → Competence.'],
  mc1: ['Trắc nghiệm: Behavior trong Cognitive Triangle', 'Hành vi ảnh hưởng tới tương tác tiếp theo thế nào.'],
  mc2: ['Trắc nghiệm: tinh thần prosilience', 'Chuẩn bị trước cho phản bác thay vì cố hoàn hảo.'],
  mc3: ['Trắc nghiệm: emotional resilience', 'Ghi nhận, bình tâm, rồi trao đổi thẳng thắn.'],
  fill1: ['Điền chỗ trống: Cognitive Triangle', 'Thoughts · Feelings · Behaviors.'],
  fill2: ['Điền chỗ trống: Confidence Cycle', 'Action → Competence → Self-belief → Confidence.'],
};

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
