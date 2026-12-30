// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic research only.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {reviewNoteBackup} from './note-backup-envelope.mjs';
const lock={researchOnly:true,providerCalls:0,storageAuthorized:false};
const wait=reason=>({...lock,status:'WAIT',reason});
export function restoreNoteBackup(db,{sandboxAuthorized=false,syntheticOnly=false,payload,digest}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true||syntheticOnly!==true)return wait('SANDBOX');
 const v=reviewNoteBackup({payload,digest,syntheticOnly});
 if(v.status!=='BACKUP_REVIEW_READY')return wait(v.reason);
 let begun=false;
 try{
 db.exec('BEGIN IMMEDIATE');begun=true;
 // Only restore into an already initialized empty research store.
 for(const table of ['research_notes','research_note_history','research_timed_note_snapshots']){
 if(db.prepare('SELECT 1 FROM '+table+' LIMIT 1').get())throw Error('DESTINATION_NOT_EMPTY');
 }
 const legacy=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_note_snapshots'").get();
 if(legacy&&db.prepare('SELECT 1 FROM research_note_snapshots LIMIT 1').get())throw Error('DESTINATION_NOT_EMPTY');
 const save=db.prepare('INSERT INTO research_notes VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload');
 const hist=db.prepare('SELECT payload FROM research_note_history WHERE id=? AND revision=?');
 const snap=db.prepare('INSERT INTO research_timed_note_snapshots VALUES(?,?,?,?,?)');
 for(const r of v.records){
 const p=JSON.stringify(r.note);
 save.run(r.note.id,r.revision,p);
 if(hist.get(r.note.id,r.revision)?.payload!==p)throw Error('HISTORY_MISMATCH');
 snap.run(r.note.id,r.revision,r.observedAt,createHash('sha256').update(p).digest('hex'),JSON.stringify(r.snapshot));
 }
 db.exec('COMMIT');begun=false;
 return {...lock,status:'LOCAL_RESTORE_READY',count:v.count};
 }catch(e){if(begun)try{db.exec('ROLLBACK')}catch{}return wait(e.message==='DESTINATION_NOT_EMPTY'?'DESTINATION_NOT_EMPTY':'RESTORE_BLOCKED')}
}
