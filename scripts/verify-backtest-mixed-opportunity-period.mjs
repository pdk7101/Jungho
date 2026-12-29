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
const price=(m,d)=>{const v=d<'2026-09-27'?120:['2026-09-27','2026-09-29','2026-10-02'].includes(d)?90:100;return m==='KR'?v:v/10;};
const make=(market,symbol,sessions,mode,edit)=>{const isKR=market==='KR';
 const rows=sessions.map(date=>isKR?{symbol,trade_date:date.replaceAll('-',''),open:price(market,date),high:price(market,date)+1,low:price(market,date)-1,close:price(market,date),volume:20}:{market,symbol,date,mode,verified:true,provider:'price',source:'fixture price',priceEvidenceRef:'fixture',rawClose:price(market,date),adjustedClose:price(market,date),adjustmentBasis:'split-only',adjustmentVintageVerified:true,adjustmentEvidenceRef:'fixture',closeAt:close(market,date),availableAt:available(market,date),adjustmentAvailableAt:available(market,date),fx:date==='2026-10-05'?1100:1000,fxUnit:'KRW_PER_USD',fxDate:date,fxVerified:true,fxAvailableAt:date+'T18:00:00Z',fxProvider:'fx',fxSource:'fixture fx',fxEvidenceRef:'fixture'});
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

const research=(mode='synthetic')=>{
 const q=fixture(mode);q.monthlyPlans=q.monthlyPlans.map((x,i)=>({...x,budget:100000,contribution:i?0:100000}));
 q.opportunityResearch={reviewed:true,mode,evidenceRef:'fixture only',method:'252-session-peak-recovery-one-close',
  policies:q.universe.map(u=>({market:u.market,symbol:u.symbol,mode,researchApproved:true,evidenceRef:'fixture',version:'hypothesis-1',profile:'index',adjustmentBasis:'split-only',eventBps:10000,minPullbackBps:1000,maxPullbackBps:3000,fixedAt:'2026-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'})),
  risks:q.universe.flatMap(u=>u.decisions.map(d=>({mode,decisionId:d.id,market:u.market,symbol:u.symbol,date:d.date,profile:'index',reviewed:true,evidenceRef:'fixture',eligible:true,availableAt:d.decidedAt})))};
 return q;
};
let n=0;const check=f=>{f();n++};
const p=research(),r=simulate(p);
check(()=>{assert.equal(r.status,'COMPARISON_READY');assert.equal(r.results.length,5);assert.equal(r.policyApproved,false);assert.equal(r.executionAuthorized,false);assert.equal(r.opportunityResearchOnly,true);assert.deepEqual(r.orders,[]);});
check(()=>{const a=r.opportunityAudit.find(x=>x.market==='KR'&&x.date===prior);assert.equal(a.peak,120);assert.equal(a.latest,100);assert.equal(a.pullbackBps,1666);assert.equal(a.recoveryConfirmed,true);assert.equal(r.opportunityAudit.find(x=>x.market==='KR'&&x.date==='2026-09-29').recoveryConfirmed,false);});
check(()=>{assert.equal(r.details[0].fills.reduce((s,x)=>s+x.opportunitySpent,0),0);assert.ok(r.details.slice(1).some(x=>x.fills.some(f=>f.opportunitySpent>0)));});
check(()=>{for(const d of r.details){assert.equal(d.contributions,100000);assert.ok(d.cash>=0);assert.equal(d.dividends,d.payments.reduce((s,x)=>s+x.netKRW,0));const keys=d.fills.filter(f=>f.opportunitySpent>0).map(f=>f.eventKey);assert.equal(keys.length,new Set(keys).size);for(const c of d.cycles){assert.equal(c.spending.status,'SPENDING_READY');assert.ok(c.spending.baseSpent<=100000*d.baseBps/10000);assert.ok(c.spending.opportunitySpent<=100000*(10000-d.baseBps)/10000);}}});
check(()=>{const q=research();q.opportunityResearch.risks.forEach(x=>x.eligible=false);const blocked=simulate(q);assert.equal(blocked.status,'COMPARISON_READY');assert.ok(blocked.details.every(x=>x.fills.every(f=>f.opportunitySpent===0)));});
check(()=>{const q=research();q.opportunityResearch.policies.forEach(x=>{x.minPullbackBps=5000;x.maxPullbackBps=6000});const blocked=simulate(q);assert.equal(blocked.status,'COMPARISON_READY');assert.ok(blocked.details.every(x=>x.fills.every(f=>f.opportunitySpent===0)));});
check(()=>{const q=research();delete q.opportunityResearch;const base=simulate(q);assert.equal(base.status,'COMPARISON_READY');assert.equal(base.opportunityResearchOnly,undefined);assert.ok(base.details.every(d=>d.fills.every(f=>f.opportunitySpent===0)));});
const deny=(modify,reason)=>check(()=>{const q=research();modify(q);const v=simulate(q);assert.equal(v.status,'WAIT');assert.equal(v.reason,reason);assert.equal(v.executionAuthorized,false);});
deny(q=>q.opportunityResearch.policies.pop(),'OPPORTUNITY_POLICY_COVERAGE');
deny(q=>q.opportunityResearch.policies[0].researchApproved=false,'OPPORTUNITY_POLICY');
deny(q=>q.opportunityResearch.policies[0].fixedAt='2026-10-01T00:00:00Z','OPPORTUNITY_POLICY_TIME');
deny(q=>q.opportunityResearch.risks[0].availableAt='2026-09-29T23:00:00Z','OPPORTUNITY_RISK_TIME_OR_IDENTITY');
deny(q=>q.opportunityResearch.risks[0].symbol='OTHER','OPPORTUNITY_RISK_TIME_OR_IDENTITY');
deny(q=>q.opportunityResearch.risks.push(q.opportunityResearch.risks[0]),'OPPORTUNITY_RISK');
deny(q=>q.opportunityResearch.policies[0].adjustmentBasis='total-return','OPPORTUNITY_PRICE_VINTAGE');
deny(q=>q.opportunityResearch.mode='historical','OPPORTUNITY_CONTEXT');
check(()=>{const h=research('historical');assert.equal(simulate(h).reason,'HISTORICAL_REPLAY_LOCK');});
check(()=>{const q=research();q.distributions=[];const no=simulate(q);assert.equal(no.status,'COMPARISON_READY');assert.ok(r.details.some((d,i)=>d.dividends>0&&d.fills.reduce((s,f)=>s+f.total,0)>no.details[i].fills.reduce((s,f)=>s+f.total,0)));});
check(()=>{const q=research();q.universe[0].decisions[0].direction='STOP';const s=simulate(q);assert.equal(s.status,'COMPARISON_READY');assert.ok(s.opportunityAudit.find(x=>x.market==='KR'&&x.date===prior).recoveryConfirmed);assert.ok(s.details.every(d=>d.fills.every(f=>!f.eventKey||!f.eventKey.includes('000001","20260928'))));});
console.log(n+' opportunity distribution integration checks passed (synthetic fixtures only)');
