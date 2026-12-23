import {simulateIntegrated} from './long-term-integrated-candidate-v17.mjs';
const budgets={SCHD:4000,AGNC:3000,JEPQ:2000,SPYM:3000};
export function runExperiment({datasets,sessions,observations,withholdingRate=0.15,feeRate=0}={}){
 if(!Array.isArray(sessions)||sessions.length<22||!datasets)throw Error('missing common calendar');
 const results=[];
 for(const [symbol,contributionKRW] of Object.entries(budgets)){
  const d=datasets[symbol];
  if(!d||d.splitConsistent!==true||!Array.isArray(d.bars)||d.bars.length!==sessions.length||!Array.isArray(d.records)||d.bars.some((b,i)=>b.date!==sessions[i]||b.verified!==true))throw Error('unverified common dataset '+symbol);
  for(const basePercent of [100,80,70,60]){
   const bars=d.bars.map((b,i)=>{
    const prior=d.bars.slice(Math.max(0,i-20),i);
    const peak=Math.max(...prior.map(x=>x.close));
    const drawdown=1-b.close/peak;
    return {...b,eligible:true,opportunity:i>=20&&drawdown>=0.05&&drawdown<=0.15&&b.close/prior.at(-1).close-1>=0.01};
   });
   const r=simulateIntegrated({bars,observations,records:d.records,basePercent,contributionKRW,withholdingRate,feeRate});
   results.push({symbol,basePercent,invested:r.invested,finalValue:r.finalValue,dividends:r.dividends,cash:r.cash,maxDrawdown:r.maxDrawdown,returnOnContributions:r.finalValue/r.invested-1});
  }
 }
 return {results,researchOnly:true,priceOnly:true,historicalRiskVerified:false,referenceFxOnly:true};
}
