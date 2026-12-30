// IEUM INVEST — 박정호 / AI assistance 이음. Local research only.
import {openNoteHistory} from './invest-note-history.mjs';
import {prepareNoteSnapshot} from './invest-note-snapshot.mjs';
export function openNoteSnapshotStore(db,{sandboxAuthorized=false}={}){
 if(sandboxAuthorized!==true||db?.isTransaction)throw Error('LOCAL_SANDBOX_REQUIRED');
 const store=openNoteHistory(db,{sandboxAuthorized});
 db.exec('CREATE TABLE IF NOT EXISTS research_note_snapshots(id TEXT NOT NULL,revision INTEGER NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(id,revision)) STRICT');
 const locked={providerCalls:0,storageAuthorized:false,researchOnly:true};
 const wait=reason=>({...locked,status:'WAIT',reason});
 function attach(input,revision){
 const result=prepareNoteSnapshot(input);
 if(result.status!=='NOTE_SNAPSHOT_READY'||!Number.isSafeInteger(revision)||revision<1||db.isTransaction)return wait('INVALID_SNAPSHOT');
 let begun=false;
 try{
 db.exec('BEGIN IMMEDIATE');begun=true;
 const s=result.snapshot;
 const row=db.prepare('SELECT payload FROM research_note_history WHERE id=? AND revision=?').get(s.noteId,revision);
 if(!row)throw Error('NOTE_REVISION_MISSING');
 const n=JSON.parse(row.payload);
 if(n.instrumentId!==s.instrumentId||n.createdAt!==s.recordedAt||n.title!==input.note.title.trim()||n.body!==input.note.body||n.category!==input.note.category)throw Error('NOTE_MISMATCH');
 if(db.prepare('SELECT count(*) AS n FROM research_note_snapshots').get().n>=1000)throw Error('CAPACITY');
 db.prepare('INSERT INTO research_note_snapshots VALUES(?,?,?)').run(s.noteId,revision,JSON.stringify(s));
 db.exec('COMMIT');begun=false;
 return {...locked,status:'LOCAL_SNAPSHOT_SAVED',revision};
 }catch{if(begun)try{db.exec('ROLLBACK')}catch{}return wait('ATTACH_BLOCKED')}
 }
 function read(id,revision){
 if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(id)||!Number.isSafeInteger(revision)||revision<1)return wait('IDENTITY');
 try{const row=db.prepare('SELECT payload FROM research_note_snapshots WHERE id=? AND revision=?').get(id,revision);
 return row?{...locked,status:'LOCAL_SNAPSHOT_FOUND',snapshot:JSON.parse(row.payload)}:wait('NOT_FOUND');
 }catch{return wait('READ_BLOCKED')}
 }
 return {...store,attach,read};
}
