// IEUM INVEST — Owner: 박정호; AI assistance: 이음.
// Node-only in-memory research sandbox. No live D1, network, credentials or dispatch.
import {DatabaseSync} from 'node:sqlite';
import {d1Reservation} from './history-d1-reservation.mjs';
import {reviewFscQuota} from './history-fsc-quota-bridge.mjs';

const SIX=/^\d{6}$/;
const DATE=/^\d{8}$/;
const STAMP=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
function time(s){return typeof s==='string'&&STAMP.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s?Date.parse(s):NaN;}
function validDate(s){if(typeof s!=='string'||!DATE.test(s))return false;
 return Number.isFinite(time(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6)+'T00:00:00.000Z'));}
const locked=(status,reason)=>({status,reason,researchOnly:true,executionAuthorized:false,storageAuthorized:false,providerCalls:0});

export function createFscReservationSandbox(){
 // Deliberately private and ephemeral; not injected or tied to an existing database.
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE kr_supplement_reservation_v17(window_id TEXT PRIMARY KEY, capacity INTEGER NOT NULL, reserved INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE attempts(id TEXT PRIMARY KEY, pool TEXT NOT NULL, reset_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, state TEXT NOT NULL);`);
 // Adapt Node SQLite's synchronous changes count to the existing D1 result contract.
 const reserve=d1Reservation({prepare(sql){return {bind(...args){return {run(){const r=db.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes)}};}};}};}});
 let queue=Promise.resolve(),scope=null,lastClock=-Infinity,frozen=false;
 function serialized(fn){
  const job=queue.then(fn);
  queue=job.catch(()=>{frozen=true;});
  return job.catch(()=>{frozen=true;return locked('WAIT','SANDBOX_UNCERTAIN');});
 }
 function acceptClock(t){
  if(!Number.isFinite(t)||t<lastClock)return false;
  lastClock=t;return true;
 }
 function hold(input={}){
  // Copy only known primitive fields and scope array before entering queue.
  const {kind,symbol,date,now,evidence}=input;
  const e=evidence&&{...evidence,coveredOperations:Array.isArray(evidence.coveredOperations)?[...evidence.coveredOperations]:evidence.coveredOperations};
  return serialized(async()=>{
   const t=time(now);
   if(frozen)return locked('WAIT','RECONCILIATION_REQUIRED');
   if(!acceptClock(t))return locked('WAIT','CLOCK_INVALID');
   if(typeof symbol!=='string'||!SIX.test(symbol)||!validDate(date)||!['stock','etf'].includes(kind))return locked('WAIT','REQUEST_INVALID');
   const gate=reviewFscQuota({kind,now,evidence:e});
   if(gate.status!=='RESEARCH_PREFLIGHT_READY')return locked('WAIT',gate.reason);
   const id=gate.operation+':'+symbol+':'+date;
   if(db.prepare('SELECT id FROM attempts WHERE id=?').get(id))return locked('WAIT','DUPLICATE_REQUEST');
   // A scope switch can re-count previously reserved quota; do not allow it.
   if(scope!==null&&scope!==e.scope)return locked('WAIT','SCOPE_CHANGED');
   const reset=time(e.resetAt),start=time(e.windowStartAt);
   const group=e.scope==='SHARED_ACCOUNT'?'shared':gate.operation;
   // Conflicting boundaries in one pool must not create parallel budget buckets.
   const prefix=group+'|';
   const pool=prefix+e.windowStartAt+'|'+e.resetAt;
   const active=db.prepare('SELECT id FROM attempts WHERE state=? AND (reset_at<=? OR expires_at<=?) LIMIT 1').get('RESERVED',t,t);
   if(active){frozen=true;return locked('WAIT','UNRESOLVED_RESERVATION');}
   const conflict=db.prepare('SELECT window_id FROM kr_supplement_reservation_v17 WHERE substr(window_id,1,?)=?').all(prefix.length,prefix)
    .some(row=>{const [_,a,b]=row.window_id.split('|');return row.window_id!==pool&&time(a)<reset&&start<time(b);});
   if(conflict)return locked('WAIT','WINDOW_CONFLICT');
   // Existing primitive counts units, not requests. Its verified SQL accepts 1..100.
   if(e.costPerRequest>100)return locked('WAIT','RESERVATION_UNIT_UNSUPPORTED');
   const cap=gate.remainingAfterReserve;
   db.exec('BEGIN IMMEDIATE');
   try{
    db.prepare('INSERT INTO kr_supplement_reservation_v17(window_id,capacity,reserved) VALUES(?,?,0) ON CONFLICT(window_id) DO UPDATE SET capacity=min(capacity,excluded.capacity)').run(pool,cap);
    // Recheck cap atomically through the existing reservation SQL. It uses same local transaction.
    if(!await reserve(pool,e.costPerRequest)){db.exec('COMMIT');return locked('WAIT','POOL_EXHAUSTED');}
    db.prepare('INSERT INTO attempts VALUES(?,?,?,?,?)').run(id,pool,reset,Math.min(reset,time(e.observedAt)+300001),'RESERVED');
    db.exec('COMMIT');scope=e.scope;
    return {...locked('SANDBOX_RESERVED','SIMULATION_ONLY'),requestId:id};
   }catch{try{db.exec('ROLLBACK');}catch{}frozen=true;return locked('WAIT','RESERVATION_UNCERTAIN');}
  });
 }
 function settle({requestId,now,outcome}={}){
  return serialized(()=>{
   if(frozen)return locked('WAIT','RECONCILIATION_REQUIRED');
   const t=time(now);
   if(!acceptClock(t))return locked('WAIT','CLOCK_INVALID');
   if(typeof requestId!=='string'||!['CONFIRMED','REJECTED','TIMEOUT','UNKNOWN'].includes(outcome))return locked('WAIT','OUTCOME_INVALID');
   const row=db.prepare('SELECT state,reset_at,expires_at FROM attempts WHERE id=?').get(requestId);
   if(!row||row.state!=='RESERVED')return locked('WAIT','RESERVATION_NOT_PENDING');
   const uncertain=t>=row.reset_at||t>=row.expires_at||['TIMEOUT','UNKNOWN'].includes(outcome);
   db.prepare('UPDATE attempts SET state=? WHERE id=? AND state=?').run(uncertain?'UNCERTAIN':outcome,requestId,'RESERVED');
   if(uncertain)frozen=true; // no retry, refund or automatic reconciliation
   return locked(uncertain?'SANDBOX_UNCERTAIN':'SANDBOX_SETTLED',uncertain?'RECONCILIATION_REQUIRED':'NO_REFUND');
  });
 }
 return Object.freeze({hold,settle});
}
