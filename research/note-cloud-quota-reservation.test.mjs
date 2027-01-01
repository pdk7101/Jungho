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
 const cost={verified:true,source:'synthetic fixture not provider evidence',observedAt:now,scope:'verified-provider-adapter',includesReservationOverhead:true,action:'save',intent:'manual-write',cpuMicros:100,rowsRead:5,rowsWritten:3,workerRequests:1,storageBytes:1};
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
