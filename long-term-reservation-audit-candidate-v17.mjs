// Offline rehearsal of a single account/database reservation epoch.
// Not a distributed lock, production storage adapter, execution authorization or billing guarantee.
import {coordinateMeteredCollection} from './long-term-cloudflare-metering-candidate-v17.mjs';
const int=n=>Number.isSafeInteger(n)&&n>=0;
const profiles=['KRX','US_HISTORY'];
const costs=['rowsRead','rowsWritten','workerRequests','storageGrowthBytes'];
const outcomes=['verified','incomplete','rate_limited','failed','unknown'];
const clone=structuredClone;
const result=(status,revision,extra={})=>({status,revision,...extra,collectionAuthorization:false,actualNetworkRequests:0,actualStorageWrites:0});
export function createReservationRehearsal({metering,collection}={}){
 // Fixed verified baseline for one short-lived epoch. No refresh/reset or refund:
 // real reconciliation and durable account-wide serialization are intentionally separate.
 const base=clone(metering),input=clone(collection);
 if(!base||!input||!int(base.now))throw Error('invalid reservation baseline');
 let revision=0,lastNow=base.now;
 const records=[],limited=new Set();
 const snapshot=()=>({revision,records:clone(records),limitedProfiles:[...limited],actualNetworkRequests:0,actualStorageWrites:0});
 function plan(now,estimate){
  const sums=Object.fromEntries(costs.map(k=>[k,records.reduce((s,r)=>s+r.cost[k],0)]));
  if(!costs.every(k=>int(sums[k])))return null;
  const account={...base.account},measurement={...base.measurement};
  for(const k of ['rowsRead','rowsWritten','workerRequests'])account[k]+=sums[k];
  account.storageBytes+=sums.storageGrowthBytes;measurement.usedBytes+=sums.storageGrowthBytes;
  const capacity=clone(input.capacity??{});
  for(const p of profiles)if(capacity[p]){
   capacity[p].remaining=Math.max(0,capacity[p].remaining-records.filter(r=>r.profile===p).length);
   if(limited.has(p))capacity[p].rateLimited=true;
  }
  return coordinateMeteredCollection({
   metering:{...base,now,account,measurement,estimate},
   collection:{...input,capacity,attemptedKeys:[...new Set([...(input.attemptedKeys??[]),...records.map(r=>r.key)])]}
  });
 }
 function reserve({expectedRevision,now,jobKey,estimate}={}){
  if(expectedRevision!==revision)return result('revision_conflict',revision);
  if(!int(now)||now<lastNow)return result('invalid_clock',revision);
  if(typeof jobKey!=='string'||jobKey.length>100)return result('invalid_job',revision);
  if(records.some(r=>r.key===jobKey))return result('duplicate',revision);
  let p;try{p=plan(now,estimate);}catch{return result('invalid_input',revision);}
  if(!p?.metering?.eligible)return result('metering_blocked',revision,{reason:p?.metering?.reason??'invalid_input'});
  const job=p.recovery.planned.find(j=>j.key===jobKey);
  if(!job)return result('not_planned',revision);
  if(limited.has(job.profile))return result('provider_blocked',revision);
  // One simulated CAS transition: record conservative cost before any hypothetical request.
  const record={id:revision+1,key:job.key,profile:job.profile,at:now,cost:Object.fromEntries(costs.map(k=>[k,estimate[k]])),outcome:'reserved'};
  records.push(record);revision++;lastNow=now;
  return result('reserved_simulation',revision,{reservation:clone(record)});
 }
 function finish({expectedRevision,now,id,outcome}={}){
  if(expectedRevision!==revision)return result('revision_conflict',revision);
  if(!int(now)||now<lastNow)return result('invalid_clock',revision);
  const record=records.find(r=>r.id===id);
  if(!record||record.outcome!=='reserved'||!outcomes.includes(outcome))return result('invalid_outcome',revision);
  record.outcome=outcome;record.finishedAt=now;revision++;lastNow=now;
  if(outcome==='rate_limited')limited.add(record.profile);
  // Even failed or unknown outcomes retain their full reservation; no implicit retry/refund.
  return result('recorded_simulation',revision);
 }
 return Object.freeze({snapshot,reserve,finish});
}
