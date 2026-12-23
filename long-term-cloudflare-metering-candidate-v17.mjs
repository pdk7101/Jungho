// Cloudflare D1/Workers metering contract. Consume only already available measurements.
 // No dashboard or analytics request, remote SQL, writes, deletion, reservation or plan upgrade.
import {coordinateCollection} from './long-term-collection-management-candidate-v17.mjs';
import {createCollectionNotice} from './long-term-collection-alert-candidate-v17.mjs';
const FRESH=15*60*1000, REVIEW=30*86400000;
const int=n=>Number.isSafeInteger(n)&&n>=0;
const pos=n=>int(n)&&n>0;
const key=s=>typeof s==='string'&&/^[A-Za-z0-9:_-]{1,80}$/.test(s);
const fresh=(t,now,age=FRESH)=>int(t)&&int(now)&&t<=now&&now-t<=age;
const day=t=>new Date(t).toISOString().slice(0,10);
const limits=['accountStorageBytes','databaseStorageBytes','rowsReadPerDay','rowsWrittenPerDay','workerRequestsPerDay','workerCpuMsPerInvocation','d1QueriesPerInvocation'];
const usage=['rowsRead','rowsWritten','workerRequests'];
// One previously executed query's metadata, not a new query or an account-level usage total.
export function normalizeExistingD1Meta({accountScope,databaseScope,observedAt,meta,verified=false}={}){
 if(!key(accountScope)||!key(databaseScope)||!int(observedAt)||verified!==true||!int(meta?.size_after)||!int(meta?.rows_read)||!int(meta?.rows_written))return null;
 return {accountScope,databaseScope,observedAt,verified:true,source:'existing_d1_query_meta',usedBytes:meta.size_after,queryRowsRead:meta.rows_read,queryRowsWritten:meta.rows_written,accountUsageVerified:false};
}
const fail=reason=>({status:'blocked',reason,nonStorageBudgetConfirmed:false,storageFits:null,sample:null,eligible:false,automaticPaidRequest:false,actualQueries:0});
export function evaluateCloudflareBudget({scope,now,policy,account,measurement,estimate,action='collect'}={}){
 if(!key(scope?.accountScope)||!key(scope?.databaseScope)||!int(now)||now>8640000000000000||!['collect','cleanup'].includes(action))return fail('measurement_unconfirmed');
 const {accountScope,databaseScope}=scope;
 // Reviewed quota values are independent from observed usage, not assumed from public pricing.
 if(policy?.accountScope!==accountScope||policy.plan!=='workers_free'||policy.reviewed!==true||!fresh(policy.reviewedAt,now,REVIEW)||!limits.every(k=>pos(policy.limits?.[k])))return fail('free_plan_or_policy_unconfirmed');
 if(account?.accountScope!==accountScope||account.plan!=='workers_free'||account.verified!==true||account.scopeKind!=='entire_account'||account.upperBoundIncludesReserved!==true||!fresh(account.observedAt,now)||!fresh(account.usageThrough,now)||account.usageThrough>account.observedAt||account.utcDay!==day(now)||day(account.usageThrough)!==day(now)||!int(account.storageBytes)||!usage.every(k=>int(account[k])))return fail('account_usage_unconfirmed');
 if(measurement?.accountScope!==accountScope||measurement.databaseScope!==databaseScope||measurement.verified!==true||!['existing_d1_query_meta','reviewed_dashboard_measurement'].includes(measurement.source)||!fresh(measurement.observedAt,now)||!int(measurement.usedBytes)||measurement.usedBytes>account.storageBytes)return fail('database_measurement_unconfirmed');
 if(estimate?.action!==action||estimate.accountScope!==accountScope||estimate.databaseScope!==databaseScope||estimate.conservativeUpperBound!==true||!fresh(estimate.reviewedAt,now)||!usage.every(k=>int(estimate[k]))||!int(estimate.storageGrowthBytes)||!pos(estimate.workerCpuMs)||!pos(estimate.d1Queries)||!pos(estimate.rowsWritten)||action==='collect'&&!pos(estimate.storageGrowthBytes))return fail('operation_cost_unconfirmed');
 const l=policy.limits;
 const remaining={rowsRead:l.rowsReadPerDay-account.rowsRead,rowsWritten:l.rowsWrittenPerDay-account.rowsWritten,workerRequests:l.workerRequestsPerDay-account.workerRequests};
 const accountFree=l.accountStorageBytes-account.storageBytes,dbFree=l.databaseStorageBytes-measurement.usedBytes;
 // Report an effective database ceiling that honors BOTH account and per-database headroom.
 // Do not use a single DB measurement as overall free storage, nor assume deletion reclaims physical bytes.
 const headroom=Math.max(0,Math.min(accountFree,dbFree));
 const effectiveCapacity=measurement.usedBytes+headroom;
 if(!int(effectiveCapacity)||effectiveCapacity===0)return fail('database_measurement_unconfirmed');
 const sample={scope:databaseScope,at:Math.min(account.usageThrough,measurement.observedAt),verified:true,usedBytes:measurement.usedBytes,capacityBytes:effectiveCapacity};
 const exhausted=usage.filter(k=>remaining[k]<estimate[k]);
 if(estimate.workerCpuMs>l.workerCpuMsPerInvocation)exhausted.push('workerCpuMs');
 if(estimate.d1Queries>l.d1QueriesPerInvocation)exhausted.push('d1Queries');
 // A zero-growth cleanup may be planned at a full database, but cannot repair exhausted read/write quotas.
 const storageFits=estimate.storageGrowthBytes<=headroom&&((accountFree>=0&&dbFree>=0)||action==='cleanup'&&estimate.storageGrowthBytes===0);
 const nonStorageBudgetConfirmed=exhausted.length===0;
 return {status:nonStorageBudgetConfirmed&&storageFits?'eligible':'blocked',reason:!nonStorageBudgetConfirmed?'usage_budget_exhausted':!storageFits?'storage_capacity':'ok',nonStorageBudgetConfirmed,storageFits,sample,remaining,exhausted,accountFreeBytes:Math.max(0,accountFree),databaseFreeBytes:Math.max(0,dbFree),eligible:nonStorageBudgetConfirmed&&storageFits,automaticPaidRequest:false,actualQueries:0};
}
export function coordinateMeteredCollection({metering,collection,cleanupEstimate}={}){
 const collect=evaluateCloudflareBudget({...metering,action:'collect'});
 const sample=collect.sample;
 // Shared storage is bound to the reviewed account and target database. Do not accept caller-injected forecast samples here.
 const input={...collection,scope:metering?.scope?.databaseScope,now:metering?.now,samples:sample?[sample]:[],nextBatchBytes:metering?.estimate?.storageGrowthBytes??null,storageWriteCostConfirmedFree:collect.nonStorageBudgetConfirmed&&sample!==null};
 const result=coordinateCollection(input);
 let cleanupBudget=null;
 if(result.cleanup?.status==='cleanup_available'){
  cleanupBudget=evaluateCloudflareBudget({...metering,estimate:cleanupEstimate,action:'cleanup'});
  if(!cleanupBudget.eligible){
   result.cleanup={...result.cleanup,status:'cost_blocked',proposedIds:[],requiresApproval:true};
   result.status='blocked';
   result.notices=result.notices.filter(n=>n.source!=='RETENTION');
   result.notices.push(createCollectionNotice({source:'RETENTION',reason:'storage_write_cost_unconfirmed'}));
  }
 }
 if(collect.reason!=='ok'&&collect.reason!=='storage_capacity'){
  result.notices.push(createCollectionNotice({source:'COST',reason:collect.reason==='usage_budget_exhausted'?'cloudflare_usage_exhausted':'cloudflare_free_unconfirmed'}));
 }
 return {...result,metering:collect,cleanupBudget,collectionAuthorization:false,actualQueries:0};
}
