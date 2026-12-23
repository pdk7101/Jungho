import {createDividendLedger} from './long-term-dividend-ledger-candidate-v17.mjs';
import {resolveReferenceFx} from './long-term-fx-candidate-v17.mjs';
export function simulateIntegrated({bars,observations,records,basePercent,contributionKRW,withholdingRate=0.15,feeRate=0}={}){
 if(!Array.isArray(bars)||bars.length<2||!Number.isInteger(basePercent)||basePercent<0||basePercent>100||!Number.isSafeInteger(contributionKRW)||contributionKRW<=0||!Number.isFinite(feeRate)||feeRate<0||feeRate>=1)throw Error('invalid simulation inputs');
 const fx=resolveReferenceFx({sessions:bars.map(b=>b.date),observations});
 if(fx.some(r=>!r.ok))throw Error('missing reference FX');
 const ledger=createDividendLedger({records,withholdingRate});
 let shares=0,cash=0,reserve=0,dividends=0,fees=0,invested=0,prev=0,index=1,peak=1,maxDrawdown=0;
 const history=[];
 for(let i=0;i<bars.length;i++){
  const b=bars[i],rate=fx[i].rate;
  if(b.verified!==true||![b.open,b.close].every(n=>Number.isFinite(n)&&n>0)||typeof b.eligible!=='boolean'||typeof b.opportunity!=='boolean')throw Error('unverified bar');
  const base=Math.floor(contributionKRW*basePercent/100);
  cash+=base;reserve+=contributionKRW-base;invested+=contributionKRW;
  const signal=bars[i-1];
  // Entitlement based on prior holdings. Payment credited after open, available next session.
  const income=ledger.advance(b.date,shares,rate);
  if(signal?.eligible){
   const spend=cash+(signal.opportunity?reserve:0);
   const fee=spend*feeRate;shares+=(spend-fee)/(b.open*rate);fees+=fee;cash=0;if(signal.opportunity)reserve=0;
  }
  cash+=income.paidKRW;dividends+=income.paidKRW;
  const value=cash+reserve+shares*b.close*rate+income.receivableKRW;
  index*=value/(prev+contributionKRW);peak=Math.max(peak,index);maxDrawdown=Math.max(maxDrawdown,1-index/peak);prev=value;
  history.push({date:b.date,value,shares,cash,reserve,receivable:income.receivableKRW,fx:rate});
 }
 return {basePercent,invested,finalValue:prev,dividends,fees,cash:cash+reserve,maxDrawdown,history,researchOnly:true,referenceFxOnly:true};
}
