// IEUM INVEST — 박정호 / AI assistance 이음. Offline mixed cash-distribution replay.
// Cash basis: no receivable accrual, no split/stock-dividend/special entitlement rules, no DRIP.
// All source rights, completeness, entitlement convention and payment/tax/FX evidence need independent review.
import {buildMixedMarketPeriod} from './backtest-mixed-market-period.mjs';
import {reviewProviderRight} from './provider-rights-registry.mjs';
import {runCycle} from './backtest-cycle.mjs';
import {attachReviewedOpportunity} from './backtest-opportunity-evidence.mjs';
import {replay} from './backtest-ledger.mjs';
import {compareReplays,candidateRatios} from './backtest-compare.mjs';
const ref=x=>typeof x==='string'&&!!x.trim();
const money=x=>Number.isSafeInteger(x)&&x>=0;
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const ts=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(x)&&Number.isFinite(Date.parse(x))?Date.parse(x):NaN;
const key=(m,s)=>m+':'+s;
const wait=(reason)=>({status:'WAIT',reason,researchOnly:true,executionAuthorized:false,providerCalls:0,orders:[]});
const sorted=x=>[...x].sort();
export function buildMixedDistributionPeriod(input={}){
 try{
  const {distributionCoverage:c,distributions,distributionRights,distributionReviewedAt:reviewedAt,period,mode}=input;
  if(c?.verified!==true||!ref(c.evidenceRef)||c.mode!==mode||c.start!==period?.start||c.end!==period?.end||
     c.scope!=='cash-paid-distributions'||c.noShareChangingActionsVerified!==true||!Array.isArray(distributions)||
     !Array.isArray(c.symbols)||!Array.isArray(input.universe)||!(reviewedAt instanceof Date)||!Number.isFinite(+reviewedAt)||
     +reviewedAt<Date.parse(period.end)+86400000||input.assumptions?.distributionModel!=='cash-credited-utc'||input.assumptions?.reinvestmentModel!=='existing-budget-only')return wait('DISTRIBUTION_COVERAGE');
  const symbols=sorted(input.universe.map(u=>key(u.market,u.symbol)));
  if(JSON.stringify(sorted(c.symbols))!==JSON.stringify(symbols))return wait('DISTRIBUTION_UNIVERSE');
  // The legacy bridge's noCorporateActionsVerified flag guards its PRICE/SHARE frame only.
  // Map independently reviewed absence of share-changing actions to that isolated construction;
  // all cash actions are exclusively handled here, not silently ignored by legacy replay.
  const built=buildMixedMarketPeriod({...input,assumptions:{...input.assumptions,noCorporateActionsVerified:true}});
  if(built.status!=='MIXED_PERIOD_READY')return built;
  const permitted=p=>ref(p)&&['personal-analysis','storage','derived-data'].every(s=>reviewProviderRight(distributionRights,p,s,reviewedAt).allowed);
  const ids=new Set(),economic=new Set(),byDay=new Map();
  for(const d of distributions){
   const k=key(d?.market,d?.symbol),at=ts(d?.creditedAt),announce=ts(d?.announcedAt),known=ts(d?.cashTermsAvailableAt),taxAt=ts(d?.taxAvailableAt);
   if(!d||!symbols.includes(k)||d.mode!==mode||d.verified!==true||!ref(d.evidenceRef)||!ref(d.id)||ids.has(d.id)||
      !['dividend','distribution'].includes(d.kind)||!day(d.exDate)||!day(d.payDate)||d.exDate<period.start||d.payDate>period.end||d.payDate<d.exDate||
      !input.calendars[d.market]?.sessions.some(s=>s.date===d.exDate)||
      d.entitlementRule!=='prior-session-close' ||d.entitlementVerified!==true||!ref(d.entitlementEvidenceRef)||
      !money(d.grossPerShareMinor)||d.grossPerShareMinor===0||!money(d.taxBps)||d.taxBps>10000||
      d.taxVerified!==true||!ref(d.taxEvidenceRef)||!Number.isFinite(at)||!Number.isFinite(announce)||!Number.isFinite(known)||!Number.isFinite(taxAt)||
      announce>=Date.parse(d.exDate)||known<announce||known>at||taxAt>at||
      at<Date.parse(d.payDate)||at>=Date.parse(d.payDate)+86400000||
      !permitted(d.provider))return wait('DISTRIBUTION_EVIDENCE');
   // One cash action per market/symbol/ex-date under this first contract. Ambiguous multiple
   // distributions (including duplicate vendor IDs) must be reconciled by an independent reviewer.
   const fingerprint=k+':'+d.exDate;
   if(economic.has(fingerprint))return wait('DUPLICATE_ENTITLEMENT');
   ids.add(d.id);economic.add(fingerprint);
   if(d.market==='KR'){
    if(d.currency!=='KRW'||d.fx!==undefined)return wait('DISTRIBUTION_CURRENCY');
   }else{
    const fx=d.fx,fxAt=ts(fx?.availableAt);
    if(d.currency!=='USD'||fx?.verified!==true||fx.unit!=='MILLI_KRW_PER_USD'||!money(fx.rate)||fx.rate===0||
       !ref(fx.evidenceRef)||!permitted(fx.provider)||!Number.isFinite(fxAt)||fxAt>at||fxAt<Date.parse(d.payDate))return wait('DISTRIBUTION_FX');
   }
   const list=byDay.get(d.payDate)??[];list.push({...d,at});byDay.set(d.payDate,list);
  }
  const steps=new Map(built.steps.map(s=>[s.date,s])),vals=new Map(built.valuations.map(v=>[v.date,v]));
  const dates=sorted(new Set([...steps.keys(),...byDay.keys()])),outSteps=[],valuations=[];
  let lastQuotes=built.valuations[0].preFlowQuotes;
  for(const date of dates){
   const s=steps.get(date)??{date,events:[],groups:[],timeline:[]},v=vals.get(date)??{date,verified:true,preFlowQuotes:lastQuotes,closeQuotes:lastQuotes};
   const payments=(byDay.get(date)??[]).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
   if(payments.some(p=>s.groups.some(g=>g.at===p.at)))return wait('AMBIGUOUS_CREDIT_TIME');
   outSteps.push({...s,payments});valuations.push(v);lastQuotes=v.closeQuotes;
  }
  return {...built,status:'DISTRIBUTION_PERIOD_READY',steps:outSteps,valuations,cashBasis:true,researchOnly:true,executionAuthorized:false,providerCalls:0,orders:[]};
 }catch{return wait('INVALID_DISTRIBUTION_EVIDENCE');}
}
function paymentEvent({d,events,initialCash}){
 // The supported rule is independently reviewed entitlement at prior session close;
 // the mixed ledger has no overnight/share-changing events and only close fills.
 const prior=replay({initialCash,events:events.filter(e=>e.date<d.exDate),sourceVerified:true});
 if(prior.status!=='LEDGER_READY'||prior.journal.some(e=>e.status==='REJECTED_CASH'))return null;
 const quantity=prior.holdings[key(d.market,d.symbol)]??0;
 if(!money(quantity))return null; // whole-share contract only
 const gross=BigInt(quantity)*BigInt(d.grossPerShareMinor);
 const withheld=(gross*BigInt(d.taxBps)+9999n)/10000n; // conservative ceiling in source minor unit
 const net=gross-withheld;
 const amount=d.market==='KR'?net:net*BigInt(d.fx.rate)/100000n; // USD cents x milli-KRW/USD, floor KRW
 if(amount>BigInt(Number.MAX_SAFE_INTEGER)||gross>BigInt(Number.MAX_SAFE_INTEGER))return null;
 return {id:'distribution:'+d.id,date:d.payDate,type:'dividend',market:d.market,symbol:d.symbol,verified:true,entitlementVerified:true,
  netKRW:Number(amount),entitledQuantity:quantity,grossMinor:Number(gross),withheldMinor:Number(withheld),creditedAt:d.creditedAt};
}
export function simulateMixedDistributionPeriod(input={}){
 const reviewed=buildMixedDistributionPeriod(input);
 if(reviewed.status!=='DISTRIBUTION_PERIOD_READY')return reviewed;
 const built=input.opportunityResearch===undefined?reviewed:attachReviewedOpportunity({built:reviewed,universe:input.universe,opportunityResearch:input.opportunityResearch});
 if(built.status!=='DISTRIBUTION_PERIOD_READY')return built;
 if(built.mode==='historical'&&input.historicalReplayApproved!==true)return wait('HISTORICAL_REPLAY_LOCK');
 const scenarios=[],details=[];
 for(const baseBps of candidateRatios){
  let fills=[],cash=built.initialCash;const events=[],cycles=[],payments=[];
  const ledger=()=>replay({initialCash:built.initialCash,events,sourceVerified:true});
  for(const step of built.steps){
   events.push(...step.events);
   let l=ledger();if(l.status!=='LEDGER_READY')return wait('LEDGER');cash=l.cash;
   const sequence=[...step.groups.map(g=>({at:g.at,g})),...step.payments.map(d=>({at:d.at,d}))].sort((a,b)=>a.at-b.at);
   for(const x of sequence){
    if(x.d){
     const event=paymentEvent({d:x.d,events,initialCash:built.initialCash});
     if(!event)return wait('ENTITLEMENT_OR_AMOUNT');
     if(event.netKRW>0)events.push(event);
     payments.push(event);
     l=ledger();if(l.status!=='LEDGER_READY'||l.journal.some(e=>e.status==='REJECTED_CASH'))return wait('DIVIDEND_LEDGER');cash=l.cash;
    }else{
     const g=x.g,out=runCycle({allocationInput:g.allocationInput,executionInputs:g.executionInputs,baseBps,mode:built.mode,availableCash:cash,fills});
     if(out.status!=='CYCLE_READY')return wait(out.reason);
     events.push(...out.events);fills=out.fills;cash=out.cash;
     l=ledger();if(l.status!=='LEDGER_READY'||l.cash!==cash||l.journal.some(e=>e.status==='REJECTED_CASH'))return wait('CASH_RECONCILIATION');
     cycles.push({date:step.date,at:new Date(x.at).toISOString(),cash,spending:out.spending,decisions:out.decisions});
    }
   }
  }
  const final=ledger();if(final.status!=='LEDGER_READY'||final.cash!==cash)return wait('FINAL_LEDGER');
  scenarios.push({baseBps,mode:built.mode,conditionsId:built.conditionsId,conditionsVerified:true,events,valuations:built.valuations});
  details.push({baseBps,cash,holdings:final.holdings,contributions:final.contributions,dividends:final.dividends,fills,cycles,payments});
 }
 const result=compareReplays({initialCash:built.initialCash,scenarios,mode:built.mode,sourceVerified:true});
 if(result.status!=='COMPARISON_READY')return result;
 return {...result,details,...(built.opportunityResearchOnly?{opportunityResearchOnly:true,opportunityAudit:built.opportunityAudit}:{}),cashBasis:true,reinvestmentModel:'existing-budget-only',policyApproved:false,researchOnly:true,executionAuthorized:false,providerCalls:0,orders:[]};
}
