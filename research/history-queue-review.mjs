// IEUM INVEST — Owner 박정호; AI assistance 이음. Offline research only.
import {historyTargets} from './history-instrument-lifecycle.mjs';
import {ACCOUNTS} from '../instrument-registry.mjs';

const locked={researchOnly:true,dispatchAuthorized:false,executionAuthorized:false,storageAuthorized:false,deleteStored:false,providerCalls:0,retryAuthorized:false,refundAuthorized:false};
const wait=reason=>({...locked,status:'WAIT',reason,decisions:[],manualQueueReviewRequired:true});
const revision=v=>Number.isSafeInteger(v)&&v>0;

// Reviewed snapshot assertions are not authentication. A future authoritative adapter
// must supply a complete registry and durable monotonic revision; current Worker
// watchlist response has no such revision. Never manufacture it from local time.
function snapshot(s){
 if(s?.complete!==true||s.reviewed!==true||!revision(s.revision))throw Error('SNAPSHOT_UNVERIFIED');
 const targets=historyTargets(s.registry);
 for(const i of targets){
  if(i.market==='KR'?!['KRX-ETF','KOSPI','KOSDAQ'].includes(i.venue):i.venue!=='US')throw Error('REGISTRY_IDENTITY');
 }
 for(const [key,h] of Object.entries(s.registry.holdings)){
  const i=s.registry.catalog[h.instrumentId],account=key.split('|')[0];
  if(!i||typeof i.symbol!=='string'||!Object.hasOwn(ACCOUNTS,account)||ACCOUNTS[account]!==i.market||
     key!==account+'|'+h.instrumentId||h.instrumentId!==i.market+':'+i.venue+':'+i.symbol||
     (i.market==='KR'?!['KRX-ETF','KOSPI','KOSDAQ'].includes(i.venue)||!/^[0-9A-Z]{6}$/.test(i.symbol):i.venue!=='US'||!/^[A-Z][A-Z0-9.-]{0,14}$/.test(i.symbol)))throw Error('REGISTRY_IDENTITY');
 }
 return {revision:s.revision,ids:new Set(targets.map(i=>i.id))};
}

export function reviewHistoryQueue(input){
 try{
  const {planned,current,requests}=input??{};
  const before=snapshot(planned),after=snapshot(current);
  if(after.revision<before.revision)return wait('REVISION_ROLLBACK');
  if(after.revision===before.revision&&(before.ids.size!==after.ids.size||[...before.ids].some(id=>!after.ids.has(id))))return wait('REVISION_SCOPE_CONFLICT');
  if(!Array.isArray(requests)||requests.length>25200)return wait('QUEUE_INVALID');
  const seen=new Set(),decisions=[];
  for(const r of requests){
   if(!r||typeof r.id!=='string'||!/^[A-Za-z0-9._:-]{1,128}$/.test(r.id)||seen.has(r.id)||
     r.revision!==before.revision||!['QUEUED','IN_FLIGHT'].includes(r.state)||
     !Array.isArray(r.targetIds)||!r.targetIds.length||r.targetIds.length>100||
     new Set(r.targetIds).size!==r.targetIds.length||r.targetIds.some(id=>!before.ids.has(id)))return wait('QUEUE_INVALID');
   seen.add(r.id);
   const removed=r.targetIds.filter(id=>!after.ids.has(id)).length;
   // An already-started provider request cannot be undone or refunded. Do not retry.
   const action=r.state==='IN_FLIGHT'?'RECONCILE_NO_RETRY':
     removed===r.targetIds.length?'CANCEL_PROPOSED':
     after.revision!==before.revision?'REPLAN_REQUIRED':'KEEP_REVIEW_ONLY';
   decisions.push({id:r.id,action,removedTargetCount:removed});
  }
  return {...locked,status:'QUEUE_REVIEW_READY',reason:'NO_EXECUTION_AUTHORITY',decisions,manualQueueReviewRequired:true};
 }catch{return wait('SNAPSHOT_OR_REGISTRY_UNVERIFIED');}
}
