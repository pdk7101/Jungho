// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local backup adapter.
import {createBackupUIClient} from './note-trash-backup-ui-client.mjs';
import {captureLocalSnapshot} from './note-local-backup-snapshot.mjs';
import {encryptLocalSnapshot,decryptLocalSnapshot} from './note-local-backup-crypto.mjs';
import {reviewLocalSnapshot,restoreLocalEncrypted} from './note-local-backup-restore.mjs';
const max=2*(32*1024*1024+16)+1024, suffix='.ieum-local.enc';
const wait=()=>({status:'WAIT'});
const valid=e=>e&&Object.keys(e).sort().join(',')==='data,format,iv,salt'&&e.format==='IEUM_LOCAL_NOTE_ENCRYPTED_V1'&&typeof e.salt==='string'&&/^[0-9a-f]{32}$/.test(e.salt)&&typeof e.iv==='string'&&/^[0-9a-f]{24}$/.test(e.iv)&&typeof e.data==='string'&&e.data.length>=34&&e.data.length<=max-1024&&e.data.length%2===0&&/^[0-9a-f]+$/.test(e.data);
const fileCodec={
 prepareEncryptedDownload(e,{syntheticOnly}={}){return syntheticOnly===true&&valid(e)?{status:'DOWNLOAD_READY',filename:'ieum-invest-backup'+suffix,mime:'application/json',text:JSON.stringify(e)}:wait()},
 async readEncryptedSelection(file,{syntheticOnly}={}){try{if(syntheticOnly!==true||!file?.name?.endsWith(suffix)||!Number.isSafeInteger(file.size)||file.size<1||file.size>max)return wait();const text=await file.text();if(text.length>max)return wait();const envelope=JSON.parse(text);return valid(envelope)?{status:'FILE_FORMAT_READY',envelope}:wait()}catch{return wait()}}
};
export function createLocalBackupClient(db,{syntheticOnly=false}={}){
 if(syntheticOnly!==true)throw Error('SYNTHETIC_REQUIRED');
 return createBackupUIClient({syntheticOnly:true,fileCodec,send:async({action,args})=>{
 const flags={syntheticOnly:true};
 if(action==='exportEncrypted'){
 const s=await captureLocalSnapshot(db,flags);if(s.status!=='LOCAL_SNAPSHOT_READY'||reviewLocalSnapshot(s.payload).status!=='LOCAL_SNAPSHOT_REVIEWED')return wait();
 const e=await encryptLocalSnapshot({...flags,payload:s.payload,password:args.password});return e.status==='LOCAL_ENCRYPTED_READY'?{status:'ENCRYPTED_BACKUP_READY',envelope:e.envelope}:wait();
 }
 if(action==='inspectEncrypted'){const d=await decryptLocalSnapshot({...flags,...args});if(d.status!=='LOCAL_DECRYPTED_READY')return wait();const r=reviewLocalSnapshot(d.payload);return r.status==='LOCAL_SNAPSHOT_REVIEWED'?{status:'BACKUP_REVIEW_READY',count:r.count}:wait()}
 if(action==='restoreEncrypted'){const r=await restoreLocalEncrypted(db,{...flags,...args});return r.status==='LOCAL_BACKUP_RESTORED'?{status:'TRASH_RESTORE_READY'}:wait()}
 return wait();
 }});
}
