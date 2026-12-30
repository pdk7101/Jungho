// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic offline research.
import {randomBytes,scryptSync,createCipheriv,createDecipheriv} from 'node:crypto';
import {reviewTrashEnvelope} from './note-trash-backup-envelope.mjs';
const lock={researchOnly:true,providerCalls:0,storageAuthorized:false};
const wait=reason=>({...lock,status:'WAIT',reason});
const aad=Buffer.from('IEUM_TRASH_NOTE_ENCRYPTED_V1');
const valid=p=>typeof p==='string'&&p.length>=12&&Buffer.byteLength(p)<=1024;
const derive=(p,s)=>scryptSync(p,s,32,{N:32768,r:8,p:1,maxmem:67108864});
const hex=(s,n)=>typeof s==='string'&&s.length===n*2&&/^[0-9a-f]+$/.test(s);
export function encryptTrashBackup({payload,digest,password,syntheticOnly=false}={}){
 if(syntheticOnly!==true||!valid(password))return wait('INPUT');
 const v=reviewTrashEnvelope({payload,digest,syntheticOnly});
 if(v.status!=='TRASH_ENVELOPE_REVIEW_READY')return wait(v.reason);
 let key;
 try{
 const salt=randomBytes(16),iv=randomBytes(12);key=derive(password,salt);
 const cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad);
 const data=Buffer.concat([cipher.update(JSON.stringify({payload,digest}),'utf8'),cipher.final()]);
 return {...lock,status:'ENCRYPTED_BACKUP_READY',envelope:{format:aad.toString(),salt:salt.toString('hex'),iv:iv.toString('hex'),tag:cipher.getAuthTag().toString('hex'),data:data.toString('base64')}};
 }catch{return wait('ENCRYPT_BLOCKED')}finally{key?.fill(0)}
}
export function decryptTrashBackup({envelope:e,password,syntheticOnly=false}={}){
 if(syntheticOnly!==true||!valid(password)||!e||e.format!==aad.toString()||Object.keys(e).length!==5||!hex(e.salt,16)||!hex(e.iv,12)||!hex(e.tag,16)||typeof e.data!=='string'||e.data.length>172000000)return wait('INPUT');
 let key;
 try{
 const data=Buffer.from(e.data,'base64');if(data.toString('base64')!==e.data)return wait('FORMAT');
 key=derive(password,Buffer.from(e.salt,'hex'));
 const cipher=createDecipheriv('aes-256-gcm',key,Buffer.from(e.iv,'hex'));cipher.setAAD(aad);cipher.setAuthTag(Buffer.from(e.tag,'hex'));
 const p=JSON.parse(Buffer.concat([cipher.update(data),cipher.final()]).toString('utf8'));
 const v=reviewTrashEnvelope({payload:p.payload,digest:p.digest,syntheticOnly});
 if(v.status!=='TRASH_ENVELOPE_REVIEW_READY')return wait('INVALID_BACKUP');
 return {...lock,status:'DECRYPTED_BACKUP_READY',payload:p.payload,digest:p.digest,count:v.count};
 }catch{return wait('DECRYPT_BLOCKED')}finally{key?.fill(0)}
}
