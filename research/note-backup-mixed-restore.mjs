// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic research.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {reviewMixedBackup} from './note-backup-mixed.mjs';
const lock={researchOnly:true,providerCalls:0,storageAuthorized:false};
const wait=reason=>({...lock,status:'WAIT',reason});
export function restoreMixedBackup(db,{sandboxAuthorized=false,syntheticOnly=false,payload,digest}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true||syntheticOnly!==true)return wait('SANDBOX');
 const v=reviewMixedBackup({payload,digest,syntheticOnly});
 if(v.status!=='MIXED_REVIEW_READY')return wait(v.reason);
 let active=false;
 try{
 db.exec('BEGIN IMMEDIATE');active=true;
 for(const table of ['research_notes','research_note_history','research_timed_note_snapshots']){
 if(db.prepare('SELECT 1 FROM '+table+' LIMIT 1').get())throw Error('DESTINATION_NOT_EMPTY');
 }
 if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_note_snapshots'").get()&&db.prepare('SELECT 1 FROM research_note_snapshots LIMIT 1').get())throw Error('DESTINATION_NOT_EMPTY');
 const put=db.prepare('INSERT INTO research_notes(id,revision,payload) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload');
 const hist=db.prepare('SELECT payload FROM research_note_history WHERE id=? AND revision=?');
 const snap=db.prepare('INSERT INTO research_timed_note_snapshots(id,revision,observed_at,note_hash,payload) VALUES(?,?,?,?,?)');
 const latest=new Map();
 for(const r of [...v.untimed,...v.timed]){
 const p=JSON.stringify(r.note);put.run(r.note.id,r.revision,p);
 if(hist.get(r.note.id,r.revision)?.payload!==p)throw Error('HISTORY');
 if(r.snapshot)snap.run(r.note.id,r.revision,r.observedAt,createHash('sha256').update(p).digest('hex'),JSON.stringify(r.snapshot));
 latest.set(r.note.id,{revision:r.revision,payload:p});
 }
 const count=table=>db.prepare('SELECT COUNT(*) AS n FROM '+table).get().n;
 if(count('research_note_history')!==v.count||count('research_timed_note_snapshots')!==v.timed.length||count('research_notes')!==latest.size)throw Error('COUNT');
 const current=db.prepare('SELECT revision,payload FROM research_notes WHERE id=?');
 for(const [id,r] of latest){const c=current.get(id);if(!c||c.revision!==r.revision||c.payload!==r.payload)throw Error('CURRENT')}
 db.exec('COMMIT');active=false;return {...lock,status:'MIXED_RESTORE_READY',count:v.count};
 }catch(e){if(active)try{db.exec('ROLLBACK')}catch{}return wait(e.message==='DESTINATION_NOT_EMPTY'?'DESTINATION_NOT_EMPTY':'RESTORE_BLOCKED')}
}
