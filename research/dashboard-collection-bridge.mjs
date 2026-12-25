import {collectionAlerts} from './collection-alerts.mjs';
// Read-only adapter for existing closeReadinessSummary rows. No DOM or API side effects.
export function dashboardCollectionBridge(input={}){
 const validCount=n=>Number.isSafeInteger(n)&&n>=0;
 const rows=input?.rows;
 const confirmed=input?.registryConfirmed===true&&input?.positionConfirmed===true&&input?.ambiguous===false;
 const valid=confirmed&&Array.isArray(rows)&&new Set(rows.map(r=>r?.market)).size===rows.length&&rows.every(r=>r&&['KR','US'].includes(r.market)&&validCount(r.count)&&validCount(r.total)&&r.count<=r.total&&typeof r.expected==='string'&&/^\d{8}$/.test(r.expected));
 const markets=['KR','US'].map(market=>{
 const r=valid?rows.find(x=>x.market===market):null;
 const scheduledWait=!!r&&market==='US'&&['미국 정규장 진행 중','장 마감 후 30분 검증 대기'].includes(r.phase)&&r.count===r.total;
 return {market,total:r?.total??0,confirmed:r?.count??0,verified:!!r&&valid&&(!r.phase||r.ready===true||scheduledWait),scheduledWait};
 });
 // An absent market is not assumed empty without explicit verified inventory evidence.
 for(const m of markets)if(valid&&!rows.some(r=>r.market===m.market)&&Array.isArray(input.emptyMarketsVerified)&&input.emptyMarketsVerified.includes(m.market))m.verified=true;
 const result=collectionAlerts({markets,plan:input?.plan,historyVerified:input?.historyVerified,historyMissing:input?.historyMissing});
 for(const m of markets)if(m.scheduledWait)result.alerts.push({code:'SESSION_WAIT_'+m.market,severity:'INFO',message:'미국 정규장 또는 장 마감 후 검증 대기 중',action:'직전 확정 자료 참고; 신규 확정 종가 확인 대기'});
 if(result.severity==='NORMAL'&&result.alerts.length)result.severity='INFO';
 return {...result,markets,mode:'RESEARCH_ONLY',productionEnabled:false,delivery:false,execute:false,orders:[],delete:[]};
}
