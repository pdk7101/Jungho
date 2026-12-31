import {permitsLocalNoteAccess} from './note-local-db.mjs';
// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic research only.
export function purgeLocalNote(db,{id,expectedRevision,expectedNoteRevision,at,confirmed=false,syntheticOnly=false,personalOnly=false}={}){
 const wait=()=>({status:'WAIT',reason:'PURGE_BLOCKED'});
 if(!permitsLocalNoteAccess(db,{syntheticOnly,personalOnly})||confirmed!==true||typeof id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(id)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||expectedRevision>=Number.MAX_SAFE_INTEGER||!Number.isSafeInteger(expectedNoteRevision)||expectedNoteRevision<1||typeof at!=='string'||!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at)return Promise.resolve(wait());
 return new Promise(resolve=>{try{
 const tx=db.transaction(['notes','history','lifecycle'],'readwrite'),notes=tx.objectStore('notes'),history=tx.objectStore('history'),life=tx.objectStore('lifecycle'),n=notes.get(id),l=life.get(id);
 let result=wait();tx.onabort=()=>resolve(wait());tx.oncomplete=()=>resolve(result);
 l.onsuccess=()=>{try{
 const old=l.result,note=n.result;
 if(!old||!note||old.status!=='TRASHED'||old.revision!==expectedRevision||note.revision!==expectedNoteRevision||at<=old.changedAt)throw Error('STALE');
 const range=IDBKeyRange.bound([id,1],[id,Number.MAX_SAFE_INTEGER]);
 history.delete(range);notes.delete(id);
 life.put({id,revision:old.revision+1,status:'PURGED',changedAt:at,deletedAt:null});
 const remaining=history.count(range);remaining.onsuccess=()=>{if(remaining.result!==0)tx.abort();else result={status:'LOCAL_NOTE_PURGED'}};
 }catch{tx.abort()}};
 }catch{resolve(wait())}});
}
