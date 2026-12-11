import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
function chat(){
 const html=fs.readFileSync(new URL('../public/hub.html',import.meta.url),'utf8'),requests=[];
 const c=vm.createContext({AbortController,AbortSignal,setTimeout,clearTimeout,ui:{chat:[]},me:{done:{}},pendingChat:{current:null},route:'chat',AI_ON:true,STARTERS:[],norm:s=>s,byId:{},setTyping(v){c.typing=v},setUi(fn){c.ui=fn(c.ui)},go(){throw Error('Must not navigate on same-route send')},flash(){},applyMe(){},recommend:()=>({say:'Local result',recs:[]}),API:{post(p,b,options){return new Promise((resolve,reject)=>requests.push({p,b,options,resolve,reject}))}}});
 vm.runInContext(html.slice(html.indexOf(' const reply=r=>'),html.indexOf('\n const rankList='))+'\nglobalThis.chat={send,newChat};',c);
 return {c,requests,send:s=>c.chat.send(s),reset:()=>c.chat.newChat()};
}
const flush=()=>new Promise(r=>setImmediate(r));
test('Pip serializes sends, keeps draft when rejected and bounds runtime history',async()=>{
 const x=chat();x.c.ui.chat=Array.from({length:40},(_,i)=>({from:i%2?'pip':'me',text:String(i)}));
 assert.equal(x.send('  a question  '),true);assert.equal(x.send('duplicate'),false);assert.equal(x.requests.length,1);assert.equal(x.requests[0].b.text,'a question');assert.equal(x.requests[0].b.history.length,6);assert.equal(x.c.ui.chat.length,40);
 x.requests[0].resolve({say:'Latest answer',recs:[]});await flush();assert.equal(x.c.typing,false);assert.equal(x.c.ui.chat.length,40);assert.equal(x.c.ui.chat.at(-1).text,'Latest answer');assert.equal(x.send('   '),false);assert.equal(x.send('x'.repeat(301)),false);
});
test('new conversation aborts pending request and ignores its late reply',async()=>{
 const x=chat();x.send('old question');const old=x.requests[0];x.reset();assert.equal(old.options.signal.aborted,true);assert.equal(x.c.ui.chat.length,0);assert.equal(x.c.typing,false);
 x.send('new question');old.resolve({say:'Stale reply',recs:[]});await flush();assert.equal(x.c.typing,true);assert.equal(x.c.ui.chat.length,1);x.requests[1].resolve({say:'New reply',recs:[]});await flush();assert.equal(x.c.ui.chat.at(-1).text,'New reply');
});
test('rate limits remain errors; transport failure is labeled as keyword fallback',async()=>{
 const x=chat();x.send('first');x.requests[0].reject(Object.assign(Error('Try later'),{status:429}));await flush();assert.equal(x.c.ui.chat.at(-1).text,'Try later');assert.equal(x.c.typing,false);
 x.send('second');x.requests[1].reject(Error('network'));await flush();assert.match(x.c.ui.chat.at(-1).text,/gợi ý theo từ khóa/);assert.equal(x.c.typing,false);
});

test('reset also cancels a delayed local reply',async()=>{const x=chat();x.c.AI_ON=false;x.send('local question');x.reset();await flush();assert.equal(x.c.ui.chat.length,0);assert.equal(x.requests.length,0);assert.equal(x.c.typing,false)});
