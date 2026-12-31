// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic read-only page snapshot experiment.
// Not an authorization boundary, vault, migration, or production adapter.
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createCipheriv,createDecipheriv,hkdfSync} from 'node:crypto';
import {buildNoteList} from './invest-note-view.mjs';
const LIMIT=1024*1024, PAGE=20, MAX_PAGE=50;
const gen=n=>Number.isSafeInteger(n)&&n>=0;
const lock={researchOnly:true,storageAuthorized:false,providerCalls:0};
const wait=()=>({...lock,status:'WAIT',reason:'PAGE_INDEX_BLOCKED'});
export function openSyntheticPageIndex(db,{owner,key,syntheticOnly=false,initialize=false}={}){
 if(syntheticOnly!==true||!(db instanceof DatabaseSync)||!db.location()||db.isTransaction||
    typeof owner!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(owner)||!Buffer.isBuffer(key)||key.length!==32)throw Error('INDEX_CONFIGURATION');
 const enc=Buffer.from(hkdfSync('sha256',key,Buffer.from(owner),Buffer.from('IEUM_PAGE_EXPERIMENT_V1'),32));
 let closed=false;
 const aad=(generation,page)=>Buffer.from(JSON.stringify(['IEUM_PAGE_EXPERIMENT_V1',owner,generation,page]));
 function seal(g,p,value){
  const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',enc,iv),plain=Buffer.from(JSON.stringify(value));
  try{c.setAAD(aad(g,p));const data=Buffer.concat([c.update(plain),c.final()]);return {iv,tag:c.getAuthTag(),data}}finally{plain.fill(0)}
 }
 function unseal(g,p,row){
  if(!row||row.generation!==g||row.iv.length!==12||row.tag.length!==16||!row.data||row.data.byteLength>LIMIT)throw Error('INDEX_AUTH');
  const c=createDecipheriv('aes-256-gcm',enc,row.iv);c.setAAD(aad(g,p));c.setAuthTag(row.tag);
  const a=c.update(row.data);let b,plain;
  try{b=c.final();plain=Buffer.concat([a,b]);return JSON.parse(plain.toString())}finally{a.fill(0);b?.fill(0);plain?.fill(0)}
 }
 function tx(write,fn){
  if(closed||db.isTransaction)throw Error('INDEX_CLOSED');
  db.exec(write?'BEGIN IMMEDIATE':'BEGIN');
  try{const r=fn();db.exec('COMMIT');return r}catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
 }
 function get(p){return db.prepare('SELECT generation,iv,tag,CASE WHEN length(data)<=? THEN data END AS data FROM research_note_page_experiment WHERE owner=? AND page=?').get(LIMIT,owner,p)}
 function root(row){
  if(!gen(row?.generation))throw Error('INDEX_ROOT');
  const v=unseal(row.generation,0,row);
  if(!gen(v.total)||v.total>1000||v.pages!==Math.ceil(v.total/PAGE))throw Error('INDEX_ROOT');
  return v;
 }
 function put(g,p,s){db.prepare('INSERT INTO research_note_page_experiment VALUES(?,?,?,?,?,?)').run(owner,p,g,s.iv,s.tag,s.data)}
 try{if(initialize)tx(true,()=>{
  db.exec('CREATE TABLE IF NOT EXISTS research_note_page_experiment(owner TEXT NOT NULL,page INTEGER NOT NULL,generation INTEGER NOT NULL,iv BLOB NOT NULL,tag BLOB NOT NULL,data BLOB NOT NULL,PRIMARY KEY(owner,page)) STRICT');
  if(get(0))throw Error('INDEX_EXISTS');
  put(0,0,seal(0,0,{total:0,pages:0}));
 });tx(false,()=>root(get(0)))}catch(e){enc.fill(0);throw e}
 return Object.freeze({
  close(){closed=true;enc.fill(0)},
  // Trusted synthetic source snapshot only. Explicit full rebuild from canonical input; reads never silently repair.
  publish({records,expectedGeneration,sourceGeneration}={}){
   try{return tx(true,()=>{
    if(!gen(expectedGeneration)||!gen(sourceGeneration)||sourceGeneration<=expectedGeneration)throw Error('INDEX_GENERATION');
    const old=get(0);root(old);if(old.generation!==expectedGeneration)throw Error('INDEX_STALE');
    const first=buildNoteList({records,syntheticOnly:true});
    if(first.status!=='NOTE_LIST_READY')throw Error('INDEX_RECORDS');
    const pages=Math.ceil(first.total/PAGE),sealed=[seal(sourceGeneration,0,{total:first.total,pages})];
    for(let p=1;p<=pages;p++){
     const list=p===1?first:buildNoteList({records,page:p,syntheticOnly:true});
     if(list.status!=='NOTE_LIST_READY')throw Error('INDEX_RECORDS');
     sealed.push(seal(sourceGeneration,p,list.items));
    }
    const cipherBytes=sealed.reduce((n,s)=>n+s.data.length,0);
    if(cipherBytes+28*sealed.length>LIMIT)throw Error('INDEX_CAP');
    const deletedRows=db.prepare('DELETE FROM research_note_page_experiment WHERE owner=?').run(owner).changes;
    for(let p=0;p<sealed.length;p++)put(sourceGeneration,p,sealed[p]);
    return {...lock,status:'PAGE_INDEX_PUBLISHED',cipherBytes,insertedRows:sealed.length,deletedRows:Number(deletedRows)};
   })}catch{return wait()}
  },
  // expectedSourceGeneration must come from the trusted source in a future atomic integration.
  read({page=1,expectedSourceGeneration}={}){
   try{return tx(false,()=>{
    if(!gen(expectedSourceGeneration)||!Number.isSafeInteger(page)||page<1||page>MAX_PAGE)throw Error('INDEX_INPUT');
    const row=get(0),v=root(row);
    if(row.generation!==expectedSourceGeneration)throw Error('INDEX_STALE');
    let items=[],readRows=1,readCipherBytes=row.data.byteLength;
    if(page<=v.pages){
     const entry=get(page);items=unseal(expectedSourceGeneration,page,entry);
     if(!Array.isArray(items)||items.length!==Math.min(PAGE,v.total-(page-1)*PAGE))throw Error('INDEX_PAGE');
     readRows++;readCipherBytes+=entry.data.byteLength;
    }
    return {...lock,status:'NOTE_LIST_READY',total:v.total,page,pageSize:PAGE,items,readRows,readCipherBytes};
   })}catch{return wait()}
  }
 });
}
