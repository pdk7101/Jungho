import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openSyntheticNoteSession} from './note-trash-save-boundary.mjs';
test('session saves revisions and blocks trashed and purged identities',()=>{const db=new DatabaseSync(':memory:');try{
 const s=openSyntheticNoteSession(db,{sandboxAuthorized:true,syntheticOnly:true});
 const note={id:'a',category:'memo',title:'synthetic',body:'test',createdAt:'2026-12-30T00:00:00.000Z'};
 const save=(revision)=>s.save({note,expectedRevision:revision,...(revision?{expectedLifecycleRevision:1}:{})});
 assert.equal(save(0).status,'LOCAL_NOTE_SAVED');
 assert.equal(s.save({note,expectedRevision:1}).status,'WAIT');
 assert.equal(save(1).revision,2);
 assert.equal(save(1).status,'WAIT');
 assert.equal(s.change({id:'a',action:'trash',expectedRevision:1,expectedNoteRevision:2,at:'2026-12-30T01:00:00.000Z'}).status,'TRASH_TRANSITION_READY');
 assert.equal(save(2).status,'WAIT');
 assert.equal(s.purge({id:'a',expectedRevision:2,expectedNoteRevision:2,confirmed:true,at:'2026-12-30T02:00:00.000Z'}).status,'TRASH_PURGED');
 assert.equal(save(0).status,'WAIT');
 assert.equal(s.list({}).total,0);
}finally{db.close()}});

import {dispatchTrashRequest} from './note-trash-request.mjs';
import {createTrashUIClient} from './note-trash-ui-client.mjs';
test('serialized browser save reaches guarded SQLite session',async()=>{const db=new DatabaseSync(':memory:');try{const flags={sandboxAuthorized:true,syntheticOnly:true};const s=openSyntheticNoteSession(db,flags);const c=createTrashUIClient({syntheticOnly:true,send:r=>dispatchTrashRequest(s,r,flags)});const note={id:'b',category:'memo',title:'synthetic',body:'test',createdAt:'2026-12-30T00:00:00.000Z'};assert.equal((await c.save({note,expectedRevision:0})).status,'LOCAL_NOTE_SAVED');assert.equal((await c.save({note,expectedRevision:0})).status,'WAIT');assert.equal((await c.save({note,expectedRevision:-1})).status,'WAIT');assert.equal((await c.detail({id:'b',revision:1})).status,'NOTE_DETAIL_READY');}finally{db.close()}});
