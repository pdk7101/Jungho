import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openNoteStore} from './invest-note-store.mjs';
const n={id:'n1',category:'memo',title:'투자',body:'장기 보유',createdAt:'2026-12-30T09:00:00.000Z'};
function use(fn){const db=new DatabaseSync(':memory:');try{fn(openNoteStore(db,{sandboxAuthorized:true}),db)}finally{db.close()}}
test('save and search',()=>use(s=>{assert.equal(s.save(n,0).revision,1);assert.equal(s.search('장기').notes.length,1);assert.equal(s.search('없는').notes.length,0)}));
test('edit and stale revision',()=>use(s=>{s.save(n,0);assert.equal(s.save({...n,body:'수정'},1).revision,2);assert.equal(s.save(n,1).status,'WAIT');assert.equal(s.search().notes[0].body,'수정')}));
test('creation date preserved',()=>use(s=>{s.save(n,0);assert.equal(s.save({...n,createdAt:'2026-12-31T09:00:00.000Z'},1).status,'WAIT')}));
test('rollback on insert failure',()=>use((s,db)=>{db.exec("CREATE TRIGGER fail BEFORE INSERT ON research_notes BEGIN SELECT RAISE(ABORT,'test'); END");assert.equal(s.save(n,0).status,'WAIT');assert.equal(s.search().notes.length,0)}));
test('explicit sandbox and locked output',()=>use((s,db)=>{assert.throws(()=>openNoteStore(db));assert.equal(s.save(n,0).storageAuthorized,false);assert.equal(s.search().providerCalls,0)}));
