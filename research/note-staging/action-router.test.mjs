import test from 'node:test';
import assert from 'node:assert/strict';
import router from './action-router.mjs';
const base='https://stage.invalid/ieum-note-stage/';
test('router blocks legacy once, simultaneous modes and production aliases before DB access',async()=>{
 let calls=0;
 const db={prepare(){calls++;throw Error('unexpected')},batch(){calls++;throw Error('unexpected')}};
 const env={IEUM_STAGE_DB:db,IEUM_STAGE_KEY:'a'.repeat(64),IEUM_STAGE_TOKEN:'b'.repeat(64),IEUM_STAGE_ENABLED:'false',IEUM_STAGE_LIST_ENABLED:'true',IEUM_STAGE_SAVE_ENABLED:'true'};
 const request=(path,method='POST')=>new Request(base+path,{method,headers:{Authorization:'Bearer '+'b'.repeat(64)}});
 for(const [path,e,method] of [['once',env],['once',{...env,IEUM_STAGE_ENABLED:'true'}],['list',env],['save',env],['preflight',{...env,DB:db}],['preflight?x=1',env],['preflight',env,'GET'],['unknown',env]]){
  const res=await router.fetch(request(path,method),e);assert.equal(res.status,503);assert.equal((await res.json()).executionAuthorized,false);
 }
 const res=await router.fetch(request('preflight'),env);assert.equal(res.status,200);const body=await res.json();assert.equal(body.status,'STAGING_PREFLIGHT_READY');assert.equal(body.enabled,false);assert.equal(body.providerCalls,0);assert.equal(calls,0);
});

test('provision mode dispatches only when exclusively enabled',async()=>{const token='b'.repeat(64);let calls=0;const db={prepare(){calls++;throw Error('unexpected')},batch(){calls++;throw Error('unexpected')}};const env={IEUM_STAGE_DB:db,IEUM_STAGE_WRITE_DB:{},IEUM_STAGE_KEY:'a'.repeat(64),IEUM_STAGE_TOKEN:token,IEUM_STAGE_ENABLED:'false',IEUM_STAGE_PROVISION_ENABLED:'true'};const req=(path,auth=token)=>new Request(base+path,{method:'POST',headers:{Authorization:'Bearer '+auth}});assert.equal((await router.fetch(req('provision','c'.repeat(64)),env)).status,401);for(const flag of ['IEUM_STAGE_LIST_ENABLED','IEUM_STAGE_SAVE_ENABLED'])assert.equal((await router.fetch(req('provision'),{...env,[flag]:'true'})).status,503);for(const path of ['save','list','once'])assert.equal((await router.fetch(req(path),env)).status,503);assert.equal((await router.fetch(req('provision'),{...env,IEUM_STAGE_PROVISION_ENABLED:'false'})).status,503);assert.equal(calls,0)});
