import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openNoteHistory} from './invest-note-history.mjs';
import {openTrashStore} from './note-trash-store.mjs';
import {readLifecycleNoteDetail,reviewActiveNote} from './note-trash-access.mjs';
const opts={sandboxAuthorized:true,syntheticOnly:true,id:'a',revision:1};
test('active detail, trash-only detail, blocked analysis and restored access',()=>{const db=new DatabaseSync(':memory:');try{const notes=openNoteHistory(db,opts),trash=openTrashStore(db,opts);notes.save({id:'a',category:'memo',title:'test',body:'synthetic',createdAt:'2026-12-30T00:00:00.000Z'},0);assert.equal(readLifecycleNoteDetail(db,opts).status,'NOTE_DETAIL_READY');assert.equal(readLifecycleNoteDetail(db,{...opts,revision:2}).status,'WAIT');trash.change({id:'a',action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2026-12-30T01:00:00.000Z'});assert.equal(readLifecycleNoteDetail(db,opts).reason,'LIFECYCLE_BLOCKED');assert.equal(readLifecycleNoteDetail(db,{...opts,trash:true}).status,'NOTE_DETAIL_READY');assert.equal(reviewActiveNote(db,opts).reason,'LIFECYCLE_BLOCKED');trash.change({id:'a',action:'restore',expectedRevision:2,expectedNoteRevision:1,at:'2026-12-30T02:00:00.000Z'});assert.equal(readLifecycleNoteDetail(db,opts).status,'NOTE_DETAIL_READY');assert.notEqual(reviewActiveNote(db,opts).reason,'LIFECYCLE_BLOCKED')}finally{db.close()}});
