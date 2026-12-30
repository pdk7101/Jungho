// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic research.
import {createHash} from 'node:crypto';
import {prepareUntimedBackup,reviewUntimedBackup} from './note-backup-untimed.mjs';
import {prepareNoteBackup,reviewNoteBackup} from './note-backup-envelope.mjs';
const lock={researchOnly:true,providerCalls:0,storageAuthorized:false};
const wait=reason=>({...lock,status:'WAIT',reason});
const hash=s=>createHash('sha256').update(s).digest('hex');
export function prepareMixedBackup({untimed,timed,syntheticOnly=false}={}){
 if(syntheticOnly!==true||!Array.isArray(untimed)||!Array.isArray(timed)||untimed.length+timed.length>1000)return wait('INPUT');
 const a=prepareUntimedBackup({records:untimed,syntheticOnly:true}),b=prepareNoteBackup({records:timed,syntheticOnly:true});
 if(a.status!=='UNTIMED_BACKUP_READY'||b.status!=='BACKUP_READY')return wait('COMPONENT');
 const ids=new Set(untimed.map(r=>r.note.id));
 if(timed.some(r=>ids.has(r.note.id)))return wait('OVERLAP');
 const payload=JSON.stringify({format:'IEUM_MIXED_NOTE_V1',syntheticOnly:true,untimed:{payload:a.payload,digest:a.digest},timed:{payload:b.payload,digest:b.digest}});
 if(Buffer.byteLength(payload)>32000000)return wait('SIZE');
 return {...lock,status:'MIXED_BACKUP_READY',payload,digest:hash(payload),count:a.count+b.count};
}
export function reviewMixedBackup({payload,digest,syntheticOnly=false}={}){
 if(syntheticOnly!==true||typeof payload!=='string'||Buffer.byteLength(payload)>32000000||hash(payload)!==digest)return wait('INTEGRITY');
 try{const p=JSON.parse(payload);
 const a=reviewUntimedBackup({...p.untimed,syntheticOnly:true}),b=reviewNoteBackup({...p.timed,syntheticOnly:true});
 if(a.status!=='UNTIMED_REVIEW_READY'||b.status!=='BACKUP_REVIEW_READY')return wait('COMPONENT');
 const r=prepareMixedBackup({untimed:a.records,timed:b.records,syntheticOnly:true});
 if(r.status!=='MIXED_BACKUP_READY'||r.payload!==payload)return wait('FORMAT');
 return {...lock,status:'MIXED_REVIEW_READY',untimed:a.records,timed:b.records,count:r.count};
 }catch{return wait('FORMAT')}
}
