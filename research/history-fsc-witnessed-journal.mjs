// IEUM INVEST — Owner: 박정호; AI assistance: 이음.
// Offline research only. Witness is EXTERNAL trusted current state, not a backup
// of the pair. This local adapter assumes cooperative exclusive access and
// separately trusted retention; it cannot authenticate a rolled-back witness.
import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync,openSync,writeFileSync,fsyncSync,closeSync,
 mkdirSync,rmdirSync,renameSync,unlinkSync} from 'node:fs';
import {dirname,basename,join} from 'node:path';
import {openGuardedFscJournal} from './history-fsc-guarded-journal.mjs';
const fail=()=>{throw Error('RECONCILIATION_REQUIRED');};
const blocked=()=>({status:'WAIT',reason:'RECONCILIATION_REQUIRED',researchOnly:true,executionAuthorized:false,storageAuthorized:false,providerCalls:0});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function canonical(p,suffix){
 if(typeof p!=='string'||!p.endsWith(suffix))fail();
 return join(realpathSync(dirname(p)),basename(p));
}
function stat(p){try{return lstatSync(p,{bigint:true});}catch(e){if(e.code==='ENOENT')return null;throw e;}}
function regular(p){const s=stat(p);if(!s?.isFile()||s.nlink!==1n)fail();return s;}
function file(p){
 const s=regular(p),bytes=readFileSync(p),after=regular(p);
 if(s.dev!==after.dev||s.ino!==after.ino||s.size!==after.size||s.mtimeNs!==after.mtimeNs||s.ctimeNs!==after.ctimeNs)fail();
 return {bytes,stamp:s.dev+':'+s.ino+':'+createHash('sha256').update(bytes).digest('hex')};
}
function sync(p){const fd=openSync(p,'r');try{fsyncSync(fd);}finally{closeSync(fd);}}
function pairFingerprint(journal,anchor){
 for(const p of [journal,anchor])for(const suffix of ['-journal','-wal','-shm'])if(stat(p+suffix))fail();
 return {journal:file(journal).stamp,anchor:file(anchor).stamp};
}
function equal(a,b){return a?.journal===b?.journal&&a?.anchor===b?.anchor;}
function validStamp(s){return typeof s==='string'&&/^\d+:\d+:[0-9a-f]{64}$/.test(s);}
function access(options){
 const journal=canonical(options.journalPath,'.fsc-research.sqlite');
 const anchor=canonical(options.anchorPath,'.fsc-anchor.sqlite');
 const witness=canonical(options.witnessPath,'.fsc-witness.json');
 const id=options.enrollmentId;
 if(typeof id!=='string'||!uuid.test(id)||dirname(witness)===dirname(journal)||dirname(witness)===dirname(anchor))fail();
 const lock=witness+'.lock';
 let owns=false;
 try{
  mkdirSync(lock,{mode:0o700});owns=true;sync(dirname(witness));
  let stamp;
  const read=()=>{
   const f=file(witness);
   if(stamp!==undefined&&stamp!==f.stamp)fail();
   if(f.bytes.length>4096)fail();
   const r=JSON.parse(f.bytes.toString('utf8'));
   if(r?.version!==1||r.enrollmentId!==id||r.journal!==journal||r.anchor!==anchor||
    !Number.isSafeInteger(r.generation)||r.generation<0||
    !['NEW','PENDING','COMMITTED'].includes(r.phase))fail();
   if(r.phase==='NEW'&&(r.generation!==0||r.pair!==null))fail();
   if(r.phase==='COMMITTED'&&(!validStamp(r.pair?.journal)||!validStamp(r.pair?.anchor)||r.generation<1))fail();
   stamp=f.stamp;return r;
  };
  const write=r=>{
   read(); // never recreate or adopt a lost/changed trust record
   const tmp=witness+'.tmp-'+randomUUID();
   let fd;
   try{
    fd=openSync(tmp,'wx',0o600);writeFileSync(fd,JSON.stringify(r)+'\n');fsyncSync(fd);closeSync(fd);fd=undefined;
    read();renameSync(tmp,witness);sync(dirname(witness));stamp=file(witness).stamp;
   }finally{
    if(fd!==undefined)closeSync(fd);
    if(stat(tmp))unlinkSync(tmp);
   }
  };
  const release=()=>{if(owns){owns=false;rmdirSync(lock);sync(dirname(witness));}};
  const before=read();
  return {journal,anchor,read,write,release,before,pair:()=>pairFingerprint(journal,anchor)};
 }catch{if(owns)try{rmdirSync(lock);sync(dirname(witness));}catch{}fail();}
}
function checkedAccess(options){try{return access(options);}catch{fail();}}
// Only an independently provisioned, unused NEW witness allows initialization.
// No code here creates NEW witnesses, resets generations, adopts existing pairs,
// clears PENDING, or removes an abandoned lock. Manual external review required.
export async function initializeWitnessedFscJournal(options){
 const a=checkedAccess(options);
 try{
  const r=a.before;
  if(r.phase!=='NEW'||stat(a.journal)||stat(a.anchor))fail();
  a.write({...r,phase:'PENDING'});
  const j=await openGuardedFscJournal({journalPath:a.journal,anchorPath:a.anchor,create:true});
  await j.close();
  a.write({...r,phase:'COMMITTED',generation:1,pair:a.pair()});
 }catch{fail();}finally{a.release();}
}
export async function openWitnessedFscJournal(options){
 const a=checkedAccess(options);
 const verify=()=>{
  const r=a.read();if(r.phase!=='COMMITTED'||!equal(r.pair,a.pair()))fail();return r;
 };
 try{verify();}catch{a.release();fail();}
 let frozen=false,closed=false,queue=Promise.resolve(),closing;
 const run=(method,input)=>{
  if(closed)return Promise.resolve(blocked());
  const job=queue.then(async()=>{
   if(frozen)return blocked();
   let inner;
   try{
    const r=verify();
    if(r.generation===Number.MAX_SAFE_INTEGER)fail();
    a.write({...r,phase:'PENDING'});
    inner=await openGuardedFscJournal({journalPath:a.journal,anchorPath:a.anchor});
    const result=await inner[method](input);
    await inner.close();inner=undefined;
    if(result?.executionAuthorized!==false||result?.storageAuthorized!==false||result?.providerCalls!==0||
     result.reason==='RECONCILIATION_REQUIRED'||result.status==='SANDBOX_UNCERTAIN')fail();
    a.write({...r,phase:'COMMITTED',generation:r.generation+1,pair:a.pair()});
    return result;
   }catch{
    frozen=true;if(inner)try{await inner.close();}catch{}return blocked();
   }
  });
  queue=job;return job;
 };
 return Object.freeze({hold:input=>run('hold',input),settle:input=>run('settle',input),close(){
  closed=true;return closing??=queue.then(()=>a.release());
 }});
}
