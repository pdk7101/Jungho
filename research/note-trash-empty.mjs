// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local research only.
import {DatabaseSync} from 'node:sqlite';
import {transitionTrash} from './note-trash.mjs';
const lock={researchOnly:true,providerCalls:0,storageAuthorized:false};
const wait=reason=>({...lock,status:'WAIT',reason});
export function emptyTrash(db,{sandboxAuthorized,syntheticOnly,confirmed,targets,at}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true||syntheticOnly!==true||confirmed!==true||!Array.isArray(targets)||targets.length<1||targets.length>1000)return wait('AUTH_OR_INPUT');
 let active=false;
 try{
 db.exec('BEGIN IMMEDIATE');active=true;
 const rows=db.prepare("SELECT l.id,l.revision AS expectedRevision,n.revision AS expectedNoteRevision FROM research_note_lifecycle l LEFT JOIN research_notes n ON n.id=l.id WHERE l.status='TRASHED' ORDER BY l.id LIMIT 1001").all();
 if(rows.length!==targets.length||new Set(targets.map(t=>t.id)).size!==targets.length)throw Error('STALE_TARGETS');
 const map=new Map(targets.map(t=>[t.id,t]));
 for(const row of rows){const t=map.get(row.id);if(!t||t.expectedRevision!==row.expectedRevision||t.expectedNoteRevision!==row.expectedNoteRevision)throw Error('STALE_TARGETS')}
 for(const {id,expectedRevision,expectedNoteRevision} of rows){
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
 }
 db.exec('COMMIT');active=false;return {...lock,status:'TRASH_EMPTIED',count:rows.length};
 }catch{if(active)try{db.exec('ROLLBACK')}catch{}return wait('PURGE_BLOCKED')}
}
