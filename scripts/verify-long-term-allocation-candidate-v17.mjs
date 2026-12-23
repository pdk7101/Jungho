import assert from 'node:assert/strict';
import {allocationCandidate as f} from '../long-term-allocation-candidate-v17.mjs';
const b={symbol:'SCHD',budgetKRW:10000,basePercent:70,verifiedClose:true,calendarConfirmed:true,risk:'clear'};
for(const symbol of ['SCHD','AGNC','JEPQ','SPYM']) for(const basePercent of [100,80,70,60,0]) for(const opportunity of [false,true]){
 const r=f({...b,symbol,basePercent,opportunity});
 assert.equal(r.baseKRW+r.extraKRW+r.unspentKRW,10000);
 assert.equal(r.baseKRW,basePercent*100);
 assert.equal(r.extraKRW,opportunity?10000-r.baseKRW:0);
 assert.equal(r.researchOnly,true);
}
for(const patch of [{verifiedClose:false},{calendarConfirmed:false},{risk:'unknown'},{risk:'high'},{symbol:'CONY'},{paused:true},{basePercent:101},{budgetKRW:-1},{symbol:'OTHER'}]){
 const r=f({...b,...patch,opportunity:true});assert.equal(r.baseKRW+r.extraKRW,0);assert.notEqual(r.direction,'매수');
}
console.log('PASS allocation candidate boundaries');

import {resolveResearchInstrument} from '../long-term-instrument-registry-candidate-v17.mjs';
import {assessRisk} from '../long-term-risk-candidate-v17.mjs';
import {researchDecision} from '../long-term-opportunity-candidate-v17.mjs';
// Synthetic instrument identifiers; no actual securities, data feeds or approvals.
for(const instrument of [
 {symbol:'000001',market:'KR',currency:'KRW',assetType:'EQUITY',registered:true},
 {symbol:'TEST01',market:'KR',currency:'KRW',assetType:'ETF',registered:true},
 {symbol:'NEWTEST',market:'US',currency:'USD',assetType:'EQUITY',registered:true}
]){
 const {symbol}=instrument;
 const profile=resolveResearchInstrument({symbol,instrument});
 assert.equal(profile.id,instrument.market+':'+symbol);
 const evidence=Object.fromEntries(profile.requiredEvidence.map(k=>[k,{verified:true,source:'synthetic',observedAt:1,validUntil:3,status:'clear'}]));
 assert.equal(assessRisk({symbol,instrument,evidence,asOf:2}).risk,'clear');
 assert.equal(assessRisk({symbol,instrument,evidence:{},asOf:2}).risk,'unknown');
 const bars=Array.from({length:21},(_,i)=>({date:'202601'+String(i+1).padStart(2,'0'),close:100}));
 const result=researchDecision({...b,symbol,instrument,riskInput:{evidence,asOf:2},bars,expected:bars.at(-1).date,thresholds:{minDrawdown:.03,maxDrawdown:.1,minRecovery:.005}});
 assert.equal(result.baseKRW,7000);
 assert.equal(result.researchOnly,true);
 assert.equal(researchDecision({...b,symbol,instrument,riskInput:{evidence:{},asOf:2}}).baseKRW,0);
 assert.equal(f({...b,symbol,instrument:{...instrument,registered:false}}).baseKRW,0);
 assert.equal(f({...b,symbol,instrument:{...instrument,currency:'EUR'}}).baseKRW,0);
}
assert.equal(f({...b,symbol:'CONY',instrument:{symbol:'CONY',market:'US',currency:'USD',assetType:'ETF',registered:true}}).baseKRW,0);
console.log('PASS explicit KR/US instrument registration, evidence and hold boundaries');

import {reviewKoreanCorporateEvidence} from '../long-term-kr-corporate-evidence-candidate-v17.mjs';
import {runRegisteredExperiment} from '../long-term-registered-experiment-candidate-v17.mjs';
import {simulateIntegrated} from '../long-term-integrated-candidate-v17.mjs';
// Synthetic calendar fixtures, intentionally different across markets; not real exchange dates.
const days=Array.from({length:29},(_,i)=>'202601'+String(i+1).padStart(2,'0'));
const krDays=days.filter((_,i)=>![5,12,19,26].includes(i));
const usDays=days.filter((_,i)=>![2,9,16,23].includes(i));
const fx=[{date:'20251229',rate:1400,verified:true},...days.map(date=>({date,rate:1400,verified:true}))];
const quote=(sessions,price)=>sessions.map(date=>({date,open:price,close:price,verified:true}));
const marketFixture=(market,sessions)=>({calendar:{market,sessions,verified:true,source:'synthetic'},benchmark:{market,source:'synthetic',bars:quote(sessions,100)}});
const markets={KR:marketFixture('KR',krDays),US:marketFixture('US',usDays)};
const kr={symbol:'000001',instrument:{symbol:'000001',market:'KR',currency:'KRW',assetType:'EQUITY',registered:true},contributionKRW:4000,withholdingRate:.1,feeRate:0,wholeShares:true,thresholds:{minDrawdown:.03,maxDrawdown:.1,minRecovery:.005},dataset:{id:'KR:000001',currency:'KRW',source:'synthetic',splitConsistent:true,splitFree:true,recordsVerified:true,from:krDays[0],to:krDays.at(-1),bars:quote(krDays,10000),records:[{exDate:krDays[3],payDate:krDays[4],perShare:1000}]}};
// Synthetic attestation URLs are fixtures, not actual supporting evidence.
const fakeSource='https://example.invalid/synthetic-fixture';
const cover={instrumentId:kr.dataset.id,verified:true,complete:true,from:kr.dataset.from,to:kr.dataset.to,reviewedOn:'20260131',source:fakeSource};
kr.dataset.corporateEvidence={distributions:{...cover,records:[{instrumentId:kr.dataset.id,status:'paid_confirmed',verified:true,exDate:krDays[3],recordDate:krDays[3],payDate:krDays[4],perShare:1000,currency:'KRW',amountBasis:'raw_gross',exDateSource:fakeSource,paymentSource:fakeSource}]},actions:{...cover,events:[]}};
const us={...kr,symbol:'NEWTEST',instrument:{symbol:'NEWTEST',market:'US',currency:'USD',assetType:'ETF',registered:true},wholeShares:false,dataset:{...kr.dataset,id:'US:NEWTEST',currency:'USD',from:usDays[0],to:usDays.at(-1),bars:quote(usDays,10),records:[]}};
const args={entries:[kr,us],markets,observations:fx};
const both=runRegisteredExperiment(args);
assert.equal(both.crossMarketAggregate,false);
assert.deepEqual(both.results.map(r=>r.sessions),[krDays,usDays]);
const [k,u]=both.results.map(r=>r.variants[0]);
assert.equal(k.invested,100000);
assert.equal(k.history[1].shares,0);
assert.equal(k.history[2].shares,1);
assert.equal(k.history[3].receivable,900);
assert.equal(k.dividends,900);
assert.equal(k.finalValue,100900);
assert.ok(k.history.every(h=>h.fx===1&&Number.isInteger(h.shares)&&h.cash>=0));
assert.equal(k.referenceFxOnly,false);
assert.ok(u.history.every(h=>h.fx===1400&&h.cash>=0));
assert.ok(Math.abs(u.finalValue-u.invested)<1e-7);
assert.equal(u.referenceFxOnly,true);
assert.equal(both.results[0].variants.at(-1).finalValue,k.finalValue);
const feeTest=runRegisteredExperiment({...args,entries:[{...kr,feeRate:.01}]}).results[0].variants[0];
assert.ok(feeTest.fees>0&&Math.abs(feeTest.finalValue-(feeTest.invested+feeTest.dividends-feeTest.fees))<1e-7);
const legacy={bars:quote(usDays,10).map(b=>({...b,eligible:true,opportunity:false})),records:[],observations:fx,basePercent:100,contributionKRW:4000};
assert.deepEqual(simulateIntegrated(legacy),simulateIntegrated({...legacy,currency:'USD',wholeShares:false}));
assert.throws(()=>runRegisteredExperiment({...args,observations:[]}));
assert.throws(()=>runRegisteredExperiment({...args,entries:[kr,kr]}));
assert.throws(()=>runRegisteredExperiment({...args,entries:[{...kr,dataset:{...kr.dataset,bars:kr.dataset.bars.slice(1)}}]}));
assert.throws(()=>runRegisteredExperiment({...args,entries:[{...kr,dataset:{...kr.dataset,splitFree:false}}]}));
assert.throws(()=>runRegisteredExperiment({...args,markets:{...markets,KR:{...markets.KR,benchmark:markets.US.benchmark}}}));
assert.throws(()=>runRegisteredExperiment({...args,markets:{...markets,KR:{...markets.KR,calendar:{...markets.KR.calendar,verified:false}}}}));
console.log('PASS registered KRW/USD experiment, distinct calendars, whole-share cash, dividends, fees and validation gates');

const scope={id:kr.dataset.id,from:kr.dataset.from,to:kr.dataset.to,sessions:krDays};
const evidence=kr.dataset.corporateEvidence;
assert.equal(reviewKoreanCorporateEvidence({...scope,evidence}).ready,true);
assert.equal(reviewKoreanCorporateEvidence({...scope,evidence:{...evidence,distributions:{...evidence.distributions,complete:false}}}).ready,false);
assert.equal(reviewKoreanCorporateEvidence({...scope,evidence:{...evidence,actions:{...evidence.actions,events:[{type:'split'}]}}}).ready,false);
assert.equal(reviewKoreanCorporateEvidence({...scope,evidence:{...evidence,distributions:{...evidence.distributions,records:[{...evidence.distributions.records[0],status:'scheduled'}]}}}).ready,false);
assert.equal(reviewKoreanCorporateEvidence({...scope,evidence:{...evidence,distributions:{...evidence.distributions,records:[]}}}).ready,true); // only explicitly complete review allows zero
assert.throws(()=>runRegisteredExperiment({...args,entries:[{...kr,dataset:{...kr.dataset,corporateEvidence:undefined}}]}));
assert.throws(()=>runRegisteredExperiment({...args,entries:[{...kr,dataset:{...kr.dataset,records:[]}}]}));
console.log('PASS KR corporate evidence coverage, payment confirmation, split and mismatch gates');

import {selectResearchBenchmark,differentiatedSignals} from '../long-term-differentiated-policy-candidate-v17.mjs';
const krPolicy={benchmarkId:'KR:KOSPI_TEST',rationale:'synthetic domestic equity comparison',volatilityReference:.01};
const krWithPolicy={...kr,instrument:{...kr.instrument,venue:'KOSPI'},policy:krPolicy};
const policyMarkets={...markets,KR:{...markets.KR,benchmarks:{'KR:KOSPI_TEST':{...markets.KR.benchmark,id:'KR:KOSPI_TEST',supportedVenues:['KOSPI']}}}};
const diffResult=runRegisteredExperiment({...args,entries:[krWithPolicy],markets:policyMarkets}).results[0];
assert.equal(diffResult.variants.length,6);
assert.equal(diffResult.benchmarkId,krPolicy.benchmarkId);
assert.equal(diffResult.variants.at(-1).basePercent,'differentiated');
assert.throws(()=>runRegisteredExperiment({...args,entries:[{...krWithPolicy,instrument:{...krWithPolicy.instrument,venue:'KOSDAQ'}}],markets:policyMarkets}));
assert.throws(()=>runRegisteredExperiment({...args,entries:[{...krWithPolicy,policy:{...krPolicy,benchmarkId:'MISSING'}}],markets:policyMarkets}));
assert.throws(()=>runRegisteredExperiment({...args,entries:[{...krWithPolicy,policy:{...krPolicy,volatilityReference:0}}],markets:policyMarkets}));
const longBars=Array.from({length:85},(_,i)=>({close:200-i,verified:true}));
const sched=longBars.map(()=>100);
const signalArgs={marketSchedule:sched,thresholds:kr.thresholds,volatilityReference:.01};
const downLocal=differentiatedSignals({...signalArgs,bars:longBars});
assert.equal(downLocal.allocationSchedule[59],100);
assert.equal(downLocal.allocationSchedule[60],80);
assert.equal(downLocal.scales[60],1);
assert.ok(downLocal.scales[61]>=.5&&downLocal.scales[61]<=2);
const changed=longBars.map((b,i)=>i===70?{...b,close:10000}:b);
const future=differentiatedSignals({...signalArgs,bars:changed});
assert.deepEqual(future.allocationSchedule.slice(0,71),downLocal.allocationSchedule.slice(0,71));
assert.deepEqual(future.scales.slice(0,71),downLocal.scales.slice(0,71));
assert.deepEqual(future.bars.slice(0,70),downLocal.bars.slice(0,70));
const volatile=longBars.map((b,i)=>({...b,close:i%2?80:120}));
const vv=differentiatedSignals({...signalArgs,bars:volatile});
assert.equal(vv.scales[61],2);
assert.notEqual(vv.scales[61],downLocal.scales[61]);
console.log('PASS explicit benchmark selection, differentiated allocation, volatility calibration and no lookahead');

const usPolicy={benchmarkId:'US:TEST',rationale:'synthetic US ETF proxy',volatilityReference:.02};
const multiMarkets={...policyMarkets,US:{...markets.US,benchmarks:{'US:TEST':{...markets.US.benchmark,id:'US:TEST',supportedVenues:['US']}}}};
const multi=runRegisteredExperiment({...args,entries:[krWithPolicy,{...us,policy:usPolicy}],markets:multiMarkets});
assert.equal(multi.results[1].benchmarkId,usPolicy.benchmarkId);
assert.equal(multi.results[1].variants.length,6);
assert.equal(multi.crossMarketAggregate,false);
assert.throws(()=>selectResearchBenchmark({profile:{market:'KR'},instrument:{venue:'KRX-ETF'},market:policyMarkets.KR,policy:krPolicy}));
assert.throws(()=>selectResearchBenchmark({profile:{market:'KR'},instrument:{venue:'KOSPI'},market:{benchmarks:{'KR:KOSPI_TEST':{...policyMarkets.KR.benchmarks['KR:KOSPI_TEST'],market:'US'}}},policy:krPolicy}));
console.log('PASS mixed KR and newly registered US differentiated experiments');
