// Unified read-only collection management. Never executes requests, writes, or removes data.
import {forecastStorage} from './long-term-storage-forecast-candidate-v17.mjs';
import {planStorageRetention} from './long-term-storage-retention-candidate-v17.mjs';
import {planPriorityRecovery} from './long-term-priority-recovery-candidate-v17.mjs';
import {createCollectionNotice} from './long-term-collection-alert-candidate-v17.mjs';
const FRESH=15*60*1000;
const int=n=>Number.isSafeInteger(n)&&n>=0;
const fresh=(t,now)=>int(t)&&int(now)&&t<=now&&now-t<=FRESH;
const channel={KRX:'RECOVERY_KRX',US_HISTORY:'RECOVERY_US'};
const notice=(source,reason,extra={})=>createCollectionNotice({source,reason,...extra});
function paymentGate(q,profile,now){
 // A known restriction is never silently erased based on its age. Only a new confirmed unrestricted status can clear it.
 if(q?.profile!==profile)return null;
 if(q.rateLimited===true)return {...q,verifiedFree:false};
 return fresh(q.observedAt,now)?q:null;
}
export function coordinateCollection({scope,now,samples,nextBatchBytes=null,manifest,entries,calendars,capacity={},attemptedKeys=[],storageWriteCostConfirmedFree=false}={}){
 const forecast=forecastStorage({scope,now,samples,nextBatchBytes,manifest});
 const measurement=forecast.measuredAt!==undefined?samples.find(s=>s.at===forecast.measuredAt):null;
 const storage=measurement&&fresh(measurement.at,now)&&int(nextBatchBytes)&&nextBatchBytes>0&&storageWriteCostConfirmedFree===true?{verified:true,usedBytes:measurement.usedBytes,capacityBytes:measurement.capacityBytes,incomingBytes:nextBatchBytes}:null;
 const budgets=Object.fromEntries(Object.keys(channel).map(p=>[p,paymentGate(capacity?.[p],p,now)]));
 const recovery=planPriorityRecovery({entries,calendars,capacity:budgets,storage,attemptedKeys});
 const notices=forecast.alert?[forecast.alert]:[];
 // A real shortfall must be the cause for at least one otherwise eligible pending request.
 // Forecasts and request-budget limits alone never create a cleanup plan.
 const needsSpace=recovery.deferred.some(j=>j.reason==='storage_protected');
 let cleanup=null;
 if(needsSpace&&storage&&manifest?.scope===scope){
  const result=planStorageRetention({cause:'storage_capacity',storage,manifest,now});
  cleanup={status:result.status,requiredBytes:result.requiredBytes,reclaimableBytes:result.reclaimableBytes,proposedIds:result.proposedIds,requiresApproval:true,requiresRemeasurement:true};
  if(result.alert)notices.push(notice('RETENTION',result.alert.reason,{storage:result.alert.storage}));
 }else if(needsSpace)notices.push(notice('RETENTION','storage_capacity_unknown'));
 for(const a of recovery.alerts){
  const source=channel[a.profile];
  // Retention alert explains the shared storage shortfall; provider-specific restrictions remain independent.
  if(a.notice.reason==='storage_protected'&&needsSpace)continue;
  const reason=a.notice.reason==='storage_capacity_unknown'&&storageWriteCostConfirmedFree!==true?'storage_write_cost_unconfirmed':a.notice.reason;
  notices.push(notice(source,reason,{affected:a.notice.affected,needed:a.notice.needed,deferred:a.notice.deferred}));
 }
 // Unverified historical scope/calendar remains visible, even with no transport jobs.
 for(const [market,source] of [['KR','RECOVERY_KRX'],['US','RECOVERY_US']]){
  const unresolved=recovery.unresolved.filter(x=>x.id.startsWith(market+':'));
  if(unresolved.length&&!notices.some(n=>n.source===source))notices.push(notice(source,'data_incomplete',{affected:unresolved.map(x=>x.id.split(':').at(-1))}));
 }
 const instruments=entries.map(e=>{
  const id=e.instrument.id,c=recovery.coverage.find(x=>x.id===id);
  const latestStatus=c?.latestStatus??'unconfirmed';
  return {id,latestStatus,latestDate:c?.latestDate??null,historyScope:c?.historyScope??'unconfirmed',missingSessions:c?.missingSessions??null,latestPriceDataVerified:latestStatus==='verified',historicalReferencePreserved:true};
 });
 // The plan is not a transport authorization. After any cleanup a new measurement and new budget check are mandatory.
 const status=cleanup?.status==='cleanup_available'?'cleanup_review':recovery.planned.length?(recovery.deferred.length||recovery.unresolved.length?'partial_plan':'plan_ready'):recovery.deferred.length?'blocked':recovery.unresolved.length?'verification_needed':'covered';
 return {status,forecast,cleanup,recovery,instruments,notices,storageMeasuredForCollection:storage!==null,collectionAuthorization:false,networkRequests:0,actualDeletions:0,automaticPaidRequest:false,automaticRetry:false,globalAnalysisPause:false};
}
