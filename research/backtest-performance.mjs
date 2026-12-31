// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
const money=n=>Number.isSafeInteger(n)&&n>=0;
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function performance({initialValue,snapshots,sourceVerified}={}){
 const fail=reason=>({status:'INSUFFICIENT_EVIDENCE',reason,researchOnly:true,orders:[]});
 if(!money(initialValue)||sourceVerified!==true||!Array.isArray(snapshots)||!snapshots.length)return fail('INPUT');
 let prev=initialValue,contributions=0,index=1,peak=1,maxDrawdown=0,last='',finalCash=0,finalHoldings=0;
 const series=[];
 for(const s of snapshots){
  if(!s||s.verified!==true||!date(s.date)||s.date<=last||!money(s.cash)||!money(s.holdingsValue)||!money(s.contribution)||!money(s.preFlowValue)||s.flowTimingVerified!==true)return fail('SNAPSHOT');
  const end=s.cash+s.holdingsValue;
  if(!money(end)||!money(s.preFlowValue+s.contribution))return fail('OVERFLOW');
  // preFlowValue is the verified portfolio value immediately before the external contribution.
  // Chain the before-flow and after-flow subperiods, not a naive deposit-adjusted gain.
  if(prev===0&&s.preFlowValue!==0)return fail('ZERO_BASE');
  const after=s.preFlowValue+s.contribution;
  if(after===0&&end!==0)return fail('ZERO_BASE');
  const a=prev===0?1:s.preFlowValue/prev,b=after===0?1:end/after;
  index*=a*b;
  if(!Number.isFinite(index)||index<0)return fail('RETURN');
  peak=Math.max(peak,index);maxDrawdown=Math.max(maxDrawdown,1-index/peak);
  contributions+=s.contribution;if(!money(contributions)||!money(initialValue+contributions))return fail('OVERFLOW');
  prev=end;last=s.date;finalCash=s.cash;finalHoldings=s.holdingsValue;
  series.push({date:last,value:end,index,drawdown:1-index/peak});
 }
 return {status:'PERFORMANCE_READY',endingValue:prev,endingCash:finalCash,endingHoldings:finalHoldings,contributions,netGain:prev-initialValue-contributions,timeWeightedReturn:index-1,maxDrawdown,series,researchOnly:true,orders:[]};
}
