#!/usr/bin/env node
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir,readFile,writeFile,copyFile,chmod,appendFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { validateConnection,checkCli } from './mac-connection.mjs';
const exec=promisify(execFile),argv=process.argv;
if(Number(process.versions.node.split('.')[0])<24)throw new Error('Cần Node.js 24 trở lên');
if(process.platform!=='darwin')throw new Error('Trình cài đặt này dành cho macOS');
const option=name=>{const i=argv.indexOf(name);return i>=0?argv[i+1]:undefined};
let input;
if(option('--from-config'))input=JSON.parse(await readFile(option('--from-config'),'utf8'));
else{let token=process.env.HUB_WORKER_TOKEN;if(argv.includes('--token-stdin')){token='';for await(const b of process.stdin)token+=b;token=token.trim()}
  const provider=option('--provider')||process.env.HUB_WORKER_PROVIDER||'codex';
  if(!['codex','antigravity'].includes(provider))throw new Error('Provider không hợp lệ (chọn codex hoặc antigravity)');
  let bin=provider==='antigravity'?process.env.AGY_BIN:process.env.CODEX_BIN;
  if(!bin){const cmd=provider==='antigravity'?'agy':'codex';bin=await exec('/usr/bin/which',[cmd]).then(r=>r.stdout.trim(),()=>provider==='antigravity'?path.join(homedir(),'.local','bin','agy'):cmd);}
  input={url:option('--site')||process.env.HUB_URL,token,provider,bin,codexBin:bin};}
const c=validateConnection({...input,model:(input.provider==='antigravity'?process.env.AGY_MODULE_MODEL:process.env.CODEX_MODULE_MODEL)||input.model||''});
if(!path.isAbsolute(c.bin))c.bin=(await exec('/usr/bin/which',[c.bin])).stdout.trim();
c.codexBin=c.bin;
const health=await checkCli(c.bin,c.provider);
if(health.cliStatus!=='ready')throw new Error(health.error);
const folder=path.join(homedir(),'Library','Application Support','F.Learning Knowledge Hub');
const isAgy=c.provider==='antigravity';
const agents=path.join(homedir(),'Library','LaunchAgents'),label=isAgy?'com.flearning.knowledgehub.antigravity':'com.flearning.knowledgehub.codex';
await mkdir(folder,{recursive:true,mode:0o700});await chmod(folder,0o700);await mkdir(agents,{recursive:true});
const source=path.dirname(fileURLToPath(import.meta.url));
const config=path.join(folder,isAgy?'connection-antigravity.json':'connection.json');
const domain='gui/'+process.getuid();
const installed=await exec('/bin/launchctl',['print',domain+'/'+label]).then(()=>true,()=>false);
if(installed){
  const old=validateConnection(JSON.parse(await readFile(config,'utf8')));
  const r=await fetch(old.url+'/api/ai-worker/connection',{headers:{Authorization:'Bearer '+old.token},redirect:'error',signal:AbortSignal.timeout(10000)});
  if(r.ok){if((await r.json()).busy)throw new Error('Mac đang dựng bài. Hãy chờ hoàn tất trước khi cài lại.');}
  else if(r.status!==401)throw new Error('Chưa xác minh được Mac đang rảnh. Giữ nguyên kết nối hiện có.');
}
for(const file of ['codex-module-worker.mjs','mac-connection.mjs'])await copyFile(path.join(source,file),path.join(folder,file));
await writeFile(config,JSON.stringify(c,null,2),{mode:0o600});await chmod(config,0o600);
const stdout=path.join(folder,isAgy?'worker-antigravity.log':'worker.log'),stderr=path.join(folder,isAgy?'worker-antigravity-error.log':'worker-error.log');
for(const file of [stdout,stderr]){await appendFile(file,'',{mode:0o600});await chmod(file,0o600)}
const xml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const environment={HOME:homedir(),PATH:[path.dirname(c.bin),'/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin'].join(':'),...(process.env.CODEX_HOME?{CODEX_HOME:process.env.CODEX_HOME}:{})};
const plist=`<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>Label</key><string>${label}</string><key>ProgramArguments</key><array>${[process.execPath,path.join(folder,'mac-connection.mjs'),'--config',config,'--managed'].map(a=>'<string>'+xml(a)+'</string>').join('')}</array><key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>5</integer><key>ExitTimeOut</key><integer>30</integer><key>WorkingDirectory</key><string>${xml(folder)}</string><key>EnvironmentVariables</key><dict>${Object.entries(environment).map(([k,v])=>'<key>'+xml(k)+'</key><string>'+xml(v)+'</string>').join('')}</dict><key>StandardOutPath</key><string>${xml(stdout)}</string><key>StandardErrorPath</key><string>${xml(stderr)}</string></dict></plist>`;
const plistPath=path.join(agents,label+'.plist');await writeFile(plistPath,plist,{mode:0o600});await chmod(plistPath,0o600);
await exec('/bin/launchctl',['bootout',domain+'/'+label]).catch(()=>{});
await exec('/bin/launchctl',['bootstrap',domain,plistPath]);
await exec('/bin/launchctl',['kickstart',domain+'/'+label]);
console.log(`Đã cài bộ kết nối Mac tự chạy khi đăng nhập. ${isAgy?'Antigravity':'Codex'} CLI ${health.cliVersion} đã đăng nhập.`);
console.log('Mã Hub chỉ được lưu trong file cấu hình riêng của người dùng, quyền 600.');
console.log('Site: '+c.url);
