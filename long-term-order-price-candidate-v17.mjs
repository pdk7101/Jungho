// Offline, whole-share limit-price rehearsal; never a broker order or executable quote.
import {evaluateRegisteredOpportunity} from './long-term-registered-opportunity-view-v17.mjs';
const S=10000n, BPS=10000n;
const int=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>int(n)&&n>0;
const sourceOK=s=>{try{const u=new URL(s);return typeof s==='string'&&s.length<=2048&&u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
const ceil=(a,b)=>(a+b-1n)/b;
const aliasOK=s=>typeof s==='string'&&/^[a-z][a-z0-9_-]{0,31}$/i.test(s)&&!/^\d+$/.test(s);
const fresh=(r,now)=>r?.reviewed===true&&sourceOK(r.source)&&int(r.observedAt)&&int(r.validUntil)&&r.observedAt<=now&&now-r.observedAt<=86400000&&r.validUntil>=now;
const safe=n=>n<=BigInt(Number.MAX_SAFE_INTEGER);
function validateBands(bands,currency){
 if(!Array.isArray(bands)||!bands.length||bands.length>30)return false;
 return bands.every((b,i)=>int(b?.fromU)&&positive(b?.toU)&&positive(b?.tickU)&&b.fromU<b.toU&&b.fromU%b.tickU===0&&
  (!i?b.fromU===0:b.fromU===bands[i-1].toU)&&(currency!=='KRW'||b.tickU%10000===0&&b.fromU%10000===0&&b.toU%10000===0));
}
// Prices in 1/10000 native currency units. Never round a buy cap upwards.
function roundDown(cap,bands){
 if(typeof cap!=='number'||!Number.isFinite(cap)||cap<=0||!int(Math.floor(cap*10000)))return null;
 let max=BigInt(Math.floor(cap*10000));
 if(Number(max)/10000>cap)max--;
 for(let i=bands.length-1;i>=0;i--){
  const b=bands[i],lo=BigInt(b.fromU),hi=BigInt(b.toU)-1n,t=BigInt(b.tickU);
  if(max<lo)continue;
  const p=(max<hi?max:hi)/t*t;
  if(p>=lo&&p>0n)return p;
 }
 return null;
}
export function rehearseOrderPrice({opportunityInput,accountAlias,quantity,executionReview,now=Date.now()}={}){
 const row=opportunityInput?.row;
 const basis={instrumentId:row?.id??null,session:row?.nextSession??null,status:'held',reason:'scenario_unconfirmed',simulationOnly:true,actualOrder:false,actualOrderPrice:null,actualQuantity:null,estimate:null};
 const hold=reason=>({...basis,reason});
 if(!int(now))return hold('clock_invalid');
 // Re-evaluate the prior risk/price scenario, do not accept a caller-supplied ready flag.
 const scenario=evaluateRegisteredOpportunity({...opportunityInput,now});
 if(scenario.status!=='scenario_ready')return hold(scenario.reason);
 if(!aliasOK(accountAlias)||!positive(quantity))return hold('account_quantity_required');
 const r=executionReview;
 if(r?.schema!=='v17-execution-review'||r.instrumentId!==row.id||r.accountAlias!==accountAlias||!['KIWOOM','TOSS'].includes(r.broker)||r.currency!==row.currency||r.session!==row.nextSession||r.wholeShareLimitReservationSupported!==true)return hold('execution_review_required');
 const tick=r.tick,fee=r.fee,fx=r.fx;
 if(!fresh(tick,now)||tick.session!==row.nextSession||!validateBands(tick.bands,row.currency))return hold('tick_review_required');
 if(!fresh(fee,now)||fee.session!==row.nextSession||fee.conservativeAllInUpperBound!==true||!int(fee.rateBps)||fee.rateBps>10000||!int(fee.fixedKRW))return hold('fee_review_required');
 if(row.currency==='USD'&&(!fresh(fx,now)||fx.session!==row.nextSession||fx.conservativeUpperBound!==true||!positive(fx.krwPerUsdU)))return hold('fx_review_required');
 if(row.currency==='KRW'&&fx!=null)return hold('currency_mismatch');
 // Review must cover the actual cap range; never extrapolate beyond the last quoted band.
 if(scenario.referenceCeiling>=tick.bands.at(-1).toU/10000)return hold('tick_range_unconfirmed');
 const p=roundDown(scenario.referenceCeiling,tick.bands);
 if(p===null||Number(p)/10000<row.band.lower)return hold('no_tick_in_observation');
 const q=BigInt(quantity),rate=row.currency==='USD'?BigInt(fx.krwPerUsdU):S;
 const gross=ceil(p*q*rate,S*S),cost=ceil(gross*BigInt(fee.rateBps),BPS)+BigInt(fee.fixedKRW),total=gross+cost;
 if(![gross,cost,total].every(safe))return hold('amount_overflow');
 const budget=scenario.scenario.baseKRW+scenario.scenario.extraKRW;
 if(total>BigInt(budget))return hold('hypothetical_budget_insufficient');
 return {...basis,status:'simulation_ready',reason:'reviewed_hypothesis',estimate:{limitNative:Number(p)/10000,currency:row.currency,requestedQuantity:quantity,grossKRW:Number(gross),feeUpperKRW:Number(cost),totalUpperKRW:Number(total),hypotheticalBudgetKRW:budget,remainingKRW:budget-Number(total)}};
}
