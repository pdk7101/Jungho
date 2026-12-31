import {permitsLocalNoteAccess} from './note-local-db.mjs';
// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic research only.
// Internal plaintext snapshot, not a downloadable backup.
export function captureLocalSnapshot(db,{syntheticOnly=false,personalOnly=false}={}){
 const wait=reason=>({status:'WAIT',reason});
 if(!permitsLocalNoteAccess(db,{syntheticOnly,personalOnly}))return Promise.resolve(wait('INPUT'));
 return new Promise(resolve=>{try{
 const tx=db.transaction(['notes','history','lifecycle'],'readonly');
 const notes=tx.objectStore('notes'),history=tx.objectStore('history'),life=tx.objectStore('lifecycle');
 const counts=[notes.count(),history.count(),life.count()];
 let result=wait('SNAPSHOT_BLOCKED');
 tx.onabort=()=>resolve(wait('SNAPSHOT_BLOCKED'));tx.oncomplete=()=>resolve(result);
 counts[2].onsuccess=()=>{try{
 if(counts.some(r=>r.result>1000)){tx.abort();return}
 const n=notes.getAll(),h=history.getAll(),l=life.getAll();
 l.onsuccess=()=>{try{
 const payload={notes:n.result,history:h.result,lifecycle:l.result};
 if(new TextEncoder().encode(JSON.stringify(payload)).byteLength>32*1024*1024){tx.abort();return}
 result={status:'LOCAL_SNAPSHOT_READY',payload};
 }catch{tx.abort()}};
 }catch{tx.abort()}};
 }catch{resolve(wait('SNAPSHOT_BLOCKED'))}});
}
