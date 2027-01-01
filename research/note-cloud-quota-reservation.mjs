// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic request budget reservation candidate.
// Reuse the verified owner-vault planning policy. Never authorizes real D1/Worker use.
// A dedicated synthetic D1 binding is required; no automatic settlement, reset or provider calls.
import {reviewOwnerVaultBudget} from './note-owner-vault-budget.mjs';
const dims=['rowsRead','rowsWritten','workerRequests','storageBytes'];
// User-supplied Workers Free plan screenshots, 2027-01-01 KST. Upper bounds only; never usage evidence.
const freeCaps={rowsRead:5000000,rowsWritten:100000,workerRequests:100000,storageBytes:5000000000};
const validCap=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const actions={list:'read',detail:'read',targets:'read',save:'manual-write',change:'manual-write',purge:'manual-write',empty:'manual-write'};
const locked={researchOnly:true,executionAuthorized:false,storageAuthorized:false,providerCalls:0};
const wait=reason=>({...locked,status:'WAIT',reason});
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
export const quotaSchema=[
 'CREATE TABLE ieum_note_quota_reservations (id TEXT PRIMARY KEY,scope TEXT NOT NULL,window TEXT NOT NULL,rows_read INTEGER NOT NULL CHECK(rows_read>=0),rows_written INTEGER NOT NULL CHECK(rows_written>=0),worker_requests INTEGER NOT NULL CHECK(worker_requests>=0),storage_bytes INTEGER NOT NULL CHECK(storage_bytes>=0)) STRICT',
 'CREATE TABLE ieum_note_quota_settlements (id TEXT PRIMARY KEY,scope TEXT NOT NULL,rows_read INTEGER NOT NULL CHECK(rows_read>=0),rows_written INTEGER NOT NULL CHECK(rows_written>=0),worker_requests INTEGER NOT NULL CHECK(worker_requests>=0),storage_bytes INTEGER NOT NULL CHECK(storage_bytes>=0)) STRICT',
 'CREATE TABLE ieum_note_quota_watermark (scope TEXT PRIMARY KEY,observed_at INTEGER NOT NULL CHECK(observed_at>=0),snapshot TEXT) STRICT',
 'CREATE TABLE ieum_note_quota_guard (ok INTEGER NOT NULL CHECK(ok=1)) STRICT'
];
export function createSyntheticJournalQuotaReservation(db,{syntheticOnly=false,sandboxAuthorized=false,scope}={}){
 if(syntheticOnly!==true||sandboxAuthorized!==true||!idOk(scope)||typeof db?.prepare!=='function'||typeof db?.batch!=='function')throw Error('RESEARCH_ONLY');
 const q=(s,...args)=>db.prepare(s).bind(...args);
 const available=q=>{let v=q.limit;for(const x of [q.used,q.reserved,q.inflight,q.safety])v=Math.max(0,v-x);return v};
 return Object.freeze({async reserve({id,action,now,snapshotBytes,projectedBytes,quota,cost}={}){
  try{
   if(!idOk(id)||!Object.hasOwn(actions,action)||quota?.reservationScope!==scope||quota.localReservationsExcluded!==true||cost?.includesReservationOverhead!==true||cost.action!==action)return wait('EVIDENCE_SCOPE');
   if(dims.some(k=>!validCap(quota[k]?.limit,freeCaps[k]))||!validCap(quota.cpuLimitMicros,10000))return wait('FREE_PLAN_CEILING');
   if(!validCap(cost.subrequests,50))return wait('FREE_PLAN_SUBREQUESTS');
   const review=reviewOwnerVaultBudget({syntheticOnly:true,intent:actions[action],now,snapshotBytes,projectedBytes,quota,cost});
   if(!review.allowed)return wait(review.reason);
   // Existing reservations must match all verified dimension windows; new windows require explicit reconciliation.
   const window=JSON.stringify(dims.map(k=>quota[k].validUntil));
   const snapshot=JSON.stringify([quota.cpuLimitMicros,quota.cpuSafetyMicros,...dims.map(k=>['limit','used','reserved','inflight','safety','validUntil'].map(p=>quota[k][p]))]);
   const ceilings=dims.map(k=>available(quota[k])-cost[k]);
   if(ceilings.some(n=>n<0))return wait('BUDGET_EXHAUSTED');
   // CHECK failure rejects the whole SQL batch, including a concurrent reservation.
   // Counts and sums are taken inside the same transaction, not a stale client-side read.
   const guard=q('INSERT INTO ieum_note_quota_guard(ok) SELECT CASE WHEN count(*)<1000 AND coalesce(sum(CASE WHEN scope<>? OR window<>? THEN 1 ELSE 0 END),0)=0 AND NOT EXISTS (SELECT 1 FROM ieum_note_quota_watermark WHERE scope=? AND (observed_at>? OR (observed_at=? AND snapshot IS NOT NULL AND snapshot<>?))) AND coalesce(sum(rows_read),0)<=? AND coalesce(sum(rows_written),0)<=? AND coalesce(sum(worker_requests),0)<=? AND coalesce(sum(storage_bytes),0)<=? THEN 1 ELSE 0 END FROM ieum_note_quota_reservations',scope,window,scope,quota.observedAt,quota.observedAt,snapshot,...ceilings);
   const r=await db.batch([guard,q('DELETE FROM ieum_note_quota_guard'),q('INSERT INTO ieum_note_quota_reservations VALUES(?,?,?,?,?,?,?)',id,scope,window,...dims.map(k=>cost[k])),q('INSERT INTO ieum_note_quota_watermark VALUES(?,?,?) ON CONFLICT(scope) DO UPDATE SET observed_at=excluded.observed_at,snapshot=excluded.snapshot',scope,quota.observedAt,snapshot)]);
   if(!Array.isArray(r)||r.length!==4||r.some(x=>x?.success!==true))return wait('RESERVATION_UNCONFIRMED');
   return {...locked,status:'LOCAL_JOURNAL_QUOTA_RESERVED',warning:review.warning,reservationId:id};
  }catch{return wait('RESERVATION_BLOCKED')}
 },async recordObservationFloor({observedAt,now,syntheticEvidence}={}){
  try{
   if(syntheticEvidence!==true||!Number.isSafeInteger(now)||!Number.isSafeInteger(observedAt)||observedAt<0||observedAt>now||now-observedAt>300000)return wait('OBSERVATION_EVIDENCE');
   const guard=q('INSERT INTO ieum_note_quota_guard(ok) SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM ieum_note_quota_watermark WHERE scope=? AND observed_at>?) THEN 1 ELSE 0 END',scope,observedAt);
   const update=q('INSERT INTO ieum_note_quota_watermark VALUES(?,?,NULL) ON CONFLICT(scope) DO UPDATE SET snapshot=CASE WHEN excluded.observed_at>observed_at THEN NULL ELSE snapshot END,observed_at=max(observed_at,excluded.observed_at)',scope,observedAt);
   const r=await db.batch([guard,q('DELETE FROM ieum_note_quota_guard'),update]);
   if(!Array.isArray(r)||r.length!==3||r.some(x=>x?.success!==true))return wait('OBSERVATION_UNCONFIRMED');
   return {...locked,status:'LOCAL_OBSERVATION_FLOOR_RECORDED'};
  }catch{return wait('OBSERVATION_BLOCKED')}
 },async settle({id,actual}={}){
  try{
   if(!idOk(id)||actual?.syntheticEvidence!==true||dims.some(k=>!validCap(actual[k],freeCaps[k])))return wait('SETTLEMENT_EVIDENCE');
   const values=dims.map(k=>actual[k]);
   // Retain the larger of reserved and observed usage until explicit provider reconciliation.
   const guard=q('INSERT INTO ieum_note_quota_guard(ok) SELECT CASE WHEN count(*)=1 THEN 1 ELSE 0 END FROM ieum_note_quota_reservations WHERE id=? AND scope=?',id,scope);
   const insert=q('INSERT INTO ieum_note_quota_settlements VALUES(?,?,?,?,?,?)',id,scope,...values);
   const update=q('UPDATE ieum_note_quota_reservations SET rows_read=max(rows_read,?),rows_written=max(rows_written,?),worker_requests=max(worker_requests,?),storage_bytes=max(storage_bytes,?) WHERE id=? AND scope=?',...values,id,scope);
   const r=await db.batch([guard,q('DELETE FROM ieum_note_quota_guard'),insert,update]);
   if(!Array.isArray(r)||r.length!==4||r.some(x=>x?.success!==true))return wait('SETTLEMENT_UNCONFIRMED');
   return {...locked,status:'LOCAL_JOURNAL_QUOTA_SETTLED_HELD',reservationId:id};
  }catch{return wait('SETTLEMENT_BLOCKED')}
 }});
}
