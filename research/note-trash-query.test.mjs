import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openNoteHistory} from './invest-note-history.mjs';
import {openTrashStore} from './note-trash-store.mjs';
import {queryTrashNotes} from './note-trash-query.mjs';
test('normal search excludes trash, restore returns note, no writes during query',()=>{const db=new DatabaseSync(':memory:');try{const opts={sandboxAuthorized:true,syntheticOnly:true};const store=openNoteHistory(db,opts);for(const id of ['a','b'])assert.equal(store.save({id,category:'memo',title:id,body:'synthetic',createdAt:'2026-12-30T00:00:00.000Z'},0).status,'LOCAL_NOTE_SAVED');const trash=openTrashStore(db,opts);const req={id:'b',action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2026-12-30T01:00:00.000Z'};assert.equal(trash.change(req).status,'TRASH_TRANSITION_READY');db.exec('PRAGMA query_only=ON');assert.deepEqual(queryTrashNotes(db,opts).items.map(n=>n.id),['a']);assert.deepEqual(queryTrashNotes(db,{...opts,trash:true}).items.map(n=>n.id),['b']);assert.equal(queryTrashNotes(db,{...opts,query:'b'}).total,0);db.exec('PRAGMA query_only=OFF');assert.equal(trash.change({...req,action:'restore',expectedRevision:2,at:'2026-12-30T02:00:00.000Z'}).status,'TRASH_TRANSITION_READY');assert.equal(queryTrashNotes(db,opts).total,2)}finally{db.close()}});
