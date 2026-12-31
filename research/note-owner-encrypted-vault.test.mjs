// IEUM INVEST — 박정호 / AI 보조 이음. New durable vault acceptance only, synthetic offline.
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync,readFileSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {openResearchOwnerNoteVault} from './note-owner-encrypted-vault.mjs';

const FLAGS={syntheticOnly:true,sandboxAuthorized:true};
const note={id:'private-fixture-unique',title:'synthetic private title unique',body:'synthetic private body unique',category:'memo',createdAt:'2026-12-30T00:00:00.000Z'};
const save=(n=note,expectedRevision=0,expectedLifecycleRevision)=>({action:'save',args:{note:n,expectedRevision,...(expectedLifecycleRevision?{expectedLifecycleRevision}:{})}});
const list={action:'list',args:{}},detail={action:'detail',args:{id:note.id,revision:1}};
const trash={action:'change',args:{id:note.id,action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2026-12-30T01:00:00.000Z'}};
const realFetch=globalThis.fetch;let network=0;globalThis.fetch=()=>{network++;throw Error('NETWORK_FORBIDDEN')};after(()=>{globalThis.fetch=realFetch;assert.equal(network,0)});
function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'ieum-owner-vault-')),path=join(dir,'vault.sqlite');
 const db=new DatabaseSync(path),key=randomBytes(32),owner='opaque-fixture-a';
 const open=(opts={})=>openResearchOwnerNoteVault(db,{...FLAGS,owner,key,...opts});
 try{fn({dir,path,db,key,owner,open})}finally{key.fill(0);db.close();rmSync(dir,{recursive:true,force:true})}
}
const row=(db,owner)=>db.prepare('SELECT * FROM research_owner_note_vault WHERE owner=?').get(owner);
test('durable encrypted file survives independent process restart, preserving history and trash; no plaintext on disk',()=>fixture(({dir,path,db,key,owner,open})=>{
 const v=open({initialize:true});try{
  assert.equal(v.dispatch(save()).status,'LOCAL_NOTE_SAVED');
  assert.equal(v.dispatch(trash).status,'TRASH_TRANSITION_READY');
  assert.equal(v.dispatch({action:'change',args:{...trash.args,action:'restore',expectedRevision:2,at:'2026-12-30T02:00:00.000Z'}}).status,'TRASH_TRANSITION_READY');
  const edited={...note,body:'synthetic revision two unique'};
  assert.equal(v.dispatch(save(edited,1,3)).status,'LOCAL_NOTE_SAVED');
  assert.equal(v.dispatch({...trash,args:{...trash.args,expectedRevision:3,expectedNoteRevision:2,at:'2026-12-30T03:00:00.000Z'}}).status,'TRASH_TRANSITION_READY');
 }finally{v.close()}
 const version=row(db,owner).revision;assert.equal(version,5);
 const child=spawnSync(process.execPath,['--input-type=module','-e',`
  import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
  import {createDecipheriv} from 'node:crypto';import assert from 'node:assert/strict';import {openResearchOwnerNoteVault} from './research/note-owner-encrypted-vault.mjs';
  const input=JSON.parse(readFileSync(0,'utf8')),db=new DatabaseSync(input.path),key=Buffer.from(input.key,'hex');
  const v=openResearchOwnerNoteVault(db,{syntheticOnly:true,sandboxAuthorized:true,owner:input.owner,key});
  try{
   assert.equal(v.dispatch({action:'list',args:{}}).total,0);
   assert.equal(v.dispatch({action:'list',args:{trash:true}}).total,1);
   const r=v.dispatch({action:'detail',args:{id:input.id,revision:2,trash:true}});
   assert.equal(r.note.body,input.edited);
   const row=db.prepare('SELECT * FROM research_owner_note_vault WHERE owner=?').get(input.owner);
   const c=createDecipheriv('aes-256-gcm',key,row.iv);c.setAAD(Buffer.from(JSON.stringify(['IEUM_OWNER_VAULT_V1',input.owner,row.revision])));c.setAuthTag(row.tag);
   const plain=JSON.parse(Buffer.concat([c.update(row.data),c.final()]).toString('utf8'));
   const records=JSON.parse(JSON.parse(JSON.parse(plain.payload).base.payload).untimed.payload).records;
   assert.deepEqual(records.map(x=>[x.revision,x.note.body]),[[1,input.body],[2,input.edited]]);
  }finally{v.close();key.fill(0);db.close()}
 `],{input:JSON.stringify({path,owner,key:key.toString('hex'),id:note.id,body:note.body,edited:'synthetic revision two unique'}),encoding:'utf8'});
 assert.equal(child.status,0,'independent process must recover both encrypted revisions');
 for(const name of readdirSync(dir)){
  const bytes=readFileSync(join(dir,name));
  for(const value of [note.id,note.title,note.body,'synthetic revision two unique',key,key.toString('hex')])assert.equal(bytes.includes(value),false);
 }
 assert.equal(row(db,owner).revision,version);
}));
test('explicit provision only; incorrect key, missing owner, duplicate initialization and closed vault fail closed',()=>fixture(({db,owner,open})=>{
 assert.throws(()=>open(),/VAULT_OPEN_BLOCKED/);
 const v=open({initialize:true});try{
  assert.equal(v.dispatch(save()).status,'LOCAL_NOTE_SAVED');const before=row(db,owner);
  assert.throws(()=>open({initialize:true}),/VAULT_OPEN_BLOCKED/);
  assert.throws(()=>open({key:randomBytes(32)}),/VAULT_OPEN_BLOCKED/);
  assert.throws(()=>open({owner:'missing-owner'}),/VAULT_OPEN_BLOCKED/);
  assert.throws(()=>open({syntheticOnly:false}),/VAULT_CONFIGURATION/);
  assert.deepEqual(row(db,owner),before);
  v.close();assert.equal(v.dispatch(detail).status,'WAIT');
 }finally{v.close()}
}));
test('owner and revision authenticated even with same fixture key; tampering does not overwrite ciphertext',()=>fixture(({db,owner,open})=>{
 const a=open({initialize:true}),b=open({initialize:true,owner:'opaque-fixture-b'});
 try{
  assert.equal(a.dispatch(save()).status,'LOCAL_NOTE_SAVED');assert.equal(b.dispatch(list).total,0);
  const aa=row(db,owner),bb=row(db,'opaque-fixture-b');
  db.prepare('UPDATE research_owner_note_vault SET revision=?,iv=?,tag=?,data=? WHERE owner=?').run(aa.revision,aa.iv,aa.tag,aa.data,bb.owner);
  assert.equal(b.dispatch(list).status,'WAIT');assert.equal(b.dispatch(save()).status,'WAIT');
  db.prepare('UPDATE research_owner_note_vault SET revision=? WHERE owner=?').run(aa.revision+1,owner);
  assert.equal(a.dispatch(list).status,'WAIT');
  db.prepare('UPDATE research_owner_note_vault SET revision=? WHERE owner=?').run(aa.revision,owner);
  const altered=Buffer.from(aa.data);altered[0]^=1;
  db.prepare('UPDATE research_owner_note_vault SET data=? WHERE owner=?').run(altered,owner);
  assert.equal(a.dispatch(save()).status,'WAIT');
  assert.deepEqual(Buffer.from(row(db,owner).data),altered);
 }finally{a.close();b.close()}
}));
test('concurrent independent connections preserve latest state; stale requests and reads do not rewrite',()=>fixture(({path,db,key,owner,open})=>{
 const a=open({initialize:true}),db2=new DatabaseSync(path),b=openResearchOwnerNoteVault(db2,{...FLAGS,owner,key});
 try{
  assert.equal(a.dispatch(save()).status,'LOCAL_NOTE_SAVED');const before=row(db,owner);
  assert.equal(b.dispatch(save()).status,'WAIT');assert.equal(b.dispatch(detail).note.body,note.body);
  assert.deepEqual(row(db,owner),before);
  assert.equal(b.dispatch(trash).status,'TRASH_TRANSITION_READY');
  assert.equal(a.dispatch(list).total,0);assert.equal(row(db,owner).revision,before.revision+1);
 }finally{a.close();b.close();db2.close()}
}));
test('quota and injected disk write failure leave prior durable state unchanged',()=>fixture(({db,owner,open})=>{
 const v=open({initialize:true,maxBytes:4096});try{
  assert.equal(v.dispatch(save()).status,'LOCAL_NOTE_SAVED');const before=row(db,owner);
  const huge={...note,id:'large-fixture',body:'x'.repeat(8000)};
  const denied=v.dispatch(save(huge));assert.equal(denied.reason,'VAULT_CAPACITY');
  assert.deepEqual(row(db,owner),before);
  db.exec("CREATE TRIGGER fail_vault BEFORE UPDATE ON research_owner_note_vault BEGIN SELECT RAISE(ABORT,'synthetic write failure'); END");
  assert.equal(v.dispatch(trash).status,'WAIT');assert.deepEqual(row(db,owner),before);
  db.exec('DROP TRIGGER fail_vault');assert.equal(v.dispatch(detail).note.body,note.body);
  assert.equal(v.dispatch(trash).status,'TRASH_TRANSITION_READY');
 }finally{v.close()}
}));
