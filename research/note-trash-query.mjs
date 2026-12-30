// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local read-only research.
import {DatabaseSync} from 'node:sqlite';
import {buildNoteList} from './invest-note-view.mjs';
export function queryTrashNotes(db,{sandboxAuthorized,syntheticOnly,trash=false,query='',category=null,page=1}={}){
 const wait=reason=>({status:'WAIT',reason,providerCalls:0,storageAuthorized:false});
 if(!(db instanceof DatabaseSync)||sandboxAuthorized!==true||syntheticOnly!==true||typeof trash!=='boolean'||db.isTransaction)return wait('INPUT');
 try{
 const rows=db.prepare("SELECT n.revision,n.payload FROM research_notes n LEFT JOIN research_note_lifecycle l ON n.id=l.id WHERE COALESCE(l.status,'ACTIVE')=? ORDER BY n.id LIMIT 1001").all(trash?'TRASHED':'ACTIVE');
 if(rows.length>1000)return wait('CAPACITY');
 return buildNoteList({records:rows.map(r=>({revision:r.revision,note:JSON.parse(r.payload)})),query,category,page,syntheticOnly:true});
 }catch{return wait('READ_BLOCKED')}
}
