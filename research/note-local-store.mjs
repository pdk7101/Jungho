import {permitsLocalNoteAccess} from './note-local-db.mjs';
// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic research only.
import {prepareNote} from './invest-note.mjs';
const wait=reason=>({status:'WAIT',reason});
export function saveLocalNote(db,{note,expectedRevision,expectedLifecycleRevision,syntheticOnly=false,personalOnly=false}={}){
 const p=prepareNote(note);
 if(!permitsLocalNoteAccess(db,{syntheticOnly,personalOnly})||p.status!=='NOTE_DRAFT_READY'||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision>=Number.MAX_SAFE_INTEGER)return Promise.resolve(wait('INPUT'));
 return new Promise(resolve=>{
 let tx,result=wait('WRITE_BLOCKED');
 try{
 tx=db.transaction(['notes','history','lifecycle'],'readwrite');
 tx.oncomplete=()=>resolve(result);tx.onabort=()=>resolve(wait('WRITE_BLOCKED'));
 const notes=tx.objectStore('notes'),history=tx.objectStore('history'),life=tx.objectStore('lifecycle');
 const r=notes.get(p.note.id),l=life.get(p.note.id);
 l.onsuccess=()=>{
 try{
 const old=r.result,state=l.result;
 if((old?.revision??0)!==expectedRevision||(state&&state.status!=='ACTIVE')||(!old&&state)|| (old&&(!state||state.revision!==expectedLifecycleRevision||old.note.createdAt!==p.note.createdAt)))throw Error('STALE');
 const revision=expectedRevision+1,record={id:p.note.id,revision,note:p.note};
 if(!old){const count=notes.count();count.onsuccess=()=>{if(count.result>=1000){tx.abort();return}notes.add(record);history.add(record);life.add({id:p.note.id,revision:1,status:'ACTIVE'});result={status:'LOCAL_NOTE_SAVED',revision}}}
 else{notes.put(record);history.add(record);result={status:'LOCAL_NOTE_SAVED',revision}}
 }catch{tx.abort()}
 };
 }catch{if(tx)try{tx.abort()}catch{}resolve(wait('WRITE_BLOCKED'))}
 });
}
export function readLocalNote(db,{id,syntheticOnly=false,personalOnly=false}={}){
 if(!permitsLocalNoteAccess(db,{syntheticOnly,personalOnly})||typeof id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(id))return Promise.resolve(wait('INPUT'));
 return new Promise(resolve=>{try{
 const tx=db.transaction(['notes','lifecycle'],'readonly'),r=tx.objectStore('notes').get(id),l=tx.objectStore('lifecycle').get(id);
 tx.oncomplete=()=>resolve(r.result&&l.result?.status==='ACTIVE'?{status:'LOCAL_NOTE_FOUND',...r.result,lifecycleRevision:l.result.revision}:wait('NOT_FOUND'));
 tx.onabort=()=>resolve(wait('READ_BLOCKED'));
 }catch{resolve(wait('READ_BLOCKED'))}});
}
