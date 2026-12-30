// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local research only.
import {DatabaseSync} from 'node:sqlite';
import {prepareNote} from './invest-note.mjs';
export function openNoteStore(db,{sandboxAuthorized=false}={}){
 if(!(db instanceof DatabaseSync)||sandboxAuthorized!==true)throw Error('LOCAL_SANDBOX_REQUIRED');
 db.exec('CREATE TABLE IF NOT EXISTS research_notes(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,payload TEXT NOT NULL) STRICT');
 const wait=reason=>({status:'WAIT',reason,providerCalls:0,storageAuthorized:false});
 function save(input,expectedRevision){
 const draft=prepareNote(input);
 if(draft.status!=='NOTE_DRAFT_READY'||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)return wait('INVALID_DRAFT');
 let begun=false;
 try{
 db.exec('BEGIN IMMEDIATE');begun=true;
 const old=db.prepare('SELECT * FROM research_notes WHERE id=?').get(draft.note.id);
 if((old?.revision??0)!==expectedRevision)throw Error('STALE_REVISION');
 if(old&&JSON.parse(old.payload).createdAt!==draft.note.createdAt)throw Error('CREATION_DATE_CHANGED');
 if(!old&&db.prepare('SELECT count(*) AS n FROM research_notes').get().n>=1000)throw Error('CAPACITY');
 const revision=expectedRevision+1;
 if(!Number.isSafeInteger(revision))throw Error('REVISION_LIMIT');
 db.prepare('INSERT INTO research_notes VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload').run(draft.note.id,revision,JSON.stringify(draft.note));
 db.exec('COMMIT');begun=false;
 return {status:'LOCAL_NOTE_SAVED',revision,providerCalls:0,storageAuthorized:false};
 }catch{if(begun)try{db.exec('ROLLBACK')}catch{}return wait('SAVE_BLOCKED')}
 }
 function search(query=''){
 if(typeof query!=='string'||query.length>120)return wait('INVALID_QUERY');
 try{const q=query.toLowerCase();const notes=db.prepare('SELECT revision,payload FROM research_notes ORDER BY id LIMIT 1001').all();if(notes.length>1000)return wait('CAPACITY');
 return {status:'LOCAL_NOTE_RESULTS',providerCalls:0,storageAuthorized:false,notes:notes.map(r=>({...JSON.parse(r.payload),revision:r.revision})).filter(n=>[n.title,n.body,n.instrumentId??''].some(v=>v.toLowerCase().includes(q)))};
 }catch{return wait('READ_BLOCKED')}
 }
 return {save,search};
}
