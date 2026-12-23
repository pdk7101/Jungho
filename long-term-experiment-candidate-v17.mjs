import {simulateIntegrated} from './long-term-integrated-candidate-v17.mjs';
// Research candidate: market SPYM close-only regime, applied next session.
export function marketAllocationSchedule(bars){
 if(!Array.isArray(bars)||Array.from(bars).some(b=>b?.verified!==true||!Number.isFinite(b.close)||b.close<=0))throw Error('invalid benchmark bars');
 return bars.map((_,i)=>{
  if(i<60)return 100; // no 60 prior closes yet; baseline
  const past=bars.slice(i-60,i);
  const mean=xs=>xs.reduce((s,b)=>s+b.close,0)/xs.length;
  const slow=mean(past),fast=mean(past.slice(-20)),close=past.at(-1).close;
  if(close>=slow&&fast>=slow)return 100;
  if(close<slow&&fast<slow)return 60;
  return 80;
 });
}
const budgets={SCHD:4000,AGNC:3000,JEPQ:2000,SPYM:3000};
export function runExperiment({datasets,sessions,observations,withholdingRate=0.15,feeRate=0,scenario='B',includeDynamic=false}={}){
 if(!Array.isArray(sessions)||sessions.length<22||!datasets)throw Error('missing common calendar');
 const rules={A:[0.03,0.10,0.005],B:[0.05,0.15,0.01],C:[0.10,0.20,0.02]};
 if(!Object.hasOwn(rules,scenario))throw Error('unknown scenario');
 const [low,high,recovery]=rules[scenario];
 const schedule=includeDynamic?marketAllocationSchedule(datasets.SPYM?.bars):undefined;
 const results=[]; const histories=new Map();
 for(const [symbol,contributionKRW] of Object.entries(budgets)){
  const d=datasets[symbol];
  if(!d||d.splitConsistent!==true||!Array.isArray(d.bars)||d.bars.length!==sessions.length||!Array.isArray(d.records)||d.bars.some((b,i)=>b.date!==sessions[i]||b.verified!==true))throw Error('unverified common dataset '+symbol);
  for(const basePercent of (includeDynamic?[100,80,70,60,'dynamic']:[100,80,70,60])){
   const bars=d.bars.map((b,i)=>{
    const prior=d.bars.slice(Math.max(0,i-20),i);
    const peak=Math.max(...prior.map(x=>x.close));
    const drawdown=1-b.close/peak;
    return {...b,eligible:true,opportunity:i>=20&&drawdown>=low&&drawdown<=high&&b.close/prior.at(-1).close-1>=recovery};
   });
   const r=simulateIntegrated({bars,observations,records:d.records,basePercent:basePercent==='dynamic'?100:basePercent,allocationSchedule:basePercent==='dynamic'?schedule:undefined,contributionKRW,withholdingRate,feeRate});
   if(!histories.has(basePercent))histories.set(basePercent,[]); histories.get(basePercent).push(r.history);
   results.push({symbol,basePercent,invested:r.invested,finalValue:r.finalValue,dividends:r.dividends,cash:r.cash,maxDrawdown:r.maxDrawdown,returnOnContributions:r.finalValue/r.invested-1});
  }
 }
 const portfolio=[...histories].map(([basePercent,series])=>{
  let prev=0,index=1,peak=1,maxDrawdown=0;
  const contribution=Object.values(budgets).reduce((a,b)=>a+b,0);
  for(let i=0;i<sessions.length;i++){
   const value=series.reduce((s,h)=>s+h[i].value,0);
   index*=value/(prev+contribution);peak=Math.max(peak,index);maxDrawdown=Math.max(maxDrawdown,1-index/peak);prev=value;
  }
  const invested=contribution*sessions.length;
  return {basePercent,invested,finalValue:prev,maxDrawdown,returnOnContributions:prev/invested-1};
 });
 return {scenario,results,portfolio,...(schedule?{regimeSessions:Object.fromEntries([100,80,60].map(n=>[n,schedule.filter(x=>x===n).length]))}:{}),researchOnly:true,priceOnly:true,historicalRiskVerified:false,referenceFxOnly:true};
}
