// IEUM INVEST — Owner: 박정호; AI assistance: 이음.
// Offline research-only gate. No network client, secrets, persistence or execution authorization.
import {reviewProviderRight} from './provider-rights-registry.mjs';
import {quotaPreflight} from './history-quota.mjs';
export const KRX_CONNECTOR_PROVIDER='KRX_CHATGPT_CONNECTOR';
export function reviewConnectorHistory({kind,now,records,transport,cost,coverage,quota}={}){
 const out=(reason,status='WAIT')=>({status,reason,provider:KRX_CONNECTOR_PROVIDER,providerCalls:0,executionAuthorized:false,storageAuthorized:false,analysisReady:false,researchOnly:true});
 if(!['stock','etf'].includes(kind)||!(now instanceof Date)||!Number.isFinite(+now))return out('INVALID_CONTEXT');
 const evidence=e=>e?.verified===true&&e.provider===KRX_CONNECTOR_PROVIDER&&typeof e.evidenceRef==='string'&&!!e.evidenceRef.trim()&&Number.isFinite(Date.parse(e.validUntil))&&Date.parse(e.validUntil)>+now&&Number.isFinite(Date.parse(e.validFrom))&&Date.parse(e.validFrom)<=+now;
 // Interactive ChatGPT availability does not establish independent runtime credentials or permission.
 if(!evidence(transport)||transport.mode!=='independent-runtime'||transport.serviceAuthorized!==true)return out('EXTERNAL_TRANSPORT_UNVERIFIED');
 if(!evidence(cost)||cost.zeroIncrementalCost!==true||cost.paidApiRequired!==false||cost.billingEnabled!==false)return out('FREE_COST_UNVERIFIED');
 for(const scope of ['personal-analysis','automated-collection','storage','derived-data']){
  if(!reviewProviderRight(records,KRX_CONNECTOR_PROVIDER,scope,now).allowed)return out('RIGHT_UNVERIFIED:'+scope);
 }
 // A daily market-wide ETF snapshot is not evidence of single-ETF historical support.
 if(!evidence(coverage)||coverage.kind!==kind||coverage.interval!=='day'||coverage.exactDates!==true||coverage.longHistorySupported!==true)return out('HISTORY_SUPPORT_UNVERIFIED');
 // Legacy KRX/FSC quota, generic D1 budget or another connector cannot be used here.
 if(quota?.provider!==KRX_CONNECTOR_PROVIDER||quota?.transport!==transport.mode)return out('QUOTA_SOURCE_MISMATCH');
 const p=quotaPreflight({plan:{status:'REQUEST_PLAN_READY',requests:[{kind}]},quota,now:now.toISOString()});
 if(p.status!=='PREFLIGHT_READY'||p.requests.length!==1)return out(p.reason);
 return out('RESERVATION_AND_RELEASE_APPROVAL_REQUIRED','RESEARCH_PREFLIGHT_READY');
}
