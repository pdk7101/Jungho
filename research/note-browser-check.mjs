// IEUM INVEST — 박정호 / AI 보조 이음. Offline Chromium smoke test, no npm packages.
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {createSyntheticLoopback} from './note-trash-loopback.mjs';

let browserResult;
const scenario = String.raw`
(async()=>{
 const check=(ok,label)=>{if(!ok)throw Error(label)};
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 const wait=async(fn,label)=>{for(let i=0;i<100;i++){if(fn())return;await delay(25)}throw Error(label)};
 const count=n=>wait(()=>$('list').children.length===n,'count '+n);
 const button=title=>[...$('list').children].find(b=>b.textContent.startsWith(title+' ·'));
 const selectNote=async title=>{await wait(()=>button(title),'missing '+title);button(title).click();await wait(()=>$('title').textContent===title&&button(title)?.getAttribute('aria-pressed')==='true','detail '+title)};
 const filter=(value)=>{$('query').value=value;$('query').dispatchEvent(new Event('input',{bubbles:true}))};
 const categoryFilter=(value)=>{$('category').value=value;$('category').dispatchEvent(new Event('change',{bubbles:true}))};
 let approve=false, confirmations=0;
 window.confirm=()=>{confirmations++;return approve};
 document.body.dataset.localStage='import';
 const keepAlive=setInterval(()=>{},25);
 try{
 const {openLocalNoteDB}=await import('./note-local-db.mjs');
 const {saveLocalNote,readLocalNote}=await import('./note-local-store.mjs');
 const {changeLocalLifecycle}=await import('./note-local-lifecycle.mjs');
 const {listLocalNotes}=await import('./note-local-list.mjs');
 const {purgeLocalNote}=await import('./note-local-purge.mjs');
 const {emptyLocalTrash}=await import('./note-local-empty.mjs');
 const {captureLocalSnapshot}=await import('./note-local-backup-snapshot.mjs');
 const {encryptLocalSnapshot,decryptLocalSnapshot}=await import('./note-local-backup-crypto.mjs');
 const {reviewLocalSnapshot,restoreLocalEncrypted}=await import('./note-local-backup-restore.mjs');
 const {createLocalBackupClient}=await import('./note-local-backup-client.mjs');
 const localFlags={indexedDB,syntheticOnly:true};
 document.body.dataset.localStage='open';
 let local=await openLocalNoteDB(localFlags);
 document.body.dataset.localStage='save';
 const localNote={id:'local-fixture',category:'memo',title:'local',body:'first',createdAt:'2026-12-30T00:00:00.000Z'};
 check((await saveLocalNote(local,{...localFlags,note:localNote,expectedRevision:0})).status==='LOCAL_NOTE_SAVED','local create');
 document.body.dataset.localStage='reopen';
 local.close();local=await openLocalNoteDB(localFlags);
 check((await readLocalNote(local,{...localFlags,id:localNote.id})).note.body==='first','local reopen');
 check((await saveLocalNote(local,{...localFlags,note:{...localNote,body:'second'},expectedRevision:1,expectedLifecycleRevision:1})).revision===2,'local edit');
 check((await saveLocalNote(local,{...localFlags,note:localNote,expectedRevision:1,expectedLifecycleRevision:1})).status==='WAIT','local stale');
 check((await readLocalNote(local,{...localFlags,id:localNote.id})).note.body==='second','local stale preserved');
 const lifecycleArgs={...localFlags,id:localNote.id,expectedNoteRevision:2};
 check((await changeLocalLifecycle(local,{...lifecycleArgs,action:'trash',expectedRevision:1,at:'2026-12-30T01:00:00.000Z'})).status==='LOCAL_LIFECYCLE_CHANGED','local trash');
 check((await readLocalNote(local,{...localFlags,id:localNote.id})).status==='WAIT','local trash hidden');
 check((await listLocalNotes(local,localFlags)).total===0,'local active list excludes trash');
 const trashed=await listLocalNotes(local,{...localFlags,trash:true,query:'second',category:'memo'});
 check(trashed.total===1&&trashed.items[0].id===localNote.id&&!Object.hasOwn(trashed.items[0],'body'),'local trash search summary');
 check((await saveLocalNote(local,{...localFlags,note:localNote,expectedRevision:2,expectedLifecycleRevision:2})).status==='WAIT','local trash edit blocked');
 check((await changeLocalLifecycle(local,{...lifecycleArgs,action:'restore',expectedRevision:1,at:'2026-12-30T02:00:00.000Z'})).status==='WAIT','local stale restore');
 check((await changeLocalLifecycle(local,{...lifecycleArgs,action:'restore',expectedRevision:2,at:'2026-12-30T02:00:00.000Z'})).status==='LOCAL_LIFECYCLE_CHANGED','local restore');
 check((await readLocalNote(local,{...localFlags,id:localNote.id})).note.body==='second','local restored body');
 const listed=await listLocalNotes(local,{...localFlags,query:'SECOND',category:'memo'});
 check(listed.total===1&&listed.items[0].revision===2,'local restored list');
 check((await listLocalNotes(local,{...localFlags,trash:true})).total===0,'local restored removed from trash');
 check((await listLocalNotes(local,{...localFlags,category:'study'})).total===0,'local category filter');
 check((await listLocalNotes(local,{...localFlags,page:2})).items.length===0,'local page boundary');
 check((await listLocalNotes(local,{...localFlags,page:0})).status==='WAIT','local invalid page');
 const purgeArgs={...lifecycleArgs,expectedRevision:4,at:'2026-12-30T04:00:00.000Z',confirmed:true};
 check((await purgeLocalNote(local,{...purgeArgs,expectedRevision:3})).status==='WAIT','local active purge blocked');
 check((await changeLocalLifecycle(local,{...lifecycleArgs,action:'trash',expectedRevision:3,at:'2026-12-30T03:00:00.000Z'})).status==='LOCAL_LIFECYCLE_CHANGED','local retrash');
 check((await purgeLocalNote(local,{...purgeArgs,confirmed:false})).status==='WAIT','local purge confirmation');
 check((await purgeLocalNote(local,{...purgeArgs,expectedNoteRevision:1})).status==='WAIT','local stale purge');
 check((await purgeLocalNote(local,purgeArgs)).status==='LOCAL_NOTE_PURGED','local purge');
 check((await listLocalNotes(local,{...localFlags,trash:true})).total===0,'local purged list');
 check((await saveLocalNote(local,{...localFlags,note:localNote,expectedRevision:0})).status==='WAIT','local purged identity blocked');
 const historyCount=await new Promise((resolve,reject)=>{const tx=local.transaction('history','readonly');const r=tx.objectStore('history').count(IDBKeyRange.bound([localNote.id,1],[localNote.id,Number.MAX_SAFE_INTEGER]));tx.oncomplete=()=>resolve(r.result);tx.onabort=reject});
 check(historyCount===0,'local purged history');
 const targets=[];
 for(const id of ['bulk-a','bulk-b','bulk-active']){
 check((await saveLocalNote(local,{...localFlags,note:{...localNote,id},expectedRevision:0})).status==='LOCAL_NOTE_SAVED','bulk fixture');
 if(id!=='bulk-active'){
 check((await changeLocalLifecycle(local,{...localFlags,id,action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2026-12-30T01:00:00.000Z'})).status==='LOCAL_LIFECYCLE_CHANGED','bulk trash fixture');
 targets.push({id,expectedRevision:2,expectedNoteRevision:1});
 }}
 const snapshot=await captureLocalSnapshot(local,localFlags);
 check(snapshot.status==='LOCAL_SNAPSHOT_READY'&&snapshot.payload.notes.length===3&&snapshot.payload.history.length===3&&snapshot.payload.lifecycle.filter(x=>x.status==='TRASHED').length===2&&snapshot.payload.lifecycle.filter(x=>x.status==='PURGED').length===1,'local snapshot mixed lifecycle');
 check((await captureLocalSnapshot(local,{})).status==='WAIT','local snapshot authorization');
 const password='synthetic-local-test-password';
 const encrypted=await encryptLocalSnapshot({payload:snapshot.payload,password,syntheticOnly:true});
 check(encrypted.status==='LOCAL_ENCRYPTED_READY','local encryption');
 const envelope=encrypted.envelope;
 check(!JSON.stringify(envelope).includes('bulk-active'),'local no plaintext');
 const decoded=await decryptLocalSnapshot({envelope,password,syntheticOnly:true});
 check(decoded.status==='LOCAL_DECRYPTED_READY'&&JSON.stringify(decoded.payload)===JSON.stringify(snapshot.payload),'local encrypted roundtrip');
 check((await decryptLocalSnapshot({envelope,password:'wrong-test-password',syntheticOnly:true})).status==='WAIT','local wrong password');
 const tampered={...envelope,data:(envelope.data[0]==='0'?'1':'0')+envelope.data.slice(1)};
 check((await decryptLocalSnapshot({envelope:tampered,password,syntheticOnly:true})).status==='WAIT','local tamper');
 check((await decryptLocalSnapshot({envelope,password})).status==='WAIT','local crypto authorization');
 const again=await encryptLocalSnapshot({payload:snapshot.payload,password,syntheticOnly:true});
 check(again.status==='LOCAL_ENCRYPTED_READY'&&again.envelope.salt!==envelope.salt&&again.envelope.iv!==envelope.iv&&again.envelope.data!==envelope.data,'local fresh randomness');
 check(reviewLocalSnapshot(snapshot.payload).status==='LOCAL_SNAPSHOT_REVIEWED','local snapshot review');
 check(reviewLocalSnapshot({...snapshot.payload,history:[]}).status==='WAIT','local missing history rejected');
 const targetDB=await openLocalNoteDB({...localFlags,name:'ieum-note-research-restore'});
 check((await restoreLocalEncrypted(targetDB,{envelope,password,syntheticOnly:true,confirmed:false})).status==='WAIT','local restore confirmation');
 check((await restoreLocalEncrypted(targetDB,{envelope,password,syntheticOnly:true,confirmed:true})).status==='LOCAL_BACKUP_RESTORED','local encrypted restore');
 check(JSON.stringify((await captureLocalSnapshot(targetDB,localFlags)).payload)===JSON.stringify(snapshot.payload),'local restored exact snapshot');
 check((await restoreLocalEncrypted(targetDB,{envelope,password,syntheticOnly:true,confirmed:true})).status==='WAIT','local nonempty restore blocked');
 const localClient=createLocalBackupClient(local,localFlags);
 const download=await localClient.download({password,confirmed:true});
 check(download.status==='DOWNLOAD_READY'&&download.filename.endsWith('.ieum-local.enc'),'local file download');
 const file=new File([download.text],download.filename,{type:download.mime});
 const inspection=await localClient.inspect({file,password});
 check(inspection.status==='BACKUP_REVIEW_READY'&&inspection.count===3,'local file inspection');
 const fileDB=await openLocalNoteDB({...localFlags,name:'ieum-note-research-file-restore'});
 const fileClient=createLocalBackupClient(fileDB,localFlags);
 check((await fileClient.restore({file,password,confirmed:true})).status==='TRASH_RESTORE_READY','local file restore');
 check(JSON.stringify((await captureLocalSnapshot(fileDB,localFlags)).payload)===JSON.stringify(snapshot.payload),'local file exact restore');
 fileDB.close();
 targetDB.close();
 const bulk={...localFlags,targets,at:'2026-12-30T02:00:00.000Z',confirmed:true};
 check((await emptyLocalTrash(local,{...bulk,confirmed:false})).status==='WAIT','bulk confirmation');
 check((await emptyLocalTrash(local,{...bulk,targets:targets.slice(0,1)})).status==='WAIT','bulk incomplete target rollback');
 check((await listLocalNotes(local,{...localFlags,trash:true})).total===2,'bulk rollback preserved');
 check((await emptyLocalTrash(local,{...bulk,targets:[targets[0],{...targets[1],expectedNoteRevision:2}]})).status==='WAIT','bulk stale second target rollback');
 check((await listLocalNotes(local,{...localFlags,trash:true})).total===2,'bulk second rollback preserved');
 check((await emptyLocalTrash(local,bulk)).count===2,'bulk success');
 check((await listLocalNotes(local,{...localFlags,trash:true})).total===0,'bulk empty');
 check((await readLocalNote(local,{...localFlags,id:'bulk-active'})).status==='LOCAL_NOTE_FOUND','bulk active preserved');
 const finalSnapshot=await captureLocalSnapshot(local,localFlags);
 check(finalSnapshot.status==='LOCAL_SNAPSHOT_READY'&&finalSnapshot.payload.notes.length===1&&finalSnapshot.payload.history.length===1&&finalSnapshot.payload.lifecycle.filter(x=>x.status==='PURGED').length===3,'local snapshot after purge');
 local.close();
 document.body.dataset.localStage='done';
 }finally{clearInterval(keepAlive)}
 await count(3);
 if(document.documentElement.dataset.syntheticBackup==='enabled'){
 const panel=$('backupPanel');check(!panel.hidden&&!!panel.querySelector('input[type=file]'),'backup panel mounted');
 check(!panel.querySelector('details').open,'backup collapsed');
 const p=panel.querySelector('[data-password]'),status=panel.querySelector('[data-status]'),file=panel.querySelector('[data-file]');
 panel.querySelector('details').open=true;
 const trashed=await client.change({id:'demo3',action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2026-12-30T01:00:00.000Z'});
 check(trashed.status==='TRASH_TRANSITION_READY','backup fixture trash');
 let captured;
 const original=URL.createObjectURL;
 URL.createObjectURL=blob=>{captured=blob;return original.call(URL,blob)};
 const click=HTMLAnchorElement.prototype.click;
 HTMLAnchorElement.prototype.click=function(){check(this.download.endsWith('.ieum-trash.enc'),'download name')};
 approve=true;p.value='synthetic-test-password';panel.querySelector('[data-export]').click();
 await wait(()=>status.textContent.includes('다운로드 요청 완료'),'backup export '+status.textContent);
 check(p.value===''&&captured instanceof Blob,'password cleared and encrypted blob');
 URL.createObjectURL=original;HTMLAnchorElement.prototype.click=click;
 const dt=new DataTransfer();dt.items.add(new File([captured],'test.ieum-trash.enc'));file.files=dt.files;
 p.value='wrong-test-password';panel.querySelector('[data-inspect]').click();
 await wait(()=>status.textContent.includes('확인 필요'),'wrong password');
 p.value='synthetic-test-password';panel.querySelector('[data-inspect]').click();
 await wait(()=>status.textContent.includes('검토 완료'),'backup inspect '+status.textContent);
 await wait(()=>!panel.querySelector('[data-restore]').disabled,'inspect settled');
 p.value='synthetic-test-password';panel.querySelector('[data-restore]').click();
 await wait(()=>status.textContent.includes('복원 실패'),'nonempty restore rejection '+status.textContent);
 check(p.value==='','restore password cleared');
 const target=document.createElement('div');panel.append(target);
 mountBackupPanel(target,createBackupUIClient({syntheticOnly:true,send:async request=>{const response=await fetch('/synthetic-restore-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)});return response.json()}}),{syntheticOnly:true});
 const targetFile=target.querySelector('[data-file]'),targetPassword=target.querySelector('[data-password]'),targetStatus=target.querySelector('[data-status]');
 targetFile.files=dt.files;targetPassword.value='synthetic-test-password';target.querySelector('[data-restore]').click();
 await wait(()=>targetStatus.textContent==='복원 완료','empty target restore '+targetStatus.textContent);
 check(targetPassword.value==='','empty restore password cleared');
 const restoredRequest=async(action,args)=>{const response=await fetch('/synthetic-restored-note-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,args})});return response.json()};
 const sourceList=await client.list({trash:false});
 const restoredList=await restoredRequest('list',{trash:false});
 check(restoredList.status==='NOTE_LIST_READY'&&restoredList.total===2,'restored list count');
 for(const item of sourceList.items){
 const restoredItem=restoredList.items.find(x=>x.id===item.id);
 check(restoredItem?.title===item.title&&restoredItem.revision===item.revision,'restored title/revision '+item.id);
 const sourceDetail=await client.detail({id:item.id,revision:item.revision,trash:false});
 const restoredDetail=await restoredRequest('detail',{id:item.id,revision:item.revision,trash:false});
 check(restoredDetail.status==='NOTE_DETAIL_READY'&&restoredDetail.note.body===sourceDetail.note.body&&restoredDetail.lifecycleRevision===sourceDetail.lifecycleRevision,'restored detail '+item.id);
 }
 const restoredTrash=await restoredRequest('list',{trash:true});
 check(restoredTrash.status==='NOTE_LIST_READY'&&restoredTrash.total===1&&restoredTrash.items[0].id==='demo3','restored trash list');
 const originalTrash=await client.detail({id:'demo3',revision:1,trash:true});
 const restoredTrashDetail=await restoredRequest('detail',{id:'demo3',revision:1,trash:true});
 check(restoredTrashDetail.status==='NOTE_DETAIL_READY'&&restoredTrashDetail.deletedAt===originalTrash.deletedAt&&restoredTrashDetail.lifecycleRevision===originalTrash.lifecycleRevision&&restoredTrashDetail.note.body===originalTrash.note.body,'restored trash detail');
 const reset=await client.change({id:'demo3',action:'restore',expectedRevision:2,expectedNoteRevision:1,at:'2026-12-30T02:00:00.000Z'});
 check(reset.status==='TRASH_TRANSITION_READY','reset backup fixture');
 target.remove();
 panel.querySelector('details').open=false;approve=false;confirmations=0;
 console.log('Synthetic backup panel flow PASS');
 }
 check(innerWidth<=1300 && document.documentElement.scrollWidth<=innerWidth+1,'horizontal overflow');
 check($('category').options.length===10,'nine categories');
 // Hold the common client busy for the real DOM event's first request.
 const pending=client.list({trash:false});
 filter('ETF'); await pending; await count(1);
 check(!!button('ETF 분석 예시'),'query BUSY retry');
 const pending2=client.list({trash:false});
 categoryFilter(categories[4]); await pending2;
 await wait(()=>$('status').textContent==='0개 노트' && !$('list').children.length,'category BUSY retry');
 categoryFilter('');filter('');await count(3);
 $('draftTitle').value='브라우저 검사';$('draftBody').value='가상 투자 기록';
 $('draft').requestSubmit();await wait(()=>$('draftStatus').textContent.includes('저장 완료'),'create: '+$('draftStatus').textContent);await count(4);await selectNote('브라우저 검사');
 $('edit').click();$('draftTitle').value='취소할 수정';$('cancel').click();
 check($('draftTitle').value==='','cancel reset');
 $('edit').click();$('draftTitle').value='수정된 검사';$('draft').requestSubmit();
 await wait(()=>$('draftStatus').textContent.includes('저장 완료'),'edit save: '+$('draftStatus').textContent);await selectNote('수정된 검사');check($('meta').textContent.includes('수정 2'),'revision');
 $('remove').click();await count(4);check(confirmations===1,'delete confirmation');
 approve=true;$('remove').click();await count(3);
 $('trashToggle').click();await count(1);await selectNote('수정된 검사');
 check($('editor').hidden && $('edit').hidden && !$('restore').hidden,'trash actions');
 $('restore').click();await count(0);$('trashToggle').click();await count(4);
 await selectNote('수정된 검사');check($('meta').textContent.includes('수정 2'),'restored revision');
 $('remove').click();await count(3);$('trashToggle').click();await count(1);
 await selectNote('수정된 검사');approve=false;$('purge').click();await count(1);
 approve=true;$('purge').click();await wait(()=>$('emptyTrash').disabled,'individual purge');
 $('trashToggle').click();await count(3);
 for(const title of ['장기투자 원칙','ETF 분석 예시']){await selectNote(title);$('remove').click();await wait(()=>!button(title),'trash '+title)}
 $('trashToggle').click();await count(2);filter('ETF');await count(1);
 approve=false;$('emptyTrash').click();await delay(50);check(!!button('ETF 분석 예시'),'bulk cancel');
 approve=true;$('emptyTrash').click();await wait(()=>$('emptyTrash').disabled,'bulk purge across filter');
 filter('');await wait(()=>$('status').textContent==='0개 노트','empty result');
 $('trashToggle').click();await count(1);check(!!button('배당 공부'),'active note survived');
 document.body.dataset.browserCheck='PASS';
 await fetch('/browser-result',{method:'POST',body:'PASS'});
})().catch(e=>{document.body.dataset.browserCheck='FAIL';document.body.dataset.browserError=e.message+' | draft='+$('draftStatus').textContent+' | list='+$('status').textContent;fetch('/browser-result',{method:'POST',body:document.body.dataset.browserError})});
`;

const localScenario="\n(async()=>{\n const check=(ok,label)=>{if(!ok)throw Error(label)};\n const delay=ms=>new Promise(r=>setTimeout(r,ms));\n const wait=async(fn,label)=>{for(let i=0;i<150;i++){if(fn())return;await delay(25)}throw Error(label)};\n const count=n=>wait(()=>$('list').children.length===n,'count '+n);\n const button=title=>[...$('list').children].find(b=>b.textContent.startsWith(title+' ·'));\n const select=async title=>{await wait(()=>button(title),'missing '+title);button(title).click();await wait(()=>$('title').textContent===title,'detail '+title)};\n check(!document.querySelector('header p').textContent.includes('초기화'),'local mode label');\n check(document.documentElement.scrollWidth<=innerWidth+1,'horizontal overflow');\n window.confirm=()=>true;\n if(!sessionStorage.getItem('local-reloaded')){\n  await wait(()=>$('status').textContent==='0개 노트','empty local start');\n  $('draftTitle').value='브라우저 로컬 검사';$('draftBody').value='모의 기록 보존';\n  $('draft').requestSubmit();\n  await wait(()=>$('draftStatus').textContent.includes('저장 완료'),'create');\n  await count(1);\n  sessionStorage.setItem('local-reloaded','1');location.reload();return;\n }\n await count(1);await select('브라우저 로컬 검사');\n check($('body').textContent==='모의 기록 보존','reload persistence');\n $('edit').click();$('draftTitle').value='수정된 로컬 검사';$('draft').requestSubmit();\n await wait(()=>$('draftStatus').textContent.includes('저장 완료'),'edit');\n await select('수정된 로컬 검사');check($('meta').textContent.includes('수정 2'),'edit revision');\n $('remove').click();await count(0);$('trashToggle').click();await count(1);await select('수정된 로컬 검사');\n check($('editor').hidden&&$('edit').hidden&&!$('restore').hidden,'trash actions');\n $('restore').click();await count(0);$('trashToggle').click();await count(1);\n await select('수정된 로컬 검사');$('remove').click();await count(0);\n $('trashToggle').click();await count(1);await select('수정된 로컬 검사');\n $('purge').click();await wait(()=>$('status').textContent==='0개 노트','purge');\n $('trashToggle').click();await wait(()=>$('status').textContent==='0개 노트','active empty');\n for(let i=0;i<21;i++){\n  const r=await retryBusy(()=>client.save({note:{id:'page-'+i,category:'memo',title:'페이지 '+i,body:'synthetic',createdAt:new Date(2026,11,29,0,0,i).toISOString()},expectedRevision:0}));\n  check(r.status==='LOCAL_NOTE_SAVED','page fixture '+i+' '+r.reason);\n }\n await render();await count(20);check(!$('pages').hidden&&!$('nextPage').disabled,'pagination visible');\n $('nextPage').click();await count(1);check($('nextPage').disabled,'last page');\n $('prevPage').click();await count(20);\n $('query').value='페이지 20';$('query').dispatchEvent(new Event('input'));await count(1);\n await select('페이지 20');$('remove').click();await count(0);\n $('query').value='';$('query').dispatchEvent(new Event('input'));await count(20);\n $('trashToggle').click();await count(1);$('emptyTrash').click();await wait(()=>$('status').textContent==='0개 노트','empty trash');\n $('trashToggle').click();await count(20);check($('pages').hidden,'active records remain');\n await fetch('/browser-result',{method:'POST',body:'PASS'});\n})().catch(e=>fetch('/browser-result',{method:'POST',body:e.message+' | draft='+$('draftStatus').textContent+' | list='+$('status').textContent}));\n";
// Independent process restart: the second launch reads only, using the same
// temporary browser profile and origin. No real notes or market endpoints.
const restartScenario = String.raw`
(async()=>{
 const check=(ok,label)=>{if(!ok)throw Error(label)};
 const wait=async(fn,label)=>{for(let i=0;i<150;i++){if(fn())return;await new Promise(r=>setTimeout(r,25))}throw Error(label)};
 const count=n=>wait(()=>$('status').textContent===n+'개 노트'&&$('list').children.length===n,'count '+n);
 const select=async title=>{const button=[...$('list').children].find(b=>b.textContent.startsWith(title+' ·'));check(button,'missing '+title);button.click();await wait(()=>$('title').textContent===title,'detail '+title)};
 const phase=new URLSearchParams(location.search).get('restart');
 check(phase==='seed'||phase==='verify','invalid phase');
 if(phase==='seed'){
  await count(0);
  for(const [title,body] of [['재시작 정상 기록','synthetic active'],['재시작 휴지통 기록','synthetic trash']]){
   $('draftTitle').value=title;$('draftBody').value=body;$('draft').requestSubmit();
   await wait(()=>$('draftStatus').textContent.includes('저장 완료'),'seed save');
  }
  await count(2);await select('재시작 휴지통 기록');window.confirm=()=>true;
  $('remove').click();await count(1);
  $('trashToggle').click();await count(1);
  await select('재시작 휴지통 기록');
  check($('body').textContent==='synthetic trash'&&selectedRecord.lifecycleRevision===2,'seed trash state');
 }else{
  await count(1);await select('재시작 정상 기록');
  check($('body').textContent==='synthetic active'&&selectedRecord.revision===1&&selectedRecord.lifecycleRevision===1,'active after restart');
  $('trashToggle').click();await count(1);await select('재시작 휴지통 기록');
  check($('body').textContent==='synthetic trash'&&selectedRecord.revision===1&&selectedRecord.lifecycleRevision===2&&!!selectedRecord.deletedAt,'trash after restart');
  check($('editor').hidden&&$('edit').hidden&&!$('restore').hidden,'trash actions after restart');
 }
 await fetch('/browser-result',{method:'POST',body:'PASS'});
})().catch(e=>fetch('/browser-result',{method:'POST',body:e.message+' | draft='+$('draftStatus').textContent+' | list='+$('status').textContent}));
`;

const html = readFileSync(new URL('./note-ui-preview.html',import.meta.url),'utf8');
const real=process.env.IEUM_SQLITE_BROWSER==='1';
const restartMode=process.env.IEUM_RESTART_BROWSER==='1';
const localModeTest=restartMode||process.env.IEUM_LOCAL_BROWSER==='1';
if(real&&restartMode)throw Error('Restart mode requires local storage');
let restoreTarget=real?createSyntheticLoopback({syntheticOnly:true,empty:true}):null;
let loopback=real?createSyntheticLoopback({syntheticOnly:true}):null;
const page=real?html.replace('<html lang="ko">','<html lang="ko" data-synthetic-backup="enabled">').replace('send:({action,args})=>{','send:async request=>{const response=await fetch("/synthetic-note",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(request)});return response.json()},unused:({action,args})=>{'):html;
const files = new Map([
 ['/note-ui-preview.html', ['text/html; charset=utf-8',page.replace('</script>',(restartMode?restartScenario:localModeTest?localScenario:scenario)+'\n</script>')]],
 ...['note-local-ui-transport.mjs','note-local-backup-client.mjs','note-local-backup-restore.mjs','note-trash-backup-state.mjs','note-local-backup-crypto.mjs','note-local-backup-snapshot.mjs','note-local-empty.mjs','note-local-purge.mjs','note-local-list.mjs','note-local-lifecycle.mjs','note-local-db.mjs','note-local-store.mjs','invest-note.mjs','note-trash-ui-client.mjs','note-trash-ui-adapter.mjs','note-trash-backup-panel.mjs','note-trash-backup-ui-client.mjs','note-trash-backup-file-ui.mjs'].map(name=>['/'+name,['text/javascript; charset=utf-8',readFileSync(new URL('./'+name,import.meta.url))]])
]);
const server=createServer((req,res)=>{
 if(req.url==='/browser-result'&&req.method==='POST'){let body='';req.on('data',b=>{body+=b;if(body.length>4096)req.destroy()});req.on('end',()=>{res.end('ok');browserResult?.(body)});return}
 if(real&&req.url==='/synthetic-restored-note-test'){req.url='/synthetic-note';return void restoreTarget.handle(req,res)}
 if(real&&req.url==='/synthetic-restore-test'){req.url='/synthetic-backup';return void restoreTarget.handle(req,res)}
 if(real&&['/synthetic-note','/synthetic-backup'].includes(req.url))return void loopback.handle(req,res);
 const item=files.get(req.url.split('?')[0]);
 if(!item){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':item[0],'Content-Security-Policy':"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; connect-src "+"'self'"+"; img-src 'none'"});res.end(item[1]);
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
const root=mkdtempSync(join(tmpdir(),'ieum-note-browser-'));
try{
 for(const width of (restartMode?[1280]:[1280,390])){
 for(const phase of (restartMode?['seed','verify']:[''])){
 if(real){loopback.close();loopback=createSyntheticLoopback({syntheticOnly:true});restoreTarget.close();restoreTarget=createSyntheticLoopback({syntheticOnly:true,empty:true})}
  const url='http://127.0.0.1:'+server.address().port+'/note-ui-preview.html'+(localModeTest?'?storage=local':'')+(restartMode?'&restart='+phase:'');
  const args=['--headless','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-component-update','--disable-sync','--no-first-run','--no-default-browser-check','--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+join(root,'profile-'+width),'--window-size='+width+',900',url];
  const result=await new Promise((resolve,reject)=>{
   const proc=spawn(process.env.CHROME_BIN||'google-chrome',args);
   let output='',err='',done=false,resultBody,shutdownTimer;
   browserResult=body=>{if(done)return;done=true;resultBody=body;clearTimeout(timer);proc.kill('SIGTERM');if(restartMode){shutdownTimer=setTimeout(()=>{proc.kill('SIGKILL');reject(Error('browser shutdown timeout'))},10000)}else resolve(body)};
   const timer=setTimeout(()=>{proc.kill('SIGKILL');reject(Error('browser timeout'))},35000);
   proc.stdout.on('data',b=>output+=b);proc.stderr.on('data',b=>err+=b);
   proc.once('error',e=>{clearTimeout(timer);reject(e)});
   proc.once('close',code=>{clearTimeout(timer);clearTimeout(shutdownTimer);if(!done)reject(Error('Chrome exited '+code+' '+err.slice(-1000)));else if(restartMode)resolve(resultBody)});
  });
  assert.equal(result,'PASS');
  console.log(restartMode?'Local browser process '+phase+' PASS':(localModeTest?'Local UI reload and lifecycle PASS':'Chromium lifecycle PASS')+', window width '+width);
 }
 }
}finally{await new Promise(r=>server.close(r));loopback?.close();restoreTarget?.close();rmSync(root,{recursive:true,force:true})}

