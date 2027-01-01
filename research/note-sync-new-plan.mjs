// IEUM INVEST — 박정호 / AI 보조 이음. Explicit synthetic creation request only.
import {planJournalDelta} from './note-sync-plan.mjs';
import {prepareNote} from './invest-note.mjs';
export function planConfirmedNewJournal({entry,confirmation,syntheticOnly=false}={}){
 const wait=()=>({status:'WAIT',researchOnly:true,writeAuthorized:false});
 if(syntheticOnly!==true||!entry)return wait();
 const plan=planJournalDelta({entries:[entry],syntheticOnly:true});
 if(plan.status!=='DELTA_PLAN_READY'||plan.review[0]?.reason!=='REVIEW_NEW_RECORD')return wait();
 const direction=entry.local?'upload':'download',source=entry.local??entry.remote;
 const note=prepareNote(source.note).note;
 if(confirmation?.confirmed!==true||confirmation.id!==entry.id||confirmation.direction!==direction||confirmation.sourceRevision!==source.revision||JSON.stringify(confirmation.note)!==JSON.stringify(note))return wait();
 return {status:'NEW_SAVE_PLAN_READY',researchOnly:true,writeAuthorized:false,direction,request:{action:'save',args:{note,expectedRevision:0}}};
}
