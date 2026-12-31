import {permitsLocalNoteAccess} from './note-local-db.mjs';
// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic research only.
export function changeLocalLifecycle(db,{id,action,expectedRevision,expectedNoteRevision,at,syntheticOnly=false,personalOnly=false}={}){
 const wait=()=>({status:'WAIT',reason:'LIFECYCLE_BLOCKED'});
 if(!permitsLocalNoteAccess(db,{syntheticOnly,personalOnly})||typeof id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(id)||!['trash','restore'].includes(action)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||expectedRevision>=Number.MAX_SAFE_INTEGER||!Number.isSafeInteger(expectedNoteRevision)||expectedNoteRevision<1||typeof at!=='string'||!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at)return Promise.resolve(wait());
 return new Promise(resolve=>{try{
 const tx=db.transaction(['notes','lifecycle'],'readwrite'),life=tx.objectStore('lifecycle'),n=tx.objectStore('notes').get(id),l=life.get(id);
 let result=wait();tx.onabort=()=>resolve(wait());tx.oncomplete=()=>resolve(result);
 l.onsuccess=()=>{try{
 const old=l.result,note=n.result;
 if(!old||!note||note.revision!==expectedNoteRevision||old.revision!==expectedRevision||old.status!==(action==='trash'?'ACTIVE':'TRASHED')||at<=(old.changedAt??note.note.createdAt))throw Error('STALE');
 const state={id,revision:old.revision+1,status:action==='trash'?'TRASHED':'ACTIVE',changedAt:at,deletedAt:action==='trash'?at:null};
 life.put(state);result={status:'LOCAL_LIFECYCLE_CHANGED',state};
 }catch{tx.abort()}};
 }catch{resolve(wait())}});
}
