export function storageBudget({requested,now,quota}={}){
 const safe=x=>Number.isSafeInteger(x)&&x>=0;
 const wait={status:'WAIT',allowed:0,executionAuthorized:false};
 if(!safe(requested)||!safe(now)||quota?.verified!==true||quota.freeOnly!==true||typeof quota.source!=='string'||!quota.source.trim()||!safe(quota.observedAt)||quota.observedAt>now||now-quota.observedAt>300000||!safe(quota.resetAt)||quota.resetAt<=now)return wait;
 let allowed=Math.min(requested,100);
 for(const name of ['reads','writes','workerRequests']){
  const q=quota[name];
  if(!q||![q.limit,q.used,q.reserved,q.costPerRow].every(safe)||q.costPerRow===0||q.used>q.limit||q.reserved>q.limit-q.used)return wait;
  allowed=Math.min(allowed,Math.floor((q.limit-q.used-q.reserved)/q.costPerRow));
 }
 return {status:allowed?'BUDGET_READY':'WAIT',allowed,executionAuthorized:false,reservationRequired:true};
}
