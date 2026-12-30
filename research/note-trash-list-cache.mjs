// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local research.
import {DatabaseSync} from 'node:sqlite';
import {queryTrashNotes} from './note-trash-query.mjs';
// Bounded single-page cache; never caches note bodies. Invalidate on local or external writes.
export function createNoteListCache(db,{sandboxAuthorized,syntheticOnly}={}){
 if(!(db instanceof DatabaseSync)||sandboxAuthorized!==true||syntheticOnly!==true)throw Error('SANDBOX_REQUIRED');
 let entry=null;
 const version=()=>[db.prepare('SELECT total_changes() AS n').get().n,db.prepare('PRAGMA data_version').get().data_version].join(':');
 return Object.freeze({list(options={}){
 if(db.isTransaction)return {status:'WAIT',reason:'INPUT',providerCalls:0,storageAuthorized:false};
 const {trash=false,query='',category=null,page=1}=options;
 const args={trash,query,category,page,sandboxAuthorized:true,syntheticOnly:true};
 if(typeof trash!=='boolean'||typeof query!=='string'||query.length>120||!(category===null||typeof category==='string')||!Number.isSafeInteger(page))return queryTrashNotes(db,args);
 const key=JSON.stringify([trash,query,category,page]),before=version();
 if(entry?.key===key&&entry.version===before)return structuredClone(entry.result);
 const result=queryTrashNotes(db,args),after=version();
 entry=result.status==='NOTE_LIST_READY'&&before===after?{key,version:after,result:structuredClone(result)}:null;
 return result;
 },clear(){entry=null}});
}
