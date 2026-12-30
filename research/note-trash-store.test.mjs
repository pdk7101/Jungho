import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openNoteHistory} from './invest-note-history.mjs';
import {openTrashStore} from './note-trash-store.mjs';
test('trash and restore preserve note and history, reject stale and purge',()=>{const db=new DatabaseSync(':memory:');try{const opts={sandboxAuthorized:true,syntheticOnly:true};const notes=openNoteHistory(db,opts);const n={id:'a',category:'memo',title:'test',body:'synthetic',createdAt:'2026-12-30T00:00:00.000Z'};assert.equal(notes.save(n,0).status,'LOCAL_NOTE_SAVED');const before=notes.history('a');const store=openTrashStore(db,opts);const req={id:'a',action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2026-12-30T01:00:00.000Z'};assert.equal(store.change(req).state.status,'TRASHED');assert.equal(store.change(req).status,'WAIT');assert.equal(store.change({...req,action:'purge'}).status,'WAIT');assert.equal(store.change({...req,action:'restore',expectedRevision:2,at:'2026-12-30T02:00:00.000Z'}).state.status,'ACTIVE');assert.deepEqual(notes.history('a'),before)}finally{db.close()}});
