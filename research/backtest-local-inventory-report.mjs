// IEUM INVEST — 박정호 / AI assistance 이음. Offline, read-only.
import {inspectKRHistoryFile} from './backtest-kr-local-inventory.mjs';
import {inspectUSHistoryFile} from './backtest-us-local-inventory.mjs';
export function localInventoryReport({universe,kr,us}={}){
 const base={status:'WAIT',backtestReady:false,executionAuthorized:false,orders:[]};
 if(!Array.isArray(universe)||!universe.length||universe.length>100||universe.some(u=>!u||!['KR','US'].includes(u.market)||typeof u.symbol!=='string'||!/^[A-Z0-9][A-Z0-9.-]*$/.test(u.symbol)))return {...base,reason:'UNIVERSE'};
 const key=u=>u.market+':'+u.symbol;
 if(new Set(universe.map(key)).size!==universe.length)return {...base,reason:'DUPLICATE_UNIVERSE'};
 const reports={KR:kr?inspectKRHistoryFile(kr):null,US:us?inspectUSHistoryFile(us):null};
 const map=new Map(Object.values(reports).flatMap(r=>r?.inventory??[]).map(r=>[key(r),r]));
 const rows=universe.map(u=>map.get(key(u))??{market:u.market,symbol:u.symbol,count:0,nominalDeficit:252,exactMissing:null,reason:reports[u.market]?.reason??'FILE_MISSING'});
 return {...base,reason:'INDEPENDENT_EVIDENCE_REVIEW_REQUIRED',rows,marketStatus:Object.fromEntries(Object.entries(reports).map(([k,r])=>[k,r?.inventoryStatus??r?.reason??'FILE_MISSING'])),nominalDeficit:rows.reduce((s,r)=>s+r.nominalDeficit,0)};
}
