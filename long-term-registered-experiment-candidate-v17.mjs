// Research-only common KR/US experiment. Caller supplies independent verified calendar and data.
// No external data fetching, order submission, or cross-market valuation on different close times.
import {resolveResearchInstrument} from './long-term-instrument-registry-candidate-v17.mjs';
import {simulateIntegrated} from './long-term-integrated-candidate-v17.mjs';
import {requireKoreanCorporateEvidence} from './long-term-kr-corporate-evidence-candidate-v17.mjs';
import {selectResearchBenchmark,differentiatedSignals} from './long-term-differentiated-policy-candidate-v17.mjs';
import {marketAllocationSchedule} from './long-term-experiment-candidate-v17.mjs';
const sourceOK=x=>typeof x==='string'&&x.trim().length>0;
const dateOK=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z'))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z').toISOString().slice(0,10).replaceAll('-','')===d;
const calendarOK=s=>Array.isArray(s)&&s.length>=2&&Array.from(s).every((d,i)=>dateOK(d)&&(!i||d>s[i-1]));
const barsOK=(bars,sessions)=>Array.isArray(bars)&&bars.length===sessions.length&&Array.from(bars).every((b,i)=>b?.date===sessions[i]&&b.verified===true&&Number.isFinite(b.open)&&b.open>0&&Number.isFinite(b.close)&&b.close>0);
export function runRegisteredExperiment({entries,markets,observations}={}){
 if(!Array.isArray(entries)||!entries.length||!markets)throw Error('missing research entries');
 const seen=new Set(),results=[];
 for(const entry of entries){
  const {symbol,instrument,dataset,contributionKRW,withholdingRate,feeRate,thresholds,wholeShares,policy}=entry||{};
  const profile=resolveResearchInstrument({symbol,instrument});
  if(!profile||seen.has(profile.id))throw Error('unregistered or duplicate instrument');
  seen.add(profile.id);
  if(!Number.isSafeInteger(contributionKRW)||contributionKRW<=0||!Number.isFinite(withholdingRate)||withholdingRate<0||withholdingRate>1||!Number.isFinite(feeRate)||feeRate<0||feeRate>=1||typeof wholeShares!=='boolean')throw Error('explicit research cost and lot assumptions required');
  const {minDrawdown:low,maxDrawdown:high,minRecovery:recovery}=thresholds||{};
  if(![low,high,recovery].every(Number.isFinite)||low<=0||high<low||high>=1||recovery<0||recovery>=1)throw Error('invalid opportunity hypothesis');
  const market=markets[profile.market];
  const sessions=market?.calendar?.sessions;
  if(market?.calendar?.market!==profile.market||market.calendar.verified!==true||!sourceOK(market.calendar.source)||!calendarOK(sessions))throw Error('missing independently supplied market calendar');
  const benchmark=policy===undefined?market.benchmark:selectResearchBenchmark({profile,instrument,market,policy});
  if(benchmark?.market!==profile.market||!sourceOK(benchmark.source)||!barsOK(benchmark.bars,sessions))throw Error('missing market benchmark');
  if(dataset?.id!==profile.id||dataset.currency!==profile.currency||dataset.splitConsistent!==true||dataset.recordsVerified!==true||!sourceOK(dataset.source)||!Array.isArray(dataset.records)||!dateOK(dataset.from)||!dateOK(dataset.to)||dataset.from>dataset.to||dataset.from<sessions[0]||dataset.to>sessions.at(-1))throw Error('invalid instrument dataset');
  // Whole-share fills on back-adjusted historical splits are not reliable.
  if(wholeShares&&dataset.splitFree!==true)throw Error('whole share simulation requires split-free data window');
  const selected=sessions.filter(d=>d>=dataset.from&&d<=dataset.to);
  if(selected.length<22||!barsOK(dataset.bars,selected))throw Error('missing verified instrument sessions');
  if(profile.market==='KR')requireKoreanCorporateEvidence({dataset,sessions:selected});
  if(dataset.records.some(r=>!selected.includes(r.exDate)))throw Error('distribution ex-date outside supplied instrument sessions');
  const scheduleByDate=new Map(sessions.map((d,i)=>[d,i]));
  const marketSchedule=marketAllocationSchedule(benchmark.bars);
  const allocationSchedule=selected.map(d=>marketSchedule[scheduleByDate.get(d)]);
  const bars=dataset.bars.map((b,i)=>{
   const prior=dataset.bars.slice(Math.max(0,i-20),i);
   const drawdown=1-b.close/Math.max(...prior.map(x=>x.close));
   return {...b,eligible:true,opportunity:i>=20&&drawdown>=low&&drawdown<=high&&b.close/prior.at(-1).close-1>=recovery};
  });
  const diff=policy===undefined?null:differentiatedSignals({bars:dataset.bars,marketSchedule:allocationSchedule,thresholds,volatilityReference:policy.volatilityReference});
  const variants=(diff?[100,80,70,60,'dynamic','differentiated']:[100,80,70,60,'dynamic']).map(basePercent=>{
   const r=simulateIntegrated({bars:basePercent==='differentiated'?diff.bars:bars,records:dataset.records,observations,currency:profile.currency,wholeShares,contributionKRW,withholdingRate,feeRate,basePercent:typeof basePercent==='string'?100:basePercent,allocationSchedule:basePercent==='differentiated'?diff.allocationSchedule:basePercent==='dynamic'?allocationSchedule:undefined});
   return {...r,basePercent,returnOnContributions:r.finalValue/r.invested-1};
  });
  results.push({id:profile.id,market:profile.market,currency:profile.currency,sessions:selected,variants,...(diff?{benchmarkId:benchmark.id,benchmarkRationale:policy.rationale,policyResearchOnly:true,volatilityReference:policy.volatilityReference,calibrationWarmupSessions:diff.warmupSessions}:{}),researchOnly:true,historicalRiskVerified:false});
 }
 return {results,researchOnly:true,crossMarketAggregate:false};
}
