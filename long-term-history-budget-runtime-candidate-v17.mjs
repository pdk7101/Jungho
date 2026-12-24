// Shared operation-level review contract for standalone Worker candidates.
// An environment snapshot is an owner-reviewed attestation, not a live billing measurement.
import {evaluateCloudflareBudget} from './long-term-cloudflare-metering-candidate-v17.mjs';
const HISTORY_OPERATIONS=Object.freeze({KR_BACKFILL:{calls:1,provider:'KRX'},KR_REGISTERED_WRITE:{calls:0,provider:null},US_DAILY:{calls:6,provider:'ALPACA'},KR_REPAIR_META_CLEANUP:{calls:0,provider:null,action:'cleanup'}});
function historyBudgetDecision(env,operation,now){
 const deny=reason=>({eligible:false,reason,operation});
 const spec=Object.hasOwn(HISTORY_OPERATIONS,operation)?HISTORY_OPERATIONS[operation]:null;
 if(!spec)return deny('operation_unconfirmed');
 let proof;try{proof=JSON.parse(env.V17_HISTORY_BUDGETS||'{}')[operation];}catch(_){return deny('measurement_unconfirmed');}
 if(!proof||proof.schema!=='v17-history-operation-budget'||proof.operation!==operation||typeof proof.reservationId!=='string'||!/^[A-Za-z0-9:_-]{8,80}$/.test(proof.reservationId)||proof.scope?.accountScope!==env.V17_HISTORY_ACCOUNT_SCOPE||proof.scope?.databaseScope!==env.V17_HISTORY_DATABASE_SCOPE)return deny('measurement_unconfirmed');
 const action=spec.action||'collect';
 if(spec.calls){
  if(proof.statusLedgerCostIncluded!==true)return deny('operation_cost_unconfirmed');
  const p=proof.provider;
  if(p?.name!==spec.provider||p.verifiedFree!==true||p.rateLimited!==false||!Number.isSafeInteger(p.observedAt)||p.observedAt>now||now-p.observedAt>15*60000||!Number.isSafeInteger(p.remaining)||p.remaining<spec.calls)return deny(p?.rateLimited===true?'rate_limited':'provider_capacity_unconfirmed');
 }
 const decision=evaluateCloudflareBudget({scope:proof.scope,policy:proof.policy,account:proof.account,measurement:proof.measurement,estimate:proof.estimate,action,now});
 if(!decision.eligible)return deny(decision.reason);
 // Reserve room even for the claim ledger's own metadata write.
 if(action==='cleanup'&&proof.estimate.storageGrowthBytes===0)return deny('operation_cost_unconfirmed');
 // A conservative 10% margin is a project policy, not a provider quota.
 const l=proof.policy.limits,a=proof.account,e=proof.estimate,m=proof.measurement;
 if(action==='collect'&&[ [a.storageBytes+e.storageGrowthBytes,l.accountStorageBytes],[m.usedBytes+e.storageGrowthBytes,l.databaseStorageBytes] ].some(([used,limit])=>used>limit*0.9))return deny('storage_headroom');
 if([ [a.rowsRead+e.rowsRead,l.rowsReadPerDay],[a.rowsWritten+e.rowsWritten,l.rowsWrittenPerDay],[a.workerRequests+e.workerRequests,l.workerRequestsPerDay] ].some(([used,limit])=>used>limit*0.9))return deny('usage_budget_exhausted');
 return {eligible:true,reason:'ok',operation,reservationId:proof.reservationId,...(spec.calls?{providerObservedAt:proof.provider.observedAt}:{})};
}
// Do not expose the attestation, reservation identifier, scoped IDs, or account counters to clients.
function publicHistoryBudget(decision){return {operation:decision.operation,eligible:decision.eligible,reason:decision.reason};}
export {historyBudgetDecision,publicHistoryBudget};
