// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic research only.
const personalDatabases=new WeakSet();
export function permitsLocalNoteAccess(db,{syntheticOnly=false,personalOnly=false}={}){
 return personalOnly===true&&syntheticOnly===false?personalDatabases.has(db):syntheticOnly===true&&personalOnly===false&&!personalDatabases.has(db)&&/^ieum-note-research-[a-z0-9-]{1,64}$/.test(db?.name??'');
}
export function openLocalNoteDB({indexedDB,syntheticOnly=false,name='ieum-note-research-v1'}={}){
 if(syntheticOnly!==true||!indexedDB||!/^ieum-note-research-[a-z0-9-]{1,64}$/.test(name))return Promise.reject(Error('RESEARCH_ONLY'));
 return openNoteDatabase(indexedDB,name);
}
// Separate stable-origin personal database; never migrate synthetic records implicitly.
export function openPersonalNoteDB({indexedDB,origin,personalOnly=false}={}){
 if(personalOnly!==true||!indexedDB||origin!=='https://pdk7101.github.io'||globalThis.location?.origin!==origin)return Promise.reject(Error('PERSONAL_ORIGIN_REQUIRED'));
 return openNoteDatabase(indexedDB,'ieum-invest-personal-note-v1').then(db=>{personalDatabases.add(db);return db});
}
function openNoteDatabase(indexedDB,name){
 return new Promise((resolve,reject)=>{
 const request=indexedDB.open(name,1);let settled=false;
 const fail=()=>{settled=true;reject(Error('LOCAL_DB_OPEN_FAILED'))};
 request.onupgradeneeded=()=>{const db=request.result;db.createObjectStore('notes',{keyPath:'id'});db.createObjectStore('history',{keyPath:['id','revision']});db.createObjectStore('lifecycle',{keyPath:'id'})};
 request.onerror=fail;request.onblocked=fail;
 request.onsuccess=()=>{const db=request.result;if(settled){db.close();return}db.onversionchange=()=>db.close();resolve(db)};
 });
}
