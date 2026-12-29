// IEUM INVEST — 박정호 / AI assistance 이음. Isolated research only.
import {accountStoragePreflight} from './history-account-preflight.mjs';
import {guardedD1Storage} from './history-d1-guard.mjs';
import {meterD1} from './history-d1-meter.mjs';
export async function meteredD1Storage({db,rows,estimate,quota,storage,clock, sandboxAuthorized}={}){
 const base={status:'WAIT',reason:'RESEARCH_LOCK',reserved:0,attempted:0,confirmed:0,
   statementsAttempted:0,meter:{status:'UNKNOWN',accountWide:false},researchOnly:true,executionAuthorized:false};
 if(sandboxAuthorized!==true||typeof clock!=='function'||typeof db?.prepare!=='function'||!Array.isArray(rows))return base;
 let now;
 try{now=clock()}catch{return base;}
 const preflight=accountStoragePreflight({requested:rows.length,now,estimate,quota,storage});
 if(preflight.status!=='ACCOUNT_PREFLIGHT_READY')return {...base,reason:preflight.reason};
 const n=preflight.allowed,windowId=preflight.windowId;
 // The limit includes reservation and insert statements; no refund on a failed or uncertain operation.
 const limits={reads:BigInt(n)*BigInt(quota.reads.costPerRow),writes:BigInt(n)*BigInt(quota.writes.costPerRow)};
 const results=[];
 let statementsAttempted=0,stopReason=null,uncertain=false;
 const wrapped={prepare(sql){return {bind(...args){return {async run(){
   let current;
   try{current=clock()}catch{stopReason='CLOCK_UNAVAILABLE';throw Error(stopReason);}
   const check=accountStoragePreflight({requested:n,now:current,estimate,quota,storage});
   if(check.status!=='ACCOUNT_PREFLIGHT_READY'||check.windowId!==windowId||current<now||check.allowed<n){
     stopReason='PREFLIGHT_EXPIRED';throw Error(stopReason);
   }
   if(stopReason)throw Error(stopReason);
   statementsAttempted++;
   let result;
   try{result=await db.prepare(sql).bind(...args).run();}
   catch{stopReason='D1_RESPONSE_UNCERTAIN';uncertain=true;throw Error(stopReason);}
   results.push(result);
   const meter=meterD1(results);
   if(meter.status!=='METERED'){
     stopReason='METER_UNKNOWN';uncertain=true;throw Error(stopReason);
   }
   if(BigInt(meter.reads)>limits.reads||BigInt(meter.writes)>limits.writes){
     stopReason='METER_BUDGET_EXCEEDED';uncertain=true;throw Error(stopReason);
   }
   // A response crossing the day boundary cannot establish accounting for the reserved day.
   let after;
   try{after=clock()}catch{stopReason='CLOCK_UNAVAILABLE';uncertain=true;throw Error(stopReason);}
   const afterCheck=accountStoragePreflight({requested:n,now:after,estimate,quota,storage});
   if(after<current||afterCheck.windowId!==windowId||afterCheck.status!=='ACCOUNT_PREFLIGHT_READY'){
     stopReason='PREFLIGHT_EXPIRED_AFTER_STATEMENT';uncertain=true;throw Error(stopReason);
   }
   return result;
 }}}}}};
 const guarded=await guardedD1Storage({db:wrapped,rows:rows.slice(0,n),quota,now,windowId,authorized:true});
 const meter=meterD1(results);
 return {...base,...guarded,status:uncertain?'PARTIAL_UNCERTAIN':guarded.status,
   reason:stopReason??(guarded.status==='STORAGE_READY'?'SANDBOX_ONLY':guarded.status==='PARTIAL_UNCERTAIN'?'WRITE_NOT_CONFIRMED':'RESERVATION_OR_INPUT_BLOCKED'),
   statementsAttempted,meter:uncertain&&results.length<statementsAttempted?{status:'UNKNOWN',accountWide:false}:meter,
   executionAuthorized:false};
}
