// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local controller.
import {DatabaseSync} from 'node:sqlite';
import {openTrashStore} from './note-trash-store.mjs';
import {queryTrashNotes} from './note-trash-query.mjs';
import {readLifecycleNoteDetail,reviewActiveNote} from './note-trash-access.mjs';
import {purgeTrashNote} from './note-trash-purge.mjs';
import {emptyTrash} from './note-trash-empty.mjs';
const wait=reason=>({status:'WAIT',reason,providerCalls:0,storageAuthorized:false});
export function openTrashController(db,{sandboxAuthorized,syntheticOnly}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true||syntheticOnly!==true)throw Error('SANDBOX_REQUIRED');
 const flags={sandboxAuthorized:true,syntheticOnly:true};
 const store=openTrashStore(db,flags);
 return Object.freeze({
 list:o=>queryTrashNotes(db,{...o,...flags}),
 detail:o=>readLifecycleNoteDetail(db,{...o,...flags}),
 review:o=>reviewActiveNote(db,{...o,...flags}),
 change:o=>store.change(o),
 purge:o=>purgeTrashNote(db,{...o,...flags}),
 empty:o=>emptyTrash(db,{...o,...flags}),
 targets:()=>{try{
 if(db.isTransaction)return wait('TRANSACTION');
 const rows=db.prepare("SELECT l.id,l.revision AS expectedRevision,n.revision AS expectedNoteRevision FROM research_note_lifecycle l LEFT JOIN research_notes n ON n.id=l.id WHERE l.status='TRASHED' ORDER BY l.id LIMIT 1001").all();
 if(rows.length>1000||rows.some(r=>!Number.isSafeInteger(r.expectedNoteRevision)||r.expectedNoteRevision<1))return wait('TARGETS');
 return {status:'TRASH_TARGETS_READY',targets:rows.map(r=>({...r})),count:rows.length,providerCalls:0,storageAuthorized:false};
 }catch{return wait('READ_BLOCKED')}}
 });
}
