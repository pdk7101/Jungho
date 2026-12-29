// IEUM INVEST — 박정호 / AI assistance 이음. Offline US portfolio period builder.
// One shared ledger, one monthly contribution and one budget, fixed reviewed weights.
import {buildUSBacktestPeriod} from './backtest-us-evidence-period.mjs';
import {fullBacktest} from './backtest-full.mjs';
const ref=x=>typeof x==='string'&&!!x.trim();
export function buildUSPortfolioPeriod({universe,monthlyPlans,assumptions,mode,initialCash,conditionsId,weightsEvidence}={}){
 const wait=(reason,symbol=null)=>({status:'WAIT',reason,symbol,researchOnly:true,executionAuthorized:false,orders:[]});
 if(!Array.isArray(universe)||universe.length<2||!['synthetic','historical'].includes(mode)||
    weightsEvidence?.verified!==true||!ref(weightsEvidence.evidenceRef))return wait('UNIVERSE_OR_WEIGHTS');
 const symbols=new Set(),ids=new Set();let total=0;
 for(const u of universe){
  if(!u||!/^[A-Z0-9][A-Z0-9.-]*$/.test(u.symbol??'')||symbols.has(u.symbol)||
     !Number.isSafeInteger(u.weightBps)||u.weightBps<=0||u.weightBps>10000||!Array.isArray(u.decisions))return wait('UNIVERSE_OR_WEIGHTS');
  symbols.add(u.symbol);total+=u.weightBps;
  for(const d of u.decisions){if(!d||!ref(d.id)||ids.has(d.id)||d.symbol!==u.symbol)return wait('DECISION_ID_OR_SYMBOL',u.symbol);ids.add(d.id);}
 }
 if(total!==10000)return wait('WEIGHT_TOTAL');
 const tracks=[];
 // Stable lexical ordering for deterministic cash-limited execution. This is not an optimal priority.
 for(const u of [...universe].sort((a,b)=>a.symbol.localeCompare(b.symbol))){
  const built=buildUSBacktestPeriod({windows:u.windows,decisions:u.decisions,monthlyPlans,assumptions,mode,initialCash,conditionsId});
  if(built.status!=='PERIOD_REVIEW_READY')return wait(built.reason,u.symbol);
  if(built.frames.some(f=>f.allocationInput.rows.length!==1||f.allocationInput.rows[0].symbol!==u.symbol))return wait('SYMBOL_MISMATCH',u.symbol);
  tracks.push({u,built});
 }
 const first=tracks[0].built,frames=[],valuations=[];
 if(tracks.some(t=>t.built.frames.length!==first.frames.length||t.built.valuations.length!==first.valuations.length))return wait('TRACK_LENGTH');
 for(let i=0;i<first.frames.length;i++){
  const f=first.frames[i],v=first.valuations[i],rows=[],executionInputs=[],preFlowQuotes=[],closeQuotes=[];
  for(const {u,built} of tracks){
   const x=built.frames[i],q=built.valuations[i];
   if(x.date!==f.date||q.date!==v.date||x.allocationInput.budget!==f.allocationInput.budget||
      x.allocationInput.month!==f.allocationInput.month||JSON.stringify(x.events)!==JSON.stringify(f.events)||
      x.allocationInput.rows[0].sessions!==f.allocationInput.rows[0].sessions)return wait('TRACK_MISMATCH',u.symbol);
   rows.push({...x.allocationInput.rows[0],weightBps:u.weightBps});
   executionInputs.push(...x.executionInputs);
   preFlowQuotes.push(...q.preFlowQuotes);closeQuotes.push(...q.closeQuotes);
  }
  frames.push({...f,events:[...f.events],allocationInput:{...f.allocationInput,rows},executionInputs});
  valuations.push({...v,preFlowQuotes,closeQuotes});
 }
 return {status:'PORTFOLIO_PERIOD_READY',mode,initialCash,conditionsId,frames,valuations,researchOnly:true,executionAuthorized:false,orders:[]};
}
export function simulateUSPortfolio(input={}){
 const built=buildUSPortfolioPeriod(input);
 if(built.status!=='PORTFOLIO_PERIOD_READY')return built;
 if(built.mode==='historical'&&input.historicalReplayApproved!==true)return {status:'WAIT',reason:'HISTORICAL_REPLAY_LOCK',researchOnly:true,executionAuthorized:false,orders:[]};
 return {...fullBacktest({...built,sourceVerified:true}),executionAuthorized:false,researchOnly:true,orders:[]};
}
