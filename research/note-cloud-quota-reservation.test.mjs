import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {quotaSchema,createSyntheticJournalQuotaReservation} from './note-cloud-quota-reservation.mjs';
const now=1000000,scope='synthetic-account';
function binding(db){return {prepare(sql){return{bind(...args){return{sql,args}}}},async batch(stmts){db.exec('BEGIN IMMEDIATE');try{const r=stmts.map(({sql,args})=>{db.prepare(sql).run(...args);return{success:true}});db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}}}
function fixture(){
 const db=new DatabaseSync(':memory:');quotaSchema.forEach(s=>db.exec(s));
 const args={syntheticOnly:true,sandboxAuthorized:true,scope},store=createSyntheticJournalQuotaReservation(binding(db),args),other=createSyntheticJournalQuotaReservation(binding(db),args);
 const dimension={limit:10,used:0,reserved:0,inflight:0,safety:2,validUntil:now+10000};
 const quota={verified:true,source:'synthetic fixture not provider evidence',observedAt:now,freeOnly:true,reservationScope:scope,localReservationsExcluded:true,cpuLimitMicros:1000,cpuSafetyMicros:100,rowsRead:{...dimension},rowsWritten:{...dimension},workerRequests:{...dimension},storageBytes:{...dimension}};
 const cost={verified:true,source:'synthetic fixture not provider evidence',observedAt:now,scope:'verified-provider-adapter',includesReservationOverhead:true,action:'save',intent:'manual-write',cpuMicros:100,subrequests:1,rowsRead:5,rowsWritten:3,workerRequests:1,storageBytes:1};
 const request={id:'a',action:'save',now,snapshotBytes:1024,projectedBytes:2048,quota,cost};
 return {db,store,other,request};
}
test('quota claims cannot oversubscribe a shared local reservation ledger',async()=>{
 const f=fixture();try{
  const result=await Promise.all([f.store.reserve(f.request),f.other.reserve({...f.request,id:'b'})]);
  assert.equal(result.filter(x=>x.status==='LOCAL_JOURNAL_QUOTA_RESERVED').length,1);
  assert.ok(result.every(x=>x.executionAuthorized===false&&x.storageAuthorized===false&&x.providerCalls===0));
  assert.equal(f.db.prepare('SELECT count(*) n FROM ieum_note_quota_reservations').get().n,1);
  assert.equal(f.db.prepare('SELECT count(*) n FROM ieum_note_quota_guard').get().n,0);
 }finally{f.db.close()}
});
test('unknown free plan, action mismatch, unverified costs, non-disjoint evidence and stale windows fail closed',async()=>{
 const f=fixture();try{
  const q=f.request.quota,c=f.request.cost;
  for(const request of [{...f.request,quota:{...q,freeOnly:false}},{...f.request,quota:{...q,localReservationsExcluded:false}},{...f.request,cost:{...c,scope:'local-sqlite-only'}},{...f.request,cost:{...c,includesReservationOverhead:false}},{...f.request,action:'purge'},{...f.request,now:now+300001}]){
   assert.equal((await f.store.reserve(request)).status,'WAIT');
  }
  assert.equal(f.db.prepare('SELECT count(*) n FROM ieum_note_quota_reservations').get().n,0);
  assert.equal((await f.store.reserve(f.request)).status,'LOCAL_JOURNAL_QUOTA_RESERVED');
  assert.equal((await f.store.reserve({...f.request,id:'b',quota:{...q,rowsRead:{...q.rowsRead,validUntil:now+20000}},cost:{...c,rowsRead:1}})).status,'WAIT');
  assert.equal((await f.store.reserve({...f.request,cost:{...c,rowsRead:1}})).status,'WAIT');
  assert.equal(f.db.prepare('SELECT count(*) n FROM ieum_note_quota_reservations').get().n,1);
 }finally{f.db.close()}
});

test('confirmed Free plan ceilings are upper bounds, not evidence of available quota',async()=>{
 const f=fixture();try{
  const q=f.request.quota,c=f.request.cost;
  const caps={rowsRead:5000000,rowsWritten:100000,workerRequests:100000,storageBytes:5000000000};
  for(const [key,limit] of Object.entries(caps)){
   assert.equal((await f.store.reserve({...f.request,quota:{...q,[key]:{...q[key],limit:limit+1}}})).reason,'FREE_PLAN_CEILING');
  }
  assert.equal((await f.store.reserve({...f.request,quota:{...q,cpuLimitMicros:10001}})).reason,'FREE_PLAN_CEILING');
  for(const subrequests of [undefined,51,-1,1.5]){
   assert.equal((await f.store.reserve({...f.request,cost:{...c,subrequests}})).reason,'FREE_PLAN_SUBREQUESTS');
  }
  const exact={...q,cpuLimitMicros:10000,...Object.fromEntries(Object.entries(caps).map(([k,limit])=>[k,{...q[k],limit}]))};
  assert.equal((await f.store.reserve({...f.request,quota:{...exact,verified:false}})).status,'WAIT');
  assert.equal((await f.store.reserve({...f.request,quota:{...exact,rowsRead:{...exact.rowsRead,used:undefined}}})).status,'WAIT');
  assert.equal(f.db.prepare('SELECT count(*) n FROM ieum_note_quota_reservations').get().n,0);
  const r=await f.store.reserve({...f.request,quota:exact,cost:{...c,subrequests:50}});
  assert.equal(r.status,'LOCAL_JOURNAL_QUOTA_RESERVED');
  assert.equal(r.executionAuthorized,false);
 }finally{f.db.close()}
});

test('settlement retains budget, accounts for overruns and rejects replay',async()=>{
 const f=fixture();try{
 const actual={syntheticEvidence:true,rowsRead:2,rowsWritten:6,workerRequests:1,storageBytes:0};
 assert.equal((await f.store.settle({id:'missing',actual})).status,'WAIT');
 assert.equal((await f.store.reserve(f.request)).status,'LOCAL_JOURNAL_QUOTA_RESERVED');
 assert.equal((await f.store.settle({id:'a',actual:{...actual,syntheticEvidence:false}})).status,'WAIT');
 const results=await Promise.all([f.store.settle({id:'a',actual}),f.other.settle({id:'a',actual})]);
 assert.equal(results.filter(r=>r.status==='LOCAL_JOURNAL_QUOTA_SETTLED_HELD').length,1);
 assert.ok(results.every(r=>!r.executionAuthorized&&!r.storageAuthorized));
 const row=f.db.prepare('SELECT * FROM ieum_note_quota_reservations WHERE id=?').get('a');
 assert.equal(row.rows_read,5);assert.equal(row.rows_written,6);assert.equal(row.storage_bytes,1);
 assert.equal(f.db.prepare('SELECT count(*) n FROM ieum_note_quota_settlements').get().n,1);
 assert.equal((await f.store.reserve({...f.request,id:'b'})).status,'WAIT');
 }finally{f.db.close()}
});

test('observation watermark blocks older snapshots across reservation instances',async()=>{
 const f=fixture();try{
 const e={observedAt:now+1,now:now+2,syntheticEvidence:true};
 assert.equal((await f.store.recordObservationFloor({...e,syntheticEvidence:false})).status,'WAIT');
 assert.equal((await f.store.recordObservationFloor(e)).status,'LOCAL_OBSERVATION_FLOOR_RECORDED');
 assert.equal((await f.other.recordObservationFloor({...e,observedAt:now})).status,'WAIT');
 assert.equal((await f.other.reserve({...f.request,now:now+2})).status,'WAIT');
 assert.equal((await f.other.reserve({...f.request,now:now+2,quota:{...f.request.quota,observedAt:now+1}})).status,'LOCAL_JOURNAL_QUOTA_RESERVED');
 assert.equal(f.db.prepare('SELECT count(*) n FROM ieum_note_quota_reservations').get().n,1);
 assert.equal(f.db.prepare('SELECT observed_at FROM ieum_note_quota_watermark').get().observed_at,now+1);
 }finally{f.db.close()}
});

test('equal timestamp conflicting quota snapshot is rejected even after floor replay',async()=>{
 const f=fixture();try{
 assert.equal((await f.store.reserve(f.request)).status,'LOCAL_JOURNAL_QUOTA_RESERVED');
 const next={...f.request,id:'b',cost:{...f.request.cost,rowsRead:1,rowsWritten:1,storageBytes:0}};
 const changed={...next,quota:{...next.quota,rowsRead:{...next.quota.rowsRead,limit:11}}};
 assert.equal((await f.other.reserve(changed)).status,'WAIT');
 assert.equal((await f.store.recordObservationFloor({observedAt:now,now,syntheticEvidence:true})).status,'LOCAL_OBSERVATION_FLOOR_RECORDED');
 assert.equal((await f.other.reserve(changed)).status,'WAIT');
 assert.equal((await f.other.reserve(next)).status,'LOCAL_JOURNAL_QUOTA_RESERVED');
 }finally{f.db.close()}
});
