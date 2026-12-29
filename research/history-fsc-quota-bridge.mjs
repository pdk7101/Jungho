// IEUM INVEST — Owner: 박정호; AI assistance: 이음.
// Research only. No network, credentials, storage, scheduling or execution authorization.
import {quotaPreflight} from './history-quota.mjs';
const OPS=Object.freeze({stock:'getStockPriceInfo_V3',etf:'getETFPriceInfo_V3'});
const LIMIT=10000; // owner portal display, 2026-12-29; not a current remaining count
const BINDING='DATA_GO_KR_SERVICE_KEY'; // binding name, never the value
const safe=n=>Number.isSafeInteger(n)&&n>=0;
const stamp=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s?Date.parse(s):NaN;
// Evidence fields are reviewed assertions supplied by a trusted reviewer, not authentication.
// A provider-confirmed exact counter must include every consumer of the applicable quota.
export function reviewFscQuota({kind,now,evidence}={}){
 const operation=Object.hasOwn(OPS,kind)?OPS[kind]:null;
 const out=(reason,status='WAIT',remaining=null)=>({status,reason,operation,displayedDailyLimit:operation?LIMIT:null,remainingAfterReserve:remaining,advisoryRequestCount:status==='RESEARCH_PREFLIGHT_READY'?1:0,providerCalls:0,executionAuthorized:false,storageAuthorized:false,analysisReady:false,reservationRequired:true,researchOnly:true});
 const t=stamp(now);
 if(!operation||!Number.isFinite(t))return out('INVALID_CONTEXT');
 if(!evidence||!['AUTHENTICATED_PROVIDER_USAGE','PROVIDER_CONFIRMED_USAGE'].includes(evidence.sourceKind)||
 evidence.independentlyReviewed!==true||evidence.exactCounter!==true||evidence.allConsumersIncluded!==true||
 evidence.reservationsReviewed!==true||evidence.provider!=='FSC_DATA_GO_KR'||evidence.bindingName!==BINDING||
 evidence.accountScopeReviewed!==true||evidence.freeOnly!==true||evidence.noPaidFallback!==true||
 evidence.approvalCurrent!==true||evidence.resetVerified!==true)return out('USAGE_EVIDENCE_UNVERIFIED');
 // Accept only the applicable operation or an explicitly reviewed shared pool covering both.
 if(evidence.scope==='OPERATION'){
  if(evidence.operation!==operation)return out('QUOTA_SCOPE_MISMATCH');
 }else if(evidence.scope==='SHARED_ACCOUNT'){
  if(!Array.isArray(evidence.coveredOperations)||evidence.coveredOperations.length!==2||
     !Object.values(OPS).every(op=>evidence.coveredOperations.includes(op)))return out('QUOTA_SCOPE_MISMATCH');
 }else return out('QUOTA_SCOPE_MISMATCH');
 const {limit,used,reserved,costPerRequest,observedAt,windowStartAt,resetAt}=evidence;
 if(![limit,used,reserved,costPerRequest].every(safe)||costPerRequest===0||used>limit||reserved>limit-used)return out('COUNTER_INVALID');
 const o=stamp(observedAt),s=stamp(windowStartAt),r=stamp(resetAt);
 if(![o,s,r].every(Number.isFinite)||s>o||o>t||t-o>300000||r<=t||r-s>25*3600000)return out('QUOTA_WINDOW_UNVERIFIED');
 // Never add the two operation display limits. Apply the tighter current or recorded ceiling.
 const clamped=Math.min(limit,LIMIT);
 const remaining=Math.max(0,clamped-used-reserved);
 const p=quotaPreflight({plan:{status:'REQUEST_PLAN_READY',requests:[{operation}]},
  quota:{verified:true,freeOnly:true,source:evidence.sourceKind,limit:clamped,used,reserved,costPerRequest,observedAt,resetAt},now});
 if(p.status!=='PREFLIGHT_READY'||p.requests.length!==1)return out(p.reason,'WAIT',remaining);
 // Readiness is not a reservation, a dispatch permission, or proof of evidence provenance.
 return out('ATOMIC_RESERVATION_AND_SEPARATE_APPROVAL_REQUIRED','RESEARCH_PREFLIGHT_READY',remaining);
}
