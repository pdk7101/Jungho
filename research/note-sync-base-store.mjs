// IEUM INVEST — 박정호 / AI 보조 이음. Synthetic IndexedDB common-base store.
export async function openCommonBaseStore({indexedDB,codec,syntheticOnly=false}={}){
 if(syntheticOnly!==true||!indexedDB||!codec)throw Error('BASE_STORE_CONFIG');
 const db=await new Promise((resolve,reject)=>{
 const r=indexedDB.open('ieum-note-sync-base-research-v1',1);
 r.onupgradeneeded=()=>r.result.createObjectStore('bases',{keyPath:'locator'});
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('BLOCKED'));
 });
 const run=(mode,fn)=>new Promise((resolve,reject)=>{
 const tx=db.transaction('bases',mode),s=tx.objectStore('bases');let result;
 tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error??Error('STALE_BASE'));tx.onerror=()=>reject(tx.error);
 fn(s,v=>{result=v},()=>tx.abort());
 });
 return Object.freeze({
 async save({candidate,expectedGeneration}){
 if(!Number.isSafeInteger(expectedGeneration)||expectedGeneration<0||expectedGeneration>=Number.MAX_SAFE_INTEGER)throw Error('GENERATION');
 const row=await codec.seal({candidate,generation:expectedGeneration+1});
 await run('readwrite',(s,done,abort)=>{
 const r=s.get(row.locator);r.onsuccess=()=>{if((r.result?.generation??0)!==expectedGeneration){abort();return;}s.put(row);done(true);};
 });
 return {status:'SYNTHETIC_BASE_SAVED',generation:row.generation,writeAuthorized:false};
 },
 async read({id,locator,generation}){
 const row=await run('readonly',(s,done)=>{const r=s.get(locator);r.onsuccess=()=>done(r.result);});
 if(!row)throw Error('MISSING_BASE');
 return codec.open({id,generation,row});
 },
 close(){db.close();}
 });
}
