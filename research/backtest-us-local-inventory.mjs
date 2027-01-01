// IEUM INVEST — 박정호 / AI assistance 이음. Offline inventory only.
import {createHash} from 'node:crypto';
export function inspectUSHistoryFile({bytes,sha256,source}={}){
 const wait=reason=>({status:'WAIT',reason,backtestReady:false,executionAuthorized:false,orders:[]});
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>16*1024*1024)return wait('FILE_SIZE');
 if(typeof source!=='string'||!source.trim()||!/^[a-f0-9]{64}$/.test(sha256??''))return wait('INPUT');
 if(createHash('sha256').update(bytes).digest('hex')!==sha256)return wait('HASH_MISMATCH');
 let rows;try{rows=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{return wait('JSON');}
 if(!Array.isArray(rows)||!rows.length)return wait('ROWS');
 const symbols=new Map(),seen=new Set();
 const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
 for(const r of rows){
  if(!r||typeof r.symbol!=='string'||!/^[A-Z][A-Z0-9.-]{0,14}$/.test(r.symbol)||typeof r.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||!Number.isFinite(Date.parse(r.date))||new Date(r.date).toISOString().slice(0,10)!==r.date||!positive(r.rawClose))return wait('ROW');
  const key=r.symbol+':'+r.date;if(seen.has(key))return wait('DUPLICATE');seen.add(key);
  if(!symbols.has(r.symbol))symbols.set(r.symbol,[]);
  symbols.get(r.symbol).push(r);
 }
 const inventory=[...symbols].sort(([a],[b])=>a.localeCompare(b)).map(([symbol,rs])=>{
  rs.sort((a,b)=>a.date.localeCompare(b.date));
  return {market:'US',symbol,count:rs.length,first:rs[0].date,last:rs.at(-1).date,nominalDeficit:Math.max(0,252-rs.length),exactMissing:null,fxMissing:rs.filter(r=>!positive(r.fx)).length,adjustedCloseMissing:rs.filter(r=>!positive(r.adjustedClose)).length};
 });
 return {...wait('INDEPENDENT_EVIDENCE_REVIEW_REQUIRED'),inventoryStatus:'RAW_INVENTORY_READY',hashVerified:true,sourceAuthenticated:false,totalRows:rows.length,inventory};
}
