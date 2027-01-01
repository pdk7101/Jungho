// IEUM INVEST — 박정호 / AI 보조 이음. New offline D1-emulated cross-profile browser integration only.
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm,readdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import {spawn,fork} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildOwnerNotePreview} from '../research/note-owner-preview-build.mjs';
import {schema,createD1NoteStorage} from '../research/note-cloud/d1-storage.mjs';
import {createNoteCrypto} from '../research/note-cloud/crypto.mjs';
import {createCloudNoteController} from '../research/note-cloud/controller.mjs';
import {createCloudOwnerBoundary} from '../research/note-cloud/owner-boundary.mjs';
import portfolioWorker from '../private-portfolio-sync-worker.js';
function binding(db){return {prepare(sql){return {bind(...args){return {sql,args:args.map(a=>a instanceof ArrayBuffer?new Uint8Array(a):a)}}}},async batch(stmts){db.exec('BEGIN IMMEDIATE');try{const out=stmts.map(({sql,args})=>{const p=db.prepare(sql);return {success:true,results:/^SELECT/.test(sql)?p.all(...args):(p.run(...args),[])}});db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}}}

const flags={syntheticOnly:true};
const title='Synthetic cloud browser journal',body='Synthetic private browser record';
const csp="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-src 'self'; form-action 'none'; base-uri 'none'";
function harness(phase,token){
 return '<!doctype html><meta charset="utf-8"><title>Cloud note research</title><iframe id="app" style="width:390px;height:844px;border:0"></iframe><script>'+
 'const phase='+JSON.stringify(phase)+',title='+JSON.stringify(title)+',body='+JSON.stringify(body)+',token='+JSON.stringify(token)+
 String.raw`; (async()=>{
 const check=(ok,label)=>{if(!ok)throw Error(label)};
 const wait=async(fn,label)=>{for(let i=0;i<250;i++){try{if(await fn())return}catch{}await new Promise(r=>setTimeout(r,40))}throw Error(label)};
 const frame=document.getElementById('app'),$=id=>frame.contentDocument.getElementById(id);
 const config='isa-portfolio-sync-config-v1',base='isa-portfolio-sync-base-v1',url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync';
 // Each profile represents a device with its own already-established synthetic connection.
 check(localStorage.length===0&&sessionStorage.length===0,'fresh-profile');
 localStorage.setItem(config,JSON.stringify({url,token}));localStorage.setItem(base,JSON.stringify({url,revision:1}));
 const done=new Promise(r=>frame.addEventListener('load',r,{once:true}));frame.src='/research/note-owner-preview.html';await done;
 if(phase==='blocked'){
  await wait(()=>$('owner-lock').textContent.includes('잠금'),'wrong-key-lock');
  check($('owner-private').hidden&&$('owner-private').inert&&!$('list').children.length&&!$('body').textContent&&!$('draftTitle').value&&!$('draftBody').value,'no-plaintext-fallback');
 }else{
  await wait(()=>$('owner-lock').textContent.includes('인증 확인 ·')&&!$('owner-private').hidden,'authenticated');
  if(phase==='write'){
   await wait(()=>$('status').textContent==='0개 노트','empty-initial-vault');
   $('draftTitle').value=title;$('draftCategory').value='자유 메모';$('draftCategory').dispatchEvent(new Event('change'));$('draftBody').value=body;$('save').click();
   await wait(()=>$('list').children.length===1&&$('draftStatus').textContent.includes('저장 완료'),'saved-in-ui');
  }else await wait(()=>$('list').children.length===1,'automatically-restored-list');
  check($('list').children[0].textContent.includes(title),'restored-title');
  $('list').children[0].click();await wait(()=>$('body').textContent===body,'restored-detail');
  check($('title').textContent===title&&$('meta').textContent.includes('수정 1'),'same-record-revision');
 }
 check(localStorage.length===2&&sessionStorage.length===0,'no-local-note-or-new-credential');
 if(indexedDB.databases)check((await indexedDB.databases()).length===0,'no-indexeddb-fallback');
 await fetch('/__report',{method:'POST',body:'PASS'});
})().catch(e=>fetch('/__report',{method:'POST',body:'FAIL:'+e.message}));</script>`;
}
async function serve(cfg){
 let relay,network=0;globalThis.fetch=()=>{network++;throw Error('NETWORK_FORBIDDEN')};
 const key=Buffer.from(cfg.key,'hex');cfg.key=null;const db=new DatabaseSync(cfg.dbPath);
 const env={PORTFOLIO_SYNC_TOKEN:cfg.token,IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_CLOUD_RESEARCH_ENABLED:'true',
  get DB(){throw Error('PORTFOLIO_DB_FORBIDDEN')},get US_SERVICE(){throw Error('PROVIDER_FORBIDDEN')},get KRX_SERVICE(){throw Error('PROVIDER_FORBIDDEN')}};
 const preview=buildOwnerNotePreview(await readFile(new URL('../research/note-ui-preview.html',import.meta.url),'utf8'));
 assert.ok(!preview.includes('openLocalNoteDB')&&!preview.includes('demo1')&&!preview.includes('mountBackupPanel'));
 const staticFiles=['portfolio-sync.js','research/note-owner-browser-session.mjs','research/invest-note.mjs','research/note-trash-ui-client.mjs','research/note-trash-ui-adapter.mjs'];
 const files=new Map(await Promise.all(staticFiles.map(async name=>['/'+name,await readFile(new URL('../'+name,import.meta.url),'utf8')])));
 const metrics=[];let reported=false,origin;
 const server=createServer(async(req,res)=>{
  try{
   if(req.socket.remoteAddress!=='127.0.0.1'||req.headers.host!==new URL(origin).host){res.writeHead(403).end();return}
   if(req.url==='/__report'&&req.method==='POST'&&req.headers.origin===origin){
    let report='';for await(const c of req){report+=c;if(report.length>100){res.writeHead(413).end();return}}
    res.end('ok');if(!reported){reported=true;process.send({type:'report',report:/^(PASS|FAIL:[a-z-]+)$/.test(report)?report:'FAIL:unexpected-report',metrics,network})}return
   }
   if(req.url==='/__owner-request'&&req.method==='POST'){
    let bytes=0,chunks=[];for await(const c of req){bytes+=c.length;if(bytes>262144){res.writeHead(413).end();return}chunks.push(c)}
    const raw=Buffer.concat(chunks).toString('utf8');
    if(raw.includes(cfg.token)||raw.includes(key.toString('hex'))||raw.includes(key.toString('base64')))throw Error('CREDENTIAL_BODY');
    const action=JSON.parse(raw).action;
    if(req.headers.origin!==origin){res.writeHead(403).end();return} const result=await relay.handle(new Request('https://note-auth.invalid/owner/notes-research',{method:'POST',headers:{Origin:'https://pdk7101.github.io',Authorization:req.headers.authorization,'Content-Type':'application/json'},body:raw}));
    const data=await result.text();
    if(data.includes(cfg.token)||data.includes(key.toString('hex'))||data.includes(key.toString('base64')))throw Error('CREDENTIAL_RESPONSE');
    metrics.push([action,result.status,JSON.parse(data).status]);
    res.writeHead(result.status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(data);return
   }
   if(req.method!=='GET'){res.writeHead(405).end();return}
   const data=req.url==='/__harness'?harness(cfg.phase,cfg.token):req.url==='/research/note-owner-preview.html'?preview:files.get(req.url);
   if(!data){res.writeHead(404).end();return}
   res.writeHead(200,{'Content-Type':/\.(m?js)$/.test(req.url)?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Content-Security-Policy':csp,'Cache-Control':'no-store'}).end(data)
  }catch{if(!res.headersSent)res.writeHead(500);res.end()}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(cfg.port,'127.0.0.1',resolve)});
 origin='http://127.0.0.1:'+server.address().port;
 const storage=createD1NoteStorage(binding(db),{owner:cfg.owner,...flags}),codec=await createNoteCrypto(cfg.owner,key),controller=createCloudNoteController({storage,codec,...flags});relay=createCloudOwnerBoundary({...flags,env,portfolioWorker,controller});
 process.on('message',m=>{if(m?.type==='stop')server.close(()=>{key.fill(0);db.close();process.disconnect()})});
 process.send({type:'ready',port:server.address().port});
}
const timeout=(p,ms,label)=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error(label)),ms);p.then(v=>{clearTimeout(t);resolve(v)},e=>{clearTimeout(t);reject(e)})});
function waitMessage(child,type){
 return new Promise((resolve,reject)=>{
  const cleanup=()=>{child.off('message',message);child.off('exit',exit);child.off('error',error)};
  const message=m=>{if(m?.type===type){cleanup();resolve(m)}};
  const exit=()=>{cleanup();reject(Error('relay-exited'))},error=()=>{cleanup();reject(Error('relay-error'))};
  child.on('message',message);child.once('exit',exit);child.once('error',error);
 });
}
async function stop(proc,done,signal='SIGTERM'){
 if(proc.exitCode===null&&proc.signalCode===null)proc.kill(signal);
 try{await timeout(done,5000,'process-stop-timeout')}catch{proc.kill('SIGKILL');await timeout(done,5000,'process-kill-timeout')}
}
async function stage(cfg,profile){
 const child=fork(fileURLToPath(import.meta.url),['--relay-child'],{stdio:['ignore','ignore','ignore','ipc']});
 const childDone=new Promise(r=>child.once('close',r));let browser,browserDone;
 try{
  const ready=waitMessage(child,'ready');child.send(cfg);
  const {port}=await timeout(ready,15000,'relay-start-timeout');
  const report=waitMessage(child,'report');
  browser=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-component-update','--disable-sync','--no-first-run','--no-default-browser-check','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+profile,'--window-size=1000,1000','http://127.0.0.1:'+port+'/__harness'],{stdio:'ignore'});
  browserDone=new Promise(r=>browser.once('close',r));
  const browserEnded=new Promise((_,reject)=>{browser.once('error',()=>reject(Error('browser-launch-failed')));browser.once('close',()=>reject(Error('browser-exited-before-report')))});
  const result=await timeout(Promise.race([report,browserEnded]),50000,'browser-phase-timeout');
  assert.equal(result.report,'PASS',cfg.phase+': '+result.report);assert.equal(result.network,0);
  return {port,metrics:result.metrics,serverPid:child.pid,browserPid:browser.pid};
 }finally{
  if(browser)await stop(browser,browserDone);
  if(child.connected){child.send({type:'stop'});try{await timeout(childDone,5000,'relay-stop-timeout')}catch{await stop(child,childDone)}}else await stop(child,childDone);
 }
}
async function main(){
 const dir=await mkdtemp(path.join(tmpdir(),'ieum-durable-browser-')),profile=path.join(dir,'profile'),second=path.join(dir,'second-profile'),third=path.join(dir,'third-profile'),dbPath=path.join(dir,'vault.sqlite');
 const owner='opaque-browser-fixture',key=randomBytes(32),token=randomBytes(32).toString('hex');
 const row=()=>{const db=new DatabaseSync(dbPath);try{return db.prepare('SELECT generation,iv,tag,data FROM ieum_note_sync_owner WHERE owner=?').get(owner)}finally{db.close()}};
 try{
  const db=new DatabaseSync(dbPath);try{schema.forEach(q=>db.exec(q));const c=await createNoteCrypto(owner,key);await createD1NoteStorage(binding(db),{owner,...flags}).provision(await c.seal('owner','',0,{heads:0,revisions:0,bytes:0}))}finally{db.close()}
  const setup={dbPath,owner,key:key.toString('hex'),token};
  const written=await stage({...setup,type:'start',phase:'write',port:0},profile);
  assert.ok(written.metrics.some(x=>x[0]==='save'&&x[1]===200&&x[2]==='LOCAL_NOTE_SAVED'));
  const saved=row();assert.equal(saved.generation,1);
  // Examine only vault files, not the browser profile which holds its existing synthetic auth.
  for(const name of (await readdir(dir)).filter(n=>n.startsWith('vault.sqlite'))){
   const bytes=await readFile(path.join(dir,name));for(const value of [title,body,key,key.toString('hex'),token])assert.equal(bytes.includes(value),false);
  }
  console.log('PASS: browser UI saved one encrypted durable note (no plaintext in vault files)');
  const reopened=await stage({...setup,type:'start',phase:'read',port:written.port},second);
  assert.notEqual(reopened.serverPid,written.serverPid);assert.notEqual(reopened.browserPid,written.browserPid);
  assert.ok(reopened.metrics.some(x=>x[0]==='list'&&x[1]===200&&x[2]==='NOTE_LIST_READY'));
  assert.ok(reopened.metrics.some(x=>x[0]==='detail'&&x[1]===200&&x[2]==='NOTE_DETAIL_READY'));
  assert.ok(reopened.metrics.every(x=>['list','detail'].includes(x[0])));assert.deepEqual(row(),saved);
  console.log('PASS: independent Chrome profiles and new server recovered list and detail without rewriting vault');
  const denied=await stage({...setup,type:'start',phase:'blocked',port:written.port,key:randomBytes(32).toString('hex')},third);
  assert.ok(denied.metrics.some(x=>x[0]==='list'&&x[1]===200&&x[2]==='WAIT'));assert.deepEqual(row(),saved);
  console.log('PASS: wrong-key fresh server locked browser; no local fallback, ciphertext unchanged, zero live fetch calls');
 }finally{key.fill(0);await rm(dir,{recursive:true,force:true,maxRetries:10,retryDelay:150})}
}
if(process.argv[2]==='--relay-child'){
 process.once('message',cfg=>{serve(cfg).catch(()=>{process.exitCode=1;process.disconnect()})});
}else await main();

