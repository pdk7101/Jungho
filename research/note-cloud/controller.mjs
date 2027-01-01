// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic D1 controller candidate.
// Reuses verified draft validation and lifecycle rules, incremental ledger and encrypted row format.
import {prepareNote} from '../invest-note.mjs';
import {transitionTrash} from '../note-trash.mjs';
const locked={storageAuthorized:false,researchOnly:true,providerCalls:0};
const wait=reason=>({...locked,status:'WAIT',reason});
const ok=(v,min=0)=>Number.isSafeInteger(v)&&v>=min;
const iso=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const size=b=>b.data.length+28;
const summary=n=>({id:n.id,title:n.title,category:n.category,instrumentId:n.instrumentId,createdAt:n.createdAt});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createCloudNoteController({storage,codec,syntheticOnly=false,maxBytes=1048576}={}){
 if(syntheticOnly!==true||!storage||!codec||!ok(maxBytes,1024)||maxBytes>1048576)throw Error('CONTROLLER_CONFIGURATION');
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
 async function commit(x,h,appendRevision){
  const g=x.r.head?.generation??0,box=await codec.seal('head',x.loc,g+1,h);
  const l={...x.l,bytes:x.l.bytes+size(box)-(x.r.head?size(x.r.head):0)+(appendRevision?size(appendRevision):0),heads:x.l.heads+(x.h?0:1),revisions:x.l.revisions+(appendRevision?1:0)};
  if(!validLedger(l))return wait('CAPACITY');
  await storage.commit({expectedGeneration:x.r.ledger.generation,ledger:await codec.seal('owner','',x.r.ledger.generation+1,l),locator:x.loc,expectedHeadGeneration:g,head:box,appendRevision});
  return null;
 }
 const safe=fn=>async args=>{try{return await fn(args??{})}catch{return wait('STALE_OR_BLOCKED')}};
 return Object.freeze({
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
