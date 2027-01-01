// IEUM INVEST — 박정호 / AI 보조 이음.
// Isolated synthetic encrypted browser storage candidate. Not wired to production.
// Existing incremental codec/controller are reused; no D1 or network calls.
import {prepareNote} from '../invest-note.mjs';
import {encryptLocalSnapshot,decryptLocalSnapshot} from '../note-local-backup-crypto.mjs';
import {createNoteCrypto} from '../note-cloud/crypto.mjs';
import {createCloudNoteController} from '../note-cloud/controller.mjs';
import {MAX_EMPTY_TARGETS} from '../note-cloud/d1-storage.mjs';
const dbName='ieum-note-encrypted-research-v1', owner='local-vault-v1';
const stores=['ledger','heads','revisions'];
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('REQUEST'))});
const integer=(v,min=0)=>Number.isSafeInteger(v)&&v>=min;
const locOK=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const guard=ok=>{if(!ok)throw Error('VAULT_BLOCKED')};
const box=(v,limit=1048576)=>{
 guard(v?.iv instanceof Uint8Array&&v.iv.length===12&&v.tag instanceof Uint8Array&&v.tag.length===16&&v.data instanceof Uint8Array&&v.data.length>0&&v.data.length<=limit);
 return {iv:v.iv,tag:v.tag,data:v.data};
};
async function transaction(db,mode,fn){
 const tx=db.transaction(stores,mode);
 const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(Error('TRANSACTION_ABORTED'))});
 done.catch(()=>{});
 try{const result=await fn(...stores.map(n=>tx.objectStore(n)));await done;return result}
 catch(e){try{tx.abort()}catch{}await done.catch(()=>{});throw e}
}
function openDB(factory,create){
 return new Promise((resolve,reject)=>{
 const r=factory.open(dbName,1);let blocked=false;
 r.onupgradeneeded=()=>{if(!create){r.transaction.abort();return}
 const d=r.result;d.createObjectStore('ledger');d.createObjectStore('heads',{keyPath:'locator'});d.createObjectStore('revisions',{keyPath:['locator','revision']}).createIndex('byLocator','locator')};
 r.onerror=()=>reject(Error('DB_OPEN'));r.onblocked=()=>{blocked=true;reject(Error('DB_BLOCKED'))};
 r.onsuccess=()=>{const d=r.result;if(blocked){d.close();return}d.onversionchange=()=>d.close();resolve(d)};
 });
}
async function derive(password,salt){
 guard(typeof password==='string'&&password.length>=12&&password.length<=256&&salt instanceof Uint8Array&&salt.length===16);
 const raw=new TextEncoder().encode(password);let bits;
 try{const k=await crypto.subtle.importKey('raw',raw,'PBKDF2',false,['deriveBits']);
 bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},k,256));
 return await createNoteCrypto(owner,bits);
 }finally{raw.fill(0);bits?.fill(0)}
}
const getLedger=async s=>{const v=await req(s.get('owner'));guard(v&&integer(v.generation)&&v.salt instanceof Uint8Array&&v.salt.length===16);box(v);return v};
const history=(r,loc)=>req(r.index('byLocator').getAll(loc,1001));
function storage(db){
 const run=(mode,fn)=>transaction(db,mode,fn);
 async function change({expectedGeneration,ledger,targets}){
 guard(integer(expectedGeneration)&&integer(expectedGeneration+1)&&Array.isArray(targets)&&targets.length>0&&targets.length<=MAX_EMPTY_TARGETS&&new Set(targets.map(t=>t.locator)).size===targets.length);
 const next=box(ledger);
 return run('readwrite',async(l,h,r)=>{
 const old=await getLedger(l);guard(old.generation===expectedGeneration);
 for(const t of targets){
 const {locator,expectedHeadGeneration,head,appendRevision,purgeCount}=t;
 guard(locOK(locator)&&integer(expectedHeadGeneration)&&integer(expectedHeadGeneration+1)&&!(appendRevision&&purgeCount!==undefined)&&!(expectedHeadGeneration===0&&!appendRevision));
 const current=await req(h.get(locator));guard((current?.generation??0)===expectedHeadGeneration&&(!current||expectedHeadGeneration>0));
 const newHead={locator,generation:expectedHeadGeneration+1,...box(head,4096)};
 if(appendRevision){guard(integer(appendRevision.revision,1)&&(!current?appendRevision.revision===1:true));
 await req(r.add({locator,revision:appendRevision.revision,...box(appendRevision)}))}
 if(purgeCount!==undefined){guard(integer(purgeCount,1)&&purgeCount<=1000);const rows=await history(r,locator);guard(rows.length===purgeCount);for(const row of rows)await req(r.delete([locator,row.revision]))}
 await req(h.put(newHead));
 }
 await req(l.put({generation:expectedGeneration+1,salt:old.salt,...next},'owner'));
 return {generation:expectedGeneration+1};
 });
 }
 return Object.freeze({
 read:({locator,revision}={})=>run('readonly',async(l,h,r)=>{
 guard((locator===undefined||locOK(locator))&&(revision===undefined||locOK(locator)&&integer(revision,1)));
 return {ledger:await getLedger(l),head:locator===undefined?undefined:await req(h.get(locator)),revision:revision===undefined?undefined:await req(r.get([locator,revision]))}
 }),
 readHeads:()=>run('readonly',async(l,h)=>({ledger:await getLedger(l),heads:await req(h.getAll(undefined,1001))})),
 readHistory:locator=>run('readonly',async(l,h,r)=>{guard(locOK(locator));return {ledger:await getLedger(l),head:await req(h.get(locator)),revisions:await history(r,locator)}}),
 commit:({expectedGeneration,ledger,...t})=>change({expectedGeneration,ledger,targets:[t]}),
 purgeMany:({expectedGeneration,ledger,targets})=>{guard(Array.isArray(targets)&&targets.every(t=>!t.appendRevision&&integer(t.purgeCount,1)&&integer(t.expectedHeadGeneration,1)));return change({expectedGeneration,ledger,targets})}
 });
}
// The caller must explicitly confirm new vault creation. Unlock never creates a vault.
// Session closure revokes future operations. In-flight commits may finish atomically.
export async function openEncryptedJournal({indexedDB=frozenFactory(),password,create=false,confirmEmpty=false,syntheticOnly=false}={}){
 guard(syntheticOnly===true&&typeof create==='boolean'&&(!create||confirmEmpty===true)&&typeof indexedDB?.open==='function');
 guard(typeof password==='string'&&password.length>=12&&password.length<=256);
 const db=await openDB(indexedDB,create);
 try{
 let codec;
 if(create){
 const salt=crypto.getRandomValues(new Uint8Array(16));codec=await derive(password,salt);
 const sealed=await codec.seal('owner','',0,{heads:0,revisions:0,bytes:0});
 await transaction(db,'readwrite',async(l,h,r)=>{
 guard(await req(l.count())===0&&await req(h.count())===0&&await req(r.count())===0);
 await req(l.add({generation:0,salt,...sealed},'owner'));
 });
 }else{
 const row=await transaction(db,'readonly',l=>getLedger(l));
 codec=await derive(password,row.salt);
 await codec.open('owner','',row.generation,row);
 }
 const controller=createCloudNoteController({storage:storage(db),codec,syntheticOnly:true});
 const first=await controller.list({});guard(first.status==='NOTE_LIST_READY');
 let active=controller;
 return Object.freeze({async backup({password}={}){
 if(!active)return {status:'WAIT',reason:'LOCKED'};
 const session=active;
 try{
 const snapshot=await transaction(db,'readonly',async(l,h,r)=>({ledger:await getLedger(l),heads:await req(h.getAll(undefined,1001)),revisions:await req(r.getAll(undefined,1001))}));
 const encode=row=>({...row,...Object.fromEntries(Object.entries(row).filter(([,v])=>v instanceof Uint8Array).map(([k,v])=>[k,Array.from(v)]))});
 const payload={format:'IEUM_ENCRYPTED_VAULT_ROWS_V1',ledger:encode(snapshot.ledger),heads:snapshot.heads.map(encode),revisions:snapshot.revisions.map(encode)};
 const result=await encryptLocalSnapshot({payload,password,syntheticOnly:true});
 return active===session?result:{status:'WAIT',reason:'LOCKED'};
 }catch{return {status:'WAIT',reason:'BACKUP_BLOCKED'}}
 },async send({action,args={}}={}){const c=active;if(!c||!['list','detail','save','change','purge','targets','empty'].includes(action))return {status:'WAIT',reason:'LOCKED'};const result=await c[action](args);return active===c?result:{status:'WAIT',reason:'LOCKED'}},lock(){active=null;db.close()}});
 }catch(e){db.close();throw Error('VAULT_BLOCKED')}
}
function frozenFactory(){return globalThis.indexedDB}

export async function restoreEncryptedJournal({indexedDB=frozenFactory(),envelope,backupPassword,password,confirmEmpty=false,syntheticOnly=false}={}){
 let db;
 try{
 guard(syntheticOnly===true&&confirmEmpty===true);
 const decoded=await decryptLocalSnapshot({envelope,password:backupPassword,syntheticOnly:true});
 const p=decoded.payload;
 guard(decoded.status==='LOCAL_DECRYPTED_READY'&&p?.format==='IEUM_ENCRYPTED_VAULT_ROWS_V1'&&Array.isArray(p.heads)&&Array.isArray(p.revisions)&&p.heads.length<=1000&&p.revisions.length<=1000);
 const bytes=(v,max)=>{guard(Array.isArray(v)&&v.length<=max&&v.every(x=>integer(x)&&x<=255));return Uint8Array.from(v)};
 const unpack=(v,max)=>box({iv:bytes(v.iv,12),tag:bytes(v.tag,16),data:bytes(v.data,max)},max);
 const l={generation:p.ledger.generation,salt:bytes(p.ledger.salt,16),...unpack(p.ledger,1048576)};
 guard(integer(l.generation));
 const codec=await derive(password,l.salt);
 const heads=p.heads.map(v=>{guard(locOK(v.locator)&&integer(v.generation,1));return {locator:v.locator,generation:v.generation,...unpack(v,4096)}});
 const revisions=p.revisions.map(v=>{guard(locOK(v.locator)&&integer(v.revision,1));return {locator:v.locator,revision:v.revision,...unpack(v,1048576)}});
 guard(new Set(heads.map(h=>h.locator)).size===heads.length&&new Set(revisions.map(r=>r.locator+':'+r.revision)).size===revisions.length);
 const ledger=await codec.open('owner','',l.generation,l);
 guard(ledger.heads===heads.length&&ledger.revisions===revisions.length&&ledger.bytes=== [...heads,...revisions].reduce((n,r)=>n+r.data.length+28,0)&&ledger.bytes<=1048576);
 const memory={readHeads:async()=>({ledger:l,heads}),read:async({locator,revision})=>({ledger:l,head:heads.find(h=>h.locator===locator),revision:revisions.find(r=>r.locator===locator&&r.revision===revision)})};
 const controller=createCloudNoteController({storage:memory,codec,syntheticOnly:true});
 guard((await controller.list({})).status==='NOTE_LIST_READY');
 let count=0;
 for(const row of heads){
 const h=await codec.open('head',row.locator,row.generation,row);
 const rs=revisions.filter(r=>r.locator===row.locator).sort((a,b)=>a.revision-b.revision);
 guard(rs.length===h.historyCount&&rs.reduce((n,r)=>n+r.data.length+28,0)===h.historyBytes);
 count+=rs.length;
 for(let i=0;i<rs.length;i++){
 const r=rs[i],n=await codec.open('revision',row.locator,r.revision,r),v=prepareNote(n);
 guard(r.revision===i+1&&v.status==='NOTE_DRAFT_READY'&&JSON.stringify(v.note)===JSON.stringify(n)&&n.id===h.id&&n.createdAt===h.summary?.createdAt);
 }
 if(h.state.status!=='PURGED')guard((await controller.detail({id:h.id,revision:h.revision,trash:h.state.status==='TRASHED'})).status==='NOTE_DETAIL_READY');
 }
 guard(count===revisions.length);
 db=await openDB(indexedDB,true);
 await transaction(db,'readwrite',async(ls,hs,rs)=>{
 guard(await req(ls.count())===0&&await req(hs.count())===0&&await req(rs.count())===0);
 await req(ls.add(l,'owner'));for(const h of heads)await req(hs.add(h));for(const r of revisions)await req(rs.add(r));
 });
 return {status:'LOCAL_VAULT_RESTORED',researchOnly:true,storageAuthorized:false};
 }catch{return {status:'WAIT',reason:'RESTORE_BLOCKED'}}finally{db?.close()}
}
