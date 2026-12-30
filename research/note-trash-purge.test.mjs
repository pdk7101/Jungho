import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openNoteHistory} from './invest-note-history.mjs';
import {openTrashStore} from './note-trash-store.mjs';
import {purgeTrashNote} from './note-trash-purge.mjs';
const opts={sandboxAuthorized:true,syntheticOnly:true,confirmed:true,id:'a',expectedRevision:2,expectedNoteRevision:2,at:'2026-12-30T02:00:00.000Z'};
function setup(){const db=new DatabaseSync(':memory:');const notes=openNoteHistory(db,opts);const trash=openTrashStore(db,opts);for(const id of ['a','b']){const n={id,category:'memo',title:id,body:'synthetic',createdAt:'2026-12-30T00:00:00.000Z'};notes.save(n,0);notes.save({...n,body:'revised'},1)}trash.change({id:'a',action:'trash',expectedRevision:1,expectedNoteRevision:2,at:'2026-12-30T01:00:00.000Z'});return db}
const count=(db,t,id)=>db.prepare('SELECT count(*) n FROM '+t+' WHERE id=?').get(id).n;
test('confirmed purge removes only target and retains marker',()=>{const db=setup();try{assert.equal(purgeTrashNote(db,{...opts,confirmed:false}).status,'WAIT');assert.equal(purgeTrashNote(db,{...opts,expectedNoteRevision:1}).status,'WAIT');assert.equal(purgeTrashNote(db,{...opts,id:'b'}).status,'WAIT');assert.equal(purgeTrashNote(db,opts).status,'TRASH_PURGED');assert.equal(count(db,'research_notes','a'),0);assert.equal(count(db,'research_note_history','a'),0);assert.equal(count(db,'research_note_history','b'),2);assert.equal(db.prepare("SELECT status FROM research_note_lifecycle WHERE id='a'").get().status,'PURGED')}finally{db.close()}});
test('failed state update rolls back all deletes',()=>{const db=setup();try{db.exec("CREATE TRIGGER reject_purge BEFORE UPDATE ON research_note_lifecycle BEGIN SELECT RAISE(ABORT,'test'); END");assert.equal(purgeTrashNote(db,opts).status,'WAIT');assert.equal(count(db,'research_notes','a'),1);assert.equal(count(db,'research_note_history','a'),2)}finally{db.close()}});
