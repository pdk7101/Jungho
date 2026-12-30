// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local research only.
import {DatabaseSync} from 'node:sqlite';
import {transitionTrash} from './note-trash.mjs';
const lock={researchOnly:true,providerCalls:0,storageAuthorized:false};
const wait=reason=>({...lock,status:'WAIT',reason});
export function purgeTrashNote(db,{sandboxAuthorized,syntheticOnly,confirmed,id,expectedRevision,expectedNoteRevision,at}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true||syntheticOnly!==true||confirmed!==true||typeof id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(id))return wait('AUTH_OR_INPUT');
 let active=false;
 try{
 db.exec('BEGIN IMMEDIATE');active=true;
 const state=db.prepare('SELECT * FROM research_note_lifecycle WHERE id=?').get(id);
 const note=db.prepare('SELECT revision FROM research_notes WHERE id=?').get(id);
 if(!note||note.revision!==expectedNoteRevision)throw Error('STALE_NOTE');
 const r=transitionTrash({state,action:'purge',expectedRevision,at,syntheticOnly:true,confirmed:true});
 if(r.status!=='TRASH_TRANSITION_READY')throw Error('TRANSITION');
 for(const table of ['research_note_snapshots','research_timed_note_snapshots','research_note_history','research_notes']){
 if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)){
 if(table==='research_notes'||table==='research_note_history')throw Error('SCHEMA');
 continue;
 }
 db.prepare('DELETE FROM '+table+' WHERE id=?').run(id);
 if(db.prepare('SELECT 1 FROM '+table+' WHERE id=? LIMIT 1').get(id))throw Error('DELETE_FAILED');
 }
 const s=r.state;
 const changed=db.prepare('UPDATE research_note_lifecycle SET revision=?,status=?,changedAt=?,deletedAt=? WHERE id=? AND revision=?').run(s.revision,s.status,s.changedAt,s.deletedAt,id,expectedRevision);
 if(changed.changes!==1)throw Error('STATE');
 db.exec('COMMIT');active=false;return {...lock,status:'TRASH_PURGED',state:s};
 }catch{if(active)try{db.exec('ROLLBACK')}catch{}return wait('PURGE_BLOCKED')}
}
