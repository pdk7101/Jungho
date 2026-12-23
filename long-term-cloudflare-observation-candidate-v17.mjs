// Read-only Cloudflare observation contract, with injected transport only.
// No credentials, global fetch, SQL queries, plan changes, retries or execution authorization.
import {createHash} from 'node:crypto';
import {evaluateCloudflareBudget} from './long-term-cloudflare-metering-candidate-v17.mjs';
const ROOT='https://api.cloudflare.com/client/v4', FRESH=15*60000;
const int=n=>Number.isSafeInteger(n)&&n>=0;
const scopeOK=s=>typeof s==='string'&&/^[A-Za-z0-9:_-]{1,80}$/.test(s);
const accountIdOK=s=>typeof s==='string'&&/^[0-9a-f]{32}$/i.test(s);
const dbIdOK=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const timestamp=n=>int(n)&&n<=8640000000000000;
const fresh=(t,n)=>timestamp(t)&&timestamp(n)&&t<=n&&n-t<=FRESH;
const day=n=>new Date(n).toISOString().slice(0,10);
const noAction={collectionAuthorization:false,automaticPaidRequest:false,actualSqlQueries:0,actualProductionWrites:0};
const query='query V17ReadOnlyObservation($accountTag:string!,$day:Date,$start:string,$end:string){viewer{accounts(filter:{accountTag:$accountTag}){d1AnalyticsAdaptiveGroups(limit:1,filter:{date_geq:$day,date_leq:$day}){sum{rowsRead rowsWritten}} workersInvocationsAdaptive(limit:1,filter:{datetime_geq:$start,datetime_leq:$end}){sum{requests}}}}}';
const fingerprint=c=>createHash('sha256').update(JSON.stringify([c.accountId.toLowerCase(),c.accountScope,c.targets.map(t=>[t.databaseId.toLowerCase(),t.databaseScope]).sort()])).digest('hex');
function validConfig(config){
 return accountIdOK(config?.accountId)&&scopeOK(config?.accountScope)&&Array.isArray(config.targets)&&config.targets.length>0&&config.targets.length<=10&&config.targets.every(t=>dbIdOK(t?.databaseId)&&scopeOK(t?.databaseScope))&&new Set(config.targets.map(t=>t.databaseId.toLowerCase())).size===config.targets.length&&new Set(config.targets.map(t=>t.databaseScope)).size===config.targets.length;
}
export function buildCloudflareObservationRequests(config,now){
 if(!validConfig(config)||!timestamp(now))throw Error('invalid observation scope');
 const utcDay=day(now);
 return [
  {kind:'database_list',method:'GET',url:ROOT+'/accounts/'+config.accountId+'/d1/database?page=1&per_page=100'},
  {kind:'analytics',method:'POST',url:ROOT+'/graphql',body:{query,variables:{accountTag:config.accountId,day:utcDay,start:utcDay+'T00:00:00.000Z',end:new Date(now).toISOString()}}}
 ];
}
function parseInventory(body,config){
 const list=body?.result,info=body?.result_info;
 if(body?.success!==true||!Array.isArray(body.errors)||body.errors.length||!Array.isArray(list)||!info||info.page!==1||info.count!==list.length||info.total_count!==list.length||!int(info.per_page)||info.per_page<list.length||list.length>100)return null;
 if(!list.every(x=>dbIdOK(x?.uuid)&&int(x.file_size))||new Set(list.map(x=>x.uuid.toLowerCase())).size!==list.length)return null;
 const storageBytes=list.reduce((sum,x)=>sum+x.file_size,0);
 if(!int(storageBytes))return null;
 const databases=config.targets.map(t=>({databaseScope:t.databaseScope,usedBytes:list.find(x=>x.uuid.toLowerCase()===t.databaseId.toLowerCase())?.file_size??null}));
 if(databases.some(x=>x.usedBytes===null))return null;
 return {storageBytes,databaseCount:list.length,databases};
}
function parseAnalytics(body){
 if(!body||!(body.errors===null||Array.isArray(body.errors)&&body.errors.length===0))return null;
 const accounts=body.data?.viewer?.accounts;
 if(!Array.isArray(accounts)||accounts.length!==1)return null;
 const d=accounts[0]?.d1AnalyticsAdaptiveGroups,w=accounts[0]?.workersInvocationsAdaptive;
 // Empty groups are unknown, never interpreted as zero; no arbitrary group summing.
 if(!Array.isArray(d)||d.length!==1||!Array.isArray(w)||w.length!==1)return null;
 const rowsRead=d[0]?.sum?.rowsRead,rowsWritten=d[0]?.sum?.rowsWritten,workerRequests=w[0]?.sum?.requests;
 if(![rowsRead,rowsWritten,workerRequests].every(int))return null;
 return {rowsRead,rowsWritten,workerRequests,sampledOrDelayed:true};
}
const blocked=(reason,attempts=0)=>({status:'blocked',reason,attempts,observation:null,...noAction});
export async function observeCloudflareReadOnly({config,now,transport,permission,clock=()=>Date.now()}={}){
 if(!validConfig(config)||!timestamp(now)||typeof transport!=='function'||permission?.accountScope!==config.accountScope||permission.readOnlyConfirmed!==true||permission.noIncrementalCostConfirmed!==true||permission.maxRequests!==2||!fresh(permission.reviewedAt,now))return blocked('read_permission_unconfirmed');
 const requests=buildCloudflareObservationRequests(config,now);
 let attempts=0;
 try{
  attempts++;const list=await transport(requests[0]);
  if(list?.status!==200)return blocked(list?.status===429?'rate_limited':'inventory_unavailable',attempts);
  const inventory=parseInventory(list.body,config);
  if(!inventory)return blocked('inventory_incomplete',attempts);
  attempts++;const analytics=await transport(requests[1]);
  if(analytics?.status!==200)return blocked(analytics?.status===429?'rate_limited':'analytics_unavailable',attempts);
  const counts=parseAnalytics(analytics.body);
  if(!counts)return blocked('analytics_incomplete',attempts);
  const observedAt=clock();
  if(!fresh(now,observedAt)||day(now)!==day(observedAt))return blocked('observation_expired',attempts);
  return {status:'observed_not_authorized',attempts,observation:{accountScope:config.accountScope,scopeFingerprint:fingerprint(config),utcDay:day(now),observedAt,queryThrough:now,inventory,analytics:counts,accountUpperBoundVerified:false},...noAction};
 }catch{return blocked('transport_failed',attempts);}
}
export function prepareReviewedMetering({observation:o,config,now,policy,review,measurements,capacity}={}){
 if(!validConfig(config)||!timestamp(now)||o?.accountScope!==config.accountScope||o.scopeFingerprint!==fingerprint(config)||o.utcDay!==day(now)||!fresh(o.observedAt,now)||!fresh(o.queryThrough,now)||o.queryThrough>o.observedAt||!int(o.inventory?.storageBytes)||!Array.isArray(o.inventory?.databases)||!o.analytics||review?.source!=='reviewed_independent_upper_bound'||review.accountScope!==config.accountScope||review.reviewed!==true||review.coverage!=='entire_account_storage_daily_and_reserved'||!fresh(review.reviewedAt,now)||!review.account||!Array.isArray(measurements)||measurements.length!==config.targets.length||new Set(measurements.map(x=>x?.databaseScope)).size!==measurements.length)return blocked('independent_review_required');
 const account=review.account;
 if(account.usageThrough<o.queryThrough||account.observedAt<o.observedAt||account.storageBytes<o.inventory.storageBytes||!['rowsRead','rowsWritten','workerRequests'].every(k=>int(o.analytics[k])&&int(account[k])&&account[k]>=o.analytics[k]))return blocked('review_below_observed_usage');
 let sum=0;
 for(const target of config.targets){
  const scope={accountScope:config.accountScope,databaseScope:target.databaseScope};
  const measurement=measurements.find(m=>m?.databaseScope===target.databaseScope),observed=o.inventory.databases.find(d=>d.databaseScope===target.databaseScope);
  if(!observed||!int(observed.usedBytes)||!measurement||measurement.observedAt<o.queryThrough||measurement.usedBytes<observed.usedBytes)return blocked('database_review_incomplete');
  const estimate={...scope,action:'collect',reviewedAt:now,conservativeUpperBound:true,storageGrowthBytes:1,rowsRead:0,rowsWritten:1,workerRequests:0,workerCpuMs:1,d1Queries:1};
  const gate=evaluateCloudflareBudget({scope,now,account,policy,measurement,estimate});
  if(!gate.sample)return blocked('metering_unconfirmed');
  sum+=measurement.usedBytes;
 }
 if(!int(sum)||sum>account.storageBytes)return blocked('account_storage_unconfirmed');
 if(!['KRX','US_HISTORY'].every(p=>capacity?.[p]?.profile===p&&typeof capacity[p].verifiedFree==='boolean'&&typeof capacity[p].rateLimited==='boolean'&&int(capacity[p].remaining)&&fresh(capacity[p].observedAt,now)))return blocked('provider_review_incomplete');
 // Explicit reviewer attestation is still not a live billing guarantee. Return only sanitized input fields.
 const pick=(x,keys)=>Object.fromEntries(keys.map(k=>[k,x[k]]));
 const safePolicy={...pick(policy,['accountScope','plan','reviewed','reviewedAt']),limits:pick(policy.limits,['accountStorageBytes','databaseStorageBytes','rowsReadPerDay','rowsWrittenPerDay','workerRequestsPerDay','workerCpuMsPerInvocation','d1QueriesPerInvocation'])};
 const meter={policy:safePolicy,account:pick(account,['accountScope','plan','verified','scopeKind','upperBoundIncludesReserved','observedAt','usageThrough','utcDay','storageBytes','rowsRead','rowsWritten','workerRequests']),measurements:measurements.map(x=>pick(x,['accountScope','databaseScope','observedAt','verified','source','usedBytes'])),capacity:Object.fromEntries(['KRX','US_HISTORY'].map(p=>[p,pick(capacity[p],['profile','verifiedFree','rateLimited','remaining','observedAt'])]))};
 return {status:'reviewed_metering_candidate',meter,...noAction};
}
