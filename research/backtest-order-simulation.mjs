// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
const money=n=>Number.isSafeInteger(n)&&n>=0;
const day=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function simulateBuy({allocationKRW,availableCash,signal,execution,feeBps,shareMode,quantityStep,mode}={}){
 const fail=reason=>({status:'INSUFFICIENT_EVIDENCE',reason,researchOnly:true,orders:[]});
 if(!money(allocationKRW)||!money(availableCash)||!money(feeBps)||feeBps>10000||!['synthetic','historical'].includes(mode)||!['whole','fractional'].includes(shareMode)||!Number.isFinite(quantityStep)||quantityStep<=0||quantityStep>1||(shareMode==='whole'&&quantityStep!==1))return fail('INPUT');
 if(!signal||!execution||signal.verified!==true||execution.verified!==true||signal.mode!==mode||execution.mode!==mode||signal.direction!=='BUY'||!day(signal.date)||!day(execution.date)||execution.date<=signal.date||execution.nextSession!==execution.date||execution.calendarVerified!==true||!['KR','US'].includes(signal.market)||typeof signal.symbol!=='string'||!/^[A-Z0-9][A-Z0-9.-]*$/.test(signal.symbol)||execution.market!==signal.market||execution.symbol!==signal.symbol||typeof signal.id!=='string'||!signal.id)return fail('SIGNAL_OR_SESSION');
 const fx=signal.market==='KR'?1:execution.fx;
 if(!Number.isFinite(fx)||fx<=0||(signal.market==='US'&&execution.fxVerified!==true)||!Number.isFinite(execution.rawPrice)||execution.rawPrice<=0)return fail('PRICE_OR_FX');
 const budget=Math.min(allocationKRW,availableCash),unit=execution.rawPrice*fx*quantityStep;
 if(!Number.isFinite(unit)||unit<=0)return fail('UNIT');
 const steps=Math.floor(budget/(unit*(1+feeBps/10000)));
 if(!money(steps))return fail('QUANTITY');
 let n=steps;
 const cost=k=>{const principal=Math.ceil(k*quantityStep*execution.rawPrice*fx);return {principal,fee:Math.ceil(principal*feeBps/10000)};};
 // Rounding can reduce affordable quantity. Binary search avoids unbounded loops.
 let lo=0,hi=n;
 while(lo<hi){const mid=lo+Math.ceil((hi-lo)/2),c=cost(mid);if(c.principal+c.fee<=budget)lo=mid;else hi=mid-1;}
 n=lo;
 if(!n)return {status:'NO_AFFORDABLE_BUY',researchOnly:true,orders:[],spent:0};
 const quantity=n*quantityStep,c=cost(n);
 return {status:'SIMULATED_BUY',spent:c.principal+c.fee,event:{id:signal.id+':'+execution.date,type:'buy',date:execution.date,signalDate:signal.date,nextSession:execution.date,calendarVerified:true,verified:true,market:signal.market,symbol:signal.symbol,quantity,rawPrice:execution.rawPrice,fx,fxVerified:true,fee:c.fee,shareMode},researchOnly:true,orders:[]};
}
