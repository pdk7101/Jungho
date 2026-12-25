// Pure research planner: no API calls, deletion, payment or order execution.
export function historyBudget(input={}){
 const stop=reason=>({status:'WAIT',reason,plan:[],requests:0,orders:[],delete:[]});
 if(!input||typeof input!=='object')return stop('INPUT');
 const {quota,inventory,now}=input;
 if(!quota||quota.verified!==true||quota.freeOnly!==true||!Number.isSafeInteger(now)||!Number.isSafeInteger(quota.resetAt)||quota.resetAt<=now)return stop('QUOTA_UNVERIFIED');
 if(quota.rateLimited===true)return stop('RATE_LIMIT');
 if(quota.rateLimited!==false||quota.storageSafe!==true)return stop('STORAGE_OR_LIMIT_UNVERIFIED');
 const numbers=[quota.remaining,quota.reserve,quota.maxBatch];
 if(numbers.some(n=>!Number.isSafeInteger(n)||n<0)||quota.maxBatch===0)return stop('QUOTA_INVALID');
 const available=Math.min(quota.maxBatch,Math.max(0,quota.remaining-quota.reserve));
 if(!available)return stop('QUOTA_RESERVED');
 if(!Array.isArray(inventory))return stop('INPUT');
 const seen=new Set(),plan=[];
 for(const item of inventory){
  if(!item||!['KR','US'].includes(item.market)||typeof item.symbol!=='string'||!/^[A-Z0-9.\-]{1,15}$/.test(item.symbol)||item.calendarVerified!==true||!Array.isArray(item.missing)||item.missing.some(d=>typeof d!=='string'||!/^\d{8}$/.test(d)))return stop('INVENTORY_UNVERIFIED');
  for(const date of [...item.missing].sort().reverse()){
   const key=item.market+':'+item.symbol+':'+date;
   if(seen.has(key))continue;seen.add(key);
   if(plan.length<available)plan.push({market:item.market,symbol:item.symbol,date});
  }
 }
 return {status:plan.length?'REVIEW':'NO_MISSING',reason:'PLAN_ONLY',plan,requests:plan.length,orders:[],delete:[]};
}
