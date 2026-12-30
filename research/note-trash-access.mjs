// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local research.
import {DatabaseSync} from 'node:sqlite';
import {selectNoteDetail} from './invest-note-detail.mjs';
import {reviewSavedNote} from './saved-note-review.mjs';
const wait=reason=>({status:'WAIT',reason,researchOnly:true,providerCalls:0,storageAuthorized:false});
function access(db,o,fn){
 if(!(db instanceof DatabaseSync)||db.isTransaction||o.sandboxAuthorized!==true||o.syntheticOnly!==true||typeof o.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(o.id)||!Number.isSafeInteger(o.revision)||o.revision<1)return wait('INPUT');
 try{
 const row=db.prepare("SELECT n.revision,n.payload,COALESCE(l.status,'ACTIVE') AS status,COALESCE(l.revision,1) AS lifecycleRevision,l.deletedAt FROM research_notes n LEFT JOIN research_note_lifecycle l ON n.id=l.id WHERE n.id=?").get(o.id);
 if(!row||row.status!==(o.trash===true?'TRASHED':'ACTIVE'))return wait('LIFECYCLE_BLOCKED');
 return fn(row);
 }catch{return wait('READ_BLOCKED')}
}
export function readLifecycleNoteDetail(db,o={}){
 return access(db,o,row=>{
 const result=selectNoteDetail({records:[{note:JSON.parse(row.payload),revision:row.revision}],id:o.id,revision:o.revision,syntheticOnly:true});
 if(result.status!=='NOTE_DETAIL_READY')return result;
 if(!Number.isSafeInteger(row.lifecycleRevision)||row.lifecycleRevision<1)return wait('LIFECYCLE_BLOCKED');
 return {...result,lifecycleRevision:row.lifecycleRevision,deletedAt:row.deletedAt??null};
 });
}
export function reviewActiveNote(db,o={}){
 if(o.trash===true)return wait('LIFECYCLE_BLOCKED');
 return access(db,o,()=>reviewSavedNote(db,o));
}
