// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic offline backup envelope.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {prepareNote} from './invest-note.mjs';
import {prepareNoteSnapshot} from './invest-note-snapshot.mjs';
const lock={researchOnly:true,providerCalls:0,storageAuthorized:false};
const wait=reason=>({...lock,status:'WAIT',reason});
const hash=s=>createHash('sha256').update(s).digest('hex');
const iso=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
export function prepareNoteBackup({records,syntheticOnly=false}={}){
 if(syntheticOnly!==true||!Array.isArray(records)||records.length>1000)return wait('INPUT');
 const sorted=[...records].sort((a,b)=>String(a?.note?.id).localeCompare(String(b?.note?.id))||a?.revision-b?.revision);
 const prior=new Map(),out=[];
 for(const r of sorted){
  const n=r?.note,s=r?.snapshot,v=prepareNote(n);
  if(v.status!=='NOTE_DRAFT_READY'||!isDeepStrictEqual(v.note,n)||!Number.isSafeInteger(r.revision)||r.revision<1||!iso(r.observedAt)||!s||s.syntheticOnly!==true)return wait('RECORD');
  const p=prior.get(n.id);
  if(p?(r.revision!==p.revision+1||n.createdAt!==p.note.createdAt||n.instrumentId!==p.note.instrumentId||r.observedAt<=p.observedAt||s.decision?.asOf<=p.observedAt):(r.revision!==1||r.observedAt!==n.createdAt))return wait('HISTORY');
  const common={instrumentId:n.instrumentId,syntheticOnly:true};
  const q=prepareNoteSnapshot({note:{...n,createdAt:r.observedAt},quote:{...s.quote,...common,currency:s.currency,final:true},position:{...s.position,...common,currency:s.currency},decision:{...s.decision,...common,quoteAsOf:s.quote?.asOf}});
  if(q.status!=='NOTE_SNAPSHOT_READY'||!isDeepStrictEqual(q.snapshot,s))return wait('SNAPSHOT');
  const row={note:v.note,revision:r.revision,observedAt:r.observedAt,snapshot:q.snapshot};out.push(row);prior.set(n.id,row);
 }
 const payload=JSON.stringify({version:1,syntheticOnly:true,records:out});
 if(Buffer.byteLength(payload)>32000000)return wait('SIZE');
 return {...lock,status:'BACKUP_READY',payload,digest:hash(payload),count:out.length};
}
export function reviewNoteBackup({payload,digest,syntheticOnly=false}={}){
 if(syntheticOnly!==true||typeof payload!=='string'||Buffer.byteLength(payload)>32000000||typeof digest!=='string'||hash(payload)!==digest)return wait('INTEGRITY');
 try{
 const p=JSON.parse(payload),r=prepareNoteBackup({records:p.records,syntheticOnly:p.syntheticOnly});
 if(r.status!=='BACKUP_READY'||r.payload!==payload)return wait('FORMAT');
 return {...lock,status:'BACKUP_REVIEW_READY',count:r.count,records:p.records};
 }catch{return wait('FORMAT')}
}
