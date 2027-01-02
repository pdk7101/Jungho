// IEUM INVEST — 박정호 / AI 보조 이음.
// Read-only provider adapter candidate; explicitly injected mock transport, no live deployment.
// Existing account analytics shape + Workers requests + D1 metadata inventory. Estimation, not billing guarantee.
const API='https://api.cloudflare.com/client/v4',DAY=86400000,TTL=120000,FAIL_HOLD=60000;
const QUERY='query JournalUsage($account: String!, $start: Time!, $end: Time!) { viewer { accounts(filter: {accountTag: $account}) { d1AnalyticsAdaptiveGroups(limit: 1, filter: {datetime_geq: $start, datetime_lt: $end}) { sum { rowsRead rowsWritten } } workersInvocationsAdaptive(limit: 1, filter: {datetime_geq: $start, datetime_lt: $end}) { sum { requests } } } } }';
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const count=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER?Math.ceil(n):null;
const validTime=n=>integer(n)&&n<8640000000000000-DAY;
const utcDay=n=>Math.floor(n/DAY)*DAY;
const secret=s=>typeof s==='string'&&s.length>=20&&s.length<=4096&&!/\s/.test(s);
export function createSyntheticFreeUsageSource({accountId,analyticsToken,metadataToken=analyticsToken,freePlanConfirmed=false,syntheticOnly=false,sandboxAuthorized=false,fetchImpl,clock=Date.now}={}){
 if(syntheticOnly!==true||sandboxAuthorized!==true)throw Error('FREE_USAGE_RESEARCH_CONFIGURATION');
 return createUsageSource({accountId,analyticsToken,metadataToken,freePlanConfirmed,fetchImpl,clock});
}
// Only fixed Cloudflare API host and server-side secrets, never client-supplied URLs.
export function createProductionFreeUsageSource(env,{fetchImpl=globalThis.fetch,clock=Date.now}={}){
 if(env?.IEUM_NOTE_PRODUCTION_ENABLED!=='true'||env.IEUM_NOTE_FREE_PLAN_CONFIRMED!=='true')throw Error('FREE_USAGE_CONFIGURATION');
 return createUsageSource({accountId:env.CF_ANALYTICS_ACCOUNT_ID,analyticsToken:env.CF_ANALYTICS_TOKEN,metadataToken:env.CF_ANALYTICS_TOKEN,freePlanConfirmed:true,fetchImpl,clock});
}
function createUsageSource({accountId,analyticsToken,metadataToken,freePlanConfirmed,fetchImpl,clock}){
 if(freePlanConfirmed!==true||typeof fetchImpl!=='function'||typeof clock!=='function'||!(/^[a-f0-9]{32}$/i.test(accountId??''))||!secret(analyticsToken)||!secret(metadataToken))throw Error('FREE_USAGE_RESEARCH_CONFIGURATION');
 let cached=null,pending=null,failedUntil=0,failedDay=-1,lastFailure=null;
 async function json(url,token,options,kind){
  let r,signal;
  try{signal=AbortSignal.timeout(5000);r=await fetchImpl(url,{...options,headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.headers??{})},redirect:'manual',signal})}
  catch(e){throw Error(kind+(signal?.aborted||e?.name==='TimeoutError'?'_TIMEOUT':'_NETWORK_ERROR'))}
  if(r.redirected||[301,302,303,307,308].includes(r.status))throw Error(kind+'_REDIRECT');
  if(!r.ok){const n=r.status;throw Error(kind+(n===401||n===403?'_AUTH_FAILED':n===429?'_RATE_LIMITED':n===400?'_BAD_REQUEST':n>=500&&n<=599?'_SERVER_ERROR':'_HTTP_ERROR'))}
  try{return await r.json()}catch{throw Error(kind+(signal?.aborted?'_TIMEOUT':'_INVALID_JSON'))}
 }
 async function refresh(start){
  const day=utcDay(start);
  try{
   if(start===day)throw Error('EMPTY_WINDOW');
   const [g,d]=await Promise.all([
    json(API+'/graphql',analyticsToken,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:QUERY,variables:{account:accountId,start:new Date(day).toISOString(),end:new Date(start).toISOString()}})},'ANALYTICS'),
    json(API+'/accounts/'+accountId+'/d1/database?page=1&per_page=10&fields=uuid,file_size',metadataToken,{method:'GET'},'D1_METADATA')
   ]);
   const accounts=g?.data?.viewer?.accounts;
   if(g?.errors?.length)throw Error('ANALYTICS_GRAPHQL_ERROR');
   if(!Array.isArray(accounts)||accounts.length!==1)throw Error('ACCOUNT');
   const a=accounts[0],one=(groups,key)=>Array.isArray(groups)&&groups.length===1?count(groups[0]?.sum?.[key]):null;
   const reads=one(a.d1AnalyticsAdaptiveGroups,'rowsRead'),writes=one(a.d1AnalyticsAdaptiveGroups,'rowsWritten'),requests=one(a.workersInvocationsAdaptive,'requests');
   if([reads,writes,requests].some(v=>v===null))throw Error('METRIC');
   const rows=d?.result,info=d?.result_info;
   if(d?.success!==true||d?.errors?.length||!Array.isArray(rows)||rows.length>10||info?.page!==1||info.count!==rows.length||info.total_count!==rows.length||new Set(rows.map(r=>r?.uuid)).size!==rows.length||rows.some(r=>typeof r?.uuid!=='string'||!r.uuid||!integer(r.file_size)))throw Error('INCOMPLETE_STORAGE_INVENTORY');
   const storage=rows.reduce((n,r)=>n+r.file_size,0),end=clock();
   if(!integer(storage)||!validTime(end)||end<start||end-start>10000||utcDay(end)!==day)throw Error('STALE_COLLECTION');
   const daily=(used,limit)=>Object.freeze({used,limit,observedAt:start,windowStart:day,windowEnd:day+DAY});
   const snapshot=Object.freeze({scope:'account',freeOnly:true,observedAt:start,estimate:true,workerRequests:daily(requests,100000),rowsRead:daily(reads,5000000),rowsWritten:daily(writes,100000),storageBytes:Object.freeze({used:storage,limit:5000000000,observedAt:start})});
   cached=snapshot;failedUntil=0;lastFailure=null;return snapshot;
  }catch(error){const allowed=['EMPTY_WINDOW','ANALYTICS_GRAPHQL_ERROR',...['ANALYTICS','D1_METADATA'].flatMap(k=>['TIMEOUT','NETWORK_ERROR','REDIRECT','AUTH_FAILED','RATE_LIMITED','BAD_REQUEST','SERVER_ERROR','HTTP_ERROR','INVALID_JSON'].map(v=>k+'_'+v)),'ACCOUNT','METRIC','INCOMPLETE_STORAGE_INVENTORY','STALE_COLLECTION'];lastFailure=allowed.includes(error?.message)?error.message:'UNKNOWN';cached=null;failedDay=day;failedUntil=start+FAIL_HOLD;return null}
 }
 return Object.freeze({getFailureCode:()=>lastFailure,async readSnapshot(){
  const now=clock();if(!validTime(now))return null;
  const day=utcDay(now);
  if(cached&&utcDay(cached.observedAt)===day&&now>=cached.observedAt&&now-cached.observedAt<TTL)return cached;
  if(failedDay===day&&now<failedUntil)return null;
  if(pending){const s=await pending;const current=clock();return s&&validTime(current)&&utcDay(current)===utcDay(s.observedAt)&&current>=s.observedAt&&current-s.observedAt<TTL?s:null}
  pending=refresh(now);
  try{return await pending}finally{pending=null}
 }});
}
