// IEUM INVEST — 박정호 / AI 보조 이음. Synthetic request planning; no transport.
import {planJournalDelta} from './note-sync-plan.mjs';
import {prepareNote} from './invest-note.mjs';
export function planJournalSaveRequests({entries,syntheticOnly=false}={}){
 const wait=()=>({status:'WAIT',researchOnly:true,writeAuthorized:false,requests:[]});
 if(syntheticOnly!==true)return wait();
 const plan=planJournalDelta({entries,syntheticOnly:true});
 if(plan.status!=='DELTA_PLAN_READY')return wait();
 const byId=new Map(entries.map(e=>[e.id,e])),requests=[];
 for(const [direction,ids] of [['upload',plan.upload],['download',plan.download]]){
  for(const id of ids){
   const e=byId.get(id),source=direction==='upload'?e.local:e.remote,target=direction==='upload'?e.remote:e.local;
   const v=prepareNote(source.note);
   if(v.status!=='NOTE_DRAFT_READY'||v.note.createdAt!==target.note.createdAt)return wait();
   requests.push({id,direction,request:{action:'save',args:{note:v.note,expectedRevision:target.revision,expectedLifecycleRevision:target.lifecycle.revision}}});
  }
 }
 return {status:'SAVE_PLAN_READY',researchOnly:true,writeAuthorized:false,requests,review:plan.review};
}
