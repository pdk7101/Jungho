// IEUM INVEST — 박정호 / AI assistance 이음.
// Synthetic trusted import planning only. No DB write, authorization or publication.
import {isDeepStrictEqual as equal} from 'node:util';
import {decryptTrashBackup} from './note-trash-backup-crypto.mjs';
import {reviewTrashEnvelope} from './note-trash-backup-envelope.mjs';
import {reviewMixedBackup} from './note-backup-mixed.mjs';
const lock={researchOnly:true,storageAuthorized:false,providerCalls:0,published:false};
const wait=reason=>({...lock,status:'WAIT',reason});
const byId=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
function project({envelope,password,syntheticOnly=false,sandboxAuthorized=false}={}){
 if(syntheticOnly!==true||sandboxAuthorized!==true)return wait('CONFIG');
 if(typeof envelope?.data!=='string'||envelope.data.length>4*1048576)return wait('ARCHIVE_CAP');
 try{
  const d=decryptTrashBackup({envelope,password,syntheticOnly:true});
  if(d.status!=='DECRYPTED_BACKUP_READY')return wait('BACKUP_AUTH');
  const e=reviewTrashEnvelope({...d,syntheticOnly:true});
  if(e.status!=='TRASH_ENVELOPE_REVIEW_READY')return wait('BACKUP_FORMAT');
  const b=reviewMixedBackup({...e.base,syntheticOnly:true});
  if(b.status!=='MIXED_REVIEW_READY')return wait('BACKUP_FORMAT');
  const groups=new Map(),states=new Map(e.states.map(s=>[s.id,s]));
  for(const [kind,records] of [['UNTIMED',b.untimed],['TIMED',b.timed]]){
   for(const r of records){
    const id=r.note.id;
    if(!groups.has(id))groups.set(id,{id,kind,records:[]});
    const g=groups.get(id);
    if(g.kind!==kind||r.revision!==g.records.length+1)return wait('HISTORY_START_OR_GAP');
    g.records.push(r);
   }
  }
  const heads=[];
  for(const g of groups.values()){
   const createdAt=g.records[0].note.createdAt,source=states.get(g.id);
   const state=source??{id:g.id,revision:1,status:'ACTIVE',changedAt:createdAt,deletedAt:null};
   if(state.status==='PURGED'||state.revision%2!==(state.status==='ACTIVE'?1:0)||
      (state.revision===1?state.changedAt!==createdAt:state.changedAt<=createdAt))return wait('LIFECYCLE_INCONSISTENT');
   heads.push({...g,state,stateOrigin:source?'EXPLICIT':'LEGACY_DEFAULT',latestNoteRevision:g.records.length});
   states.delete(g.id);
  }
  for(const state of states.values()){
   // Legacy purge deliberately removes note revisions and creation date.
   // Do not invent a note revision, a note body, or event timestamps.
   if(state.status!=='PURGED'||state.revision<3||state.revision%2!==1)return wait('LIFECYCLE_INCONSISTENT');
   heads.push({id:state.id,kind:'TOMBSTONE',records:[],state,stateOrigin:'EXPLICIT',latestNoteRevision:null});
  }
  if(heads.length>1000)return wait('HEAD_CAP');
  heads.sort(byId);
  const counts={heads:heads.length,revisions:b.count,active:0,trashed:0,tombstones:0,timedRevisions:b.timed.length,implicitActive:0};
  for(const h of heads){counts[h.state.status==='ACTIVE'?'active':h.state.status==='TRASHED'?'trashed':'tombstones']++;if(h.stateOrigin==='LEGACY_DEFAULT')counts.implicitActive++}
  return {...lock,status:'IMPORT_PROJECTION_READY',counts,heads,sourceDigest:d.digest};
 }catch{return wait('PROJECTION_BLOCKED')}
}
// Plaintext *synthetic* projection is for trusted process use only, not a UI response.
export const prepareLegacyLifecycleProjection=project;
// Candidate must be a trusted export of a future stage, not an input asserted to prove storage.
export function verifyLegacyLifecycleProjection({candidate,...source}={}){
 const p=project(source);
 if(p.status!=='IMPORT_PROJECTION_READY')return p;
 if(!candidate||!Array.isArray(candidate.heads)||candidate.heads.length!==p.heads.length||candidate.sourceDigest!==p.sourceDigest)return wait('DESTINATION_MISMATCH');
 // Compare exact canonical content and provenance (including tombstone null revision).
 // Deterministic order is required; no duplicates or extra destination records accepted.
 if(!equal(candidate.heads,p.heads))return wait('DESTINATION_MISMATCH');
 return {...lock,status:'PROJECTION_MATCH',counts:p.counts};
}
