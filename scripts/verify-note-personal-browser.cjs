// IEUM INVEST — 박정호 / AI assistance 이음. Offline browser acceptance; no external requests.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright-core');
const root=path.resolve(__dirname,'../research');
const canonical='https://pdk7101.github.io/Jungho/research/note-ui-preview.html';
const preview='https://jungho-v17-preview.pages.dev/research/note-ui-preview.html';
const password='offline-test-only-2026';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
 const setup=async()=>{const context=await browser.newContext();await context.route('**/*',async route=>{
  const u=new URL(route.request().url()),name=u.pathname.split('/').pop();
  if(!/^(note-[a-z0-9-]+\.(mjs|html)|invest-note\.mjs)$/.test(name)||!fs.existsSync(path.join(root,name)))return route.abort();
  return route.fulfill({body:fs.readFileSync(path.join(root,name)),contentType:name.endsWith('.mjs')?'text/javascript':'text/html'});
 });const page=await context.newPage();page.on('dialog',d=>d.accept());return {context,page}};
 const {context,page}=await setup();
 const waitText=async(p,selector,text)=>p.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[selector,text]);
 await page.goto(canonical+'?storage=personal');await waitText(page,'#status','0개 노트');
 await page.selectOption('#draftCategory','매매 일지');await page.fill('#draftInstrument','US:US:SCHD');await page.fill('#draftTitle','단위시험 기록');await page.fill('#draftBody','오프라인 합성 데이터');await page.click('#save');await waitText(page,'#draftStatus','투자일지 저장 완료');
 await page.reload();await waitText(page,'#status','1개 노트');await page.getByRole('button',{name:/단위시험 기록/}).click();await waitText(page,'#body','오프라인 합성 데이터');
 await page.click('#edit');await page.fill('#draftTitle','수정 시험');await page.click('#save');await waitText(page,'#draftStatus','저장 완료');
 await page.getByRole('button',{name:/수정 시험/}).click();await page.click('#remove');await waitText(page,'#status','0개 노트');await page.click('#trashToggle');await waitText(page,'#status','1개 노트');await page.getByRole('button',{name:/수정 시험/}).click();await page.click('#restore');await waitText(page,'#status','0개 노트');await page.click('#trashToggle');await waitText(page,'#status','1개 노트');
 const backup=await page.evaluate(async password=>{
  const {openPersonalNoteDB,openLocalNoteDB}=await import('./note-local-db.mjs');
  const {createLocalNoteTransport}=await import('./note-local-ui-transport.mjs');
  const {createLocalBackupClient}=await import('./note-local-backup-client.mjs');
  const {decryptLocalSnapshot}=await import('./note-local-backup-crypto.mjs');
  const {saveLocalNote}=await import('./note-local-store.mjs');
  const db=await openPersonalNoteDB({indexedDB,origin:location.origin,personalOnly:true}), research=await openLocalNoteDB({indexedDB,syntheticOnly:true});
  const client=createLocalBackupClient(db,{personalOnly:true});
  let blocked=0;for(const [d,flags] of [[db,{syntheticOnly:true}],[research,{personalOnly:true}],[db,{personalOnly:true,syntheticOnly:true}]]){try{createLocalNoteTransport(d,flags)}catch{blocked++}}
  const crossWrite=await saveLocalNote(db,{syntheticOnly:true,note:{id:'blocked',title:'blocked',body:'blocked',createdAt:new Date().toISOString(),category:'memo'},expectedRevision:0});
  const r=await client.download({password,confirmed:true});const envelope=JSON.parse(r.text);
  const cross=await decryptLocalSnapshot({envelope,password,syntheticOnly:true});
  const wrong=await client.inspect({file:new File([r.text],r.filename),password:'wrong-password-only'});
  const occupied=await client.restore({file:new File([r.text],r.filename),password,confirmed:true});
  db.close();research.close();return {r,blocked,crossWrite:crossWrite.status,cross:cross.status,wrong:wrong.status,occupied:occupied.status,format:envelope.format};
 },password);
 assert.equal(backup.blocked,3);assert.equal(backup.crossWrite,'WAIT');assert.equal(backup.cross,'WAIT');assert.equal(backup.wrong,'WAIT');assert.equal(backup.occupied,'WAIT');assert.equal(backup.format,'IEUM_PERSONAL_NOTE_ENCRYPTED_V1');
 const second=await setup();await second.page.goto(canonical+'?storage=personal');await waitText(second.page,'#status','0개 노트');
 const restored=await second.page.evaluate(async ({backup,password})=>{
  const {openPersonalNoteDB}=await import('./note-local-db.mjs');const {createLocalBackupClient}=await import('./note-local-backup-client.mjs');const db=await openPersonalNoteDB({indexedDB,origin:location.origin,personalOnly:true});const client=createLocalBackupClient(db,{personalOnly:true});
  const file=new File([backup.r.text],backup.r.filename);const inspected=await client.inspect({file,password});const restored=await client.restore({file,password,confirmed:true});db.close();return {inspected,restored};
 },{backup,password});assert.equal(restored.inspected.count,1);assert.equal(restored.restored.status,'TRASH_RESTORE_READY');
 await second.page.reload();await waitText(second.page,'#status','1개 노트');await second.page.getByRole('button',{name:/수정 시험/}).click();await second.page.click('#remove');await waitText(second.page,'#status','0개 노트');await second.page.click('#trashToggle');await waitText(second.page,'#status','1개 노트');await second.page.getByRole('button',{name:/수정 시험/}).click();await second.page.click('#purge');await waitText(second.page,'#status','0개 노트');
 await page.goto(preview+'?storage=personal');await waitText(page,'#draftStatus','저장하지 않았습니다');assert.equal(await page.locator('#save').isDisabled(),true);
 await page.goto(preview+'?storage=local');await waitText(page,'#status','0개 노트');await page.fill('#draftTitle','합성 기록');await page.fill('#draftBody','합성 내용');await page.click('#save');await waitText(page,'#draftStatus','모의 노트 저장 완료');
 await page.goto(canonical+'?storage=personal');await waitText(page,'#status','1개 노트');assert.equal(await page.getByRole('button',{name:/수정 시험/}).count(),1);
 await second.context.close();await context.close();console.log('PASS: offline Chromium personal CRUD/reload/trash/restore/purge, encrypted backup, origin and namespace isolation');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
