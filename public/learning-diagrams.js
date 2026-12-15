// Shared structured data: the Hub owns markup; model output is always text.
export const DIAGRAM_TYPES = ['process','cycle','hub','pillars','compare','matrix','spectrum','timeline'];
const COUNT = {process:[2,6],cycle:[2,6],hub:[2,6],pillars:[2,6],compare:[2,3],matrix:[4,4],spectrum:[3,5],timeline:[2,6]};
const KIND = {process:'Quy trình',cycle:'Chu trình',hub:'Nhóm nguyên tắc',pillars:'Trụ cột',compare:'So sánh',matrix:'Ma trận',spectrum:'Thang mức độ',timeline:'Dòng thời gian'};
const AXES = {matrix:'xy',spectrum:'x'};
// Fixed icon set (Lucide shapes). AI may only name one of these; 'none' means no icon.
export const DIAGRAM_ICONS = {
  target:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  message:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  lightbulb:'<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z"/>',
  heart:'<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  shield:'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  check:'<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  alert:'<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  growth:'<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  refresh:'<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M8 16H3v5"/>',
  book:'<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  compass:'<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36z"/>',
  flag:'<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  eye:'<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  smile:'<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01"/><path d="M15 9h.01"/>',
  zap:'<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  star:'<path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>',
  pen:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  pulse:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  layers:'<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
};
const text = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const only = (o, keys) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every(k => keys.includes(k));
const axisOk = a => only(a, ['label','from','to']) && text(a.label, 60) && text(a.from, 40) && text(a.to, 40);
export function diagramError(d) {
  if (d == null) return null; // Drafts and existing lessons may have no diagram.
  if (!d || typeof d !== 'object' || Array.isArray(d) || !DIAGRAM_TYPES.includes(d.type)) return 'Sơ đồ: chọn ' + DIAGRAM_TYPES.join(', ');
  if (!only(d, ['type','title','steps','caption','source','axes'])) return 'Sơ đồ: chỉ nhận dữ liệu, không nhận mã hoặc markup';
  if (!text(d.title, 160)) return 'Sơ đồ: tiêu đề tối đa 160 ký tự';
  if (d.caption !== undefined && !text(d.caption, 400)) return 'Sơ đồ: caption tối đa 400 ký tự';
  const [min, max] = COUNT[d.type];
  if (!Array.isArray(d.steps) || d.steps.length < min || d.steps.length > max) return `Sơ đồ ${d.type}: cần ${min === max ? min : min + '–' + max} mục`;
  if (d.steps.some(s => !only(s, ['title','description','icon','emphasis']) || !text(s.title, 80) || !(s.description === undefined || s.description === '' || text(s.description, 240)))) return 'Sơ đồ: mỗi mục cần title (80) và description (240 ký tự)';
  if (d.steps.some(s => s.icon !== undefined && s.icon !== 'none' && !Object.hasOwn(DIAGRAM_ICONS, s.icon))) return 'Sơ đồ: icon không có trong bộ icon của Hub';
  if (d.steps.some(s => s.emphasis !== undefined && typeof s.emphasis !== 'boolean') || d.steps.filter(s => s.emphasis).length > 2) return 'Sơ đồ: tối đa 2 mục trọng tâm';
  if (new Set(d.steps.map(s => s.title.trim().toLocaleLowerCase())).size !== d.steps.length) return 'Sơ đồ: tên các mục phải khác nhau';
  const need = AXES[d.type];
  if (!need && d.axes != null) return 'Sơ đồ: chỉ matrix và spectrum có trục';
  if (need && !(only(d.axes, ['x','y']) && axisOk(d.axes.x) && (need === 'xy' ? axisOk(d.axes.y) : d.axes.y == null))) return need === 'xy' ? 'Sơ đồ matrix: cần trục x và y (label, from, to)' : 'Sơ đồ spectrum: cần trục x (label, from, to), y là null';
  if (d.source !== undefined && !(only(d.source, ['location','quote']) && text(d.source.location, 200) && text(d.source.quote, 1200))) return 'Sơ đồ: cần vị trí và trích dẫn nguồn';
  return null;
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = n => n && n !== 'none' ? `<span class="ld-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${DIAGRAM_ICONS[n]}</svg></span>` : '';
const card = (s, i, num) => `<div class="ld-card${s.emphasis ? ' is-key' : ''}" data-tone="${i % 3}">${s.emphasis ? '<span class="ld-key">Trọng tâm</span>' : ''}
  <div class="ld-head">${num ? `<span class="ld-num">${i + 1}</span>` : ''}${icon(s.icon)}<strong>${esc(s.title)}</strong></div>${s.description ? `<p>${esc(s.description)}</p>` : ''}</div>`;
const items = (steps, from = 0, num = false, extra = () => '') => steps.map((s, i) => `<li class="ld-item">${extra(i + from)}${card(s, i + from, num)}</li>`).join('');
const LAYOUT = {
  process: d => `<ol class="ld-flow" role="list">${items(d.steps, 0, true)}</ol>`,
  timeline: d => `<ol class="ld-time" role="list">${items(d.steps, 0, false, () => '<span class="ld-dot" aria-hidden="true"></span>')}</ol>`,
  cycle: d => { const k = Math.ceil(d.steps.length / 2);
    return `<div class="ld-cycle" style="--k:${k}"><ol class="ld-row ld-top" role="list">${items(d.steps.slice(0, k), 0, true)}</ol>
    <div class="ld-mid" aria-hidden="true"><span class="ld-up"></span><span class="ld-center">${icon('refresh')}Vòng lặp</span><span class="ld-down"></span></div>
    <ol class="ld-row ld-bot" role="list" start="${k + 1}">${items(d.steps.slice(k), k, true)}</ol>
    <p class="ld-back">${icon('refresh')}Quay lại bước 1</p></div>`; },
  hub: d => { const k = Math.ceil(d.steps.length / 2);
    return `<div class="ld-hub" style="--k:${k}"><ul class="ld-ring ld-top" role="list">${items(d.steps.slice(0, k))}</ul><div class="ld-core"><span>${esc(d.title)}</span></div><ul class="ld-ring ld-bot" role="list">${items(d.steps.slice(k), k)}</ul></div>`; },
  pillars: d => `<div class="ld-pillars"><div class="ld-roof"><span>${esc(d.title)}</span></div><ul class="ld-cols" role="list">${items(d.steps)}</ul><div class="ld-base" aria-hidden="true"></div></div>`,
  compare: d => `<ul class="ld-compare" role="list">${items(d.steps)}</ul>`,
  matrix: d => { const {x, y} = d.axes, pos = [[y.to, x.from], [y.to, x.to], [y.from, x.from], [y.from, x.to]];
    return `<div class="ld-matrix"><div class="ld-y"><span>${esc(y.from)}</span><b>${esc(y.label)}</b><span>${esc(y.to)}</span></div>
    <ul class="ld-quads" role="list">${items(d.steps, 0, false, i => `<span class="ld-q">${esc(y.label)}: ${esc(pos[i][0])} · ${esc(x.label)}: ${esc(pos[i][1])}</span>`)}</ul>
    <div class="ld-x"><span>${esc(x.from)}</span><b>${esc(x.label)}</b><span>${esc(x.to)}</span></div></div>`; },
  spectrum: d => { const {x} = d.axes;
    return `<div class="ld-spectrum"><div class="ld-bar"><span>${esc(x.from)}</span><b>${esc(x.label)}</b><span>${esc(x.to)}</span></div><ol class="ld-marks" role="list">${items(d.steps, 0, false, () => '<span class="ld-dot" aria-hidden="true"></span>')}</ol></div>`; },
};
const TITLE_IN_DRAWING = new Set(['hub','pillars']);
export function renderDiagram(d) {
  if (!d || diagramError(d)) return '';
  return `<figure class="learning-diagram learning-diagram--${d.type}" style="--n:${d.steps.length}"><figcaption><span class="learning-diagram-kind">${KIND[d.type]}</span>${TITLE_IN_DRAWING.has(d.type) ? `<span class="ld-sr">${esc(d.title)}</span>` : `<strong>${esc(d.title)}</strong>`}</figcaption>
    ${LAYOUT[d.type](d)}
    ${d.caption ? `<p class="learning-diagram-caption">${esc(d.caption)}</p>` : ''}
    ${d.source ? `<p class="learning-diagram-source">Nguồn: ${esc(d.source.location)}</p>` : ''}</figure>`;
}

// Reading blocks: small typed presentations inside a read (key point, figure, checklist, sample dialogue, before/after).
// Same contract as diagrams: data in, Hub-owned markup out, everything escaped.
export const BLOCK_TYPES = ['keypoint','stat','checklist','dialogue','beforeafter'];
const BLOCK_KEYS = {keypoint:['title','text'],stat:['value','text'],checklist:['title','items'],dialogue:['title','lines'],beforeafter:['title','rows']};
const sourceOk = s => s === undefined || (only(s, ['location','quote']) && text(s.location, 200) && text(s.quote, 1200));
function blockError(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b) || !BLOCK_TYPES.includes(b.type)) return 'Khối trình bày: chọn ' + BLOCK_TYPES.join(', ');
  if (!only(b, ['type','source',...BLOCK_KEYS[b.type]])) return `Khối ${b.type}: chỉ nhận dữ liệu, không nhận mã hoặc markup`;
  if (!sourceOk(b.source)) return `Khối ${b.type}: cần vị trí và trích dẫn nguồn`;
  const n = (a, min, max) => Array.isArray(a) && a.length >= min && a.length <= max;
  switch (b.type) {
    case 'keypoint': return text(b.title, 80) && text(b.text, 300) ? null : 'Khối keypoint: title (80) và text (300 ký tự)';
    case 'stat': return text(b.value, 16) && text(b.text, 200) ? null : 'Khối stat: value (16) và text (200 ký tự)';
    case 'checklist': return text(b.title, 80) && n(b.items, 2, 6) && b.items.every(i => text(i, 140)) ? null : 'Khối checklist: title (80) và 2–6 mục (140 ký tự)';
    case 'dialogue': return text(b.title, 80) && n(b.lines, 2, 8) && b.lines.every(l => only(l, ['speaker','text']) && text(l.speaker, 40) && text(l.text, 240)) && new Set(b.lines.map(l => l.speaker.trim())).size <= 3 ? null : 'Khối dialogue: title (80), 2–8 lượt {speaker (40), text (240)}, tối đa 3 người nói';
    case 'beforeafter': return text(b.title, 80) && n(b.rows, 2, 5) && b.rows.every(r => only(r, ['before','after']) && text(r.before, 160) && text(r.after, 160)) ? null : 'Khối beforeafter: title (80) và 2–5 dòng {before, after} (160 ký tự)';
  }
}
export function blocksError(blocks) {
  if (blocks == null) return null;
  if (!Array.isArray(blocks) || blocks.length > 3) return 'Khối trình bày: tối đa 3 khối mỗi bài đọc';
  for (const b of blocks) { const e = blockError(b); if (e) return e; }
  return null;
}
const BLOCK = {
  keypoint: b => `<aside class="lb lb-keypoint">${icon('lightbulb')}<div><strong>${esc(b.title)}</strong><p>${esc(b.text)}</p></div></aside>`,
  stat: b => `<aside class="lb lb-stat"><span class="lb-value">${esc(b.value)}</span><p>${esc(b.text)}</p></aside>`,
  checklist: b => `<section class="lb lb-checklist"><strong class="lb-title">${esc(b.title)}</strong><ul role="list">${b.items.map(i => `<li>${icon('check')}<span>${esc(i)}</span></li>`).join('')}</ul></section>`,
  dialogue: b => { const who = [...new Set(b.lines.map(l => l.speaker.trim()))];
    return `<section class="lb lb-dialogue"><span class="lb-kind">Hội thoại mẫu</span><strong class="lb-title">${esc(b.title)}</strong><ol role="list">${b.lines.map(l => `<li class="lb-say" data-who="${who.indexOf(l.speaker.trim())}"><small>${esc(l.speaker)}</small><p>${esc(l.text)}</p></li>`).join('')}</ol></section>`; },
  beforeafter: b => `<section class="lb lb-beforeafter"><strong class="lb-title">${esc(b.title)}</strong><table><thead><tr><th scope="col">Thay vì</th><th scope="col">Hãy</th></tr></thead><tbody>${b.rows.map(r => `<tr><td data-label="Thay vì">${esc(r.before)}</td><td data-label="Hãy">${esc(r.after)}</td></tr>`).join('')}</tbody></table></section>`,
};
export function renderBlocks(blocks) {
  if (!blocks || blocksError(blocks)) return '';
  return blocks.map(b => BLOCK[b.type](b)).join('');
}
