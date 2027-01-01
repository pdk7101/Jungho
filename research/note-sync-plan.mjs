// IEUM INVEST — 박정호 / AI 보조 이음. Synthetic planning only.
import {prepareNote} from './invest-note.mjs';
import {compareJournalCopies,compareJournalLifecycle} from './note-sync-conflict.mjs';
export function planJournalDelta({entries,syntheticOnly=false}={}){
 const wait=()=>({status:'WAIT',researchOnly:true,writeAuthorized:false,upload:[],download:[],review:[],unchanged:0});
 if(syntheticOnly!==true||!Array.isArray(entries)||entries.length>1000)return wait();
 const out={...wait(),status:'DELTA_PLAN_READY'},seen=new Set();
 for(const e of entries){
  if(!e||typeof e.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(e.id)||seen.has(e.id))return wait();
  seen.add(e.id);
  const copies=[e.local,e.remote,e.base];
  if(copies.some(c=>c!==null&&(!c||c.note?.id!==e.id||c.lifecycle?.id!==e.id||!Number.isSafeInteger(c.lifecycle.revision)||c.lifecycle.revision<1)))return wait();
  if(e.base===null&&((e.local===null)!==(e.remote===null))){
   const source=e.local??e.remote;
   const fresh=source.revision===1&&source.lifecycle.revision===1&&source.lifecycle.status==='ACTIVE'&&source.lifecycle.deletedAt===null&&source.lifecycle.changedAt===source.note.createdAt&&prepareNote(source.note).status==='NOTE_DRAFT_READY';
   out.review.push({id:e.id,reason:fresh?'REVIEW_NEW_RECORD':'REVIEW_MISSING_COPY'});continue;
  }
  const life=compareJournalLifecycle({local:e.local?.lifecycle,remote:e.remote?.lifecycle,base:e.base?.lifecycle,syntheticOnly:true});
  if(life.decision!=='COMPARE_CONTENT'||copies.some(c=>c?.lifecycle.status!=='ACTIVE')){
   out.review.push({id:e.id,reason:life.decision==='COMPARE_CONTENT'?'REVIEW_NON_ACTIVE':life.decision});continue;
  }
  const {decision}=compareJournalCopies({local:e.local,remote:e.remote,base:e.base,syntheticOnly:true});
  if(decision==='LOCAL_CHANGED')out.upload.push(e.id);
  else if(decision==='REMOTE_CHANGED')out.download.push(e.id);
  else if(decision==='UNCHANGED')out.unchanged++;
  else out.review.push({id:e.id,reason:decision});
 }
 return out;
}
