// IEUM INVEST — 박정호 / AI assistance 이음. Sandbox only.
import {accountStoragePreflight} from './history-account-preflight.mjs';
import {reserveHistoryAttempt} from './history-attempt-reservation.mjs';
import {meterD1} from './history-d1-meter.mjs';
export async function meteredHistoryAttempt({db,clock,policy,ledger,estimate,quota,storage,sandboxAuthorized}={}){
 const base={status:'WAIT',reason:'RESEARCH_LOCK',statementsAttempted:0,meter:{status:'UNKNOWN',accountWide:false},executionAuthorized:false,researchOnly:true};
 if(sandboxAuthorized!==true||typeof clock!=='function'||typeof db?.prepare!=='function')return base;
 let now;try{now=clock()}catch{return base;}
 const check=accountStoragePreflight({requested:1,now,estimate,quota,storage});
 if(check.allowed!==1)return {...base,reason:check.reason};
 // Separate verified overhead envelope for the attempt reservation itself.
 const overhead=policy?.reservationOverhead;
 if(overhead?.verified!==true||!['reads','writes','workerRequests'].every(k=>Number.isSafeInteger(overhead[k])&&overhead[k]>0&&quota[k].reserved>=overhead[k]))return {...base,reason:'ATTEMPT_OVERHEAD_UNVERIFIED'};
 let attempted=0,response;
 const wrapped={prepare(sql){return {bind(...args){return {async run(){
   const before=clock();
   const fresh=accountStoragePreflight({requested:1,now:before,estimate,quota,storage});
   if(before<now||fresh.allowed!==1||fresh.windowId!==check.windowId)throw Error('PREFLIGHT_EXPIRED');
   attempted++;response=await db.prepare(sql).bind(...args).run();return response;
 }}}}}};
 const reserved=await reserveHistoryAttempt({db:wrapped,now,policy,ledger,sandboxAuthorized:true});
 const meter=meterD1(response?[response]:[]);
 if(!attempted)return {...base,reason:reserved.reason};
 const result={...base,statementsAttempted:attempted,meter};
 if(meter.status!=='METERED'||meter.reads>overhead.reads||meter.writes>overhead.writes)return {...result,status:'UNCERTAIN',reason:'ATTEMPT_METER_UNVERIFIED_OR_EXCEEDED'};
 let after;try{after=clock()}catch{return {...result,status:'UNCERTAIN',reason:'CLOCK_UNAVAILABLE'};}
 const final=accountStoragePreflight({requested:1,now:after,estimate,quota,storage});
 if(after<now||final.allowed!==1||final.windowId!==check.windowId)return {...result,status:'UNCERTAIN',reason:'PREFLIGHT_EXPIRED_AFTER_ATTEMPT'};
 return {...result,...reserved};
}
