// IEUM INVEST — 박정호 / AI assistance 이음. Offline Node research only.
import {createHash} from 'node:crypto';
import {importRawHistory} from './history-raw-import.mjs';
export function verifyHistoryBytes({bytes,sha256,source}={}){
 const fail=reason=>({status:'WAIT',reason,rows:[],hashVerified:false,backtestReady:false,providerCalls:0,orders:[]});
 if(!(bytes instanceof Uint8Array)||!bytes.length||!/^[a-f0-9]{64}$/.test(sha256??''))return fail('INPUT');
 if(createHash('sha256').update(bytes).digest('hex')!==sha256)return fail('HASH_MISMATCH');
 let rows;try{rows=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{return fail('JSON');}
 const result=importRawHistory({rows,sha256,source});
 if(result.status!=='RAW_INVENTORY_READY')return fail(result.reason);
 return {...result,hashVerified:true,backtestReady:false};
}
