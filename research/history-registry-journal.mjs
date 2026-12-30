// IEUM INVEST — Owner 박정호; AI assistance 이음.
// Local SQLite research journal only. No production schema, network or dispatch.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {instrument} from '../instrument-registry.mjs';
import {reviewHistoryQueue} from './history-queue-review.mjs';
const TABLE='research_history_registry_journal';
const MAX_REVISIONS=256; // provisional local bound; stop rather than delete history
const locked={researchOnly:true,executionAuthorized:false,dispatchAuthorized:false,storageAuthorized:false,deleteStored:false,providerCalls:0};
const wait=reason=>({...locked,status:'WAIT',reason});
const digest=s=>createHash('sha256').update(s).digest('hex');
const map=x=>x&&typeof x==='object'&&!Array.isArray(x);
function normalize(registry){
 if(registry?.schema!=='watchlist-v17'||!map(registry.catalog)||!map(registry.holdings)||
    Object.keys(registry.catalog).length>100||Object.keys(registry.holdings).length>300)throw Error('INVALID_REGISTRY');
 const catalog=Object.create(null),holdings=Object.create(null);
 for(const id of Object.keys(registry.catalog).sort()){
  const i=registry.catalog[id];
  if(!i||typeof i.symbol!=='string')throw Error('INVALID_CATALOG');
  const v=instrument({...i,name:i.symbol});
  if(v.id!==id||v.market!==i.market||v.venue!==i.venue||v.symbol!==i.symbol)throw Error('INVALID_CATALOG');
  catalog[id]={market:v.market,venue:v.venue,symbol:v.symbol};
 }
 for(const key of Object.keys(registry.holdings).sort()){
  const h=registry.holdings[key];
  if(!h||typeof h.instrumentId!=='string'||typeof h.archived!=='boolean')throw Error('INVALID_HOLDING');
  holdings[key]={instrumentId:h.instrumentId,archived:h.archived};
 }
 const r={schema:'watchlist-v17',catalog,holdings};
 const s={revision:1,reviewed:true,complete:true,registry:r};
 if(reviewHistoryQueue({planned:s,current:s,requests:[]}).status!=='QUEUE_REVIEW_READY')throw Error('INVALID_REGISTRY');
 return r;
}
function decode(row){
 if(!row)return null;
 if(!Number.isSafeInteger(row.revision)||row.revision<1||row.revision>MAX_REVISIONS||
    typeof row.payload!=='string'||digest(row.payload)!==row.digest)throw Error('CORRUPT_JOURNAL');
 const registry=normalize(JSON.parse(row.payload));
 if(JSON.stringify(registry)!==row.payload)throw Error('CORRUPT_JOURNAL');
 return {revision:row.revision,reviewed:true,complete:true,registry};
}

// Only call with a dedicated local research SQLite database, never an operating DB.
// 'reviewed' is an explicit source assertion, not authentication or real-account authority.
export function openHistoryRegistryJournal(db,{sandboxAuthorized=false}={}){
 if(!(db instanceof DatabaseSync)||sandboxAuthorized!==true)throw Error('LOCAL_SANDBOX_REQUIRED');
 db.exec('CREATE TABLE IF NOT EXISTS '+TABLE+' (revision INTEGER PRIMARY KEY CHECK(revision BETWEEN 1 AND '+MAX_REVISIONS+'), payload TEXT NOT NULL, digest TEXT NOT NULL) STRICT');
 const latest=()=>decode(db.prepare('SELECT revision,payload,digest FROM '+TABLE+' ORDER BY revision DESC LIMIT 1').get());
 const read=revision=>decode(db.prepare('SELECT revision,payload,digest FROM '+TABLE+' WHERE revision=?').get(revision));
 function commit(input){
  if(input?.reviewed!==true||input.complete!==true||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)return wait('SOURCE_OR_REVISION_UNVERIFIED');
  let next;try{next=normalize(input.registry)}catch{return wait('INVALID_REGISTRY')}
  let begun=false;
  try{
   db.exec('BEGIN IMMEDIATE');begun=true;
   const previous=latest(),revision=previous?.revision??0;
   const finish=res=>{db.exec('COMMIT');begun=false;return res;};
   if(revision!==input.expectedRevision)return finish(wait('REVISION_CONFLICT'));
   if(previous){
    // Removal must be an explicit archive marker, never an omitted partial snapshot.
    for(const k of Object.keys(previous.registry.catalog))if(!Object.hasOwn(next.catalog,k))return finish(wait('CATALOG_REMOVAL_BLOCKED'));
    for(const k of Object.keys(previous.registry.holdings))if(!Object.hasOwn(next.holdings,k))return finish(wait('HOLDING_OMISSION_BLOCKED'));
    if(JSON.stringify(previous.registry)===JSON.stringify(next))return finish({...locked,status:'UNCHANGED',revision});
   }
   if(revision>=MAX_REVISIONS)return finish(wait('JOURNAL_LIMIT'));
   const payload=JSON.stringify(next),n=revision+1;
   db.prepare('INSERT INTO '+TABLE+' (revision,payload,digest) VALUES (?,?,?)').run(n,payload,digest(payload));
   return finish({...locked,status:'LOCAL_COMMITTED',revision:n});
  }catch{if(begun)try{db.exec('ROLLBACK')}catch{}return wait('LOCAL_JOURNAL_ERROR');}
 }
 function reviewQueue(plannedRevision,requests){
  try{
   if(!Number.isSafeInteger(plannedRevision)||plannedRevision<1)return wait('REVISION_UNVERIFIED');
   // Both snapshots are obtained from this one journal, not from caller assertions.
   db.exec('BEGIN');let ended=false;
   try{
    const planned=read(plannedRevision),current=latest();
    const out=planned&&current?reviewHistoryQueue({planned,current,requests}):wait('REVISION_UNAVAILABLE');
    db.exec('COMMIT');ended=true;return out;
   }finally{if(!ended)db.exec('ROLLBACK');}
  }catch{return wait('LOCAL_JOURNAL_ERROR');}
 }
 return {commit,read,latest,reviewQueue};
}
