// IEUM INVEST — 박정호 / AI assistance 이음. Offline synthetic research.
import {prepareNote} from './invest-note.mjs';
// prepareNote produces a flat plain object of primitive values. Reject extra keys/prototypes.
const isDeepStrictEqual=(a,b)=>b!==null&&typeof b==='object'&&Object.getPrototypeOf(b)===Object.prototype&&Reflect.ownKeys(a).length===Reflect.ownKeys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&Object.is(a[k],b[k]));
const labels={principles:'투자 원칙',instrument:'산업·종목 분석',trade:'매매 일지',market:'시장 분석',study:'투자 공부',review:'투자 복기',memo:'자유 메모',dividend:'배당·현금흐름',psychology:'투자 심리'};
export function buildNoteList({records,query='',category=null,page=1,syntheticOnly=false}={}){
 const lock={researchOnly:true,providerCalls:0,storageAuthorized:false};
 const wait=reason=>({...lock,status:'WAIT',reason});
 if(syntheticOnly!==true||!Array.isArray(records)||records.length>1000||typeof query!=='string'||query.length>120||!Number.isSafeInteger(page)||page<1||page>50||(category!==null&&!Object.hasOwn(labels,category)))return wait('INPUT');
 const ids=new Set(),items=[];
 for(const r of records){
 const v=prepareNote(r?.note);
 if(v.status!=='NOTE_DRAFT_READY'||!isDeepStrictEqual(v.note,r.note)||!Number.isSafeInteger(r.revision)||r.revision<1||ids.has(v.note.id))return wait('RECORD');
 ids.add(v.note.id);
 const n=v.note;
 if(category!==null&&n.category!==category)continue;
 if(![n.title,n.body,n.instrumentId??''].some(s=>s.toLowerCase().includes(query.trim().toLowerCase())))continue;
 items.push({id:n.id,title:n.title,category:n.category,categoryLabel:labels[n.category],instrumentId:n.instrumentId,createdAt:n.createdAt,revision:r.revision});
 }
 items.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));
 return {...lock,status:'NOTE_LIST_READY',total:items.length,page,pageSize:20,items:items.slice((page-1)*20,page*20)};
}

