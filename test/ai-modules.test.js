import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runOnce } from '../scripts/codex-module-worker.mjs';
import { moduleFromDraft } from '../ai-module-content.js';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(),'hub-ai-'));
const { server, db, moduleBuilder, buildMe, buildReport, ai, askPip, beat } = await import('../server.js');
const source = 'Lắng nghe trước khi phản hồi. Hỏi để hiểu. Tóm tắt điều đã nghe.';
const cite = { location:'Mục 1',quote:'Lắng nghe trước khi phản hồi.' };
const base = {label:'Lắng nghe',source:cite,explanation:'Lắng nghe trước khi phản hồi.'};
export const draft = { title:'Lắng nghe từ tài liệu',course:'Kỹ năng giao tiếp',summary:'Lắng nghe và hỏi để hiểu.',tags:['Lắng nghe'],
  reads:[{title:'Lắng nghe',scenario:'Đồng nghiệp chia sẻ khó khăn.',insights:['Hỏi để hiểu.'],takeaway:'Tóm tắt điều đã nghe.',source:cite}],
  practice:[
    {...base,type:'mc',question:'Nên làm gì trước?',choices:['Lắng nghe','Ngắt lời'],correctIndex:0},
    {...base,type:'rank',question:'Sắp xếp',steps:['Lắng nghe','Hỏi','Tóm tắt']},
    {...base,type:'match',question:'Nối',pairs:[{term:'Lắng nghe',definition:'Đón nhận'},{term:'Hỏi',definition:'Làm rõ'}]},
    {...base,type:'fill',template:'{0} trước khi {1}.',bank:['Lắng nghe','phản hồi','ngắt lời'],answers:['Lắng nghe','phản hồi']},
    {...base,type:'reflect',title:'Áp dụng',prompt:'Bạn sẽ lắng nghe như thế nào trong cuộc họp tới?'}] };

test('draft mapping rejects bad answers/citations and makes model text safe for native renderer', () => {
  const job={id:'j',module_id:'ai-test',filename:'lesson.txt',source_hash:'hash'};
  const m=moduleFromDraft(draft,job,source); assert.equal(m.practice.length,5);assert.equal(m.practice[0].ans,'a');assert.deepEqual(m.practice[1].order,['a','b','c']);
  const x=structuredClone(draft);x.practice[0].choices[0]='<img src=x onerror=alert(1)>';assert.match(moduleFromDraft(x,job,source).practice[0].opts[0][1],/^&lt;img/);
  x.practice[0].correctIndex=6;assert.throws(()=>moduleFromDraft(x,job,source),/Đáp án/);
  const bad=structuredClone(draft);bad.practice[3].template='{1}';assert.throws(()=>moduleFromDraft(bad,job,source),/Chỗ trống/);
  bad.reads[0].source={location:'Mục 9',quote:'Nội dung không có'};assert.throws(()=>moduleFromDraft(bad,job,source),/Trích dẫn/);
});

test('upload → worker/API → revisioned review → publish uses Hub, Pip, tracking, XP and reports', async t => {
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const originalFetch=globalThis.fetch, baseURL=`http://127.0.0.1:${server.address().port}`;
  t.after(async()=>{globalThis.fetch=originalFetch;await moduleBuilder.stop();server.closeAllConnections();await new Promise(r=>server.close(r));db.close();fs.rmSync(process.env.DATA_DIR,{recursive:true,force:true})});
  const mk=(name,role,token)=>{const u=db.prepare('INSERT INTO users(email,name,team,role,salt,hash,created_at) VALUES(?,?,\'BD\',?,\'s\',\'h\',0) RETURNING *').get(name+'@test.vn',name,role);db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token,u.id,Date.now());return u};
  const admin=mk('Admin','admin','a'.repeat(64)), learner=mk('Learner','learner','b'.repeat(64));
  const call=async(p,{method='GET',body,role='admin',token,lease,raw}={})=>{
    const r=await fetch(baseURL+p,{method,headers:{Cookie:'sid='+(role==='learner'?'b':'a').repeat(64),...(token?{Authorization:'Bearer '+token}:{}),...(lease?{'X-Job-Lease':lease}:{}),...(body?{'Content-Type':'application/json'}:{})},body:raw??(body?JSON.stringify(body):undefined)});
    return {status:r.status,b:await r.json()};
  };
  const upload=(provider='codex',raw=source,filename='lesson.txt')=>call('/api/admin/ai/jobs?'+new URLSearchParams({provider,filename,title:'Lắng nghe',course:'Giao tiếp'}),{method:'POST',raw});
  assert.equal((await call('/api/admin/ai/jobs',{role:'learner'})).status,403);
  assert.equal((await upload('codex','not pdf','lesson.pdf')).status,400);
  assert.equal((await upload('openai')).status,400);
  const created=await upload();assert.equal(created.status,202);const id=created.b.id,moduleId=created.b.moduleId;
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
  const module=(await call('/api/module?id='+moduleId)).b.module;
  assert.equal((await call('/api/admin/modules/'+moduleId,{method:'PUT',body:{data:module,published:true}})).status,409);
  assert.equal((await call('/api/admin/ai/jobs/'+id+'/publish',{method:'POST',body:{revision:review.revision}})).status,400);
  assert.equal((await call('/api/admin/ai/jobs/'+id,{method:'PUT',body:{revision:0,draft}})).status,409);
  review=(await call('/api/admin/ai/jobs/'+id,{method:'PUT',body:{revision:review.revision,draft}})).b;
  assert.equal(review.revision,2);
  assert.equal((await call('/api/admin/ai/jobs/'+id+'/publish',{method:'POST',body:{revision:1,reviewed:true}})).status,409);
  assert.equal((await call('/api/admin/ai/jobs/'+id+'/publish',{method:'POST',body:{revision:review.revision,reviewed:true}})).status,200);
  const catalog=db.prepare('SELECT * FROM content WHERE id=?').get('u-'+moduleId);assert.equal(catalog.hidden,0);assert.equal(JSON.parse(catalog.json).t,draft.title);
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
  assert.equal((await call('/api/admin/modules/'+moduleId,{method:'PUT',body:{data:module,published:true}})).status,409);

  // Expired leases, revoked Mac and actual runner with a fake CLI (no provider charge).
  const c2=await upload();const old=(await call('/api/ai-worker/claim',{method:'POST',token})).b.job;
  db.prepare('UPDATE ai_module_jobs SET lease_until=0 WHERE id=?').run(c2.b.id);
  const fresh=(await call('/api/ai-worker/claim',{method:'POST',token})).b.job;assert.notEqual(old.lease,fresh.lease);
  assert.equal((await call('/api/ai-worker/jobs/'+old.id+'/result',{method:'POST',token,lease:old.lease,body:{draft}})).status,409);
  await call('/api/admin/ai/workers/'+paired.b.id,{method:'DELETE'});
  assert.equal((await call('/api/ai-worker/claim',{method:'POST',token})).status,401);
  const token2=(await call('/api/admin/ai/workers',{method:'POST',body:{name:'Runner'}})).b.token;
  const fake=path.join(process.env.DATA_DIR,'fake-codex');
  fs.writeFileSync(fake,`#!/usr/bin/env node\nimport fs from 'node:fs';\nif(process.env.HUB_WORKER_TOKEN)process.exit(2);\nconst a=process.argv; if(!a.includes('read-only')||!a.includes('--ignore-user-config')||!a.includes('shell_tool'))process.exit(3);\nlet s='';for await(const b of process.stdin)s+=b;if(!s.includes('Lắng nghe trước khi phản hồi.'))process.exit(4);\nfs.writeFileSync(a[a.indexOf('--output-last-message')+1],${JSON.stringify(JSON.stringify(draft))});\n`,{mode:0o700});
  assert.equal(await runOnce({url:baseURL,token:token2,codex:fake}),true);
  assert.equal((await call('/api/admin/ai/jobs/'+c2.b.id)).b.status,'review');assert.equal(await runOnce({url:baseURL,token:token2,codex:fake}),false);

  // Background OpenAI generation uses Responses structured output, never blocks health.
  process.env.OPENAI_API_KEY='test-key';let release, seenBody;
  globalThis.fetch=(url,options)=>String(url).startsWith('https://api.openai.com/')?new Promise((r,reject)=>{options.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true});seenBody=JSON.parse(options.body);release=()=>r(new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(draft)}]}]}),{status:200}))}):originalFetch(url,options);
  const apiJob=await upload('openai');assert.equal(apiJob.status,202);
  await new Promise(r=>setImmediate(r));assert.ok(release);assert.equal((await originalFetch(baseURL+'/api/health')).status,200);assert.equal(seenBody.store,false);assert.equal(seenBody.text.format.strict,true);release();await moduleBuilder.pump();
  assert.equal((await call('/api/admin/ai/jobs/'+apiJob.b.id)).b.status,'review');
  globalThis.fetch=(url,options)=>String(url).startsWith('https://api.openai.com/')?Promise.resolve(new Response('{}',{status:429})):originalFetch(url,options);
  const failed=await upload('openai');await new Promise(r=>setImmediate(r));await moduleBuilder.pump();assert.equal((await call('/api/admin/ai/jobs/'+failed.b.id)).b.status,'failed');
  globalThis.fetch=(url,options)=>String(url).startsWith('https://api.openai.com/')?(seenBody=JSON.parse(options.body),Promise.resolve(new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(draft)}]}]})))):originalFetch(url,options);
  assert.equal((await call('/api/admin/ai/jobs/'+failed.b.id+'/retry',{method:'POST'})).status,202);
  await new Promise(r=>setImmediate(r));await moduleBuilder.pump();assert.equal((await call('/api/admin/ai/jobs/'+failed.b.id)).b.status,'review');
  const pdf=await upload('openai','%PDF-1.4\nfixture','lesson.pdf');await new Promise(r=>setImmediate(r));await moduleBuilder.pump();assert.equal((await call('/api/admin/ai/jobs/'+pdf.b.id)).b.status,'review');
  assert.match(seenBody.input[0].content[1].file_data,/^data:application\/pdf;base64,/);
  // Graceful shutdown aborts an active remote call before SQLite can be closed.
  globalThis.fetch=(url,options)=>String(url).startsWith('https://api.openai.com/')?new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true})):originalFetch(url,options);
  const interrupted=await upload('openai');await new Promise(r=>setImmediate(r));await moduleBuilder.stop();assert.equal((await call('/api/admin/ai/jobs/'+interrupted.b.id)).b.status,'failed');

});
