// IEUM INVEST — 박정호; AI assistance 이음. Offline advisory only.
import {reviewFscQuota} from './history-fsc-quota-bridge.mjs';
export function reviewQueueQuota({kind,now,evidence,pending,requestId}={}){
 const locked={dispatchAuthorized:false,executionAuthorized:false,storageAuthorized:false,providerCalls:0};
 const wait=reason=>({...locked,status:'WAIT',reason});
 const base=reviewFscQuota({kind,now,evidence});
 if(base.status!=='RESEARCH_PREFLIGHT_READY')return wait(base.reason);
 if(!Array.isArray(pending)||pending.length>25200||typeof requestId!=='string')return wait('QUEUE_UNVERIFIED');
 const seen=new Set();let additional=0,found=false;
 for(const r of pending){
 if(!r||typeof r.id!=='string'||!/^[A-Za-z0-9._:-]{1,128}$/.test(r.id)||seen.has(r.id)||!['stock','etf'].includes(r.kind)||r.state!=='QUEUED'||!Number.isSafeInteger(r.calls)||r.calls<1||r.calls>25200)return wait('QUEUE_UNVERIFIED');
 seen.add(r.id);
 if(r.id===requestId){if(r.kind!==kind)return wait('SCOPE_MISMATCH');found=true}
 if(evidence.scope==='SHARED_ACCOUNT'||r.kind===kind){
 additional+=r.calls*evidence.costPerRequest;
 if(!Number.isSafeInteger(additional))return wait('COST_OVERFLOW');
 }
 }
 if(!found)return wait('REQUEST_MISSING');
 if(additional>base.remainingAfterReserve)return wait('QUEUE_EXCEEDS_FREE_CAPACITY');
 return {...locked,status:'QUEUE_QUOTA_REVIEW_READY',remainingAfterQueue:base.remainingAfterReserve-additional,additionalReservedCost:additional,atomicReservationRequired:true};
}
