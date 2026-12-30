// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic offline research.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {prepareNote} from './invest-note.mjs';
const lock={researchOnly:true,providerCalls:0,storageAuthorized:false};
const wait=reason=>({...lock,status:'WAIT',reason});
const hash=s=>createHash('sha256').update(s).digest('hex');
export function prepareUntimedBackup({records,syntheticOnly=false}={}){
 if(syntheticOnly!==true||!Array.isArray(records)||records.length>1000)return wait('INPUT');
 const out=[],prior=new Map();
 for(const r of [...records].sort((a,b)=>String(a?.note?.id).localeCompare(String(b?.note?.id))||a?.revision-b?.revision)){
 const v=prepareNote(r?.note);
 if(v.status!=='NOTE_DRAFT_READY'||!isDeepStrictEqual(v.note,r.note)||!Number.isSafeInteger(r.revision)||r.revision<1||Object.keys(r).length!==2)return wait('RECORD');
 const p=prior.get(v.note.id);
 if(p&&(r.revision!==p.revision+1||v.note.createdAt!==p.note.createdAt))return wait('HISTORY');
 const row={note:v.note,revision:r.revision};out.push(row);prior.set(v.note.id,row);
 }
 const payload=JSON.stringify({format:'IEUM_UNTIMED_NOTE_V1',syntheticOnly:true,records:out});
 if(Buffer.byteLength(payload)>32000000)return wait('SIZE');
 return {...lock,status:'UNTIMED_BACKUP_READY',payload,digest:hash(payload),count:out.length};
}
export function reviewUntimedBackup({payload,digest,syntheticOnly=false}={}){
 if(syntheticOnly!==true||typeof payload!=='string'||Buffer.byteLength(payload)>32000000||hash(payload)!==digest)return wait('INTEGRITY');
 try{const p=JSON.parse(payload),r=prepareUntimedBackup(p);
 if(r.status!=='UNTIMED_BACKUP_READY'||r.payload!==payload)return wait('FORMAT');
 return {...lock,status:'UNTIMED_REVIEW_READY',records:p.records,count:r.count};
 }catch{return wait('FORMAT')}
}
