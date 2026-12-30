// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic advisory only.
import {prepareNote} from './invest-note.mjs';
export function prepareNoteSnapshot({note,quote,position,decision}={}){
 const locked={providerCalls:0,storageAuthorized:false,researchOnly:true};
 const wait=reason=>({...locked,status:'WAIT',reason});
 const draft=prepareNote(note);
 if(draft.status!=='NOTE_DRAFT_READY'||!draft.note.instrumentId)return wait('NOTE');
 const id=draft.note.instrumentId,currency=id.startsWith('KR:')?'KRW':'USD';
 const iso=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
 const decimal=s=>typeof s==='string'&&/^(0|[1-9][0-9]{0,14})(\.[0-9]{1,12})?$/.test(s);
 const positive=s=>decimal(s)&&/[1-9]/.test(s);
 if(!quote||!position||!decision||[quote,position,decision].some(x=>x.instrumentId!==id||x.syntheticOnly!==true||!iso(x.asOf)||x.asOf>draft.note.createdAt))return wait('SCOPE_OR_TIME');
 if(quote.currency!==currency||position.currency!==currency||!positive(quote.close)||!positive(position.averagePrice)||!positive(position.quantity)||quote.final!==true)return wait('PRICE_OR_POSITION');
 if(typeof position.accountId!=='string'||!/^[a-z0-9-]{1,64}$/.test(position.accountId))return wait('ACCOUNT');
 if(!['BUY','HOLD','STOP'].includes(decision.signal)||typeof decision.reason!=='string'||!decision.reason.trim()||decision.reason.length>4000||decision.quoteAsOf!==quote.asOf||decision.asOf<quote.asOf)return wait('DECISION');
 return {...locked,status:'NOTE_SNAPSHOT_READY',snapshot:{noteId:draft.note.id,instrumentId:id,currency,recordedAt:draft.note.createdAt,quote:{close:quote.close,asOf:quote.asOf},position:{accountId:position.accountId,averagePrice:position.averagePrice,quantity:position.quantity,asOf:position.asOf},decision:{signal:decision.signal,reason:decision.reason,asOf:decision.asOf},syntheticOnly:true}};
}
