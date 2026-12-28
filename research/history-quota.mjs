// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
export function quotaPreflight({plan,quota,now}={}){
 const fail=reason=>({status:'WAIT',reason,requests:[],providerCalls:0,executionAuthorized:false,orders:[]});
 if(plan?.status!=='REQUEST_PLAN_READY'||!Array.isArray(plan.requests)||quota?.verified!==true||quota.freeOnly!==true||typeof quota.source!=='string'||!quota.source.trim())return fail('QUOTA_UNVERIFIED');
 const {limit,used,reserved,costPerRequest,observedAt,resetAt}=quota;
 if(![limit,used,reserved,costPerRequest].every(Number.isSafeInteger)||limit<0||used<0||reserved<0||costPerRequest<1)return fail('QUOTA_INVALID');
 const t=Date.parse(now),o=Date.parse(observedAt),r=Date.parse(resetAt);
 if(![t,o,r].every(Number.isFinite)||o>t||t-o>300000||r<=t)return fail('QUOTA_STALE');
 const available=BigInt(limit)-BigInt(used)-BigInt(reserved);
 const capacity=available>0n?Number(available/BigInt(costPerRequest)):0;
 return {status:capacity>0?'PREFLIGHT_READY':'WAIT',reason:capacity>0?'RESEARCH_ONLY':'QUOTA_EXHAUSTED',requests:plan.requests.slice(0,capacity),capacity,providerCalls:0,executionAuthorized:false,orders:[]};
}
