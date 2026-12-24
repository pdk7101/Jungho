// Owner-operated measurement bridge. No Cloudflare mutation, deployment or production SQL.
// Observations can be delayed/sampled; they do not authorize collection.
import {buildCloudflareObservationRequests,observeCloudflareReadOnly,prepareReviewedMetering} from './long-term-cloudflare-observation-candidate-v17.mjs';
import {historyBudgetDecision} from './long-term-history-budget-runtime-candidate-v17.mjs';
const blocked=reason=>({status:'blocked',reason,collectionAuthorization:false,automaticPaidRequest:false});
export async function observeWithReadOnlyToken({config,now,permission,token,fetchImpl=fetch,clock=Date.now}={}){
 if(typeof token!=='string'||token.length<20||token.length>4096||/\s/.test(token)||typeof fetchImpl!=='function')return blocked('read_token_unconfirmed');
 let expected;try{expected=buildCloudflareObservationRequests(config,now);}catch{return blocked('scope_unconfirmed');}
 let next=0;
 const transport=async request=>{
  if(next>=expected.length||JSON.stringify(request)!==JSON.stringify(expected[next++]))throw Error('unapproved request');
  const response=await fetchImpl(request.url,{method:request.method,headers:{Authorization:'Bearer '+token,Accept:'application/json',...(request.body?{'Content-Type':'application/json'}:{})},...(request.body?{body:JSON.stringify(request.body)}:{}),redirect:'error',signal:AbortSignal.timeout(12000)});
  if(response.status!==200)return {status:response.status};
  if(!response.body)throw Error('empty response');
  const reader=response.body.getReader(),decoder=new TextDecoder();let text='',size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1048576)throw Error('response bound');text+=decoder.decode(value,{stream:true});}return {status:200,body:JSON.parse(text+decoder.decode())};}
  finally{await reader.cancel().catch(()=>{});}
 };
 return observeCloudflareReadOnly({config,now,permission,transport,clock});
}
// Prepare one private operation attestation after the independently reviewed account
// upper bound, not from dashboard/GraphQL observations alone. Never deploy it.
export function prepareHistoryOperationBudget({meterInput,grant,now}={}){
 let result;try{result=prepareReviewedMetering({...meterInput,now});}catch{return blocked('independent_review_required');}
 if(result.status!=='reviewed_metering_candidate')return blocked(result.reason||'independent_review_required');
 const meter=result.meter,scope=grant?.scope,operation=grant?.operation;
 if(!grant||grant.reviewed!==true||grant.statusLedgerCostIncluded!==true||!Number.isSafeInteger(grant.reviewedAt)||grant.reviewedAt>now||now-grant.reviewedAt>15*60000||scope?.accountScope!==meter.account.accountScope||!['KR_BACKFILL','KR_REGISTERED_WRITE','US_DAILY','KR_REPAIR_META_CLEANUP'].includes(operation))return blocked('operation_review_required');
 const measurement=meter.measurements.find(m=>m.databaseScope===scope.databaseScope);
 if(!measurement)return blocked('database_review_incomplete');
 const profile=operation==='KR_BACKFILL'?'KRX':operation==='US_DAILY'?'US_HISTORY':null;
 const capacity=profile?meter.capacity[profile]:null;
 const p=grant.provider,providerName=profile==='KRX'?'KRX':'ALPACA';
 if(capacity&&(p?.name!==providerName||p.reviewed!==true||p.verifiedFree!==true||p.rateLimited!==false||capacity.verifiedFree!==true||capacity.rateLimited!==false||!Number.isSafeInteger(p.remaining)||p.remaining<0||p.remaining>capacity.remaining||!Number.isSafeInteger(p.observedAt)||p.observedAt<capacity.observedAt||p.observedAt>now||now-p.observedAt>15*60000))return blocked('provider_review_incomplete');
 const pick=(x,keys)=>Object.fromEntries(keys.map(k=>[k,x?.[k]]));
 const proof={schema:'v17-history-operation-budget',statusLedgerCostIncluded:true,operation,reservationId:grant.reservationId,scope:{accountScope:scope.accountScope,databaseScope:scope.databaseScope},policy:meter.policy,account:meter.account,measurement,estimate:pick(grant.estimate,['accountScope','databaseScope','action','reviewedAt','conservativeUpperBound','storageGrowthBytes','rowsRead','rowsWritten','workerRequests','workerCpuMs','d1Queries']),...(capacity?{provider:pick(p,['name','verifiedFree','rateLimited','remaining','observedAt'])}:{})};
 const privateSettings={V17_HISTORY_ACCOUNT_SCOPE:scope.accountScope,V17_HISTORY_DATABASE_SCOPE:scope.databaseScope,V17_HISTORY_BUDGETS:JSON.stringify({[operation]:proof})};
 const decision=historyBudgetDecision(privateSettings,operation,now);
 if(!decision.eligible)return blocked(decision.reason);
 return {status:'reviewed_private_settings_candidate',privateSettings,collectionAuthorization:false,automaticPaidRequest:false};
}
