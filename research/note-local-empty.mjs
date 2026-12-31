import {permitsLocalNoteAccess} from './note-local-db.mjs';
// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic research only.
export function emptyLocalTrash(db,{targets,at,confirmed=false,syntheticOnly=false,personalOnly=false}={}){
 const wait=()=>({status:'WAIT',reason:'EMPTY_BLOCKED'});
 if(!permitsLocalNoteAccess(db,{syntheticOnly,personalOnly})||confirmed!==true||!Array.isArray(targets)||targets.length<1||targets.length>1000||typeof at!=='string'||!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at)return Promise.resolve(wait());
 const map=new Map();
 for(const t of targets){if(!t||typeof t.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(t.id)||map.has(t.id)||!Number.isSafeInteger(t.expectedRevision)||t.expectedRevision<1||t.expectedRevision>=Number.MAX_SAFE_INTEGER||!Number.isSafeInteger(t.expectedNoteRevision)||t.expectedNoteRevision<1)return Promise.resolve(wait());map.set(t.id,t)}
 return new Promise(resolve=>{try{
 const tx=db.transaction(['notes','history','lifecycle'],'readwrite'),notes=tx.objectStore('notes'),history=tx.objectStore('history'),life=tx.objectStore('lifecycle');
 let result=wait(),seen=0,verified=0;
 tx.onabort=()=>resolve(wait());tx.oncomplete=()=>resolve(result);
 const cursor=life.openCursor();
 cursor.onsuccess=()=>{try{
 const c=cursor.result;
 if(!c){if(seen!==map.size)tx.abort();else if(verified===map.size)result={status:'LOCAL_TRASH_EMPTIED',count:verified};return}
 const s=c.value;
 if(s.status==='TRASHED'){
 const t=map.get(s.id);if(!t||t.expectedRevision!==s.revision||at<=s.changedAt)throw Error('STALE');seen++;
 const n=notes.get(s.id);
 n.onsuccess=()=>{try{
 if(n.result?.revision!==t.expectedNoteRevision)throw Error('STALE');
 const range=IDBKeyRange.bound([s.id,1],[s.id,Number.MAX_SAFE_INTEGER]);
 history.delete(range);notes.delete(s.id);life.put({id:s.id,revision:s.revision+1,status:'PURGED',changedAt:at,deletedAt:null});
 const count=history.count(range);count.onsuccess=()=>{if(count.result!==0){tx.abort();return}verified++;c.continue()};
 }catch{tx.abort()}};
 }else c.continue();
 }catch{tx.abort()}};
 }catch{resolve(wait())}});
}
