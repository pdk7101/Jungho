// IEUM INVEST — Owner: 박정호; AI assistance: 이음.
// Offline research journal; never connects to production or dispatches requests.
import {DatabaseSync} from 'node:sqlite';
import {createFscReservationSandbox} from './history-fsc-reservation-sandbox.mjs';
const locked=reason=>({status:'WAIT',reason,researchOnly:true,providerCalls:0,executionAuthorized:false,storageAuthorized:false});
// Explicit local file, one exclusive owner. Existing journal is never recreated.
export function openFscResearchJournal(path){
 if(typeof path!=='string'||!path.endsWith('.fsc-research.sqlite'))throw Error('RESEARCH_FILE_REQUIRED');
 const db=new DatabaseSync(path);
 try{
 db.exec('PRAGMA busy_timeout=0; PRAGMA locking_mode=EXCLUSIVE; PRAGMA synchronous=FULL; BEGIN EXCLUSIVE');
 db.exec('CREATE TABLE IF NOT EXISTS journal(seq INTEGER PRIMARY KEY, state TEXT NOT NULL, payload TEXT NOT NULL)');
 db.exec('COMMIT');
 }catch(e){db.close();throw e;}
 const sandbox=createFscReservationSandbox();
 let frozen=false,closed=false,queue=Promise.resolve();
 const append=(state,payload)=>db.prepare('INSERT INTO journal(state,payload) VALUES(?,?)').run(state,JSON.stringify(payload));
 const ready=(async()=>{
 try{
 const rows=db.prepare('SELECT state,payload FROM journal ORDER BY seq').all();
 for(let i=0;i<rows.length;i+=2){
 const a=rows[i],b=rows[i+1];
 if(a.state!=='INTENT'||b?.state!=='RESULT'){frozen=true;break;}
 const p=JSON.parse(a.payload), expected=JSON.parse(b.payload);
 const actual=await sandbox[p.method](p.input);
 if(JSON.stringify(actual)!==JSON.stringify(expected)){frozen=true;break;}
 }
 }catch{frozen=true;}
 })();
 function run(method,input){
 if(closed)return Promise.resolve(locked('JOURNAL_CLOSED'));
 // Allowlist evidence fields; never journal arbitrary caller metadata or secrets.
 const fields=['sourceKind','independentlyReviewed','exactCounter','allConsumersIncluded','reservationsReviewed','provider','bindingName','accountScopeReviewed','freeOnly','noPaidFallback','approvalCurrent','resetVerified','scope','operation','coveredOperations','limit','used','reserved','costPerRequest','observedAt','windowStartAt','resetAt'];
 const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(o??{},k)).map(k=>[k,o[k]]));
 let clean;
 try{
 clean=method==='hold'?{...pick(input,['kind','symbol','date','now']),evidence:input?.evidence?pick(input.evidence,fields):null}:pick(input,['requestId','now','outcome']);
 clean=JSON.parse(JSON.stringify(clean));
 // Only synthetic fixtures are permitted; reject arbitrary string fields before persistence.
 const allowed=new Set(['stock','etf','AUTHENTICATED_PROVIDER_USAGE','PROVIDER_CONFIRMED_USAGE','FSC_DATA_GO_KR','DATA_GO_KR_SERVICE_KEY','SHARED_ACCOUNT','OPERATION','getStockPriceInfo_V3','getETFPriceInfo_V3','CONFIRMED','REJECTED','TIMEOUT','UNKNOWN']);
 const safe=v=>v===null||typeof v==='boolean'||typeof v==='number'&&Number.isSafeInteger(v)||typeof v==='string'&&(allowed.has(v)||/^\d{6}$|^\d{8}$|^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$|^get(?:Stock|ETF)PriceInfo_V3:\d{6}:\d{8}$/.test(v))||Array.isArray(v)&&v.every(safe);
 if(!Object.entries(clean).every(([k,v])=>k==='evidence'&&v!==null?Object.values(v).every(safe):safe(v)))return Promise.resolve(locked('INPUT_NOT_ALLOWED'));
 }catch{return Promise.resolve(locked('INPUT_NOT_ALLOWED'));}
 const job=queue.then(async()=>{
 await ready;
 if(frozen)return locked('RECONCILIATION_REQUIRED');
 try{
 append('INTENT',{method,input:clean});
 const result=await sandbox[method](clean);
 append('RESULT',result);
 return result;
 }catch{frozen=true;return locked('JOURNAL_UNCERTAIN');}
 });
 queue=job.catch(()=>{frozen=true;});
 return job;
 }
 return Object.freeze({hold:input=>run('hold',input),settle:input=>run('settle',input),async close(){closed=true;await queue;await ready;db.close();}});
}
