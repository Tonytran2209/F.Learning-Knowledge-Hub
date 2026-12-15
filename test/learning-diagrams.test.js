import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {diagramError,renderDiagram,DIAGRAM_TYPES,blocksError,renderBlocks,BLOCK_TYPES} from '../public/learning-diagrams.js';
import {moduleError,moduleInfo} from '../lib.js';
import {moduleFromDraft,DRAFT_SCHEMA,generationPrompt} from '../ai-module-content.js';
const source='Chuẩn bị, thử nghiệm, kiểm tra, điều chỉnh rồi lặp lại.';
const diagram={type:'cycle',title:'Chu trình cải thiện',steps:[{title:'Chuẩn bị',description:'Chọn cách thực hiện.'},{title:'Thử nghiệm',description:'Thử với một tình huống.'},{title:'Kiểm tra',description:'Đánh giá và điều chỉnh.'}],source:{location:'Mục 1',quote:source}};
const draft={title:'Cải thiện',course:'Kỹ năng',summary:'Thực hiện và điều chỉnh.',tags:['Cải thiện'],reads:[{title:'Chu trình',scenario:source,insights:['Thử và điều chỉnh.'],takeaway:'Lặp lại.',source:diagram.source,diagram}],practice:[{type:'reflect',label:'Áp dụng',title:'Áp dụng',prompt:'Bạn áp dụng thế nào?',explanation:'Điều chỉnh sau mỗi lần thử.',source:diagram.source}]};
const job={id:'j',module_id:'ai-diagram',filename:'lesson.txt',source_hash:'h'};

test('structured diagrams validate limits, reject code fields and render text safely',()=>{
  assert.equal(diagramError(diagram),null);
  const steps=n=>Array.from({length:n},(_,i)=>({title:'Mục '+i,description:'Diễn giải ngắn.'}));
  const axes={x:{label:'Mức ảnh hưởng',from:'Thấp',to:'Cao'},y:{label:'Mức khẩn cấp',from:'Thấp',to:'Cao'}};
  const ok={process:{steps:steps(3)},cycle:{steps:steps(5)},hub:{steps:steps(6)},pillars:{steps:steps(3)},compare:{steps:steps(2)},matrix:{steps:steps(4),axes},spectrum:{steps:steps(4),axes:{x:axes.x,y:null}},timeline:{steps:steps(4)}};
  assert.deepEqual(Object.keys(ok),DIAGRAM_TYPES);
  for(const [type,extra] of Object.entries(ok)){const d={...diagram,type,...extra};assert.equal(diagramError(d),null,type);const html=renderDiagram(d);assert.match(html,new RegExp('<figure class="learning-diagram learning-diagram--'+type));assert.equal((html.match(/class="ld-card/g)||[]).length,d.steps.length,type);assert.equal(html.includes('class="ld-num"'),['process','cycle'].includes(type),type)}
  assert.match(renderDiagram({...diagram,type:'hub'}),/class="ld-core"><span>Chu trình cải thiện/);
  assert.match(renderDiagram({...diagram,type:'matrix',steps:steps(4),axes}),/Mức khẩn cấp: Cao · Mức ảnh hưởng: Thấp/);
  const marked={...structuredClone(diagram),type:'process'};marked.steps[0].icon='users';marked.steps[1].icon='none';marked.steps[0].emphasis=true;marked.steps[1].emphasis=false;
  assert.equal(diagramError(marked),null);const mh=renderDiagram(marked);assert.equal((mh.match(/class="ld-ico"/g)||[]).length,1);assert.equal((mh.match(/is-key/g)||[]).length,1);assert.match(mh,/Trọng tâm/);
  const hand={type:'hub',title:'Nguyên tắc',steps:[{title:'Một'},{title:'Hai'}]};assert.equal(diagramError(hand),null);assert.ok(!renderDiagram(hand).includes('learning-diagram-source'));
  for(const mutate of [d=>d.type='svg',d=>d.caption='x'.repeat(401),d=>d.svg='<svg/>',d=>d.steps=[],d=>d.steps=Array(7).fill(d.steps[0]),d=>d.steps[0].title='x'.repeat(81),d=>d.steps[0].description='x'.repeat(241),d=>d.steps[1].title=d.steps[0].title,d=>d.source={location:'Mục 1'},
    d=>d.steps[0].icon='<img>',d=>d.steps[0].emphasis='yes',d=>d.steps.forEach(s=>s.emphasis=true),d=>d.axes=axes,d=>d.steps[0].html='<b>',d=>{d.type='matrix'},d=>{d.type='matrix';d.steps=steps(4)},d=>{d.type='matrix';d.steps=steps(4);d.axes={x:axes.x,y:null}},d=>{d.type='spectrum';d.steps=steps(4);d.axes=axes},d=>{d.type='compare';d.steps=steps(4)}]){
    const bad=structuredClone(diagram);mutate(bad);assert.ok(diagramError(bad),String(mutate));assert.equal(renderDiagram(bad),'');
  }
  const bad=structuredClone(diagram);bad.title='<img src=x onerror=alert(1)>';bad.steps[0].description='<script>alert(1)</script>';bad.source.location='<svg onload=alert(1)>';
  const html=renderDiagram(bad);assert.ok(!html.includes('<img'));assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<svg onload'));assert.match(html,/&lt;img/);assert.match(html,/&lt;script/);
  const evil={...diagram,type:'matrix',steps:steps(4),axes:{x:{label:'<b>x</b>',from:'a',to:'b'},y:axes.y}};assert.ok(!renderDiagram(evil).includes('<b>x'));
  assert.equal(renderDiagram(null),'');assert.equal(renderDiagram(undefined),'');
});

test('Module 1 uses the shared renderer: no hand-written HTML left in the seed',()=>{
  const m=JSON.parse(readFileSync(new URL('../seed/modules/comm-m1.json',import.meta.url)));
  assert.equal(moduleError(m),null);assert.ok(m.reads.every(r=>!r.concept));
  assert.deepEqual(m.reads.filter(r=>r.diagram).map(r=>r.diagram.type),['cycle','hub','pillars']);
  for(const r of m.reads.filter(r=>r.diagram))assert.match(renderDiagram(r.diagram),/<figure/);
});

test('diagram mapping checks source and preserves native activity IDs, completion and XP inputs',()=>{
  const module=moduleFromDraft(draft,job,source);assert.equal(moduleError(module),null);assert.deepEqual(module.reads[0].diagram,diagram);
  const legacy=structuredClone(draft);delete legacy.reads[0].diagram;
  const without=moduleFromDraft(legacy,job,source);assert.deepEqual(moduleInfo(module),moduleInfo(without));assert.equal(without.reads[0].diagram,undefined);
  legacy.reads[0].diagram=null;assert.equal(moduleError(moduleFromDraft(legacy,job,source)),null);
  const bad=structuredClone(draft);bad.reads[0].diagram.source.quote='Không có trong tài liệu';assert.throws(()=>moduleFromDraft(bad,job,source),/Trích dẫn/);
  const invalid=structuredClone(module);invalid.reads[0].diagram.steps=[];assert.match(moduleError(invalid),/Sơ đồ/);
  assert.deepEqual(DRAFT_SCHEMA.properties.reads.items.properties.diagram.anyOf[0].properties.type.enum,DIAGRAM_TYPES);
  const noSource=structuredClone(draft);delete noSource.reads[0].diagram.source;assert.throws(()=>moduleFromDraft(noSource,job,source),/Văn bản/);
  const strict=structuredClone(draft);strict.reads[0].diagram={...strict.reads[0].diagram,type:'spectrum',axes:{x:{label:' Mức độ ',from:'Thấp',to:'Cao'},y:null},steps:strict.reads[0].diagram.steps.map((s,i)=>({...s,icon:i?'none':'target',emphasis:i===2}))};
  const sd=moduleFromDraft(strict,job,source).reads[0].diagram;assert.deepEqual(sd.axes,{x:{label:'Mức độ',from:'Thấp',to:'Cao'}});assert.deepEqual(sd.steps.map(s=>[s.icon,s.emphasis]),[['target',undefined],[undefined,undefined],[undefined,true]]);
  assert.match(generationPrompt(job),/matrix đúng 4/);assert.match(generationPrompt(job),/chỉ tạo cycle khi nguồn/);
});


test('Module 1 standard is included for both providers, with safe reframes and explanatory captions',()=>{
  const prompt=generationPrompt(job);assert.match(prompt,/Module 1/);assert.match(prompt,/tình huống → ý chính → đổi góc nhìn/);assert.match(prompt,/không lấy kiến thức/);assert.match(prompt,/khái niệm chưa được giải thích/);
  const input=structuredClone(draft);input.reads[0].diagram.caption='Các lần thử và điều chỉnh giúp lần chuẩn bị sau phù hợp hơn.';
  input.reads[0].reframe={from:'<img src=x onerror=alert(1)>',to:'Thử nhỏ, đánh giá và điều chỉnh.',source:diagram.source};
  const mapped=moduleFromDraft(input,job,source);assert.match(mapped.reads[0].reframe.from,/^&lt;img/);assert.equal(mapped.reads[0].diagram.caption,input.reads[0].diagram.caption);assert.match(renderDiagram(mapped.reads[0].diagram),/learning-diagram-caption/);assert.deepEqual(moduleInfo(mapped),moduleInfo(moduleFromDraft(draft,job,source)));
  input.reads[0].reframe.source={location:'Mục 2',quote:'Không có trong nguồn'};assert.throws(()=>moduleFromDraft(input,job,source),/Trích dẫn/);
  input.reads[0].reframe={from:'',to:'Thay đổi',source:diagram.source};assert.throws(()=>moduleFromDraft(input,job,source),/Văn bản/);
  input.reads[0].reframe=null;assert.equal(moduleFromDraft(input,job,source).reads[0].reframe,undefined);
  assert.ok(DRAFT_SCHEMA.properties.reads.items.properties.reframe);assert.ok(DRAFT_SCHEMA.properties.reads.items.properties.diagram.anyOf[0].properties.caption);
});

test('reading blocks: typed data only, escaped output, cited in AI drafts',()=>{
  const src={location:'Mục 1',quote:source};
  const all=[{type:'keypoint',title:'Điều chỉnh nhỏ',text:'Mỗi lần thử chỉ đổi một điều.'},{type:'stat',value:'70%',text:'hoạt động là mốc hoàn thành.'},{type:'checklist',title:'Trước khi thử',items:['Chọn một tình huống','Ghi lại kết quả']},
    {type:'dialogue',title:'Hỏi lại khi chưa rõ',lines:[{speaker:'Quản lý',text:'Em xem lại phần này nhé.'},{speaker:'Bạn',text:'Anh muốn em ưu tiên điểm nào trước?'}]},{type:'beforeafter',title:'Đổi cách phản hồi',rows:[{before:'Giải thích ngay',after:'Hỏi để hiểu'},{before:'Nhận hết việc',after:'Chọn một việc'}]}];
  assert.deepEqual(all.map(b=>b.type),BLOCK_TYPES);
  for(const b of all){assert.equal(blocksError([b]),null,b.type);assert.match(renderBlocks([b]),new RegExp('class="lb lb-'+b.type))}
  assert.equal(blocksError(undefined),null);assert.equal(renderBlocks(null),'');assert.equal(renderBlocks([]),'');
  assert.match(renderBlocks([all[3]]),/data-who="1"/);assert.equal((renderBlocks([all[4]]).match(/<tr>/g)||[]).length,3);
  for(const bad of [all,[{...all[0],html:'<b>'}],[{type:'svg'}],[{...all[1],value:'x'.repeat(17)}],[{...all[2],items:['một']}],[{...all[3],lines:[1,2,3,4].map(i=>({speaker:'N'+i,text:'x'}))}],[{...all[4],rows:[{before:'a',after:''},{before:'b',after:'c'}]}],[{...all[0],source:{location:'x'}}]]){assert.ok(blocksError(bad));assert.equal(renderBlocks(bad),'')}
  const html=renderBlocks([{type:'keypoint',title:'<img src=x onerror=alert(1)>',text:'<script>x</script>'}]);assert.ok(!html.includes('<img'));assert.ok(!html.includes('<script>'));
  const withBlocks=structuredClone(draft);withBlocks.reads[0].blocks=all.slice(0,3).map(b=>({...b,source:src}));
  const mapped=moduleFromDraft(withBlocks,job,source);assert.equal(mapped.reads[0].blocks.length,3);assert.equal(moduleError(mapped),null);assert.deepEqual(moduleInfo(mapped),moduleInfo(moduleFromDraft(draft,job,source)));
  const noSrc=structuredClone(withBlocks);delete noSrc.reads[0].blocks[0].source;assert.throws(()=>moduleFromDraft(noSrc,job,source),/nguồn/);
  const fake=structuredClone(withBlocks);fake.reads[0].blocks[1].source={location:'Mục 9',quote:'Không có trong nguồn'};assert.throws(()=>moduleFromDraft(fake,job,source),/Trích dẫn/);
  const empty=structuredClone(draft);empty.reads[0].blocks=[];assert.equal(moduleFromDraft(empty,job,source).reads[0].blocks,undefined);
  const broken=structuredClone(mapped);broken.reads[0].blocks=[{type:'stat'}];assert.match(moduleError(broken),/stat/);
  const anyOf=DRAFT_SCHEMA.properties.reads.items.properties.blocks.items.anyOf;assert.deepEqual(anyOf.map(o=>o.properties.type.const),BLOCK_TYPES);assert.match(generationPrompt(job),/KHỐI TRÌNH BÀY/);assert.match(generationPrompt(job),/Khối trình bày trong bài đọc/);
});
