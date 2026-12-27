import {resolveKRCalendar} from '../kr-calendar-v17.mjs';
import {collectionAlerts} from './collection-alerts.mjs';
// Read-only adapter for existing closeReadinessSummary rows. No DOM or API side effects.
export function dashboardCollectionBridge(input={}){
 const validCount=n=>Number.isSafeInteger(n)&&n>=0;
 const original=input?.rows;
 let rows=original;
 // KR calendar deliberately returns no expected date during the session. Only a separately verified prior-close summary may fill that gap.
 if(Array.isArray(original)&&input?.krPriorVerified===true&&input?.krCalendar&&input?.now instanceof Date&&Number.isFinite(input.now.getTime())){
 const current=resolveKRCalendar(input.now,input.krCalendar);
 const prior=input.krPrior;
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(input.now).map(x=>[x.type,x.value]));
 const beforeOpen=new Date(p.year+'-'+p.month+'-'+p.day+'T00:00:00+09:00');
 const previous=resolveKRCalendar(beforeOpen,input.krCalendar);
 if(current.reason==='장중 또는 확정 종가 대기'&&previous.confirmed&&prior?.market==='KR'&&prior.expected===previous.expected&&validCount(prior.count)&&validCount(prior.total)&&prior.count===prior.total){
 rows=original.map(r=>r?.market==='KR'&&r.phase===current.reason&&r.expected===null&&r.total===prior.total?{...r,expected:prior.expected,count:prior.count,phase:'KR_VERIFIED_SESSION_WAIT'}:r);
 }
 }
 const confirmed=input?.registryConfirmed===true&&input?.positionConfirmed===true&&input?.ambiguous===false;
 const valid=confirmed&&Array.isArray(rows)&&new Set(rows.map(r=>r?.market)).size===rows.length&&rows.every(r=>r&&['KR','US'].includes(r.market)&&validCount(r.count)&&validCount(r.total)&&r.count<=r.total&&typeof r.expected==='string'&&/^\d{8}$/.test(r.expected));
 const markets=['KR','US'].map(market=>{
 const r=valid?rows.find(x=>x.market===market):null;
 const scheduledWait=!!r&&((market==='US'&&['미국 정규장 진행 중','장 마감 후 30분 검증 대기'].includes(r.phase))||(market==='KR'&&r.phase==='KR_VERIFIED_SESSION_WAIT'&&rows!==original))&&r.count===r.total;
 return {market,total:r?.total??0,confirmed:r?.count??0,verified:!!r&&valid&&(!r.phase||r.ready===true||scheduledWait),scheduledWait};
 });
 // An absent market is not assumed empty without explicit verified inventory evidence.
 for(const m of markets)if(valid&&!rows.some(r=>r.market===m.market)&&Array.isArray(input.emptyMarketsVerified)&&input.emptyMarketsVerified.includes(m.market))m.verified=true;
 const result=collectionAlerts({markets,plan:input?.plan,historyVerified:input?.historyVerified,historyMissing:input?.historyMissing});
 for(const m of markets)if(m.scheduledWait)result.alerts.push({code:'SESSION_WAIT_'+m.market,severity:'INFO',message:(m.market==='KR'?'국내':'미국')+' 정규장 또는 장 마감 후 검증 대기 중',action:'직전 확정 자료 참고; 신규 확정 종가 확인 대기'});
 if(result.severity==='NORMAL'&&result.alerts.length)result.severity='INFO';
 return {...result,markets,mode:'RESEARCH_ONLY',productionEnabled:false,delivery:false,execute:false,orders:[],delete:[]};
}
