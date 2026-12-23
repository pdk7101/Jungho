// Research-only evidence gate. No inferred fundamentals or trading orders.
export const requiredEvidence=Object.freeze({
 SCHD:Object.freeze(['dividendGrowth','earningsQuality','fundDiversification']),
 AGNC:Object.freeze(['bookValue','leverage','rateExposure','dividendCoverage']),
 JEPQ:Object.freeze(['nav','totalReturn','distributionQuality','techConcentration']),
 SPYM:Object.freeze(['earnings','valuation','diversification'])
});
export function assessRisk({symbol,evidence={},asOf,paused=false}={}){
 if(paused||symbol==='CONY')return {risk:'high',reason:'user_pause_or_exclusion'};
 const keys=Object.hasOwn(requiredEvidence,symbol)?requiredEvidence[symbol]:null;
 if(!keys||!Number.isFinite(asOf))return {risk:'unknown',reason:'missing_context'};
 const missing=[],high=[];
 for(const key of keys){
  const e=evidence?.[key];
  if(!e||e.verified!==true||typeof e.source!=='string'||!e.source.trim()||!Number.isFinite(e.observedAt)||!Number.isFinite(e.validUntil)||e.observedAt>asOf||e.validUntil<asOf||!['clear','high'].includes(e.status)){missing.push(key);continue;}
  if(e.status==='high')high.push(key);
 }
 return {risk:high.length?'high':missing.length?'unknown':'clear',missing,high,researchOnly:true};
}
