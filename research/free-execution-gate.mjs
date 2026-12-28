// Owner: 박정호. AI assistant: 이음.
// Pure plan; not server authorization, data verification or quota reservation.
import {reviewFeature} from './feature-entitlement.mjs';
import {planQuota} from './free-quota-plan.mjs';
export function reviewExecution(input) {
 const deny=reason=>({allowed:false,reason,networkRequests:0});
 if(!input||typeof input!=='object') return deny('missing-input');
 if(!reviewFeature(input.feature).eligible) return deny('feature-disabled');
 if(input.rightsConfirmed!==true) return deny('rights-unconfirmed');
 if(input.kind==='local') {
  if(input.verifiedData!==true) return deny('data-unavailable');
  return {allowed:true,reason:'local-plan-only',networkRequests:0};
 }
 if(input.kind!=='network') return deny('unknown-execution-kind');
 if(!input.quota||typeof input.quota!=='object') return deny('quota-unavailable');
 const p=planQuota({...input.quota,rightsConfirmed:input.rightsConfirmed});
 if(!p.allowed) return deny(p.reason);
 return {allowed:true,reason:'reservation-required',networkRequests:p.planned,count:p.count};
}
