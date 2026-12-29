// IEUM INVEST — Owner: 박정호; AI assistance: 이음.
// Offline, local Linux research only. All access must use this wrapper.
// The anchor must be independently retained; never enroll a replacement on resume.
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';
import {openSync,closeSync,fsyncSync,lstatSync,readFileSync,realpathSync} from 'node:fs';
import {dirname,basename,join} from 'node:path';
import {openFscResearchJournal} from './history-fsc-research-journal.mjs';
const blocked=()=>({status:'WAIT',reason:'RECONCILIATION_REQUIRED',researchOnly:true,executionAuthorized:false,storageAuthorized:false,providerCalls:0});
const fail=()=>{throw Error('RECONCILIATION_REQUIRED');};
function canonical(path,suffix){
 if(typeof path!=='string'||!path.endsWith(suffix))fail();
 return join(realpathSync(dirname(path)),basename(path));
}
function present(p){try{return lstatSync(p);}catch(e){if(e.code==='ENOENT')return null;throw e;}}
function regular(p){
 const s=present(p);
 if(!s?.isFile()||s.nlink!==1)fail();
 return s;
}
function clean(p){for(const suffix of ['-journal','-wal','-shm'])if(present(p+suffix))fail();}
function sync(p){const fd=openSync(p,'r');try{fsyncSync(fd);}finally{closeSync(fd);}}
function createExclusive(p){const fd=openSync(p,'wx',0o600);try{fsyncSync(fd);}finally{closeSync(fd);}sync(dirname(p));}
function fingerprint(p){
 clean(p);
 const s=regular(p);
 return s.dev+':'+s.ino+':'+createHash('sha256').update(readFileSync(p)).digest('hex');
}
function durableFingerprint(p){sync(p);sync(dirname(p));return fingerprint(p);}

// Explicit initialization only for a genuinely NEW research pair. No reset or adoption.
// Do not call create after a loss. Anchor and journal should have separate retention.
export async function openGuardedFscJournal({journalPath,anchorPath,create=false}){
 const journal=canonical(journalPath,'.fsc-research.sqlite');
 const anchor=canonical(anchorPath,'.fsc-anchor.sqlite');
 let db;
 try{
  clean(journal);
  // SQLite may retain its rollback journal after SIGKILL in exclusive mode.
  // Let SQLite recover that anchor transaction before reading the checkpoint;
  // WAL/SHM or non-regular sidecars are not part of this design.
  for(const suffix of ['-wal','-shm'])if(present(anchor+suffix))fail();
  if(present(anchor+'-journal'))regular(anchor+'-journal');
  if(create===true){
   clean(anchor);
   if(present(journal)||present(anchor))fail();
   createExclusive(anchor);
  }else{
   regular(anchor);regular(journal);
  }
  const anchorStat=regular(anchor);
  const checkAnchor=()=>{const s=regular(anchor);if(s.dev!==anchorStat.dev||s.ino!==anchorStat.ino)fail();};
  db=new DatabaseSync(anchor);
  db.exec('PRAGMA busy_timeout=0; PRAGMA locking_mode=EXCLUSIVE; PRAGMA synchronous=FULL; BEGIN EXCLUSIVE');
  if(create===true){
   db.exec('CREATE TABLE checkpoint(id INTEGER PRIMARY KEY CHECK(id=1), journal TEXT NOT NULL, phase TEXT NOT NULL, fingerprint TEXT NOT NULL)');
   db.prepare("INSERT INTO checkpoint VALUES(1,?,'PENDING','')").run(journal);
  }
  const checkpoint=()=>db.prepare('SELECT * FROM checkpoint WHERE id=1').get();
  const row=checkpoint();
  if(!row||row.journal!==journal)fail();
  if(create!==true&&(row.phase!=='COMMITTED'||row.fingerprint!==fingerprint(journal)))fail();
  db.exec('COMMIT');
  const pending=()=>{if(db.prepare("UPDATE checkpoint SET phase='PENDING' WHERE id=1 AND phase='COMMITTED'").run().changes!==1)fail();};
  const commit=()=>{if(db.prepare("UPDATE checkpoint SET phase='COMMITTED',fingerprint=? WHERE id=1 AND phase='PENDING'").run(durableFingerprint(journal)).changes!==1)fail();};
  if(create===true){
   sync(anchor);sync(dirname(anchor));
   createExclusive(journal);
   // Unique identity is included in the file digest, even for an empty journal.
   const identity=new DatabaseSync(journal);
   try{
    identity.exec('PRAGMA synchronous=FULL; CREATE TABLE research_identity(id TEXT NOT NULL)');
    identity.prepare('INSERT INTO research_identity VALUES(?)').run(randomUUID());
   }finally{identity.close();}
   const initial=openFscResearchJournal(journal);
   await initial.close();
   commit();
  }
  let frozen=false,closed=false,queue=Promise.resolve(),closePromise;
  const run=(method,input)=>{
   if(closed)return Promise.resolve(blocked());
   const job=queue.then(async()=>{
    if(frozen)return blocked();
    let inner;
    try{
     checkAnchor();
     const current=checkpoint();
     if(current?.phase!=='COMMITTED'||current.fingerprint!==fingerprint(journal))fail();
     pending(); // durable before the existing journal can append any intent
     inner=openFscResearchJournal(journal);
     const result=await inner[method](input);
     await inner.close();inner=null;
     if(['RECONCILIATION_REQUIRED','JOURNAL_UNCERTAIN','RESERVATION_UNCERTAIN','SANDBOX_UNCERTAIN','UNRESOLVED_RESERVATION'].includes(result.reason)||result.status==='SANDBOX_UNCERTAIN')fail();
     checkAnchor();
     commit(); // never acknowledge success until independent checkpoint commits
     return result;
    }catch{
     frozen=true;
     if(inner)try{await inner.close();}catch{}
     return blocked();
    }
   });
   queue=job;
   return job;
  };
  return Object.freeze({hold:input=>run('hold',input),settle:input=>run('settle',input),close(){
   closed=true;
   return closePromise??=queue.then(()=>db.close());
  }});
 }catch{
  if(db)try{db.close();}catch{}
  fail();
 }
}
