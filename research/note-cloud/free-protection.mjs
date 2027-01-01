// IEUM INVEST — 박정호 / AI 보조 이음.
// Approved free-plan mitigation: no reservation, provider call, new table or billing authorization.
const CAPS=Object.freeze({workerRequests:100000,rowsRead:5000000,rowsWritten:100000,storageBytes:5000000000});
const safe=n=>Number.isSafeInteger(n)&&n>=0;
const DAY=86400000,MAX_AGE=300000;
const messages=Object.freeze({
 normal:'무료 사용량 정상',
 warning:'무료 사용량이 70% 이상입니다. 불필요한 일지 사용을 줄여 주세요.',
 readOnly:'무료 사용량이 85% 이상입니다. 시세 수집을 우선하기 위해 일지 목록과 상세 조회만 허용합니다.',
 stopped:'무료 사용량이 95% 이상입니다. 클라우드 일지를 잠시 중지합니다. 저장된 기록은 유지됩니다.',
 unknown:'무료 사용량을 확인할 수 없어 클라우드 일지를 잠시 중지합니다. 저장된 기록은 유지됩니다.'
});
const decision=(level,allowed,percent)=>Object.freeze({allowed,level,percent,message:messages[level]});
export function assessJournalFreeUsage(snapshot,request,now=Date.now()){
 // Only an account-wide trusted server snapshot is eligible. Never accept client supplied usage.
 if(!safe(now)||snapshot?.scope!=='account'||snapshot.freeOnly!==true||!safe(snapshot.observedAt)||snapshot.observedAt>now||now-snapshot.observedAt>MAX_AGE)return decision('unknown',false,null);
 const day=Math.floor(now/DAY)*DAY;
 let percent=0;
 for(const [key,cap] of Object.entries(CAPS)){
  const q=snapshot[key];
  if(!q||!safe(q.used)||!safe(q.limit)||q.limit<1||q.limit>cap||!safe(q.observedAt)||q.observedAt>now||now-q.observedAt>MAX_AGE||q.observedAt>snapshot.observedAt)return decision('unknown',false,null);
  if(key!=='storageBytes'&&(q.windowStart!==day||q.windowEnd!==day+DAY||q.observedAt<day))return decision('unknown',false,null);
  percent=Math.max(percent,Math.floor(Math.min(q.used,q.limit)*100/q.limit));
 }
 if(percent>=95)return decision('stopped',false,percent);
 const action=request?.action;
 if(percent>=85)return decision('readOnly',(action==='detail'||action==='list'&&(request.args?.query===undefined||typeof request.args.query==='string'&&!request.args.query.trim())),percent);
 return decision(percent>=70?'warning':'normal',true,percent);
}
// An injected trusted cache reader (not an API call per action); unavailable or invalid means hold.
// Not a hard reservation: delayed provider counters and concurrent traffic may exceed the warning margin.
export function createJournalFreeProtection({readSnapshot,clock=Date.now}={}){
 if(typeof readSnapshot!=='function'||typeof clock!=='function')throw Error('FREE_USAGE_SOURCE_REQUIRED');
 return async request=>{
  try{return assessJournalFreeUsage(await readSnapshot(),request,clock())}
  catch{return decision('unknown',false,null)}
 };
}
