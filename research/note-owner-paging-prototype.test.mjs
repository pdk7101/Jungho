import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync,statSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepareNote} from './invest-note.mjs';
import {buildNoteList} from './invest-note-view.mjs';
import {openSyntheticPageIndex} from './note-owner-paging-prototype.mjs';
const records=n=>Array.from({length:n},(_,i)=>({revision:1,note:prepareNote({id:'fixture-'+(i+1),title:'Synthetic journal '+(i+1),body:'합성 투자 일지 / synthetic memo. '.repeat(24),category:'memo',createdAt:'2026-12-30T00:00:00.000Z'}).note}));
function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'ieum-pages-')),path=join(dir,'index.sqlite'),db=new DatabaseSync(path),key=randomBytes(32),opened=[];
 const open=(opts={})=>{const index=openSyntheticPageIndex(db,{owner:'opaque-fixture',key,syntheticOnly:true,...opts});opened.push(index);return index};
 try{fn({db,key,path,open})}finally{opened.forEach(x=>x.close());key.fill(0);db.close();rmSync(dir,{recursive:true,force:true})}
}
test('first/middle/last and empty pages preserve existing list contract at 10/50/100/1000',()=>fixture(({open,path})=>{
 const index=open({initialize:true});let g=0;
 for(const n of [10,50,100,1000]){
  const rows=records(n),start=process.cpuUsage(),published=index.publish({records:rows,expectedGeneration:g,sourceGeneration:++g}),cpu=process.cpuUsage(start);
  assert.equal(published.status,'PAGE_INDEX_PUBLISHED');
  const last=Math.ceil(n/20),p=Math.max(1,Math.ceil(last/2));
  for(const page of new Set([1,p,last,Math.min(50,last+1)])){
   const actual=index.read({page,expectedSourceGeneration:g}),expected=buildNoteList({records:rows,page,syntheticOnly:true});
   const {readRows,readCipherBytes,...contract}=actual;
   assert.deepEqual(contract,expected);assert.ok(readRows<=2);assert.ok(readCipherBytes>0);
  }
  const samples=Array.from({length:5},()=>{const t=process.cpuUsage(),r=index.read({expectedSourceGeneration:g}),d=process.cpuUsage(t);return {...r,cpuMicros:d.user+d.system}});
  console.log('PAGE_EVIDENCE '+JSON.stringify({notes:n,readRows:samples[0].readRows,readCipherBytes:samples[0].readCipherBytes,meanReadCpuMs:samples.reduce((a,b)=>a+b.cpuMicros,0)/5000,rebuildCpuMs:(cpu.user+cpu.system)/1000,cipherBytes:published.cipherBytes,insertedRows:published.insertedRows,deletedRows:published.deletedRows,dbFileBytes:statSync(path).size}));
 }
 const bytes=readFileSync(path);for(const marker of ['Synthetic journal','fixture-1','synthetic memo','2026-12-30', 'memo',])assert.equal(bytes.includes(marker),false);
}));
test('stale publication, missing page, wrong generation, altered page and cross-owner substitution fail closed',()=>fixture(({db,open})=>{
 const a=open({initialize:true}),b=open({initialize:true,owner:'other-owner'}),rows=records(21);
 assert.equal(a.publish({records:rows,expectedGeneration:0,sourceGeneration:1}).status,'PAGE_INDEX_PUBLISHED');
 assert.equal(b.publish({records:rows,expectedGeneration:0,sourceGeneration:1}).status,'PAGE_INDEX_PUBLISHED');
 assert.equal(a.publish({records:rows,expectedGeneration:0,sourceGeneration:2}).status,'WAIT');
 assert.equal(a.read({expectedSourceGeneration:2}).status,'WAIT');
 const other=db.prepare("SELECT iv,tag,data FROM research_note_page_experiment WHERE owner='other-owner' AND page=1").get();
 db.prepare("UPDATE research_note_page_experiment SET iv=?,tag=?,data=? WHERE owner='opaque-fixture' AND page=1").run(other.iv,other.tag,other.data);
 assert.equal(a.read({expectedSourceGeneration:1}).status,'WAIT');
 db.exec("DELETE FROM research_note_page_experiment WHERE owner='opaque-fixture' AND page=2");
 assert.equal(a.read({page:2,expectedSourceGeneration:1}).status,'WAIT');
 assert.equal(b.read({expectedSourceGeneration:1}).status,'NOTE_LIST_READY');
}));
test('interrupted replacement preserves previous snapshot; new generation handles boundary and edited title',()=>fixture(({db,open})=>{
 const a=open({initialize:true}),rows=records(20);
 assert.equal(a.publish({records:rows,expectedGeneration:0,sourceGeneration:1}).status,'PAGE_INDEX_PUBLISHED');
 const previous=a.read({expectedSourceGeneration:1});
 const next=records(21);next[0].note.title='Updated title';
 db.exec("CREATE TRIGGER fail_page BEFORE INSERT ON research_note_page_experiment WHEN NEW.page=2 BEGIN SELECT RAISE(ABORT,'fixture'); END");
 assert.equal(a.publish({records:next,expectedGeneration:1,sourceGeneration:2}).status,'WAIT');
 assert.deepEqual(a.read({expectedSourceGeneration:1}),previous);
 db.exec('DROP TRIGGER fail_page');
 const r=a.publish({records:next,expectedGeneration:1,sourceGeneration:2});assert.equal(r.status,'PAGE_INDEX_PUBLISHED');
 assert.equal(a.read({expectedSourceGeneration:1}).status,'WAIT');
 assert.equal(a.read({page:2,expectedSourceGeneration:2}).items.length,1);
 assert.equal(a.read({expectedSourceGeneration:2}).items[0].title,'Updated title');
}));

test('same-size single note edit exposes rebuild amplification',()=>fixture(({open})=>{
 const a=open({initialize:true}),rows=records(100);
 assert.equal(a.publish({records:rows,expectedGeneration:0,sourceGeneration:1}).status,'PAGE_INDEX_PUBLISHED');
 rows[0].revision=2;rows[0].note.title='Edited fixture';
 const t=process.cpuUsage(),r=a.publish({records:rows,expectedGeneration:1,sourceGeneration:2}),d=process.cpuUsage(t);
 assert.equal(r.status,'PAGE_INDEX_PUBLISHED');assert.equal(r.insertedRows,6);assert.equal(r.deletedRows,6);
 assert.deepEqual(a.read({expectedSourceGeneration:2}).items,buildNoteList({records:rows,syntheticOnly:true}).items);
 console.log('EDIT_EVIDENCE '+JSON.stringify({notes:100,cipherBytes:r.cipherBytes,insertedRows:r.insertedRows,deletedRows:r.deletedRows,cpuMs:(d.user+d.system)/1000}));
}));
test('tampering, same-owner page swap, wrong key and missing root fail closed',()=>fixture(({db,open})=>{
 const a=open({initialize:true}),rows=records(41);
 assert.equal(a.publish({records:rows,expectedGeneration:0,sourceGeneration:1}).status,'PAGE_INDEX_PUBLISHED');
 const key=randomBytes(32);try{assert.throws(()=>open({key}))}finally{key.fill(0)}
 const get=p=>db.prepare("SELECT iv,tag,data FROM research_note_page_experiment WHERE owner='opaque-fixture' AND page=?").get(p);
 const set=(p,r)=>db.prepare("UPDATE research_note_page_experiment SET iv=?,tag=?,data=? WHERE owner='opaque-fixture' AND page=?").run(r.iv,r.tag,r.data,p);
 const original=get(1),altered={...original,data:Buffer.from(original.data)};altered.data[0]^=1;set(1,altered);
 assert.equal(a.read({expectedSourceGeneration:1}).status,'WAIT');
 set(1,get(2));assert.equal(a.read({expectedSourceGeneration:1}).status,'WAIT');
 set(1,original);assert.equal(a.read({expectedSourceGeneration:1}).status,'NOTE_LIST_READY');
 db.exec("DELETE FROM research_note_page_experiment WHERE owner='opaque-fixture' AND page=0");
 assert.equal(a.read({expectedSourceGeneration:1}).status,'WAIT');assert.throws(()=>open());
}));
