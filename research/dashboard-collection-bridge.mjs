import {collectionAlerts} from './collection-alerts.mjs';
// Read-only adapter for existing closeReadinessSummary rows. No DOM or API side effects.
export function dashboardCollectionBridge(input={}){
 const validCount=n=>Number.isSafeInteger(n)&&n>=0;
 const rows=input?.rows;
 const confirmed=input?.registryConfirmed===true&&input?.positionConfirmed===true&&input?.ambiguous===false;
 const valid=confirmed&&Array.isArray(rows)&&new Set(rows.map(r=>r?.market)).size===rows.length&&rows.every(r=>r&&['KR','US'].includes(r.market)&&validCount(r.count)&&validCount(r.total)&&r.count<=r.total&&typeof r.expected==='string'&&/^\d{8}$/.test(r.expected));
 const markets=['KR','US'].map(market=>{
 const r=valid?rows.find(x=>x.market===market):null;
 return {market,total:r?.total??0,confirmed:r?.count??0,verified:!!r&&valid&&(!r.phase||r.ready===true)};
 });
 // An absent market is not assumed empty without explicit verified inventory evidence.
 for(const m of markets)if(valid&&!rows.some(r=>r.market===m.market)&&input.emptyMarketsVerified?.includes(m.market))m.verified=true;
 const result=collectionAlerts({markets,plan:input?.plan,historyVerified:input?.historyVerified,historyMissing:input?.historyMissing});
 return {...result,markets,mode:'RESEARCH_ONLY',productionEnabled:false,delivery:false,execute:false,orders:[],delete:[]};
}
