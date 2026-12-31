import {permitsLocalNoteAccess} from './note-local-db.mjs';
// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic research only.
import {prepareNote} from './invest-note.mjs';
import {prepareTrashBackupState} from './note-trash-backup-state.mjs';
import {decryptLocalSnapshot} from './note-local-backup-crypto.mjs';
const wait=()=>({status:'WAIT',reason:'RESTORE_BLOCKED'});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function reviewLocalSnapshot(payload){
 try{
 if(!payload||Object.keys(payload).sort().join(',')!=='history,lifecycle,notes'||!['notes','history','lifecycle'].every(k=>Array.isArray(payload[k])&&payload[k].length<=1000))return wait();
 const notes=new Map(),hist=new Map(),states=new Map();
 const valid=r=>r&&Object.keys(r).sort().join(',')==='id,note,revision'&&Number.isSafeInteger(r.revision)&&r.revision>=1&&r.id===r.note?.id&&same(prepareNote(r.note).note,r.note);
 for(const r of payload.notes){if(!valid(r)||notes.has(r.id))return wait();notes.set(r.id,r)}
 for(const r of payload.history){if(!valid(r)||!notes.has(r.id))return wait();const h=hist.get(r.id)??new Map();if(h.has(r.revision))return wait();h.set(r.revision,r);hist.set(r.id,h)}
 for(const [id,r] of notes){const h=hist.get(id);if(!h||h.size!==r.revision||!same(h.get(r.revision),r))return wait();for(let i=1;i<=r.revision;i++)if(h.get(i)?.note.createdAt!==r.note.createdAt)return wait()}
 const normalized=[];
 for(const s of payload.lifecycle){
 if(!s||states.has(s.id))return wait();
 const initial=s.status==='ACTIVE'&&s.revision===1;
 if(Object.keys(s).sort().join(',')!==(initial?'id,revision,status':'changedAt,deletedAt,id,revision,status'))return wait();
 const n=notes.get(s.id);
 if(initial&&!n)return wait();
 if(!initial&&(s.revision<2||(n&&s.changedAt<=n.note.createdAt)))return wait();
 normalized.push(initial?{...s,changedAt:n.note.createdAt,deletedAt:null}:s);states.set(s.id,s);
 }
 if([...notes.keys()].some(id=>!states.has(id)))return wait();
 if(prepareTrashBackupState({states:normalized,noteIds:[...notes.keys()],syntheticOnly:true}).status!=='TRASH_BACKUP_STATE_READY')return wait();
 return {status:'LOCAL_SNAPSHOT_REVIEWED',count:notes.size};
 }catch{return wait()}
}
export async function restoreLocalEncrypted(db,{envelope,password,confirmed=false,syntheticOnly=false,personalOnly=false}={}){
 if(confirmed!==true||!permitsLocalNoteAccess(db,{syntheticOnly,personalOnly}))return wait();
 const d=await decryptLocalSnapshot({envelope,password,syntheticOnly,personalOnly});
 if(d.status!=='LOCAL_DECRYPTED_READY'||reviewLocalSnapshot(d.payload).status!=='LOCAL_SNAPSHOT_REVIEWED')return wait();
 return new Promise(resolve=>{try{
 const tx=db.transaction(['notes','history','lifecycle'],'readwrite'),names=['notes','history','lifecycle'],stores=names.map(n=>tx.objectStore(n)),counts=stores.map(s=>s.count());
 let result=wait();tx.onabort=()=>resolve(wait());tx.oncomplete=()=>resolve(result);
 counts[2].onsuccess=()=>{try{
 if(counts.some(r=>r.result!==0)){tx.abort();return}
 for(let i=0;i<names.length;i++)for(const row of d.payload[names[i]])stores[i].add(row);
 result={status:'LOCAL_BACKUP_RESTORED',count:d.payload.notes.length};
 }catch{tx.abort()}};
 }catch{resolve(wait())}});
}
