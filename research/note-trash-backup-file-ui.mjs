// IEUM INVEST — 박정호 / AI assistance 이음. Browser-compatible encrypted file format boundary.
const FORMAT='IEUM_TRASH_NOTE_ENCRYPTED_V1';
const MAX=172001000;
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[0-9a-f]+$/.test(v);
export function validateEncryptedFileEnvelope(e){
 return !!e&&typeof e==='object'&&!Array.isArray(e)&&Object.keys(e).length===5&&e.format===FORMAT&&hex(e.salt,32)&&hex(e.iv,24)&&hex(e.tag,32)&&typeof e.data==='string'&&e.data.length>0&&e.data.length<=172000000&&e.data.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(e.data);
}
export function prepareEncryptedDownload(envelope,{syntheticOnly}={}){
 if(syntheticOnly!==true||!validateEncryptedFileEnvelope(envelope))return {status:'WAIT'};
 const text=JSON.stringify(envelope);if(text.length>MAX)return {status:'WAIT'};
 return {status:'DOWNLOAD_READY',filename:'ieum-invest-backup.ieum-trash.enc',mime:'application/json',text};
}
export async function readEncryptedSelection(file,{syntheticOnly}={}){
 if(syntheticOnly!==true||!file||typeof file.name!=='string'||!file.name.endsWith('.ieum-trash.enc')||!Number.isSafeInteger(file.size)||file.size<1||file.size>MAX||typeof file.text!=='function')return {status:'WAIT'};
 try{const text=await file.text();if(typeof text!=='string'||text.length>MAX)return {status:'WAIT'};const envelope=JSON.parse(text);return validateEncryptedFileEnvelope(envelope)?{status:'FILE_FORMAT_READY',envelope}:{status:'WAIT'}}catch{return {status:'WAIT'}}
}
