// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic offline research.
import {prepareNote} from './invest-note.mjs';
import {isDeepStrictEqual} from 'node:util';
export function selectNoteDetail({records,id,revision,syntheticOnly=false}={}){
 const lock={researchOnly:true,providerCalls:0,storageAuthorized:false};
 const wait=reason=>({...lock,status:'WAIT',reason});
 if(syntheticOnly!==true||!Array.isArray(records)||records.length>1000||typeof id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(id)||!Number.isSafeInteger(revision)||revision<1)return wait('INPUT');
 const matches=records.filter(r=>r?.note?.id===id);
 if(matches.length!==1)return wait('MISSING_OR_DUPLICATE');
 const r=matches[0],v=prepareNote(r.note);
 if(v.status!=='NOTE_DRAFT_READY'||!isDeepStrictEqual(v.note,r.note))return wait('RECORD');
 if(r.revision!==revision)return wait('STALE_REVISION');
 return {...lock,status:'NOTE_DETAIL_READY',note:v.note,revision};
}
