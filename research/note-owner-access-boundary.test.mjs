// IEUM INVEST — 박정호 / AI 보조 이음. New authorization tests only, no network.
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createResearchOwnerNoteBoundary} from './note-owner-access-boundary.mjs';

const ownerOrigin='https://pdk7101.github.io',previewOrigin='https://jungho-v17-preview.pages.dev';
const endpoint='https://note-research.invalid/owner/notes-research';
const token=()=>randomBytes(32).toString('hex');
const flags=()=>({PORTFOLIO_SYNC_TOKEN:token(),V17_PREVIEW_READ_TOKEN:token(),KRX_QUOTE_TOKEN:token(),US_QUOTE_TOKEN:token(),IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',
 get DB(){throw Error('existing DB must not be touched')},get US_SERVICE(){throw Error('provider service must not be touched')},get KRX_SERVICE(){throw Error('provider service must not be touched')}});
const realFetch=globalThis.fetch;let networkCalls=0;
globalThis.fetch=()=>{networkCalls++;throw Error('Network forbidden')};
after(()=>{globalThis.fetch=realFetch;assert.equal(networkCalls,0)});
const note={id:'owner-only',title:'synthetic confidential title',body:'synthetic confidential body',category:'memo',createdAt:'2026-12-30T00:00:00.000Z'};
const save={action:'save',args:{note,expectedRevision:0}},list={action:'list',args:{}},detail={action:'detail',args:{id:note.id,revision:1}};
function req(env,payload=list,{origin=ownerOrigin,auth=env.PORTFOLIO_SYNC_TOKEN,url=endpoint,method='POST',type='application/json',raw,headers={}}={}){
 const h=new Headers(headers);if(origin!==null)h.set('Origin',origin);if(auth!==null)h.set('Authorization','Bearer '+auth);if(type!==null)h.set('Content-Type',type);
 return new Request(url,{method,headers:h,...(!['GET','HEAD','OPTIONS'].includes(method)?{body:raw??JSON.stringify(payload)}:{})});
}
async function read(boundary,request){const response=await boundary.handle(request);assert.equal(response.headers.get('Cache-Control'),'no-store');return {response,body:response.status===204?null:await response.json()}}
async function denied(boundary,request,status){
 const {response,body}=await read(boundary,request);assert.equal(response.status,status);
 assert.equal(body.status,'WAIT');assert.equal(body.storageAuthorized,false);
 assert.ok(!JSON.stringify(body).includes(note.body));assert.ok(!JSON.stringify(body).includes(note.title));
 return response;
}
test('research and explicit note activation required; existing owner capability alone is insufficient',async()=>{
 const env=flags();assert.throws(()=>createResearchOwnerNoteBoundary({env}),/RESEARCH_ONLY/);
 delete env.IEUM_NOTE_OWNER_RESEARCH_ENABLED;
 const b=createResearchOwnerNoteBoundary({syntheticOnly:true,env});try{
  await denied(b,req(env,save),403);
  env.IEUM_NOTE_OWNER_RESEARCH_ENABLED='true';
  const {body}=await read(b,req(env));assert.equal(body.total,0);
 }finally{b.close()}
});
test('owner origin and actual existing bearer verification; preview/provider/missing/incorrect credentials denied',async()=>{
 const env=flags(),b=createResearchOwnerNoteBoundary({syntheticOnly:true,env});try{
  for(const origin of [previewOrigin,'https://other.invalid',null,'null']){
   const response=await denied(b,req(env,save,{origin}),403);assert.equal(response.headers.get('Access-Control-Allow-Origin'),null);
  }
  for(const auth of [null,token(),env.V17_PREVIEW_READ_TOKEN,env.KRX_QUOTE_TOKEN,env.US_QUOTE_TOKEN])await denied(b,req(env,save,{auth}),401);
  const {body}=await read(b,req(env));assert.equal(body.total,0);
  env.V17_PREVIEW_READ_TOKEN=env.PORTFOLIO_SYNC_TOKEN;
  await denied(b,req(env,save),401);
 }finally{b.close()}
});
test('authorized owner data isolated from another session; unauthenticated reads and writes have no effect',async()=>{
 const env=flags(),otherEnv=flags(),b=createResearchOwnerNoteBoundary({syntheticOnly:true,env}),other=createResearchOwnerNoteBoundary({syntheticOnly:true,env:otherEnv});try{
  const saved=await read(b,req(env,save));assert.equal(saved.response.status,200);assert.equal(saved.body.status,'LOCAL_NOTE_SAVED');
  const fetched=await read(b,req(env,detail));assert.equal(fetched.body.note.body,note.body);
  for(const action of [list,detail,save,{action:'change',args:{id:note.id,action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2026-12-30T01:00:00.000Z'}},{action:'targets',args:{}},{action:'purge',args:{}},{action:'empty',args:{}}])await denied(b,req(env,action,{auth:token()}),401);
  const baseline=await read(b,req(env));assert.equal(baseline.body.total,1);
  await denied(other,req(env,detail),401);
  const unrelated=await read(other,req(otherEnv,list));assert.equal(unrelated.body.total,0);
  const otherNote={...save,args:{...save.args,note:{...note,title:'other synthetic title',body:'other synthetic body'}}};
  assert.equal((await read(other,req(otherEnv,otherNote))).body.status,'LOCAL_NOTE_SAVED');
  assert.equal((await read(other,req(otherEnv,detail))).body.note.body,'other synthetic body');
  await denied(b,req(otherEnv,detail),401);
  // Same owner credentials in a separately initialized candidate still do not share a DB.
  const isolated=createResearchOwnerNoteBoundary({syntheticOnly:true,env});try{assert.equal((await read(isolated,req(env))).body.total,0)}finally{isolated.close()}
  assert.equal((await read(b,req(env,detail))).body.note.body,note.body);
 }finally{b.close();other.close()}
});
test('owner rotation and explicit disabling block old or pending requests; close revokes session',async()=>{
 const env=flags(),b=createResearchOwnerNoteBoundary({syntheticOnly:true,env});try{
  await read(b,req(env,save));const old=env.PORTFOLIO_SYNC_TOKEN;env.PORTFOLIO_SYNC_TOKEN=token();
  await denied(b,req(env,detail,{auth:old}),401);
  assert.equal((await read(b,req(env,detail))).body.note.body,note.body);
  env.IEUM_NOTE_OWNER_RESEARCH_ENABLED='false';await denied(b,req(env,detail),403);
  env.IEUM_NOTE_OWNER_RESEARCH_ENABLED='true';b.close();await denied(b,req(env,detail),403);
 }finally{b.close()}
});
test('revocation during asynchronous body consumption blocks storage mutation',async()=>{
 const env=flags(),b=createResearchOwnerNoteBoundary({syntheticOnly:true,env});try{
  const original=env.PORTFOLIO_SYNC_TOKEN;
  const stream=new ReadableStream({pull(c){env.PORTFOLIO_SYNC_TOKEN=token();c.enqueue(new TextEncoder().encode(JSON.stringify(save)));c.close()}},{highWaterMark:0});
  const request=new Request(endpoint,{method:'POST',headers:{Origin:ownerOrigin,Authorization:'Bearer '+original,'Content-Type':'application/json'},body:stream,duplex:'half'});
  await denied(b,request,401);assert.equal((await read(b,req(env))).body.total,0)
 }finally{b.close()}
});
test('exact endpoint, method, CORS, body bound and schema: no public, preview, backup or analysis bypass',async()=>{
 const env=flags(),b=createResearchOwnerNoteBoundary({syntheticOnly:true,env});try{
  for(const url of [endpoint+'?token=x',endpoint+'/backup','https://note-research.invalid/owner/capabilities','https://note-research.invalid/sync'])await denied(b,req(env,save,{url}),404);
  await denied(b,req(env,save,{method:'GET'}),405);
  await denied(b,req(env,save,{type:'text/plain'}),415);
  await denied(b,req(env,save,{raw:'{'}),400);
  await denied(b,req(env,save,{raw:'x'.repeat(262145)}),413);
  await denied(b,req(env,save,{headers:{'Content-Length':'262145'}}),413);
  const preflight=await read(b,req(env,list,{method:'OPTIONS',auth:null,headers:{'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization, content-type'}}));assert.equal(preflight.response.status,204);
  assert.equal(preflight.response.headers.get('Access-Control-Allow-Origin'),ownerOrigin);
  await denied(b,req(env,list,{method:'OPTIONS',auth:null,headers:{'Access-Control-Request-Method':'PUT','Access-Control-Request-Headers':'authorization, content-type'}}),403);
  for(const payload of [{action:'review',args:{}},{action:'backup',args:{}},{action:'list',args:{ownerId:'fake'}},{...list,token:'fake'}]){
   const {body}=await read(b,req(env,payload));assert.equal(body.status,'WAIT')
  }
  assert.equal((await read(b,req(env))).body.total,0)
 }finally{b.close()}
});
