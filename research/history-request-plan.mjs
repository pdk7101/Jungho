// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
const venues=new Set(['KRX-ETF','KOSPI','KOSDAQ']);
export function requestPlan({plan,registry,maxRequests}={}){
 const fail=reason=>({status:'WAIT',reason,requests:[],providerCalls:0,orders:[]});
 if(plan?.status!=='PLAN_READY'||!Array.isArray(plan.tasks)||!Array.isArray(registry)||!Number.isSafeInteger(maxRequests)||maxRequests<0)return fail('INPUT');
 const map=new Map(),groups=new Map();
 for(const r of registry){if(!r||r.verified!==true||!/^[0-9A-Z]{6}$/.test(r.symbol??'')||!venues.has(r.venue)||map.has(r.symbol))return fail('REGISTRY');map.set(r.symbol,r.venue);}
 for(const t of plan.tasks){if(t?.market!=='KR'||!map.has(t.symbol)||!/^\d{8}$/.test(t.date??''))return fail('TASK');const venue=map.get(t.symbol),key=t.date+':'+venue;if(!groups.has(key))groups.set(key,{date:t.date,venue,symbols:new Set()});groups.get(key).symbols.add(t.symbol);}
 const requests=[...groups.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.venue.localeCompare(b.venue)).map(x=>({...x,symbols:[...x.symbols].sort()}));
 return {status:'REQUEST_PLAN_READY',requests:requests.slice(0,maxRequests),totalRequests:requests.length,providerCalls:0,executionAuthorized:false,researchOnly:true,orders:[]};
}
