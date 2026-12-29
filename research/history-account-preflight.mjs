// IEUM INVEST — 박정호 / AI assistance 이음. Advisory; no I/O or authorization.
import {quotaWindow} from './history-d1-meter.mjs';
import {storageBudget} from './history-storage-budget.mjs';
const safe=n=>Number.isSafeInteger(n)&&n>=0;
const fresh=(stamp,now,window)=>safe(stamp)&&stamp>=window.startAt&&stamp<=now&&now-stamp<=300000;
export function accountStoragePreflight({requested,now,estimate,quota,storage}={}){
 const wait=reason=>({status:'WAIT',reason,allowed:0,executionAuthorized:false,reservationRequired:true,researchOnly:true});
 const window=quotaWindow(now);
 if(!window||!safe(requested)||requested===0)return wait('INVALID_INPUT');
 // The diagnostic response is deliberately unverified. Never promote it to verified quota.
 if(estimate?.status!=='ANALYTICS_ESTIMATE'||estimate.verified!==false||estimate.executionAuthorized!==false||
    ![estimate.reads,estimate.writes].every(safe))return wait('ESTIMATE_MISSING');
 if(estimate.windowId!==window.windowId||!fresh(estimate.queriedThrough,now,window))return wait('ESTIMATE_STALE');
 // Independent, account-wide evidence: reserve for existing workloads, indexing and reservation overhead.
 if(quota?.verified!==true||quota.freeOnly!==true||quota.accountWide!==true||
    quota.overheadVerified!==true||quota.windowId!==window.windowId||quota.resetAt!==window.resetAt||
    !fresh(quota.observedAt,now,window))return wait('QUOTA_UNVERIFIED');
 // Bound storage at both account and target database scope, using conservative bytes per row.
 if(storage?.verified!==true||!fresh(storage.observedAt,now,window)||
    typeof storage.source!=='string'||!storage.source.trim())return wait('STORAGE_UNVERIFIED');
 let rows=requested;
 for(const scope of ['account','database']){
  const s=storage[scope];
  if(!s||![s.limit,s.used,s.reserved,s.costPerRow].every(safe)||s.costPerRow===0||
      s.used>s.limit||s.reserved>s.limit-s.used)return wait('STORAGE_INVALID');
  rows=Math.min(rows,Math.floor((s.limit-s.used-s.reserved)/s.costPerRow));
 }
 if(rows===0)return wait('STORAGE_EXHAUSTED');
 for(const metric of ['reads','writes','workerRequests']){
  const q=quota[metric];
  if(!q||![q.limit,q.used,q.reserved,q.costPerRow].every(safe)||q.costPerRow===0)return wait('QUOTA_INVALID');
 }
 // Analytics is a one-way veto: it can only reduce the independently established headroom.
 const adjusted={...quota,reads:{...quota.reads,used:Math.max(quota.reads.used,estimate.reads)},
     writes:{...quota.writes,used:Math.max(quota.writes.used,estimate.writes)}};
 const budget=storageBudget({requested:rows,quota:adjusted,now});
 if(budget.status!=='BUDGET_READY')return wait('ACCOUNT_BUDGET_WAIT');
 return {status:'ACCOUNT_PREFLIGHT_READY',reason:'ADVISORY_ONLY',allowed:budget.allowed,
    windowId:window.windowId,estimateVerified:false,executionAuthorized:false,reservationRequired:true,researchOnly:true};
}
