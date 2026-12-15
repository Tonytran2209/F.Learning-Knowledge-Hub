/* AI authoring stays outside the learner bundle. All output is rendered as text. */
window.ModuleAI = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const $ = id => document.getElementById(id), path = '/api/admin/ai', statuses = {queued:'Đang chờ',running:'Đang dựng',review:'Chờ duyệt',published:'Đã xuất bản',failed:'Cần xử lý'};
  let renderDiagram, renderBlocks, timer, config, selected, jobs = [], loading = false, uploading = false, onPublish = () => {}, models = {}, jobsSnapshot = '', workersMarkup = '';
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
      <div class="ai-switch-card"><label for="aiOpenAI"><span>OpenAI API <small>Phí API riêng</small></span><input id="aiOpenAI" class="ai-switch" type="checkbox" role="switch"></label></div></div>
      </fieldset>
      <div class="ai-model"><label for="aiModel">Model</label><select id="aiModel" disabled><option>Đang tải…</option></select></div>
      <p class="small ai-availability" id="aiAvailability" role="status">Đang kiểm tra kết nối…</p>
      <details class="ai-disclosure"><summary>Hướng dẫn chọn model</summary><div class="ai-disclosure-body"><p id="aiModelHint" class="small"></p><p class="small">Bật một AI sẽ tắt AI còn lại. Model khả dụng tùy tài khoản.</p></div></details>
      <details id="aiMacSetup" class="ai-disclosure"><summary>Kết nối Mac</summary><div class="ai-disclosure-body">
        <div id="aiWorkers"></div><form id="aiPair" class="ai-fields"><div><label for="aiMacName">Tên máy</label><input id="aiMacName" value="Mac của tôi" maxlength="80" required></div><button class="mini">Tạo mã kết nối</button></form>
        <div id="aiToken" role="status"></div><div id="aiPairMsg" class="msg" role="status"></div>
        <details class="ai-disclosure"><summary>Hướng dẫn trên Mac</summary><div class="ai-disclosure-body"><p class="small">Cài một lần trên Mac với Node.js 24+ và Codex CLI đã đăng nhập. Sau đó dùng Làm mới hoặc Kết nối lại ngay tại đây.</p>
        <pre><code>read -s 'HUB_WORKER_TOKEN?Dán mã kết nối rồi Enter: '; export HUB_WORKER_TOKEN
HUB_URL=${esc(location.origin)} node scripts/install-mac-worker.mjs</code></pre>
        <p class="small">PDF cần pdftotext; DOCX dùng textutil trên macOS. Mã chỉ hiện một lần, không chia sẻ hoặc đưa vào Git.</p>
        <p class="small">Codex gửi tài liệu tới dịch vụ AI qua tài khoản trên Mac. Đây không phải xử lý offline. Hướng dẫn đầy đủ trong README.</p></div></details>
      </div></details>
    </aside>
    <div class="ai-compose-footer"><div class="ai-submit"><button class="btn" id="aiCreate" type="submit" form="aiUpload" disabled>Tạo bản nháp</button><span class="small">Duyệt trước khi xuất bản</span></div><div id="aiUploadMsg" class="msg" role="status"></div></div>
    </section>
    <section class="paper ai-builder ai-history"><header class="ai-section-heading"><h2>Nháp &amp; lịch sử</h2><span class="small" id="aiJobCount"></span></header><div id="aiJobs" aria-live="polite">Đang tải…</div><div id="aiJobMsg" class="msg" role="status"></div></section>
    <div id="aiReview"></div>`;
  }
  async function connections({rebuildModel=true}={}) {
    config = await request('/config'); if (!$('aiWorkers')) return;
    const states={ready:'Codex đã đăng nhập',signed_out:'Codex chưa đăng nhập',missing:'Chưa có Codex CLI',error:'CLI cần kiểm tra',unknown:'Chưa kiểm tra CLI'};
    const markup=config.workers.map(w=>`<div class="mac-worker"><b>${esc(w.name)}</b><small>${w.online?'Mac online':'Mac offline'} · ${states[w.cli_status]||states.unknown}</small>${w.cli_version?`<small>CLI ${esc(w.cli_version)}${w.last_checked?' · '+esc(new Date(w.last_checked).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})):''}</small>`:''}
      ${w.pending?`<small role="status">${w.command==='reconnect'?(w.busy?'Kết nối lại sau khi dựng xong':'Chờ Mac kết nối lại'):'Chờ Mac làm mới trạng thái'}</small>`:''}${w.last_error?`<small class="mac-error">${esc(w.last_error)}</small>`:''}
      <div class="acts"><button class="mini" data-ai-action="refresh" data-ai-worker="${esc(w.id)}" ${w.pending||w.worker_version<3?'disabled':''}>Làm mới</button><button class="mini" data-ai-action="reconnect" data-ai-worker="${esc(w.id)}" ${w.pending||w.worker_version<3?'disabled':''}>Kết nối lại</button><button class="mini quiet" data-ai-revoke="${esc(w.id)}">Thu hồi</button></div>
      ${w.worker_version<3?'<small>Cài bộ kết nối mới để điều khiển từ site</small>':''}</div>`).join('')||'<p class="small">Chưa có kết nối Mac</p>';
    if(markup!==workersMarkup){const focus=document.activeElement?.dataset;workersMarkup=markup;$('aiWorkers').innerHTML=markup;if(focus?.aiAction){const button=$('aiWorkers').querySelector(`[data-ai-action="${focus.aiAction}"][data-ai-worker="${focus.aiWorker}"]`);if(button&&!button.disabled)button.focus()}}
    availability(rebuildModel);
  }
  const provider = () => $('aiCodex')?.checked ? 'codex' : $('aiOpenAI')?.checked ? 'openai' : '';
  function availability(rebuildModel=true) {
    if (!config || !$('aiAvailability')) return;
    const p = provider(), settings = config.providers[p], select = $('aiModel');
    select.disabled = !p;
    if(rebuildModel)select.innerHTML = settings ? settings.models.map(m=>`<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('') : '<option value="">Bật một dịch vụ AI trước</option>';
    if(rebuildModel&&settings)select.value = models[p] ?? settings.defaultModel;
    $('aiModelHint').textContent = settings?.models.find(m=>m.id===select.value)?.description || '';
    $('aiAvailability').textContent = !p ? 'Bật một AI để tạo bản nháp' : p === 'openai' ? (config.openai ? 'API sẵn sàng · phí riêng' : 'Chưa cấu hình API key trên server') : (config.workers.some(w=>w.online&&w.cli_status==='ready')?'Mac đã kết nối · sẵn sàng nhận việc':config.workers.some(w=>w.online)?'Mac đã kết nối · kiểm tra đăng nhập CLI':'Mac offline · công việc sẽ chờ');
    $('aiCreate').disabled = uploading || !p || (p === 'openai' && !config.openai);
  }
  const duration = ms => ms < 60000 ? `${Math.max(1,Math.ceil(ms/1000))} giây` : `${Math.ceil(ms/60000)} phút`;
  function taskProgress(j) {
    if(!['queued','running'].includes(j.status))return '';
    const elapsed = j.started_at ? j.server_now-j.started_at : 0;
    const remaining = j.status==='queued' ? j.estimated_ms*(j.queue_ahead+1) : j.estimated_ms-elapsed;
    const time = j.waiting_connection ? 'Chờ kết nối AI · chưa thể ước tính' : remaining>0 ? `Còn khoảng ${duration(remaining)}${j.estimate_samples?'':' · ước tính ban đầu'}` : 'Đang lâu hơn dự kiến · vẫn xử lý';
    const label = j.status==='queued' ? (j.waiting_connection?'Chờ Mac/API sẵn sàng':`Đã nhận tài liệu · ${j.queue_ahead?`${j.queue_ahead} tác vụ phía trước`:'Sắp bắt đầu'}`) : ({reading:'Đang đọc tài liệu',generating:'AI đang dựng nội dung',validating:'Đang kiểm tra bản nháp'}[j.stage] || 'Đang dựng nội dung');
    return `<div class="ai-task-progress"><span>${esc(label)}</span><span class="small">${esc(time)}</span><div class="ai-processing-track" aria-hidden="true"><i></i></div></div>`;
  }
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
      $('aiJobs').innerHTML = jobs.map(j => `<div class="ai-job"><div class="ai-job-content"><div class="ai-job-heading"><b>${esc(j.title)}</b><span class="ai-job-status" data-status="${esc(j.status)}">${statusIcon(j.status)}${statuses[j.status] || esc(j.status)}</span></div><span class="small ai-job-file" title="${esc(j.filename)}">${esc(j.filename)}</span><details class="ai-job-meta"><summary>Chi tiết</summary><p class="small">${j.provider==='openai'?'OpenAI API':'Codex Mac'} · ${esc(j.model || 'Mặc định')}</p></details>${taskProgress(j)}${j.error?`<p class="small ai-job-error">${esc(j.error)}</p>`:''}</div><div class="acts">
        ${['review','published'].includes(j.status)?`<button class="mini" data-ai-review="${j.id}">${j.status==='review'?'Duyệt bản nháp':'Xem'}</button>`:''}
        ${j.status==='failed'?`<button class="mini" data-ai-retry="${j.id}">Thử lại</button>`:''}
        ${j.status!=='running'?`<button class="mini quiet" data-ai-delete="${j.id}">${j.status==='published'?'Xóa nguồn':'Xóa'}</button>`:''}</div></div>`).join('') || '<p class="empty">Chưa có bản nháp</p>';
    if(focused){for(const key of ['aiReview','aiRetry','aiDelete'])if(focused[key]){const button=$('aiJobs').querySelector(`[data-ai-${key.slice(2).toLowerCase()}="${CSS.escape(focused[key])}"]`);button?.focus({preventScroll:true});break}}
      message('aiJobMsg','');
    } catch(e) { message('aiJobMsg', 'Không cập nhật được trạng thái. Đang thử lại…', true); } finally { loading = false; }
  }
  function showReview(j) {
    selected = j; const editable = j.status === 'review';
    const diagrams = j.draft.reads.filter(r=>r.diagram), reframes=j.draft.reads.filter(r=>r.reframe), visuals=j.draft.reads.filter(r=>r.diagram||r.reframe||r.blocks?.length);
    const citations = [...reframes.map(r=>({title:'Đổi góc nhìn · '+r.title,source:r.reframe.source})), ...diagrams.map(r=>({title:'Sơ đồ · '+r.diagram.title,source:r.diagram.source})), ...j.draft.reads.flatMap(r=>(r.blocks||[]).filter(b=>b.source).map(b=>({title:'Khối '+b.type+' · '+r.title,source:b.source}))), ...j.draft.reads.map(r => ({title:r.title,source:r.source})), ...j.draft.practice.map(p => ({title:p.label,source:p.source}))];
    $('aiReview').innerHTML = `<section class="paper ai-builder ai-review"><header class="ai-section-heading"><h2>${esc(j.draft.title)}</h2><span class="ai-job-status" data-status="${esc(j.status)}">${statuses[j.status]}</span></header><p>${esc(j.draft.summary)}</p>
      <div class="acts"><a class="mini" href="course.html?m=${encodeURIComponent(j.module_id)}" target="_blank" rel="noopener">Xem thử module ${HubIcon('external')}</a><a class="mini" href="${path}/jobs/${j.id}/source">Tải tài liệu gốc</a><button class="mini" id="aiCloseReview">Đóng</button></div>
      ${visuals.length?`<section class="ai-diagram-preview"><h3>Góc nhìn, khối trình bày &amp; sơ đồ</h3>${visuals.map(r=>`<div class="ai-visual-lesson"><h4>${esc(r.title)}</h4>${r.reframe?`<div class="ai-reframe-preview"><div><small>Góc nhìn ban đầu</small>${esc(r.reframe.from)}</div><div><small>Góc nhìn mới</small>${esc(r.reframe.to)}</div></div>`:''}${renderBlocks(r.blocks)}${renderDiagram(r.diagram)}</div>`).join('')}</section>`:''}
      <details class="ai-disclosure ai-citations"><summary>Đối chiếu trích dẫn (${citations.length} trích dẫn)</summary>${citations.map(c=>`<p><b>${esc(c.title)} · ${esc(c.source.location)}</b><br><q>${esc(c.source.quote)}</q></p>`).join('')}</details>
      <form id="aiReviewForm"><details class="ai-disclosure ai-json"><summary>Chỉnh sửa nội dung &amp; đáp án</summary><div class="ai-disclosure-body"><label for="aiDraft">Nội dung JSON</label><textarea id="aiDraft" class="code" spellcheck="false" ${editable?'':'readonly'}>${esc(JSON.stringify(j.draft,null,2))}</textarea>
      ${editable?'<button class="mini" id="aiSave">Lưu thay đổi</button>':''}</div></details>
      ${editable?`<div class="ai-review-footer"><label class="check"><input type="checkbox" id="aiReviewed"> Đã đối chiếu tài liệu, đáp án, sơ đồ và xem thử</label><button class="btn" id="aiPublish" type="button" disabled>Xuất bản vào Hub</button></div>`:'<p class="small">Đã xuất bản · tạo module mới khi cần cập nhật</p>'}
      <div id="aiReviewMsg" class="msg" role="status"></div></form></section>`;
    $('aiCloseReview').onclick = () => { selected = null; $('aiReview').innerHTML = ''; };
    if (!editable) return;
    let dirty = false;
    $('aiDraft').oninput = () => { dirty = true; $('aiReviewed').checked = false; $('aiReviewed').disabled = true; $('aiPublish').disabled = true; message('aiReviewMsg','Hãy lưu chỉnh sửa trước khi xác nhận duyệt.'); };
    $('aiReviewed').onchange = () => { $('aiPublish').disabled = dirty || !$('aiReviewed').checked; };
    $('aiReviewForm').onsubmit = async e => {
      e.preventDefault(); $('aiSave').disabled = true;
      try { const saved = await request('/jobs/'+j.id,'PUT',{revision:j.revision,draft:JSON.parse($('aiDraft').value)}); showReview(saved); message('aiReviewMsg','Đã lưu. Xem thử và xác nhận duyệt.'); }
      catch(e) { message('aiReviewMsg',e.message,true); if($('aiSave'))$('aiSave').disabled = false; }
    };
    $('aiPublish').onclick = async () => {
      $('aiPublish').disabled = true;
      try { await request('/jobs/'+j.id+'/publish','POST',{revision:j.revision,reviewed:true}); showReview(await request('/jobs/'+j.id)); message('aiReviewMsg','Đã xuất bản vào Hub.'); parent.postMessage({refresh:1},location.origin); await refresh(); await onPublish(); }
      catch(e) { message('aiReviewMsg',e.message,true); if($('aiPublish'))$('aiPublish').disabled = false; }
    };
  }
  async function mount(options = {}) {
    ({renderDiagram, renderBlocks} = await import('./learning-diagrams.js'));
    onPublish = options.onPublish || (() => {});
    if (!$('aiUpload')) return;
    for(const [id,other] of [['aiCodex','aiOpenAI'],['aiOpenAI','aiCodex']])$(id).onchange=()=>{if($(id).checked)$(other).checked=false;availability()};
    $('aiModel').onchange=()=>{const p=provider();if(!p)return;models[p]=$('aiModel').value;$('aiModelHint').textContent=config.providers[p].models.find(m=>m.id===$('aiModel').value)?.description || ''};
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
      try { const b = await request('/workers','POST',{name:$('aiMacName').value}); $('aiToken').innerHTML=`<label for="aiSecret">Mã kết nối (chỉ hiện lần này)</label><input id="aiSecret" readonly value="${esc(b.token)}"><button class="mini" id="aiHideToken" style="margin-top:8px">Ẩn mã</button>`; $('aiHideToken').onclick=()=>{$('aiToken').innerHTML=''}; await connections(); }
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
    try { await connections(); await refresh(); } catch(e) { message('aiUploadMsg',e.message,true); }
    clearInterval(timer); timer=setInterval(()=>{if(!$('aiJobs')){clearInterval(timer);return}if(!document.hidden){refresh();if($('aiMacSetup')?.open||provider()==='codex')connections({rebuildModel:false}).catch(()=>{})}},2000);
  }
  async function openReview(id){try{if(!renderDiagram)({renderDiagram, renderBlocks} = await import('./learning-diagrams.js'));showReview(await request('/jobs/'+encodeURIComponent(id)));$('aiReview').scrollIntoView({behavior:'smooth',block:'start'})}catch(e){message('aiJobMsg',e.message,true)}}
  return {render,mount,openReview};
})();
