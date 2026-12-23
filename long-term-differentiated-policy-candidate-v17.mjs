// Research hypothesis; never a live order or verified suitability decision.
import {marketAllocationSchedule} from './long-term-market-schedule-candidate-v17.mjs';
const venues={KR:['KRX-ETF','KOSPI','KOSDAQ'],US:['US']};
export function selectResearchBenchmark({profile,instrument,market,policy}={}){
 if(!policy||typeof policy.benchmarkId!=='string'||!policy.benchmarkId||typeof policy.rationale!=='string'||!policy.rationale.trim())throw Error('explicit benchmark policy required');
 const venue=instrument?.venue??(profile?.market==='US'?'US':null);
 if(!venues[profile?.market]?.includes(venue))throw Error('instrument venue required');
 const b=market?.benchmarks&&Object.hasOwn(market.benchmarks,policy.benchmarkId)?market.benchmarks[policy.benchmarkId]:null;
 if(b?.id!==policy.benchmarkId||b.market!==profile.market||!Array.isArray(b.supportedVenues)||!b.supportedVenues.includes(venue))throw Error('benchmark market or venue mismatch');
 return b;
}
export function differentiatedSignals({bars,marketSchedule,thresholds,volatilityReference}={}){
 if(!Array.isArray(bars)||!Array.isArray(marketSchedule)||marketSchedule.length!==bars.length||Array.from(marketSchedule).some(n=>![60,80,100].includes(n)))throw Error('invalid differentiated schedule');
 const {minDrawdown:low,maxDrawdown:high,minRecovery:recovery}=thresholds||{};
 if(![low,high,recovery,volatilityReference].every(Number.isFinite)||low<=0||high<low||high>=1||recovery<0||recovery>=1||volatilityReference<=0||volatilityReference>=1)throw Error('invalid differentiated assumptions');
 const local=marketAllocationSchedule(bars),allocationSchedule=[],signals=[],scales=[];
 for(let i=0;i<bars.length;i++){
  // Day i allocation uses only prior completed closes. Market/local disagreement becomes neutral.
  allocationSchedule.push(i<60?marketSchedule[i]:local[i]===marketSchedule[i]?local[i]:80);
  // Threshold calibration excludes day i; the opportunity signal uses day i close, executed next session.
  const past=bars.slice(Math.max(0,i-61),i);
  const meanMove=past.length>=61?past.slice(1).reduce((sum,b,j)=>sum+Math.abs(b.close/past[j].close-1),0)/60:null;
  const scale=meanMove===null?1:Math.min(2,Math.max(.5,meanMove/volatilityReference));
  scales.push(scale);
  const adjustedLow=low*scale,adjustedHigh=Math.min(.99,high*scale),adjustedRecovery=Math.min(.99,recovery*scale);
  const prior=bars.slice(Math.max(0,i-20),i);
  const drawdown=1-bars[i].close/Math.max(...prior.map(b=>b.close));
  signals.push({...bars[i],eligible:true,opportunity:i>=20&&adjustedLow<=adjustedHigh&&drawdown>=adjustedLow&&drawdown<=adjustedHigh&&bars[i].close/prior.at(-1).close-1>=adjustedRecovery});
 }
 return {bars:signals,allocationSchedule,scales,researchOnly:true,warmupSessions:Math.min(61,bars.length)};
}
