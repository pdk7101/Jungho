// IEUM INVEST — 박정호 / AI assistance 이음. Offline UI request integration.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openNoteHistory} from './invest-note-history.mjs';
import {openTrashController} from './note-trash-controller.mjs';
import {installTrashWriteGuard} from './note-trash-guard.mjs';
import {dispatchTrashRequest} from './note-trash-request.mjs';
const flags={sandboxAuthorized:true,syntheticOnly:true};
test('UI requests traverse real local controller and preserve active records',()=>{const db=new DatabaseSync(':memory:');try{
const notes=openNoteHistory(db,flags),c=openTrashController(db,flags);installTrashWriteGuard(db,flags);
for(const id of ['a','b'])assert.equal(notes.save({id,category:'memo',title:id,body:'synthetic',createdAt:'2026-12-30T00:00:00.000Z'},0).status,'LOCAL_NOTE_SAVED');
const send=(action,args={})=>dispatchTrashRequest(c,JSON.parse(JSON.stringify({action,args})),flags);
assert.equal(send('list').total,2);
const move=(id,action,expectedRevision,at)=>send('change',{id,action,expectedRevision,expectedNoteRevision:1,at});
assert.equal(move('a','trash',1,'2026-12-30T01:00:00.000Z').status,'TRASH_TRANSITION_READY');
assert.equal(send('detail',{id:'a',revision:1}).status,'WAIT');
assert.equal(send('detail',{id:'a',revision:1,trash:true}).status,'NOTE_DETAIL_READY');
const old=send('targets').targets;
assert.equal(move('a','restore',2,'2026-12-30T02:00:00.000Z').status,'TRASH_TRANSITION_READY');
assert.equal(send('empty',{targets:old,confirmed:true,at:'2026-12-30T03:00:00.000Z'}).status,'WAIT');
assert.equal(move('a','trash',3,'2026-12-30T04:00:00.000Z').status,'TRASH_TRANSITION_READY');
const fresh=send('targets').targets;
assert.equal(send('empty',{targets:fresh,confirmed:false,at:'2026-12-30T05:00:00.000Z'}).status,'WAIT');
assert.equal(send('empty',{targets:fresh,confirmed:true,at:'2026-12-30T05:00:00.000Z'}).status,'TRASH_EMPTIED');
assert.equal(send('list').total,1);assert.equal(send('list',{trash:true}).total,0);
assert.equal(send('detail',{id:'b',revision:1}).status,'NOTE_DETAIL_READY');
}finally{db.close()}});
