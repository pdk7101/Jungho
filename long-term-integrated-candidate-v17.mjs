import {createDividendLedger} from './long-term-dividend-ledger-candidate-v17.mjs';
import {resolveReferenceFx} from './long-term-fx-candidate-v17.mjs';
export function simulateIntegrated({bars,observations,records,basePercent,allocationSchedule,contributionKRW,withholdingRate=0.15,feeRate=0,currency='USD',wholeShares=false}={}){
 if(!['USD','KRW'].includes(currency)||typeof wholeShares!=='boolean'||!Array.isArray(bars)||bars.length<2||!Number.isInteger(basePercent)||basePercent<0||basePercent>100||!Number.isSafeInteger(contributionKRW)||contributionKRW<=0||!Number.isFinite(feeRate)||feeRate<0||feeRate>=1)throw Error('invalid simulation inputs');
 if(allocationSchedule!==undefined&&(!Array.isArray(allocationSchedule)||allocationSchedule.length!==bars.length||Array.from(allocationSchedule).some(n=>![60,80,100].includes(n))))throw Error('invalid research allocation schedule');
 const sessions=bars.map(b=>b.date);
 // Validate real unique chronological dates even when no currency conversion is needed.
 if(sessions.some((d,i)=>typeof d!=='string'||!/^\d{8}$/.test(d)||!Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z'))||new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z').toISOString().slice(0,10).replaceAll('-','')!==d||(i>0&&d<=sessions[i-1])))throw Error('invalid sessions');
 const fx=currency==='KRW'?sessions.map(date=>({date,rate:1,ok:true})):resolveReferenceFx({sessions,observations});
 if(fx.some(r=>!r.ok))throw Error('missing reference FX');
 const ledger=createDividendLedger({records,withholdingRate,currency});
 let shares=0,cash=0,reserve=0,dividends=0,fees=0,invested=0,prev=0,index=1,peak=1,maxDrawdown=0;
 const history=[];
 for(let i=0;i<bars.length;i++){
  const b=bars[i],rate=fx[i].rate;
  if(b.verified!==true||![b.open,b.close].every(n=>Number.isFinite(n)&&n>0)||typeof b.eligible!=='boolean'||typeof b.opportunity!=='boolean')throw Error('unverified bar');
  const effectiveBase=allocationSchedule?.[i]??basePercent;
  const base=Math.floor(contributionKRW*effectiveBase/100);
  cash+=base;reserve+=contributionKRW-base;invested+=contributionKRW;
  const signal=bars[i-1];
  // Entitlement based on prior holdings. Payment credited after open, available next session.
  const income=ledger.advance(b.date,shares,rate);
  if(signal?.eligible){
   const release=signal.opportunity||(allocationSchedule!==undefined&&effectiveBase===100);
   const spend=cash+(release?reserve:0);
   if(wholeShares){
    const price=b.open*rate,qty=Math.floor(spend*(1-feeRate)/price);
    if(!Number.isSafeInteger(qty)||qty<0)throw Error('invalid whole share quantity');
    const gross=qty*price/(1-feeRate);
    if(gross>spend+1e-7)throw Error('whole share budget exceeded');
    shares+=qty;fees+=gross-qty*price;cash=Math.max(0,spend-gross);
   }else{
    const fee=spend*feeRate;shares+=(spend-fee)/(b.open*rate);fees+=fee;cash=0;
   }
   if(release)reserve=0;
  }
  cash+=income.paidKRW;dividends+=income.paidKRW;
  const value=cash+reserve+shares*b.close*rate+income.receivableKRW;
  index*=value/(prev+contributionKRW);peak=Math.max(peak,index);maxDrawdown=Math.max(maxDrawdown,1-index/peak);prev=value;
  history.push({date:b.date,value,shares,cash,reserve,receivable:income.receivableKRW,fx:rate});
 }
 return {basePercent,invested,finalValue:prev,dividends,fees,cash:cash+reserve,maxDrawdown,history,researchOnly:true,referenceFxOnly:currency==='USD',currency,wholeShares};
}
