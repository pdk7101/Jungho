// IEUM INVEST — 박정호 / AI assistance 이음.
import {evaluateReplay} from './backtest-valuation.mjs';
export const candidateRatios=Object.freeze([10000,9000,8000,7000,6000]);
export function compareReplays({initialCash,scenarios,mode,sourceVerified}={}){
 const fail=reason=>({status:'INSUFFICIENT_EVIDENCE',reason,researchOnly:true,orders:[]});
 if(sourceVerified!==true||!['synthetic','historical'].includes(mode)||!Array.isArray(scenarios)||scenarios.length!==candidateRatios.length)return fail('INPUT');
 const ratios=new Set(),results=[];
 let baseline;
 for(const s of scenarios){
  if(!s||!candidateRatios.includes(s.baseBps)||ratios.has(s.baseBps)||s.mode!==mode||!Array.isArray(s.events)||!Array.isArray(s.valuations)||!s.conditionsId||s.conditionsVerified!==true)return fail('SCENARIO');
  ratios.add(s.baseBps);
  const signature=JSON.stringify([s.conditionsId,s.events.filter(e=>e.type==='contribution').map(e=>[e.date,e.amount]),s.valuations.map(v=>v.date)]);
  if(baseline===undefined)baseline=signature;else if(signature!==baseline)return fail('UNMATCHED_CONDITIONS');
  const result=evaluateReplay({initialCash,events:s.events,valuations:s.valuations,sourceVerified});
  if(result.status!=='PERFORMANCE_READY')return fail(result.reason);
  results.push({baseBps:s.baseBps,opportunityBps:10000-s.baseBps,endingValue:result.endingValue,netGain:result.netGain,timeWeightedReturn:result.timeWeightedReturn,maxDrawdown:result.maxDrawdown,endingCash:result.endingCash});
 }
 return {status:'COMPARISON_READY',mode,results:results.sort((a,b)=>b.baseBps-a.baseBps),policyApproved:false,researchOnly:true,orders:[]};
}
