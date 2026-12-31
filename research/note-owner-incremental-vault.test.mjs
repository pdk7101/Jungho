// IEUM INVEST — 박정호 / AI 보조 이음. New incremental candidate only, no legacy rerun.
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync,statSync,readFileSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {openResearchIncrementalNoteVault} from './note-owner-incremental-vault.mjs';
const FLAGS={syntheticOnly:true,sandboxAuthorized:true};
const noFetch=globalThis.fetch;let network=0;globalThis.fetch=()=>{network++;throw Error('NETWORK_FORBIDDEN')};
after(()=>{globalThis.fetch=noFetch;assert.equal(network,0)});
const memo=(i,body='synthetic unique private body')=>({id:'fixture-'+i,title:'Synthetic journal '+i,body,category:'memo',createdAt:'2026-12-30T00:00:00.000Z'});
const save=(note,rev=0,life)=>({action:'save',args:{note,expectedRevision:rev,...(life===undefined?{}:{expectedLifecycleRevision:life})}});
const list=(args={})=>({action:'list',args}),detail=(i,rev=1,trash=false)=>({action:'detail',args:{id:'fixture-'+i,revision:rev,trash}});
const change=(i,action,rev,life,at)=>({action:'change',args:{id:'fixture-'+i,action,expectedNoteRevision:rev,expectedRevision:life,at}});
const status=(v,req,want)=>{const r=v.dispatch(req);assert.equal(r.status,want);return r};
function fixture(fn,opts={}){
 const dir=mkdtempSync(join(tmpdir(),'ieum-inc-test-')),path=join(dir,'v.sqlite'),db=new DatabaseSync(path),key=randomBytes(32),owner='opaque-fixture',opened=[];
 const open=(o={})=>{const v=openResearchIncrementalNoteVault(db,{...FLAGS,owner,key,...opts,...o});opened.push(v);return v};
 try{fn({dir,path,db,key,owner,open})}finally{for(const v of opened)v.close();key.fill(0);db.close();rmSync(dir,{recursive:true,force:true})}
}
const rows=(db,owner)=>['owner','head','revision'].map(s=>db.prepare('SELECT * FROM research_note_inc_'+s+' WHERE owner=? ORDER BY '+(s==='owner'?'generation':s==='head'?'locator':'locator,revision')).all(owner));
test('incremental journal maintains revisions, search, pagination, trash, restore and atomic confirmed empty',()=>fixture(({db,key,owner,path,dir,open})=>{
 assert.throws(()=>open(),/INCREMENTAL_OPEN_BLOCKED/);const v=open({initialize:true});
 for(let i=1;i<=22;i++)status(v,save(memo(i)),'LOCAL_NOTE_SAVED');
 assert.equal(status(v,list({page:1}),'NOTE_LIST_READY').items.length,20);assert.equal(status(v,list({page:2}),'NOTE_LIST_READY').items.length,2);
 const edited=memo(1,'synthetic body search needle');
 status(v,save(edited,1,1),'LOCAL_NOTE_SAVED');
 assert.equal(status(v,list({query:'needle'}),'NOTE_LIST_READY').items[0].id,edited.id);
 assert.equal(v.readRetainedRevision({id:edited.id,revision:1}).note.body,memo(1).body);
 assert.equal(status(v,detail(1,2),'NOTE_DETAIL_READY').note.body,edited.body);
 status(v,detail(1,1),'WAIT');
 status(v,change(1,'trash',2,1,'2026-12-30T01:00:00.000Z'),'TRASH_TRANSITION_READY');status(v,detail(1,2),'WAIT');
 assert.equal(status(v,detail(1,2,true),'NOTE_DETAIL_READY').note.body,edited.body);
 status(v,change(1,'restore',2,2,'2026-12-30T02:00:00.000Z'),'TRASH_TRANSITION_READY');
 status(v,change(1,'trash',2,3,'2026-12-30T03:00:00.000Z'),'TRASH_TRANSITION_READY');
 status(v,change(2,'trash',1,1,'2026-12-30T01:00:00.000Z'),'TRASH_TRANSITION_READY');
 const targets=status(v,{action:'targets',args:{}},'TRASH_TARGETS_READY').targets;assert.equal(targets.length,2);
 const before=rows(db,owner);status(v,{action:'empty',args:{targets:targets.slice(1),confirmed:true,at:'2026-12-30T04:00:00.000Z'}},'WAIT');assert.deepEqual(rows(db,owner),before);
 // Failure after first purge must roll back both histories and metadata.
 db.exec("CREATE TRIGGER fail_second BEFORE UPDATE ON research_note_inc_head WHEN (SELECT count(*) FROM research_note_inc_revision WHERE owner=NEW.owner)=20 BEGIN SELECT RAISE(ABORT,'fixture'); END");
 status(v,{action:'empty',args:{targets,confirmed:true,at:'2026-12-30T04:00:00.000Z'}},'WAIT');assert.deepEqual(rows(db,owner),before);
 db.exec('DROP TRIGGER fail_second');
 status(v,{action:'empty',args:{targets,confirmed:true,at:'2026-12-30T04:00:00.000Z'}},'TRASH_EMPTIED');
 assert.equal(v.readRetainedRevision({id:edited.id,revision:1}).status,'WAIT');status(v,save(memo(1)),'WAIT');
 assert.equal(status(v,list(),'NOTE_LIST_READY').total,20);
 v.close();const otherDb=new DatabaseSync(path),reopen=openResearchIncrementalNoteVault(otherDb,{...FLAGS,owner,key});
 try{assert.equal(status(reopen,list(),'NOTE_LIST_READY').total,20);assert.equal(status(reopen,detail(3),'NOTE_DETAIL_READY').note.body,memo(3).body);status(reopen,save(memo(1)),'WAIT');
  status(reopen,change(3,'trash',1,1,'2026-12-30T01:00:00.000Z'),'TRASH_TRANSITION_READY');
  const purge={action:'purge',args:{id:'fixture-3',expectedRevision:2,expectedNoteRevision:1,at:'2026-12-30T02:00:00.000Z',confirmed:false}};
  status(reopen,purge,'WAIT');status(reopen,{...purge,args:{...purge.args,confirmed:true}},'TRASH_PURGED');
  assert.equal(reopen.readRetainedRevision({id:'fixture-3',revision:1}).status,'WAIT');status(reopen,save(memo(3)),'WAIT');
 }finally{reopen.close();otherDb.close()}
 for(const file of readdirSync(dir)){const bytes=readFileSync(join(dir,file));for(const value of [edited.id,edited.title,edited.body,memo(1).body,key,key.toString('hex')])assert.equal(bytes.includes(value),false)}
}));
test('individual edit updates only target head, new revision and ledger; stale and injected failures preserve every row',()=>fixture(({db,open,owner,key,path})=>{
 const a=open({initialize:true}),otherDb=new DatabaseSync(path),b=openResearchIncrementalNoteVault(otherDb,{...FLAGS,owner,key});
 try{
  status(a,save(memo(1)),'LOCAL_NOTE_SAVED');status(a,save(memo(2)),'LOCAL_NOTE_SAVED');
  const before=rows(db,owner);
  status(b,save(memo(1,'updated'),1,1),'LOCAL_NOTE_SAVED');const next=rows(db,owner);
  assert.equal(next[1].filter((r,i)=>r.generation!==before[1][i].generation).length,1);
  assert.equal(next[2].length,before[2].length+1);
  for(const r of before[2])assert.deepEqual(next[2].find(x=>x.locator===r.locator&&x.revision===r.revision),r);
  status(a,save(memo(1,'stale'),1,1),'WAIT');assert.deepEqual(rows(db,owner),next);
  db.exec("CREATE TRIGGER fail_head BEFORE UPDATE ON research_note_inc_head BEGIN SELECT RAISE(ABORT,'fixture'); END");
  status(a,save(memo(1,'write rollback'),2,1),'WAIT');assert.deepEqual(rows(db,owner),next);
  db.exec('DROP TRIGGER fail_head');status(a,save(memo(1,'retry'),2,1),'LOCAL_NOTE_SAVED');
  assert.equal(status(a,detail(1,3),'NOTE_DETAIL_READY').note.body,'retry');
 }finally{b.close();otherDb.close()}
}));
test('opaque owner isolation, wrong key, ciphertext substitution/tamper and conservative capacity',()=>fixture(({db,open,owner,key})=>{
 const a=open({initialize:true}),b=open({initialize:true,owner:'other-opaque'});
 status(a,save(memo(1)),'LOCAL_NOTE_SAVED');status(b,save(memo(1,'other body')),'LOCAL_NOTE_SAVED');
 assert.throws(()=>open({key:randomBytes(32)}),/INCREMENTAL_OPEN_BLOCKED/);
 assert.throws(()=>open({initialize:true}),/INCREMENTAL_OPEN_BLOCKED/);
 const [aRev]=rows(db,owner)[2],[bRev]=rows(db,'other-opaque')[2];
 db.prepare('UPDATE research_note_inc_revision SET iv=?,tag=?,data=? WHERE owner=? AND locator=? AND revision=?').run(aRev.iv,aRev.tag,aRev.data,bRev.owner,bRev.locator,bRev.revision);
 status(b,detail(1),'WAIT');status(b,save(memo(1,'should not hide tamper'),1,1),'WAIT');
 assert.equal(status(a,detail(1),'NOTE_DETAIL_READY').note.body,memo(1).body);
 const before=rows(db,owner);const huge=memo(2,'가'.repeat(18000));
 // independent smaller bounded owner, not a reinitialization of either previous vault
 const small=open({owner:'small-opaque',initialize:true,maxBytes:4096});status(small,save(memo(1)),'LOCAL_NOTE_SAVED');const smallBefore=rows(db,'small-opaque');
 status(small,save(huge),'WAIT');assert.deepEqual(rows(db,'small-opaque'),smallBefore);assert.deepEqual(rows(db,owner),before);
 const head=before[1][0],altered=Buffer.from(head.data);altered[0]^=1;
 db.prepare('UPDATE research_note_inc_head SET data=? WHERE owner=? AND locator=?').run(altered,owner,head.locator);
 status(a,list(),'WAIT');status(a,detail(1),'WAIT');
}));
function observe(db){
 const orig=db.prepare.bind(db);let values;
 const reset=()=>values={readRows:0,writeRows:0,readCipherBytes:0,writeCipherBytes:0,readStatements:0,writeStatements:0};
 reset();db.prepare=sql=>{
  const st=orig(sql);
  for(const method of ['get','all']){
   const f=st[method].bind(st);st[method]=(...args)=>{const result=f(...args),rs=method==='get'?(result?[result]:[]):result;
    values.readStatements++;values.readRows+=rs.length;values.readCipherBytes+=rs.reduce((s,r)=>s+(r.data?.byteLength??0),0);return result};
  }
  const run=st.run.bind(st);st.run=(...args)=>{const r=run(...args);values.writeStatements++;values.writeRows+=Number(r.changes);
   if(/^(INSERT INTO|UPDATE) research_note_inc_/.test(sql))values.writeCipherBytes+=Number(r.changes)*args[sql.startsWith('UPDATE')?3:sql.includes('inc_owner')?4:5].byteLength;
   return r};
  return st;
 };
 return {reset,result:()=>({...values}),restore:()=>{db.prepare=orig},size:()=>['owner','head','revision'].reduce((s,table)=>s+orig('SELECT coalesce(sum(length(data)),0) AS n FROM research_note_inc_'+table).get().n,0)};
}
test('measure identical bounded workload against previously verified full-snapshot resource baseline (no legacy test rerun)',()=>fixture(({db,open,path})=>{
 const v=open({initialize:true}),meter=observe(db);let notes=0,rev=1;const standard='합성 투자 일지 / synthetic memo. '.repeat(24),large='가'.repeat(18000);
 const sample=req=>{meter.reset();const cpu=process.cpuUsage(),t=performance.now();const r=v.dispatch(req);const used=process.cpuUsage(cpu);
  assert.notEqual(r.status,'WAIT');return {cpuMicros:used.user+used.system,elapsedMicros:Math.round((performance.now()-t)*1000),...meter.result()}};
 const agg=s=>({samples:s.length,...Object.fromEntries(Object.keys(s[0]).map(k=>[k,s.reduce((a,b)=>a+b[k],0)]))});
 const profiles=[];
 const read=()=>({list:agg(Array.from({length:5},()=>sample(list({page:1})))),detail:agg(Array.from({length:5},()=>sample(detail(1,rev))))});
 try{
  for(const n of [10,50,100]){
   while(notes<n){status(v,save(memo(++notes,standard)),'LOCAL_NOTE_SAVED')}
   const before={cipherBytes:meter.size(),dbFileBytes:statSync(path).size},q=read(),e=[];
   for(let i=0;i<3;i++){e.push(sample(save(memo(1,standard+' revision '+(rev+1)),rev,1)));rev++}
   profiles.push({notes,historyRevisions:notes+rev-1-3,before,...q,edit:agg(e)});
  }
  while(notes<116)status(v,save(memo(++notes,large)),'LOCAL_NOTE_SAVED');
  const stress={notes,cipherBytes:meter.size(),dbFileBytes:statSync(path).size,...read()};
  const old=[14523,73589,146387];
  for(let i=0;i<profiles.length;i++){const p=profiles[i];
   assert.equal(p.list.readRows,p.list.samples*(p.notes+1));assert.equal(p.detail.readRows,p.detail.samples*3);
   assert.equal(p.edit.writeRows,p.edit.samples*3);assert.equal(p.edit.readRows,p.edit.samples*3);
   assert.equal(p.list.writeRows,0);assert.equal(p.detail.writeRows,0);
   assert.ok(p.list.readCipherBytes/p.list.samples<old[i]);assert.ok(p.detail.readCipherBytes/p.detail.samples<old[i]);assert.ok(p.edit.writeCipherBytes/p.edit.samples<old[i]);
  }
  assert.ok(stress.list.readCipherBytes/stress.list.samples<1021559);assert.ok(stress.detail.readCipherBytes/stress.detail.samples<1021559);
  console.log('INCREMENTAL_RESOURCE_EVIDENCE '+JSON.stringify({schema:'ieum-note-incremental-resource-v1',standardBodyBytes:Buffer.byteLength(standard),largeBodyBytes:Buffer.byteLength(large),profiles,stress,providerCalls:network}));
 }finally{meter.restore()}
}));
