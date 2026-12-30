import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openSyntheticNoteSession} from './note-trash-save-boundary.mjs';
import {saveLifecycleEdit} from './note-trash-atomic-edit.mjs';
test('stale editor cannot overwrite after trash and restore; fresh editor preserves history',()=>{const db=new DatabaseSync(':memory:');try{
 const flags={sandboxAuthorized:true,syntheticOnly:true},s=openSyntheticNoteSession(db,flags);
 const note={id:'a',category:'memo',title:'original',body:'synthetic',createdAt:'2026-12-30T00:00:00.000Z'};
 assert.equal(s.save({note,expectedRevision:0}).status,'LOCAL_NOTE_SAVED');
 const edit=l=>saveLifecycleEdit(db,{...flags,note:{...note,title:'changed'},expectedRevision:1,expectedLifecycleRevision:l});
 assert.equal(s.change({id:'a',action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2026-12-30T01:00:00.000Z'}).status,'TRASH_TRANSITION_READY');
 assert.equal(edit(1).status,'WAIT');
 assert.equal(s.change({id:'a',action:'restore',expectedRevision:2,expectedNoteRevision:1,at:'2026-12-30T02:00:00.000Z'}).status,'TRASH_TRANSITION_READY');
 assert.equal(edit(1).status,'WAIT');assert.equal(edit(3).revision,2);
 assert.equal(db.prepare('SELECT count(*) AS n FROM research_note_history').get().n,2);
 assert.equal(edit(3).status,'WAIT');
 }finally{db.close()}});

import {dispatchTrashRequest} from './note-trash-request.mjs';
test('serialized guarded save rejects stale lifecycle and accepts current revision',()=>{const db=new DatabaseSync(':memory:');try{const flags={sandboxAuthorized:true,syntheticOnly:true},s=openSyntheticNoteSession(db,flags);const note={id:'b',category:'memo',title:'original',body:'synthetic',createdAt:'2026-12-30T00:00:00.000Z'};assert.equal(s.save({note,expectedRevision:0}).status,'LOCAL_NOTE_SAVED');const save=l=>dispatchTrashRequest(s,JSON.parse(JSON.stringify({action:'save',args:{note:{...note,title:'new'},expectedRevision:1,expectedLifecycleRevision:l}})),flags);assert.equal(save(2).status,'WAIT');assert.equal(save(1).revision,2)}finally{db.close()}});
