import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openNoteSnapshotStore} from './invest-note-snapshot-store.mjs';
const id='KR:KOSPI:000001',asOf='2026-12-30T07:00:00.000Z';
const base=()=>({note:{id:'n1',category:'instrument',title:'투자',body:'기록',createdAt:'2026-12-30T09:00:00.000Z',instrumentId:id},quote:{instrumentId:id,asOf,syntheticOnly:true,currency:'KRW',close:'1000',final:true},position:{instrumentId:id,asOf,syntheticOnly:true,currency:'KRW',accountId:'kiwoom-isa',averagePrice:'900',quantity:'2'},decision:{instrumentId:id,asOf,syntheticOnly:true,signal:'BUY',reason:'fixture',quoteAsOf:asOf}});
function use(fn){const db=new DatabaseSync(':memory:');try{fn(openNoteSnapshotStore(db,{sandboxAuthorized:true}),base(),db)}finally{db.close()}}
test('attach exact revision and preserve after edit',()=>use((s,x)=>{s.save(x.note,0);assert.equal(s.attach(x,1).status,'LOCAL_SNAPSHOT_SAVED');s.save({...x.note,body:'수정'},1);assert.equal(s.read('n1',1).snapshot.quote.close,'1000');assert.equal(s.read('n1',2).status,'WAIT')}));
test('duplicate cannot overwrite',()=>use((s,x)=>{s.save(x.note,0);s.attach(x,1);x.quote.close='2000';assert.equal(s.attach(x,1).status,'WAIT');assert.equal(s.read('n1',1).snapshot.quote.close,'1000')}));
test('missing revision blocked',()=>use((s,x)=>assert.equal(s.attach(x,1).status,'WAIT')));
test('mismatched note blocked',()=>use((s,x)=>{s.save(x.note,0);x.note.body='다른 내용';assert.equal(s.attach(x,1).status,'WAIT')}));
test('insert failure rollback',()=>use((s,x,db)=>{s.save(x.note,0);db.exec("CREATE TRIGGER fail BEFORE INSERT ON research_note_snapshots BEGIN SELECT RAISE(ABORT,'test'); END");assert.equal(s.attach(x,1).status,'WAIT');assert.equal(s.read('n1',1).status,'WAIT');assert.equal(s.history('n1').versions.length,1)}));
