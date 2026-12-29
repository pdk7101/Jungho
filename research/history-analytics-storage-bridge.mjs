// IEUM INVEST — 박정호 / AI assistance 이음.
// Read-only integration boundary. No DB binding, default network transport or production authority.
import {accountAnalytics} from './history-analytics-diagnostic-v2.mjs';
import {accountStoragePreflight} from './history-account-preflight.mjs';
import {quotaWindow} from './history-d1-meter.mjs';
const safe=n=>Number.isSafeInteger(n)&&n>=0;
const fresh=(stamp,now,w)=>safe(stamp)&&stamp>=w.startAt&&stamp<=now&&now-stamp<=300000;
export async function prepareAnalyticsStorage({requested,clock,accountId,token,fetcher,analyticsReadApproved,quota,storage}={}){
 const wait=reason=>({status:'WAIT',reason,allowed:0,estimate:null,executionAuthorized:false,researchOnly:true});
 if(analyticsReadApproved!==true||typeof fetcher!=='function'||typeof clock!=='function')return wait('DIAGNOSTIC_LOCK');
 let now;try{now=clock()}catch{return wait('CLOCK_UNAVAILABLE')}
 const w=quotaWindow(now);
 if(!w||!safe(requested)||requested===0)return wait('INVALID_INPUT');
 // These inputs must originate from a trusted independent account/overhead evidence adapter.
 // Screenshots, analytics responses and caller-set flags are not proof of live entitlement.
 if(quota?.verified!==true||quota.freeOnly!==true||quota.accountWide!==true||
    quota.overheadVerified!==true||quota.windowId!==w.windowId||quota.resetAt!==w.resetAt||
    !fresh(quota.observedAt,now,w))return wait('QUOTA_UNVERIFIED');
 if(storage?.verified!==true||!fresh(storage.observedAt,now,w))return wait('STORAGE_UNVERIFIED');
 // At most one read-only diagnostic request, no implicit retry or fetch fallback.
 const estimate=await accountAnalytics({accountId,token,now,fetcher});
 if(estimate.status!=='ANALYTICS_ESTIMATE'||estimate.accountWide!==true)return wait(estimate.reason??'ESTIMATE_MISSING');
 let after;try{after=clock()}catch{return wait('CLOCK_UNAVAILABLE')}
 if(!safe(after)||after<now||quotaWindow(after)?.windowId!==w.windowId)return wait('CLOCK_WINDOW_CHANGED');
 const preflight=accountStoragePreflight({requested,now:after,estimate,quota,storage});
 if(preflight.status!=='ACCOUNT_PREFLIGHT_READY')return wait(preflight.reason);
 return {status:'ADVISORY_READY',reason:'RESERVATION_REQUIRED',allowed:preflight.allowed,
   estimate,windowId:w.windowId,executionAuthorized:false,researchOnly:true};
}
