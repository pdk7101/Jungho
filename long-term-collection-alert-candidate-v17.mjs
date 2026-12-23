// Pure collection alert model: a 429 is a request restriction, not proof of billing or actual daily quota exhaustion.
const dateOK=x=>typeof x==='string'&&/^\d{8}$/.test(x);
const codeOK=x=>typeof x==='string'&&/^(?:KR:(?:KRX-ETF|KOSPI|KOSDAQ):)?[A-Z0-9.\-]{1,15}$/.test(x);
const states={KR:'국내 주식',US_DAILY:'미국 확정 일봉',US_LIVE:'미국 시세 캐시',RESEARCH:'연구 자료 수집',STORAGE:'저장 공간 사전 점검',RETENTION:'저장 공간 정리',RECOVERY_KRX:'국내 자료 복구',RECOVERY_US:'미국 자료 복구',COST:'Cloudflare 무료 이용 점검'};
const reasons={rate_limited:'요청 제한(HTTP 429) — 무료 잔여량 및 제한 해제 시각 별도 확인 필요',free_capacity_unconfirmed:'무료 이용 가능 여부 미확인',request_budget_exhausted:'허용된 연구 요청 예산 소진',data_incomplete:'최신 자료 일부 미확인',data_unavailable:'자료 조회 실패',storage_capacity_unknown:'저장 공간 및 정리 가능 자료 확인 필요',storage_write_cost_unconfirmed:'저장 작업의 무료 이용 가능 여부 미확인',cloudflare_usage_exhausted:'Cloudflare 읽기·쓰기·실행 예산 부족',cloudflare_free_unconfirmed:'Cloudflare 무료 플랜 또는 계정별 사용량 미확인',storage_protected:'보호 자료 유지 — 정리 가능한 용량 부족',storage_cleanup_available:'저장 공간 부족 — 불필요한 캐시 정리 가능',storage_forecast_unknown:'저장 용량 또는 증가 추세 확인 필요',storage_forecast_warning:'저장 공간 사전 경고 — 정리 가능 자료 점검',storage_forecast_critical:'저장 공간 부족 임박 — 사용자 확인 필요'};
export function createCollectionNotice({source,reason,expectedDate=null,lastVerifiedDate=null,affected=[],needed=null,deferred=null,storage=null,forecast=null}={}){
 if(!Object.hasOwn(states,source)||!Object.hasOwn(reasons,reason))throw Error('invalid collection notice');
 const codes=[...new Set(Array.isArray(affected)?affected.filter(codeOK):[])].sort().slice(0,100);
 return {source,label:states[source],reason,message:reasons[reason],expectedDate:dateOK(expectedDate)?expectedDate:null,lastVerifiedDate:dateOK(lastVerifiedDate)?lastVerifiedDate:null,affected:codes,needed:Number.isSafeInteger(needed)&&needed>=0?needed:null,deferred:Number.isSafeInteger(deferred)&&deferred>=0?deferred:null,...(storage&&Number.isSafeInteger(storage.requiredBytes)&&storage.requiredBytes>=0&&Number.isSafeInteger(storage.reclaimableBytes)&&storage.reclaimableBytes>=0?{storage:{requiredBytes:storage.requiredBytes,reclaimableBytes:storage.reclaimableBytes}}:{}),...(forecast&&Number.isSafeInteger(forecast.usedPercent)&&forecast.usedPercent>=0&&forecast.usedPercent<=100&&Number.isSafeInteger(forecast.freeBytes)&&forecast.freeBytes>=0&&Number.isSafeInteger(forecast.horizonDays)&&forecast.horizonDays>=1&&forecast.horizonDays<=30&&Number.isSafeInteger(forecast.measuredAt)&&forecast.measuredAt>=0?{forecast:{usedPercent:forecast.usedPercent,freeBytes:forecast.freeBytes,daysToFull:Number.isSafeInteger(forecast.daysToFull)&&forecast.daysToFull>=0?forecast.daysToFull:null,horizonDays:forecast.horizonDays,measuredAt:forecast.measuredAt}}:{}),requiresAttention:['rate_limited','free_capacity_unconfirmed','request_budget_exhausted','storage_capacity_unknown','storage_write_cost_unconfirmed','cloudflare_usage_exhausted','cloudflare_free_unconfirmed','storage_protected','storage_cleanup_available','storage_forecast_critical'].includes(reason),historicalOnly:!reason.startsWith('storage_forecast_'),automaticPaidRequest:false};
}
const is429=e=>e?.status===429||e?.code==='rate_limited'||/^(?:KRX Worker 응답 |Worker 응답 |shared_read_)429$/.test(String(e?.message??''));
const validPrice=x=>Number.isFinite(x)&&x>0;
export function observeCollection({source,payload,error,previous=null}={}){
 const records=source==='KR'?payload?.byId:payload?.bySymbol;
 const rows=Object.entries(records||{});
 const expected=source==='KR'?payload?.asOfCandidate:source==='US_DAILY'?payload?.expectedDate:null;
 const dates=rows.map(([,q])=>validPrice(q?.close)&&dateOK(q.date)?q.date:null).filter(Boolean).sort();
 // Earliest current usable dated row is conservative; with no rows, retain prior known reference date.
 const last=dates[0]??previous?.lastVerifiedDate??null;
 const explicitRate=rows.some(([,q])=>q?.error==='upstream_status_429'||q?.collectionIssue==='rate_limited')||payload?.collectionIssues?.some?.(x=>x.status===429)===true;
 const missing=rows.filter(([,q])=>source==='US_LIVE'?!validPrice(q?.usd):!validPrice(q?.close)||!dateOK(q.date)||dateOK(expected)&&q.date!==expected||source==='US_DAILY'&&q.status!=='ready').map(([id])=>id);
 const rate=is429(error)||explicitRate;
 const reason=rate?'rate_limited':error?'data_unavailable':source==='US_LIVE'?(previous&&(missing.length||!rows.length)?'data_incomplete':null):dateOK(expected)&&(!rows.length||missing.length)?'data_incomplete':previous&&!dateOK(expected)?'data_unavailable':null;
 if(!reason)return {notice:null,lastVerifiedDate:last};
 const notice=createCollectionNotice({source,reason,expectedDate:expected??previous?.expectedDate,lastVerifiedDate:last,affected:missing.length?missing:rows.filter(([,q])=>q?.error==='upstream_status_429'||q?.collectionIssue==='rate_limited').map(([id])=>id)});
 return {notice,lastVerifiedDate:last};
}
export function createCollectionAlertState(){
 const active=new Map(),acknowledged=new Set(),lastDates=new Map();
 const fingerprint=n=>[n.source,n.reason,n.expectedDate??''].join('|');
 return {
  update(source,{payload,error}={}){
   const old=active.get(source);
   const result=observeCollection({source,payload,error,previous:old??(lastDates.has(source)?{lastVerifiedDate:lastDates.get(source)}:null)});
   if(result.lastVerifiedDate)lastDates.set(source,result.lastVerifiedDate);
   if(result.notice)active.set(source,result.notice);else active.delete(source);
   if(old&&(!result.notice||fingerprint(old)!==fingerprint(result.notice)))acknowledged.delete(fingerprint(old));
   return this.snapshot();
  },
  // Explicit input from offline research planner/gate; acknowledge never authorizes requests.
  reportResearch(notice){
   const old=active.get('RESEARCH');
   if(notice===null){active.delete('RESEARCH');if(old)acknowledged.delete(fingerprint(old));return this.snapshot();}
   const next=createCollectionNotice({...notice,source:'RESEARCH'});
   if(old&&fingerprint(old)!==fingerprint(next))acknowledged.delete(fingerprint(old));
   active.set('RESEARCH',next);return this.snapshot();
  },
  // Independent forecast channel: a warning must not clear a real API restriction.
  reportStorageForecast(notice){
   const old=active.get('STORAGE');
   if(notice===null){active.delete('STORAGE');if(old)acknowledged.delete(fingerprint(old));return this.snapshot();}
   if(!String(notice?.reason).startsWith('storage_forecast_'))throw Error('invalid storage forecast notice');
   const next=createCollectionNotice({...notice,source:'STORAGE'});
   if(old&&fingerprint(old)!==fingerprint(next))acknowledged.delete(fingerprint(old));
   active.set('STORAGE',next);return this.snapshot();
  },
  // Replace only management channels, preserving unrelated live and research alerts.
  reportManagement(notices){
   const channels=['STORAGE','RETENTION','RECOVERY_KRX','RECOVERY_US','COST'];
   if(!Array.isArray(notices)||notices.some(n=>!channels.includes(n?.source))||new Set(notices.map(n=>n.source)).size!==notices.length)throw Error('invalid management notices');
   const next=new Map(notices.map(n=>[n.source,createCollectionNotice(n)]));
   for(const source of channels){const old=active.get(source),n=next.get(source);if(old&&(!n||fingerprint(old)!==fingerprint(n)))acknowledged.delete(fingerprint(old));if(n)active.set(source,n);else active.delete(source);}
   return this.snapshot();
  },
  snapshot(){const notices=[...active.values()];return {notices,popup:notices.filter(n=>n.requiresAttention&&!acknowledged.has(fingerprint(n)))};},
  acknowledge(){for(const n of active.values())if(n.requiresAttention)acknowledged.add(fingerprint(n));return this.snapshot();}
 };
}
