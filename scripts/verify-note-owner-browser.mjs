// IEUM INVEST — 박정호 / AI 보조 이음. Offline Chromium, new auth acceptance only.
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {buildOwnerNotePreview} from '../research/note-owner-preview-build.mjs';
import {createResearchOwnerNoteBoundary} from '../research/note-owner-access-boundary.mjs';
const token=randomBytes(32).toString('hex'),bad=randomBytes(32).toString('hex');
const env={PORTFOLIO_SYNC_TOKEN:token,IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true'};
const boundary=createResearchOwnerNoteBoundary({syntheticOnly:true,env});
const origin='https://pdk7101.github.io',endpoint='https://note-research.invalid/owner/notes-research';
const fixture={id:'auth-note',category:'memo',title:'synthetic owner record',body:'synthetic private body',createdAt:'2026-12-30T00:00:00.000Z'};
const localRequest=(auth,body)=>new Request(endpoint,{method:'POST',headers:{Origin:origin,Authorization:auth,'Content-Type':'application/json'},body});
const seeded=await boundary.handle(localRequest('Bearer '+token,JSON.stringify({action:'save',args:{note:fixture,expectedRevision:0}})));
assert.equal((await seeded.json()).status,'LOCAL_NOTE_SAVED');
const preview=buildOwnerNotePreview(await readFile(new URL('../research/note-ui-preview.html',import.meta.url),'utf8'));
assert.ok(!preview.includes('openLocalNoteDB')&&!preview.includes('demo1')&&!preview.includes('mountBackupPanel'),'no local/demo/backup data fallback');
const staticFiles=['portfolio-sync.js','research/note-owner-browser-session.mjs','research/invest-note.mjs','research/note-trash-ui-client.mjs','research/note-trash-ui-adapter.mjs'];
const files=new Map(await Promise.all(staticFiles.map(async name=>['/'+name,await readFile(new URL('../'+name,import.meta.url),'utf8')])));
const harness=String.raw`<!doctype html><meta charset="utf-8"><title>Owner browser acceptance</title><iframe id="app" style="width:390px;height:844px;border:0"></iframe><script>
(async()=>{
 const frame=document.getElementById('app'),config='isa-portfolio-sync-config-v1',base='isa-portfolio-sync-base-v1',stop='isa-portfolio-sync-disconnected-v1',sc='isa-portfolio-sync-session-v1',sb='isa-portfolio-sync-session-base-v1';
 const good=`+JSON.stringify(token)+String.raw`,wrong=`+JSON.stringify(bad)+String.raw`,url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync';
 const wait=async(fn,label)=>{for(let i=0;i<200;i++){try{if(await fn())return}catch{}await new Promise(r=>setTimeout(r,30))}throw Error(label)};
 const check=(ok,label)=>{if(!ok)throw Error(label)};
 const doc=()=>frame.contentDocument,$=id=>doc().getElementById(id);
 const pending=async()=>await (await fetch('/__pending')).text()==='1';
 const remoteCount=async()=>Number(await (await fetch('/__count')).text());
 const load=async()=>{const loaded=new Promise(r=>frame.addEventListener('load',r,{once:true}));frame.src='/research/note-owner-preview.html';await loaded;await wait(()=>$('owner-lock'),'owner page loaded')};
 const locked=async()=>{await wait(()=>$('owner-lock').textContent.includes('잠금'),'locked');check($('owner-private').hidden&&$('owner-private').inert,'gated DOM');check(!$('list').children.length&&!$('body').textContent&&!$('draftTitle').value&&!$('draftBody').value,'private contents cleared')};
 const opened=async()=>{await wait(()=>$('owner-lock').textContent.includes('인증 확인 ·')&&!$('owner-private').hidden&&$('list').children.length===1,'owner opened');check(!$('owner-private').inert,'owner editor available')};
 const setup=(secret,storage=localStorage)=>{storage.clear();storage.setItem(storage===localStorage?config:sc,JSON.stringify({url,token:secret}));storage.setItem(storage===localStorage?base:sb,JSON.stringify({url,revision:1}))};
 localStorage.clear();sessionStorage.clear();const initial=await remoteCount();
 await load();await locked();check(await remoteCount()===initial,'missing authorization made request');
 setup(good);localStorage.removeItem(base);await load();await locked();check(await remoteCount()===initial,'unconfirmed connection made request');
 setup(wrong);await load();await locked();check(await remoteCount()===initial+1,'wrong credential server denial');
 setup(good);await load();await opened();$('list').querySelector('button').click();await wait(()=>$('body').textContent==='synthetic private body','authorized detail');
 $('edit').click();check($('draftBody').value==='synthetic private body','draft is present');
 localStorage.setItem(stop,'1');await locked();
 check(localStorage.length===3&&sessionStorage.length===0,'no new credential storage');
 setup(good);await load();await opened();await fetch('/__delay',{method:'POST'});
 $('list').querySelector('button').click();await wait(pending,'delayed detail reached server');
 localStorage.setItem(stop,'1');await locked();await new Promise(r=>setTimeout(r,1800));
 check(!$('body').textContent&&$('owner-private').hidden&&!$('list').children.length,'late response revealed content');
 // A session-only existing credential must work without copying it to localStorage.
 localStorage.clear();setup(good,sessionStorage);await load();await opened();
 check(localStorage.length===0&&sessionStorage.length===2,'session credential not copied');
 localStorage.setItem(config,JSON.stringify({url,token:good}));await locked();
 check(sessionStorage.length===2&&localStorage.length===1,'conflict left original credentials untouched');
 await fetch('/__report',{method:'POST',body:'PASS: missing/unconfirmed owner, wrong credential, authenticated screen, disconnect clears draft/detail, late response suppressed, session-only reuse and conflict lock'});
})().catch(e=>fetch('/__report',{method:'POST',body:'FAIL: '+e.message}));
</script>`;
let report,delay=false,delayed=false,count=0,networkCalls=0;
const realFetch=globalThis.fetch;globalThis.fetch=()=>{networkCalls++;throw Error('live network blocked')};
const server=createServer(async(req,res)=>{
 try{
  const name=new URL(req.url,'http://127.0.0.1').pathname;
  if(name==='/__report'&&req.method==='POST'){let body='';for await(const c of req){body+=c;if(body.length>2048){res.writeHead(413).end();return}}res.end('ok');report?.(body);return}
  if(name==='/__delay'&&req.method==='POST'){delay=true;res.end('ok');return}
  if(name==='/__pending'){res.end(delayed?'1':'0');return}
  if(name==='/__count'){res.end(String(count));return}
  if(name==='/__owner-request'&&req.method==='POST'){
   if(req.socket.remoteAddress!=='127.0.0.1'||req.headers.origin!=='http://127.0.0.1:'+server.address().port){res.writeHead(403).end();return}
   let body='';for await(const c of req){body+=c;if(body.length>262144){res.writeHead(413).end();return}}
   assert.ok(!body.includes(token)&&!body.includes(bad),'credential appeared in request body');
   count++;const action=JSON.parse(body).action;
   const result=await boundary.handle(localRequest(req.headers.authorization||'',body));
   if(action==='detail'&&delay){delay=false;delayed=true;await new Promise(r=>setTimeout(r,1400));delayed=false}
   res.writeHead(result.status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(await result.text());return;
  }
  if(req.method!=='GET'){res.writeHead(405).end();return}
  const csp="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-src 'self'; form-action 'none'; base-uri 'none'";
  const data=name==='/__harness'?harness:name==='/research/note-owner-preview.html'?preview:files.get(name);
  if(!data){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':name.endsWith('.js')||name.endsWith('.mjs')?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Content-Security-Policy':csp,'Cache-Control':'no-store'});res.end(data)
 }catch{if(!res.headersSent)res.writeHead(500);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const profile=await mkdtemp(path.join(tmpdir(),'ieum-note-owner-browser-'));
try{
 const result=await new Promise((resolve,reject)=>{
  const proc=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync','--no-first-run','--no-default-browser-check','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+profile,'--window-size=1000,1000','http://127.0.0.1:'+server.address().port+'/__harness'],{stdio:['ignore','ignore','ignore']});
  let result=null,shutdown;
  report=body=>{if(result!==null)return;result=body;clearTimeout(timer);proc.kill('SIGTERM');shutdown=setTimeout(()=>proc.kill('SIGKILL'),5000)};
  const timer=setTimeout(()=>{proc.kill('SIGKILL');reject(Error('browser timeout'))},65000);
  proc.once('error',e=>{clearTimeout(timer);reject(e)});
  proc.once('close',code=>{clearTimeout(timer);clearTimeout(shutdown);if(result===null)reject(Error('browser exit '+code));else resolve(result)});
 });
 assert.ok(result.startsWith('PASS:'),result);assert.equal(networkCalls,0);console.log(result);console.log('PASS: no live network calls and no credential in request body');
}finally{globalThis.fetch=realFetch;await new Promise(r=>server.close(r));boundary.close();await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:150})}
