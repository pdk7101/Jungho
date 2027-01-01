import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './list-action.mjs';
const url='https://stage.invalid/ieum-note-stage/list';
test('disabled, combined route, production alias and unauthorized requests never access D1',async()=>{
 let calls=0;
 const db={prepare(){calls++;throw Error('unexpected')},batch(){calls++;throw Error('unexpected')}};
 const env={IEUM_STAGE_DB:db,IEUM_STAGE_KEY:'a'.repeat(64),IEUM_STAGE_TOKEN:'b'.repeat(64),IEUM_STAGE_ENABLED:'false',IEUM_STAGE_LIST_ENABLED:'true'};
 const request=(u=url,method='POST',token='wrong')=>new Request(u,{method,headers:{Authorization:'Bearer '+token}});
 for(const [req,e] of [[request(),{...env,IEUM_STAGE_LIST_ENABLED:'false'}],[request(),{...env,IEUM_STAGE_ENABLED:'true'}],[request(url.replace('/list','/once')),env],[request(url,'GET'),env],[request(),{...env,DB:db}],[request(),env]]){
 const res=await worker.fetch(req,e);assert.ok([401,503].includes(res.status));assert.equal((await res.json()).executionAuthorized,false);
 }
 assert.equal(calls,0);
});
