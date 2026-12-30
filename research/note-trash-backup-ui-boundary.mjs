// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local backup UI boundary, no network.
import {DatabaseSync} from 'node:sqlite';
import {exportTrashBackup} from './note-trash-backup-export.mjs';
import {encryptTrashBackup,decryptTrashBackup} from './note-trash-backup-crypto.mjs';
import {restoreTrashBackup} from './note-trash-backup-restore.mjs';
const wait=reason=>({status:'WAIT',reason,providerCalls:0,storageAuthorized:false});
export function createBackupUIBoundary(db,{sandboxAuthorized,syntheticOnly}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true||syntheticOnly!==true)throw Error('SANDBOX_REQUIRED');
 const flags={sandboxAuthorized:true,syntheticOnly:true};
 return Object.freeze({
 exportEncrypted({password,confirmed}={}){
 if(confirmed!==true||db.isTransaction)return wait('CONFIRMATION');
 const p=exportTrashBackup(db,flags);if(p.status!=='TRASH_ENVELOPE_READY')return p;
 return encryptTrashBackup({...p,password,...flags});
 },
 inspectEncrypted({envelope,password}={}){
 const p=decryptTrashBackup({envelope,password,...flags});if(p.status!=='DECRYPTED_BACKUP_READY')return wait('BACKUP_REJECTED');
 return {status:'BACKUP_REVIEW_READY',count:p.count,providerCalls:0,storageAuthorized:false};
 },
 restoreEncrypted({envelope,password,confirmed}={}){
 if(confirmed!==true||db.isTransaction)return wait('CONFIRMATION');
 const p=decryptTrashBackup({envelope,password,...flags});if(p.status!=='DECRYPTED_BACKUP_READY')return wait('BACKUP_REJECTED');
 return restoreTrashBackup(db,{...p,...flags});
 }
 });
}
