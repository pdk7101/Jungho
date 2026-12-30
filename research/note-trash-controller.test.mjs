import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openNoteHistory} from './invest-note-history.mjs';
import {openTrashController} from './note-trash-controller.mjs';
const opts={sandboxAuthorized:true,syntheticOnly:true};
test('controller lists, confirms targets and empties only trash',()=>{const db=new DatabaseSync(':memory:');try{assert.throws(()=>openTrashController(db,{}));const notes=openNoteHistory(db,opts);const c=openTrashController(db,opts);for(const id of ['a','b'])notes.save({id,category:'memo',title:id,body:'synthetic',createdAt:'2026-12-30T00:00:00.000Z'},0);assert.equal(c.list({}).total,2);assert.equal(c.change({id:'a',action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2026-12-30T01:00:00.000Z'}).status,'TRASH_TRANSITION_READY');assert.equal(c.detail({id:'a',revision:1}).status,'WAIT');assert.equal(c.detail({id:'a',revision:1,trash:true}).status,'NOTE_DETAIL_READY');const p=c.targets();assert.equal(p.count,1);assert.equal(c.empty({targets:p.targets,confirmed:false,at:'2026-12-30T02:00:00.000Z'}).status,'WAIT');assert.equal(c.empty({targets:p.targets,confirmed:true,at:'2026-12-30T02:00:00.000Z'}).status,'TRASH_EMPTIED');assert.equal(c.list({}).total,1);assert.equal(c.list({trash:true}).total,0)}finally{db.close()}});
