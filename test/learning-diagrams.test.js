import {test} from 'node:test';
import assert from 'node:assert/strict';
import {diagramError,renderDiagram} from '../public/learning-diagrams.js';
import {moduleError,moduleInfo} from '../lib.js';
import {moduleFromDraft,DRAFT_SCHEMA,generationPrompt} from '../ai-module-content.js';
const source='Chuẩn bị, thử nghiệm, kiểm tra, điều chỉnh rồi lặp lại.';
const diagram={type:'cycle',title:'Chu trình cải thiện',steps:[{title:'Chuẩn bị',description:'Chọn cách thực hiện.'},{title:'Thử nghiệm',description:'Thử với một tình huống.'},{title:'Kiểm tra',description:'Đánh giá và điều chỉnh.'}],source:{location:'Mục 1',quote:source}};
const draft={title:'Cải thiện',course:'Kỹ năng',summary:'Thực hiện và điều chỉnh.',tags:['Cải thiện'],reads:[{title:'Chu trình',scenario:source,insights:['Thử và điều chỉnh.'],takeaway:'Lặp lại.',source:diagram.source,diagram}],practice:[{type:'reflect',label:'Áp dụng',title:'Áp dụng',prompt:'Bạn áp dụng thế nào?',explanation:'Điều chỉnh sau mỗi lần thử.',source:diagram.source}]};
const job={id:'j',module_id:'ai-diagram',filename:'lesson.txt',source_hash:'h'};

test('structured diagrams validate limits, reject code fields and render text safely',()=>{
  assert.equal(diagramError(diagram),null);
  for(const type of ['process','cycle','hub','pillars']){const html=renderDiagram({...diagram,type});assert.match(html,/<figure/);assert.equal(html.includes('<ol '),['process','cycle'].includes(type));assert.equal(html.includes('learning-diagram-number'),['process','cycle'].includes(type));assert.equal(html.includes('learning-diagram-arrow'),['process','cycle'].includes(type));assert.equal((html.match(/class="learning-diagram-step"/g)||[]).length,3);assert.equal(html.includes('Lặp lại từ bước 3 về bước 1'),type==='cycle')}
  const six=structuredClone(diagram);six.steps=Array.from({length:6},(_,i)=>({title:'Bước '+i,description:'Diễn giải ngắn.'}));assert.equal(diagramError(six),null);assert.equal((renderDiagram(six).match(/class="learning-diagram-step"/g)||[]).length,6);
  for(const mutate of [d=>d.type='svg',d=>d.caption='x'.repeat(401),d=>d.svg='<svg/>',d=>d.steps=[],d=>d.steps=Array(7).fill(d.steps[0]),d=>d.steps[0].title='x'.repeat(81),d=>d.steps[0].description='',d=>d.steps[1].title=d.steps[0].title,d=>delete d.source]){
    const bad=structuredClone(diagram);mutate(bad);assert.ok(diagramError(bad));assert.equal(renderDiagram(bad),'');
  }
  const bad=structuredClone(diagram);bad.title='<img src=x onerror=alert(1)>';bad.steps[0].description='<script>alert(1)</script>';bad.source.location='<svg onload=alert(1)>';
  const html=renderDiagram(bad);assert.ok(!html.includes('<img'));assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<svg onload'));assert.match(html,/&lt;img/);assert.match(html,/&lt;script/);
  assert.equal(renderDiagram(null),'');assert.equal(renderDiagram(undefined),'');
});

test('diagram mapping checks source and preserves native activity IDs, completion and XP inputs',()=>{
  const module=moduleFromDraft(draft,job,source);assert.equal(moduleError(module),null);assert.deepEqual(module.reads[0].diagram,diagram);
  const legacy=structuredClone(draft);delete legacy.reads[0].diagram;
  const without=moduleFromDraft(legacy,job,source);assert.deepEqual(moduleInfo(module),moduleInfo(without));assert.equal(without.reads[0].diagram,undefined);
  legacy.reads[0].diagram=null;assert.equal(moduleError(moduleFromDraft(legacy,job,source)),null);
  const bad=structuredClone(draft);bad.reads[0].diagram.source.quote='Không có trong tài liệu';assert.throws(()=>moduleFromDraft(bad,job,source),/Trích dẫn/);
  const invalid=structuredClone(module);invalid.reads[0].diagram.steps=[];assert.match(moduleError(invalid),/Sơ đồ/);
  assert.deepEqual(DRAFT_SCHEMA.properties.reads.items.properties.diagram.anyOf[0].properties.type.enum,['process','cycle','hub','pillars']);assert.match(generationPrompt(job),/chỉ tạo cycle khi nguồn/);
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
