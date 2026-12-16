#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { runOnce } from './codex-module-worker.mjs';
const exec = promisify(execFile);
export function validateConnection(c) {
  const u = new URL(c.url);
  if(u.username||u.password||u.pathname!=='/'||u.search||u.hash||(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname))))throw new Error('Site cần là HTTPS origin');
  if(!/^[a-f0-9]{64}$/.test(c.token||''))throw new Error('Mã kết nối không hợp lệ');
  const provider=c.provider||'codex';
  if(!['codex','antigravity'].includes(provider))throw new Error('Dịch vụ CLI không hợp lệ');
  if(c.model&&!/^[a-z0-9][a-z0-9._:-]{0,99}$/.test(c.model))throw new Error('Model mặc định không hợp lệ');
  const bin=c.bin||c.codexBin||(provider==='antigravity'?'agy':'codex');
  return {...c,provider,url:u.origin,bin,codexBin:bin};
}
export async function checkCli(bin, provider = 'codex') {
  let cliVersion='';
  const name=provider==='antigravity'?'Antigravity':'Codex';
  const env=Object.fromEntries(['PATH','HOME','USER','LOGNAME','TMPDIR','LANG','LC_ALL','CODEX_HOME','HTTPS_PROXY','HTTP_PROXY','NO_PROXY'].filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]));
  try { const r=await exec(bin,['--version'],{timeout:10000,maxBuffer:4096,killSignal:'SIGKILL',env});cliVersion=/\d+\.\d+\.\d+[^\s]*/.exec(r.stdout)?.[0]||'unknown'; }
  catch(e){return{cliStatus:e.code==='ENOENT'?'missing':'error',cliVersion,error:`Không chạy được ${name} CLI trên Mac`}}
  const statusArgs=provider==='antigravity'?['login','--status']:['login','status'];
  const loginHint=provider==='antigravity'?'agy login':'codex login';
  try { await exec(bin,statusArgs,{timeout:10000,maxBuffer:4096,killSignal:'SIGKILL',env});return{cliStatus:'ready',cliVersion,error:''}; }
  catch {return{cliStatus:'signed_out',cliVersion,error:`${name} trên Mac chưa đăng nhập. Chạy ${loginHint} trên Mac rồi bấm Làm mới.`}}
}
const pause = (ms,signal) => new Promise(resolve=>{
  if(signal?.aborted)return resolve();
  const done=()=>{clearTimeout(timer);signal?.removeEventListener('abort',done);resolve()};
  const timer=setTimeout(done,ms);signal?.addEventListener('abort',done,{once:true});
});
export async function runConnection(config,{signal,pollMs=5000}={}) {
  const c=validateConnection(config);let working=false,restart=false,ticking=false,health,lastChecked=0,lastError='',lastWorkError='';
  const request=async(method,body)=>{
    const r=await fetch(c.url+'/api/ai-worker/connection',{method,redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+c.token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    if(r.status===404)return null; // Server before the controls feature: keep the existing job protocol.
    if(!r.ok)throw new Error('Kết nối Hub: HTTP '+r.status);return r.json();
  };
  const tick=async()=>{
    if(ticking||restart||signal?.aborted)return;ticking=true;
    try {
      const state=await request('GET');if(!state)return;
      const cmd=state.command;
      if(cmd&&(!['refresh','reconnect'].includes(cmd.type)||!cmd.id))throw new Error('Lệnh điều khiển không hợp lệ');
      if(cmd?.type==='reconnect'&&(working||state.busy))return;
      if(cmd||!health||Date.now()-lastChecked>60000){health=await checkCli(c.bin,c.provider);lastChecked=Date.now();}
      if(cmd?.type==='reconnect'&&working)return;
      await request('POST',{...health,checkedAt:lastChecked,commandId:cmd?.id});
      if(cmd?.type==='reconnect'){restart=true;console.log('Đã xác nhận kết nối lại; khởi động lại bộ kết nối.');}
      lastError='';
    }catch(e){if(!signal?.aborted&&e.message!==lastError){console.error(e.message);lastError=e.message}}
    finally{ticking=false}
  };
  await tick();
  const timer=setInterval(tick,pollMs);
  try{
    while(!signal?.aborted&&!restart){
      let worked=false;
      try{
        // login status is local-only; it never sends cached credentials to the Hub.
        if(!health){health=await checkCli(c.bin,c.provider);lastChecked=Date.now()}
        if(health.cliStatus==='ready')worked=await runOnce({url:c.url,token:c.token,provider:c.provider,bin:c.bin,defaultModel:c.model||(c.provider==='antigravity'?process.env.AGY_MODULE_MODEL:process.env.CODEX_MODULE_MODEL),signal,onClaim:()=>{working=true}});
      }catch(e){if(!signal?.aborted&&e.message!==lastWorkError){console.error('Không nhận/hoàn tất việc từ Hub. Kiểm tra trạng thái trên site.');lastWorkError=e.message}}
      finally{working=false}
      if(!restart)await pause(worked?500:pollMs,signal);
    }
    while(ticking)await pause(20);
    return {restart};
  }finally{clearInterval(timer)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const file=process.argv[process.argv.indexOf('--config')+1];
  if(!process.argv.includes('--config')||!file)throw new Error('Thiếu --config');
  const controller=new AbortController();for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>controller.abort());
  do {
    try{
      const result=await runConnection(JSON.parse(await readFile(file,'utf8')),{signal:controller.signal});
      if(result.restart&&process.argv.includes('--managed'))break; // launchd KeepAlive starts a fresh process.
    }catch{console.error('Không đọc được cấu hình kết nối Mac.');await pause(15000,controller.signal)}
  }while(!controller.signal.aborted);
}
