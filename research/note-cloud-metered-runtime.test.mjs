import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {schema} from './note-cloud/d1-storage.mjs';
import {provisionSyntheticCloudVault} from './note-cloud/runtime.mjs';
import {openMeteredNoteRuntime} from './note-cloud-metered-runtime.mjs';
import portfolioWorker from '../private-portfolio-sync-worker.js';
test('meter attaches to actual journal runtime; rejected access adds no D1 calls, binding alias never passes',async()=>{
 const db=new DatabaseSync(':memory:');let calls=0;
 try{
  db.exec('PRAGMA foreign_keys=ON');schema.forEach(s=>db.exec(s));
  const raw={prepare(sql){return{bind(...args){return{sql,args:args.map(a=>a instanceof ArrayBuffer?new Uint8Array(a):a)}}}},async batch(stmts){calls++;db.exec('BEGIN IMMEDIATE');try{const out=stmts.map(({sql,args})=>{const p=db.prepare(sql),read=/^SELECT/.test(sql),results=read?p.all(...args):[];if(!read)p.run(...args);return{success:true,results,meta:{rows_read:read?4:0,rows_written:read?0:2,size_after:1234,total_attempts:1}}});db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
  const env={IEUM_NOTE_DB:raw,IEUM_NOTE_VAULT_OWNER:'test-meter',IEUM_NOTE_VAULT_KEY_HEX:randomBytes(32).toString('hex'),PORTFOLIO_SYNC_TOKEN:randomBytes(32).toString('hex'),IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_CLOUD_RESEARCH_ENABLED:'true'};
  const opts={env,portfolioWorker,syntheticOnly:true,sandboxAuthorized:true};
  await provisionSyntheticCloudVault({...opts,confirmEmpty:true});
  const base=calls;
  await assert.rejects(openMeteredNoteRuntime({...opts,env:{...env,DB:raw}}));assert.equal(calls,base);
  const runtime=await openMeteredNoteRuntime(opts);
  const before=runtime.snapshot();assert.equal(before.batches,1);assert.equal(before.rowsRead,4);
  const req=(token,action='list',args={})=>new Request('https://note-auth.invalid/owner/notes-research',{method:'POST',headers:{Origin:'https://pdk7101.github.io',Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,args})});
  assert.equal((await runtime.handle(req('not-the-token'))).status,401);assert.deepEqual(runtime.snapshot(),before);
  const res=await runtime.handle(req(env.PORTFOLIO_SYNC_TOKEN));assert.equal(res.status,200);const json=await res.json();assert.equal(json.status,'NOTE_LIST_READY');assert.equal(Object.hasOwn(json,'rowsRead'),false);
  const after=runtime.snapshot();assert.equal(after.batches,calls-base);assert.ok(after.rowsRead>before.rowsRead);assert.equal(after.rowsWritten,0);assert.equal(after.verified,false);assert.equal(after.executionAuthorized,false);
  const note={id:'meter-note',title:'fixture',body:'synthetic only',category:'memo',createdAt:'2027-01-01T00:00:00.000Z'};
  const saved=await (await runtime.handle(req(env.PORTFOLIO_SYNC_TOKEN,'save',{note,expectedRevision:0}))).json();assert.equal(saved.status,'LOCAL_NOTE_SAVED');
  const written=runtime.snapshot();assert.ok(written.rowsWritten>0);assert.equal(written.batches,calls-base);assert.equal(written.verified,false);assert.equal(JSON.stringify(written).includes(note.body),false);
  env.DB=raw;const stop=calls;assert.equal((await runtime.handle(req(env.PORTFOLIO_SYNC_TOKEN))).status,503);assert.equal(calls,stop);
 }finally{db.close()}
});
