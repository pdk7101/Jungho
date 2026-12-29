// IEUM INVEST — 박정호 / AI assistance 이음. Read-only research.
import {pointInTime} from './backtest-point-in-time.mjs';
export function backtestReadinessReport({universe,histories,decisionAt,minimumSessions=252}={}){
 const base={status:'WAIT',researchOnly:true,executionAuthorized:false,orders:[],results:[]};
 if(!Array.isArray(universe)||!universe.length||!Array.isArray(histories)||!Number.isSafeInteger(minimumSessions)||minimumSessions<1)return {...base,reason:'INPUT'};
 const key=r=>r.market+':'+r.symbol;
 const valid=r=>r&&['KR','US'].includes(r.market)&&typeof r.symbol==='string'&&/^[A-Z0-9][A-Z0-9.-]*$/.test(r.symbol);
 if(!universe.every(valid)||!histories.every(valid))return {...base,reason:'IDENTITY'};
 const keys=new Set(universe.map(key)),map=new Map(histories.map(h=>[key(h),h]));
 if(keys.size!==universe.length||map.size!==histories.length||[...map.keys()].some(k=>!keys.has(k)))return {...base,reason:'UNIVERSE_MISMATCH'};
 const results=universe.map(u=>{
  const h=map.get(key(u));
  const coverage=Array.isArray(h?.rows)?h.rows.length:0;
  const result={market:u.market,symbol:u.symbol,coverage,minimumSessions};
  if(!h)return {...result,status:'WAIT',reason:'MISSING_HISTORY'};
  if(h.mode!=='historical')return {...result,status:'WAIT',reason:'NOT_HISTORICAL'};
  const check=pointInTime({history:h,decisionAt,decisionSession:u.decisionSession,minimumSessions});
  return {...result,status:check.status==='POINT_IN_TIME_READY'?'READY':'WAIT',reason:check.reason??'POINT_IN_TIME_READY',coverage:check.rows?.length??coverage};
 });
 const ready=results.filter(r=>r.status==='READY').length;
 return {...base,status:ready===results.length?'HISTORY_EVIDENCE_READY':'WAIT',reason:ready===results.length?'RESEARCH_ONLY':'INCOMPLETE_EVIDENCE',ready,total:results.length,results};
}
