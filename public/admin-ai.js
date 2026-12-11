/* AI authoring stays outside the learner bundle. All output is rendered as text. */
window.ModuleAI = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const $ = id => document.getElementById(id), path = '/api/admin/ai', statuses = {queued:'Đang chờ',running:'Đang dựng',review:'Chờ duyệt',published:'Đã xuất bản',failed:'Cần xử lý'};
  let timer, config, selected, jobs = [], loading = false, uploading = false, onPublish = () => {}, models = {};
  async function request(p, method = 'GET', data) {
    const r = await fetch(path + p, { method, credentials:'same-origin', headers: data ? {'Content-Type':'application/json'} : {}, body:data ? JSON.stringify(data) : undefined });
    const b = await r.json(); if (!r.ok) throw new Error(b.error || 'Không thể xử lý'); return b;
  }
  const message = (id, text, error = false) => { const e = $(id); if(e) { e.textContent = text; e.className = 'msg' + (error ? ' err' : ''); } };
  function render() {
    clearInterval(timer); selected = null; models = {}; uploading = false;
    return `<section class="paper ai-builder"><h2>Dựng module từ tài liệu</h2>
    <p>AI dựng bản nháp. Bạn đối chiếu tài liệu, kiểm tra nội dung và đáp án rồi mới xuất bản. Học viên chưa thấy bản nháp; xem thử không cộng điểm.</p>
    <form id="aiUpload"><div><label for="aiFile">Tài liệu bài học</label><input id="aiFile" type="file" accept=".pdf,.docx,.txt,.md" required><p class="small">PDF, DOCX, TXT hoặc Markdown · tối đa 8 MB.</p></div>
    <fieldset class="ai-providers"><legend>AI dựng bài</legend><p class="small">Bật một dịch vụ để sử dụng. Bật dịch vụ này sẽ tự tắt dịch vụ còn lại.</p>
    <div class="ai-switch-row"><div class="ai-switch-card"><label for="aiCodex">Codex CLI trên Mac<input id="aiCodex" class="ai-switch" type="checkbox" role="switch" checked></label><p class="small">Dùng tài khoản Codex đã đăng nhập trên Mac. Mac cần chạy kết nối.</p></div>
    <div class="ai-switch-card"><label for="aiOpenAI">OpenAI API<input id="aiOpenAI" class="ai-switch" type="checkbox" role="switch"></label><p class="small">Dùng API key trên server. Có phát sinh phí API riêng.</p></div></div>
    <div class="ai-model"><label for="aiModel">Model AI</label><select id="aiModel" disabled aria-describedby="aiModelHint"><option>Đang tải model…</option></select><p class="small" id="aiModelHint"></p></div>
    <p class="small" id="aiAvailability" role="status">Đang kiểm tra kết nối…</p><p class="small">Danh sách là các lựa chọn gợi ý; quyền sử dụng model phụ thuộc tài khoản AI. Lỗi quyền truy cập sẽ hiện ở công việc.</p></fieldset>
    <div class="grid2"><div><label for="aiTitle">Tên module gợi ý</label><input id="aiTitle" required maxlength="200"></div><div><label for="aiCourse">Tên khóa học</label><input id="aiCourse" required maxlength="120"></div></div>
    <label for="aiAudience">Đối tượng học</label><input id="aiAudience" value="Nhân viên" required maxlength="200">
    <label for="aiGoals">Mục tiêu bài học</label><textarea id="aiGoals" required maxlength="2000">Hiểu và áp dụng nội dung tài liệu</textarea>
    <div class="acts"><button class="btn" id="aiCreate" disabled>Tạo bản nháp</button></div><div id="aiUploadMsg" class="msg" role="status"></div></form></section>
    <section class="paper ai-builder"><h2>Bản nháp &amp; lịch sử</h2><div id="aiJobs" aria-live="polite">Đang tải…</div><div id="aiJobMsg" class="msg" role="status"></div></section>
    <div id="aiReview"></div>
    <section class="paper ai-builder"><details><summary><b>Kết nối Codex CLI trên Mac</b></summary><p>Mac cần chạy chương trình kết nối và đã đăng nhập Codex CLI. Tài liệu được gửi qua Codex tới dịch vụ AI; đây không phải mô hình chạy hoàn toàn offline. OpenAI API dùng khóa riêng trên server.</p>
    <div id="aiWorkers"></div><form id="aiPair"><label for="aiMacName">Tên máy</label><input id="aiMacName" value="Mac của tôi" maxlength="80" required><button class="mini" style="margin-top:12px">Tạo mã kết nối</button></form>
    <div id="aiToken" role="status"></div><div id="aiPairMsg" class="msg" role="status"></div>
    <p class="small">Chạy từ thư mục repo trên Mac (Node.js 24+, Codex CLI mới nhất). PDF cần <code>pdftotext</code>; DOCX dùng <code>textutil</code> có sẵn trên macOS. Hướng dẫn đầy đủ trong README.</p>
    <pre style="white-space:pre-wrap;overflow-wrap:anywhere"><code>read -s 'HUB_WORKER_TOKEN?Dán mã kết nối rồi Enter: '; export HUB_WORKER_TOKEN
HUB_URL=${esc(location.origin)} node scripts/codex-module-worker.mjs</code></pre>
    <p class="small">Mã chỉ hiện một lần. Không chia sẻ hay đưa vào Git. Thu hồi kết nối khi không dùng nữa.</p></details></section>`;
  }
  async function connections() {
    config = await request('/config'); if (!$('aiWorkers')) return;
    $('aiWorkers').innerHTML = config.workers.map(w => `<div class="it"><span>${esc(w.name)} · ${w.last_seen ? 'Lần kết nối: '+esc(new Date(w.last_seen).toLocaleString('vi-VN')) : 'Chưa kết nối'}</span><button class="mini" data-ai-revoke="${esc(w.id)}">Thu hồi</button></div>`).join('') || '<p class="small">Chưa có kết nối Mac.</p>';
    availability();
  }
  const provider = () => $('aiCodex')?.checked ? 'codex' : $('aiOpenAI')?.checked ? 'openai' : '';
  function availability() {
    if (!config || !$('aiAvailability')) return;
    const p = provider(), settings = config.providers[p], select = $('aiModel');
    select.disabled = !p;
    select.innerHTML = settings ? settings.models.map(m=>`<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('') : '<option value="">Bật một dịch vụ AI trước</option>';
    if(settings)select.value = models[p] ?? settings.defaultModel;
    $('aiModelHint').textContent = settings?.models.find(m=>m.id===select.value)?.description || '';
    $('aiAvailability').textContent = !p ? 'Chưa bật AI. Hãy bật Codex CLI hoặc OpenAI API để tạo bản nháp.' : p === 'openai' ? (config.openai ? 'OpenAI API đã được cấu hình. Model đã chọn sẽ áp dụng cho lần dựng bài này.' : 'Chưa cấu hình OPENAI_API_KEY trên server. Bạn có thể chọn model trước, nhưng chưa thể tạo bản nháp.') : 'Nếu Mac offline, công việc sẽ chờ. Hãy cập nhật repo và khởi động lại kết nối Mac để nhận lựa chọn model từ Hub.';
    $('aiCreate').disabled = uploading || !p || (p === 'openai' && !config.openai);
  }
  async function refresh() {
    if (loading || !$('aiJobs')) return; loading = true;
    try {
      jobs = await request('/jobs'); if (!$('aiJobs')) return;
      $('aiJobs').innerHTML = jobs.map(j => `<div class="it" style="flex-wrap:wrap;gap:10px"><div><b>${esc(j.title)}</b><br><span class="small">${esc(j.filename)} · ${j.provider==='openai'?'OpenAI API':'Codex Mac'} · ${esc(j.model || 'Mặc định')} · ${statuses[j.status] || esc(j.status)}</span>${j.error?`<p class="small" style="color:var(--red)">${esc(j.error)}</p>`:''}</div><div class="acts">
        ${['review','published'].includes(j.status)?`<button class="mini" data-ai-review="${j.id}">${j.status==='review'?'Duyệt bản nháp':'Xem'}</button>`:''}
        ${j.status==='failed'?`<button class="mini" data-ai-retry="${j.id}">Thử lại</button>`:''}
        ${j.status!=='running'?`<button class="mini" data-ai-delete="${j.id}">Xóa ${j.status==='published'?'tài liệu nguồn':'công việc'}</button>`:''}</div></div>`).join('') || '<p class="empty">Chưa có bản nháp. Upload tài liệu để bắt đầu.</p>';
    } catch(e) { message('aiJobMsg', e.message, true); } finally { loading = false; }
  }
  function showReview(j) {
    selected = j; const editable = j.status === 'review';
    const citations = [...j.draft.reads.map(r => ({title:r.title,source:r.source})), ...j.draft.practice.map(p => ({title:p.label,source:p.source}))];
    $('aiReview').innerHTML = `<section class="paper ai-builder"><h2>${esc(j.draft.title)} · ${statuses[j.status]}</h2><p>${esc(j.draft.summary)}</p>
      <div class="acts"><a class="mini" href="course.html?m=${encodeURIComponent(j.module_id)}" target="_blank" rel="noopener">Xem thử module ↗</a><a class="mini" href="${path}/jobs/${j.id}/source">Tải tài liệu gốc</a><button class="mini" id="aiCloseReview">Đóng</button></div>
      <details style="margin:20px 0"><summary>Đối chiếu trích dẫn (${citations.length} hoạt động)</summary>${citations.map(c=>`<p><b>${esc(c.title)} · ${esc(c.source.location)}</b><br><q>${esc(c.source.quote)}</q></p>`).join('')}</details>
      <form id="aiReviewForm"><label for="aiDraft">Nội dung &amp; đáp án (JSON)</label><p class="small">Đọc và chỉnh sửa trước khi duyệt. Giữ nguyên cấu trúc; chỉ sửa nội dung, lựa chọn và đáp án. Với PDF/DOCX, cần tự đối chiếu trích dẫn trong tài liệu gốc.</p>
      <textarea id="aiDraft" class="code" spellcheck="false" ${editable?'':'readonly'}>${esc(JSON.stringify(j.draft,null,2))}</textarea>
      ${editable?`<button class="mini" id="aiSave" style="margin-top:12px">Lưu chỉnh sửa</button>
      <label class="check" style="margin-top:20px"><input type="checkbox" id="aiReviewed"> Tôi đã kiểm tra nội dung, nguồn trích dẫn, đáp án và xem thử module.</label>
      <button class="btn" id="aiPublish" type="button" disabled>Xuất bản vào Hub</button>`:'<p class="small">Module đã xuất bản được giữ nguyên để bảo toàn tiến độ. Upload tài liệu để tạo phiên bản mới khi cần.</p>'}
      <div id="aiReviewMsg" class="msg" role="status"></div></form></section>`;
    $('aiCloseReview').onclick = () => { selected = null; $('aiReview').innerHTML = ''; };
    if (!editable) return;
    let dirty = false;
    $('aiDraft').oninput = () => { dirty = true; $('aiReviewed').checked = false; $('aiReviewed').disabled = true; $('aiPublish').disabled = true; message('aiReviewMsg','Hãy lưu chỉnh sửa trước khi xác nhận duyệt.'); };
    $('aiReviewed').onchange = () => { $('aiPublish').disabled = dirty || !$('aiReviewed').checked; };
    $('aiReviewForm').onsubmit = async e => {
      e.preventDefault(); $('aiSave').disabled = true;
      try { const saved = await request('/jobs/'+j.id,'PUT',{revision:j.revision,draft:JSON.parse($('aiDraft').value)}); showReview(saved); message('aiReviewMsg','Đã lưu. Xem thử và xác nhận duyệt trước khi xuất bản.'); }
      catch(e) { message('aiReviewMsg',e.message,true); if($('aiSave'))$('aiSave').disabled = false; }
    };
    $('aiPublish').onclick = async () => {
      $('aiPublish').disabled = true;
      try { await request('/jobs/'+j.id+'/publish','POST',{revision:j.revision,reviewed:true}); showReview(await request('/jobs/'+j.id)); message('aiReviewMsg','Đã xuất bản. Module đã có trong Hub và danh mục gợi ý của Pip.'); parent.postMessage({refresh:1},location.origin); await refresh(); await onPublish(); }
      catch(e) { message('aiReviewMsg',e.message,true); if($('aiPublish'))$('aiPublish').disabled = false; }
    };
  }
  async function mount(options = {}) {
    onPublish = options.onPublish || (() => {});
    if (!$('aiUpload')) return;
    for(const [id,other] of [['aiCodex','aiOpenAI'],['aiOpenAI','aiCodex']])$(id).onchange=()=>{if($(id).checked)$(other).checked=false;availability()};
    $('aiModel').onchange=()=>{const p=provider();if(!p)return;models[p]=$('aiModel').value;$('aiModelHint').textContent=config.providers[p].models.find(m=>m.id===$('aiModel').value)?.description || ''};
    $('aiUpload').onsubmit = async e => {
      e.preventDefault(); if(uploading)return; const p=provider();if(!config || !p || (p==='openai'&&!config.openai))return message('aiUploadMsg','Bật dịch vụ AI đã được cấu hình trước khi tạo bản nháp.',true); const file = $('aiFile').files[0]; if (!file) return;
      if (file.size > 8*1024*1024) return message('aiUploadMsg','Tài liệu tối đa 8 MB.',true);
      uploading = true; $('aiCreate').disabled = true; message('aiUploadMsg','Đang upload…');
      try {
        const query = new URLSearchParams({provider:p,model:$('aiModel').value,filename:file.name,title:$('aiTitle').value,course:$('aiCourse').value,audience:$('aiAudience').value,goals:$('aiGoals').value});
        const r = await fetch(path+'/jobs?'+query,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/octet-stream'},body:file});
        const b = await r.json(); if(!r.ok)throw new Error(b.error);
        message('aiUploadMsg','Đã nhận tài liệu. Bản nháp sẽ hiện trong lịch sử khi dựng xong.'); await refresh();
      } catch(e) { message('aiUploadMsg',e.message,true); } finally { uploading = false; if($('aiCreate'))availability(); }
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
      const b=e.target.closest('[data-ai-revoke]'); if(!b || !confirm('Thu hồi kết nối Mac này?'))return; b.disabled=true;
      try { await request('/workers/'+b.dataset.aiRevoke,'DELETE'); await connections(); } catch(e) { message('aiPairMsg',e.message,true); b.disabled=false; }
    };
    try { await connections(); await refresh(); } catch(e) { message('aiUploadMsg',e.message,true); }
    clearInterval(timer); timer=setInterval(()=>{if(!$('aiJobs')){clearInterval(timer);return}if(!document.hidden)refresh()},5000);
  }
  return {render,mount};
})();
