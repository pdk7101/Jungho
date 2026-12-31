// IEUM INVEST — 박정호 / AI assistance 이음.
// Synthetic encrypted legacy backup rehearsal only; never publishes or changes source.
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {isDeepStrictEqual as equal} from 'node:util';
import {decryptTrashBackup} from './note-trash-backup-crypto.mjs';
import {reviewTrashEnvelope} from './note-trash-backup-envelope.mjs';
import {reviewMixedBackup} from './note-backup-mixed.mjs';
import {openResearchIncrementalNoteVault} from './note-owner-incremental-vault.mjs';
const flags={syntheticOnly:true,sandboxAuthorized:true};
const lock={researchOnly:true,storageAuthorized:false,providerCalls:0,published:false};
const wait=reason=>({...lock,status:'WAIT',reason});
export function rehearseLegacyBackup({envelope,password,syntheticOnly=false,sandboxAuthorized=false,maxBytes=1048576}={}){
 if(syntheticOnly!==true||sandboxAuthorized!==true||!Number.isSafeInteger(maxBytes)||maxBytes<1024||maxBytes>1048576)return wait('CONFIG');
 // Bound this experiment before scrypt/decryption; larger legacy archives remain untouched.
 if(typeof envelope?.data!=='string'||envelope.data.length>4*1048576)return wait('ARCHIVE_CAP');
 let dir,db,v,key,result;
 try{
  const decrypted=decryptTrashBackup({envelope,password,syntheticOnly:true});
  if(decrypted.status!=='DECRYPTED_BACKUP_READY')return wait('BACKUP_AUTH');
  const review=reviewTrashEnvelope({...decrypted,syntheticOnly:true});
  if(review.status!=='TRASH_ENVELOPE_REVIEW_READY')return wait('BACKUP_FORMAT');
  const mixed=reviewMixedBackup({...review.base,syntheticOnly:true});
  if(mixed.status!=='MIXED_REVIEW_READY')return wait('BACKUP_FORMAT');
  if(mixed.timed.length)return wait('TIMED_SNAPSHOT_UNSUPPORTED');
  if(review.states.some(s=>s.status==='PURGED'))return wait('PURGED_IDENTITY_UNSUPPORTED');
  const groups=new Map(),states=new Map(review.states.map(s=>[s.id,s]));
  for(const r of mixed.untimed){
   if(!groups.has(r.note.id))groups.set(r.note.id,[]);
   const g=groups.get(r.note.id);
   if(r.revision!==g.length+1)return wait('HISTORY_START_OR_GAP');
   g.push(r);
  }
  let active=0,trashed=0,implicitActive=0;
  for(const [id,g] of groups){
   const createdAt=g[0].note.createdAt,s=states.get(id);
   // Legacy store represents absent state as ACTIVE revision 1 at note creation.
   if(!s){active++;implicitActive++;continue}
   if(s.status==='ACTIVE'&&s.revision===1&&s.changedAt===createdAt){active++;continue}
   if(s.status==='TRASHED'&&s.revision===2&&s.changedAt>createdAt){trashed++;continue}
   return wait('LIFECYCLE_HISTORY_UNSUPPORTED');
  }
  dir=mkdtempSync(join(tmpdir(),'ieum-legacy-rehearsal-'));
  const path=join(dir,'candidate.sqlite');key=randomBytes(32);
  db=new DatabaseSync(path);v=openResearchIncrementalNoteVault(db,{...flags,initialize:true,owner:'synthetic-rehearsal',key,maxBytes});
  for(const [id,g] of groups){
   for(const r of g){
    const n=v.dispatch({action:'save',args:{note:r.note,expectedRevision:r.revision-1,...(r.revision>1?{expectedLifecycleRevision:1}:{})}});
    if(n.status!=='LOCAL_NOTE_SAVED'||n.revision!==r.revision)throw Error('REPLAY');
   }
   const s=states.get(id);
   if(s?.status==='TRASHED'){
    const r=v.dispatch({action:'change',args:{id,action:'trash',expectedRevision:1,expectedNoteRevision:g.length,at:s.changedAt}});
    if(r.status!=='TRASH_TRANSITION_READY'||!equal(r.state,s))throw Error('REPLAY');
   }
  }
  // Independent reopened connection verifies all retained revisions and logical state.
  v.close();v=null;db.close();db=null;
  db=new DatabaseSync(path);v=openResearchIncrementalNoteVault(db,{...flags,owner:'synthetic-rehearsal',key,maxBytes});
  for(const [id,g] of groups){
   for(const r of g){const x=v.readRetainedRevision({id,revision:r.revision});if(x.status!=='RETAINED_REVISION_READY'||!equal(x.note,r.note))throw Error('VERIFY')}
   const s=states.get(id),trash=s?.status==='TRASHED',last=g.at(-1);
   const d=v.dispatch({action:'detail',args:{id,revision:last.revision,trash}});
   if(d.status!=='NOTE_DETAIL_READY'||!equal(d.note,last.note)||d.lifecycleRevision!==(s?.revision??1)||d.deletedAt!==(s?.deletedAt??null))throw Error('VERIFY');
  }
  for(const [trash,total] of [[false,active],[true,trashed]]){
   const l=v.dispatch({action:'list',args:{trash}});if(l.status!=='NOTE_LIST_READY'||l.total!==total)throw Error('VERIFY');
  }
  result={...lock,status:'REHEARSAL_READY',notes:groups.size,revisions:mixed.untimed.length,active,trashed,implicitActive};
 }catch{result=wait('REPLAY_OR_VERIFY_BLOCKED')}
 finally{
  try{v?.close()}catch{result=wait('CLEANUP_BLOCKED')}
  try{db?.close()}catch{result=wait('CLEANUP_BLOCKED')}
  key?.fill(0);
  if(dir)try{rmSync(dir,{recursive:true,force:true})}catch{result=wait('CLEANUP_BLOCKED')}
 }
 return result;
}
