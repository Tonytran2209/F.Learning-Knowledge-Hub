/* AI authoring stays outside the learner bundle. All output is rendered as text. */
window.ModuleAI = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const $ = id => document.getElementById(id), path = '/api/admin/ai', statuses = {queued:'Đang chờ',running:'Đang dựng',review:'Chờ duyệt',published:'Đã xuất bản',failed:'Cần xử lý'};
  let renderDiagram, renderBlocks, diagramError, blocksError, DIAGRAM_TYPES, DIAGRAM_ICONS, timer, config, selected, jobs = [], loading = false, uploading = false, onPublish = () => {}, models = {}, jobsSnapshot = '', workersMarkup = '';
  async function request(p, method = 'GET', data) {
    const r = await fetch(path + p, { method, credentials:'same-origin', headers: data ? {'Content-Type':'application/json'} : {}, body:data ? JSON.stringify(data) : undefined });
    const b = await r.json(); if (!r.ok) throw new Error(b.error || 'Không thể xử lý'); return b;
  }
  const message = (id, text, error = false) => { const e = $(id); if(e) { e.textContent = text; e.className = 'msg' + (error ? ' err' : ''); } };
  function render() {
    clearInterval(timer); selected = null; models = {}; uploading = false; jobsSnapshot = ''; workersMarkup = '';
    return `<section class="paper ai-builder ai-compose">
    <div class="ai-content"><h2>Tạo module từ tài liệu</h2>
    <form id="aiUpload" class="ai-fields">
      <div><label for="aiFile">Tài liệu bài học</label><input id="aiFile" type="file" accept=".pdf,.docx,.txt,.md" aria-describedby="aiFileHint" required><p class="small field-hint" id="aiFileHint">PDF, DOCX, TXT, Markdown · tối đa 8 MB</p></div>
      <p class="small field-hint">AI tự đặt tên và phân loại theo thư viện.</p>
      <div id="aiUploadProgress" class="ai-upload-progress" hidden role="status"></div>
    </form></div>
    <aside class="ai-settings" aria-labelledby="aiSettingsTitle"><h3 id="aiSettingsTitle">Thiết lập AI</h3>
      <fieldset class="ai-providers"><legend class="sr-only">Chọn dịch vụ AI</legend>
      <div class="ai-switch-row"><div class="ai-switch-card"><label for="aiCodex"><span>Codex CLI <small>Trên Mac</small></span><input id="aiCodex" class="ai-switch" type="checkbox" role="switch" checked></label></div>
      <div class="ai-switch-card"><label for="aiAntigravity"><span>Antigravity CLI <small>Trên Mac</small></span><input id="aiAntigravity" class="ai-switch" type="checkbox" role="switch"></label></div>
      <div class="ai-switch-card"><label for="aiOpenAI"><span>OpenAI API <small>Phí API riêng</small></span><input id="aiOpenAI" class="ai-switch" type="checkbox" role="switch"></label></div></div>
      </fieldset>
      <div class="ai-model"><label for="aiModel">Model</label><select id="aiModel" disabled><option>Đang tải…</option></select></div>
      <p class="small ai-availability" id="aiAvailability" role="status">Đang kiểm tra kết nối…</p>
      <details class="ai-disclosure"><summary>Hướng dẫn chọn model</summary><div class="ai-disclosure-body"><p id="aiModelHint" class="small"></p><p class="small">Bật một AI sẽ tắt AI còn lại. Model khả dụng tùy tài khoản.</p></div></details>
      <details id="aiMacSetup" class="ai-disclosure"><summary>Kết nối Mac</summary><div class="ai-disclosure-body">
        <div id="aiWorkers"></div><form id="aiPair" class="ai-fields"><div><label for="aiMacProvider">Dịch vụ CLI</label><select id="aiMacProvider"><option value="codex">Codex CLI</option><option value="antigravity">Antigravity CLI (agy)</option></select></div><div><label for="aiMacName">Tên máy</label><input id="aiMacName" value="Mac của tôi" maxlength="80" required></div><button class="mini">Tạo mã kết nối</button></form>
        <div id="aiToken" role="status"></div><div id="aiPairMsg" class="msg" role="status"></div>
        <details class="ai-disclosure"><summary>Hướng dẫn trên Mac</summary><div class="ai-disclosure-body"><p class="small">Cài một lần trên Mac với Node.js 24+ và CLI đã đăng nhập (<code>codex login</code> hoặc <code>agy login</code>). Sau đó dùng Làm mới hoặc Kết nối lại ngay tại đây.</p>
        <pre><code>read -s 'HUB_WORKER_TOKEN?Dán mã kết nối rồi Enter: '; export HUB_WORKER_TOKEN
HUB_URL=${esc(location.origin)} node scripts/install-mac-worker.mjs
# Nếu kết nối Antigravity CLI, thêm --provider antigravity</code></pre>
        <p class="small">PDF cần pdftotext; DOCX dùng textutil trên macOS. Mã chỉ hiện một lần, không chia sẻ hoặc đưa vào Git.</p>
        <p class="small">Codex gửi tài liệu tới dịch vụ AI qua tài khoản trên Mac. Đây không phải xử lý offline. Hướng dẫn đầy đủ trong README.</p></div></details>
      </div></details>
    </aside>
    <div class="ai-compose-footer"><div class="ai-submit"><button class="btn" id="aiCreate" type="submit" form="aiUpload" disabled>Tạo bản nháp</button><span class="small">Duyệt trước khi xuất bản</span></div><div id="aiUploadMsg" class="msg" role="status"></div></div>
    </section>
    <section class="paper ai-builder ai-history"><header class="ai-section-heading"><h2>Nháp &amp; lịch sử</h2><span class="small" id="aiJobCount"></span></header><div id="aiJobs" aria-live="polite">Đang tải…</div><div id="aiJobMsg" class="msg" role="status"></div></section>
    <div id="aiReview"></div>`;
  }
  // Admin's AI choice is a per-browser preference, so it survives reloads without a server setting.
  const PREFS = 'hub.aiSettings';
  const savePrefs = () => { try { localStorage.setItem(PREFS, JSON.stringify({provider:provider(), models})); } catch {} };
  const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(PREFS)) || {}; } catch { return {}; } };
  const providerLabel = p => p === 'openai' ? 'OpenAI API' : p === 'antigravity' ? 'Antigravity Mac' : 'Codex Mac';
  async function connections({rebuildModel=true}={}) {
    config = await request('/config'); if (!$('aiWorkers')) return;
    const statesFor = p => {
      const cli = p === 'antigravity' ? 'Antigravity' : 'Codex';
      return {ready:`${cli} đã đăng nhập`,signed_out:`${cli} chưa đăng nhập`,missing:`Chưa có ${cli} CLI`,error:'CLI cần kiểm tra',unknown:'Chưa kiểm tra CLI'};
    };
    const markup=config.workers.map(w=>{const wp=w.provider||'codex',states=statesFor(wp);return `<div class="mac-worker"><b>${esc(w.name)} · <small>${wp==='antigravity'?'Antigravity':'Codex'}</small></b><small>${w.online?'Mac online':'Mac offline'} · ${states[w.cli_status]||states.unknown}</small>${w.cli_version?`<small>CLI ${esc(w.cli_version)}${w.last_checked?' · '+esc(new Date(w.last_checked).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})):''}</small>`:''}
      ${w.pending?`<small role="status">${w.command==='reconnect'?(w.busy?'Kết nối lại sau khi dựng xong':'Chờ Mac kết nối lại'):'Chờ Mac làm mới trạng thái'}</small>`:''}${w.last_error?`<small class="mac-error">${esc(w.last_error)}</small>`:''}
      <div class="acts"><button class="mini" data-ai-action="refresh" data-ai-worker="${esc(w.id)}" ${w.pending||w.worker_version<3?'disabled':''}>Làm mới</button><button class="mini" data-ai-action="reconnect" data-ai-worker="${esc(w.id)}" ${w.pending||w.worker_version<3?'disabled':''}>Kết nối lại</button><button class="mini quiet" data-ai-revoke="${esc(w.id)}">Thu hồi</button></div>
      ${w.worker_version<3?'<small>Cài bộ kết nối mới để điều khiển từ site</small>':''}</div>`}).join('')||'<p class="small">Chưa có kết nối Mac</p>';
    if(markup!==workersMarkup){const focus=document.activeElement?.dataset;workersMarkup=markup;$('aiWorkers').innerHTML=markup;if(focus?.aiAction){const button=$('aiWorkers').querySelector(`[data-ai-action="${focus.aiAction}"][data-ai-worker="${focus.aiWorker}"]`);if(button&&!button.disabled)button.focus()}}
    availability(rebuildModel);
  }
  const provider = () => $('aiCodex')?.checked ? 'codex' : $('aiAntigravity')?.checked ? 'antigravity' : $('aiOpenAI')?.checked ? 'openai' : '';
  function availability(rebuildModel=true) {
    if (!config || !$('aiAvailability')) return;
    const p = provider(), settings = config.providers[p], select = $('aiModel');
    select.disabled = !p;
    if(rebuildModel)select.innerHTML = settings ? settings.models.map(m=>`<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('') : '<option value="">Bật một dịch vụ AI trước</option>';
    if(rebuildModel&&settings)select.value = settings.models.some(m=>m.id===models[p]) ? models[p] : settings.defaultModel;
    $('aiModelHint').textContent = settings?.models.find(m=>m.id===select.value)?.description || '';
    const matchingWorkers = config.workers.filter(w => (w.provider || 'codex') === p);
    $('aiAvailability').textContent = !p ? 'Bật một AI để tạo bản nháp' : p === 'openai' ? (config.openai ? 'API sẵn sàng · phí riêng' : 'Chưa cấu hình API key trên server') : (matchingWorkers.some(w=>w.online&&w.cli_status==='ready')?'Mac đã kết nối · sẵn sàng nhận việc':matchingWorkers.some(w=>w.online)?'Mac đã kết nối · kiểm tra đăng nhập CLI':'Mac offline · công việc sẽ chờ');
    $('aiCreate').disabled = uploading || !p || (p === 'openai' && !config.openai);
  }
  const duration = ms => ms < 60000 ? `${Math.max(1,Math.ceil(ms/1000))} giây` : `${Math.ceil(ms/60000)} phút`;
  function taskProgress(j) {
    if(!['queued','running'].includes(j.status))return '';
    const elapsed = j.started_at ? j.server_now-j.started_at : 0;
    const remaining = j.status==='queued' ? j.estimated_ms*(j.queue_ahead+1) : j.estimated_ms-elapsed;
    const time = j.waiting_connection ? 'Chờ kết nối AI · chưa thể ước tính' : remaining>0 ? `Còn khoảng ${duration(remaining)}${j.estimate_samples?'':' · ước tính ban đầu'}` : 'Đang lâu hơn dự kiến · vẫn xử lý';
    const label = j.status==='queued' ? (j.waiting_connection?'Chờ Mac/API sẵn sàng':`${j.pass==='review'?'Chờ AI soát lại':'Đã nhận tài liệu'} · ${j.queue_ahead?`${j.queue_ahead} tác vụ phía trước`:'Sắp bắt đầu'}`) : j.pass==='review' ? 'AI đang soát bản nháp' : ({reading:'Đang đọc tài liệu',generating:'AI đang dựng nội dung',validating:'Đang kiểm tra bản nháp'}[j.stage] || 'Đang dựng nội dung');
    return `<div class="ai-task-progress"><span>${esc(label)}</span><span class="small">${esc(time)}</span><div class="ai-processing-track" aria-hidden="true"><i></i></div></div>`;
  }
  const loadRenderer = async () => { if (!renderDiagram) ({renderDiagram, renderBlocks, diagramError, blocksError, DIAGRAM_TYPES, DIAGRAM_ICONS} = await import('./learning-diagrams.js')); };
  // Visual editor: one input per text leaf of a read, addressed by its JSON path; structure changes stay in the JSON editor.
  const LABEL = {title:'Tiêu đề',scenario:'Tình huống',insights:'Ý chính',takeaway:'Câu chốt',from:'Góc nhìn ban đầu',to:'Góc nhìn mới',caption:'Chú thích',description:'Mô tả',text:'Nội dung',value:'Số liệu',items:'Mục',speaker:'Người nói',before:'Thay vì',after:'Hãy',label:'Tên trục',icon:'Icon',emphasis:'Trọng tâm',type:'Loại sơ đồ',steps:'Mục',lines:'Lượt',rows:'Dòng',x:'Trục ngang',y:'Trục dọc',axes:'Trục'};
  const BLOCK_NAME = {keypoint:'Ý then chốt',stat:'Số liệu',checklist:'Checklist',dialogue:'Hội thoại mẫu',beforeafter:'Thay vì / Hãy'};
  const AXIS_LABEL = {label:'Tên trục',from:'Đầu thấp',to:'Đầu cao'};
  // Shared visual editor for AI drafts (plain text) and saved modules (html:true: reads store escaped HTML, diagrams/blocks stay plain).
  function visualEditor(root, data, {html = false, editable = true, onChange = () => {}} = {}) {
    const decode = s => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };
    const stored = path => html && !path.includes('diagram') && !path.includes('blocks');
    const show = (v, path) => typeof v === 'string' && stored(path) ? decode(v) : v;
    const markup = v => html ? v : esc(v);
    function field(value, path, label) {
      const key = path.at(-1), attr = `data-path="${esc(JSON.stringify(path))}"`, id = 'ed-' + (html ? 'm-' : '') + path.join('-');
      if (key === 'icon') return `<label class="ai-ed-field" for="${id}"><span>${label}</span><select id="${id}" ${attr}>${['', ...Object.keys(DIAGRAM_ICONS)].map(k => `<option value="${k}" ${k === (value || '') ? 'selected' : ''}>${k || 'Không có'}</option>`).join('')}</select></label>`;
      if (key === 'type' && path.includes('diagram')) return `<label class="ai-ed-field" for="${id}"><span>${label}</span><select id="${id}" ${attr}>${DIAGRAM_TYPES.map(k => `<option ${k === value ? 'selected' : ''}>${k}</option>`).join('')}</select></label>`;
      if (typeof value === 'boolean') return `<label class="check ai-ed-check"><input type="checkbox" ${attr} ${value ? 'checked' : ''}> ${label}</label>`;
      const v = show(value, path), long = String(v).length > 50 || ['scenario','text','description','caption'].includes(key);
      return `<label class="ai-ed-field" for="${id}"><span>${label}</span>${long ? `<textarea id="${id}" rows="${Math.min(6, Math.ceil(String(v).length / 60) + 1)}" ${attr}>${esc(v)}</textarea>` : `<input id="${id}" value="${esc(v)}" ${attr}>`}</label>`;
    }
    const entries = (value, path) => Object.entries(value).filter(([k]) => k !== 'source' && !(k === 'type' && path.includes('blocks')))
      .map(([k, v]) => fields(v, [...path, k], (['x','y'].includes(path.at(-1)) ? AXIS_LABEL[k] : LABEL[k]) || k)).join('');
    function fields(value, path, label) {
      if (value == null) return '';
      if (Array.isArray(value)) return value.map((v, i) => fields(v, [...path, i], `${label} ${i + 1}`)).join('');
      if (typeof value !== 'object') return field(value, path, label);
      return `<fieldset class="ai-ed-group"><legend>${label}</legend>${entries(value, path)}</fieldset>`;
    }
    function readEditor(r, i) {
      const p = ['reads', i], drop = (path, what) => `<button type="button" class="mini quiet" data-drop="${esc(JSON.stringify(path))}">Bỏ ${what}</button>`;
      const group = (path, title, value, what) => `<fieldset class="ai-ed-group"><legend>${title}</legend>${entries(value, path)}${drop(path, what)}</fieldset>`;
      // Steps may lack icon/emphasis; give every step the controls so admins can add them.
      const diagram = r.diagram && {...r.diagram, steps: r.diagram.steps.map(s => ({title:s.title, description:s.description ?? '', icon:s.icon ?? '', emphasis:!!s.emphasis}))};
      return `${field(r.title, [...p,'title'], 'Tiêu đề bài')}${r.scenario !== undefined ? field(r.scenario, [...p,'scenario'], 'Tình huống') : ''}${fields(r.insights, [...p,'insights'], 'Ý chính')}${r.takeaway !== undefined ? field(r.takeaway, [...p,'takeaway'], 'Câu chốt') : ''}${html && r.src !== undefined ? field(r.src, [...p,'src'], 'Nguồn') : ''}
        ${r.reframe ? group([...p,'reframe'], 'Đổi góc nhìn', r.reframe, 'đổi góc nhìn') : ''}
        ${(r.blocks || []).map((b, k) => group([...p,'blocks',k], 'Khối · ' + (BLOCK_NAME[b.type] || b.type), b, 'khối')).join('')}
        ${diagram ? group([...p,'diagram'], 'Sơ đồ', diagram, 'sơ đồ') : ''}`;
    }
    function readPreview(r) {
      const problems = [r.blocks?.length && blocksError(r.blocks), r.diagram && diagramError(r.diagram)].filter(Boolean);
      return `${problems.map(e => `<p class="msg err">${esc(e)}</p>`).join('')}${r.reframe ? `<div class="ai-reframe-preview"><div><small>Góc nhìn ban đầu</small>${markup(r.reframe.from)}</div><div><small>Góc nhìn mới</small>${markup(r.reframe.to)}</div></div>` : ''}${renderBlocks(r.blocks)}${renderDiagram(r.diagram)}${r.reframe || r.blocks?.length || r.diagram ? '' : '<p class="small">Bài này chưa có góc nhìn, sơ đồ hay khối trình bày.</p>'}`;
    }
    const hasVisual = r => r.diagram || r.reframe || r.blocks?.length;
    // A compact list of lessons; only the one picked opens its editor (one at a time, tap again to close).
    let sel = data.reads.length === 1 ? 0 : -1;
    const meta = r => [r.diagram && 'Sơ đồ', r.reframe && 'Đổi góc nhìn', r.blocks?.length && `${r.blocks.length} khối`].filter(Boolean).join(' · ') || 'Chỉ có chữ';
    const lesson = (r, i) => `<div class="ai-visual-lesson${i === sel ? ' open' : ''}" data-read="${i}"><button type="button" class="ai-read-row" data-pick="${i}" aria-expanded="${i === sel}"><span class="ai-read-n">${i + 1}</span><span class="ai-read-t"><b>${esc(show(r.title, ['reads', i, 'title']))}</b><small>${meta(r)}</small></span><span class="ai-read-go" aria-hidden="true"></span></button>
      ${i === sel ? `<div class="ai-read-body">${editable ? `<div class="ai-ed"><div class="ai-ed-fields">${readEditor(r, i)}</div><div class="ai-ed-preview">${readPreview(r)}</div></div>` : readPreview(r)}</div>` : ''}</div>`;
    const draw = () => { if (sel >= data.reads.length) sel = -1; root.innerHTML = `<div class="ai-read-list">${data.reads.map((r, i) => editable || hasVisual(r) ? lesson(r, i) : '').join('')}</div>`; };
    const at = path => path.slice(0, -1).reduce((o, k) => o[k], data);
    if (editable) {
      root.oninput = e => {
        const el = e.target.closest('[data-path]'); if (!el) return;
        const path = JSON.parse(el.dataset.path), key = path.at(-1), value = el.type === 'checkbox' ? el.checked : el.value, obj = at(path);
        if ((key === 'icon' || key === 'emphasis') && !value) delete obj[key]; else obj[key] = typeof value === 'string' && stored(path) ? esc(value) : value;
        const box = root.querySelector(`[data-read="${path[1]}"]`);
        box.querySelector('.ai-ed-preview').innerHTML = readPreview(data.reads[path[1]]);
        if (path.length === 3 && key === 'title') box.querySelector('.ai-read-t b').textContent = value;
        onChange(data);
      };
    }
    root.onclick = e => {
      const pick = e.target.closest('[data-pick]');
      if (pick) { const i = +pick.dataset.pick; sel = sel === i ? -1 : i; draw(); root.querySelector(`[data-read="${i}"]`)?.scrollIntoView({block:'nearest'}); return; }
      if (editable) {
        const b = e.target.closest('[data-drop]'); if (!b) return;
        const path = JSON.parse(b.dataset.drop), key = path.at(-1), obj = at(path);
        if (typeof key === 'number') obj.splice(key, 1); else if (html) delete obj[key]; else obj[key] = null;
        draw(); onChange(data);
      }
    };
    draw();
    return { set(d) { data = d; draw(); } };
  }
  async function editReads(root, data, options) { await loadRenderer(); return visualEditor(root, data, options); }
  const statusIcon = status => ['queued','running'].includes(status) ? '<span class="ai-processing-spinner" aria-hidden="true"></span>' : ['review','published'].includes(status) ? '<svg class="ai-done-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>' : '';
  function uploadState(text, percent) {
    const el=$('aiUploadProgress');if(!el)return;el.hidden=false;el.innerHTML=`<span class="ai-processing-spinner" aria-hidden="true"></span><span>${esc(text)}</span>${percent===undefined?'':`<progress max="100" value="${percent}" aria-label="Tiến độ tải tài liệu">${percent}%</progress>`}`;
  }
  function uploadFile(file, query) {
    return new Promise((resolve,reject)=>{
      const xhr=new XMLHttpRequest();xhr.open('POST',path+'/jobs?'+query);xhr.setRequestHeader('Content-Type','application/octet-stream');xhr.timeout=120000;
      xhr.upload.onprogress=e=>uploadState(e.loaded===e.total?'Đang kiểm tra tài liệu…':`Đang tải ${file.name}…`,e.lengthComputable?Math.round(e.loaded/e.total*100):undefined);
      xhr.onload=()=>{try{const b=JSON.parse(xhr.responseText);if(xhr.status<200||xhr.status>=300)throw new Error(b.error||'Không thể nhận tài liệu');resolve(b)}catch(e){reject(e)}};
      xhr.onerror=()=>reject(new Error('Mất kết nối khi tải. Kiểm tra hàng chờ trước khi gửi lại.'));xhr.ontimeout=()=>reject(new Error('Tải quá lâu. Kiểm tra hàng chờ trước khi gửi lại.'));xhr.send(file);
    });
  }
  async function refresh() {
    if (loading || !$('aiJobs')) return; loading = true;
    try {
      jobs = await request('/jobs'); if (!$('aiJobs')) return;
      const snapshot = JSON.stringify(jobs); if(snapshot === jobsSnapshot)return; jobsSnapshot = snapshot;
      const focused = $('aiJobs').contains(document.activeElement) ? {...document.activeElement.dataset} : null;
      $('aiJobCount').textContent = jobs.length ? `${jobs.length} module` : '';
      $('aiJobs').innerHTML = jobs.map(j => `<div class="ai-job"><div class="ai-job-content"><div class="ai-job-heading"><b>${esc(j.title)}</b><span class="ai-job-status" data-status="${esc(j.status)}">${statusIcon(j.status)}${j.pass==='review'&&j.status==='running'?'Đang soát':statuses[j.status] || esc(j.status)}</span></div><span class="small ai-job-file" title="${esc(j.filename)}">${esc(j.filename)}</span><details class="ai-job-meta"><summary>Chi tiết</summary><p class="small">${providerLabel(j.provider)} · ${esc(j.model || 'Mặc định')}</p></details>${taskProgress(j)}${j.error?`<p class="small ai-job-error">${esc(j.error)}</p>`:''}</div><div class="acts">
        ${['review','published'].includes(j.status)?`<button class="mini" data-ai-review="${j.id}">${j.status==='review'?'Duyệt bản nháp':'Xem'}</button>`:''}
        ${j.status==='failed'?`<button class="mini" data-ai-retry="${j.id}">Thử lại</button>`:''}
        ${j.status!=='running'?`<button class="mini quiet" data-ai-delete="${j.id}">${j.status==='published'?'Xóa nguồn':'Xóa'}</button>`:''}</div></div>`).join('') || '<p class="empty">Chưa có bản nháp</p>';
    if(focused){for(const key of ['aiReview','aiRetry','aiDelete'])if(focused[key]){const button=$('aiJobs').querySelector(`[data-ai-${key.slice(2).toLowerCase()}="${CSS.escape(focused[key])}"]`);button?.focus({preventScroll:true});break}}
      message('aiJobMsg','');
    } catch(e) { message('aiJobMsg', 'Không cập nhật được trạng thái. Đang thử lại…', true); } finally { loading = false; }
  }
  function showReview(j) {
    selected = j; const editable = j.status === 'review';
    let draft = structuredClone(j.draft), dirty = false, parseTimer;
    const hasVisual = r => r.diagram || r.reframe || r.blocks?.length;
    const diagrams = j.draft.reads.filter(r=>r.diagram), reframes=j.draft.reads.filter(r=>r.reframe);
    const citations = [...reframes.map(r=>({title:'Đổi góc nhìn · '+r.title,source:r.reframe.source})), ...diagrams.map(r=>({title:'Sơ đồ · '+r.diagram.title,source:r.diagram.source})), ...j.draft.reads.flatMap(r=>(r.blocks||[]).filter(b=>b.source).map(b=>({title:'Khối '+b.type+' · '+r.title,source:b.source}))), ...j.draft.reads.map(r => ({title:r.title,source:r.source})), ...j.draft.practice.map(p => ({title:p.label,source:p.source}))];
    const coverage = j.draft.coverage || [];
    const coverageStatus = {covered:'Đã diễn giải', missing:'Còn thiếu', verify:'Cần kiểm chứng'};
    const notes = j.review_notes || [];
    const cost = j.provider === 'openai' ? 'Gọi OpenAI thêm một lượt, tính phí như khi dựng' : j.provider === 'antigravity' ? 'Chạy thêm một lượt Antigravity trên Mac' : 'Chạy thêm một lượt Codex trên Mac';
    $('aiReview').innerHTML = `<section class="paper ai-builder ai-review"><div class="edit-head"><div class="edit-head-title"><h2>${esc(j.draft.title)}</h2><p class="small">${statuses[j.status]} · ${esc(j.filename || '')}</p></div>
      <div class="edit-head-acts"><a class="mini" href="course.html?m=${encodeURIComponent(j.module_id)}" target="_blank" rel="noopener" aria-label="Xem thử module" title="Xem thử module">${HubIcon('external')}<span class="wide">Xem thử</span></a><a class="mini" href="${path}/jobs/${j.id}/source" aria-label="Tải tài liệu gốc" title="Tải tài liệu gốc">${HubIcon('download')}</a>
      ${editable ? `<button class="mini" type="button" id="aiPolish" title="AI soát lại · ${cost}" aria-label="AI soát lại">${HubIcon('sparkle')}<span class="wide">AI soát lại</span></button><span class="edit-primary"><button class="mini" type="submit" form="aiReviewForm" id="aiSave" title="Lưu thay đổi" aria-label="Lưu thay đổi">${HubIcon('save')}<span class="wide">Lưu</span></button><button class="btn" id="aiPublish" type="button" title="Xuất bản vào Hub" aria-label="Xuất bản vào Hub">${HubIcon('publish')}<span class="wide">Xuất bản</span></button></span>` : ''}
      <button class="mini edit-close" id="aiCloseReview" aria-label="Đóng bản nháp">${HubIcon('close')}</button></div><div id="aiReviewMsg" class="msg" role="status"></div></div>
      <p>${esc(j.draft.summary)}</p>
      ${j.error ? `<p class="msg err">${esc(j.error)}</p>` : ''}
      ${notes.length ? `<div class="ai-review-notes"><b>AI đã soát và sửa</b><ul>${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
      ${editable ? '' : '<p class="small">Đây là bản AI gốc lúc xuất bản. Sửa module đang chạy tại <b>Module hiện có</b> phía trên.</p>'}
      <form id="aiReviewForm">
      <section class="ai-catalog"><h3>Thư viện &amp; Pip</h3><p class="small">Khi xuất bản, module vào Thư viện theo nhóm và trụ cột này; từ khóa giúp Pip nhận ra module khi học viên hỏi.</p>
       <div class="ai-catalog-grid"><div><label for="aiGroup">Nhóm trong Thư viện</label><input id="aiGroup" list="aiGroups" value="${esc(draft.group || draft.course || '')}" maxlength="120" ${editable?'':'readonly'}><datalist id="aiGroups">${(j.library_groups||[]).map(g=>`<option value="${esc(g.group)}">${g.pillar==='deep'?'Học chuyên sâu':'Kiến thức nền tảng'}</option>`).join('')}</datalist></div>
       <div><label for="aiPillar">Trụ cột</label><select id="aiPillar" ${editable?'':'disabled'}><option value="core" ${draft.pillar!=='deep'?'selected':''}>Kiến thức nền tảng</option><option value="deep" ${draft.pillar==='deep'?'selected':''}>Học chuyên sâu</option></select></div></div>
       <label for="aiTags">Từ khóa cho Pip <span class="small">(ngăn bằng |, nên có 8–20 từ: chủ đề, vấn đề người học hay gặp, từ đồng nghĩa, tiếng Anh)</span></label><input id="aiTags" value="${esc((draft.tags||[]).join('|'))}" ${editable?'':'readonly'}><p class="small" id="aiTagCount">${(draft.tags||[]).length} từ khóa</p></section>
      ${editable || draft.reads.some(hasVisual) ? `<section class="ai-diagram-preview"><h3>${editable ? 'Bài đọc · sửa trực tiếp' : 'Góc nhìn, khối trình bày &amp; sơ đồ'}</h3>${editable ? '<p class="small">Sửa chữ, icon, điểm nhấn hoặc loại sơ đồ; bản xem thử cập nhật ngay. Thêm/bớt mục hoặc sửa bài tập trong phần JSON bên dưới.</p>' : ''}<div id="aiVisual"></div></section>` : ''}
      ${coverage.length ? `<details class="ai-disclosure" open><summary>AI đối chiếu độ bao phủ (${coverage.filter(c=>c.status==='covered').length}/${coverage.length} mục đã diễn giải)</summary>
        <p class="small">Đánh giá do AI cung cấp. Kiểm tra lại nếu bạn đã sửa nội dung bản nháp.</p>
        <ul>${coverage.map(c=>`<li><b>${esc(coverageStatus[c.status])} · ${esc(c.topic)}</b><br>${esc(c.detail)}<br><span class="small">${esc(c.source.location)} · <q>${esc(c.source.quote)}</q></span></li>`).join('')}</ul></details>` : ''}
      <details class="ai-disclosure ai-citations"><summary>Đối chiếu trích dẫn (${citations.length} trích dẫn)</summary>${citations.map(c=>`<p><b>${esc(c.title)} · ${esc(c.source.location)}</b><br><q>${esc(c.source.quote)}</q></p>`).join('')}</details>
      <details class="ai-disclosure ai-json"><summary>Sửa bằng JSON (bài tập, đáp án, thêm/bớt mục)</summary><div class="ai-disclosure-body"><label for="aiDraft">Nội dung JSON</label><textarea id="aiDraft" class="code" spellcheck="false" ${editable?'':'readonly'}>${esc(JSON.stringify(j.draft,null,2))}</textarea></div></details>
      </form></section>`;
    $('aiCloseReview').onclick = () => { selected = null; $('aiReview').innerHTML = ''; };
    const visual = $('aiVisual') && visualEditor($('aiVisual'), draft, {editable, onChange: d => { $('aiDraft').value = JSON.stringify(d, null, 2); markDirty(); }});
    if (!editable) return;
    function markDirty() { dirty = true; $('aiPublish').disabled = true; $('aiPolish').disabled = true; message('aiReviewMsg','Có thay đổi chưa lưu. Lưu trước khi xuất bản.'); }
    // catalogue fields edit the same draft JSON the server validates on save
    const catalog = () => { let d; try { d = JSON.parse($('aiDraft').value); } catch { return message('aiReviewMsg','JSON đang lỗi, sửa JSON trước.',true); }
      d.group = $('aiGroup').value.trim(); d.pillar = $('aiPillar').value; d.tags = [...new Set($('aiTags').value.split('|').map(t=>t.trim()).filter(Boolean))].slice(0,20);
      $('aiTagCount').textContent = `${d.tags.length} từ khóa${d.tags.length<8?' · nên thêm để Pip dễ nhận ra':''}`;
      draft = d; visual?.set(d); $('aiDraft').value = JSON.stringify(d, null, 2); markDirty(); };
    for (const id of ['aiGroup','aiPillar','aiTags']) $(id).oninput = $(id).onchange = catalog;
    $('aiDraft').oninput = () => {
      markDirty(); clearTimeout(parseTimer);
      parseTimer = setTimeout(() => { try { const d = JSON.parse($('aiDraft').value); if (Array.isArray(d?.reads)) { draft = d; visual?.set(d); $('aiGroup').value = d.group || ''; $('aiPillar').value = d.pillar === 'deep' ? 'deep' : 'core'; $('aiTags').value = (d.tags || []).join('|'); } } catch {} }, 500);
    };
    $('aiReviewForm').onsubmit = async e => {
      e.preventDefault(); $('aiSave').disabled = true;
      try { const saved = await request('/jobs/'+j.id,'PUT',{revision:j.revision,draft:JSON.parse($('aiDraft').value)}); showReview(saved); message('aiReviewMsg','Đã lưu. Xem thử rồi bấm Xuất bản.'); }
      catch(e) { message('aiReviewMsg',e instanceof SyntaxError ? 'JSON chưa hợp lệ: ' + e.message : e.message,true); if($('aiSave'))$('aiSave').disabled = false; }
    };
    $('aiPolish').onclick = async () => {
      if (!confirm('AI sẽ đọc lại tài liệu và bản nháp đã lưu, sửa chỗ sai quy chuẩn rồi ghi lại các thay đổi. Tiếp tục?')) return;
      $('aiPolish').disabled = true;
      try { await request('/jobs/'+j.id+'/review','POST',{revision:j.revision}); selected = null; $('aiReview').innerHTML = ''; await refresh(); message('aiJobMsg','Đã gửi AI soát lại. Bản nháp sẽ quay về Chờ duyệt khi xong, kèm danh sách thay đổi.'); }
      catch(e) { message('aiReviewMsg',e.message,true); if($('aiPolish'))$('aiPolish').disabled = false; }
    };
    // Publishing is the review sign-off the server requires (reviewed:true).
    $('aiPublish').onclick = async () => {
      if (!confirm('Xuất bản vào Hub? Hãy chắc bạn đã đối chiếu trích dẫn với tài liệu gốc, kiểm tra đáp án và xem thử module.')) return;
      $('aiPublish').disabled = true;
      try { await request('/jobs/'+j.id+'/publish','POST',{revision:j.revision,reviewed:true}); showReview(await request('/jobs/'+j.id)); parent.postMessage({refresh:1},location.origin); await refresh(); await onPublish(); message('aiJobMsg','Đã xuất bản vào Hub. Sửa tiếp module tại Module hiện có.'); }
      catch(e) { message('aiReviewMsg',e.message,true); if($('aiPublish'))$('aiPublish').disabled = false; }
    };
  }
  async function mount(options = {}) {
    await loadRenderer();
    onPublish = options.onPublish || (() => {});
    if (!$('aiUpload')) return;
    const switches = ['aiCodex', 'aiAntigravity', 'aiOpenAI'], prefs = loadPrefs(), ids = {codex:'aiCodex', antigravity:'aiAntigravity', openai:'aiOpenAI'};
    models = prefs.models && typeof prefs.models === 'object' ? prefs.models : {};
    if (prefs.provider !== undefined) { for (const id of switches) $(id).checked = id === ids[prefs.provider]; if ((prefs.provider==='codex'||prefs.provider==='antigravity')&&$('aiMacProvider')) $('aiMacProvider').value = prefs.provider; }
    for(const id of switches)$(id).onchange=()=>{if($(id).checked){for(const other of switches)if(other!==id)$(other).checked=false;const p=provider();if((p==='codex'||p==='antigravity')&&$('aiMacProvider'))$('aiMacProvider').value=p}availability();savePrefs()};
    $('aiModel').onchange=()=>{const p=provider();if(!p)return;models[p]=$('aiModel').value;savePrefs();$('aiModelHint').textContent=config.providers[p].models.find(m=>m.id===$('aiModel').value)?.description || ''};
    $('aiUpload').onsubmit = async e => {
      e.preventDefault(); if(uploading)return; const p=provider();if(!config || !p || (p==='openai'&&!config.openai))return message('aiUploadMsg','Bật dịch vụ AI đã được cấu hình trước khi tạo bản nháp.',true); const file = $('aiFile').files[0]; if (!file) return;
      if (file.size > 8*1024*1024) return message('aiUploadMsg','Tài liệu tối đa 8 MB.',true);
      uploading = true; $('aiCreate').disabled = true; $('aiCreate').textContent='Đang nhận tài liệu…'; $('aiFile').disabled=true; $('aiUpload').setAttribute('aria-busy','true'); message('aiUploadMsg',''); uploadState('Đang tải '+file.name+'…',0);
      try {
        const query = new URLSearchParams({provider:p,model:$('aiModel').value,filename:file.name});
        await uploadFile(file,query);
        $('aiFile').value='';
        message('aiUploadMsg','Đã thêm vào hàng chờ. Có thể chọn tài liệu tiếp theo.'); await refresh();
      } catch(e) { message('aiUploadMsg',e.message,true); } finally { uploading = false; if($('aiCreate')){$('aiFile').disabled=false;$('aiUpload').removeAttribute('aria-busy');$('aiUploadProgress').hidden=true;$('aiCreate').textContent='Tạo bản nháp';availability();} }
    };
    $('aiPair').onsubmit = async e => {
      e.preventDefault(); const button = e.currentTarget.querySelector('button'); button.disabled = true;
      try { const wp = $('aiMacProvider')?.value || 'codex'; const b = await request('/workers','POST',{name:$('aiMacName').value,provider:wp}); const flag = wp === 'antigravity' ? ' --provider antigravity' : ''; $('aiToken').innerHTML=`<label for="aiSecret">Mã kết nối ${wp==='antigravity'?'Antigravity':'Codex'} (chỉ hiện lần này)</label><input id="aiSecret" readonly value="${esc(b.token)}"><pre><code>read -s 'HUB_WORKER_TOKEN?Dán mã kết nối rồi Enter: '; export HUB_WORKER_TOKEN\nHUB_URL=${esc(location.origin)} node scripts/install-mac-worker.mjs${flag}</code></pre><button class="mini" id="aiHideToken" style="margin-top:8px">Ẩn mã</button>`; $('aiHideToken').onclick=()=>{$('aiToken').innerHTML=''}; await connections(); }
      catch(e) { message('aiPairMsg',e.message,true); } finally { button.disabled=false; }
    };
    $('aiJobs').onclick = async e => {
      const b = e.target.closest('[data-ai-review],[data-ai-retry],[data-ai-delete]'); if(!b)return; b.disabled=true;
      try {
        if(b.dataset.aiReview) { showReview(await request('/jobs/'+b.dataset.aiReview)); $('aiReview').scrollIntoView({behavior:'smooth',block:'start'}); }
        if(b.dataset.aiRetry) { await request('/jobs/'+b.dataset.aiRetry+'/retry','POST'); await refresh(); }
        if(b.dataset.aiDelete && confirm('Xóa tài liệu và công việc này? Module đã xuất bản cùng tiến độ học sẽ được giữ lại.')) { await request('/jobs/'+b.dataset.aiDelete,'DELETE'); if(selected?.id===b.dataset.aiDelete){selected=null;$('aiReview').innerHTML=''} await refresh(); }
      } catch(e) { message('aiJobMsg',e.message,true); } finally { b.disabled=false; }
    };
    $('aiWorkers').onclick = async e => {
      const action=e.target.closest('[data-ai-action]');
      if(action){action.disabled=true;try{const r=await request('/workers/'+action.dataset.aiWorker+'/'+action.dataset.aiAction,'POST');message('aiPairMsg',r.busy&&action.dataset.aiAction==='reconnect'?'Sẽ kết nối lại sau khi dựng xong.':'Đã gửi yêu cầu tới Mac.');await connections({rebuildModel:false})}catch(e){message('aiPairMsg',e.message,true);action.disabled=false}return}
      const b=e.target.closest('[data-ai-revoke]'); if(!b || !confirm('Thu hồi kết nối Mac này?'))return; b.disabled=true;
      try { await request('/workers/'+b.dataset.aiRevoke,'DELETE'); await connections(); } catch(e) { message('aiPairMsg',e.message,true); b.disabled=false; }
    };
    try { await Promise.all([connections(), refresh()]); } catch(e) { message('aiUploadMsg',e.message,true); }
    clearInterval(timer); timer=setInterval(()=>{if(!$('aiJobs')){clearInterval(timer);return}if(!document.hidden){refresh();if($('aiMacSetup')?.open||provider()==='codex'||provider()==='antigravity')connections({rebuildModel:false}).catch(()=>{})}},2000);
  }
  async function openReview(id){try{await loadRenderer();showReview(await request('/jobs/'+encodeURIComponent(id)));$('aiReview').scrollIntoView({behavior:'smooth',block:'start'})}catch(e){message('aiJobMsg',e.message,true)}}
  return {render,mount,openReview,editReads};
})();
