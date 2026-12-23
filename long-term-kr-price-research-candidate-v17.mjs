// Raw KRX price diagnostics only. No returns, cash simulation, orders or promotion to verified corporate evidence.
import {resolveResearchInstrument} from './long-term-instrument-registry-candidate-v17.mjs';
import {marketAllocationSchedule} from './long-term-market-schedule-candidate-v17.mjs';
import {selectResearchBenchmark,differentiatedSignals} from './long-term-differentiated-policy-candidate-v17.mjs';
import {reviewKoreanCorporateEvidence} from './long-term-kr-corporate-evidence-candidate-v17.mjs';
const validDate=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&!isNaN(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)).toISOString().slice(0,10).replaceAll('-','')===d;
export function summarizeKRPriceResearch({sessions,entries,benchmarks}={}){
 if(!Array.isArray(sessions)||sessions.length<22||sessions.some((d,i)=>!validDate(d)||(i&&d<=sessions[i-1]))||!Array.isArray(entries)||!entries.length)throw Error('invalid research scope');
 const seen=new Set();
 const complete=(bars,symbol,expected=sessions)=>Array.isArray(bars)&&bars.length===expected.length&&Array.from(bars).every((b,i)=>b?.date===expected[i]&&b.symbol===symbol&&b.verified===true&&b.priceBasis==='raw'&&b.market==='KR'&&b.currency==='KRW'&&[b.open,b.close].every(x=>Number.isFinite(x)&&x>0));
 return entries.map(({instrument,bars,policy,corporateEvidence,listingEvidence})=>{
  const profile=resolveResearchInstrument({symbol:instrument?.symbol,instrument});
  if(!profile||profile.market!=='KR'||!['KOSPI','KOSDAQ','KRX-ETF'].includes(instrument.venue)||seen.has(profile.id)||!Array.isArray(bars))throw Error('invalid registered KR entry');
  seen.add(profile.id);
  // Explicit dated listing evidence only; never infer a listing date from missing bars.
  if(listingEvidence!==undefined&&(listingEvidence.instrumentId!==profile.id||listingEvidence.reviewed!==true||!validDate(listingEvidence.date)||typeof listingEvidence.source!=='string'||!listingEvidence.source.startsWith('https://')))throw Error('invalid listing evidence');
  const expected=listingEvidence?sessions.filter(d=>d>=listingEvidence.date):sessions;
  const coverage=expected.length>0&&complete(bars,profile.symbol,expected);
  const evidence=reviewKoreanCorporateEvidence({id:profile.id,from:expected[0],to:sessions.at(-1),sessions:expected,evidence:corporateEvidence});
  const row={symbol:profile.symbol,venue:instrument.venue,observations:bars.length,expected:expected.length,preListingExcluded:sessions.length-expected.length,listingDate:listingEvidence?.date??null,priceCoverageComplete:coverage,corporateEvidenceReady:evidence.ready,corporateEvidenceReason:evidence.reason??null,totalReturnAvailable:false,researchOnly:true};
  if(!coverage)return {...row,diagnostic:'incomplete_price_coverage'};
  if(!policy)return {...row,diagnostic:'explicit_benchmark_required'};
  const b=selectResearchBenchmark({profile,instrument,market:{benchmarks},policy});
  if(!complete(b.bars,b.symbol))return {...row,diagnostic:'incomplete_benchmark_coverage'};
  if(expected.length<62)return {...row,diagnostic:'insufficient_calibration_sessions'};
  const byDate=new Map(sessions.map((d,i)=>[d,i]));
  const fullSchedule=marketAllocationSchedule(b.bars);
  const schedule=expected.map(d=>fullSchedule[byDate.get(d)]);
  const diff=differentiatedSignals({bars,marketSchedule:schedule,thresholds:{minDrawdown:.05,maxDrawdown:.15,minRecovery:.01},volatilityReference:policy.volatilityReference});
  // Only aggregate post-warmup schedule counts. Raw prices may contain corporate-action discontinuities.
  const counts=s=>Object.fromEntries([100,80,60].map(n=>[n,s.slice(61).filter(x=>x===n).length]));
  return {...row,benchmarkId:b.id,diagnostic:'raw_price_signal_test_only',postWarmupSessions:expected.length-61,marketRegimeCounts:counts(schedule),differentiatedRegimeCounts:counts(diff.allocationSchedule),opportunityCount:diff.bars.slice(61).filter(x=>x.opportunity).length};
 });
}
