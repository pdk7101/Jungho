// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic browser research only.
// Distinct format; never interpreted as the existing SQLite/scrypt backup.
const researchFormat='IEUM_LOCAL_NOTE_ENCRYPTED_V1',personalFormat='IEUM_PERSONAL_NOTE_ENCRYPTED_V1',iterations=600000,max=32*1024*1024;
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const bytes=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
const wait=()=>({status:'WAIT',reason:'CRYPTO_BLOCKED'});
const valid=p=>typeof p==='string'&&p.length>=12&&p.length<=256;
async function key(password,salt){
 const raw=enc.encode(password);
 try{const material=await crypto.subtle.importKey('raw',raw,'PBKDF2',false,['deriveKey']);return await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}finally{raw.fill(0)}
}
export async function encryptLocalSnapshot({payload,password,syntheticOnly=false,personalOnly=false}={}){
 const format=syntheticOnly===true&&personalOnly===false?researchFormat:personalOnly===true&&syntheticOnly===false?personalFormat:null;
 if(!format||!valid(password)||!payload)return wait();
 let plain;
 try{
 plain=enc.encode(JSON.stringify(payload));if(plain.length>max)return wait();
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(format),tagLength:128},await key(password,salt),plain));
 return {status:'LOCAL_ENCRYPTED_READY',envelope:{format,salt:hex(salt),iv:hex(iv),data:hex(cipher)}};
 }catch{return wait()}finally{plain?.fill(0)}
}
export async function decryptLocalSnapshot({envelope:e,password,syntheticOnly=false,personalOnly=false}={}){
 const format=syntheticOnly===true&&personalOnly===false?researchFormat:personalOnly===true&&syntheticOnly===false?personalFormat:null;
 if(!format||!valid(password)||!e||Object.keys(e).sort().join(',')!=='data,format,iv,salt'||e.format!==format||typeof e.salt!=='string'||!/^[0-9a-f]{32}$/.test(e.salt)||typeof e.iv!=='string'||!/^[0-9a-f]{24}$/.test(e.iv)||typeof e.data!=='string'||e.data.length<34||e.data.length>(max+16)*2||e.data.length%2||!/^[0-9a-f]+$/.test(e.data))return wait();
 let plain;
 try{
 plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(e.iv),additionalData:enc.encode(format),tagLength:128},await key(password,bytes(e.salt)),bytes(e.data)));
 return {status:'LOCAL_DECRYPTED_READY',payload:JSON.parse(dec.decode(plain))};
 }catch{return wait()}finally{plain?.fill(0)}
}
