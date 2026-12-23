// Synthetic or independently verified inputs only. No live orders.
// Prices and distributions must be split-consistent, in KRW, not total-return adjusted.
export function backtest({bars,basePercent,contributionKRW,feeRate=0}={}){
 if(!Array.isArray(bars)||bars.length<2||!Number.isInteger(basePercent)||basePercent<0||basePercent>100||!Number.isSafeInteger(contributionKRW)||contributionKRW<0||!Number.isFinite(feeRate)||feeRate<0||feeRate>=1)throw Error('invalid inputs');
 let shares=0,cash=0,invested=0,dividends=0,fees=0,peak=1,unit=1,prev=0,maxDrawdown=0,cashDays=0;
 const history=[];
 for(let i=0;i<bars.length;i++){
  const b=bars[i];
  if(!/^\d{8}$/.test(b.date)||i&&b.date<=bars[i-1].date||![b.open,b.close].every(x=>Number.isFinite(x)&&x>0)||!Number.isFinite(b.distribution)||b.distribution<0||typeof b.opportunity!=='boolean'||typeof b.eligible!=='boolean')throw Error('invalid bar');
  const income=shares*b.distribution;dividends+=income;cash+=income;
  cash+=contributionKRW;invested+=contributionKRW;
  // Prior close signal only; execute at next open. Cash reserves accumulate.
  const signal=bars[i-1];
  if(signal?.eligible){
   const base=Math.floor(contributionKRW*basePercent/100);
   const spend=Math.min(cash,signal.opportunity?cash:base);
   const fee=spend*feeRate;fees+=fee;shares+=(spend-fee)/b.open;cash-=spend;
  }
  const value=cash+shares*b.close;
  const denominator=prev+contributionKRW;
  if(denominator>0)unit*=value/denominator;
  peak=Math.max(peak,unit);maxDrawdown=Math.max(maxDrawdown,1-unit/peak);
  if(cash>0)cashDays++;
  history.push({date:b.date,value,cash,shares,invested});prev=value;
 }
 return {basePercent,invested,finalValue:prev,cash,shares,dividends,fees,maxDrawdown,cashDays,returnOnContributions:invested?prev/invested-1:null,history,researchOnly:true};
}
export function compareStrategies(input){return [100,80,70,60].map(basePercent=>backtest({...input,basePercent}));}
