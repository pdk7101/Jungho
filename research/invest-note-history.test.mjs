import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openNoteHistory} from './invest-note-history.mjs';
import {openNoteStore} from './invest-note-store.mjs';
const n={id:'n1',category:'memo',title:'투자',body:'최초 판단',createdAt:'2026-12-30T09:00:00.000Z'};
function use(fn){const db=new DatabaseSync(':memory:');try{fn(db)}finally{db.close()}}
test('preserves original and edited text',()=>use(db=>{const s=openNoteHistory(db,{sandboxAuthorized:true});s.save(n,0);s.save({...n,body:'변경'},1);assert.deepEqual(s.history('n1').versions.map(v=>v.note.body),['최초 판단','변경'])}));
test('stale edit adds no history',()=>use(db=>{const s=openNoteHistory(db,{sandboxAuthorized:true});s.save(n,0);s.save(n,0);assert.equal(s.history('n1').versions.length,1)}));
test('history failure rolls back note',()=>use(db=>{const s=openNoteHistory(db,{sandboxAuthorized:true});s.save(n,0);db.exec("CREATE TRIGGER fail BEFORE INSERT ON research_note_history BEGIN SELECT RAISE(ABORT,'test'); END");assert.equal(s.save({...n,body:'변경'},1).status,'WAIT');assert.equal(s.search().notes[0].body,n.body)}));
test('existing current revision migrated without invented history',()=>use(db=>{const s=openNoteStore(db,{sandboxAuthorized:true});s.save(n,0);s.save(n,1);const h=openNoteHistory(db,{sandboxAuthorized:true});assert.deepEqual(h.history('n1').versions.map(v=>v.revision),[2])}));
test('reopen and invalid identity',()=>use(db=>{openNoteHistory(db,{sandboxAuthorized:true}).save(n,0);const s=openNoteHistory(db,{sandboxAuthorized:true});assert.equal(s.history('n1').versions.length,1);assert.equal(s.history('').status,'WAIT')}));
