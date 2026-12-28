// IEUM INVEST — 박정호 / AI assistance 이음. Offline research only.
import {createHash} from 'node:crypto';
import {importRawHistory} from './history-raw-import.mjs';
export function importD1Array({bytes,sha256,source}={}){
 const fail=reason=>({status:'WAIT',reason,rows:[],hashVerified:false,backtestReady:false,providerCalls:0,orders:[]});
 if(!(bytes instanceof Uint8Array)||!bytes.length||!/^[a-f0-9]{64}$/.test(sha256??''))return fail('INPUT');
 if(createHash('sha256').update(bytes).digest('hex')!==sha256)return fail('HASH_MISMATCH');
 let tuples;try{tuples=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{return fail('JSON');}
 if(!Array.isArray(tuples)||tuples.some(r=>!Array.isArray(r)||r.length!==7))return fail('TUPLE_SCHEMA');
 const rows=tuples.map(([symbol,trade_date,open,high,low,close,volume])=>({symbol,trade_date,open,high,low,close,volume}));
 const result=importRawHistory({rows,sha256,source});
 return result.status==='RAW_INVENTORY_READY'?{...result,hashVerified:true,backtestReady:false}:fail(result.reason);
}
