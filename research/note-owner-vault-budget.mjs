// IEUM INVEST — 박정호 / AI 보조 이음. Advisory budget policy, never authorizes execution.
import {planQuota} from './free-quota-plan.mjs';
const MAX=1024*1024;
const safe=n=>Number.isSafeInteger(n)&&n>=0;
const dimensions=['rowsRead','rowsWritten','workerRequests','storageBytes'];
const base={executionAuthorized:false,storageAuthorized:false,reservationRequired:true,providerCalls:0,autoPurge:false,researchOnly:true};
const wait=(reason,warning='unknown')=>({...base,status:'WAIT',allowed:false,reason,warning});
const fresh=(e,now)=>e?.verified===true&&typeof e.source==='string'&&!!e.source.trim()&&safe(e.observedAt)&&e.observedAt<=now&&now-e.observedAt<=300000;
// Costs must be separately evidenced for a selected deployment adapter. SQLite metrics
// are NOT Cloudflare billing/CPU evidence and cannot authorize a live write.
export function reviewOwnerVaultBudget({syntheticOnly=false,intent,now,snapshotBytes,snapshotLimit=MAX,projectedBytes,quota,cost}={}){
 if(syntheticOnly!==true||!['read','manual-write','background-write'].includes(intent)||!safe(now)||!safe(snapshotLimit)||snapshotLimit<1024||snapshotLimit>MAX||!safe(snapshotBytes)||snapshotBytes>snapshotLimit)return wait('INPUT');
 const write=intent!=='read',target=write?projectedBytes:snapshotBytes;
 if(!safe(target))return wait('PROJECTION_UNKNOWN');
 const warning=Math.max(snapshotBytes,target)*100>=snapshotLimit*85?'critical':Math.max(snapshotBytes,target)*100>=snapshotLimit*70?'warning':'normal';
 if(target>snapshotLimit)return wait('SNAPSHOT_LIMIT',warning);
 if(intent==='background-write'&&warning==='critical')return wait('OPTIONAL_WRITE_HOLD',warning);
 if(!fresh(quota,now)||quota.freeOnly!==true||!fresh(cost,now)||cost.scope!=='verified-provider-adapter'||cost.intent!==intent)return wait('FREE_BUDGET_OR_COST_UNVERIFIED',warning);
 if(!safe(cost.cpuMicros)||cost.cpuMicros===0||!safe(quota.cpuLimitMicros)||quota.cpuLimitMicros===0||!safe(quota.cpuSafetyMicros)||quota.cpuSafetyMicros>=quota.cpuLimitMicros||cost.cpuMicros>quota.cpuLimitMicros-quota.cpuSafetyMicros)return wait('CPU_BUDGET',warning);
 for(const name of dimensions){
  const q=quota[name],unit=cost[name];
  if(!q||!safe(unit)||!safe(q.limit)||!safe(q.used)||!safe(q.reserved)||!safe(q.inflight)||!safe(q.safety)||
     !safe(q.validUntil)||q.validUntil<=now||q.used>q.limit)return wait('DIMENSION_UNKNOWN',warning);
  // No allowance from unused dimensions is transferred to another dimension.
  if(unit===0)continue;
  const plan=planQuota({...q,unitCost:unit,userCap:1,eligible:1,rightsConfirmed:true});
  if(!plan.allowed)return wait('BUDGET_EXHAUSTED_'+name,warning);
 }
 if(cost.rowsRead<1||cost.workerRequests<1||write&&cost.rowsWritten<1)return wait('COST_INCOMPLETE',warning);
 return {...base,status:'BUDGET_PLAN_READY',allowed:true,reason:'PLAN_ONLY',warning};
}
