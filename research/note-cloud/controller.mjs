// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic D1 controller candidate.
// Reuses verified draft validation and lifecycle rules, incremental ledger and encrypted row format.
import {prepareNote} from '../invest-note.mjs';
import {transitionTrash} from '../note-trash.mjs';
import {buildNoteList} from '../invest-note-view.mjs';
import {MAX_EMPTY_TARGETS} from './d1-storage.mjs';
const locked={storageAuthorized:false,researchOnly:true,providerCalls:0};
const wait=reason=>({...locked,status:'WAIT',reason});
const ok=(v,min=0)=>Number.isSafeInteger(v)&&v>=min;
const iso=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const size=b=>b.data.length+28;
const summary=n=>({id:n.id,title:n.title,category:n.category,instrumentId:n.instrumentId,createdAt:n.createdAt});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createCloudNoteController({storage,codec,syntheticOnly=false,maxBytes=1048576}={}){
 if(syntheticOnly!==true)throw Error('CONTROLLER_CONFIGURATION');
 return createController({storage,codec,maxBytes});
}
// Server-side only; the production route authorizes storage before constructing this controller.
export function createProductionCloudNoteController({storage,codec,maxBytes=1048576}={}){
 return createController({storage,codec,maxBytes});
}
function createController({storage,codec,maxBytes}){
 if(!storage||!codec||!ok(maxBytes,1024)||maxBytes>1048576)throw Error('CONTROLLER_CONFIGURATION');
 const validLedger=l=>ok(l?.bytes)&&l.bytes<=maxBytes&&ok(l.heads)&&l.heads<=1000&&ok(l.revisions)&&l.revisions<=1000;
 async function ledger(row){
  const l=await codec.open('owner','',row.generation,row);
  if(!validLedger(l))throw Error('LEDGER');
  return l;
 }
 async function head(row,loc){
  const h=await codec.open('head',loc,row.generation,row);
  if(!h||await codec.locator(h.id)!==loc||!ok(h.revision,1)||!ok(h.historyCount)||!ok(h.historyBytes)||h.historyBytes>maxBytes||h.historyCount>1000||h.state?.id!==h.id||!ok(h.state.revision,1)||!['ACTIVE','TRASHED','PURGED'].includes(h.state.status)||!iso(h.state.changedAt)||(h.state.status==='TRASHED'?h.state.deletedAt!==h.state.changedAt:h.state.deletedAt!==null))throw Error('HEAD');
  if(h.state.status==='PURGED'){if(h.summary!==null||h.historyBytes!==0||h.historyCount!==0)throw Error('HEAD');}
  else{const n=prepareNote({...h.summary,body:'index-only'});if(h.historyCount!==h.revision||h.historyBytes<1||h.summary?.id!==h.id||n.status!=='NOTE_DRAFT_READY'||!equal(summary(n.note),h.summary))throw Error('HEAD');}
  return h;
 }
 async function current(id){
  const loc=await codec.locator(id),r=await storage.read({locator:loc}),l=await ledger(r.ledger);
  if(!r.head)return {loc,r,l,h:null};
  const h=await head(r.head,loc);
  if(h.id!==id)throw Error('HEAD_ID');
  if(h.state.status==='PURGED')return {loc,r,l,h};
  const snap=await storage.read({locator:loc,revision:h.revision});
  if(snap.ledger.generation!==r.ledger.generation||snap.head?.generation!==r.head.generation||!snap.revision)throw Error('STALE_READ');
  const n=await codec.open('revision',loc,h.revision,snap.revision),v=prepareNote(n);
  if(v.status!=='NOTE_DRAFT_READY'||!equal(v.note,n)||!equal(summary(n),h.summary))throw Error('REVISION');
  return {loc,r,l,h,n};
 }
 async function commit(x,h,appendRevision,purgeCount){
  const g=x.r.head?.generation??0,box=await codec.seal('head',x.loc,g+1,h);
  const l={...x.l,bytes:x.l.bytes+size(box)-(x.r.head?size(x.r.head):0)+(appendRevision?size(appendRevision):0)-(purgeCount?x.h.historyBytes:0),heads:x.l.heads+(x.h?0:1),revisions:x.l.revisions+(appendRevision?1:0)-(purgeCount??0)};
  if(!validLedger(l))return wait('CAPACITY');
  await storage.commit({expectedGeneration:x.r.ledger.generation,ledger:await codec.seal('owner','',x.r.ledger.generation+1,l),locator:x.loc,expectedHeadGeneration:g,head:box,appendRevision,purgeCount});
  return null;
 }
 async function index(){
  const i=await storage.readHeads(),l=await ledger(i.ledger);
  const heads=await Promise.all(i.heads.map(async row=>({row,h:await head(row,row.locator)})));
  if(heads.length!==l.heads||heads.reduce((total,x)=>total+size(x.row)+x.h.historyBytes,0)!==l.bytes||heads.reduce((total,x)=>total+x.h.historyCount,0)!==l.revisions)throw Error('INDEX_LEDGER');
  return {i,heads,l};
 }
 async function verifyHistory(x){
   const history=await storage.readHistory(x.loc);
   if(history.ledger.generation!==x.r.ledger.generation||history.head?.generation!==x.r.head.generation||history.revisions.length!==x.h.historyCount||history.revisions.reduce((total,v)=>total+size(v),0)!==x.h.historyBytes)throw Error('HISTORY_LINK');
   for(let i=0;i<history.revisions.length;i++){
    const row=history.revisions[i],n=await codec.open('revision',x.loc,row.revision,row),v=prepareNote(n);
    if(row.revision!==i+1||v.status!=='NOTE_DRAFT_READY'||!equal(v.note,n)||n.id!==x.h.id||n.createdAt!==x.h.summary.createdAt||row.revision===x.h.revision&&!equal(summary(n),x.h.summary))throw Error('HISTORY_LINK');
   }
 }
 const safe=fn=>async args=>{try{return await fn(args??{})}catch{return wait('STALE_OR_BLOCKED')}};
 return Object.freeze({
  list:safe(async({trash=false,query='',category=null,page=1})=>{
   const args={query,category,page,syntheticOnly:true};
   if(typeof trash!=='boolean'||buildNoteList({records:[],...args}).status!=='NOTE_LIST_READY')return wait('INPUT');
   const {i,heads}=await index(),records=[];
   for(const {h,row} of heads){
    if(h.state.status!==(trash?'TRASHED':'ACTIVE')||category!==null&&h.summary.category!==category)continue;
    let note;
    if(query.trim()){
     const r=await storage.read({locator:row.locator,revision:h.revision});
     if(r.ledger.generation!==i.ledger.generation||r.head?.generation!==row.generation||!r.revision)return wait('STALE_LIST');
     note=await codec.open('revision',row.locator,h.revision,r.revision);
     if(!equal(summary(note),h.summary))return wait('REVISION_LINK');
    }else note=prepareNote({...h.summary,body:'index-only'}).note;
    records.push({note,revision:h.revision});
   }
   return buildNoteList({records,...args});
  }),
  targets:safe(async()=>{
   const {heads}=await index();
   const targets=heads.filter(x=>x.h.state.status==='TRASHED').map(({h})=>({id:h.id,expectedRevision:h.state.revision,expectedNoteRevision:h.revision})).sort((a,b)=>a.id.localeCompare(b.id));
   return {...locked,status:'TRASH_TARGETS_READY',targets,count:targets.length};
  }),
  empty:safe(async({targets,at,confirmed})=>{
   if(confirmed!==true||!Array.isArray(targets)||!targets.length||new Set(targets.map(t=>t?.id)).size!==targets.length)return wait('STALE_TARGETS');
   if(targets.length>MAX_EMPTY_TARGETS)return wait('BULK_LIMIT');
   const {i,heads,l}=await index(),all=heads.filter(x=>x.h.state.status==='TRASHED');
   if(all.length!==targets.length)return wait('STALE_TARGETS');
   const requested=new Map(targets.map(t=>[t.id,t])),changes=[];
   let next={...l};
   for(const {row,h} of all){
    const t=requested.get(h.id);
    if(!t||t.expectedRevision!==h.state.revision||t.expectedNoteRevision!==h.revision)return wait('STALE_TARGETS');
    const transition=transitionTrash({state:h.state,action:'purge',expectedRevision:t.expectedRevision,at,confirmed,syntheticOnly:true});
    if(transition.status!=='TRASH_TRANSITION_READY')return transition;
    await verifyHistory({loc:row.locator,h,r:{ledger:i.ledger,head:row}});
    const box=await codec.seal('head',row.locator,row.generation+1,{...h,summary:null,state:transition.state,historyCount:0,historyBytes:0});
    next.bytes+=size(box)-size(row)-h.historyBytes;
    next.revisions-=h.historyCount;
    changes.push({locator:row.locator,expectedHeadGeneration:row.generation,head:box,purgeCount:h.historyCount});
   }
   if(!validLedger(next))return wait('CAPACITY');
   await storage.purgeMany({expectedGeneration:i.ledger.generation,ledger:await codec.seal('owner','',i.ledger.generation+1,next),targets:changes});
   return {...locked,status:'TRASH_EMPTIED',count:changes.length};
  }),
  purge:safe(async({id,expectedRevision,expectedNoteRevision,at,confirmed} )=>{
   const x=await current(id);
   if(!x.n||x.h.revision!==expectedNoteRevision||confirmed!==true)return wait('STALE_NOTE');
   const t=transitionTrash({state:x.h.state,action:'purge',expectedRevision,at,confirmed,syntheticOnly:true});
   if(t.status!=='TRASH_TRANSITION_READY')return t;
   await verifyHistory(x);
   const fail=await commit(x,{...x.h,summary:null,state:t.state,historyCount:0,historyBytes:0},undefined,x.h.historyCount);
   return fail??{...locked,status:'TRASH_PURGED',state:t.state};
  }),
  detail:safe(async({id,revision,trash=false})=>{
   const x=await current(id);
   if(typeof trash!=='boolean'||!x.n||x.h.revision!==revision||x.h.state.status!==(trash?'TRASHED':'ACTIVE'))return wait('STALE_DETAIL');
   return {...locked,status:'NOTE_DETAIL_READY',note:x.n,revision,lifecycleRevision:x.h.state.revision,deletedAt:x.h.state.deletedAt};
  }),
  save:safe(async({note,expectedRevision,expectedLifecycleRevision})=>{
   const v=prepareNote(note);if(v.status!=='NOTE_DRAFT_READY')return v;
   const n=v.note,x=await current(n.id);
   if(x.h?x.h.state.status!=='ACTIVE'||x.h.revision!==expectedRevision||x.h.state.revision!==expectedLifecycleRevision||x.h.summary.createdAt!==n.createdAt:expectedRevision!==0||expectedLifecycleRevision!==undefined)return wait('STALE_EDIT');
   if(!x.h){
    const index=await storage.readHeads();
    if(index.ledger.generation!==x.r.ledger.generation||index.heads.length!==x.l.heads)return wait('HEAD_COUNT');
   }
   const rev=expectedRevision+1;
   if(!ok(rev,1))return wait('REVISION');
   const appendRevision={revision:rev,...await codec.seal('revision',x.loc,rev,n)};
   const h={id:n.id,revision:rev,summary:summary(n),state:x.h?.state??{id:n.id,revision:1,status:'ACTIVE',changedAt:n.createdAt,deletedAt:null},historyCount:(x.h?.historyCount??0)+1,historyBytes:(x.h?.historyBytes??0)+size(appendRevision)};
   const fail=await commit(x,h,appendRevision);
   return fail??{...locked,status:'LOCAL_NOTE_SAVED',revision:rev};
  }),
  change:safe(async({id,action,expectedRevision,expectedNoteRevision,at})=>{
   const x=await current(id);
   if(!x.n||x.h.revision!==expectedNoteRevision||!['trash','restore'].includes(action))return wait('STALE_NOTE');
   const t=transitionTrash({state:x.h.state,action,expectedRevision,at,syntheticOnly:true});
   if(t.status!=='TRASH_TRANSITION_READY')return t;
   const fail=await commit(x,{...x.h,state:t.state});
   return fail??t;
  })
 });
}
