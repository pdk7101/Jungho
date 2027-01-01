// IEUM INVEST — 박정호 / AI assistance 이음. Offline mixed KR/US research.
// UTC-day valuation uses last independently reviewed published close and paired FX.
// No quote carry-forward for execution. No corporate actions or opportunity triggers in this contract.
import {prepareKRBacktestFrame} from './backtest-kr-evidence-frame.mjs';
import {prepareUSBacktestFrame} from './backtest-us-evidence-frame.mjs';
import {runCycle} from './backtest-cycle.mjs';
import {replay} from './backtest-ledger.mjs';
import {compareReplays,candidateRatios} from './backtest-compare.mjs';
const ref=x=>typeof x==='string'&&!!x.trim();
const money=n=>Number.isSafeInteger(n)&&n>=0;
const day=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const stamp=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(s)&&Number.isFinite(Date.parse(s))?Date.parse(s):NaN;
const wait=(reason,extra={})=>({status:'WAIT',reason,...extra,researchOnly:true,executionAuthorized:false,providerCalls:0,orders:[]});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const key=(m,s)=>m+':'+s;
function timing(e,market,date){
 const r=market==='KR'?e.adjustments.find(x=>x.trade_date===date.replaceAll('-','')):JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(e.bytes)).find(x=>x.date===date);
 const close=stamp(r?.closeAt),available=stamp(market==='KR'?r?.rawAvailableAt:r?.availableAt);
 return {close,available,fxAt:market==='US'?stamp(r?.fxAvailableAt):null};
}
const validTiming=(t,date,market)=>Number.isFinite(t.close)&&Number.isFinite(t.available)&&t.close>=Date.parse(date)&&t.close<Date.parse(date)+86400000&&t.available>=t.close&&t.available<Date.parse(date)+86400000&&(market==='KR'||Number.isFinite(t.fxAt)&&t.fxAt<=t.close);
export function buildMixedMarketPeriod({universe,calendars,period,monthlyPlans,assumptions,weightsEvidence,mode,initialCash,conditionsId}={}){
 try{
 if(!['synthetic','historical'].includes(mode)||!money(initialCash)||!ref(conditionsId)||!Array.isArray(universe)||universe.length<2||
   weightsEvidence?.verified!==true||!ref(weightsEvidence.evidenceRef)||period?.verified!==true||!ref(period.evidenceRef)||
   !day(period.start)||!day(period.end)||period.start>period.end||assumptions?.reviewed!==true||assumptions.valuationModel!=='utc-day-last-published-close'||
   assumptions.executionPriority!=='utc-close-then-symbol'||!Array.isArray(monthlyPlans))return wait('INPUT');
 const byMarket=new Map(),union=new Set();
 for(const market of ['KR','US']){
  const c=calendars?.[market];
  if(c?.market!==market||c.verified!==true||!ref(c.evidenceRef)||c.start!==period.start||c.end!==period.end||
     !day(c.priorSession)||c.priorSession>=period.start||!Array.isArray(c.sessions)||!c.sessions.length)return wait('CALENDAR');
  const dates=new Map();let last=c.priorSession;
  for(const s of c.sessions){
   if(!day(s?.date)||s.date<=last||s.date<period.start||s.date>period.end||!Number.isFinite(stamp(s.closeAt))||
      stamp(s.closeAt)<Date.parse(s.date)||stamp(s.closeAt)>=Date.parse(s.date)+86400000)return wait('CALENDAR_SESSION');
   last=s.date;dates.set(s.date,stamp(s.closeAt));union.add(s.date);
  }
  byMarket.set(market,{prior:c.priorSession,dates});
 }
 const days=[...union].sort(),plans=new Map();
 for(const p of monthlyPlans){
  if(p?.verified!==true||!ref(p.evidenceRef)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month??'')||plans.has(p.month)||!money(p.budget)||!money(p.contribution))return wait('MONTH_PLAN');
  plans.set(p.month,p);
 }
 const months=[...new Set(days.map(d=>d.slice(0,7)))];
 if(plans.size!==months.length||months.some(m=>!plans.has(m)))return wait('MONTH_COVERAGE');
 const ids=new Set(),symbols=new Set(),markets=new Set(),initialQuotes=new Map(),actions=new Map(days.map(d=>[d,[]]));let weights=0;
 for(const u of universe){
  if(!u||!byMarket.has(u.market)||!ref(u.symbol)||!/^[A-Z0-9][A-Z0-9.-]*$/.test(u.symbol)||symbols.has(key(u.market,u.symbol))||
    !money(u.weightBps)||!u.weightBps||u.weightBps>10000||!Array.isArray(u.windows)||!Array.isArray(u.decisions))return wait('UNIVERSE');
  const k=key(u.market,u.symbol),cal=byMarket.get(u.market),sessions=[...cal.dates.keys()];
  symbols.add(k);markets.add(u.market);weights+=u.weightBps;
  if(u.windows.length!==sessions.length+1||u.decisions.length!==sessions.length)return wait('TRACK_COVERAGE',{symbol:k});
  let previous;
  for(let i=0;i<sessions.length;i++){
   const date=sessions[i],prior=i?sessions[i-1]:cal.prior,d=u.decisions[i],a=u.windows[i],b=u.windows[i+1],plan=plans.get(date.slice(0,7));
   if(!d||!ref(d.id)||ids.has(d.id)||d.symbol!==u.symbol||d.date!==prior||d.decidedAt!==a?.decisionAt)return wait('DECISION',{symbol:k});
   ids.add(d.id);
   const prepare=u.market==='KR'?prepareKRBacktestFrame:prepareUSBacktestFrame;
   const out=prepare({signalEvidence:a,executionEvidence:b,decision:d,assumptions:{...assumptions,budget:plan.budget,contribution:0},mode});
   if(out.status!=='FRAME_REVIEW_READY'||out.frame.date!==date)return wait('FRAME_EVIDENCE',{symbol:k,detail:out.reason});
   const row=out.frame.allocationInput.rows[0],before=out.valuation.preFlowQuotes[0],after=out.valuation.closeQuotes[0];
   if(row.symbol!==u.symbol||row.market!==u.market||before.date!==prior||after.date!==date)return wait('FRAME_IDENTITY');
   const pt=timing(a,u.market,prior),nt=timing(b,u.market,date);
   if(!validTiming(pt,prior,u.market)||!validTiming(nt,date,u.market)||nt.close!==cal.dates.get(date)||
      !Number.isFinite(stamp(d.decidedAt))||stamp(d.decidedAt)<pt.available||stamp(d.decidedAt)>=nt.close)return wait('UTC_TIMING',{symbol:k});
   if(i){if(!same(previous,{quote:before,timing:pt}))return wait('QUOTE_REVISION',{symbol:k});}
   else {if(pt.available>=Date.parse(days[0]))return wait('INITIAL_QUOTE_TIMING');initialQuotes.set(k,before);}
   previous={quote:after,timing:nt};
   const remaining=sessions.slice(i).filter(s=>s.slice(0,7)===date.slice(0,7)).length;
   actions.get(date).push({key:k,at:nt.close,decisionAt:stamp(d.decidedAt),availableAt:nt.available,row:{...row,weightBps:u.weightBps,sessions:remaining},executionInputs:out.frame.executionInputs,quote:after});
  }
 }
 if(weights!==10000||markets.size!==2)return wait('WEIGHT_OR_MARKET');
 const steps=[],valuations=[],quotes=new Map(initialQuotes),seenMonths=new Set();
 for(const date of days){
  const month=date.slice(0,7),p=plans.get(month),preFlowQuotes=[...quotes.values()];
  const events=!seenMonths.has(month)&&p.contribution?[{id:'mixed-contribution:'+month,date,type:'contribution',amount:p.contribution,verified:true,startOfDayVerified:true}]:[];
  seenMonths.add(month);
  const list=actions.get(date).sort((a,b)=>a.at-b.at||a.key.localeCompare(b.key)),groups=[];
  for(const x of list){
   let g=groups.at(-1);
   if(!g||g.at!==x.at){g={at:x.at,allocationInput:{budget:p.budget,month,revision:1,expectedRevision:1,rows:[]},executionInputs:[]};groups.push(g);}
   g.allocationInput.rows.push(x.row);g.executionInputs.push(...x.executionInputs);quotes.set(x.key,x.quote);
  }
  steps.push({date,events,groups,timeline:list.map(x=>({key:x.key,closeAt:new Date(x.at).toISOString(),decisionAt:new Date(x.decisionAt).toISOString(),availableAt:new Date(x.availableAt).toISOString()}))});
  valuations.push({date,verified:true,preFlowQuotes,closeQuotes:[...quotes.values()]});
 }
 return {status:'MIXED_PERIOD_READY',mode,initialCash,conditionsId,steps,valuations,researchOnly:true,executionAuthorized:false,providerCalls:0,orders:[]};
 }catch{return wait('INVALID_EVIDENCE');}
}
export function simulateMixedMarketPeriod(input={}){
 const built=buildMixedMarketPeriod(input);
 if(built.status!=='MIXED_PERIOD_READY')return built;
 if(built.mode==='historical'&&input.historicalReplayApproved!==true)return wait('HISTORICAL_REPLAY_LOCK');
 const scenarios=[],details=[];
 for(const baseBps of candidateRatios){
  const events=[],cycles=[];let fills=[],cash=built.initialCash;
  for(const step of built.steps){
   events.push(...step.events);
   let ledger=replay({initialCash:built.initialCash,events,sourceVerified:true});
   if(ledger.status!=='LEDGER_READY')return wait('LEDGER');
   cash=ledger.cash;
   for(const group of step.groups){
    const out=runCycle({allocationInput:group.allocationInput,executionInputs:group.executionInputs,baseBps,mode:built.mode,availableCash:cash,fills});
    if(out.status!=='CYCLE_READY')return wait(out.reason);
    events.push(...out.events);fills=out.fills;cash=out.cash;
    ledger=replay({initialCash:built.initialCash,events,sourceVerified:true});
    if(ledger.status!=='LEDGER_READY'||ledger.cash!==cash||ledger.journal.some(x=>x.status==='REJECTED_CASH'))return wait('CASH_RECONCILIATION');
    cycles.push({date:step.date,at:new Date(group.at).toISOString(),cash,spending:out.spending,decisions:out.decisions});
   }
  }
  scenarios.push({baseBps,mode:built.mode,conditionsId:built.conditionsId,conditionsVerified:true,events,valuations:built.valuations});
  details.push({baseBps,cash,fills,cycles});
 }
 const result=compareReplays({initialCash:built.initialCash,scenarios,mode:built.mode,sourceVerified:true});
 return {...result,details,researchOnly:true,executionAuthorized:false,providerCalls:0,orders:[]};
}
