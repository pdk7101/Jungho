// IEUM INVEST — 박정호 / AI assistance 이음. Sandbox only.
import {historyAttemptBudget} from './history-attempt-budget.mjs';
export const RESERVE_ATTEMPT_SQL=`UPDATE kr_history_attempt_budget_v17
SET attempts=attempts+1,last_attempt_at=?
WHERE window_id=? AND max_attempts=? AND min_interval_ms=?
AND attempts<? AND (last_attempt_at IS NULL OR last_attempt_at<=?-min_interval_ms)`;
export async function reserveHistoryAttempt({db,now,policy,ledger,sandboxAuthorized}={}){
 const result=(status,reason)=>({status,reason,executionAuthorized:false,researchOnly:true});
 if(sandboxAuthorized!==true||typeof db?.prepare!=='function')return result('WAIT','RESEARCH_LOCK');
 const gate=historyAttemptBudget({now,policy,ledger});
 if(gate.allowed!==1)return result('WAIT',gate.reason);
 try{
  const r=await db.prepare(RESERVE_ATTEMPT_SQL).bind(now,gate.windowId,policy.maxAttempts,policy.minIntervalMs,policy.maxAttempts,now).run();
  if(r?.success===true&&r.meta?.changes===1)return result('RESERVED','SANDBOX_ONLY');
  if(r?.success===true&&r.meta?.changes===0)return result('WAIT','ATOMIC_LIMIT_OR_COOLDOWN');
  return result('UNCERTAIN','NO_REFUND');
 }catch{return result('UNCERTAIN','NO_REFUND');}
}
