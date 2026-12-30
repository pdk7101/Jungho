import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openNoteHistory} from './invest-note-history.mjs';
import {openTrashStore} from './note-trash-store.mjs';
import {emptyTrash} from './note-trash-empty.mjs';
const opts={sandboxAuthorized:true,syntheticOnly:true,confirmed:true,id:'a',expectedRevision:2,expectedNoteRevision:2,at:'2026-12-30T02:00:00.000Z'};
function setup(){const db=new DatabaseSync(':memory:');const notes=openNoteHistory(db,opts);const trash=openTrashStore(db,opts);for(const id of ['a','b']){const n={id,category:'memo',title:id,body:'synthetic',createdAt:'2026-12-30T00:00:00.000Z'};notes.save(n,0);notes.save({...n,body:'revised'},1)}trash.change({id:'a',action:'trash',expectedRevision:1,expectedNoteRevision:2,at:'2026-12-30T01:00:00.000Z'});return db}
const count=(db,t,id)=>db.prepare('SELECT count(*) n FROM '+t+' WHERE id=?').get(id).n;
const targets=[{id:'a',expectedRevision:2,expectedNoteRevision:2}];
test('empty trash rejects stale targets and preserves active notes',()=>{const db=setup();try{assert.equal(emptyTrash(db,{...opts,targets,confirmed:false}).status,'WAIT');assert.equal(emptyTrash(db,{...opts,targets:[{...targets[0],expectedRevision:1}]}).status,'WAIT');assert.equal(emptyTrash(db,{...opts,targets}).status,'TRASH_EMPTIED');assert.equal(count(db,'research_notes','a'),0);assert.equal(count(db,'research_note_history','b'),2)}finally{db.close()}});
test('new trash entry invalidates confirmation; later failure rolls back entire batch',()=>{const db=setup();try{openTrashStore(db,opts).change({id:'b',action:'trash',expectedRevision:1,expectedNoteRevision:2,at:'2026-12-30T01:00:00.000Z'});assert.equal(emptyTrash(db,{...opts,targets}).status,'WAIT');db.exec("CREATE TRIGGER reject_b BEFORE UPDATE ON research_note_lifecycle WHEN NEW.id='b' BEGIN SELECT RAISE(ABORT,'test'); END");assert.equal(emptyTrash(db,{...opts,targets:[...targets,{id:'b',expectedRevision:2,expectedNoteRevision:2}]}).status,'WAIT');for(const id of ['a','b'])assert.equal(count(db,'research_note_history',id),2)}finally{db.close()}});
