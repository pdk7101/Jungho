// Owner: 박정호. AI assistant: 이음.
// Evidence records must be independently reviewed; no provider is preapproved.
const scopes=new Set(['personal-analysis','automated-collection','storage','derived-data','redistribution','commercial-use']);
export function reviewProviderRight(records,provider,scope,now){
 const deny=reason=>({allowed:false,reason});
 if(!Array.isArray(records)||typeof provider!=='string'||!provider.trim()||!scopes.has(scope)||!(now instanceof Date)||!Number.isFinite(+now))return deny('invalid-context');
 const matches=records.filter(r=>r?.provider===provider&&r.scope===scope);
 if(matches.length!==1)return deny('missing-or-ambiguous-evidence');
 const r=matches[0];
 if(r.allowed!==true||r.reviewed!==true||typeof r.evidenceRef!=='string'||!r.evidenceRef.trim())return deny('unconfirmed-right');
 const start=Date.parse(r.validFrom),end=Date.parse(r.validUntil);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start>end||+now<start||+now>=end)return deny('review-expired-or-not-effective');
 return {allowed:true,reason:'reviewed-evidence-present',evidenceRef:r.evidenceRef};
}
