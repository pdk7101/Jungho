// IEUM INVEST — 박정호 / AI assistance 이음.
// Pure advisory calculation; no I/O, no production authorization.
import {quotaWindow} from './history-d1-meter.mjs';
const safe=n=>Number.isSafeInteger(n)&&n>=0;
export function historyAttemptBudget({now,policy,ledger}={}){
 const wait=reason=>({status:'WAIT',reason,allowed:0,executionAuthorized:false,researchOnly:true});
 const window=quotaWindow(now);
 if(!window||policy?.verified!==true||policy?.freeOnly!==true||
 !safe(policy.maxAttempts)||policy.maxAttempts===0||!safe(policy.minIntervalMs)||policy.minIntervalMs===0)return wait('POLICY_UNVERIFIED');
 if(ledger?.verified!==true||ledger.windowId!==window.windowId||!safe(ledger.attempts)||
 !safe(ledger.observedAt)||ledger.observedAt<window.startAt||ledger.observedAt>now||now-ledger.observedAt>300000)return wait('LEDGER_UNVERIFIED');
 if(ledger.attempts>=policy.maxAttempts)return wait('ATTEMPT_LIMIT');
 if(ledger.attempts===0){if(ledger.lastAttemptAt!==null)return wait('LEDGER_INCONSISTENT');}
 else if(!safe(ledger.lastAttemptAt)||ledger.lastAttemptAt<window.startAt||ledger.lastAttemptAt>ledger.observedAt)return wait('LEDGER_INCONSISTENT');
 else if(now-ledger.lastAttemptAt<policy.minIntervalMs)return wait('COOLDOWN');
 return {status:'ATTEMPT_ADVISORY_READY',allowed:1,windowId:window.windowId,atomicReservationRequired:true,executionAuthorized:false,researchOnly:true};
}
