// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
import {runPeriod} from './backtest-period.mjs';
import {compareReplays,candidateRatios} from './backtest-compare.mjs';
export function fullBacktest({initialCash,frames,valuations,mode,sourceVerified,conditionsId}={}){
 const fail=reason=>({status:'INSUFFICIENT_EVIDENCE',reason,researchOnly:true,orders:[]});
 if(sourceVerified!==true||!Array.isArray(frames)||!frames.length||!Array.isArray(valuations)||typeof conditionsId!=='string'||!conditionsId)return fail('INPUT');
 const scenarios=[],details=[];
 for(const baseBps of candidateRatios){
  const run=runPeriod({initialCash,frames,baseBps,mode,sourceVerified});
  if(run.status!=='PERIOD_READY')return fail(run.reason);
  scenarios.push({baseBps,mode,conditionsId,conditionsVerified:true,events:run.events,valuations});
  details.push({baseBps,cash:run.cash,fills:run.fills,cycles:run.cycles});
 }
 const result=compareReplays({initialCash,scenarios,mode,sourceVerified});
 if(result.status!=='COMPARISON_READY')return fail(result.reason);
 return {...result,details,commonFrames:true,policyApproved:false,researchOnly:true,orders:[]};
}
