import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {buildMixedDistributionPeriod as build,simulateMixedDistributionPeriod as simulate} from '../research/backtest-mixed-distribution-period.mjs';
// Entirely synthetic calendars, prices, rights, timestamps and decisions.
const prior='2026-09-28',past=Array.from({length:252},(_,i)=>new Date(Date.parse(prior)-(251-i)*86400000).toISOString().slice(0,10));
const krDays=['2026-09-29','2026-10-01','2026-10-05'],usDays=['2026-09-29','2026-09-30','2026-10-02','2026-10-05'];
const close=(m,d)=>d+(m==='KR'?'T06:30:00Z':'T20:00:00Z');
const available=(m,d)=>d+(m==='KR'?'T08:00:00Z':'T21:00:00Z');
const decisionAt=(m,d)=>d+(m==='KR'?'T09:00:00Z':'T22:00:00Z');
const rights=['price','fx'].flatMap(provider=>['personal-analysis','storage','derived-data'].map(scope=>({provider,scope,reviewed:true,allowed:true,evidenceRef:'fixture',validFrom:'2025-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'})));
const make=(market,symbol,sessions,mode,edit)=>{const isKR=market==='KR';
 const rows=sessions.map(date=>isKR?{symbol,trade_date:date.replaceAll('-',''),open:100,high:110,low:90,close:100,volume:20}:{market,symbol,date,mode,verified:true,provider:'price',source:'fixture price',priceEvidenceRef:'fixture',rawClose:10,adjustedClose:10,adjustmentBasis:'split-only',adjustmentVintageVerified:true,adjustmentEvidenceRef:'fixture',closeAt:close(market,date),availableAt:available(market,date),adjustmentAvailableAt:available(market,date),fx:date==='2026-10-05'?1100:1000,fxUnit:'KRW_PER_USD',fxDate:date,fxVerified:true,fxAvailableAt:date+'T18:00:00Z',fxProvider:'fx',fxSource:'fixture fx',fxEvidenceRef:'fixture'});
 const adjustments=isKR?rows.map((r,i)=>({symbol,trade_date:r.trade_date,rawClose:r.close,adjustedClose:r.close,basis:'split-only',source:'fixture price',provider:'price',evidenceRef:'fixture',verified:true,corporateActionsVerified:true,closeAt:close(market,sessions[i]),rawAvailableAt:available(market,sessions[i]),adjustmentVintageVerified:true,adjustmentAvailableAt:available(market,sessions[i])})):undefined;
 if(edit)edit(rows,adjustments);
 const bytes=new TextEncoder().encode(JSON.stringify(rows)),sha256=createHash('sha256').update(bytes).digest('hex');
 return {bytes,manifest:{market,symbol,provider:'price',source:'fixture price',reviewed:true,evidenceRef:'fixture',dataMode:mode,sha256,...(!isKR?{fxProvider:'fx',fxSource:'fixture fx',fxUnit:'KRW_PER_USD'}:{})},calendar:{market,verified:true,evidenceRef:'fixture',sessions},listing:{market,symbol,verified:true,evidenceRef:'fixture',date:past[0]},adjustments,rights,reviewedAt:new Date('2026-12-29T01:00:00Z'),decisionAt:decisionAt(market,sessions.at(-1))};
};
const track=(market,symbol,sessions,mode='synthetic')=>{
 const dates=[...past,...sessions],windows=Array.from({length:sessions.length+1},(_,i)=>make(market,symbol,dates.slice(i,i+252),mode));
 const decisions=windows.slice(0,-1).map((w,i)=>({verified:true,mode,direction:i===1?'HOLD':'BUY',evidenceRef:'fixture',id:market+symbol+i,symbol,date:dates[251+i],decidedAt:w.decisionAt}));
 return {market,symbol,weightBps:5000,windows,decisions};
};
const period={verified:true,evidenceRef:'fixture',start:'2026-09-29',end:'2026-10-05'};
const cal=(market,dates)=>({market,verified:true,evidenceRef:'fixture',start:period.start,end:period.end,priorSession:prior,sessions:dates.map(date=>({date,closeAt:close(market,date)}))});
const input=(mode='synthetic')=>({mode,initialCash:0,conditionsId:'fixture',period,universe:[track('KR','000001',krDays,mode),track('US','TEST',usDays,mode)],calendars:{KR:cal('KR',krDays),US:cal('US',usDays)},monthlyPlans:['2026-09','2026-10'].map(month=>({month,verified:true,evidenceRef:'fixture',budget:100000,contribution:100000})),weightsEvidence:{verified:true,evidenceRef:'fixture'},assumptions:{reviewed:true,evidenceRef:'fixture',noCorporateActionsVerified:true,fillModel:'next-session-close',feeBps:0,valuationModel:'utc-day-last-published-close',executionPriority:'utc-close-then-symbol'}});

const payment=(market,id,exDate,payDate,creditTime,mode='synthetic')=>({market,symbol:market==='KR'?'000001':'TEST',id,kind:market==='KR'?'dividend':'distribution',exDate,payDate,creditedAt:payDate+'T'+creditTime+'Z',mode,verified:true,evidenceRef:'fixture',provider:'price',entitlementRule:'prior-session-close',entitlementVerified:true,entitlementEvidenceRef:'fixture',grossPerShareMinor:market==='KR'?100:1000,taxBps:1000,taxVerified:true,taxEvidenceRef:'fixture',taxAvailableAt:'2026-09-29T00:00:00Z',announcedAt:'2026-09-29T00:00:00Z',cashTermsAvailableAt:payDate+'T00:00:00Z',currency:market==='KR'?'KRW':'USD',...(market==='US'?{fx:{verified:true,unit:'MILLI_KRW_PER_USD',rate:1000000,availableAt:payDate+'T00:00:00Z',evidenceRef:'fixture',provider:'fx'}}:{})});
const fixture=(mode='synthetic')=>{
 const p=input(mode);
 // Cash-limited scenario, separate reviewed monthly spending cap.
 p.monthlyPlans=p.monthlyPlans.map((x,i)=>({...x,budget:1000000,contribution:i?0:100000}));
 p.assumptions={...p.assumptions,noCorporateActionsVerified:false,distributionModel:'cash-credited-utc',reinvestmentModel:'existing-budget-only'};
 p.distributionCoverage={verified:true,evidenceRef:'fixture',mode,start:p.period.start,end:p.period.end,scope:'cash-paid-distributions',noShareChangingActionsVerified:true,symbols:['KR:000001','US:TEST']};
 p.distributionReviewedAt=new Date('2026-12-29T00:00:00Z');p.distributionRights=rights;
 p.distributions=[payment('KR','kr1','2026-10-01','2026-10-03','12:00:00',mode),payment('US','us1','2026-09-30','2026-10-05','19:00:00',mode)];
 return p;
};
let n=0;const check=f=>{f();n++};
const p=fixture(),b=build(p);
check(()=>{assert.equal(b.status,'DISTRIBUTION_PERIOD_READY');assert.ok(b.steps.some(s=>s.date==='2026-10-03'&&s.groups.length===0&&s.payments.length===1));assert.equal(b.valuations.find(v=>v.date==='2026-10-03').closeQuotes.find(q=>q.market==='US').date,'2026-10-02');});
const r=simulate(p);
check(()=>{assert.equal(r.status,'COMPARISON_READY');assert.equal(r.results.length,5);assert.equal(r.executionAuthorized,false);assert.deepEqual(r.orders,[]);assert.equal(r.policyApproved,false);});
check(()=>{const d=r.details[0];assert.equal(d.contributions,100000);assert.equal(d.dividends,d.payments.reduce((s,x)=>s+x.netKRW,0));assert.equal(d.payments[0].entitledQuantity,1000);assert.equal(d.payments[0].netKRW,90000);assert.equal(d.payments[1].entitledQuantity,0);});
check(()=>{const q=fixture();q.distributions=[];const base=simulate(q);assert.equal(base.status,'COMPARISON_READY');assert.ok(r.details[0].holdings['KR:000001']>base.details[0].holdings['KR:000001']);});
console.log('PASS mixed portfolio transfer: '+n+' integration checks');
