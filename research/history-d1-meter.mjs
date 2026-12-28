export function quotaWindow(now){
 if(!Number.isSafeInteger(now)||now<0||now>8640000000000000-86400000)return null;
 const start=Math.floor(now/86400000)*86400000;
 return {windowId:new Date(start).toISOString().slice(0,10),startAt:start,resetAt:start+86400000};
}
export function meterD1(results){
 const unknown={status:'UNKNOWN',accountWide:false};
 if(!Array.isArray(results)||!results.length)return unknown;
 let reads=0,writes=0;
 for(const r of results){
  if(r?.success!==true||![r.meta?.rows_read,r.meta?.rows_written].every(n=>Number.isSafeInteger(n)&&n>=0))return unknown;
  reads+=r.meta.rows_read;writes+=r.meta.rows_written;
  if(!Number.isSafeInteger(reads)||!Number.isSafeInteger(writes))return unknown;
 }
 return {status:'METERED',reads,writes,accountWide:false};
}
