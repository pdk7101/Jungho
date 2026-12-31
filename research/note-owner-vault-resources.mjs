// IEUM INVEST — 박정호 / AI 보조 이음. Bounded synthetic offline resource measurement.
// The existing encrypted vault is unchanged. No caller DB/path, account credentials or network.
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {openResearchOwnerNoteVault} from './note-owner-encrypted-vault.mjs';

const flags=Object.freeze({syntheticOnly:true,sandboxAuthorized:true});
const MAX=1024*1024;
const counters=()=>({readStatements:0,writeStatements:0,readRows:0,writeRows:0,readCipherBytes:0,writeCipherBytes:0});
const sumCpu=cpu=>cpu.user+cpu.system;
const memo=(i,body)=>({id:'fixture-'+i,title:'Synthetic journal '+i,body,category:'memo',createdAt:'2026-12-30T00:00:00.000Z'});
// Instrument only the dedicated durable SQLite connection. In-memory history reconstruction
// is included in process CPU, not claimed as persistent DB rows or provider billable rows.
function observe(db){
 const prepare=db.prepare.bind(db);let c=counters();
 db.prepare=sql=>{
  const stmt=prepare(sql);
  if(/^SELECT revision,length\(data\)/.test(sql)){
   const get=stmt.get.bind(stmt);
   stmt.get=(...args)=>{c.readStatements++;const r=get(...args);if(r){c.readRows++;c.readCipherBytes+=r.data?.byteLength??0}return r};
  }else if(/^UPDATE research_owner_note_vault SET revision=/.test(sql)){
   const run=stmt.run.bind(stmt);
   stmt.run=(...args)=>{c.writeStatements++;const r=run(...args);c.writeRows+=Number(r.changes);c.writeCipherBytes+=Number(r.changes)*args[3].byteLength;return r};
  }else throw Error('UNMEASURED_DURABLE_STATEMENT');
  return stmt;
 };
 return {
  reset(){c=counters()},
  result(){return {...c}},
  snapshot(owner){return prepare('SELECT revision,length(data) AS cipherBytes FROM research_owner_note_vault WHERE owner=?').get(owner)},
  restore(){db.prepare=prepare}
 };
}
const stat=(dbPath,meter,owner)=>{
 const row=meter.snapshot(owner);return {vaultRevision:row.revision,cipherBytes:row.cipherBytes,dbFileBytes:statSync(dbPath).size};
};
function sample(meter,fn){
 meter.reset();const cpu=process.cpuUsage(),start=performance.now(),os=process.resourceUsage();
 const result=fn();const elapsedMicros=Math.round((performance.now()-start)*1000),cpuMicros=sumCpu(process.cpuUsage(cpu)),end=process.resourceUsage();
 return {status:result.status,...(result.reason?{reason:result.reason}:{}),cpuMicros,elapsedMicros,osFsReadDelta:end.fsRead-os.fsRead,osFsWriteDelta:end.fsWrite-os.fsWrite,...meter.result()};
}
function aggregate(samples){
 const keys=['cpuMicros','elapsedMicros','osFsReadDelta','osFsWriteDelta','readStatements','writeStatements','readRows','writeRows','readCipherBytes','writeCipherBytes'];
 const total=Object.fromEntries(keys.map(k=>[k,samples.reduce((a,s)=>a+s[k],0)]));
 const maxCpuMicros=Math.max(...samples.map(s=>s.cpuMicros));
 return {samples:samples.length,...total,maxCpuMicros};
}
export function measureOwnerVaultResources({syntheticOnly=false,sandboxAuthorized=false}={}){
 if(syntheticOnly!==true||sandboxAuthorized!==true)throw Error('SYNTHETIC_MEASUREMENT_ONLY');
 const dir=mkdtempSync(join(tmpdir(),'ieum-vault-resource-')),dbPath=join(dir,'vault.sqlite'),owner='opaque-resource-fixture',key=randomBytes(32);
 let db,vault,meter;const priorFetch=globalThis.fetch;let networkCalls=0;
 globalThis.fetch=()=>{networkCalls++;throw Error('NETWORK_FORBIDDEN')};
 try{
  db=new DatabaseSync(dbPath);vault=openResearchOwnerNoteVault(db,{...flags,owner,key,initialize:true});
  meter=observe(db);
  const profiles=[],initial=stat(dbPath,meter,owner),standardBody='합성 투자 일지 / synthetic memo. '.repeat(24),standardBodyBytes=Buffer.byteLength(standardBody);
  let count=0,editRevision=1;
  const dispatch=req=>sample(meter,()=>vault.dispatch(req));
  const add=note=>dispatch({action:'save',args:{note,expectedRevision:0}});
  const coldOpen=()=>{vault.close();return sample(meter,()=>{vault=openResearchOwnerNoteVault(db,{...flags,owner,key});return {status:'OPENED'}})};
  const reads=()=>{
   const list=[],detail=[];
   for(let j=0;j<5;j++){
    list.push(dispatch({action:'list',args:{page:1}}));
    detail.push(dispatch({action:'detail',args:{id:'fixture-1',revision:editRevision}}));
   }
   if(list.some(x=>x.status!=='NOTE_LIST_READY')||detail.some(x=>x.status!=='NOTE_DETAIL_READY'))throw Error('RESOURCE_READ_FAILED');
   return {list:aggregate(list),detail:aggregate(detail)};
  };
  for(const n of [10,50,100]){
   const seed=[];
   while(count<n){const s=add(memo(++count,standardBody));if(s.status!=='LOCAL_NOTE_SAVED')throw Error('RESOURCE_SEED_FAILED');seed.push(s)}
   const before=stat(dbPath,meter,owner),cold=coldOpen(),queries=reads(),edits=[];
   for(let j=0;j<3;j++){
    const s=dispatch({action:'save',args:{note:memo(1,standardBody+' revision '+(editRevision+1)),expectedRevision:editRevision,expectedLifecycleRevision:1}});
    if(s.status!=='LOCAL_NOTE_SAVED')throw Error('RESOURCE_EDIT_FAILED');editRevision++;edits.push(s);
   }
   const after=stat(dbPath,meter,owner);
   profiles.push({notes:n,historyRevisions:after.vaultRevision,before,after,cold,seed:aggregate(seed),...queries,edit:aggregate(edits)});
  }
  const largeBody='가'.repeat(18000),largeBodyBytes=Buffer.byteLength(largeBody),fill=[];let denied=null,deniedBefore=null;
  for(let i=0;i<30;i++){
   const before=stat(dbPath,meter,owner),a=add(memo(count+1,largeBody));
   if(a.status==='WAIT'&&a.reason==='VAULT_CAPACITY'){denied=a;deniedBefore=before;break}
   if(a.status!=='LOCAL_NOTE_SAVED')throw Error('RESOURCE_FILL_FAILED');count++;fill.push(a);
  }
  if(!denied||!fill.length)throw Error('CAPACITY_PROFILE_NOT_REACHED');
  const near=stat(dbPath,meter,owner),cold=coldOpen(),queries=reads();
  return {schema:'ieum-note-vault-resource-v1',researchOnly:true,providerCalls:networkCalls,capBytes:MAX,standardBodyBytes,largeBodyBytes,initial,profiles,
   nearCapacity:{notes:count,historyRevisions:near.vaultRevision,...near,cold,fill:aggregate(fill),...queries,deniedBefore,denied},final:stat(dbPath,meter,owner)};
 }finally{
  globalThis.fetch=priorFetch;meter?.restore();vault?.close();db?.close();key.fill(0);rmSync(dir,{recursive:true,force:true});
 }
}
