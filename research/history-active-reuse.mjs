// IEUM INVEST — 박정호. Research-only scope gate.
import {historyTargets} from './history-instrument-lifecycle.mjs';
import {auditV17Reuse} from './history-v17-reuse-inventory.mjs';
export function auditActiveHistory(registry, context, audit = auditV17Reuse) {
 const wait=reason=>({status:'WAIT',reason,tasks:[],executionAuthorized:false,storageAuthorized:false,providerCalls:0});
 try {
  if(!['KR','US'].includes(context?.market)||!Array.isArray(context.instruments))return wait('CONTEXT_UNVERIFIED');
  const active=historyTargets(registry).filter(i=>i.market===context.market);
  if(!active.length)return wait('NO_ACTIVE_TARGETS');
  const symbols=new Set(active.map(i=>i.symbol));
  if(symbols.size!==active.length)return wait('AMBIGUOUS_SYMBOL');
  const supplied=new Set(context.instruments.map(i=>i?.symbol));
  if(supplied.size!==context.instruments.length||supplied.size!==symbols.size||[...symbols].some(s=>!supplied.has(s)))return wait('ACTIVE_SCOPE_MISMATCH');
  if(typeof audit!=='function')return wait('AUDIT_RESULT_INVALID');
  const result=audit(context);
  if(!result||typeof result!=='object'||Array.isArray(result))return wait('AUDIT_RESULT_INVALID');
  return {...result,researchOnly:true,executionAuthorized:false,storageAuthorized:false,backtestReady:false,analysisReady:false,providerCalls:0,orders:[]};
 }catch{return wait('REGISTRY_OR_CONTEXT_INVALID');}
}
