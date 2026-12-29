// IEUM INVEST — 박정호 / AI assistance 이음.
// Read-only account diagnostic. Reuses existing CF_ANALYTICS_TOKEN and CF_ANALYTICS_ACCOUNT_ID.
// No DB, no deployment, no default transport, no automatic authorization.
import {accountAnalytics} from './history-analytics-diagnostic-v2.mjs';
import {quotaWindow} from './history-d1-meter.mjs';
const safe=n=>Number.isSafeInteger(n)&&n>=0;
const query='query Usage($account: String!, $start: Time!, $end: Time!) { viewer { accounts(filter: {accountTag: $account}) { d1AnalyticsAdaptiveGroups(limit: 1, filter: {datetime_geq: $start, datetime_lt: $end}) { sum { rowsRead rowsWritten } } workersInvocationsAdaptive(limit: 1, filter: {datetime_geq: $start, datetime_lt: $end}) { sum { requests } } } } }';
export async function readAccountUsageDiagnostic({env,clock,fetcher,ownerReadApproved,planEvidence}={}){
 const wait=reason=>({status:'UNKNOWN',reason,verified:false,executionAuthorized:false});
 if(ownerReadApproved!==true||typeof fetcher!=='function'||typeof clock!=='function')return wait('READ_LOCK');
 let now;try{now=clock()}catch{return wait('CLOCK_UNAVAILABLE')}
 const w=quotaWindow(now);
 if(!w||now===w.startAt)return wait('WINDOW_INVALID');
 // A trusted external source must establish Free-plan entitlement; no screenshot or Analytics
 // estimate may be promoted to verified plan evidence by this module.
 if(planEvidence?.verified!==true||planEvidence.freeOnly!==true||planEvidence.accountWide!==true||
    planEvidence.windowId!==w.windowId||!safe(planEvidence.observedAt)||planEvidence.observedAt<w.startAt||
    planEvidence.observedAt>now||now-planEvidence.observedAt>300000)return wait('PLAN_UNVERIFIED');
 let workers=null;
 const estimate=await accountAnalytics({accountId:env?.CF_ANALYTICS_ACCOUNT_ID,token:env?.CF_ANALYTICS_TOKEN,now,
  fetcher:async(url,options)=>{
   // Same single GraphQL request, with an extra account-wide aggregate; keep existing D1 parser.
   const body=JSON.parse(options.body);
   const response=await fetcher(url,{...options,body:JSON.stringify({query,variables:body.variables})});
   return {ok:response.ok,status:response.status,json:async()=>{
    const json=await response.json();
    const accounts=json?.data?.viewer?.accounts;
    const groups=Array.isArray(accounts)&&accounts.length===1?accounts[0]?.workersInvocationsAdaptive:null;
    const requests=Array.isArray(groups)&&groups.length===1?groups[0]?.sum?.requests:null;
    if(typeof requests==='number'&&Number.isFinite(requests)&&requests>=0&&requests<=Number.MAX_SAFE_INTEGER)workers=Math.ceil(requests);
    return json;
   }};
  }});
 if(estimate.status!=='ANALYTICS_ESTIMATE')return wait(estimate.reason);
 if(workers===null)return wait('WORKER_METRIC_UNKNOWN');
 let after;try{after=clock()}catch{return wait('CLOCK_UNAVAILABLE')}
 if(!safe(after)||after<now||after-now>300000||quotaWindow(after)?.windowId!==w.windowId||
    after-planEvidence.observedAt>300000)return wait('EVIDENCE_EXPIRED');
 return {status:'ACCOUNT_ANALYTICS_ESTIMATE',estimate,workerRequests:workers,windowId:w.windowId,
   observedThrough:now,verified:false,executionAuthorized:false,accountWideQuery:true};
}
