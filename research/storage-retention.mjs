// Review-only storage planner. Never deletes data or authorizes paid usage.
export function storageRetention(input={}){
 const wait=reason=>({status:'WAIT',reason,allowStaging:false,candidates:[],delete:[],orders:[]});
 if(!input)return wait('INPUT');
 const {quota,now,projectedBytes,inventory}=input;
 if(!quota||quota.verified!==true||quota.freeOnly!==true||!Number.isSafeInteger(now)||!Number.isSafeInteger(quota.measuredAt)||quota.measuredAt>now||now-quota.measuredAt>300000)return wait('QUOTA_UNVERIFIED');
 if([quota.limitBytes,quota.usedBytes,quota.reserveBytes,projectedBytes].some(n=>!Number.isSafeInteger(n)||n<0)||quota.limitBytes===0||quota.reserveBytes>=quota.limitBytes)return wait('QUOTA_INVALID');
 const ceiling=quota.limitBytes-quota.reserveBytes;
 const remaining=Math.max(0,ceiling-quota.usedBytes);
 const safe=projectedBytes<=remaining&&quota.usedBytes<ceiling;
 const ratio=quota.usedBytes/quota.limitBytes;
 const status=!safe?'BLOCK':ratio>=0.9?'CRITICAL':ratio>=0.8?'WARNING':'NORMAL';
 if(!Array.isArray(inventory))return wait('INVENTORY');
 const seen=new Set(),candidates=[];
 for(const x of inventory){
 if(!x||typeof x.id!=='string'||!x.id||seen.has(x.id)||!Number.isSafeInteger(x.bytes)||x.bytes<=0||!Number.isSafeInteger(x.createdAt)||x.createdAt<0||x.createdAt>now)return wait('INVENTORY');
 seen.add(x.id);
 if(['TEMP_TEST','SUPERSEDED_ADJUSTMENT'].includes(x.kind)&&x.verified===true&&x.active===false&&x.referenced===false&&x.retentionRequired===false&&x.backupVerified===true)candidates.push({id:x.id,kind:x.kind,bytes:x.bytes,createdAt:x.createdAt});
 }
 candidates.sort((a,b)=>(a.kind==='TEMP_TEST'?0:1)-(b.kind==='TEMP_TEST'?0:1)||a.createdAt-b.createdAt||a.id.localeCompare(b.id));
 return {status,reason:'REVIEW_ONLY',allowStaging:safe,remainingBytes:remaining,usageRatio:ratio,shortfallBytes:Math.max(0,projectedBytes-remaining),candidates:status==='NORMAL'?[]:candidates,delete:[],orders:[]};
}
