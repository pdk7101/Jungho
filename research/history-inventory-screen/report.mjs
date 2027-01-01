// Untrusted report presentation only.
export function summarizeReport(r){
 const fail={ok:false,rows:[]};
 if(!r||r.status!=='WAIT'||r.backtestReady!==false||r.executionAuthorized!==false||!Array.isArray(r.rows)||r.rows.length>100)return fail;
 const count=n=>Number.isSafeInteger(n)&&n>=0;
 const rows=[];
 for(const x of r.rows){
  if(!x||!['KR','US'].includes(x.market)||typeof x.symbol!=='string'||!/^[A-Z0-9][A-Z0-9.-]{0,30}$/.test(x.symbol)||!count(x.count)||x.nominalDeficit!==Math.max(0,252-x.count)||x.exactMissing!==null)return fail;
  if(['fxMissing','adjustedCloseMissing'].some(k=>x[k]!==undefined&&(!count(x[k])||x[k]>x.count)))return fail;
  rows.push({market:x.market,symbol:x.symbol,count:x.count,nominalDeficit:x.nominalDeficit,fxMissing:x.fxMissing??null,adjustedCloseMissing:x.adjustedCloseMissing??null});
 }
 return {ok:true,rows};
}
