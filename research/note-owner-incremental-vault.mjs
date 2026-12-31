// IEUM INVEST — 박정호 / AI 보조 이음. Independent synthetic SQLite candidate only.
// No HTTP, production binding, migration, or browser-selected key/owner.
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createCipheriv,createDecipheriv,createHmac,hkdfSync} from 'node:crypto';
import {isDeepStrictEqual as equal} from 'node:util';
import {prepareNote} from './invest-note.mjs';
import {buildNoteList} from './invest-note-view.mjs';
import {selectNoteDetail} from './invest-note-detail.mjs';
import {transitionTrash} from './note-trash.mjs';
import {dispatchTrashRequest} from './note-trash-request.mjs';

const MAX=1024*1024,LIMIT=1000,OVERHEAD=28;
const lock={researchOnly:true,storageAuthorized:false,providerCalls:0};
const wait=reason=>({...lock,status:'WAIT',reason});
const okNum=n=>Number.isSafeInteger(n)&&n>=0;
const idOk=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(id);
const iso=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const writes=new Set(['save','change','purge','empty']);
const size=s=>s.data.byteLength+OVERHEAD;
const summary=n=>({id:n.id,title:n.title,category:n.category,instrumentId:n.instrumentId,createdAt:n.createdAt});
const canonical=n=>{const r=prepareNote(n);if(r.status!=='NOTE_DRAFT_READY'||!equal(r.note,n))throw Error('NOTE_INVALID');return r.note};
const schema=`
CREATE TABLE IF NOT EXISTS research_note_inc_owner(owner TEXT PRIMARY KEY,generation INTEGER NOT NULL,iv BLOB NOT NULL CHECK(length(iv)=12),tag BLOB NOT NULL CHECK(length(tag)=16),data BLOB NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS research_note_inc_head(owner TEXT NOT NULL,locator TEXT NOT NULL,generation INTEGER NOT NULL,iv BLOB NOT NULL CHECK(length(iv)=12),tag BLOB NOT NULL CHECK(length(tag)=16),data BLOB NOT NULL,PRIMARY KEY(owner,locator)) STRICT;
CREATE TABLE IF NOT EXISTS research_note_inc_revision(owner TEXT NOT NULL,locator TEXT NOT NULL,revision INTEGER NOT NULL,iv BLOB NOT NULL CHECK(length(iv)=12),tag BLOB NOT NULL CHECK(length(tag)=16),data BLOB NOT NULL,PRIMARY KEY(owner,locator,revision)) STRICT;`;
export function openResearchIncrementalNoteVault(db,{syntheticOnly=false,sandboxAuthorized=false,owner,key,initialize=false,maxBytes=MAX}={}){
 if(syntheticOnly!==true||sandboxAuthorized!==true||!(db instanceof DatabaseSync)||db.isTransaction||!db.location()||!idOk(owner)||!Buffer.isBuffer(key)||key.length!==32||typeof initialize!=='boolean'||!okNum(maxBytes)||maxBytes<1024||maxBytes>MAX)throw Error('INCREMENTAL_CONFIGURATION');
 const derive=label=>Buffer.from(hkdfSync('sha256',key,Buffer.from(owner),Buffer.from('IEUM_NOTE_INC_V1:'+label),32));
 const enc=derive('encryption'),index=derive('locator');let closed=false;
 const locator=id=>createHmac('sha256',index).update(id).digest('hex');
 const aad=(kind,loc,gen)=>Buffer.from(JSON.stringify(['IEUM_NOTE_INC_V1',kind,owner,loc,gen]));
 function box(kind,loc,gen,value){
  const bytes=Buffer.from(JSON.stringify(value));try{
   if(bytes.length>maxBytes)throw Error('CAPACITY');
   const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',enc,iv);c.setAAD(aad(kind,loc,gen));
   const data=Buffer.concat([c.update(bytes),c.final()]);return {iv,tag:c.getAuthTag(),data};
  }finally{bytes.fill(0)}
 }
 function unbox(kind,loc,gen,row){
  if(!row||!okNum(gen)||row.iv?.length!==12||row.tag?.length!==16||!row.data||row.data.byteLength<1||row.data.byteLength>maxBytes)throw Error('AUTHENTICATION');
  const c=createDecipheriv('aes-256-gcm',enc,row.iv);c.setAAD(aad(kind,loc,gen));c.setAuthTag(row.tag);
  const first=c.update(row.data);let last,plain;
  try{last=c.final();plain=Buffer.concat([first,last]);return JSON.parse(plain.toString('utf8'))}
  finally{first.fill(0);last?.fill(0);plain?.fill(0)}
 }
 const cols='iv,tag,CASE WHEN length(data)<=? THEN data END AS data';
 const headLimit=Math.min(maxBytes,4096);
 const ownerRow=()=>db.prepare('SELECT generation,'+cols+' FROM research_note_inc_owner WHERE owner=?').get(maxBytes,owner);
 function ledger(){
  const row=ownerRow(),l=unbox('owner','',row?.generation,row);
  if(!okNum(l.bytes)||l.bytes>maxBytes||!okNum(l.heads)||l.heads>LIMIT||!okNum(l.revisions)||l.revisions>LIMIT)throw Error('LEDGER');
  return {...l,generation:row.generation};
 }
 function decodeHead(row){
  const h=unbox('head',row.locator,row.generation,row);
  if(!idOk(h.id)||locator(h.id)!==row.locator||!okNum(h.revision)||h.revision<1||!okNum(h.historyBytes)||!okNum(h.historyCount)||
     h.historyCount>LIMIT||h.historyBytes>maxBytes||!h.state||h.state.id!==h.id||!okNum(h.state.revision)||h.state.revision<1||
     !['ACTIVE','TRASHED','PURGED'].includes(h.state.status)||!iso(h.state.changedAt)||
     (h.state.status==='TRASHED'?h.state.deletedAt!==h.state.changedAt:h.state.deletedAt!==null))throw Error('HEAD');
  if(h.state.status==='PURGED'){
   if(h.summary!==null||h.historyBytes!==0||h.historyCount!==0)throw Error('TOMBSTONE');
  }else{
   if(h.historyCount!==h.revision||h.historyBytes<1||h.summary?.id!==h.id)throw Error('HEAD_HISTORY');
   const n=prepareNote({...h.summary,body:'index-only'});
   if(n.status!=='NOTE_DRAFT_READY'||!equal(summary(n.note),h.summary))throw Error('SUMMARY');
  }
  return {row,h};
 }
 function getHead(id){
  if(!idOk(id))throw Error('IDENTITY');
  const r=db.prepare('SELECT locator,generation,'+cols+' FROM research_note_inc_head WHERE owner=? AND locator=?').get(headLimit,owner,locator(id));
  return r?decodeHead(r):null;
 }
 function heads(l){
  const rows=db.prepare('SELECT locator,generation,'+cols+' FROM research_note_inc_head WHERE owner=? LIMIT 1001').all(headLimit,owner);
  if(rows.length!==l.heads)throw Error('HEAD_COUNT');
  const all=rows.map(decodeHead);
  if(all.reduce((s,{row,h})=>s+size(row)+h.historyBytes,0)!==l.bytes||all.reduce((s,{h})=>s+h.historyCount,0)!==l.revisions)throw Error('HEAD_LEDGER');
  return all;
 }
 function revision(h,rev){
  if(!okNum(rev)||rev<1||rev>h.revision||h.state.status==='PURGED')throw Error('REVISION');
  const loc=locator(h.id),row=db.prepare('SELECT '+cols+' FROM research_note_inc_revision WHERE owner=? AND locator=? AND revision=?').get(maxBytes,owner,loc,rev);
  const n=canonical(unbox('revision',loc,rev,row));
  if(n.id!==h.id||n.createdAt!==h.summary.createdAt||(rev===h.revision&&!equal(summary(n),h.summary)))throw Error('REVISION_LINK');
  return n;
 }
 function transaction(write,fn){
  if(closed||db.isTransaction)throw Error('INCREMENTAL_BLOCKED');
  db.exec(write?'BEGIN IMMEDIATE':'BEGIN');
  try{const r=fn();db.exec(r?.status==='WAIT'?'ROLLBACK':'COMMIT');return r}
  catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
 }
 function checkCapacity(l){return okNum(l.bytes)&&l.bytes<=maxBytes&&okNum(l.heads)&&l.heads<=LIMIT&&okNum(l.revisions)&&l.revisions<=LIMIT}
 function storeLedger(l){
  const g=l.generation+1;if(!okNum(g)||!checkCapacity(l))throw Error('CAPACITY');
  const s=box('owner','',g,{bytes:l.bytes,heads:l.heads,revisions:l.revisions});
  if(db.prepare('UPDATE research_note_inc_owner SET generation=?,iv=?,tag=?,data=? WHERE owner=? AND generation=?').run(g,s.iv,s.tag,s.data,owner,l.generation).changes!==1)throw Error('LEDGER_CAS');
 }
 function sealHead(l,old,h){
  const loc=locator(h.id),g=(old?.row.generation??0)+1;if(!okNum(g))throw Error('GENERATION');
  const s=box('head',loc,g,h);if(s.data.length>headLimit)throw Error('HEAD_SIZE');
  l.bytes+=size(s)-(old?size(old.row):0);if(!old)l.heads++;
  if(!checkCapacity(l))return null;
  return {loc,g,s};
 }
 function putHead(old,next){
  const {loc,g,s}=next;
  const r=old?db.prepare('UPDATE research_note_inc_head SET generation=?,iv=?,tag=?,data=? WHERE owner=? AND locator=? AND generation=?').run(g,s.iv,s.tag,s.data,owner,loc,old.row.generation):
   db.prepare('INSERT INTO research_note_inc_head VALUES(?,?,?,?,?,?)').run(owner,loc,g,s.iv,s.tag,s.data);
  if(r.changes!==1)throw Error('HEAD_CAS');
 }
 function controller(l){
  return {
   list({trash=false,query='',category=null,page=1}={}){
    const args={query,category,page,syntheticOnly:true};if(typeof trash!=='boolean'||buildNoteList({records:[],...args}).status!=='NOTE_LIST_READY')return wait('INPUT');
    const items=heads(l).filter(x=>x.h.state.status===(trash?'TRASHED':'ACTIVE')&&(category===null||x.h.summary.category===category));
    // No plaintext search index. General body search is bounded but reads candidate revision bodies.
    const records=items.map(({h})=>({revision:h.revision,note:query.trim()?revision(h,h.revision):prepareNote({...h.summary,body:'index-only'}).note}));
    return buildNoteList({records,...args});
   },
   detail({id,revision:rev,trash=false}={}){
    const old=getHead(id);if(typeof trash!=='boolean'||!old||old.h.state.status!==(trash?'TRASHED':'ACTIVE')||rev!==old.h.revision)return wait('STALE_OR_LOCKED');
    const result=selectNoteDetail({records:[{note:revision(old.h,rev),revision:rev}],id,revision:rev,syntheticOnly:true});
    return {...result,lifecycleRevision:old.h.state.revision,deletedAt:old.h.state.deletedAt};
   },
   save({note,expectedRevision,expectedLifecycleRevision}={}){
    const d=prepareNote(note);if(d.status!=='NOTE_DRAFT_READY')return wait('INVALID_DRAFT');
    const n=d.note,old=getHead(n.id);
    if(old?old.h.state.status!=='ACTIVE'||old.h.revision!==expectedRevision||old.h.state.revision!==expectedLifecycleRevision||old.h.summary.createdAt!==n.createdAt:expectedRevision!==0||expectedLifecycleRevision!==undefined)return wait('STALE_EDIT');
    if(old)revision(old.h,old.h.revision);
    // Detect missing head/tombstones through owner head count before creating a new identity.
    if(!old&&db.prepare('SELECT count(*) AS n FROM research_note_inc_head WHERE owner=?').get(owner).n!==l.heads)return wait('HEAD_COUNT');
    // Detect a missing head with retained history before creating a new identity.
    if(!old&&db.prepare('SELECT 1 AS present FROM research_note_inc_revision WHERE owner=? AND locator=? LIMIT 1').get(owner,locator(n.id)))return wait('ORPHAN');
    const rev=expectedRevision+1;if(!okNum(rev))return wait('REVISION');
    const s=box('revision',locator(n.id),rev,n),h={id:n.id,revision:rev,summary:summary(n),state:old?.h.state??{id:n.id,revision:1,status:'ACTIVE',changedAt:n.createdAt,deletedAt:null},historyCount:(old?.h.historyCount??0)+1,historyBytes:(old?.h.historyBytes??0)+size(s)};
    l.bytes+=size(s);l.revisions++;
    const next=sealHead(l,old,h);if(!next)return wait('INCREMENTAL_CAPACITY');
    if(db.prepare('INSERT INTO research_note_inc_revision VALUES(?,?,?,?,?,?)').run(owner,next.loc,rev,s.iv,s.tag,s.data).changes!==1)throw Error('REVISION_INSERT');
    putHead(old,next);return {...lock,status:'LOCAL_NOTE_SAVED',revision:rev};
   },
   change({id,action,expectedRevision,expectedNoteRevision,at}={}){
    const old=getHead(id);if(!old||old.h.revision!==expectedNoteRevision)return wait('STALE_NOTE');
    revision(old.h,old.h.revision);
    const r=transitionTrash({state:old.h.state,action,expectedRevision,at,syntheticOnly:true});
    if(r.status!=='TRASH_TRANSITION_READY')return r;
    const next=sealHead(l,old,{...old.h,state:r.state});if(!next)return wait('INCREMENTAL_CAPACITY');
    putHead(old,next);return r;
   },
   targets(){const targets=heads(l).filter(x=>x.h.state.status==='TRASHED').map(({h})=>({id:h.id,expectedRevision:h.state.revision,expectedNoteRevision:h.revision})).sort((a,b)=>a.id.localeCompare(b.id));return {...lock,status:'TRASH_TARGETS_READY',targets,count:targets.length}},
   purge(args){return purgeOne(l,getHead(args.id),args)},
   empty({targets,at,confirmed}={}){
    const all=heads(l).filter(x=>x.h.state.status==='TRASHED');
    if(confirmed!==true||all.length!==targets.length||new Set(targets.map(x=>x.id)).size!==targets.length)return wait('STALE_TARGETS');
    const wanted=new Map(targets.map(x=>[x.id,x]));
    for(const old of all){const t=wanted.get(old.h.id);if(!t||t.expectedRevision!==old.h.state.revision||t.expectedNoteRevision!==old.h.revision)return wait('STALE_TARGETS')}
    for(const old of all){const r=purgeOne(l,old,{...wanted.get(old.h.id),at,confirmed});if(r.status!=='TRASH_PURGED')return r}
    return {...lock,status:'TRASH_EMPTIED',count:all.length};
   }
  };
 }
 function purgeOne(l,old,{expectedRevision,expectedNoteRevision,at,confirmed}){
  if(!old||old.h.revision!==expectedNoteRevision||confirmed!==true)return wait('STALE_NOTE');
  const h=old.h,r=transitionTrash({state:h.state,action:'purge',expectedRevision,at,confirmed,syntheticOnly:true});
  if(r.status!=='TRASH_TRANSITION_READY')return r;
  const loc=locator(h.id);
  const totals=db.prepare('SELECT count(*) AS n,coalesce(sum(length(data)+28),0) AS bytes FROM research_note_inc_revision WHERE owner=? AND locator=?').get(owner,loc);
  if(totals.n!==h.historyCount||totals.bytes!==h.historyBytes)return wait('HISTORY_LINK');
  const rows=db.prepare('SELECT revision,'+cols+' FROM research_note_inc_revision WHERE owner=? AND locator=? ORDER BY revision LIMIT 1001').all(maxBytes,owner,loc);
  if(rows.length!==h.historyCount||rows.reduce((s,x)=>s+size(x),0)!==h.historyBytes)return wait('HISTORY_LINK');
  for(let i=0;i<rows.length;i++){const row=rows[i],n=canonical(unbox('revision',loc,row.revision,row));if(row.revision!==i+1||n.id!==h.id||n.createdAt!==h.summary.createdAt||(row.revision===h.revision&&!equal(summary(n),h.summary)))return wait('HISTORY_LINK')}
  l.bytes-=h.historyBytes;l.revisions-=h.historyCount;
  const next=sealHead(l,old,{...h,summary:null,state:r.state,historyBytes:0,historyCount:0});if(!next)return wait('INCREMENTAL_CAPACITY');
  if(db.prepare('DELETE FROM research_note_inc_revision WHERE owner=? AND locator=?').run(owner,loc).changes!==h.historyCount)throw Error('PURGE_COUNT');
  putHead(old,next);return {...lock,status:'TRASH_PURGED',state:r.state};
 }
 try{
  if(initialize)transaction(true,()=>{
   db.exec(schema);
   const s=box('owner','',0,{bytes:0,heads:0,revisions:0});
   db.prepare('INSERT INTO research_note_inc_owner VALUES(?,?,?,?,?)').run(owner,0,s.iv,s.tag,s.data);
  });
  transaction(false,ledger);
 }catch{enc.fill(0);index.fill(0);throw Error('INCREMENTAL_OPEN_BLOCKED')}
 return Object.freeze({
  close(){closed=true;enc.fill(0);index.fill(0)},
  dispatch(request){
   try{return transaction(writes.has(request?.action),()=>{
    const l=ledger(),result=dispatchTrashRequest(controller(l),request,{syntheticOnly:true});
    if(writes.has(request?.action)&&result.status!=='WAIT')storeLedger(l);
    return result;
   })}catch{return wait('INCREMENTAL_BLOCKED')}
  },
  // Trusted synthetic recovery only; not a browser request action.
  readRetainedRevision({id,revision:rev}={}){
   try{return transaction(false,()=>{ledger();const old=getHead(id);if(!old)return wait('MISSING');return {...lock,status:'RETAINED_REVISION_READY',revision:rev,note:revision(old.h,rev)}})}
   catch{return wait('INCREMENTAL_BLOCKED')}
  }
 });
}
