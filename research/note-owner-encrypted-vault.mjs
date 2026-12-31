// IEUM INVEST — 박정호 / AI 보조 이음. Synthetic offline durable storage only.
// Trusted server-side caller selects a dedicated SQLite file, opaque owner and independent random key.
// Not an authentication endpoint; never pass browser-supplied owner/key or actual user data here.
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {openTimedNoteStore} from './timed-note-revision.mjs';
import {openSyntheticNoteSession} from './note-trash-save-boundary.mjs';
import {dispatchTrashRequest} from './note-trash-request.mjs';
import {exportTrashBackup} from './note-trash-backup-export.mjs';
import {restoreTrashBackup} from './note-trash-backup-restore.mjs';

const FLAGS=Object.freeze({sandboxAuthorized:true,syntheticOnly:true});
const MAX=1024*1024;
const wait=reason=>({status:'WAIT',reason,researchOnly:true,providerCalls:0,storageAuthorized:false});
const aad=(owner,revision)=>Buffer.from(JSON.stringify(['IEUM_OWNER_VAULT_V1',owner,revision]));
const writes=new Set(['save','change','purge','empty']);
function memory(){
 const db=new DatabaseSync(':memory:');
 try{db.exec('PRAGMA temp_store=MEMORY');openTimedNoteStore(db,FLAGS);return {db,session:openSyntheticNoteSession(db,FLAGS)}}
 catch(e){db.close();throw e}
}
function snapshot(db){
 const s=exportTrashBackup(db,FLAGS);
 if(s.status!=='TRASH_ENVELOPE_READY')throw Error('SNAPSHOT_BLOCKED');
 return s;
}

export function openResearchOwnerNoteVault(db,{syntheticOnly=false,sandboxAuthorized=false,owner,key,initialize=false,maxBytes=MAX}={}){
 if(syntheticOnly!==true||sandboxAuthorized!==true||!(db instanceof DatabaseSync)||db.isTransaction||
    typeof owner!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(owner)||!Buffer.isBuffer(key)||key.length!==32||
    !Number.isSafeInteger(maxBytes)||maxBytes<1024||maxBytes>MAX||typeof initialize!=='boolean')throw Error('VAULT_CONFIGURATION');
 const secret=Buffer.from(key);let closed=false;
 function seal(s,revision){
  const plain=Buffer.from(JSON.stringify({payload:s.payload,digest:s.digest}));
  try{
   if(plain.length>maxBytes)throw Error('VAULT_CAPACITY');
   const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',secret,iv);
   c.setAAD(aad(owner,revision));
   const data=Buffer.concat([c.update(plain),c.final()]);
   return {iv,tag:c.getAuthTag(),data};
  }finally{plain.fill(0)}
 }
 function unseal(row){
  if(!row||!Number.isSafeInteger(row.revision)||row.revision<0||row.size<1||row.size>maxBytes||
     row.iv?.length!==12||row.tag?.length!==16||row.data?.length!==row.size)throw Error('VAULT_BLOCKED');
  const c=createDecipheriv('aes-256-gcm',secret,row.iv);
  c.setAAD(aad(owner,row.revision));c.setAuthTag(row.tag);
  const first=c.update(row.data);let final,plain;
  try{final=c.final();plain=Buffer.concat([first,final]);return JSON.parse(plain.toString('utf8'))}
  finally{first.fill(0);final?.fill(0);plain?.fill(0)}
 }
 // Never load an oversized BLOB into memory. Existing vault is never silently reinitialized.
 const read=()=>db.prepare('SELECT revision,length(data) size,iv,tag,CASE WHEN length(data)<=? THEN data END data FROM research_owner_note_vault WHERE owner=?').get(maxBytes,owner);
 function transaction(write,fn){
  if(closed||db.isTransaction)throw Error('VAULT_BLOCKED');
  db.exec(write?'BEGIN IMMEDIATE':'BEGIN');
  try{const result=fn();db.exec('COMMIT');return result}
  catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
 }
 try{
  if(initialize)transaction(true,()=>{
   db.exec('CREATE TABLE IF NOT EXISTS research_owner_note_vault(owner TEXT PRIMARY KEY,revision INTEGER NOT NULL CHECK(revision>=0),iv BLOB NOT NULL CHECK(length(iv)=12),tag BLOB NOT NULL CHECK(length(tag)=16),data BLOB NOT NULL) STRICT');
   const m=memory();try{
    const s=seal(snapshot(m.db),0);
    db.prepare('INSERT INTO research_owner_note_vault VALUES(?,?,?,?,?)').run(owner,0,s.iv,s.tag,s.data);
   }finally{m.db.close()}
  });
  // Validate the key and existence now, including an empty pre-provisioned vault.
  transaction(false,()=>{const m=memory();try{
   const s=unseal(read());if(restoreTrashBackup(m.db,{...s,...FLAGS}).status!=='TRASH_RESTORE_READY')throw Error('VAULT_BLOCKED');
  }finally{m.db.close()}});
 }catch{secret.fill(0);throw Error('VAULT_OPEN_BLOCKED')}
 return Object.freeze({
  close(){closed=true;secret.fill(0)},
  dispatch(request){
   try{
    const write=writes.has(request?.action);
    return transaction(write,()=>{
     const row=read(),previous=unseal(row),m=memory();
     try{
      if(restoreTrashBackup(m.db,{...previous,...FLAGS}).status!=='TRASH_RESTORE_READY')throw Error('VAULT_BLOCKED');
      const result=dispatchTrashRequest(m.session,request,FLAGS);
      if(!write||result.status==='WAIT')return result;
      const next=snapshot(m.db);
      if(next.payload===previous.payload&&next.digest===previous.digest)return result;
      const revision=row.revision+1;
      if(!Number.isSafeInteger(revision))throw Error('VAULT_BLOCKED');
      const s=seal(next,revision);
      const changed=db.prepare('UPDATE research_owner_note_vault SET revision=?,iv=?,tag=?,data=? WHERE owner=? AND revision=?').run(revision,s.iv,s.tag,s.data,owner,row.revision);
      if(changed.changes!==1)throw Error('VAULT_BLOCKED');
      return result; // transaction commits before successful response escapes
     }finally{m.db.close()}
    })
   }catch(e){return wait(e.message==='VAULT_CAPACITY'?'VAULT_CAPACITY':'VAULT_BLOCKED')}
  }
 });
}
