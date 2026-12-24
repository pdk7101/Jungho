export function budgetFixture(operation,now,over={}){
 const action=operation==='KR_REPAIR_META_CLEANUP'?'cleanup':'collect';
 const scope={accountScope:'fixture-account',databaseScope:'fixture-db'};
 const provider={name:operation==='US_DAILY'?'ALPACA':'KRX',verifiedFree:true,rateLimited:false,observedAt:now,remaining:20};
 return {schema:'v17-history-operation-budget',statusLedgerCostIncluded:true,operation,reservationId:'fixture-permit-'+operation,scope,policy:{accountScope:scope.accountScope,plan:'workers_free',reviewed:true,reviewedAt:now,limits:{accountStorageBytes:1000000,databaseStorageBytes:1000000,rowsReadPerDay:100000,rowsWrittenPerDay:100000,workerRequestsPerDay:100000,workerCpuMsPerInvocation:100,d1QueriesPerInvocation:100}},account:{accountScope:scope.accountScope,plan:'workers_free',verified:true,scopeKind:'entire_account',upperBoundIncludesReserved:true,observedAt:now,usageThrough:now,utcDay:new Date(now).toISOString().slice(0,10),storageBytes:10000,rowsRead:100,rowsWritten:100,workerRequests:100},measurement:{...scope,verified:true,source:'reviewed_dashboard_measurement',observedAt:now,usedBytes:5000},estimate:{...scope,action,conservativeUpperBound:true,reviewedAt:now,storageGrowthBytes:1000,rowsRead:4100,rowsWritten:300,workerRequests:10,workerCpuMs:10,d1Queries:20},provider,...over};
}
export function budgetEnv(operation,now,over={}){
 const proof=budgetFixture(operation,now,over);
 return {V17_HISTORY_ACCOUNT_SCOPE:proof.scope.accountScope,V17_HISTORY_DATABASE_SCOPE:proof.scope.databaseScope,V17_HISTORY_BUDGETS:JSON.stringify({[operation]:proof})};
}
