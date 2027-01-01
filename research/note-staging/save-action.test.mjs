import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './save-action.mjs';
const url='https://stage.invalid/ieum-note-stage/save';
import {DatabaseSync} from 'node:sqlite';
import {schema} from '../note-cloud/d1-storage.mjs';
import {provisionSyntheticCloudVault,openSyntheticCloudRuntime} from '../note-cloud/runtime.mjs';
import portfolioWorker from '../../private-portfolio-sync-worker.js';
test('isolated save writes only separate synthetic vault and rejects replay',async()=>{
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
 const trusted={IEUM_NOTE_DB:db,IEUM_NOTE_VAULT_OWNER:'ieum-stage-write-fixture',IEUM_NOTE_VAULT_KEY_HEX:key,PORTFOLIO_SYNC_TOKEN:token,IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_CLOUD_RESEARCH_ENABLED:'true'};
 const opts={env:trusted,portfolioWorker,syntheticOnly:true,sandboxAuthorized:true};
 await provisionSyntheticCloudVault({...opts,confirmEmpty:true});
 const headers={Authorization:'Bearer '+token};
 const other={prepare(){throw Error('existing fixture touched')},batch(){throw Error('existing fixture touched')}};
 const env={IEUM_STAGE_DB:other,IEUM_STAGE_WRITE_DB:db,IEUM_STAGE_KEY:key,IEUM_STAGE_TOKEN:token,IEUM_STAGE_ENABLED:'false',IEUM_STAGE_SAVE_ENABLED:'true',IEUM_STAGE_SAVE_SAMPLE:'1'};
 const request=()=>new Request(url,{method:'POST',headers});
 for(const e of [{...env,IEUM_STAGE_SAVE_ENABLED:'false'},{...env,IEUM_STAGE_WRITE_DB:other},{...env,IEUM_STAGE_ENABLED:'true'}]){
 assert.equal((await worker.fetch(request(),e)).status,503);
 }
 const res=await worker.fetch(request(),env);assert.equal(res.status,200);
 const body=await res.json();assert.equal(body.status,'STAGING_SAVE_OBSERVED');assert.ok(body.metrics.rowsWritten>0);assert.equal(body.executionAuthorized,false);
 const count=()=>sql.prepare('SELECT count(*) AS n FROM ieum_note_sync_revision').get().n;
 assert.equal(count(),1);
 assert.equal((await worker.fetch(request(),env)).status,503);assert.equal(count(),1);
 for(const sample of ['2','3']){const e={...env,IEUM_STAGE_SAVE_SAMPLE:sample};const res=await worker.fetch(request(),e);assert.equal(res.status,200);assert.equal((await res.json()).sample,sample);assert.equal((await worker.fetch(request(),e)).status,503);}
 assert.equal(count(),3);
 for(const sample of [undefined,'0','4','arbitrary'])assert.equal((await worker.fetch(request(),{...env,IEUM_STAGE_SAVE_SAMPLE:sample})).status,503);
 assert.equal(count(),3);
 }finally{sql.close()}
});

import provisionWorker from './provision-action.mjs';
import listWorker from './list-action.mjs';
const router=(await import(process.env.IEUM_STAGE_ACTIONS_BUNDLE==='1'?'../note-staging-actions-dashboard.mjs':'./action-router.mjs')).default;
test('shared staging binding preserves original list owner and rejects mixed bindings',async()=>{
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
 const trusted={IEUM_NOTE_DB:db,IEUM_NOTE_VAULT_OWNER:'ieum-stage-write-fixture',IEUM_NOTE_VAULT_KEY_HEX:key,PORTFOLIO_SYNC_TOKEN:token,IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_CLOUD_RESEARCH_ENABLED:'true'};
 const opts={env:trusted,portfolioWorker,syntheticOnly:true,sandboxAuthorized:true};


 const original={...trusted,IEUM_NOTE_VAULT_OWNER:'ieum-stage-fixture'};
 await provisionSyntheticCloudVault({...opts,env:original,confirmEmpty:true});
 const runtime=await openSyntheticCloudRuntime({...opts,env:original});
 const headers={Authorization:'Bearer '+token};
 const seeded=await runtime.handle(new Request('https://note-auth.invalid/owner/notes-research',{method:'POST',headers:{...headers,Origin:'https://pdk7101.github.io','Content-Type':'application/json'},body:JSON.stringify({action:'save',args:{note:{id:'stage-fixture-only',title:'Synthetic staging fixture',body:'Not actual investment data',createdAt:'2027-01-01T00:00:00.000Z',category:'memo'},expectedRevision:0}})}));assert.equal((await seeded.json()).status,'LOCAL_NOTE_SAVED');
 const snapshot=()=>JSON.stringify(['owner','head','revision'].map(t=>sql.prepare('SELECT * FROM ieum_note_sync_'+t+' WHERE owner=?').all('ieum-stage-fixture')));
 const before=snapshot();const env={IEUM_STAGE_DB:db,IEUM_STAGE_SHARED_FIXTURE_ENABLED:'true',IEUM_STAGE_KEY:key,IEUM_STAGE_TOKEN:token,IEUM_STAGE_ENABLED:'false'};
 const req=action=>new Request('https://stage.invalid/ieum-note-stage/'+action,{method:'POST',headers});
 const p={...env,IEUM_STAGE_PROVISION_ENABLED:'true'};assert.equal((await provisionWorker.fetch(req('provision'),{...p,IEUM_STAGE_WRITE_DB:db})).status,503);const unified={...env,IEUM_STAGE_ACTIONS_ENABLED:'true'};
 for(const e of [{...unified,IEUM_STAGE_LIST_ENABLED:'true'},{...unified,IEUM_STAGE_SHARED_FIXTURE_ENABLED:'false'},{...unified,IEUM_STAGE_WRITE_DB:db},{...unified,IEUM_STAGE_SAVE_SAMPLE:'1'}])assert.equal((await router.fetch(req('provision'),e)).status,503);
 const streamed=(action,body='',extra={})=>new Request('https://stage.invalid/ieum-note-stage/'+action,{method:'POST',headers:{...headers,'Content-Type':'application/x-www-form-urlencoded',...extra},body});
 for(const action of ['provision','save','list'])assert.equal((await router.fetch(streamed(action,'unexpected',{'X-IEUM-Stage-Sample':'1'}),unified)).status,503);
 assert.equal(sql.prepare('SELECT count(*) AS n FROM ieum_note_sync_owner WHERE owner=?').get('ieum-stage-write-fixture').n,0);
 assert.equal((await router.fetch(streamed('provision'),unified)).status,200);
 const first={...env,IEUM_STAGE_SAVE_ENABLED:'true',IEUM_STAGE_SAVE_SAMPLE:'1'};
 const firstReq=()=>new Request(url,{method:'POST',headers:{...headers,'X-IEUM-Stage-Sample':'1'}});
 const parallel=await Promise.all([router.fetch(firstReq(),unified),router.fetch(firstReq(),unified),router.fetch(req('list'),unified)]);
 assert.deepEqual(parallel.slice(0,2).map(r=>r.status).sort(),[200,503]);assert.equal(parallel[2].status,200);assert.equal(snapshot(),before);
 const saveEnv={...env,IEUM_STAGE_SAVE_ENABLED:'true'};
 const sampleReq=(sample,auth=token)=>new Request('https://stage.invalid/ieum-note-stage/save',{method:'POST',headers:{Authorization:'Bearer '+auth,'X-IEUM-Stage-Sample':sample}});
 assert.equal((await worker.fetch(sampleReq('2','c'.repeat(64)),saveEnv)).status,401);
 assert.equal((await worker.fetch(sampleReq('2'),{...saveEnv,IEUM_STAGE_SAVE_SAMPLE:'3'})).status,503);
 for(const sample of ['0','4','2,3','arbitrary'])assert.equal((await worker.fetch(sampleReq(sample),saveEnv)).status,503);
 for(const sample of ['2','3']){const res=await router.fetch(streamed('save','',{'X-IEUM-Stage-Sample':sample}),unified);assert.equal(res.status,200);assert.equal((await res.json()).sample,sample);assert.equal((await router.fetch(sampleReq(sample),unified)).status,503);}
 assert.equal(snapshot(),before);for(let i=0;i<2;i++)assert.equal((await router.fetch(streamed('list'),unified)).status,200);
 assert.equal(sql.prepare('SELECT count(*) AS n FROM ieum_note_sync_revision WHERE owner=?').get('ieum-stage-write-fixture').n,3);
 }finally{sql.close()}
});
