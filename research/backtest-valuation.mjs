// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
import {replay} from './backtest-ledger.mjs';
import {performance} from './backtest-performance.mjs';
const money=n=>Number.isSafeInteger(n)&&n>=0;
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function value(ledger,quotes,day){
 if(ledger.status!=='LEDGER_READY'||!Array.isArray(quotes))return null;
 const map=new Map();
 for(const q of quotes){
  if(!q||q.verified!==true||!['KR','US'].includes(q.market)||typeof q.symbol!=='string'||!date(q.date)||q.date>day||q.expectedDate!==q.date||q.calendarVerified!==true||!Number.isFinite(q.rawPrice)||q.rawPrice<=0)return null;
  const key=q.market+':'+q.symbol,fx=q.market==='KR'?1:q.fx;
  if(map.has(key)||!Number.isFinite(fx)||fx<=0||(q.market==='US'&&q.fxVerified!==true))return null;
  map.set(key,q.rawPrice*fx);
 }
 let holdingsValue=0;
 for(const [key,qty] of Object.entries(ledger.holdings)){
  if(qty===0)continue;
  if(!map.has(key))return null;
  holdingsValue+=Math.floor(qty*map.get(key));
 }
 return money(holdingsValue)&&money(ledger.cash+holdingsValue)?{cash:ledger.cash,holdingsValue,total:ledger.cash+holdingsValue}:null;
}
export function evaluateReplay({initialCash,events,valuations,sourceVerified}={}){
 const fail=reason=>({status:'INSUFFICIENT_EVIDENCE',reason,researchOnly:true,orders:[]});
 if(sourceVerified!==true||!money(initialCash)||!Array.isArray(events)||!Array.isArray(valuations)||!valuations.length)return fail('INPUT');
 const full=replay({initialCash,events,sourceVerified});if(full.status!=='LEDGER_READY')return fail(full.reason);
 let last='',snapshots=[];
 for(const v of valuations){
  if(!v||!date(v.date)||v.date<=last||v.verified!==true)return fail('VALUATION_DATE');
  const day=v.date,interval=events.filter(e=>e.date>last&&e.date<=day);
  // First supported contract: external contributions occur at start of valuation day.
  const flows=interval.filter(e=>e.type==='contribution');
  if(flows.some(e=>e.date!==day||e.startOfDayVerified!==true))return fail('FLOW_TIMING');
  const prior=events.filter(e=>e.date<day);
  const today=events.filter(e=>e.date===day);
  if(today.some((e,i)=>e.type==='contribution'&&today.slice(0,i).some(p=>p.type!=='contribution')))return fail('FLOW_ORDER');
  const pre=value(replay({initialCash,events:prior,sourceVerified}),v.preFlowQuotes,day);
  const end=value(replay({initialCash,events:events.filter(e=>e.date<=day),sourceVerified}),v.closeQuotes,day);
  if(!pre||!end)return fail('MISSING_VERIFIED_PRICE');
  snapshots.push({date:day,preFlowValue:pre.total,contribution:flows.reduce((s,e)=>s+e.amount,0),cash:end.cash,holdingsValue:end.holdingsValue,verified:true,flowTimingVerified:true});
  last=day;
 }
 if(events.some(e=>e.date>last))return fail('UNCOVERED_EVENTS');
 return performance({initialValue:initialCash,snapshots,sourceVerified});
}
