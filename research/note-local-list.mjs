import {permitsLocalNoteAccess} from './note-local-db.mjs';
// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic research only.
import {prepareNote} from './invest-note.mjs';
const labels={principles:'투자 원칙',instrument:'산업·종목 분석',trade:'매매 일지',market:'시장 분석',study:'투자 공부',review:'투자 복기',memo:'자유 메모',dividend:'배당·현금흐름',psychology:'투자 심리'};
export function listLocalNotes(db,{trash=false,query='',category=null,page=1,syntheticOnly=false,personalOnly=false}={}){
 const wait=reason=>({status:'WAIT',reason});
 if(!permitsLocalNoteAccess(db,{syntheticOnly,personalOnly})||typeof trash!=='boolean'||typeof query!=='string'||query.length>120||!Number.isSafeInteger(page)||page<1||page>50||(category!==null&&!Object.hasOwn(labels,category)))return Promise.resolve(wait('INPUT'));
 return new Promise(resolve=>{try{
 const tx=db.transaction(['notes','lifecycle'],'readonly'),notes=tx.objectStore('notes').getAll(undefined,1001),life=tx.objectStore('lifecycle');
 let result=wait('READ_BLOCKED');tx.onabort=()=>resolve(wait('READ_BLOCKED'));tx.oncomplete=()=>resolve(result);
 notes.onsuccess=()=>{try{
 const rows=notes.result;if(rows.length>1000){tx.abort();return}
 const items=[];let pending=rows.length;
 const finish=()=>{items.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));result={status:'NOTE_LIST_READY',total:items.length,page,pageSize:20,items:items.slice((page-1)*20,page*20)}};
 if(!pending){finish();return}
 for(const row of rows){const r=life.get(row.id);r.onsuccess=()=>{try{
 const v=prepareNote(row.note),s=r.result;
 if(v.status!=='NOTE_DRAFT_READY'||v.note.id!==row.id||!Number.isSafeInteger(row.revision)||row.revision<1||!s||!['ACTIVE','TRASHED'].includes(s.status)||!Number.isSafeInteger(s.revision)||s.revision<1)throw Error('RECORD');
 const n=v.note;
 if(s.status===(trash?'TRASHED':'ACTIVE')&&(category===null||category===n.category)&&[n.title,n.body,n.instrumentId??''].some(x=>x.toLowerCase().includes(query.trim().toLowerCase())))items.push({id:n.id,title:n.title,category:n.category,categoryLabel:labels[n.category],instrumentId:n.instrumentId,createdAt:n.createdAt,revision:row.revision});
 if(--pending===0)finish();
 }catch{tx.abort()}}}
 }catch{tx.abort()}};
 }catch{resolve(wait('READ_BLOCKED'))}});
}
