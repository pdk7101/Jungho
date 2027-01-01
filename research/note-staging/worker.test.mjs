import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
const {default:worker}=await import(process.env.IEUM_STAGE_DASHBOARD_BUNDLE==='1'?'../note-staging-dashboard.mjs':'./worker.mjs');
test('isolated package is disabled, authorized synthetic acceptance claims only once and rejects production binding',async()=>{
 const manifest=JSON.parse(execFileSync(process.execPath,['scripts/prepare-note-staging.mjs'],{encoding:'utf8'}));
 assert.equal(manifest.metadata.bindings[0].database_id,'REPLACE_WITH_VERIFIED_NEW_STAGING_DB_ID');assert.equal(manifest.metadata.bindings[1].text,'false');assert.equal(manifest.deploymentAuthorized,false);assert.equal(manifest.modules.includes('research/note-staging/worker.test.mjs'),false);
 const db=new DatabaseSync(':memory:');let calls=0;try{
  db.exec('PRAGMA foreign_keys=ON');db.exec(manifest.schemaSql);
  const binding={prepare(sql){return{bind(...args){return{sql,args:args.map(a=>a instanceof ArrayBuffer?new Uint8Array(a):a)}}}},async batch(stmts){calls++;db.exec('BEGIN IMMEDIATE');try{const result=stmts.map(({sql,args})=>{const p=db.prepare(sql),read=/^SELECT/.test(sql),results=read?p.all(...args):[],changes=read?0:Number(p.run(...args).changes);return{success:true,results,meta:{changes,rows_read:read?4:0,rows_written:changes,size_after:1234,total_attempts:1}}});db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}}};
  const env={IEUM_STAGE_DB:binding,IEUM_STAGE_KEY:randomBytes(32).toString('hex'),IEUM_STAGE_TOKEN:randomBytes(32).toString('hex'),IEUM_STAGE_ENABLED:'false'};
  const req=(token=env.IEUM_STAGE_TOKEN,route='once',body)=>new Request('https://stage.invalid/ieum-note-stage/'+route,{method:'POST',headers:{Authorization:'Bearer '+token},body});
  const off=await worker.fetch(req(),env);assert.equal(off.status,503);assert.equal((await off.json()).reason,'DISABLED');assert.equal(calls,0);
  const pre=await worker.fetch(req(env.IEUM_STAGE_TOKEN,'preflight',''),env);assert.equal(pre.status,200);assert.equal((await pre.json()).status,'STAGING_PREFLIGHT_READY');assert.equal(calls,0);
  assert.equal((await worker.fetch(req('wrong','preflight'),env)).status,401);assert.equal(calls,0);
  const bodyRejected=await worker.fetch(req(env.IEUM_STAGE_TOKEN,'preflight','not empty'),env);assert.equal((await bodyRejected.json()).reason,'BODY');assert.equal(calls,0);
  env.IEUM_STAGE_ENABLED='true';
  assert.equal((await worker.fetch(req('wrong'),env)).status,401);assert.equal(calls,0);
  assert.equal((await worker.fetch(req(),{...env,DB:binding})).status,503);assert.equal(calls,0);
  const result=await worker.fetch(req(env.IEUM_STAGE_TOKEN,'once',''),env);assert.equal(result.status,200);const body=await result.json();assert.equal(body.status,'STAGING_FIXTURE_OBSERVED');assert.equal(body.metrics.batches,calls);assert.equal(body.executionAuthorized,false);
  assert.equal((await worker.fetch(req(),env)).status,503);assert.equal(db.prepare('SELECT count(*) n FROM ieum_note_sync_revision').get().n,1);
 }finally{db.close()}
});
