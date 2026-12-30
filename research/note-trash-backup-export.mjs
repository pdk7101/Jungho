// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic research.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {prepareMixedBackup} from './note-backup-mixed.mjs';
import {prepareTrashEnvelope} from './note-trash-backup-envelope.mjs';
const wait=reason=>({status:'WAIT',reason,researchOnly:true,providerCalls:0,storageAuthorized:false});
export function exportTrashBackup(db,{sandboxAuthorized=false,syntheticOnly=false}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true||syntheticOnly!==true)return wait('SANDBOX');
 let active=false;
 try{
 db.exec('BEGIN');active=true;
 const exists=name=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
 if(exists('research_note_snapshots')&&db.prepare('SELECT 1 FROM research_note_snapshots LIMIT 1').get())throw Error('LEGACY_UNSUPPORTED');
 const h=db.prepare('SELECT id,revision,payload FROM research_note_history ORDER BY id,revision LIMIT 1001').all();
 const n=db.prepare('SELECT id,revision,payload FROM research_notes LIMIT 1001').all();
 const t=exists('research_timed_note_snapshots')?db.prepare('SELECT id,revision,observed_at,note_hash,payload FROM research_timed_note_snapshots LIMIT 1001').all():[];
 if([h,n,t].some(x=>x.length>1000))throw Error('LIMIT');
 const key=r=>JSON.stringify([r.id,r.revision]),snap=new Map(t.map(r=>[key(r),r])),latest=new Map(),untimed=[],timed=[];
 if(snap.size!==t.length)throw Error('LINKAGE');
 for(const a of h){
 const note=JSON.parse(a.payload);if(note.id!==a.id)throw Error('LINKAGE');
 latest.set(a.id,a);const b=snap.get(key(a));
 if(b){if(createHash('sha256').update(a.payload).digest('hex')!==b.note_hash)throw Error('LINKAGE');timed.push({note,revision:a.revision,observedAt:b.observed_at,snapshot:JSON.parse(b.payload)});snap.delete(key(a))}
 else untimed.push({note,revision:a.revision});
 }
 if(snap.size)throw Error('LINKAGE');
 if(n.length!==latest.size||n.some(a=>{const b=latest.get(a.id);return !b||a.revision!==b.revision||a.payload!==b.payload}))throw Error('CURRENT_MISMATCH');
 const states=db.prepare('SELECT id,revision,status,changedAt,deletedAt FROM research_note_lifecycle ORDER BY id LIMIT 1001').all();
 if(states.length>1000)throw Error('LIMIT');
 const base=prepareMixedBackup({untimed,timed,syntheticOnly:true});
 if(base.status!=='MIXED_BACKUP_READY')throw Error('LINKAGE');
 const result=prepareTrashEnvelope({...base,states,syntheticOnly:true});
 db.exec('COMMIT');active=false;return result;
 }catch(e){if(active)try{db.exec('ROLLBACK')}catch{}return wait(['LEGACY_UNSUPPORTED','LIMIT','LINKAGE','CURRENT_MISMATCH'].includes(e.message)?e.message:'EXPORT_BLOCKED')}
}
