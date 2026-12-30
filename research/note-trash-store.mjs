// IEUM INVEST — 박정호 / AI assistance 이음. Local synthetic research.
import {DatabaseSync} from 'node:sqlite';
import {transitionTrash} from './note-trash.mjs';
export function openTrashStore(db,{sandboxAuthorized,syntheticOnly}={}){
 if(!(db instanceof DatabaseSync)||sandboxAuthorized!==true||syntheticOnly!==true||db.isTransaction)throw Error('SANDBOX_REQUIRED');
 db.prepare('SELECT id,revision,payload FROM research_notes LIMIT 0').all();
 db.exec('CREATE TABLE IF NOT EXISTS research_note_lifecycle(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,status TEXT NOT NULL,changedAt TEXT NOT NULL,deletedAt TEXT) STRICT');
 const wait=reason=>({status:'WAIT',reason,storageAuthorized:false,providerCalls:0});
 function change({id,action,expectedRevision,expectedNoteRevision,at}={}){
 if(!['trash','restore'].includes(action))return wait('ACTION');
 if(db.isTransaction)return wait('TRANSACTION');
 let begun=false;
 try{
 db.exec('BEGIN IMMEDIATE');begun=true;
 const note=db.prepare('SELECT revision,payload FROM research_notes WHERE id=?').get(id);
 if(!note||note.revision!==expectedNoteRevision)throw Error('STALE_NOTE');
 const state=db.prepare('SELECT * FROM research_note_lifecycle WHERE id=?').get(id)??{id,revision:1,status:'ACTIVE',changedAt:JSON.parse(note.payload).createdAt,deletedAt:null};
 const result=transitionTrash({state,action,expectedRevision,at,syntheticOnly:true});
 if(result.status!=='TRASH_TRANSITION_READY')throw Error('TRANSITION');
 const s=result.state;
 db.prepare('INSERT INTO research_note_lifecycle VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,status=excluded.status,changedAt=excluded.changedAt,deletedAt=excluded.deletedAt').run(s.id,s.revision,s.status,s.changedAt,s.deletedAt);
 db.exec('COMMIT');begun=false;return result;
 }catch{if(begun)db.exec('ROLLBACK');return wait('CHANGE_BLOCKED')}
 }
 return {change};
}
