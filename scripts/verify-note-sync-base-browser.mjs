// IEUM INVEST — 박정호 / AI 보조 이음. New local encrypted browser storage contract only.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
const root=new URL('../',import.meta.url);
const files=new Set(['research/note-sync-base.mjs','research/note-sync-base-crypto.mjs','research/note-sync-base-store.mjs','research/note-trash-backup-file-ui.mjs','research/note-ui-preview.html','research/note-trash-ui-client.mjs','research/note-trash-ui-adapter.mjs','research/note-trash-backup-panel.mjs','research/note-trash-backup-ui-client.mjs','research/note-local-backup-crypto.mjs','research/note-private-local/vault.mjs','research/note-cloud/crypto.mjs','research/note-cloud/controller.mjs','research/note-cloud/d1-storage.mjs','research/invest-note.mjs','research/invest-note-view.mjs','research/note-trash.mjs']);
const fixture=String.raw`
import {openEncryptedJournal,restoreEncryptedJournal} from '/research/note-private-local/vault.mjs';
import {decryptLocalSnapshot,encryptLocalSnapshot} from '/research/note-local-backup-crypto.mjs';
import {confirmJournalCommonBase} from '/research/note-sync-base.mjs';
import {createCommonBaseCodec} from '/research/note-sync-base-crypto.mjs';
import {openCommonBaseStore} from '/research/note-sync-base-store.mjs';
const check=(b,label)=>{if(!b)throw Error(label)};
const bad=async(f,label)=>{let rejected=false;try{await f()}catch{rejected=true}check(rejected,label)};
const password='test-only-passphrase-2027',args={password,syntheticOnly:true};
const fixture={id:'synthetic_id',category:'memo',title:'SYNTHETIC PRIVATE TITLE',body:'SYNTHETIC PRIVATE BODY',createdAt:'2027-01-01T00:00:00.000Z'};
const send=(v,action,args)=>v.send({action,args});
const phase=new URLSearchParams(location.search).get('phase');
async function inspect(){
 const request=indexedDB.open('ieum-note-encrypted-research-v1',1);
 const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=reject});
 const tx=db.transaction(['ledger','heads','revisions'],'readonly');
 const rows=await Promise.all(['ledger','heads','revisions'].map(n=>new Promise((resolve,reject)=>{const q=tx.objectStore(n).getAll();q.onsuccess=()=>resolve(q.result);q.onerror=reject})));
 db.close();
 const s=JSON.stringify(rows);
 for(const word of [fixture.id,fixture.title,fixture.body,password,'EDITED PRIVATE BODY'])check(!s.includes(word),'plaintext');
 check(rows.flat().every(r=>r.data instanceof Uint8Array&&r.iv.length===12&&r.tag.length===16),'ciphertext');
 return rows;
}
(async()=>{
 if(phase==='base-write'||phase==='base-reopen'){
 const key=new Uint8Array(32).fill(42);
 const codec=await createCommonBaseCodec({key,scope:'browser-fixture',syntheticOnly:true});
 const store=await openCommonBaseStore({indexedDB,codec,syntheticOnly:true});
 const detail={status:'NOTE_DETAIL_READY',note:fixture,revision:1,lifecycleRevision:1,deletedAt:null};
 const candidate=confirmJournalCommonBase({local:detail,remote:detail,syntheticOnly:true});
 const locator=(await codec.seal({candidate,generation:1})).locator;
 if(phase==='base-write'){
 const other=await openCommonBaseStore({indexedDB,codec,syntheticOnly:true});
 const results=await Promise.allSettled([store,other].map(s=>s.save({candidate,expectedGeneration:0})));
 check(results.filter(x=>x.status==='fulfilled').length===1,'base-concurrent');
 await bad(()=>store.save({candidate,expectedGeneration:0}),'base-stale');
 check((await store.save({candidate,expectedGeneration:1})).generation===2,'base-next');
 other.close();
 }else{
 check((await store.read({id:fixture.id,locator,generation:2})).note.body===fixture.body,'base-reopen');
 await bad(()=>store.read({id:fixture.id,locator,generation:1}),'base-old-generation');
 }
 store.close();
 }else if(phase==='ui'){
 const frame=document.createElement('iframe');frame.style.width='390px';frame.style.height='844px';document.body.append(frame);
 frame.src='/research/note-ui-preview.html?storage=encrypted';
 const wait=async(fn,label)=>{for(let i=0;i<300;i++){try{if(fn())return}catch{}await new Promise(r=>setTimeout(r,40))}throw Error(label)};
 const $=id=>frame.contentDocument.getElementById(id);
 await wait(()=>$('vaultPassword'),'vault-ui');
 check(frame.contentDocument.querySelector('.layout').hidden,'ui-locked');
 $('vaultPassword').value=password;$('vaultForm').requestSubmit();
 await wait(()=>$('status').textContent==='0개 노트','ui-unlock');
 $('draftTitle').value='UI synthetic';$('draftBody').value='UI encrypted content';$('draft').requestSubmit();
 await wait(()=>$('list').textContent.includes('UI synthetic'),'ui-save');
 check(frame.contentDocument.documentElement.scrollWidth<=frame.contentWindow.innerWidth+2,'ui-mobile-width');
 frame.style.width='1100px';
 await wait(()=>frame.contentWindow.innerWidth===1100,'ui-desktop-width');
 check(frame.contentDocument.documentElement.scrollWidth<=1102,'ui-desktop-overflow');
 const w=frame.contentWindow;
 let blob,download;
 const originalURL=w.URL.createObjectURL,originalClick=w.HTMLAnchorElement.prototype.click;
 w.URL.createObjectURL=b=>{blob=b;return originalURL.call(w.URL,b)};
 w.HTMLAnchorElement.prototype.click=function(){download=this.download};
 $('backupPassword').value=password;$('downloadVault').click();
 await wait(()=>download==='IEUM-NOTE-encrypted-backup.json','ui-backup-download');
 const envelope=JSON.parse(await blob.text());
 const decoded=await decryptLocalSnapshot({envelope,password,syntheticOnly:true});
 check(decoded.status==='LOCAL_DECRYPTED_READY'&&decoded.payload.revisions.length===1,'ui-backup-content');
 check($('backupPassword').value==='','ui-backup-password-cleared');
 w.URL.createObjectURL=originalURL;w.HTMLAnchorElement.prototype.click=originalClick;
 const lock=[...frame.contentDocument.querySelectorAll('button')].find(b=>b.textContent==='잠금');
 lock.click();await wait(()=>$('vaultPassword')&&frame.contentDocument.querySelector('.layout').hidden,'ui-relock');
 const w2=frame.contentWindow;w2.confirm=()=>true;
 $('vaultPassword').value=password;$('backupPassword').value=password;
 const transfer=new w2.DataTransfer();transfer.items.add(new w2.File([JSON.stringify(envelope)],'backup.json',{type:'application/json'}));$('restoreFile').files=transfer.files;
 $('restoreVault').click();
 await wait(()=>$('vaultStatus').textContent.startsWith('복원 실패'),'ui-restore-no-overwrite');
 $('vaultPassword').value=password;$('vaultForm').requestSubmit();
 await wait(()=>$('list').textContent.includes('UI synthetic'),'ui-original-retained');
 const restoredFrame=document.createElement('iframe');restoredFrame.style.width='390px';restoredFrame.style.height='844px';document.body.append(restoredFrame);
 restoredFrame.src='/research/note-ui-preview.html?storage=encrypted&restoreFixture=1';
 const R=id=>restoredFrame.contentDocument.getElementById(id);
 await wait(()=>R('vaultPassword'),'ui-empty-restore-ready');
 const rw=restoredFrame.contentWindow;rw.confirm=()=>true;
 R('vaultPassword').value=password;R('backupPassword').value=password;
 const dt=new rw.DataTransfer();dt.items.add(new rw.File([JSON.stringify(envelope)],'backup.json',{type:'application/json'}));R('restoreFile').files=dt.files;
 R('restoreVault').click();
 await wait(()=>R('vaultStatus').textContent.startsWith('복원 완료'),'ui-empty-restore-success');
 R('vaultPassword').value=password;R('vaultForm').requestSubmit();
 await wait(()=>R('list').textContent.includes('UI synthetic'),'ui-restored-list');
 R('list').querySelector('button').click();
 await wait(()=>R('body').textContent==='UI encrypted content','ui-restored-detail');
 }else if(phase==='write'){
  await bad(()=>openEncryptedJournal(args),'unlock-must-not-create');
  await bad(()=>openEncryptedJournal({...args,create:true}),'explicit-create');
  const a=await openEncryptedJournal({...args,create:true,confirmEmpty:true});
  check((await send(a,'save',{note:fixture,expectedRevision:0})).status==='LOCAL_NOTE_SAVED','create');
  const b=await openEncryptedJournal(args);
  const edits=await Promise.all([a,b].map(v=>send(v,'save',{note:{...fixture,body:'EDITED PRIVATE BODY'},expectedRevision:1,expectedLifecycleRevision:1})));
  check(edits.filter(x=>x.status==='LOCAL_NOTE_SAVED').length===1,'concurrent-stale');
  const rows=await inspect();check(rows[0][0].generation===2&&rows[1].length===1&&rows[2].length===2,'incremental');
  const backup=await a.backup({password});
  check(backup.status==='LOCAL_ENCRYPTED_READY','backup');
  const decoded=await decryptLocalSnapshot({envelope:backup.envelope,password,syntheticOnly:true});
  check(decoded.status==='LOCAL_DECRYPTED_READY'&&decoded.payload.format==='IEUM_ENCRYPTED_VAULT_ROWS_V1'&&decoded.payload.ledger.generation===2&&decoded.payload.revisions.length===2,'backup-content');
  check(!JSON.stringify(backup).includes(fixture.body),'backup-private');
  a.lock();check((await a.backup({password})).status==='WAIT','backup-locked');b.lock();check((await send(a,'list',{})).status==='WAIT','locked');
  const restore={...args,backupPassword:password,envelope:backup.envelope,confirmEmpty:true};
  check((await restoreEncryptedJournal(restore)).status==='WAIT','restore-no-overwrite');
  check(JSON.stringify(rows)===JSON.stringify(await inspect()),'restore-original-unchanged');
  const isolated={open:(name,version)=>indexedDB.open(name+'-restore-test',version)};
  const target={...restore,indexedDB:isolated};
  check((await restoreEncryptedJournal({...target,confirmEmpty:false})).status==='WAIT','restore-confirm');
  check((await restoreEncryptedJournal({...target,password:'wrong-fixture-password'})).status==='WAIT','restore-vault-password');
  check((await restoreEncryptedJournal({...target,backupPassword:'wrong-fixture-password'})).status==='WAIT','restore-backup-password');
  const corrupt=await encryptLocalSnapshot({payload:{...decoded.payload,revisions:decoded.payload.revisions.slice(1)},password,syntheticOnly:true});
  check((await restoreEncryptedJournal({...target,envelope:corrupt.envelope})).status==='WAIT','restore-missing-history');
  check((await restoreEncryptedJournal(target)).status==='LOCAL_VAULT_RESTORED','restore-success');
  const restored=await openEncryptedJournal({...args,indexedDB:isolated});
  check((await send(restored,'detail',{id:fixture.id,revision:2})).note.body==='EDITED PRIVATE BODY','restore-detail');
  restored.lock();
  check((await restoreEncryptedJournal(target)).status==='WAIT','restore-replay');
 }else{
  const before=await inspect();
  await bad(()=>openEncryptedJournal({...args,password:'wrong-fixture-password'}),'wrong-password');
  await bad(()=>openEncryptedJournal({...args,create:true,confirmEmpty:true}),'no-reset');
  const a=await openEncryptedJournal(args);
  check((await send(a,'list',{query:'EDITED PRIVATE'})).total===1,'reopen-search');
  check((await send(a,'detail',{id:fixture.id,revision:2})).note.body==='EDITED PRIVATE BODY','reopen-detail');
  check(JSON.stringify(before)===JSON.stringify(await inspect()),'no-unlock-rewrite');
  const at='2027-01-01T00:01:00.000Z';
  check((await send(a,'change',{id:fixture.id,action:'trash',expectedRevision:1,expectedNoteRevision:2,at})).status==='TRASH_TRANSITION_READY','trash');
  const targets=(await send(a,'targets',{})).targets;
  check((await send(a,'empty',{targets,confirmed:false,at:'2027-01-01T00:02:00.000Z'})).status==='WAIT','confirmation');
  check((await send(a,'empty',{targets,confirmed:true,at:'2027-01-01T00:02:00.000Z'})).status==='TRASH_EMPTIED','empty');
  const rows=await inspect();check(rows[1].length===1&&rows[2].length===0,'purge-tombstone');
  check((await send(a,'save',{note:fixture,expectedRevision:0})).status==='WAIT','no-resurrect');a.lock();
 }
 check(localStorage.length===0&&sessionStorage.length===0,'no-key-storage');
 await fetch('/report',{method:'POST',body:'PASS'});
})().catch(e=>fetch('/report',{method:'POST',body:'FAIL:'+e.message}));
`;
const dir=await mkdtemp(path.join(tmpdir(),'ieum-note-private-'));
let report;
const server=createServer(async(req,res)=>{
 try {
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/report'&&req.method==='POST'){let s='';for await(const c of req)s+=c;res.end('ok');report?.(s);return}
 if(url.pathname==='/fixture.mjs'){res.writeHead(200,{'Content-Type':'text/javascript'}).end(fixture);return}
 if(url.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; frame-src 'self'; style-src 'unsafe-inline'; base-uri 'none'"}).end('<script type="module" src="/fixture.mjs"></script>');return}
 const name=url.pathname.slice(1);if(!files.has(name)){res.writeHead(404).end();return}
 let content=await readFile(new URL(name,root));
 if(name==='research/note-ui-preview.html'&&url.searchParams.get('restoreFixture')==='1'){
 content=content.toString().replace('<script type="module">','<script>const originalOpen=indexedDB.open.bind(indexedDB);indexedDB.open=(name,version)=>originalOpen(name+"-ui-restore",version);</script><script type="module">');
 }
 res.writeHead(200,{'Content-Type':name.endsWith('.html')?'text/html; charset=utf-8':'text/javascript'}).end(content);
 }catch{res.writeHead(500).end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 for(const phase of ['base-write','base-reopen']){
 const child=spawn(process.env.CHROME_BIN||'chromium',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-sync','--no-first-run','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+path.join(dir,'profile'),'http://127.0.0.1:'+server.address().port+'/?phase='+phase],{stdio:'ignore'});
 const closed=new Promise(r=>child.once('close',r));let timer;
 try{const result=await new Promise((resolve,reject)=>{report=resolve;timer=setTimeout(()=>reject(Error('timeout:'+phase)),30000);child.once('error',reject);child.once('close',()=>reject(Error('browser-closed')))});assert.equal(result,'PASS');console.log('PASS: '+phase)}
 finally{clearTimeout(timer);report=null;child.kill('SIGTERM');await closed}
 }
}finally{server.close();await rm(dir,{recursive:true,force:true,maxRetries:10,retryDelay:150})}
