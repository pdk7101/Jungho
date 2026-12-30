// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic research only.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {prepareNoteBackup} from './note-backup-envelope.mjs';
const wait=reason=>({status:'WAIT',reason,researchOnly:true,providerCalls:0,storageAuthorized:false});
export function exportNoteBackup(db,{sandboxAuthorized=false,syntheticOnly=false}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true||syntheticOnly!==true)return wait('SANDBOX');
 let begun=false;
 try{
 db.exec('BEGIN');begun=true;
 // Legacy snapshots cannot be represented by the timed-only format.
 const legacy=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_note_snapshots'").get();
 if(legacy&&db.prepare('SELECT 1 FROM research_note_snapshots LIMIT 1').get())throw Error('LEGACY_UNSUPPORTED');
 const h=db.prepare('SELECT id,revision,payload FROM research_note_history ORDER BY id,revision LIMIT 1001').all();
 const t=db.prepare('SELECT id,revision,observed_at,note_hash,payload FROM research_timed_note_snapshots ORDER BY id,revision LIMIT 1001').all();
 const n=db.prepare('SELECT id,revision,payload FROM research_notes ORDER BY id LIMIT 1001').all();
 if(h.length>1000||t.length!==h.length||n.length>1000)throw Error('COVERAGE');
 const latest=new Map(),records=[];
 for(let i=0;i<h.length;i++){
 const a=h[i],b=t[i],note=JSON.parse(a.payload);
 if(a.id!==b.id||a.revision!==b.revision||note.id!==a.id||createHash('sha256').update(a.payload).digest('hex')!==b.note_hash)throw Error('LINKAGE');
 latest.set(a.id,a);
 records.push({note,revision:a.revision,observedAt:b.observed_at,snapshot:JSON.parse(b.payload)});
 }
 if(n.length!==latest.size||n.some(a=>{const b=latest.get(a.id);return !b||a.revision!==b.revision||a.payload!==b.payload}))throw Error('CURRENT_MISMATCH');
 const result=prepareNoteBackup({records,syntheticOnly:true});
 db.exec('COMMIT');begun=false;
 return result;
 }catch(e){if(begun)try{db.exec('ROLLBACK')}catch{}return wait(['LEGACY_UNSUPPORTED','COVERAGE','LINKAGE','CURRENT_MISMATCH'].includes(e.message)?e.message:'EXPORT_BLOCKED')}
}
