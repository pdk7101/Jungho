import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './provision-action.mjs';
import router from './action-router.mjs';
const url='https://stage.invalid/ieum-note-stage/provision';
import {DatabaseSync} from 'node:sqlite';
import {schema} from '../note-cloud/d1-storage.mjs';
import {provisionSyntheticCloudVault,openSyntheticCloudRuntime} from '../note-cloud/runtime.mjs';
import portfolioWorker from '../../private-portfolio-sync-worker.js';
test('isolated provisioning writes only separate synthetic vault and rejects replay',async()=>{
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

 const headers={Authorization:'Bearer '+token};
 const other={prepare(){throw Error('existing fixture touched')},batch(){throw Error('existing fixture touched')}};
 const env={IEUM_STAGE_DB:other,IEUM_STAGE_WRITE_DB:db,IEUM_STAGE_KEY:key,IEUM_STAGE_TOKEN:token,IEUM_STAGE_ENABLED:'false',IEUM_STAGE_PROVISION_ENABLED:'true'};
 const request=()=>new Request(url,{method:'POST',headers});
 for(const e of [{...env,IEUM_STAGE_PROVISION_ENABLED:'false'},{...env,IEUM_STAGE_WRITE_DB:other},{...env,IEUM_STAGE_ENABLED:'true'}]){
 assert.equal((await worker.fetch(request(),e)).status,503);
 }
 const res=await worker.fetch(request(),env);assert.equal(res.status,200);
 const body=await res.json();assert.equal(body.status,'STAGING_PROVISION_OBSERVED');assert.ok(body.metrics.rowsWritten>0);assert.equal(body.executionAuthorized,false);
 const count=()=>sql.prepare('SELECT count(*) AS n FROM ieum_note_sync_revision').get().n;
 const before=count();
 assert.equal((await worker.fetch(request(),env)).status,503);assert.equal(count(),before);
 const original=JSON.stringify(sql.prepare('SELECT * FROM ieum_note_sync_owner').all());
 const optimized={IEUM_STAGE_DB:db,IEUM_STAGE_KEY:key,IEUM_STAGE_TOKEN:token,IEUM_STAGE_ENABLED:'false',IEUM_STAGE_ACTIONS_ENABLED:'false',IEUM_STAGE_SHARED_FIXTURE_ENABLED:'true',IEUM_STAGE_OPTIMIZED_PROVISION_ENABLED:'true'};
 for(const e of [{...optimized,IEUM_STAGE_OPTIMIZED_PROVISION_ENABLED:'false'},{...optimized,IEUM_STAGE_ACTIONS_ENABLED:'true'},{...optimized,IEUM_STAGE_SAVE_ENABLED:'true'},{...optimized,IEUM_STAGE_WRITE_DB:other}]){
  assert.equal((await router.fetch(request(),e)).status,503);
 }
 assert.equal((await router.fetch(new Request(url,{method:'POST',headers:{Authorization:'Bearer wrong'}}),optimized)).status,401);
 assert.equal((await router.fetch(new Request(url.replace('provision','list'),{method:'POST',headers}),optimized)).status,503);
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ieum_note_sync_owner').all()),original);
 assert.equal((await router.fetch(request(),optimized)).status,200);
 assert.equal((await router.fetch(request(),optimized)).status,503);
 assert.equal(sql.prepare('SELECT count(*) AS n FROM ieum_note_sync_owner').get().n,2);
 assert.equal(JSON.stringify(sql.prepare("SELECT * FROM ieum_note_sync_owner WHERE owner='ieum-stage-write-fixture'").all()),original);
 assert.equal(count(),before);
 }finally{sql.close()}
});
