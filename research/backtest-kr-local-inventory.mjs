// IEUM INVEST — 박정호 / AI assistance 이음. Offline inventory, never an execution approval.
import {verifyHistoryBytes} from './history-integrity.mjs';
export function inspectKRHistoryFile({bytes,sha256,source}={}){
 const wait=reason=>({status:'WAIT',reason,backtestReady:false,executionAuthorized:false,orders:[]});
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>16*1024*1024)return wait('FILE_SIZE');
 const checked=verifyHistoryBytes({bytes,sha256,source});
 if(checked.status!=='RAW_INVENTORY_READY')return wait(checked.reason);
 const symbols=new Map();
 for(const r of checked.rows){
  if(!symbols.has(r.symbol))symbols.set(r.symbol,[]);
  symbols.get(r.symbol).push(r.trade_date);
 }
 const inventory=[...symbols].sort(([a],[b])=>a.localeCompare(b)).map(([symbol,dates])=>{
  dates.sort();return {market:'KR',symbol,count:dates.length,first:dates[0],last:dates.at(-1),nominalDeficit:Math.max(0,252-dates.length),exactMissing:null};
 });
 return {...wait('INDEPENDENT_EVIDENCE_REVIEW_REQUIRED'),inventoryStatus:'RAW_INVENTORY_READY',hashVerified:true,sourceAuthenticated:false,totalRows:checked.rows.length,inventory};
}
