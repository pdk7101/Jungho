// IEUM INVEST — 박정호 / AI 보조 이음. New synthetic integration acceptance only.
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createResearchDurableOwnerNoteBoundary} from './note-owner-access-boundary.mjs';
import {openResearchOwnerNoteVault} from './note-owner-encrypted-vault.mjs';

const flags={syntheticOnly:true,sandboxAuthorized:true};
const token=()=>randomBytes(32).toString('hex');
const config=()=>({PORTFOLIO_SYNC_TOKEN:token(),V17_PREVIEW_READ_TOKEN:token(),KRX_QUOTE_TOKEN:token(),
 IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_OWNER_DURABLE_RESEARCH_ENABLED:'true',
 get DB(){throw Error('portfolio DB forbidden')},get US_SERVICE(){throw Error('provider forbidden')},get KRX_SERVICE(){throw Error('provider forbidden')}});
const endpoint='https://owner-note-test.invalid/owner/notes-research';
const note={id:'integrated-fixture',title:'synthetic durable title',body:'synthetic durable confidential body',category:'memo',createdAt:'2026-12-30T00:00:00.000Z'};
const save={action:'save',args:{note,expectedRevision:0}},list={action:'list',args:{}},detail={action:'detail',args:{id:note.id,revision:1}};
const realFetch=globalThis.fetch;let network=0;globalThis.fetch=()=>{network++;throw Error('NETWORK_FORBIDDEN')};
after(()=>{globalThis.fetch=realFetch;assert.equal(network,0)});
const request=(env,payload=list,{auth=env.PORTFOLIO_SYNC_TOKEN,origin='https://pdk7101.github.io',stream}={})=>new Request(endpoint,{method:'POST',
 headers:{Origin:origin,Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:stream??JSON.stringify(payload),...(stream?{duplex:'half'}:{})});
async function call(b,req,status=200){
 const response=await b.handle(req);assert.equal(response.status,status);assert.equal(response.headers.get('Cache-Control'),'no-store');
 return response.json();
}
async function denied(b,req,status){
 const result=await call(b,req,status);assert.equal(result.status,'WAIT');assert.equal(result.storageAuthorized,false);
 assert.equal(JSON.stringify(result).includes(note.body),false);
 return result;
}
async function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'ieum-durable-auth-')),path=join(dir,'vault.sqlite');
 const db=new DatabaseSync(path),owner='opaque-owner-a',key=randomBytes(32),env=config(),boundaries=[];
 const provision=(opts={})=>openResearchOwnerNoteVault(db,{...flags,owner,key,initialize:true,...opts}).close();
 const open=(opts={})=>{const b=createResearchDurableOwnerNoteBoundary({...flags,env,db,owner,key,...opts});boundaries.push(b);return b};
 try{await fn({db,owner,key,env,path,open,provision})}finally{
  for(const b of boundaries)b.close();key.fill(0);db.close();rmSync(dir,{recursive:true,force:true});
 }
}
const row=(db,owner)=>db.prepare('SELECT * FROM research_owner_note_vault WHERE owner=?').get(owner);
test('authenticated HTTP save and restart recover same encrypted owner record, with bearer rotation independent of vault key',()=>fixture(async({db,owner,key,env,path,open,provision})=>{
 provision();const b=open();const saved=await call(b,request(env,save));assert.equal(saved.status,'LOCAL_NOTE_SAVED');
 const before=row(db,owner);assert.equal(before.revision,1);b.close();
 const old=env.PORTFOLIO_SYNC_TOKEN;env.PORTFOLIO_SYNC_TOKEN=token();
 const reopenedDb=new DatabaseSync(path),reopened=open({db:reopenedDb});
 try{
  await denied(reopened,request(env,detail,{auth:old}),401);
  const r=await call(reopened,request(env,detail));assert.equal(r.note.body,note.body);
  for(const value of [env.PORTFOLIO_SYNC_TOKEN,key.toString('hex'),key.toString('base64'),owner])assert.equal(JSON.stringify(r).includes(value),false);
  assert.deepEqual(row(db,owner),before);
 }finally{reopened.close();reopenedDb.close()}
}));
test('both opt-ins required; unauthorized request cannot open unprovisioned storage; no memory fallback or implicit initialization',()=>fixture(async({db,env,open,provision})=>{
 const b=open();delete env.IEUM_NOTE_OWNER_DURABLE_RESEARCH_ENABLED;
 await denied(b,request(env,save),403);env.IEUM_NOTE_OWNER_DURABLE_RESEARCH_ENABLED='true';
 env.IEUM_NOTE_OWNER_RESEARCH_ENABLED='false';await denied(b,request(env,save),403);env.IEUM_NOTE_OWNER_RESEARCH_ENABLED='true';
 await denied(b,request(env,save,{auth:token()}),401);
 await denied(b,request(env,save,{auth:env.V17_PREVIEW_READ_TOKEN}),401);
 await denied(b,request(env,save,{origin:'https://jungho-v17-preview.pages.dev'}),403);
 await denied(b,request(env,save),503);
 assert.equal(db.prepare("SELECT count(*) n FROM sqlite_master WHERE name='research_owner_note_vault'").get().n,0);
 provision();assert.equal((await call(b,request(env,list))).total,0);
 assert.equal((await call(b,request(env,save))).status,'LOCAL_NOTE_SAVED');
}));
test('trusted owner mapping cannot be changed by HTTP payload or by a different owner bearer',()=>fixture(async({db,owner,key,env,open,provision})=>{
 provision();const otherOwner='opaque-owner-b',otherKey=randomBytes(32),otherEnv=config();provision({owner:otherOwner,key:otherKey});
 const a=open(),b=open({owner:otherOwner,key:otherKey,env:otherEnv});try{
  assert.equal((await call(a,request(env,save))).status,'LOCAL_NOTE_SAVED');const before=row(db,owner),otherBefore=row(db,otherOwner);
  await denied(b,request(otherEnv,detail,{auth:env.PORTFOLIO_SYNC_TOKEN}),401);
  for(const payload of [{...list,owner:otherOwner},{action:'list',args:{owner:otherOwner}},{action:'list',args:{key:otherKey.toString('hex')}}]){
   assert.equal((await call(a,request(env,payload))).status,'WAIT');
  }
  assert.equal((await call(b,request(otherEnv,list))).total,0);
  assert.deepEqual(row(db,owner),before);assert.deepEqual(row(db,otherOwner),otherBefore);
 }finally{otherKey.fill(0)}
}));
test('credential collisions blocked initially and after rotation; revocation during body read cannot commit',()=>fixture(async({db,owner,key,env,open,provision})=>{
 provision();const b=open(),before=row(db,owner),old=env.PORTFOLIO_SYNC_TOKEN;
 for(const v of [key.toString('hex'),key.toString('hex').toUpperCase(),key.toString('base64'),key.toString('base64url'),owner]){
  assert.throws(()=>open({env:Object.assign(config(),{PORTFOLIO_SYNC_TOKEN:v})}),/DURABLE_NOTE_CONFIGURATION/);
  env.PORTFOLIO_SYNC_TOKEN=v;await denied(b,request(env,save),403);
 }
 env.PORTFOLIO_SYNC_TOKEN=old;
 const stream=new ReadableStream({pull(c){env.PORTFOLIO_SYNC_TOKEN=token();c.enqueue(new TextEncoder().encode(JSON.stringify(save)));c.close()}},{highWaterMark:0});
 await denied(b,request(env,save,{auth:old,stream}),401);assert.deepEqual(row(db,owner),before);
 const stream2=new ReadableStream({pull(c){env.IEUM_NOTE_OWNER_DURABLE_RESEARCH_ENABLED='false';c.enqueue(new TextEncoder().encode(JSON.stringify(save)));c.close()}},{highWaterMark:0});
 await denied(b,request(env,save,{stream:stream2}),401);assert.deepEqual(row(db,owner),before);
 env.IEUM_NOTE_OWNER_DURABLE_RESEARCH_ENABLED='true';assert.equal((await call(b,request(env,save))).status,'LOCAL_NOTE_SAVED');
 b.close();await denied(b,request(env,detail),403);
}));
test('authenticated storage failure is fail-closed, with no fallback or data overwrite',()=>fixture(async({db,owner,env,open,provision})=>{
 provision();const b=open();assert.equal((await call(b,request(env,save))).status,'LOCAL_NOTE_SAVED');const before=row(db,owner);
 const wrong=open({key:randomBytes(32)});await denied(wrong,request(env,detail),503);assert.deepEqual(row(db,owner),before);
 db.exec("CREATE TRIGGER fail_integrated_vault BEFORE UPDATE ON research_owner_note_vault BEGIN SELECT RAISE(ABORT,'fixture write failure'); END");
 const change={action:'change',args:{id:note.id,action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2026-12-30T01:00:00.000Z'}};
 await denied(b,request(env,change),503);assert.deepEqual(row(db,owner),before);
 db.exec('DROP TRIGGER fail_integrated_vault');assert.equal((await call(b,request(env,detail))).note.body,note.body);
 assert.equal((await call(b,request(env,change))).status,'TRASH_TRANSITION_READY');
}));
