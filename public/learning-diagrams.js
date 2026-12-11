// Shared structured data: the Hub owns markup; model output is always text.
const text = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
export function diagramError(d) {
  if (d == null) return null; // Drafts and existing lessons may have no diagram.
  if (!d || typeof d !== 'object' || Array.isArray(d) || !['process','cycle','hub','pillars'].includes(d.type)) return 'Sơ đồ: chọn process, cycle, hub hoặc pillars';
  if (Object.keys(d).some(k => !['type','title','steps','caption','source'].includes(k))) return 'Sơ đồ: chỉ nhận dữ liệu, không nhận mã hoặc markup';
  if (!text(d.title, 160)) return 'Sơ đồ: tiêu đề tối đa 160 ký tự';
  if(d.caption !== undefined && !text(d.caption,400))return 'Sơ đồ: caption tối đa 400 ký tự';
  if (!Array.isArray(d.steps) || d.steps.length < 2 || d.steps.length > 6) return 'Sơ đồ: cần 2–6 bước';
  if (d.steps.some(s => !s || Object.keys(s).some(k => !['title','description'].includes(k)) || !text(s.title, 80) || !text(s.description, 240))) return 'Sơ đồ: mỗi bước cần title (80) và description (240 ký tự)';
  if (new Set(d.steps.map(s => s.title.trim().toLocaleLowerCase())).size !== d.steps.length) return 'Sơ đồ: tên các bước phải khác nhau';
  if (!d.source || Object.keys(d.source).some(k => !['location','quote'].includes(k)) || !text(d.source.location, 200) || !text(d.source.quote, 1200)) return 'Sơ đồ: cần vị trí và trích dẫn nguồn';
  return null;
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const arrow = loop => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${loop?'<path d="M5 8h9a6 6 0 0 1 0 12h-3M5 8l4-4M5 8l4 4"/>':'<path d="M12 4v16m-5-5 5 5 5-5"/>'}</svg>`;
export function renderDiagram(d) {
  if (!d || diagramError(d)) return '';
  const cycle = d.type === 'cycle', ordered = ['process','cycle'].includes(d.type), list = ordered?'ol':'ul';
  const kind = {process:'Quy trình',cycle:'Chu trình',hub:'Nhóm nguyên tắc',pillars:'Trụ cột'}[d.type];
  return `<figure class="learning-diagram learning-diagram--${d.type}"><figcaption><span class="learning-diagram-kind">${kind}</span><strong>${esc(d.title)}</strong></figcaption>
    <${list} class="learning-diagram-steps" role="list">${d.steps.map((s,i)=>`<li class="learning-diagram-step">${ordered?`<span class="learning-diagram-number" aria-hidden="true">${i+1}</span>`:''}<div><strong>${esc(s.title)}</strong><p>${esc(s.description)}</p></div>${ordered&&i<d.steps.length-1?`<span class="learning-diagram-arrow">${arrow(false)}</span>`:''}</li>`).join('')}</${list}>
    ${cycle?`<div class="learning-diagram-loop">${arrow(true)}<span>Lặp lại từ bước ${d.steps.length} về bước 1</span></div>`:''}
    ${d.caption?`<p class="learning-diagram-caption">${esc(d.caption)}</p>`:''}
    <p class="learning-diagram-source">Nguồn: ${esc(d.source.location)}</p></figure>`;
}
