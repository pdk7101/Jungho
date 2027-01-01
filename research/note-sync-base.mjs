// IEUM INVEST — 박정호 / AI 보조 이음. Synthetic common-base candidate, no persistence.
import {prepareNote} from './invest-note.mjs';
export function confirmJournalCommonBase({local,remote,syntheticOnly=false}={}){
 const wait=()=>({status:'WAIT',researchOnly:true,writeAuthorized:false});
 if(syntheticOnly!==true)return wait();
 const normalize=x=>{
  if(!x||!Number.isSafeInteger(x.revision)||x.revision<1||!Number.isSafeInteger(x.lifecycleRevision)||x.lifecycleRevision<1||x.deletedAt!==null||x.status!=='NOTE_DETAIL_READY')return null;
  const p=prepareNote(x.note);
  return p.status==='NOTE_DRAFT_READY'?p.note:null;
 };
 const l=normalize(local),r=normalize(remote);
 if(!l||!r||JSON.stringify(l)!==JSON.stringify(r))return wait();
 return {status:'COMMON_BASE_CANDIDATE',researchOnly:true,writeAuthorized:false,base:{note:l,localRevision:local.revision,remoteRevision:remote.revision,localLifecycleRevision:local.lifecycleRevision,remoteLifecycleRevision:remote.lifecycleRevision}};
}
