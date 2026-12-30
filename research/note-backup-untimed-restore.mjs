// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local research.
import {DatabaseSync} from 'node:sqlite';
import {reviewUntimedBackup} from './note-backup-untimed.mjs';
const lock={researchOnly:true,providerCalls:0,storageAuthorized:false};
const wait=reason=>({...lock,status:'WAIT',reason});
export function restoreUntimedBackup(db,{sandboxAuthorized=false,syntheticOnly=false,payload,digest}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true||syntheticOnly!==true)return wait('AUTHORIZATION');
 const v=reviewUntimedBackup({payload,digest,syntheticOnly});if(v.status!=='UNTIMED_REVIEW_READY')return wait(v.reason);
 let active=false;
 try{
 db.exec('BEGIN IMMEDIATE');active=true;
 for(const name of ['research_notes','research_note_history','research_note_snapshots','research_timed_note_snapshots']){
 const exists=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
 if(!exists){if(name==='research_notes'||name==='research_note_history')throw Error('SCHEMA');continue}
 if(db.prepare('SELECT 1 FROM '+name+' LIMIT 1').get())throw Error('NOT_EMPTY');
 }
 const put=db.prepare('INSERT INTO research_notes(id,revision,payload) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload');
 const get=db.prepare('SELECT payload FROM research_note_history WHERE id=? AND revision=?');
 for(const r of v.records){const p=JSON.stringify(r.note);put.run(r.note.id,r.revision,p);if(get.get(r.note.id,r.revision)?.payload!==p)throw Error('HISTORY')}
 if(db.prepare('SELECT COUNT(*) AS n FROM research_note_history').get().n!==v.count)throw Error('COUNT');
 db.exec('COMMIT');active=false;return {...lock,status:'UNTIMED_RESTORE_READY',count:v.count};
 }catch{if(active)try{db.exec('ROLLBACK')}catch{}return wait('RESTORE_BLOCKED')}
}
