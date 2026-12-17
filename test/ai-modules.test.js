import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createModuleBuilder } from '../ai-modules.js';
import { runOnce } from '../scripts/codex-module-worker.mjs';
import { moduleFromDraft } from '../ai-module-content.js';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(),'hub-ai-'));
const { server, db, moduleBuilder, buildMe, buildReport, ai, askPip, beat } = await import('../server.js');
const source = 'Lắng nghe trước khi phản hồi. Hỏi để hiểu. Tóm tắt điều đã nghe.';
const cite = { location:'Mục 1',quote:'Lắng nghe trước khi phản hồi.' };
const base = {label:'Lắng nghe',source:cite,explanation:'Lắng nghe trước khi phản hồi.'};
export const draft = { title:'Lắng nghe từ tài liệu',course:'Kỹ năng giao tiếp',summary:'Lắng nghe và hỏi để hiểu.',tags:['Lắng nghe'],
  reads:[{title:'Lắng nghe',scenario:'Đồng nghiệp chia sẻ khó khăn.',insights:['Hỏi để hiểu.'],takeaway:'Tóm tắt điều đã nghe.',source:cite,reframe:{from:'Phản hồi ngay khi chưa hiểu.',to:'Lắng nghe, hỏi để hiểu rồi tóm tắt.',source:{location:'Mục 1',quote:source}},diagram:{type:'process',title:'Lắng nghe trước khi phản hồi',caption:'Lắng nghe giúp câu hỏi làm rõ đúng vấn đề, rồi tóm tắt để xác nhận đã hiểu.',steps:[{title:'Lắng nghe',description:'Nghe trước khi phản hồi.'},{title:'Hỏi',description:'Hỏi để hiểu.'},{title:'Tóm tắt',description:'Tóm tắt điều đã nghe.'}],source:{location:'Mục 1',quote:source}}}],
  practice:[
    {...base,type:'mc',question:'Nên làm gì trước?',choices:['Lắng nghe','Ngắt lời'],correctIndex:0},
    {...base,type:'rank',question:'Sắp xếp',steps:['Lắng nghe','Hỏi','Tóm tắt']},
    {...base,type:'match',question:'Nối',pairs:[{term:'Lắng nghe',definition:'Đón nhận'},{term:'Hỏi',definition:'Làm rõ'}]},
    {...base,type:'fill',template:'{0} trước khi {1}.',bank:['Lắng nghe','phản hồi','ngắt lời'],answers:['Lắng nghe','phản hồi']},
    {...base,type:'reflect',title:'Áp dụng',prompt:'Bạn sẽ lắng nghe như thế nào trong cuộc họp tới?'}] };

test('existing database gains per-job model without losing queued work', async () => {
  const old = new DatabaseSync(':memory:');
  old.exec(`CREATE TABLE ai_module_jobs(id TEXT PRIMARY KEY, owner INTEGER NOT NULL, provider TEXT NOT NULL,
    status TEXT NOT NULL, filename TEXT NOT NULL, mime TEXT NOT NULL, source BLOB NOT NULL, source_hash TEXT NOT NULL,
    title TEXT NOT NULL, course TEXT NOT NULL, audience TEXT NOT NULL, goals TEXT NOT NULL, module_id TEXT UNIQUE NOT NULL,
    draft TEXT, error TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 0, lease TEXT, worker_id TEXT,
    lease_until INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
    INSERT INTO ai_module_jobs(id,owner,provider,status,filename,mime,source,source_hash,title,course,audience,goals,module_id,created_at,updated_at)
    VALUES('legacy',1,'codex','queued','lesson.txt','text/plain',X'61','hash','Title','Course','All','Learn','ai-old',0,0)`);
  const builder = createModuleBuilder({db:old});
  const j = old.prepare("SELECT * FROM ai_module_jobs WHERE id='legacy'").get();
  assert.equal(j.model,'');assert.equal(j.status,'queued');assert.equal(j.title,'Title');
  await builder.stop();old.close();
});

test('draft mapping rejects bad answers/citations and makes model text safe for native renderer', () => {
  const job={id:'j',module_id:'ai-test',filename:'lesson.txt',source_hash:'hash'};
  const m=moduleFromDraft(draft,job,source); assert.equal(m.practice.length,5);assert.equal(m.practice[0].ans,'a');assert.deepEqual(m.practice[1].order,['a','b','c']);
  const x=structuredClone(draft);x.practice[0].choices[0]='<img src=x onerror=alert(1)>';assert.match(moduleFromDraft(x,job,source).practice[0].opts[0][1],/^&lt;img/);
  x.practice[0].correctIndex=6;assert.throws(()=>moduleFromDraft(x,job,source),/Đáp án/);
  const bad=structuredClone(draft);bad.practice[3].template='{1}';assert.throws(()=>moduleFromDraft(bad,job,source),/Chỗ trống/);
  bad.reads[0].source={location:'Mục 9',quote:'Nội dung không có'};assert.throws(()=>moduleFromDraft(bad,job,source),/Trích dẫn/);
  const longLabel=structuredClone(draft);longLabel.practice[0].label='Thực hành kỹ năng lắng nghe chủ động và đặt câu hỏi làm rõ trong các buổi họp với khách hàng và đồng nghiệp để tránh hiểu nhầm';
  assert.ok(moduleFromDraft(longLabel,job,source).practice[0].label.length<=120);
  // Library placement: AI picks group + pillar; older drafts without them fall back to the course and Kiến thức nền tảng.
  assert.deepEqual((({group,pillar})=>({group,pillar}))(moduleFromDraft(draft,job,source).aiCatalog),{group:draft.course,pillar:'core'});
  assert.deepEqual((({group,pillar})=>({group,pillar}))(moduleFromDraft({...draft,group:'Kỹ năng mềm · Giao tiếp',pillar:'deep'},job,source).aiCatalog),{group:'Kỹ năng mềm · Giao tiếp',pillar:'deep'});
  const emptyCourse=structuredClone(draft);emptyCourse.course='  ';
  assert.equal(moduleFromDraft(emptyCourse,{...job,course:'Kỹ năng mềm'},source).course,'Kỹ năng mềm');
  assert.equal(moduleFromDraft(emptyCourse,job,source).course,'AI tự phân loại');
});

test('upload → worker/API → revisioned review → publish uses Hub, Pip, tracking, XP and reports', async t => {
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const originalFetch=globalThis.fetch, baseURL=`http://127.0.0.1:${server.address().port}`;
  t.after(async()=>{globalThis.fetch=originalFetch;await moduleBuilder.stop();server.closeAllConnections();await new Promise(r=>server.close(r));db.close();fs.rmSync(process.env.DATA_DIR,{recursive:true,force:true})});
  const mk=(name,role,token)=>{const u=db.prepare('INSERT INTO users(email,name,team,role,salt,hash,created_at) VALUES(?,?,\'BD\',?,\'s\',\'h\',0) RETURNING *').get(name+'@test.vn',name,role);db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token,u.id,Date.now());return u};
  const admin=mk('Admin','admin','a'.repeat(64)), learner=mk('Learner','learner','b'.repeat(64));
  const call=async(p,{method='GET',body,role='admin',token,lease,raw,version='2'}={})=>{
    const r=await fetch(baseURL+p,{method,headers:{Cookie:'sid='+(role==='learner'?'b':'a').repeat(64),...(token?{Authorization:'Bearer '+token,'X-Module-Worker-Version':version}:{}),...(lease?{'X-Job-Lease':lease}:{}),...(body?{'Content-Type':'application/json'}:{})},body:raw??(body?JSON.stringify(body):undefined)});
    return {status:r.status,b:await r.json()};
  };
  const upload=(provider='codex',raw=source,filename='lesson.txt',model,auto=false)=>call('/api/admin/ai/jobs?'+new URLSearchParams({provider,filename,...(auto?{}:{title:'Lắng nghe',course:'Giao tiếp'}),...(model!==undefined?{model}:{})}),{method:'POST',raw});
  assert.equal((await call('/api/admin/ai/jobs',{role:'learner'})).status,403);
  assert.equal((await upload('codex','not pdf','lesson.pdf')).status,400);
  assert.equal((await upload('openai')).status,400);
  const settings=(await call('/api/admin/ai/config')).b;assert.ok(settings.providers.codex.models.some(m=>m.id==='gpt-6.2-sol'));
  assert.equal((await upload('codex',source,'lesson.txt','--unsafe')).status,400);
  const created=await upload('codex',source,'lesson.txt',undefined,true);assert.equal(created.status,202);const id=created.b.id,moduleId=created.b.moduleId;
  const queued=(await call('/api/admin/ai/jobs')).b.find(j=>j.id===id);assert.equal(queued.stage,'queued');assert.equal(queued.waiting_connection,true);assert.equal(queued.queue_ahead,0);assert.equal(queued.estimated_ms,300000);assert.equal(queued.title,'lesson');assert.equal(queued.source,undefined);assert.equal(queued.naming_context,undefined);
  assert.equal((await call('/api/admin/ai/jobs/'+id+'/source',{role:'learner'})).status,403);
  const paired=await call('/api/admin/ai/workers',{method:'POST',body:{name:'Test Mac'}});assert.equal(paired.status,201);const token=paired.b.token;
  assert.equal((await call('/api/ai-worker/claim',{method:'POST'})).status,401);
  const claimed=await call('/api/ai-worker/claim',{method:'POST',token});assert.equal(claimed.status,200);const job=claimed.b.job;
  assert.equal(job.id,id);assert.ok(job.schema.properties.practice.items.anyOf.length===5);
  const headers={Authorization:'Bearer '+token,'X-Job-Lease':job.lease};
  assert.equal(await (await fetch(baseURL+'/api/ai-worker/jobs/'+id+'/source',{headers})).text(),source);
  assert.equal((await call('/api/ai-worker/jobs/'+id+'/result',{method:'POST',token,lease:'bad',body:{draft}})).status,409);
  assert.equal((await call('/api/ai-worker/jobs/'+id+'/result',{method:'POST',token,lease:job.lease,body:{draft}})).status,200);
  let review=(await call('/api/admin/ai/jobs/'+id)).b;assert.equal(review.status,'review');assert.equal(review.source,undefined);assert.equal(review.lease,undefined);
  assert.equal((await call('/api/module?id='+moduleId,{role:'learner'})).status,404);
  assert.ok(!buildMe(learner).modules.some(m=>m.id===moduleId));
  assert.equal(db.prepare('SELECT 1 FROM content WHERE id=?').get('u-'+moduleId),undefined);
  const event={type:'course_read',item:moduleId+':r1'};
  assert.equal((await call('/api/events?summary=0',{method:'POST',role:'learner',body:event})).status,400);
  assert.deepEqual((await call('/api/events?summary=0',{method:'POST',body:event})).b,{ok:true,preview:true});assert.equal(buildMe(admin).xp,0);beat(admin,moduleId);assert.equal(db.prepare('SELECT COUNT(*) n FROM activity WHERE user_id=?').get(admin.id).n,0);
  const module=(await call('/api/module?id='+moduleId)).b.module;assert.deepEqual(module.reads[0].diagram,draft.reads[0].diagram);
  const summaries=await call('/api/admin/modules?summary=1');assert.equal(summaries.status,200);const summary=summaries.b.find(m=>m.id===moduleId);assert.equal(summary.aiStatus,'review');assert.equal(summary.title,module.title);assert.equal(summary.data,undefined);assert.equal(summary.published,false);
  const detail=await call('/api/admin/modules/'+moduleId);assert.equal(detail.status,200);assert.deepEqual(detail.b.data,module);
  assert.equal((await call('/api/admin/modules?summary=1',{role:'learner'})).status,403);
  assert.equal((await call('/api/admin/modules/'+moduleId,{role:'learner'})).status,403);
  assert.equal((await call('/api/admin/modules/not-existing')).status,404);
  assert.equal((await call('/api/admin/modules/'+moduleId,{method:'PUT',body:{data:module,published:true}})).status,409);
  assert.equal((await call('/api/admin/ai/jobs/'+id+'/publish',{method:'POST',body:{revision:review.revision}})).status,400);
  assert.equal((await call('/api/admin/ai/jobs/'+id,{method:'PUT',body:{revision:0,draft}})).status,409);
  review=(await call('/api/admin/ai/jobs/'+id,{method:'PUT',body:{revision:review.revision,draft}})).b;
  assert.equal(review.revision,2);
  assert.equal((await call('/api/admin/ai/jobs/'+id+'/publish',{method:'POST',body:{revision:1,reviewed:true}})).status,409);
  assert.equal((await call('/api/admin/ai/jobs/'+id+'/publish',{method:'POST',body:{revision:review.revision,reviewed:true}})).status,200);
  const catalog=db.prepare('SELECT * FROM content WHERE id=?').get('u-'+moduleId);assert.equal(catalog.hidden,0);assert.equal(JSON.parse(catalog.json).t,draft.title);assert.equal(JSON.parse(catalog.json).g,draft.course);assert.ok(db.prepare('SELECT published_at v FROM modules WHERE id=?').get(moduleId).v>0);assert.equal(JSON.parse(catalog.json).p,'core');
  assert.equal((await call('/api/module?id='+moduleId,{role:'learner'})).status,200);
  const savedAI=ai.complete;ai.complete=async messages=>{assert.ok(messages[0].content.includes('u-'+moduleId+' |'));assert.ok(messages[0].content.includes('khóa học tương tác đang mở'));return{say:'Học bài lắng nghe',picks:[{id:'u-'+moduleId,why:'Phù hợp'}]}};
  const pip=await askPip(learner,{text:'Lắng nghe thế nào?'});ai.complete=savedAI;assert.equal(pip.recs[0].id,'u-'+moduleId);
  const xpBefore=buildMe(learner).xp;
  const acts=[event,...module.practice.map(p=>({type:p.type==='reflect'?'reflection':'practice_check',item:moduleId+':'+p.id,correct:false,meta:{text:'Tôi sẽ nghe và hỏi lại để làm rõ.'}}))];
  for(const a of acts)assert.equal((await call('/api/events?summary=0',{method:'POST',role:'learner',body:a})).status,200);
  for(const a of acts)assert.equal((await call('/api/events?summary=0',{method:'POST',role:'learner',body:{...a,correct:true}})).b.dup,true);
  const me=buildMe(learner),progress=me.modules.find(m=>m.id===moduleId);assert.equal(progress.total,6);assert.equal(progress.target,5);assert.equal(progress.n,6);assert.equal(progress.done,true);assert.ok(me.done['u-'+moduleId]);assert.equal(me.xp-xpBefore,85);
  beat(learner,moduleId);assert.equal(db.prepare('SELECT seconds FROM activity WHERE user_id=? AND page=?').get(learner.id,moduleId).seconds,30);
  const state={tab:'practice',practiceIdx:3,states:{p1:{checked:true,correct:false}}};
  assert.equal((await call('/api/state/course-'+moduleId,{method:'PUT',role:'learner',body:state})).status,200);
  assert.deepEqual((await call('/api/state/course-'+moduleId,{role:'learner'})).b,state);
  const report=buildReport(admin,{module:moduleId});assert.equal(report.module,moduleId);assert.equal(report.courseProgress.completed,1);assert.ok(report.checks.every(c=>c.ok===0&&c.tried===1));
  assert.equal((await call('/api/admin/ai/jobs/'+id,{method:'PUT',body:{revision:3,draft}})).status,409);
  // Deleting source does not remove the published course or make its IDs mutable.
  assert.equal((await call('/api/admin/ai/jobs/'+id,{method:'DELETE'})).status,200);assert.ok(buildMe(learner).modules.find(m=>m.id===moduleId).done);
  // Published AI modules are editable like hand-written ones; dropping an item learners did still needs force.
  const edited={...module,reads:module.reads.map((r,i)=>i?r:{...r,title:'Lắng nghe trọn vẹn'})};
  assert.equal((await call('/api/admin/modules/'+moduleId,{method:'PUT',body:{data:edited,published:true}})).status,200);
  assert.equal((await call('/api/module?id='+moduleId,{role:'learner'})).b.module.reads[0].title,'Lắng nghe trọn vẹn');
  const dropped=await call('/api/admin/modules/'+moduleId,{method:'PUT',body:{data:{...edited,reads:[{...edited.reads[0],id:'r9'}]},published:true}});assert.equal(dropped.status,409);assert.deepEqual(dropped.b.lost,['r1']);
  // Team audience: learners only see modules for their team (no teams = everyone); teammates still learning are counted.
  const tm={id:'team-m',title:'Chỉ cho một team',reads:[{id:'r1',title:'Đọc'}],practice:[]},put=teams=>call('/api/admin/modules/team-m',{method:'PUT',body:{data:{...tm,teams},published:true}});
  assert.equal((await put(['Không có'])).status,400);
  assert.equal((await put(['Account'])).status,200);
  assert.ok(!buildMe(learner).modules.some(m=>m.id==='team-m'));assert.ok(!(await call('/api/module',{role:'learner'})).b.modules.some(m=>m.id==='team-m'));
  assert.ok(buildMe(admin).modules.some(m=>m.id==='team-m'));
  assert.equal((await put(['BD','Account'])).status,200);assert.equal(buildMe(learner).modules.find(m=>m.id==='team-m').team,0);
  const mate=db.prepare("INSERT INTO users(email,name,team,role,salt,hash,created_at) VALUES('mate@test.vn','Mate','BD','learner','s','h',0) RETURNING *").get();
  db.prepare("INSERT INTO events(user_id,type,item,day,ts) VALUES(?,'course_read','team-m:r1','2026-01-01',1)").run(mate.id);
  assert.equal(buildMe(learner).modules.find(m=>m.id==='team-m').team,1);
  db.prepare("INSERT INTO events(user_id,type,item,day,ts) VALUES(?,'course_read','team-m:r1','2026-01-01',1)").run(learner.id);
  assert.equal((await put(['Account'])).status,200);assert.ok(buildMe(learner).modules.some(m=>m.id==='team-m'),'started modules stay visible');
  db.prepare("INSERT INTO events(user_id,type,item,day,ts) VALUES(?,'module_complete','team-m','2026-01-01',2)").run(mate.id);
  assert.equal(buildMe(learner).modules.find(m=>m.id==='team-m').team,0);
  // A catalogue unit taught by a module follows it: team-only in Library, Pip and direct links; hidden while the module is off.
  const uid=(await call('/api/admin/content',{method:'POST',body:{kind:'unit',t:'Đơn vị theo team',c:'Khóa thử',g:'Nhóm thử',tags:'thu'}})).b.id;
  const tu={id:'team-u',unit:uid,title:'Module có đơn vị',reads:[{id:'r1',title:'Đọc'}],practice:[]},putU=(teams,published=true)=>call('/api/admin/modules/team-u',{method:'PUT',body:{data:{...tu,teams},published}});
  const seesUnitNow=async()=>(await call('/api/content',{role:'learner'})).b.units.some(x=>x.id===uid);
  assert.equal((await putU(['Account'])).status,200);assert.equal(await seesUnitNow(),false);assert.ok((await call('/api/content')).b.units.some(x=>x.id===uid));
  assert.equal((await call('/api/module?id=team-u',{role:'learner'})).status,404);
  await putU(['BD']);assert.equal(await seesUnitNow(),true);assert.equal((await call('/api/module?id=team-u',{role:'learner'})).status,200);
  await putU(['BD'],false);assert.equal(await seesUnitNow(),false,'unit hides while its module is off');
  await putU(['BD']);assert.equal(await seesUnitNow(),true,'and comes back when it is on again');
  // publishedAt is set the first time a module opens to learners and survives later off/on and edits.
  const firstOpen=buildMe(learner).modules.find(m=>m.id==='team-u').publishedAt;assert.ok(firstOpen>0);
  await putU(['BD'],false);await putU(['BD']);assert.equal(buildMe(learner).modules.find(m=>m.id==='team-u').publishedAt,firstOpen);
  assert.equal((await call('/api/admin/modules/'+moduleId,{method:'PUT',body:{data:edited,published:true}})).status,200);
  db.prepare('UPDATE modules SET published_at=0 WHERE id=?').run(moduleId);await call('/api/admin/modules/'+moduleId,{method:'PUT',body:{data:edited,published:true}});
  assert.equal(db.prepare('SELECT published_at v FROM modules WHERE id=?').get(moduleId).v,0,'re-saving a module that was already open does not make it new');
  // Pip: only what this learner may see; finished items are marked and ranked after fresh ones.
  await putU(['Account']);const savedPip=ai.complete;let sent='';
  ai.complete=async messages=>{sent=messages[0].content;return{say:'Đây',picks:[{id:'u-'+moduleId,why:'a'},{id:uid,why:'b'},{id:'u-team-hidden',why:'c'}],need:false}};
  let pick=await askPip(learner,{text:'Lắng nghe?'});assert.ok(!sent.includes(uid+' |'));assert.match(sent,new RegExp('u-'+moduleId+' \\|.*\\[đã học xong\\]'));assert.deepEqual(pick.recs.map(r=>r.id),['u-'+moduleId]);
  await putU(['BD']);pick=await askPip(learner,{text:'Lắng nghe?'});ai.complete=savedPip;assert.deepEqual(pick.recs.map(r=>r.id),[uid,'u-'+moduleId]);
  // Weekly AI posts follow the same team rule.
  const post={kind:'ai',t:'Bài AI cho Account',neu:'Mới',why:'Vì',how:'Làm'},seesPost=async pid=>(await call('/api/content',{role:'learner'})).b.ai.some(a=>a.id===pid);
  assert.equal((await call('/api/admin/content',{method:'POST',body:{...post,teams:['Không có']}})).status,400);
  const pid=(await call('/api/admin/content',{method:'POST',body:{...post,teams:['Account']}})).b.id;
  assert.equal(await seesPost(pid),false);assert.ok((await call('/api/content')).b.ai.some(a=>a.id===pid));
  assert.equal((await call('/api/admin/content/'+pid,{method:'PUT',body:{...post,teams:['BD']}})).status,200);assert.equal(await seesPost(pid),true);
  db.prepare("INSERT INTO events(user_id,type,item,day,ts) VALUES(?,'ai_read',?,'2026-01-01',3)").run(learner.id,pid);
  await call('/api/admin/content/'+pid,{method:'PUT',body:{...post,teams:['Account']}});assert.equal(await seesPost(pid),true,'read posts stay visible');
  await call('/api/admin/content/'+pid,{method:'PUT',body:post});assert.equal((await call('/api/admin/content')).b.ai.find(a=>a.id===pid).teams,undefined);

  // Expired leases, revoked Mac and actual runner with a fake CLI (no provider charge).
  const c2=await upload('codex',source,'lesson.txt','gpt-6.2-sol');
  assert.equal((await call('/api/ai-worker/claim',{method:'POST',token,version:'1'})).status,409);
  const old=(await call('/api/ai-worker/claim',{method:'POST',token})).b.job;
  assert.match(old.prompt,/THAM CHIẾU THƯ VIỆN/);assert.match(old.prompt,/Quy chuẩn dựng module/);assert.match(old.prompt,/Lắng nghe từ tài liệu/);
  assert.equal((await call('/api/ai-worker/jobs/'+old.id+'/heartbeat',{method:'POST',token,lease:old.lease,body:{stage:'invented'}})).status,400);
  assert.equal((await call('/api/ai-worker/jobs/'+old.id+'/heartbeat',{method:'POST',token,lease:old.lease,body:{stage:'generating'}})).status,200);
  const runningJob=(await call('/api/admin/ai/jobs/'+old.id)).b;assert.equal(runningJob.stage,'generating');assert.ok(runningJob.started_at);assert.ok(runningJob.progress_at);
  db.prepare('UPDATE ai_module_jobs SET lease_until=0 WHERE id=?').run(c2.b.id);
  const fresh=(await call('/api/ai-worker/claim',{method:'POST',token})).b.job;assert.notEqual(old.lease,fresh.lease);
  assert.equal((await call('/api/ai-worker/jobs/'+old.id+'/result',{method:'POST',token,lease:old.lease,body:{draft}})).status,409);
  await call('/api/admin/ai/workers/'+paired.b.id,{method:'DELETE'});
  assert.equal((await call('/api/ai-worker/claim',{method:'POST',token})).status,401);
  const token2=(await call('/api/admin/ai/workers',{method:'POST',body:{name:'Runner'}})).b.token;
  const fake=path.join(process.env.DATA_DIR,'fake-codex');
  fs.writeFileSync(fake,`#!/usr/bin/env node\nimport fs from 'node:fs';\nif(process.env.HUB_WORKER_TOKEN)process.exit(2);\nconst a=process.argv; if(a[a.indexOf('--model')+1]!=='gpt-6.2-sol')process.exit(5);\nif(!a.includes('read-only')||!a.includes('--ignore-user-config')||!a.includes('shell_tool'))process.exit(3);\nlet s='';for await(const b of process.stdin)s+=b;if(!s.includes('Lắng nghe trước khi phản hồi.'))process.exit(4);\nfs.writeFileSync(a[a.indexOf('--output-last-message')+1],${JSON.stringify(JSON.stringify(draft))});\n`,{mode:0o700});
  process.env.CODEX_MODULE_MODEL='gpt-6.1-terra';
  assert.equal(await runOnce({url:baseURL,token:token2,codex:fake}),true);delete process.env.CODEX_MODULE_MODEL;
  const doneJob=(await call('/api/admin/ai/jobs/'+c2.b.id)).b;assert.equal(doneJob.status,'review');assert.equal(doneJob.stage,'done');assert.equal(doneJob.title,draft.title);assert.equal(doneJob.course,draft.course);assert.ok(doneJob.completed_at>=doneJob.started_at);assert.equal(await runOnce({url:baseURL,token:token2,codex:fake}),false);

  // Background OpenAI generation uses Responses structured output, never blocks health.
  process.env.OPENAI_API_KEY='test-key';let release, seenBody;
  globalThis.fetch=(url,options)=>String(url).startsWith('https://api.openai.com/')?new Promise((r,reject)=>{options.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true});seenBody=JSON.parse(options.body);release=()=>r(new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(draft)}]}]}),{status:200}))}):originalFetch(url,options);
  const apiJob=await upload('openai',source,'lesson.txt','gpt-6.2-sol');assert.equal(apiJob.status,202);
  await new Promise(r=>setImmediate(r));assert.ok(release);assert.equal((await originalFetch(baseURL+'/api/health')).status,200);assert.equal(seenBody.model,'gpt-6.2-sol');assert.equal((await call('/api/admin/ai/jobs/'+apiJob.b.id)).b.model,'gpt-6.2-sol');assert.equal(seenBody.store,false);assert.equal(seenBody.text.format.strict,true);assert.ok(seenBody.text.format.schema.properties.reads.items.properties.diagram);assert.match(seenBody.input[0].content[0].text,/SƠ ĐỒ/);assert.match(seenBody.input[0].content[0].text,/Quy chuẩn dựng module/);release();await moduleBuilder.pump();
  assert.equal((await call('/api/admin/ai/jobs/'+apiJob.b.id)).b.status,'review');
  globalThis.fetch=(url,options)=>String(url).startsWith('https://api.openai.com/')?Promise.resolve(new Response('{}',{status:429})):originalFetch(url,options);
  const failed=await upload('openai');await new Promise(r=>setImmediate(r));await moduleBuilder.pump();assert.equal((await call('/api/admin/ai/jobs/'+failed.b.id)).b.status,'failed');
  globalThis.fetch=(url,options)=>String(url).startsWith('https://api.openai.com/')?(seenBody=JSON.parse(options.body),Promise.resolve(new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(draft)}]}]})))):originalFetch(url,options);
  assert.equal((await call('/api/admin/ai/jobs/'+failed.b.id+'/retry',{method:'POST'})).status,202);
  await new Promise(r=>setImmediate(r));await moduleBuilder.pump();assert.equal((await call('/api/admin/ai/jobs/'+failed.b.id)).b.status,'review');
  const pdf=await upload('openai','%PDF-1.4\nfixture','lesson.pdf');await new Promise(r=>setImmediate(r));await moduleBuilder.pump();assert.equal((await call('/api/admin/ai/jobs/'+pdf.b.id)).b.status,'review');
  assert.match(seenBody.input[0].content[1].file_data,/^data:application\/pdf;base64,/);
  // Second AI pass: same provider, wrapped schema, notes shown to admin; a failed pass keeps the previous draft.
  const reviewed={...draft,title:'Lắng nghe chủ động'};
  globalThis.fetch=(url,options)=>String(url).startsWith('https://api.openai.com/')?(seenBody=JSON.parse(options.body),Promise.resolve(new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({notes:['Bài 1: rút gọn nhãn sơ đồ',' ',42],draft:reviewed})}]}]})))):originalFetch(url,options);
  let before=(await call('/api/admin/ai/jobs/'+pdf.b.id)).b;
  assert.equal((await call('/api/admin/ai/jobs/'+pdf.b.id+'/review',{method:'POST',body:{revision:before.revision-1}})).status,409);
  assert.equal((await call('/api/admin/ai/jobs/'+pdf.b.id+'/review',{method:'POST',body:{revision:before.revision}})).status,202);
  assert.equal((await call('/api/admin/ai/jobs/'+pdf.b.id,{method:'PUT',body:{revision:before.revision,draft}})).status,409);
  await new Promise(r=>setImmediate(r));await moduleBuilder.pump();
  let after=(await call('/api/admin/ai/jobs/'+pdf.b.id)).b;
  assert.equal(seenBody.text.format.name,'course_review');assert.ok(seenBody.text.format.schema.properties.notes);assert.match(seenBody.input[0].content[0].text,/VÒNG SOÁT LẠI[\s\S]*BẢN NHÁP HIỆN TẠI[\s\S]*Lắng nghe từ tài liệu/);
  assert.equal(after.status,'review');assert.equal(after.pass,'draft');assert.equal(after.title,'Lắng nghe chủ động');assert.deepEqual(after.review_notes,['Bài 1: rút gọn nhãn sơ đồ']);assert.equal(after.error,'');
  // Manual save keeps the notes; a failed pass restores review with an error and the same draft.
  after=(await call('/api/admin/ai/jobs/'+pdf.b.id,{method:'PUT',body:{revision:after.revision,draft:after.draft}})).b;assert.deepEqual(after.review_notes,['Bài 1: rút gọn nhãn sơ đồ']);
  globalThis.fetch=(url,options)=>String(url).startsWith('https://api.openai.com/')?Promise.resolve(new Response('{}',{status:429})):originalFetch(url,options);
  assert.equal((await call('/api/admin/ai/jobs/'+pdf.b.id+'/review',{method:'POST',body:{revision:after.revision}})).status,202);
  await new Promise(r=>setImmediate(r));await moduleBuilder.pump();
  const kept=(await call('/api/admin/ai/jobs/'+pdf.b.id)).b;assert.equal(kept.status,'review');assert.match(kept.error,/Soát lại chưa xong/);assert.equal(kept.draft.title,'Lắng nghe chủ động');assert.deepEqual(kept.review_notes,[]);
  // Codex worker gets the review prompt/schema and posts the wrapped result unchanged.
  const cx=(await call('/api/admin/ai/jobs/'+c2.b.id)).b;
  assert.equal((await call('/api/admin/ai/jobs/'+c2.b.id+'/review',{method:'POST',body:{revision:cx.revision}})).status,202);
  let rj=(await call('/api/ai-worker/claim',{method:'POST',token:token2})).b.job;assert.equal(rj.id,c2.b.id);assert.ok(rj.schema.properties.notes);assert.match(rj.prompt,/VÒNG SOÁT LẠI/);
  assert.equal((await call('/api/ai-worker/jobs/'+rj.id+'/result',{method:'POST',token:token2,lease:rj.lease,body:{draft:{notes:[],draft:reviewed}}})).status,200);
  assert.equal((await call('/api/admin/ai/jobs/'+c2.b.id)).b.title,'Lắng nghe chủ động');
  const cy=(await call('/api/admin/ai/jobs/'+c2.b.id)).b;await call('/api/admin/ai/jobs/'+c2.b.id+'/review',{method:'POST',body:{revision:cy.revision}});
  rj=(await call('/api/ai-worker/claim',{method:'POST',token:token2})).b.job;
  assert.equal((await call('/api/ai-worker/jobs/'+rj.id+'/result',{method:'POST',token:token2,lease:rj.lease,body:{error:'CLI lỗi'}})).status,200);
  const cz=(await call('/api/admin/ai/jobs/'+c2.b.id)).b;assert.equal(cz.status,'review');assert.match(cz.error,/CLI lỗi/);
  // Antigravity CLI worker isolates jobs from Codex and parses structured_output JSON.
  const agyJob = await upload('antigravity', source, 'lesson.txt', 'gemini-4-hydrogen-medium');
  assert.equal(agyJob.status, 202);
  assert.equal(await runOnce({url:baseURL,token:token2,codex:fake}), false);
  const agyToken = (await call('/api/admin/ai/workers',{method:'POST',body:{name:'Agy Mac',provider:'antigravity'}})).b.token;
  const fakeAgy = path.join(process.env.DATA_DIR,'fake-agy');
  fs.writeFileSync(fakeAgy,`#!/usr/bin/env node\nif(process.env.HUB_WORKER_TOKEN)process.exit(2);\nconst a=process.argv;if(a[a.indexOf('--model')+1]!=='gemini-4-hydrogen-medium')process.exit(5);\nif(!a.includes('--sandbox')||!a.includes('--json-schema')||a[a.indexOf('--output-format')+1]!=='json')process.exit(3);\nconst p=a[a.indexOf('-p')+1]||'';if(!p.includes('Lắng nghe trước khi phản hồi.'))process.exit(4);\nconsole.log(JSON.stringify({status:'SUCCESS',structured_output:${JSON.stringify(draft)}}));\n`,{mode:0o700});
  assert.equal(await runOnce({url:baseURL,token:agyToken,provider:'antigravity',bin:fakeAgy}), true);
  const agyDone = (await call('/api/admin/ai/jobs/'+agyJob.b.id)).b;
  assert.equal(agyDone.status,'review');assert.equal(agyDone.provider,'antigravity');assert.equal(agyDone.title,draft.title);
  assert.equal(await runOnce({url:baseURL,token:agyToken,provider:'antigravity',bin:fakeAgy}), false);
  // Graceful shutdown aborts an active remote call before SQLite can be closed.
  globalThis.fetch=(url,options)=>String(url).startsWith('https://api.openai.com/')?new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true})):originalFetch(url,options);
  const interrupted=await upload('openai');await new Promise(r=>setImmediate(r));await moduleBuilder.stop();assert.equal((await call('/api/admin/ai/jobs/'+interrupted.b.id)).b.status,'failed');

});
