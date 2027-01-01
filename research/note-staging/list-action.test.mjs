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

import {DatabaseSync} from 'node:sqlite';
import {schema} from '../note-cloud/d1-storage.mjs';
import {provisionSyntheticCloudVault,openSyntheticCloudRuntime} from '../note-cloud/runtime.mjs';
import portfolioWorker from '../../private-portfolio-sync-worker.js';
test('normal isolated list reads encrypted fixture without writes',async()=>{
 const sql=new DatabaseSync(':memory:');
 try{
 for(const s of schema)sql.exec(s);
 let readOnly=false,reads=0;
 const db={prepare(s){return {bind(...args){return {s,args:args.map(v=>v instanceof ArrayBuffer?new Uint8Array(v):v)}}}},async batch(stmts){
  if(readOnly){assert.ok(stmts.every(x=>/^SELECT\s/i.test(x.s)));reads+=stmts.length}
  sql.exec('BEGIN');
  try{const result=stmts.map(({s,args})=>{const q=sql.prepare(s);const read=/^SELECT\s/i.test(s);const results=read?q.all(...args):[];const changes=read?0:Number(q.run(...args).changes);return {success:true,results,meta:{rows_read:results.length,rows_written:changes,size_after:0,total_attempts:1,changes}}});sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}
 }};
 const key='a'.repeat(64),token='b'.repeat(64);
 const trusted={IEUM_NOTE_DB:db,IEUM_NOTE_VAULT_OWNER:'ieum-stage-fixture',IEUM_NOTE_VAULT_KEY_HEX:key,PORTFOLIO_SYNC_TOKEN:token,IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_CLOUD_RESEARCH_ENABLED:'true'};
 const opts={env:trusted,portfolioWorker,syntheticOnly:true,sandboxAuthorized:true};
 await provisionSyntheticCloudVault({...opts,confirmEmpty:true});
 const runtime=await openSyntheticCloudRuntime(opts);
 const headers={Origin:'https://pdk7101.github.io',Authorization:'Bearer '+token,'Content-Type':'application/json'};
 const saved=await runtime.handle(new Request('https://note-auth.invalid/owner/notes-research',{method:'POST',headers,body:JSON.stringify({action:'save',args:{note:{id:'stage-fixture-only',title:'Synthetic staging fixture',body:'Not actual investment data',createdAt:'2027-01-01T00:00:00.000Z',category:'memo'},expectedRevision:0}})}));
 assert.equal((await saved.json()).status,'LOCAL_NOTE_SAVED');
 readOnly=true;
 const res=await worker.fetch(new Request(url,{method:'POST',headers}),{IEUM_STAGE_DB:db,IEUM_STAGE_KEY:key,IEUM_STAGE_TOKEN:token,IEUM_STAGE_ENABLED:'false',IEUM_STAGE_LIST_ENABLED:'true'});
 assert.equal(res.status,200);
 const body=await res.json();assert.equal(body.status,'STAGING_LIST_OBSERVED');assert.equal(body.metrics.rowsWritten,0);assert.ok(reads>0);assert.equal(body.executionAuthorized,false);
 }finally{sql.close()}
});
