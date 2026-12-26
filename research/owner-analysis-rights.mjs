// Owner: 박정호. AI assistant: 이음.
import {reviewProviderRight} from './provider-rights-registry.mjs';
import {reviewPreviewRights} from './preview-data-rights-gate.mjs';
export function reviewOwnerAnalysisRights({scope,providers,records,now}={}){
 if(scope!=='owner-private'||!Array.isArray(providers)||!providers.length||new Set(providers).size!==providers.length)return {allowed:false,reason:'sources-unconfirmed'};
 const sources=[];
 for(const provider of providers){
  const right=reviewProviderRight(records,provider,'personal-analysis',now);
  if(!right.allowed)return {allowed:false,reason:right.reason};
  sources.push({provider,evidenceRef:right.evidenceRef,personalAnalysisAllowed:true,current:true});
 }
 return reviewPreviewRights({scope,sources});
}
