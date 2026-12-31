import {permitsLocalNoteAccess} from './note-local-db.mjs';
// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic UI integration only.
import {prepareNote} from './invest-note.mjs';
import {saveLocalNote} from './note-local-store.mjs';
import {listLocalNotes} from './note-local-list.mjs';
import {changeLocalLifecycle} from './note-local-lifecycle.mjs';
import {purgeLocalNote} from './note-local-purge.mjs';
import {emptyLocalTrash} from './note-local-empty.mjs';
const wait=()=>({status:'WAIT',reason:'LOCAL_READ_BLOCKED'});
const rev=n=>Number.isSafeInteger(n)&&n>0;
const idOK=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(id);
function detail(db,{id,revision,trash=false}){
 if(!idOK(id)||!rev(revision)||typeof trash!=='boolean')return Promise.resolve(wait());
 return new Promise(resolve=>{try{
 const tx=db.transaction(['notes','lifecycle'],'readonly'),n=tx.objectStore('notes').get(id),l=tx.objectStore('lifecycle').get(id);
 tx.onabort=()=>resolve(wait());tx.oncomplete=()=>{try{
 const row=n.result,s=l.result,p=prepareNote(row?.note);
 if(row?.id!==id||row.revision!==revision||s?.id!==id||s.status!==(trash?'TRASHED':'ACTIVE')||!rev(s.revision)||p.status!=='NOTE_DRAFT_READY'||p.note.id!==id||(trash&&typeof s.deletedAt!=='string'))return resolve(wait());
 resolve({status:'NOTE_DETAIL_READY',note:p.note,revision,lifecycleRevision:s.revision,deletedAt:trash?s.deletedAt:null});
 }catch{resolve(wait())}};
 }catch{resolve(wait())}});
}
function targets(db){
 return new Promise(resolve=>{try{
 const tx=db.transaction(['notes','lifecycle'],'readonly'),notes=tx.objectStore('notes'),cursor=tx.objectStore('lifecycle').openCursor(),items=[];
 tx.onabort=()=>resolve(wait());tx.oncomplete=()=>resolve({status:'TRASH_TARGETS_READY',targets:items});
 cursor.onsuccess=()=>{try{const c=cursor.result;if(!c)return;const s=c.value;
 if(s.status!=='TRASHED'){c.continue();return}
 if(!idOK(s.id)||!rev(s.revision)||items.length>=1000)throw Error('TARGET');
 const req=notes.get(s.id);req.onsuccess=()=>{try{if(req.result?.id!==s.id||!rev(req.result.revision))throw Error('TARGET');items.push({id:s.id,expectedRevision:s.revision,expectedNoteRevision:req.result.revision});c.continue()}catch{tx.abort()}};
 }catch{tx.abort()}};
 }catch{resolve(wait())}});
}
export function createLocalNoteTransport(db,{syntheticOnly=false,personalOnly=false}={}){
 const flags={syntheticOnly,personalOnly};
 if(!permitsLocalNoteAccess(db,flags))throw Error('LOCAL_MODE_REQUIRED');
 return async ({action,args={}}={})=>{
 switch(action){
 case 'list':return listLocalNotes(db,{...args,...flags});
 case 'detail':return detail(db,args);
 case 'save':return saveLocalNote(db,{...args,...flags});
 case 'change':{const r=await changeLocalLifecycle(db,{...args,...flags});return r.status==='LOCAL_LIFECYCLE_CHANGED'?{status:'TRASH_TRANSITION_READY'}:r}
 case 'purge':{const r=await purgeLocalNote(db,{...args,...flags});return r.status==='LOCAL_NOTE_PURGED'?{status:'TRASH_PURGED'}:r}
 case 'targets':return targets(db);
 case 'empty':{const r=await emptyLocalTrash(db,{...args,...flags});return r.status==='LOCAL_TRASH_EMPTIED'?{status:'TRASH_EMPTIED'}:r}
 default:return wait();
 }
 };
}
