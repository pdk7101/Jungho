// IEUM INVEST — 박정호 / AI 보조 이음. Synthetic comparison only.
import {prepareNote} from './invest-note.mjs';
const canonical=n=>JSON.stringify([n.id,n.category,n.title,n.body,n.createdAt,n.instrumentId??null]);
export function compareJournalCopies({local,remote,base,syntheticOnly=false}={}){
 const result=decision=>Object.freeze({decision,researchOnly:true,writeAuthorized:false});
 if(syntheticOnly!==true)return result('WAIT');
 const validate=v=>{
 if(v===null)return null;
 if(!v||v.deletedAt||!Number.isSafeInteger(v.revision)||v.revision<1)return undefined;
 const p=prepareNote(v.note);return p.status==='NOTE_DRAFT_READY'?p.note:undefined;
 };
 const l=validate(local),r=validate(remote),b=validate(base);
 if([l,r,b].includes(undefined))return result('WAIT');
 const ids=new Set([l,r,b].filter(Boolean).map(n=>n.id));
 if(ids.size>1)return result('WAIT');
 const eq=(x,y)=>x===null||y===null?x===y:canonical(x)===canonical(y);
 if(eq(l,r))return result('UNCHANGED');
 if(!l||!r)return result('REVIEW_MISSING_COPY');
 if(!b)return result('REVIEW_NO_BASE');
 if(eq(l,b))return result('REMOTE_CHANGED');
 if(eq(r,b))return result('LOCAL_CHANGED');
 return result('REVIEW_CONFLICT');
}
