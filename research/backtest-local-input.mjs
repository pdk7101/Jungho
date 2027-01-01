// IEUM INVEST — 박정호 / AI assistance 이음. Offline input inventory only.
import {backtestReadinessReport} from './backtest-readiness-report.mjs';
export function inspectLocalBacktestInput(bytes){
 const wait=reason=>({status:'WAIT',reason,researchOnly:true,executionAuthorized:false,orders:[]});
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>16*1024*1024)return wait('FILE_SIZE');
 try{
  const input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(input?.schema!=='ieum-history-inventory-v1'||!Array.isArray(input.universe)||input.universe.length>100||!Array.isArray(input.histories)||input.histories.length>100)return wait('SCHEMA');
  const result=backtestReadinessReport({universe:input.universe,histories:input.histories,decisionAt:input.decisionAt});
  // Imported assertions are not independently authenticated evidence.
  return {...result,inventoryStatus:result.status,status:'WAIT',reason:'INDEPENDENT_EVIDENCE_REVIEW_REQUIRED',executionAuthorized:false,orders:[]};
 }catch{return wait('INVALID_JSON');}
}
