// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local research.
import {DatabaseSync} from 'node:sqlite';
import {prepareNote} from './invest-note.mjs';
const wait=reason=>({status:'WAIT',reason,providerCalls:0,storageAuthorized:false});
export function saveLifecycleEdit(db,{note,expectedRevision,expectedLifecycleRevision,sandboxAuthorized,syntheticOnly}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true||syntheticOnly!==true||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||!Number.isSafeInteger(expectedLifecycleRevision)||expectedLifecycleRevision<1)return wait('INPUT');
 const draft=prepareNote(note);if(draft.status!=='NOTE_DRAFT_READY')return wait('INVALID_DRAFT');
 let begun=false;
 try{
 db.exec('BEGIN IMMEDIATE');begun=true;
 const old=db.prepare("SELECT n.revision,n.payload,COALESCE(l.revision,1) AS lifecycleRevision,COALESCE(l.status,'ACTIVE') AS status FROM research_notes n LEFT JOIN research_note_lifecycle l ON n.id=l.id WHERE n.id=?").get(draft.note.id);
 if(!old||old.status!=='ACTIVE'||old.revision!==expectedRevision||old.lifecycleRevision!==expectedLifecycleRevision||JSON.parse(old.payload).createdAt!==draft.note.createdAt)throw Error('STALE_EDIT');
 const revision=expectedRevision+1;if(!Number.isSafeInteger(revision))throw Error('REVISION_LIMIT');
 db.prepare('UPDATE research_notes SET revision=?,payload=? WHERE id=?').run(revision,JSON.stringify(draft.note),draft.note.id);
 const history=db.prepare('SELECT payload FROM research_note_history WHERE id=? AND revision=?').get(draft.note.id,revision);
 if(history?.payload!==JSON.stringify(draft.note))throw Error('HISTORY_MISSING');
 db.exec('COMMIT');begun=false;return {status:'LOCAL_NOTE_SAVED',revision,providerCalls:0,storageAuthorized:false};
 }catch{if(begun)try{db.exec('ROLLBACK')}catch{}return wait('EDIT_BLOCKED')}
}
