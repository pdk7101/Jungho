import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createCipheriv,hkdfSync,createHmac} from 'node:crypto';
import {schema,createD1NoteStorage} from './d1-storage.mjs';
import {createNoteCrypto,createNoteProvisionCrypto} from './crypto.mjs';
// Local SQLite transaction emulator of D1 binding contract, not a deployed D1 runtime.
function binding(db){
 return {prepare(sql){return {bind(...args){return {sql,args:args.map(a=>a instanceof ArrayBuffer?new Uint8Array(a):a)}}}},async batch(stmts){
  db.exec('BEGIN IMMEDIATE');try{
   const out=stmts.map(({sql,args})=>{const p=db.prepare(sql);return {success:true,results:/^SELECT/.test(sql)?p.all(...args):(p.run(...args),[])}});
   db.exec('COMMIT');return out;
  }catch(e){db.exec('ROLLBACK');throw e}
 }};
}
async function fixture(){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');schema.forEach(s=>db.exec(s));
 const owner='fixture-owner',key=randomBytes(32),c=await createNoteCrypto(owner,key),a=createD1NoteStorage(binding(db),{owner,syntheticOnly:true}),b=createD1NoteStorage(binding(db),{owner,syntheticOnly:true}),loc=await c.locator('fixture-note');
 await a.provision(await c.seal('owner','',0,{heads:0,revisions:0,bytes:0}));
 async function edit(store,expectedGeneration,expectedHeadGeneration,rev,body){
  return store.commit({expectedGeneration,expectedHeadGeneration,locator:loc,ledger:await c.seal('owner','',expectedGeneration+1,{heads:1,revisions:rev,bytes:body.length}),head:await c.seal('head',loc,expectedHeadGeneration+1,{revision:rev}),appendRevision:{revision:rev,...await c.seal('revision',loc,rev,{body})}});
 }
 return {db,owner,key,c,a,b,loc,edit};
}
test('WebCrypto reads verified Node vault format and matching locator',async()=>{
 const owner='fixture-owner',key=randomBytes(32),c=await createNoteCrypto(owner,key),derive=label=>hkdfSync('sha256',key,Buffer.from(owner),Buffer.from('IEUM_NOTE_INC_V1:'+label),32);
 const loc=createHmac('sha256',derive('locator')).update('fixture-note').digest('hex');
 assert.equal(await c.locator('fixture-note'),loc);
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',derive('encryption'),iv);cipher.setAAD(Buffer.from(JSON.stringify(['IEUM_NOTE_INC_V1','revision',owner,loc,1])));
 const data=Buffer.concat([cipher.update(JSON.stringify({body:'fixture'})),cipher.final()]);
 const box={iv,data,tag:cipher.getAuthTag()};
 assert.deepEqual(await c.open('revision',loc,1,box),{body:'fixture'});
 await assert.rejects(c.open('revision',loc,2,box));
 await assert.rejects((await createNoteCrypto('other-owner',key)).open('revision',loc,1,box));
 await assert.rejects((await createNoteCrypto(owner,randomBytes(32))).open('revision',loc,1,box));
});
test('two independent sessions see same committed record and reject stale writes',async()=>{
 const f=await fixture();try{
  assert.equal((await f.a.read()).ledger.generation,0);
  await f.edit(f.a,0,0,1,'fixture-first');
  const fromB=await f.b.read({locator:f.loc,revision:1});
  assert.equal(fromB.ledger.generation,1);
  assert.deepEqual(await f.c.open('revision',f.loc,1,fromB.revision),{body:'fixture-first'});
  const outcomes=await Promise.allSettled([f.edit(f.a,1,1,2,'fixture-a'),f.edit(f.b,1,1,2,'fixture-b')]);
  assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);
  const latest=await f.b.read({locator:f.loc,revision:2});
  assert.equal(latest.ledger.generation,2);
  assert.match((await f.c.open('revision',f.loc,2,latest.revision)).body,/^fixture-[ab]$/);
  assert.equal(f.db.prepare('SELECT count(*) n FROM ieum_note_sync_revision').get().n,2);
  assert.equal(f.db.prepare('SELECT count(*) n FROM ieum_note_sync_guard').get().n,0);
  assert.equal(JSON.stringify(f.db.prepare('SELECT * FROM ieum_note_sync_revision').all()).includes('fixture-first'),false);
 }finally{f.db.close()}
});
test('failed revision insert rolls back head and ledger',async()=>{
 const f=await fixture();try{
  await f.edit(f.a,0,0,1,'initial');
  await assert.rejects(f.edit(f.b,1,1,1,'duplicate'));
  const read=await f.a.read({locator:f.loc,revision:1});
  assert.equal(read.ledger.generation,1);assert.equal(read.head.generation,1);
  assert.deepEqual(await f.c.open('revision',f.loc,1,read.revision),{body:'initial'});
  assert.equal(f.db.prepare('SELECT count(*) n FROM ieum_note_sync_guard').get().n,0);
 }finally{f.db.close()}
});
test('owner isolation and explicit provisioning, no automatic fallback',async()=>{
 const f=await fixture();try{
  const x=createD1NoteStorage(binding(f.db),{owner:'second',syntheticOnly:true});
  await assert.rejects(x.read());await f.edit(f.a,0,0,1,'private');
  await assert.rejects(x.read({locator:f.loc,revision:1}));
  assert.throws(()=>createD1NoteStorage(binding(f.db),{owner:'second'}));
  await assert.rejects(f.a.provision(await f.c.seal('owner','',0,{})));
 }finally{f.db.close()}
});
test('purge is atomic, requires expected count and preserves encrypted head',async()=>{
 const f=await fixture();try{
  await f.edit(f.a,0,0,1,'initial');
  const args={expectedGeneration:1,expectedHeadGeneration:1,locator:f.loc,ledger:await f.c.seal('owner','',2,{heads:1,revisions:0,bytes:0}),head:await f.c.seal('head',f.loc,2,{state:'PURGED'})};
  await assert.rejects(f.b.commit({...args,purgeCount:2}));
  assert.ok((await f.a.read({locator:f.loc,revision:1})).revision);
  await f.b.commit({...args,purgeCount:1});
  const r=await f.a.read({locator:f.loc,revision:1});assert.equal(r.ledger.generation,2);assert.equal(r.revision,undefined);
  assert.deepEqual(await f.c.open('head',f.loc,2,r.head),{state:'PURGED'});
 }finally{f.db.close()}
});

import {createCloudNoteController} from './controller.mjs';
test('controller session sync: create, edit, stale revision, trash and restore',async()=>{
 const f=await fixture();try{
  const A=createCloudNoteController({storage:f.a,codec:f.c,syntheticOnly:true}),B=createCloudNoteController({storage:f.b,codec:f.c,syntheticOnly:true});
  const note={id:'fixture-note',title:'fixture title',body:'first note',category:'memo',createdAt:'2027-01-01T00:00:00.000Z'};
  assert.equal((await A.save({note,expectedRevision:0})).status,'LOCAL_NOTE_SAVED');
  assert.equal((await B.detail({id:note.id,revision:1})).note.body,'first note');
  assert.equal((await B.save({note:{...note,body:'edited on second session'},expectedRevision:1,expectedLifecycleRevision:1})).status,'LOCAL_NOTE_SAVED');
  assert.equal((await A.save({note,expectedRevision:1,expectedLifecycleRevision:1})).status,'WAIT');
  assert.equal((await A.detail({id:note.id,revision:2})).note.body,'edited on second session');
  assert.equal((await A.change({id:note.id,action:'trash',expectedRevision:1,expectedNoteRevision:2,at:'2027-01-01T00:01:00.000Z'})).status,'TRASH_TRANSITION_READY');
  assert.equal((await B.detail({id:note.id,revision:2})).status,'WAIT');
  assert.equal((await B.detail({id:note.id,revision:2,trash:true})).lifecycleRevision,2);
  assert.equal((await B.change({id:note.id,action:'restore',expectedRevision:2,expectedNoteRevision:2,at:'2027-01-01T00:02:00.000Z'})).status,'TRASH_TRANSITION_READY');
  assert.equal((await A.detail({id:note.id,revision:2})).lifecycleRevision,3);
 }finally{f.db.close()}
});
test('controller list, body search, targets, confirmed purge and tombstone',async()=>{
 const f=await fixture();try{
  const A=createCloudNoteController({storage:f.a,codec:f.c,syntheticOnly:true}),B=createCloudNoteController({storage:f.b,codec:f.c,syntheticOnly:true});
  const note={id:'fixture-note',title:'fixture title',body:'unique search phrase',category:'memo',createdAt:'2027-01-01T00:00:00.000Z'};
  assert.equal((await A.save({note,expectedRevision:0})).status,'LOCAL_NOTE_SAVED');
  assert.equal((await B.list({})).items[0].title,note.title);
  assert.equal((await B.list({query:'search phrase'})).total,1);
  assert.equal((await A.list({query:'unmatched'})).total,0);
  assert.equal((await A.change({id:note.id,action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2027-01-01T00:01:00.000Z'})).status,'TRASH_TRANSITION_READY');
  assert.equal((await B.list({})).total,0);
  assert.equal((await B.list({trash:true})).total,1);
  const target=(await B.targets()).targets[0];
  assert.equal((await B.purge({...target,at:'2027-01-01T00:02:00.000Z',confirmed:false})).status,'WAIT');
  assert.equal((await B.purge({...target,at:'2027-01-01T00:02:00.000Z',confirmed:true})).status,'TRASH_PURGED');
  assert.equal((await A.list({trash:true})).total,0);
  assert.equal((await A.save({note,expectedRevision:0})).status,'WAIT');
 }finally{f.db.close()}
});
import {createCloudOwnerBoundary} from './owner-boundary.mjs';
import portfolioWorker from '../../private-portfolio-sync-worker.js';
test('actual owner authentication gates synthetic cloud controller requests',async()=>{
 const f=await fixture();try{
  const controller=createCloudNoteController({storage:f.a,codec:f.c,syntheticOnly:true});
  const env={PORTFOLIO_SYNC_TOKEN:randomBytes(32).toString('hex'),V17_PREVIEW_READ_TOKEN:randomBytes(32).toString('hex'),IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_CLOUD_RESEARCH_ENABLED:'true'};
  const boundary=createCloudOwnerBoundary({syntheticOnly:true,env,portfolioWorker,controller});
  const send=(action,args={},token=env.PORTFOLIO_SYNC_TOKEN,origin='https://pdk7101.github.io')=>boundary.handle(new Request('https://note-auth.invalid/owner/notes-research',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,args})}));
  const note={id:'fixture-note',title:'fixture',body:'authenticated',createdAt:'2027-01-01T00:00:00.000Z',category:'memo'};
  assert.equal((await send('save',{note,expectedRevision:0},env.V17_PREVIEW_READ_TOKEN)).status,401);
  assert.equal((await send('save',{note,expectedRevision:0},env.PORTFOLIO_SYNC_TOKEN,'https://invalid.example')).status,403);
  assert.equal((await f.a.read()).ledger.generation,0);
  assert.equal((await (await send('save',{note,expectedRevision:0,owner:'attacker'})).json()).status,'WAIT');
  assert.equal((await (await send('save',{note,expectedRevision:0})).json()).status,'LOCAL_NOTE_SAVED');
  assert.equal((await (await send('list')).json()).total,1);
  env.IEUM_NOTE_CLOUD_RESEARCH_ENABLED='false';
  assert.equal((await send('list')).status,403);
  assert.equal((await f.a.read()).ledger.generation,1);
 }finally{f.db.close()}
});

test('bulk empty is all-or-nothing, rejects stale selection and retains tombstones',async()=>{
 const f=await fixture();try{
  const A=createCloudNoteController({storage:f.a,codec:f.c,syntheticOnly:true}),B=createCloudNoteController({storage:f.b,codec:f.c,syntheticOnly:true});
  const at='2027-01-01T00:02:00.000Z';
  for(const id of ['one','two']){
   const note={id,title:id,body:'synthetic',category:'memo',createdAt:'2027-01-01T00:00:00.000Z'};
   assert.equal((await A.save({note,expectedRevision:0})).status,'LOCAL_NOTE_SAVED');
   assert.equal((await A.change({id,action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2027-01-01T00:01:00.000Z'})).status,'TRASH_TRANSITION_READY');
  }
  const {targets}=await B.targets(),base=(await f.a.read()).ledger.generation;
  assert.equal((await B.empty({targets,at,confirmed:false})).status,'WAIT');
  assert.equal((await B.empty({targets:targets.slice(0,1),at,confirmed:true})).status,'WAIT');
  assert.equal((await B.empty({targets:[targets[0],targets[0]],at,confirmed:true})).status,'WAIT');
  assert.equal((await B.empty({targets:[{...targets[0],expectedRevision:99},targets[1]],at,confirmed:true})).status,'WAIT');
  assert.equal((await B.empty({targets:Array.from({length:6},(_,i)=>({id:'x'+i})),at,confirmed:true})).reason,'BULK_LIMIT');
  assert.equal((await f.a.read()).ledger.generation,base);
  // Failure after a previous DELETE within the same SQL batch must rollback all writes.
  f.db.exec("CREATE TRIGGER bulk_failure BEFORE DELETE ON ieum_note_sync_revision WHEN (SELECT count(*) FROM ieum_note_sync_revision)=1 BEGIN SELECT RAISE(ABORT,'injected'); END");
  assert.equal((await B.empty({targets,at,confirmed:true})).status,'WAIT');
  assert.equal((await f.a.read()).ledger.generation,base);
  assert.equal((await A.targets()).count,2);
  assert.equal(f.db.prepare('SELECT count(*) n FROM ieum_note_sync_revision').get().n,2);
  f.db.exec('DROP TRIGGER bulk_failure');
  assert.equal((await B.empty({targets,at,confirmed:true})).status,'TRASH_EMPTIED');
  assert.equal((await f.a.read()).ledger.generation,base+1);
  assert.equal((await A.targets()).count,0);
  assert.equal(f.db.prepare('SELECT count(*) n FROM ieum_note_sync_revision').get().n,0);
  assert.equal(f.db.prepare('SELECT count(*) n FROM ieum_note_sync_head').get().n,2);
  assert.equal((await B.empty({targets,at,confirmed:true})).status,'WAIT');
 }finally{f.db.close()}
});
import {openSyntheticCloudRuntime,provisionSyntheticCloudVault} from './runtime.mjs';
test('trusted key provisioning is explicit, independent and read-only when reopening',async()=>{
 const db=new DatabaseSync(':memory:');try{
  db.exec('PRAGMA foreign_keys=ON');schema.forEach(sql=>db.exec(sql));
  const env={IEUM_NOTE_DB:binding(db),IEUM_NOTE_VAULT_OWNER:'runtime-fixture',IEUM_NOTE_VAULT_KEY_HEX:randomBytes(32).toString('hex'),PORTFOLIO_SYNC_TOKEN:randomBytes(32).toString('hex'),IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_CLOUD_RESEARCH_ENABLED:'true'};
  const args={env,portfolioWorker,syntheticOnly:true,sandboxAuthorized:true};
  await assert.rejects(openSyntheticCloudRuntime(args));
  assert.equal(db.prepare('SELECT count(*) n FROM ieum_note_sync_owner').get().n,0);
  await assert.rejects(provisionSyntheticCloudVault(args));
  await assert.rejects(provisionSyntheticCloudVault({...args,confirmEmpty:true,env:{...env,DB:env.IEUM_NOTE_DB}}));
  await assert.rejects(provisionSyntheticCloudVault({...args,confirmEmpty:true,env:{...env,PORTFOLIO_SYNC_TOKEN:env.IEUM_NOTE_VAULT_KEY_HEX}}));
  await assert.rejects(provisionSyntheticCloudVault({...args,confirmEmpty:true,env:{...env,V17_PREVIEW_READ_TOKEN:Buffer.from(env.IEUM_NOTE_VAULT_KEY_HEX,'hex').toString('base64url')}}));
  assert.equal(db.prepare('SELECT count(*) n FROM ieum_note_sync_owner').get().n,0);
  await provisionSyntheticCloudVault({...args,confirmEmpty:true});
  await assert.rejects(provisionSyntheticCloudVault({...args,confirmEmpty:true}));
  const original=db.prepare('SELECT * FROM ieum_note_sync_owner').get();
  const runtime=await openSyntheticCloudRuntime(args);
  const request=token=>new Request('https://note-auth.invalid/owner/notes-research',{method:'POST',headers:{Origin:'https://pdk7101.github.io',Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'list'})});
  assert.equal((await (await runtime.handle(request(env.PORTFOLIO_SYNC_TOKEN))).json()).status,'NOTE_LIST_READY');
  const oldToken=env.PORTFOLIO_SYNC_TOKEN;env.PORTFOLIO_SYNC_TOKEN=randomBytes(32).toString('hex');
  const recovered=await openSyntheticCloudRuntime(args);
  assert.equal((await recovered.handle(request(oldToken))).status,401);
  assert.equal((await (await recovered.handle(request(env.PORTFOLIO_SYNC_TOKEN))).json()).status,'NOTE_LIST_READY');
  await assert.rejects(openSyntheticCloudRuntime({...args,env:{...env,IEUM_NOTE_VAULT_KEY_HEX:randomBytes(32).toString('hex')}}));
  const priorKey=env.IEUM_NOTE_VAULT_KEY_HEX;env.IEUM_NOTE_VAULT_KEY_HEX=randomBytes(32).toString('hex');
  assert.equal((await recovered.handle(request(env.PORTFOLIO_SYNC_TOKEN))).status,503);env.IEUM_NOTE_VAULT_KEY_HEX=priorKey;
  env.PORTFOLIO_SYNC_TOKEN=priorKey;assert.equal((await recovered.handle(request(env.PORTFOLIO_SYNC_TOKEN))).status,503);
  assert.deepEqual(db.prepare('SELECT * FROM ieum_note_sync_owner').get(),original);
 }finally{db.close()}
});

test('provision-only codec preserves ledger format and exposes no locator or generic seal',async()=>{
 const owner='fixture-provision',key=randomBytes(32),value={heads:0,revisions:0,bytes:0};
 const provision=await createNoteProvisionCrypto(owner,key);
 assert.deepEqual(Object.keys(provision),['sealOwner']);
 const box=await provision.sealOwner(value),normal=await createNoteCrypto(owner,key);
 assert.deepEqual(await normal.open('owner','',0,box),value);
 await assert.rejects(normal.open('owner','',1,box));
 await assert.rejects((await createNoteCrypto('other-owner',key)).open('owner','',0,box));
 await assert.rejects((await createNoteCrypto(owner,randomBytes(32))).open('owner','',0,box));
});

import {planJournalSaveRequests} from '../note-sync-save-plan.mjs';
test('delta request integrates with encrypted controller and rejects replay',async()=>{
 const f=await fixture();try{
 const A=createCloudNoteController({storage:f.a,codec:f.c,syntheticOnly:true});
 const note={id:'fixture-note',title:'fixture',body:'base',category:'memo',createdAt:'2027-01-01T00:00:00.000Z'};
 assert.equal((await A.save({note,expectedRevision:0})).status,'LOCAL_NOTE_SAVED');
 const lifecycle={id:note.id,revision:1,status:'ACTIVE',changedAt:note.createdAt,deletedAt:null};
 const base={note,revision:1,lifecycle};
 const local={note:{...note,body:'synthetic changed'},revision:2,lifecycle};
 const p=planJournalSaveRequests({entries:[{id:note.id,base,local,remote:base}],syntheticOnly:true});
 assert.equal(p.requests.length,1);assert.equal(p.writeAuthorized,false);
 const args=p.requests[0].request.args;
 assert.equal((await A.save(args)).status,'LOCAL_NOTE_SAVED');
 assert.equal((await A.detail({id:note.id,revision:2})).note.body,'synthetic changed');
 assert.equal((await A.save(args)).status,'WAIT');
 assert.equal((await f.a.read()).ledger.generation,2);
 assert.equal(JSON.stringify(f.db.prepare('SELECT * FROM ieum_note_sync_revision').all()).includes('synthetic changed'),false);
 }finally{f.db.close()}
});

import {planConfirmedNewJournal} from '../note-sync-new-plan.mjs';
import {prepareNote as prepareSyncNote} from '../invest-note.mjs';
test('confirmed new request integrates with encrypted storage without duplicate or purged resurrection',async()=>{
 const f=await fixture();try{
 const A=createCloudNoteController({storage:f.a,codec:f.c,syntheticOnly:true}),B=createCloudNoteController({storage:f.b,codec:f.c,syntheticOnly:true});
 const note=prepareSyncNote({id:'new-sync-fixture',title:'fixture',body:'synthetic new private body',category:'memo',createdAt:'2027-01-01T00:00:00.000Z'}).note;
 const fresh={note,revision:1,lifecycle:{id:note.id,revision:1,status:'ACTIVE',changedAt:note.createdAt,deletedAt:null}};
 const p=planConfirmedNewJournal({entry:{id:note.id,local:fresh,remote:null,base:null},confirmation:{confirmed:true,id:note.id,direction:'upload',sourceRevision:1,note},syntheticOnly:true});
 assert.equal(p.status,'NEW_SAVE_PLAN_READY');assert.equal(p.writeAuthorized,false);
 const args=p.request.args;
 assert.equal((await A.save(args)).status,'LOCAL_NOTE_SAVED');
 assert.equal((await B.detail({id:note.id,revision:1})).note.body,note.body);
 assert.equal((await B.save(args)).status,'WAIT');
 assert.equal((await f.a.read()).ledger.generation,1);
 assert.equal(JSON.stringify(f.db.prepare('SELECT * FROM ieum_note_sync_revision').all()).includes(note.body),false);
 assert.equal((await A.change({id:note.id,action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2027-01-01T00:01:00.000Z'})).status,'TRASH_TRANSITION_READY');
 assert.equal((await B.save(args)).status,'WAIT');
 const target=(await B.targets()).targets[0];
 assert.equal((await B.purge({...target,at:'2027-01-01T00:02:00.000Z',confirmed:true})).status,'TRASH_PURGED');
 assert.equal((await A.save(args)).status,'WAIT');
 assert.equal((await f.a.read()).ledger.generation,3);
 }finally{f.db.close()}
});
