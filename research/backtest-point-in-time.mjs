// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
import {validateHistory} from './backtest-history.mjs';
export function pointInTime({history,decisionAt,decisionSession,minimumSessions=252}={}){
 const fail=reason=>({status:'INSUFFICIENT_EVIDENCE',reason,researchOnly:true,orders:[]});
 const t=Date.parse(decisionAt);
 if(typeof decisionAt!=='string'||!decisionAt.endsWith('Z')||!Number.isFinite(t)||!history||!Array.isArray(history.sessions)||!Array.isArray(history.rows)||!Number.isSafeInteger(minimumSessions)||minimumSessions<1)return fail('INPUT');
 const index=history.sessions.indexOf(decisionSession);
 if(index<0)return fail('SESSION');
 const sessions=history.sessions.slice(0,index+1),rows=history.rows.slice(0,index+1);
 const check=validateHistory({...history,sessions,rows,minimumSessions});
 if(check.status!=='HISTORY_INPUT_READY')return fail(check.reason);
 for(const r of rows){
  if(Date.parse(r.availableAt)>t||Date.parse(r.closeAt)>t)return fail('FUTURE_PRICE');
  if(history.market==='US'&&Date.parse(r.fxAvailableAt)>t)return fail('FUTURE_FX');
  // Historical adjusted prices require a vintage available at the decision time.
  if(r.adjustmentVintageVerified!==true||typeof r.adjustmentAvailableAt!=='string'||!Number.isFinite(Date.parse(r.adjustmentAvailableAt))||Date.parse(r.adjustmentAvailableAt)>t)return fail('ADJUSTMENT_VINTAGE');
 }
 return {status:'POINT_IN_TIME_READY',mode:history.mode,decisionSession,rows:rows.map(r=>({...r})),researchOnly:true,orders:[]};
}
