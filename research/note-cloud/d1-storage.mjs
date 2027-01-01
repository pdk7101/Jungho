import {reviewProductionVaultConfiguration} from './production-storage-config.mjs';
// IEUM INVEST — 박정호 / AI assistance 이음.
// Isolated D1 binding candidate. Trusted server callers only; never expose raw methods to clients.
// Reuses incremental vault's owner/head/revision layout. No live provisioning or fallback.
export const schema = [
 'CREATE TABLE ieum_note_sync_owner (owner TEXT PRIMARY KEY,generation INTEGER NOT NULL CHECK(generation>=0),iv BLOB NOT NULL CHECK(length(iv)=12),tag BLOB NOT NULL CHECK(length(tag)=16),data BLOB NOT NULL CHECK(length(data) BETWEEN 1 AND 1048576)) STRICT',
 'CREATE TABLE ieum_note_sync_head (owner TEXT NOT NULL,locator TEXT NOT NULL,generation INTEGER NOT NULL CHECK(generation>0),iv BLOB NOT NULL CHECK(length(iv)=12),tag BLOB NOT NULL CHECK(length(tag)=16),data BLOB NOT NULL CHECK(length(data) BETWEEN 1 AND 4096),PRIMARY KEY(owner,locator),FOREIGN KEY(owner) REFERENCES ieum_note_sync_owner(owner)) STRICT',
 'CREATE TABLE ieum_note_sync_revision (owner TEXT NOT NULL,locator TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>0),iv BLOB NOT NULL CHECK(length(iv)=12),tag BLOB NOT NULL CHECK(length(tag)=16),data BLOB NOT NULL CHECK(length(data) BETWEEN 1 AND 1048576),PRIMARY KEY(owner,locator,revision),FOREIGN KEY(owner,locator) REFERENCES ieum_note_sync_head(owner,locator)) STRICT',
 'CREATE TABLE ieum_note_sync_guard (ok INTEGER NOT NULL CHECK(ok=1)) STRICT'
];
export const MAX_EMPTY_TARGETS=5; // Conservative isolated candidate limit; not a verified provider quota.
const validOwner=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const validLoc=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const integer=(v,min=0)=>Number.isSafeInteger(v)&&v>=min;
const bytes=v=>v instanceof Uint8Array?v:new Uint8Array(v);
function sealed(v,limit=1048576){
 if(!v||!(v.iv instanceof Uint8Array)||v.iv.length!==12||!(v.tag instanceof Uint8Array)||v.tag.length!==16||!(v.data instanceof Uint8Array)||!v.data.length||v.data.length>limit)throw Error('CIPHER_SHAPE');
 return [v.iv,v.tag,v.data].map(v=>v.slice().buffer);
}
function decode(r){return r&&{...r,iv:bytes(r.iv),tag:bytes(r.tag),data:bytes(r.data)}}
export function createD1NoteStorage(db,{owner,syntheticOnly=false}={}){
 if(syntheticOnly!==true)throw Error('STORAGE_CONFIGURATION');
 return createStorage(db,owner);
}
export function createProductionD1NoteStorage(env){
 if(!reviewProductionVaultConfiguration(env).ready)throw Error('STORAGE_CONFIGURATION');
 return createStorage(env.DB,env.IEUM_NOTE_VAULT_OWNER);
}
function createStorage(db,owner){
 if(!validOwner(owner)||typeof db?.prepare!=='function'||typeof db?.batch!=='function')throw Error('STORAGE_CONFIGURATION');
 const q=(s,...p)=>db.prepare(s).bind(...p);
 async function batch(stmts){
  const r=await db.batch(stmts);
  if(!Array.isArray(r)||r.length!==stmts.length||r.some(x=>x?.success!==true))throw Error('STORAGE_BLOCKED');
  return r;
 }
 const ownerQuery=()=>q('SELECT generation,iv,tag,data FROM ieum_note_sync_owner WHERE owner=?',owner);
 const guard=(sql,...args)=>q('INSERT INTO ieum_note_sync_guard(ok) VALUES(CASE WHEN ('+sql+') THEN 1 ELSE 0 END)',...args);
 const clear=()=>q('DELETE FROM ieum_note_sync_guard');
 return Object.freeze({
  // Explicit provision in isolated test DB only; schema never created on ordinary reads.
  async provision(box){await batch([q('INSERT INTO ieum_note_sync_owner VALUES(?,?,?,?,?)',owner,0,...sealed(box))]);},
  async read({locator,revision}={}){
   if(locator!==undefined&&!validLoc(locator)||revision!==undefined&&(!locator||!integer(revision,1)))throw Error('READ_INPUT');
   const stmts=[ownerQuery()];
   if(locator)stmts.push(q('SELECT generation,iv,tag,data FROM ieum_note_sync_head WHERE owner=? AND locator=?',owner,locator));
   if(revision!==undefined)stmts.push(q('SELECT revision,iv,tag,data FROM ieum_note_sync_revision WHERE owner=? AND locator=? AND revision=?',owner,locator,revision));
   const r=await batch(stmts),ledger=decode(r[0].results[0]);
   if(!ledger)throw Error('OWNER_MISSING');
   return {ledger,head:decode(r[1]?.results[0]),revision:decode(r[2]?.results[0])};
  },
  async readHeads(){
   const r=await batch([ownerQuery(),q('SELECT locator,generation,iv,tag,data FROM ieum_note_sync_head WHERE owner=? LIMIT 1001',owner)]);
   const ledger=decode(r[0].results[0]);if(!ledger)throw Error('OWNER_MISSING');
   return {ledger,heads:r[1].results.map(decode)};
  },
  async readHistory(locator){
   if(!validLoc(locator))throw Error('READ_INPUT');
   const r=await batch([ownerQuery(),q('SELECT generation,iv,tag,data FROM ieum_note_sync_head WHERE owner=? AND locator=?',owner,locator),q('SELECT revision,iv,tag,data FROM ieum_note_sync_revision WHERE owner=? AND locator=? ORDER BY revision LIMIT 1001',owner,locator)]);
   const ledger=decode(r[0].results[0]);if(!ledger)throw Error('OWNER_MISSING');
   return {ledger,head:decode(r[1].results[0]),revisions:r[2].results.map(decode)};
  },
  async purgeMany({expectedGeneration,ledger,targets}={}){
   if(!integer(expectedGeneration)||!integer(expectedGeneration+1)||!Array.isArray(targets)||targets.length<1||targets.length>MAX_EMPTY_TARGETS||new Set(targets.map(t=>t?.locator)).size!==targets.length)throw Error('BULK_INPUT');
   const next=sealed(ledger),s=[guard('EXISTS(SELECT 1 FROM ieum_note_sync_owner WHERE owner=? AND generation=?)',owner,expectedGeneration),clear()];
   for(const t of targets){
    if(!validLoc(t.locator)||!integer(t.expectedHeadGeneration,1)||!integer(t.expectedHeadGeneration+1)||!integer(t.purgeCount,1)||t.purgeCount>1000)throw Error('BULK_INPUT');
    const h=sealed(t.head,4096);
    s.push(guard('EXISTS(SELECT 1 FROM ieum_note_sync_head WHERE owner=? AND locator=? AND generation=?)',owner,t.locator,t.expectedHeadGeneration),clear(),
     guard('(SELECT count(*) FROM ieum_note_sync_revision WHERE owner=? AND locator=?)=?',owner,t.locator,t.purgeCount),clear(),
     q('UPDATE ieum_note_sync_head SET generation=?,iv=?,tag=?,data=? WHERE owner=? AND locator=?',t.expectedHeadGeneration+1,...h,owner,t.locator),
     q('DELETE FROM ieum_note_sync_revision WHERE owner=? AND locator=?',owner,t.locator));
   }
   s.push(q('UPDATE ieum_note_sync_owner SET generation=?,iv=?,tag=?,data=? WHERE owner=?',expectedGeneration+1,...next,owner));
   await batch(s);
   return {generation:expectedGeneration+1};
  },
  async commit({expectedGeneration,ledger,locator,expectedHeadGeneration,head,appendRevision,purgeCount}={}){
   if(!integer(expectedGeneration)||!integer(expectedGeneration+1)||!validLoc(locator)||!integer(expectedHeadGeneration)||!integer(expectedHeadGeneration+1)||appendRevision&&purgeCount!==undefined||!appendRevision&&expectedHeadGeneration===0||purgeCount!==undefined&&!integer(purgeCount,1)||purgeCount>1000)throw Error('WRITE_INPUT');
   const next=sealed(ledger),h=sealed(head,4096),s=[
    guard('EXISTS(SELECT 1 FROM ieum_note_sync_owner WHERE owner=? AND generation=?)',owner,expectedGeneration),
    clear(),
    expectedHeadGeneration===0?guard('NOT EXISTS(SELECT 1 FROM ieum_note_sync_head WHERE owner=? AND locator=?)',owner,locator):guard('EXISTS(SELECT 1 FROM ieum_note_sync_head WHERE owner=? AND locator=? AND generation=?)',owner,locator,expectedHeadGeneration),
    clear()
   ];
   if(purgeCount!==undefined)s.push(guard('(SELECT count(*) FROM ieum_note_sync_revision WHERE owner=? AND locator=?)=?',owner,locator,purgeCount),clear());
   s.push(expectedHeadGeneration===0?q('INSERT INTO ieum_note_sync_head VALUES(?,?,?,?,?,?)',owner,locator,1,...h):q('UPDATE ieum_note_sync_head SET generation=?,iv=?,tag=?,data=? WHERE owner=? AND locator=?',expectedHeadGeneration+1,...h,owner,locator));
   if(appendRevision){
    if(!integer(appendRevision.revision,1)||expectedHeadGeneration===0&&appendRevision.revision!==1)throw Error('REVISION_INPUT');
    s.push(q('INSERT INTO ieum_note_sync_revision VALUES(?,?,?,?,?,?)',owner,locator,appendRevision.revision,...sealed(appendRevision)));
   }
   if(purgeCount!==undefined)s.push(q('DELETE FROM ieum_note_sync_revision WHERE owner=? AND locator=?',owner,locator));
   s.push(q('UPDATE ieum_note_sync_owner SET generation=?,iv=?,tag=?,data=? WHERE owner=?',expectedGeneration+1,...next,owner));
   // CHECK or UNIQUE failure aborts the entire D1 batch. No retry or unconditional overwrite.
   await batch(s);
   return {generation:expectedGeneration+1};
  }
 });
}
