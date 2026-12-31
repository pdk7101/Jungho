// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
const money=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>Number.isFinite(n)&&n>0;
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function replay({initialCash,events,sourceVerified}={}){
 const fail=reason=>({status:'INSUFFICIENT_EVIDENCE',reason,researchOnly:true,orders:[]});
 if(!money(initialCash)||!Array.isArray(events)||sourceVerified!==true)return fail('INPUT');
 let cash=initialCash,contributions=0,fees=0,dividends=0,previous='',holdings=new Map(),seen=new Set(),journal=[];
 for(const e of events){
  if(!e||e.verified!==true||!date(e.date)||e.date<previous||typeof e.id!=='string'||!e.id||seen.has(e.id))return fail('EVENT_ORDER_OR_EVIDENCE');
  previous=e.date;seen.add(e.id);
  if(e.type==='contribution'){
   if(!money(e.amount))return fail('CONTRIBUTION');
   cash+=e.amount;contributions+=e.amount;
  }else{
   if(!['KR','US'].includes(e.market)||typeof e.symbol!=='string'||!/^[A-Z0-9][A-Z0-9.-]*$/.test(e.symbol))return fail('SYMBOL');
   const key=e.market+':'+e.symbol,qty=holdings.get(key)??0;
   if(e.type==='buy'){
    if(!date(e.signalDate)||!date(e.nextSession)||e.signalDate>=e.date||e.nextSession!==e.date||e.calendarVerified!==true||!positive(e.quantity)||!positive(e.rawPrice)||!money(e.fee)||!['whole','fractional'].includes(e.shareMode)||(e.shareMode==='whole'&&!Number.isInteger(e.quantity)))return fail('EXECUTION');
    const fx=e.market==='KR'?1:e.fx;
    if(!positive(fx)||(e.market==='US'&&e.fxVerified!==true))return fail('FX');
    const cost=Math.ceil(e.quantity*e.rawPrice*fx)+e.fee;
    if(!money(cost))return fail('COST');
    if(cost>cash){journal.push({id:e.id,status:'REJECTED_CASH'});continue;}
    cash-=cost;fees+=e.fee;holdings.set(key,qty+e.quantity);
   }else if(e.type==='split'){
    if(!positive(e.factor)||!Number.isFinite(qty*e.factor))return fail('SPLIT');
    holdings.set(key,qty*e.factor);
   }else if(e.type==='dividend'){
    // Explicit verified net KRW entitlement, not inferred from payment-day holdings.
    if(!money(e.netKRW)||e.entitlementVerified!==true)return fail('DIVIDEND');
    cash+=e.netKRW;dividends+=e.netKRW;
   }else return fail('EVENT_TYPE');
  }
  if(![cash,contributions,fees,dividends].every(money)||[...holdings.values()].some(n=>!Number.isFinite(n)||n<0))return fail('LEDGER_OVERFLOW');
  journal.push({id:e.id,status:'APPLIED',cash});
 }
 return {status:'LEDGER_READY',cash,contributions,fees,dividends,holdings:Object.fromEntries(holdings),journal,researchOnly:true,orders:[]};
}
