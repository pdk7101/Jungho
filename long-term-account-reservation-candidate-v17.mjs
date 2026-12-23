// Local SQLite account-wide reservation rehearsal; not a Cloudflare/distributed adapter.
// One explicitly initialized file, multiple registered target databases, no real requests.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {openSync,closeSync,statSync} from 'node:fs';
import {evaluateCloudflareBudget,coordinateMeteredCollection} from './long-term-cloudflare-metering-candidate-v17.mjs';
import {combineReservationCost} from './long-term-durable-reservation-candidate-v17.mjs';
const profiles=['KRX','US_HISTORY'], counters=['rowsRead','rowsWritten','workerRequests'];
const offline={collectionAuthorization:false,actualNetworkRequests:0,actualProductionWrites:0};
const int=n=>Number.isSafeInteger(n)&&n>=0;
const scopeOK=s=>typeof s==='string'&&/^[A-Za-z0-9:_-]{1,80}$/.test(s);
const fresh=(t,n)=>int(t)&&int(n)&&t<=n&&n-t<=15*60000;
const day=n=>new Date(n).toISOString().slice(0,10);
const digest=s=>createHash('sha256').update(s).digest('hex');
const json=JSON.stringify;
const copy=structuredClone;
const MAX_RECORDS=512,MAX_EVENTS=2048;
const pick=(x,keys)=>Object.fromEntries(keys.map(k=>[k,x?.[k]]));
function safeMeter(m){
 const policy=pick(m.policy,['accountScope','plan','reviewed','reviewedAt']);
 policy.limits=pick(m.policy.limits,['accountStorageBytes','databaseStorageBytes','rowsReadPerDay','rowsWrittenPerDay','workerRequestsPerDay','workerCpuMsPerInvocation','d1QueriesPerInvocation']);
 return {policy,account:pick(m.account,['accountScope','plan','verified','scopeKind','upperBoundIncludesReserved','observedAt','usageThrough','utcDay','storageBytes',...counters]),measurements:m.measurements.map(x=>pick(x,['accountScope','databaseScope','observedAt','verified','source','usedBytes'])),capacity:Object.fromEntries(profiles.map(p=>[p,pick(m.capacity[p],['profile','verifiedFree','rateLimited','remaining','observedAt'])]))};
}
function configuration(config){
 const c=JSON.parse(json(config));
 if(!scopeOK(c?.accountScope)||!Array.isArray(c.targets)||!c.targets.length||c.targets.length>20||!c.targets.every(t=>scopeOK(t.databaseScope)&&Array.isArray(t.collection?.entries))||new Set(c.targets.map(t=>t.databaseScope)).size!==c.targets.length)throw Error('invalid account target configuration');
 return c;
}
function validMeter(c,m,now){
 if(!int(now)||now>8640000000000000||m?.account?.accountScope!==c.accountScope||!Array.isArray(m.measurements)||m.measurements.length!==c.targets.length||new Set(m.measurements.map(x=>x?.databaseScope)).size!==c.targets.length)return false;
 let total=0;
 for(const t of c.targets){
  const scope={accountScope:c.accountScope,databaseScope:t.databaseScope};
  const measurement=m.measurements.find(x=>x?.databaseScope===scope.databaseScope);
  const estimate={...scope,action:'collect',reviewedAt:now,conservativeUpperBound:true,storageGrowthBytes:1,rowsRead:0,rowsWritten:1,workerRequests:0,workerCpuMs:1,d1Queries:1};
  const checked=evaluateCloudflareBudget({scope,now,policy:m.policy,account:m.account,measurement,estimate});
  if(!checked.sample)return false;
  total+=measurement.usedBytes;
 }
 return int(total)&&total<=m.account.storageBytes&&profiles.every(p=>{
  const q=m.capacity?.[p];return q?.profile===p&&typeof q.rateLimited==='boolean'&&typeof q.verifiedFree==='boolean'&&int(q.remaining)&&fresh(q.observedAt,now);
 });
}
function initializeState(c,m,now){
 if(!validMeter(c,m,now))throw Error('account measurement unconfirmed');
 return {revision:0,lastNow:now,meter:safeMeter(m),records:[],limits:profiles.filter(p=>m.capacity[p].rateLimited),events:[]};
}
function response(s,status,extra={}){return {status,revision:s.revision,...extra,...offline};}
function addEvent(s,kind,now,details){
 s.revision++;s.lastNow=now;s.events.push({revision:s.revision,kind,now,...details});
}
function reserve(c,s,a){
 if(s.records.length>=MAX_RECORDS)return response(s,'audit_capacity_exhausted');
 const t=c.targets.find(t=>t.databaseScope===a.databaseScope);
 if(!t)return response(s,'unknown_database');
 if(typeof a.jobKey!=='string'||a.jobKey.length>100)return response(s,'invalid_job');
 if(s.records.some(r=>r.key===a.jobKey))return response(s,'duplicate');
 const scope={accountScope:c.accountScope,databaseScope:t.databaseScope};
 const estimate=combineReservationCost(a.estimate,a.auditEstimate,a.now);
 if(!estimate||estimate.accountScope!==scope.accountScope||estimate.databaseScope!==scope.databaseScope)return response(s,'audit_cost_unconfirmed');
 if(!validMeter(c,s.meter,a.now))return response(s,'measurement_unconfirmed');
 const held=s.records.filter(r=>r.accountedAt===null);
 const account=copy(s.meter.account),measurement=copy(s.meter.measurements.find(m=>m.databaseScope===scope.databaseScope)),capacity=copy(s.meter.capacity);
 for(const r of held){
  for(const k of counters)account[k]+=r.cost[k];
  account.storageBytes+=r.cost.storageGrowthBytes;
  if(r.databaseScope===scope.databaseScope)measurement.usedBytes+=r.cost.storageGrowthBytes;
  capacity[r.profile].remaining=Math.max(0,capacity[r.profile].remaining-1);
 }
 for(const p of s.limits)capacity[p].rateLimited=true;
 const plan=coordinateMeteredCollection({metering:{scope,now:a.now,policy:s.meter.policy,account,measurement,estimate},collection:{...t.collection,capacity,attemptedKeys:[...new Set([...(t.collection.attemptedKeys??[]),...s.records.map(r=>r.key)])]}});
 if(!plan.metering.eligible)return response(s,'metering_blocked',{reason:plan.metering.reason});
 const job=plan.recovery.planned.find(j=>j.key===a.jobKey);
 if(!job)return response(s,'not_planned');
 const record={id:s.revision+1,key:job.key,profile:job.profile,databaseScope:t.databaseScope,reservedAt:a.now,day:day(a.now),cost:Object.fromEntries([...counters,'storageGrowthBytes'].map(k=>[k,estimate[k]])),outcome:'reserved',finishedAt:null,accountedAt:null};
 s.records.push(record);addEvent(s,'reserve',a.now,{id:record.id,key:record.key,databaseScope:record.databaseScope});
 return response(s,'reserved_simulation',{reservation:copy(record)});
}
function finish(s,a){
 const r=s.records.find(r=>r.id===a.id);
 if(!r||r.outcome!=='reserved'||!['verified','incomplete','failed','unknown','rate_limited'].includes(a.outcome))return response(s,'invalid_outcome');
 r.outcome=a.outcome;r.finishedAt=a.now;
 if(a.outcome==='rate_limited'&&!s.limits.includes(r.profile))s.limits.push(r.profile);
 addEvent(s,'finish',a.now,{id:r.id,outcome:a.outcome});return response(s,'recorded_simulation');
}
function refresh(c,s,a){
 const m=a.meter,e=a.evidence;
 if(!validMeter(c,m,a.now)||m.account.usageThrough<=s.meter.account.usageThrough)return response(s,'measurement_unconfirmed');
 if(m.account.utcDay===s.meter.account.utcDay&&counters.some(k=>m.account[k]<s.meter.account[k]))return response(s,'usage_regression');
 if(e?.accountScope!==c.accountScope||e.reviewed!==true||e.coverage!=='account_storage_daily_and_provider'||e.observedAt!==m.account.usageThrough||!Array.isArray(e.settledIds)||new Set(e.settledIds).size!==e.settledIds.length)return response(s,'reconciliation_unconfirmed');
 const settled=[];
 for(const id of e.settledIds){
  const r=s.records.find(r=>r.id===id);
  // Never automatically clear reserved, failed or unknown operations, even after midnight.
  const measured=m.measurements.find(x=>x.databaseScope===r?.databaseScope);
  if(!r||r.accountedAt!==null||r.outcome!=='verified'||r.finishedAt>m.account.usageThrough||measured.observedAt<r.finishedAt||m.capacity[r.profile].observedAt<r.finishedAt)return response(s,'reconciliation_unconfirmed');
  settled.push(r);
 }
 // Every unresolved hold remains fully charged on the new measurement; daily counters alone reset.
 for(const r of settled)r.accountedAt=m.account.usageThrough;
 for(const p of profiles)if(m.capacity[p].rateLimited&&!s.limits.includes(p))s.limits.push(p);
 const changedDay=m.account.utcDay!==s.meter.account.utcDay;
 s.meter=safeMeter(m);addEvent(s,'refresh',a.now,{day:m.account.utcDay,settledIds:[...e.settledIds]});
 return response(s,'reconciled_simulation',{changedDay,settledCount:settled.length,heldCount:s.records.filter(r=>r.accountedAt===null).length});
}
function setup(path,config,initial,create){
 const c=configuration(config),fingerprint=digest(json(c));
 if(typeof path!=='string'||!path.endsWith('.account-reservation-test.sqlite'))throw Error('isolated rehearsal filename required');
 const initialState=create?initializeState(c,initial?.meter,initial?.now):null;
 if(create){const fd=openSync(path,'wx',0o600);closeSync(fd);}else if(!statSync(path).isFile())throw Error('missing reservation file');
 const db=new DatabaseSync(path);
 try{
  db.exec('PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;');
  const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}};
  if(create)tx(()=>{db.exec('CREATE TABLE ledger(id INTEGER PRIMARY KEY CHECK(id=1), configuration TEXT NOT NULL, revision INTEGER NOT NULL, state TEXT NOT NULL, checksum TEXT NOT NULL)');const state=json(initialState);db.prepare('INSERT INTO ledger VALUES(1,?,0,?,?)').run(fingerprint,state,digest(state));});
  function read(){
   const r=db.prepare('SELECT * FROM ledger WHERE id=1').get();
   if(!r||r.configuration!==fingerprint||r.checksum!==digest(r.state))throw Error('ledger identity or integrity mismatch');
   const s=JSON.parse(r.state);
   if(s.revision!==r.revision||s.events.length!==s.revision||s.records.length>MAX_RECORDS||s.revision>MAX_EVENTS||s.events.some((e,i)=>e.revision!==i+1))throw Error('invalid ledger state');
   return s;
  }
  function change(kind,a={}){
   return tx(()=>{
    const s=read(),old=s.revision;
    if(a.expectedRevision!==old)return response(s,'revision_conflict');
    if(!int(a.now)||a.now<s.lastNow||a.now>8640000000000000)return response(s,'invalid_clock');
    if(old>=MAX_EVENTS)return response(s,'audit_capacity_exhausted');
    const result=kind==='reserve'?reserve(c,s,a):kind==='finish'?finish(s,a):refresh(c,s,a);
    if(s.revision!==old){const state=json(s);if(db.prepare('UPDATE ledger SET revision=?,state=?,checksum=? WHERE id=1 AND revision=?').run(s.revision,state,digest(state),old).changes!==1)throw Error('revision conflict');}
    return result;
   });
  }
  const snapshot=()=>tx(()=>({...copy(read()),...offline,localFileBytes:statSync(path).size}));
  snapshot();
  return Object.freeze({snapshot,reserve:a=>change('reserve',a),finish:a=>change('finish',a),refresh:a=>change('refresh',a),close:()=>db.close()});
 }catch(e){db.close();throw e;}
}
export const initializeAccountReservationRehearsal=(path,config,initial)=>setup(path,config,initial,true);
export const openAccountReservationRehearsal=(path,config)=>setup(path,config,null,false);
