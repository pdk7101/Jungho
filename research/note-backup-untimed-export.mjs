// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local research.
import {DatabaseSync} from 'node:sqlite';
import {prepareUntimedBackup} from './note-backup-untimed.mjs';
import {isDeepStrictEqual} from 'node:util';
const lock={researchOnly:true,providerCalls:0,storageAuthorized:false};
const wait=reason=>({...lock,status:'WAIT',reason});
export function exportUntimedBackup(db,{sandboxAuthorized=false,syntheticOnly=false}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true||syntheticOnly!==true)return wait('AUTHORIZATION');
 let active=false;
 try{
 db.exec('BEGIN');active=true;
 const exists=name=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
 for(const name of ['research_timed_note_snapshots','research_note_snapshots']){
 if(exists(name)&&db.prepare('SELECT 1 FROM '+name+' LIMIT 1').get())throw Error('SNAPSHOT_PRESENT');
 }
 const history=db.prepare('SELECT id,revision,payload FROM research_note_history ORDER BY id,revision LIMIT 1001').all();
 const current=db.prepare('SELECT id,revision,payload FROM research_notes LIMIT 1001').all();
 if(history.length>1000||current.length>1000)throw Error('LIMIT');
 const latest=new Map(),records=[];
 for(const h of history){const note=JSON.parse(h.payload);if(note.id!==h.id)throw Error('IDENTITY');records.push({note,revision:h.revision});latest.set(h.id,h)}
 if(latest.size!==current.length)throw Error('CURRENT_MISMATCH');
 for(const c of current){const h=latest.get(c.id);if(!h||h.revision!==c.revision||!isDeepStrictEqual(JSON.parse(h.payload),JSON.parse(c.payload)))throw Error('CURRENT_MISMATCH')}
 const result=prepareUntimedBackup({records,syntheticOnly:true});
 db.exec('COMMIT');active=false;return result;
 }catch{if(active)try{db.exec('ROLLBACK')}catch{}return wait('EXPORT_BLOCKED')}
}
