// Web Crypto port of the verified incremental vault format IEUM_NOTE_INC_V1.
// Server-side independent key; no browser key derivation or provisioning.
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const e=v=>encoder.encode(v);
const valid=(v)=>Number.isSafeInteger(v)&&v>=0;
export async function createNoteCrypto(owner,key){return createCodec(owner,key,false)}
// Provision only seals the generation-zero owner ledger; no locator key is needed.
export async function createNoteProvisionCrypto(owner,key){
 const codec=await createCodec(owner,key,true);
 return Object.freeze({sealOwner(value){return codec.seal('owner','',0,value)}});
}
async function createCodec(owner,key,provisionOnly){
 if(typeof owner!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(owner)||!(key instanceof Uint8Array)||key.length!==32)throw Error('CRYPTO_CONFIGURATION');
 const base=await crypto.subtle.importKey('raw',key,'HKDF',false,['deriveKey']);
 const derive=(label,algorithm,usages)=>crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:e(owner),info:e('IEUM_NOTE_INC_V1:'+label)},base,algorithm,false,usages);
 const enc=await derive('encryption',{name:'AES-GCM',length:256},['encrypt','decrypt']);
 const index=provisionOnly?null:await derive('locator',{name:'HMAC',hash:'SHA-256',length:256},['sign']);
 const aad=(kind,loc,gen)=>{
  if(!['owner','head','revision'].includes(kind)||!valid(gen)||(kind==='owner'?loc!=='':typeof loc!=='string'||!/^[a-f0-9]{64}$/.test(loc)))throw Error('AAD');
  return e(JSON.stringify(['IEUM_NOTE_INC_V1',kind,owner,loc,gen]));
 };
 return Object.freeze({
  async locator(id){if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(id))throw Error('ID');return [...new Uint8Array(await crypto.subtle.sign('HMAC',index,e(id)))].map(n=>n.toString(16).padStart(2,'0')).join('')},
  async seal(kind,loc,gen,value){
   const plain=e(JSON.stringify(value));try{
    if(!plain.length||plain.length>1048576)throw Error('CAPACITY');
    const iv=crypto.getRandomValues(new Uint8Array(12)),out=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(kind,loc,gen),tagLength:128},enc,plain));
    return {iv,tag:out.slice(-16),data:out.slice(0,-16)};
   }finally{plain.fill(0)}
  },
  async open(kind,loc,gen,box){
   if(!box||box.iv?.length!==12||box.tag?.length!==16||!box.data?.length||box.data.length>1048576)throw Error('CIPHER_SHAPE');
   const data=new Uint8Array(box.data.length+16);data.set(box.data);data.set(box.tag,box.data.length);
   const plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:box.iv,additionalData:aad(kind,loc,gen),tagLength:128},enc,data));
   try{return JSON.parse(decoder.decode(plain))}finally{plain.fill(0)}
  }
 });
}
