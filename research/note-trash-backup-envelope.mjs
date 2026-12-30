// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic versioned backup.
import {createHash} from 'node:crypto';
import {reviewMixedBackup} from './note-backup-mixed.mjs';
import {prepareTrashBackupState} from './note-trash-backup-state.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
const lock={providerCalls:0,storageAuthorized:false,researchOnly:true};
const wait=reason=>({...lock,status:'WAIT',reason});
export function prepareTrashEnvelope({payload,digest,states,syntheticOnly}={}){
 if(syntheticOnly!==true)return wait('AUTH');
 const base=reviewMixedBackup({payload,digest,syntheticOnly:true});
 if(base.status!=='MIXED_REVIEW_READY')return wait('BASE');
 const noteIds=[...new Set([...base.untimed,...base.timed].map(r=>r.note.id))];
 const meta=prepareTrashBackupState({states,noteIds,syntheticOnly:true});
 if(meta.status!=='TRASH_BACKUP_STATE_READY')return wait('STATE');
 const out=JSON.stringify({format:'IEUM_TRASH_NOTE_V1',syntheticOnly:true,base:{payload,digest},states:meta.states});
 if(Buffer.byteLength(out)>64000000)return wait('SIZE');
 return {...lock,status:'TRASH_ENVELOPE_READY',payload:out,digest:hash(out),count:base.count};
}
export function reviewTrashEnvelope({payload,digest,syntheticOnly}={}){
 if(syntheticOnly!==true||typeof payload!=='string'||Buffer.byteLength(payload)>64000000||hash(payload)!==digest)return wait('INTEGRITY');
 try{const p=JSON.parse(payload);const r=prepareTrashEnvelope({...p.base,states:p.states,syntheticOnly:true});
 if(r.status!=='TRASH_ENVELOPE_READY'||r.payload!==payload)return wait('FORMAT');
 return {...lock,status:'TRASH_ENVELOPE_REVIEW_READY',base:p.base,states:p.states,count:r.count};
 }catch{return wait('FORMAT')}
}
