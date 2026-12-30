import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openNoteHistory} from './invest-note-history.mjs';
import {openTrashStore} from './note-trash-store.mjs';
import {installTrashWriteGuard} from './note-trash-guard.mjs';
test('trash blocks existing save route and restore re-enables it',()=>{const db=new DatabaseSync(':memory:');try{const opts={sandboxAuthorized:true,syntheticOnly:true};const notes=openNoteHistory(db,opts);const n={id:'a',category:'memo',title:'test',body:'synthetic',createdAt:'2026-12-30T00:00:00.000Z'};assert.equal(notes.save(n,0).status,'LOCAL_NOTE_SAVED');const trash=openTrashStore(db,opts);assert.equal(installTrashWriteGuard(db,opts).status,'TRASH_GUARD_READY');const req={id:'a',action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2026-12-30T01:00:00.000Z'};assert.equal(trash.change(req).status,'TRASH_TRANSITION_READY');assert.equal(notes.save({...n,body:'blocked'},1).status,'WAIT');assert.equal(notes.history('a').versions.length,1);assert.equal(trash.change({...req,action:'restore',expectedRevision:2,at:'2026-12-30T02:00:00.000Z'}).status,'TRASH_TRANSITION_READY');assert.equal(notes.save({...n,body:'restored'},1).status,'LOCAL_NOTE_SAVED');assert.equal(notes.history('a').versions.length,2)}finally{db.close()}});
