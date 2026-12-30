// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local research only.
import {openSync,closeSync,writeFileSync,readSync,fstatSync,fsyncSync,linkSync,unlinkSync,mkdtempSync,rmdirSync,constants} from 'node:fs';
import {dirname,join} from 'node:path';
import {reviewNoteBackup} from './note-backup-envelope.mjs';
const lock={researchOnly:true,providerCalls:0,storageAuthorized:false};
const wait=reason=>({...lock,status:'WAIT',reason});
const max=64000000;
export function writeNoteBackupFile(path,{payload,digest,syntheticOnly=false,localFileAuthorized=false}={}){
 if(localFileAuthorized!==true||syntheticOnly!==true||typeof path!=='string'||!path.endsWith('.json'))return wait('AUTHORIZATION');
 const v=reviewNoteBackup({payload,digest,syntheticOnly});
 if(v.status!=='BACKUP_REVIEW_READY')return wait(v.reason);
 const data=JSON.stringify({format:'IEUM_NOTE_BACKUP_V1',payload,digest});
 if(Buffer.byteLength(data)>max)return wait('SIZE');
 let fd,dir,temp;
 try{
 dir=mkdtempSync(join(dirname(path),'.ieum-backup-'));temp=join(dir,'payload');
 fd=openSync(temp,'wx',0o600);writeFileSync(fd,data,{encoding:'utf8'});fsyncSync(fd);closeSync(fd);fd=undefined;
 linkSync(temp,path);
 return {...lock,status:'LOCAL_FILE_WRITTEN',count:v.count};
 }catch{return wait('WRITE_BLOCKED')}
 finally{if(fd!==undefined)try{closeSync(fd)}catch{}if(temp)try{unlinkSync(temp)}catch{}if(dir)try{rmdirSync(dir)}catch{}}
}
export function readNoteBackupFile(path,{syntheticOnly=false,localFileAuthorized=false}={}){
 if(localFileAuthorized!==true||syntheticOnly!==true||typeof path!=='string'||!path.endsWith('.json'))return wait('AUTHORIZATION');
 let fd;
 try{
 fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 const stat=fstatSync(fd);
 if(!stat.isFile()||stat.size>max)return wait('SIZE_OR_TYPE');
 const chunks=[];let total=0;
 while(true){const chunk=Buffer.allocUnsafe(Math.min(65536,max+1-total));const n=readSync(fd,chunk,0,chunk.length,null);if(!n)break;total+=n;if(total>max)return wait('SIZE');chunks.push(chunk.subarray(0,n))}
 const bytes=Buffer.concat(chunks,total);
 const data=JSON.parse(bytes.toString('utf8'));
 if(data.format!=='IEUM_NOTE_BACKUP_V1'||Object.keys(data).length!==3)return wait('FORMAT');
 const v=reviewNoteBackup({...data,syntheticOnly});
 if(v.status!=='BACKUP_REVIEW_READY')return wait(v.reason);
 return {...lock,status:'LOCAL_FILE_REVIEW_READY',payload:data.payload,digest:data.digest,count:v.count};
 }catch{return wait('READ_BLOCKED')}
 finally{if(fd!==undefined)closeSync(fd)}
}
