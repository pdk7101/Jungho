// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic UI client; injected transport only.
import {prepareEncryptedDownload,readEncryptedSelection} from './note-trash-backup-file-ui.mjs';
const wait=reason=>({status:'WAIT',reason});
export function createBackupUIClient({send,syntheticOnly=false,personalOnly=false,fileCodec={prepareEncryptedDownload,readEncryptedSelection}}={}){
 if(!((syntheticOnly===true&&personalOnly===false)||(personalOnly===true&&syntheticOnly===false))||typeof send!=='function'||typeof fileCodec?.prepareEncryptedDownload!=='function'||typeof fileCodec?.readEncryptedSelection!=='function')throw Error('SYNTHETIC_REQUIRED');
 let busy=false;
 async function run(fn){if(busy)return wait('BUSY');busy=true;try{return await fn()}catch{return wait('BACKUP_FAILED')}finally{busy=false}}
 const valid=p=>typeof p==='string'&&p.length>=12&&p.length<=256;
 return Object.freeze({
 download:({password,confirmed}={})=>run(async()=>{if(!valid(password)||confirmed!==true)return wait('INPUT');const r=await send({action:'exportEncrypted',args:{password,confirmed:true}});return r.status==='ENCRYPTED_BACKUP_READY'?fileCodec.prepareEncryptedDownload(r.envelope,{syntheticOnly,personalOnly}):wait('BACKUP_FAILED')}),
 inspect:({file,password}={})=>run(async()=>{if(!valid(password))return wait('INPUT');const f=await fileCodec.readEncryptedSelection(file,{syntheticOnly,personalOnly});if(f.status!=='FILE_FORMAT_READY')return wait('FILE');const r=await send({action:'inspectEncrypted',args:{envelope:f.envelope,password}});return r.status==='BACKUP_REVIEW_READY'&&Number.isSafeInteger(r.count)&&r.count>=0?{status:r.status,count:r.count}:wait('BACKUP_REJECTED')}),
 restore:({file,password,confirmed}={})=>run(async()=>{if(!valid(password)||confirmed!==true)return wait('INPUT');const f=await fileCodec.readEncryptedSelection(file,{syntheticOnly,personalOnly});if(f.status!=='FILE_FORMAT_READY')return wait('FILE');const r=await send({action:'restoreEncrypted',args:{envelope:f.envelope,password,confirmed:true}});return r.status==='TRASH_RESTORE_READY'?{status:r.status}:wait('RESTORE_REJECTED')})
 });
}
