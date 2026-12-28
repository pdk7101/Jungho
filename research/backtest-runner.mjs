// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
import {repeatBuys} from './backtest-repeat.mjs';
import {compareReplays,candidateRatios} from './backtest-compare.mjs';
export function runStrategies({initialCash,strategies,valuations,mode,sourceVerified,conditionsId}={}){
 const fail=reason=>({status:'INSUFFICIENT_EVIDENCE',reason,researchOnly:true,orders:[]});
 if(sourceVerified!==true||!['synthetic','historical'].includes(mode)||typeof conditionsId!=='string'||!conditionsId||!Array.isArray(strategies)||strategies.length!==candidateRatios.length||!Array.isArray(valuations))return fail('INPUT');
 const scenarios=[],details=[],seen=new Set();let common;
 for(const s of strategies){
  if(!s||!candidateRatios.includes(s.baseBps)||seen.has(s.baseBps)||!Array.isArray(s.steps))return fail('STRATEGY');
  seen.add(s.baseBps);
  const signature=JSON.stringify(s.steps.filter(x=>x?.type==='event').map(x=>x.event).filter(x=>x?.type==='contribution'));
  if(common===undefined)common=signature;else if(common!==signature)return fail('CONTRIBUTION_MISMATCH');
  const run=repeatBuys({initialCash,steps:s.steps,mode,sourceVerified});
  if(run.status!=='REPLAY_READY')return fail(run.reason);
  scenarios.push({baseBps:s.baseBps,mode,conditionsId,conditionsVerified:true,events:run.events,valuations});
  details.push({baseBps:s.baseBps,decisions:run.decisions,fees:run.ledger.fees,dividends:run.ledger.dividends});
 }
 const result=compareReplays({initialCash,scenarios,mode,sourceVerified});
 if(result.status!=='COMPARISON_READY')return fail(result.reason);
 return {...result,details,planGenerationVerified:false};
}
