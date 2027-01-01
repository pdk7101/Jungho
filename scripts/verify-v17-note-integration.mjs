// IEUM INVEST — 박정호 / AI 보조 이음. Targeted offline navigation acceptance only.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
const root=path.resolve('v17-validation-bundle');
const manifest=JSON.parse(await fs.readFile(path.join(root,'manifest.json'),'utf8'));
assert.equal(manifest.researchOnly,true);assert.equal(manifest.productionDeployment,false);
const allowed=new Map(manifest.files.filter(f=>f.path.startsWith('preview/')).map(f=>['/'+f.path.slice(8),f]));
for(const [url,entry] of allowed){
 const bytes=await fs.readFile(path.join(root,entry.path));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256,'manifest hash '+url);
}
const harness=String.raw`<!doctype html><html lang="ko"><meta charset="utf-8"><title>V17 note navigation acceptance</title>
<iframe id="app" style="display:block;width:390px;height:844px;border:0"></iframe>
<script>
(async()=>{
 const frame=document.getElementById('app');
 const wait=async(fn,label)=>{for(let n=0;n<240;n++){try{if(fn())return}catch{}await new Promise(r=>setTimeout(r,35))}throw Error(label)};
 const check=(ok,label)=>{if(!ok)throw Error(label)};
 const doc=()=>frame.contentDocument;
 const win=()=>frame.contentWindow;
 const $=id=>doc().getElementById(id);
 const ledgerKeys=['isa-private-positions-v1','isa-us-holdings-v1','isa-kr-distribution-ledger-v1','isa-us-distributions-krw-v1'];
 const snapshot=()=>JSON.stringify(ledgerKeys.map(k=>win().localStorage.getItem(k)));
 const page=async(file,control)=>wait(()=>win().location.pathname===file&&doc().readyState==='complete'&&$(control),'navigation '+file);
 const linkID='v17-invest-note-entry';
 const assertHub=width=>{
  const hub=$('v17-management-hub'),link=$(linkID),actions=hub?.querySelector('.v17-management-actions');
  check(win().innerWidth===width,'actual width '+win().innerWidth);
  check(actions&&link&&actions.contains(link)&&doc().querySelectorAll('#'+linkID).length===1,'unique hub link');
  check(actions.querySelector('button[aria-controls="holdings-settings"]')&&actions.querySelector('button[aria-controls="v17-payout-inputs"]')&&actions.querySelector('a[href="./registry-preview-v17.html"]'),'existing management controls preserved');
  const r=link.getBoundingClientRect(),a=actions.getBoundingClientRect();
  check(r.width>0&&r.height>0&&r.left>=a.left-1&&r.right<=a.right+1,'entry fits hub');
  check(doc().documentElement.scrollWidth<=win().innerWidth+2,'dashboard horizontal overflow');
 };
 const assertNote=async width=>{
  await page('/research/note-ui-preview.html','draftTitle');
  await wait(()=>$('vaultPassword'),'encrypted vault ready');
  win().confirm=()=>true;$('vaultPassword').value='synthetic-navigation-password';
  if(width===390)$('vaultCreate').click();else $('vaultForm').requestSubmit();
  await wait(()=>$('status').textContent.endsWith('개 노트'),'encrypted list ready');
  check(win().location.search==='?storage=encrypted','local storage mode');
  check(win().innerWidth===width,'note viewport');
  check(doc().querySelector('header p').textContent.includes('모의 기록 전용')&&doc().querySelector('header p').textContent.includes('이 기기만 저장'),'local-only disclaimer');
  check(doc().documentElement.scrollWidth<=win().innerWidth+2,'note horizontal overflow');
  check(! $('save').disabled,'local note storage available');
 };
 const back=async()=>{
  const link=doc().querySelector('header a[href="../index.html"]');
  check(link,'return link missing');link.click();await page('/index.html',linkID);
 };
 frame.src='/index.html';await page('/index.html',linkID);assertHub(390);
 const before=snapshot();
 $(linkID).click();await assertNote(390);
 check($('status').textContent==='0개 노트','fresh synthetic profile');
 $('draftTitle').value='V17 연결 검사';$('draftBody').value='synthetic navigation only';
 $('draft').requestSubmit();await wait(()=>$('draftStatus').textContent.includes('저장 완료')&&$('list').children.length===1,'local seed save');
 check(snapshot()===before,'note navigation changed portfolio records');
 await back();assertHub(390);
 frame.style.width='1280px';await wait(()=>win().innerWidth===1280,'resize to desktop');assertHub(1280);
 const desktopBaseline=snapshot();
 $(linkID).click();await assertNote(1280);
 check($('status').textContent==='1개 노트','reentry sees same note');
 const item=$('list').querySelector('button');check(item?.textContent.includes('V17 연결 검사'),'saved note exists');item.click();
 await wait(()=>$('body').textContent==='synthetic navigation only','exact note after reentry');
 check(snapshot()===desktopBaseline,'note reentry changed portfolio records');
 await back();assertHub(1280);
 await fetch('/__result',{method:'POST',body:'PASS: V17 note navigation 390/1280, returned to same hub, local record retained, portfolio records unchanged during note use'});
})().catch(e=>fetch('/__result',{method:'POST',body:'FAIL: '+e.message}));
</script></html>`;
let report;
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1').pathname;
  if(url==='/__result'&&req.method==='POST'){
   let body='';for await(const chunk of req){body+=chunk;if(body.length>4096){res.writeHead(413).end();return}}
   res.end('ok');report?.(body);return;
  }
  if(req.method!=='GET'){res.writeHead(405).end();return}
  const csp="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self' data:; frame-src 'self'; manifest-src 'self'; form-action 'none'; base-uri 'none'";
  const headers={'Content-Security-Policy':csp,'Cache-Control':'no-store'};
  if(url==='/__harness'){res.writeHead(200,{...headers,'Content-Type':'text/html; charset=utf-8'});res.end(harness);return}
  const entry=allowed.get(url);
  if(!entry){res.writeHead(404).end();return}
  const ext=path.extname(url);
  const type=({'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'})[ext]||'application/octet-stream';
  res.writeHead(200,{...headers,'Content-Type':type});
  res.end(await fs.readFile(path.join(root,entry.path)));
 }catch{if(!res.headersSent)res.writeHead(500);res.end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const profile=await fs.mkdtemp(path.join(tmpdir(),'ieum-v17-note-integration-'));
try{
 const output=await new Promise((resolve,reject)=>{
  const proc=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-component-update','--disable-sync','--no-first-run','--no-default-browser-check','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+profile,'--window-size=1400,1000','http://127.0.0.1:'+server.address().port+'/__harness'],{stdio:['ignore','ignore','pipe']});
  let result=null,err='',shutdown;
  report=body=>{if(result!==null)return;result=body;clearTimeout(timer);proc.kill('SIGTERM');shutdown=setTimeout(()=>proc.kill('SIGKILL'),5000)};
  const timer=setTimeout(()=>{proc.kill('SIGKILL');reject(Error('browser timeout '+err.slice(-700)))},55000);
  proc.stderr.on('data',b=>{err=(err+b).slice(-1500)});
  proc.on('error',e=>{clearTimeout(timer);reject(e)});
  proc.on('close',code=>{clearTimeout(timer);clearTimeout(shutdown);if(result===null)reject(Error('browser exit '+code+' '+err));else resolve(result)});
 });
 assert.ok(output.startsWith('PASS:'),output);console.log(output);
}finally{await new Promise(resolve=>server.close(resolve));await fs.rm(profile,{recursive:true,force:true})}
