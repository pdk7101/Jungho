// Offline checklist for operator-provided dashboard evidence. Never a billing guarantee.
// No API, network, SQL, credentials, execution authorization, or user UI changes.
import {prepareReviewedMetering} from './long-term-cloudflare-observation-candidate-v17.mjs';
const keys=['rowsRead','rowsWritten','workerRequests','storageBytes'];
const int=n=>Number.isSafeInteger(n)&&n>=0;
const time=n=>int(n)&&n<=8640000000000000;
const day=n=>new Date(n).toISOString().slice(0,10);
const fresh=(t,n)=>time(t)&&time(n)&&t<=n&&n-t<=15*60000;
const within=(t,n,age)=>time(t)&&time(n)&&t<=n&&n-t<=age;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9:_-]{1,80}$/.test(x);
const base={collectionAuthorization:false,automaticPaidRequest:false,actualNetworkRequests:0,actualProductionWrites:0};
export function reviewDashboardEvidence({now,accountScope,targetScopes,evidence={},meterInput}={}){
 const items=[];
 const check=(key,ok,action)=>items.push({key,status:ok?'recorded':'missing_or_invalid',action:ok?null:action});
 if(!time(now)||!id(accountScope)||!Array.isArray(targetScopes)||!targetScopes.length||targetScopes.length>10||!targetScopes.every(id)||new Set(targetScopes).size!==targetScopes.length)
  return {status:'invalid_scope',items,...base};
 const same=e=>e?.accountScope===accountScope&&e.reviewed===true;
 const plan=evidence?.plan;
 check('free_plan',same(plan)&&plan.source==='workers_plan_dashboard'&&plan.plan==='workers_free'&&within(plan.observedAt,now,15*60000),'Workers 요금제: 계정 무료 플랜 확인');
 const usage=evidence?.usage;
 check('daily_usage',same(usage)&&usage.source==='account_usage_dashboard'&&usage.scopeKind==='entire_account'&&usage.utcDay===day(now)&&fresh(usage.observedAt,now)&&fresh(usage.usageThrough,now)&&usage.usageThrough<=usage.observedAt&&day(usage.usageThrough)===day(now)&&keys.slice(0,3).every(k=>int(usage[k])),'계정 전체 UTC 당일 D1 읽기/쓰기 행 및 Workers 누적 요청 수 확인');
 const inv=evidence?.inventory;
 const dbs=inv?.databases;
 const validInventory=same(inv)&&inv.source==='d1_inventory_dashboard'&&inv.complete===true&&fresh(inv.observedAt,now)&&Array.isArray(dbs)&&dbs.length>0&&dbs.length<=10&&dbs.every(d=>id(d?.databaseScope)&&int(d.usedBytes))&&new Set(dbs.map(d=>d.databaseScope)).size===dbs.length&&int(inv.storageBytes)&&dbs.reduce((s,d)=>s+d.usedBytes,0)===inv.storageBytes&&targetScopes.every(s=>dbs.some(d=>d.databaseScope===s));
 check('d1_inventory',validInventory,'D1 전체 DB 목록과 각각의 저장량(바이트), 계정 합계 확인');
 if(items.some(i=>i.status!=='recorded'))return {status:'dashboard_evidence_incomplete',items,...base};
 // Dashboard figures are observations, not independent upper bounds or production authorization.
 if(!meterInput)return {status:'independent_review_pending',items,...base};
 const cfg=meterInput.config,review=meterInput.review,obs=meterInput.observation;
 if(cfg?.accountScope!==accountScope||!Array.isArray(cfg.targets)||cfg.targets.length!==targetScopes.length||!targetScopes.every(s=>cfg.targets.some(t=>t?.databaseScope===s)))
  return {status:'meter_scope_mismatch',items,...base};
 if(meterInput.now!==now||!review?.account||!keys.every(k=>int(review.account[k])&&review.account[k]>=(k==='storageBytes'?inv.storageBytes:usage[k]))||review.account.usageThrough<usage.usageThrough||review.account.observedAt<inv.observedAt||!Array.isArray(meterInput.measurements)||!targetScopes.every(s=>meterInput.measurements.some(m=>m?.databaseScope===s&&int(m.usedBytes)&&m.usedBytes>=dbs.find(d=>d.databaseScope===s).usedBytes&&m.observedAt>=inv.observedAt)))
  return {status:'dashboard_review_mismatch',items,...base};
 let result;
 try{result=prepareReviewedMetering({...meterInput,now,observation:obs});}catch{return {status:'independent_review_invalid',items,...base};}
 return {status:result.status==='reviewed_metering_candidate'?'reviewed_rehearsal_ready':'independent_review_pending',items,reason:result.status==='reviewed_metering_candidate'?null:result.reason,...base};
}
