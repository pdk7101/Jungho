import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import portfolio from '../private-portfolio-sync-worker.js';
import {schema} from '../research/note-cloud/d1-storage.mjs';
import {createProductionJournalRuntime} from '../research/note-cloud/production-runtime.mjs';
const sql=new DatabaseSync(':memory:');
sql.exec('PRAGMA foreign_keys=ON; CREATE TABLE portfolio_sync(id INTEGER PRIMARY KEY,payload TEXT); INSERT INTO portfolio_sync VALUES(1,\'preserve\');'+schema.join(';'));
let batches=0,calls=0,requestCount=100;
const DB={prepare(query){return {bind(...args){return {query,args}}}},async batch(stmts){
 batches++;sql.exec('BEGIN');
 try{const results=stmts.map(({query,args})=>{
  const stmt=sql.prepare(query),params=args.map(a=>a instanceof ArrayBuffer?new Uint8Array(a):a);
  return {success:true,results:/^SELECT/i.test(query)?stmt.all(...params):(stmt.run(...params),[])};
 });sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}
}};
const env={DB,IEUM_NOTE_PRODUCTION_ENABLED:'true',IEUM_NOTE_STORAGE_ENABLED:'true',IEUM_NOTE_FREE_PLAN_CONFIRMED:'true',IEUM_NOTE_VAULT_OWNER:'fixture-owner',IEUM_NOTE_VAULT_KEY_HEX:'42'.repeat(32),CF_ANALYTICS_ACCOUNT_ID:'a'.repeat(32),CF_ANALYTICS_TOKEN:'fixture-analytics-token-abc123',PORTFOLIO_SYNC_TOKEN:'fixture-owner-auth-token-'.repeat(2)};
const now=Date.UTC(2027,0,2,1);
const fetchImpl=async(url,opts)=>{
 calls++;assert.equal(opts.headers.Authorization,'Bearer '+env.CF_ANALYTICS_TOKEN);
 return Response.json(url.endsWith('/graphql')?{data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{sum:{rowsRead:10,rowsWritten:10}}],workersInvocationsAdaptive:[{sum:{requests:requestCount}}]}]}}}:{success:true,result:[{uuid:'db',file_size:1000}],result_info:{page:1,count:1,total_count:1}});
};
const make=()=>createProductionJournalRuntime({env,portfolioWorker:portfolio,clock:()=>now,fetchImpl});
let runtime=make();
const call=async(action,args={},token=env.PORTFOLIO_SYNC_TOKEN,origin='https://pdk7101.github.io')=>{
 const r=await runtime.handle(new Request('https://worker.invalid/owner/notes',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,args})}));
 return [r.status,await r.json()];
};
assert.equal((await call('list',{},'wrong'))[0],401);
assert.equal((await call('list',{},env.PORTFOLIO_SYNC_TOKEN,'https://wrong.invalid'))[0],403);
assert.equal(batches,0);assert.equal(calls,0);
assert.equal((await call('provision',{confirmed:true}))[0],403);assert.equal(batches,0);
env.IEUM_NOTE_PROVISION_ENABLED='true';
assert.equal((await call('provision',{confirmed:true}))[1].status,'NOTE_VAULT_PROVISIONED');
assert.equal((await call('provision',{confirmed:true}))[0],503);
env.IEUM_NOTE_PROVISION_ENABLED='false';
assert.equal((await call('list'))[1].total,0);
const note={id:'fixture-1',title:'테스트',body:'새 운영 경로 암호화 확인',category:'memo',createdAt:'2027-01-01T00:00:00.000Z',instrumentId:null};
assert.equal((await call('save',{note,expectedRevision:0}))[1].status,'LOCAL_NOTE_SAVED');
assert.equal((await call('detail',{id:note.id,revision:1}))[1].note.body,note.body);
assert.equal(sql.prepare('SELECT payload FROM portfolio_sync').get().payload,'preserve');
assert.equal(sql.prepare('SELECT count(*) c FROM ieum_note_sync_revision').get().c,1);
assert(!JSON.stringify(sql.prepare('SELECT * FROM ieum_note_sync_revision').all()).includes(note.body));
assert.equal(calls,2); // one combined analytics + inventory observation, cached per runtime
requestCount=95000;runtime=make();const before=batches;
assert.equal((await call('list'))[1].reason,'FREE_JOURNAL_HOLD');assert.equal(batches,before);
env.IEUM_NOTE_STORAGE_ENABLED='false';runtime=make();const network=calls;
assert.equal((await call('list'))[1].reason,'FREE_JOURNAL_HOLD');assert.equal(batches,before);assert.equal(calls,network);
console.log('production runtime: auth, explicit insert-only provisioning, encrypted D1 binding, cache, quota hold, legacy row preservation PASS (SQLite fixture; no real provider calls)');
