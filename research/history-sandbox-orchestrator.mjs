// IEUM INVEST — 박정호 / AI assistance 이음. No production authorization.
import {accountStoragePreflight} from './history-account-preflight.mjs';
import {meteredHistoryAttempt} from './history-metered-attempt.mjs';
import {meteredD1Storage} from './history-metered-d1-storage.mjs';
export async function historySandboxOrchestrator(input={}){
 const base={status:'WAIT',reason:'RESEARCH_LOCK',attempt:null,storage:null,executionAuthorized:false,researchOnly:true};
 const {db,clock,rows,policy,ledger,estimate,quota,storage,sandboxAuthorized}=input;
 if(sandboxAuthorized!==true||typeof clock!=='function'||!Array.isArray(rows)||!rows.length)return base;
 let now;try{now=clock()}catch{return base;}
 const check=accountStoragePreflight({requested:rows.length,now,estimate,quota,storage});
 if(check.status!=='ACCOUNT_PREFLIGHT_READY')return {...base,reason:check.reason};
 const attempt=await meteredHistoryAttempt({db,clock,policy,ledger,estimate,quota,storage,sandboxAuthorized:true});
 if(attempt.status!=='RESERVED')return {...base,attempt,status:attempt.status,reason:attempt.reason};
 // Charge measured attempt overhead again against available headroom; never refund.
 const charged={...quota};
 for(const [key,delta] of [['reads',attempt.meter.reads],['writes',attempt.meter.writes],['workerRequests',policy.reservationOverhead.workerRequests]]){
  const used=quota[key].used+delta;
  if(!Number.isSafeInteger(used))return {...base,attempt,reason:'OVERHEAD_OVERFLOW'};
  charged[key]={...quota[key],used};
 }
 let after;try{after=clock()}catch{return {...base,attempt,reason:'CLOCK_UNAVAILABLE'};}
 const next=accountStoragePreflight({requested:check.allowed,now:after,estimate,quota:charged,storage});
 if(after<now||next.windowId!==check.windowId||next.status!=='ACCOUNT_PREFLIGHT_READY')return {...base,attempt,reason:'POST_ATTEMPT_PREFLIGHT_WAIT'};
 const saved=await meteredD1Storage({db,clock,rows:rows.slice(0,next.allowed),estimate,quota:charged,storage,sandboxAuthorized:true});
 return {...base,attempt,storage:saved,status:saved.status,reason:saved.reason};
}
