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

 // Lifecycle comparison is advisory; no transition or write is performed.
export function compareJournalLifecycle({local,remote,base,syntheticOnly=false}={}){
 const result=decision=>Object.freeze({decision,researchOnly:true,writeAuthorized:false});
 const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
 const valid=x=>x&&/^[A-Za-z0-9_-]{1,80}$/.test(x.id)&&typeof x.id==='string'&&Number.isSafeInteger(x.revision)&&x.revision>=1&&iso(x.changedAt)&&['ACTIVE','TRASHED','PURGED'].includes(x.status)&&(x.status==='TRASHED'?x.deletedAt===x.changedAt:x.deletedAt===null);
 if(syntheticOnly!==true||![local,remote,base].every(valid)||local.id!==remote.id||local.id!==base.id)return result('WAIT');
 if([local,remote,base].some(x=>x.status==='PURGED'))return result('REVIEW_PURGED');
 if(local.status==='ACTIVE'&&remote.status==='ACTIVE'&&base.status==='ACTIVE')return result('COMPARE_CONTENT');
 if(local.status===remote.status&&local.status===base.status&&local.changedAt===remote.changedAt&&local.changedAt===base.changedAt)return result('COMPARE_CONTENT');
 return result('REVIEW_LIFECYCLE');
}
