import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openSyntheticNoteSession} from './note-trash-save-boundary.mjs';
import {createNoteListCache} from './note-trash-list-cache.mjs';
test('cached list matches canonical query, isolates returned data and invalidates on writes',()=>{const db=new DatabaseSync(':memory:');try{
 const flags={sandboxAuthorized:true,syntheticOnly:true},s=openSyntheticNoteSession(db,flags),c=createNoteListCache(db,flags);
 const note={id:'a',category:'memo',title:'가상 기록',body:'검색 본문',createdAt:'2026-12-30T00:00:00.000Z'};
 assert.equal(s.save({note,expectedRevision:0}).status,'LOCAL_NOTE_SAVED');
 const opts={query:'본문'};const first=c.list(opts);assert.deepEqual(first,s.list(opts));first.items[0].title='tampered';assert.equal(c.list(opts).items[0].title,note.title);
 assert.equal(s.save({note:{...note,title:'updated'},expectedRevision:1,expectedLifecycleRevision:1}).status,'LOCAL_NOTE_SAVED');assert.equal(c.list(opts).items[0].title,'updated');
 assert.equal(s.change({id:'a',action:'trash',expectedRevision:1,expectedNoteRevision:2,at:'2026-12-30T01:00:00.000Z'}).status,'TRASH_TRANSITION_READY');assert.equal(c.list(opts).total,0);assert.equal(c.list({...opts,trash:true}).total,1);
 assert.equal(c.list({page:0}).status,'WAIT');
 }finally{db.close()}});

test('cached list invalidates after committed changes from a second SQLite connection',()=>{const dir=mkdtempSync(join(tmpdir(),'ieum-cache-'));const path=join(dir,'synthetic.sqlite');const a=new DatabaseSync(path),b=new DatabaseSync(path);try{
 const flags={sandboxAuthorized:true,syntheticOnly:true},s=openSyntheticNoteSession(a,flags),other=openSyntheticNoteSession(b,flags);
 const note={id:'a',category:'memo',title:'가상 기록',body:'검색 본문',createdAt:'2026-12-30T00:00:00.000Z'};
 assert.equal(s.save({note,expectedRevision:0}).status,'LOCAL_NOTE_SAVED');
 assert.equal(s.list({}).items[0].title,note.title);
 assert.equal(other.save({note:{...note,title:'external edit'},expectedRevision:1,expectedLifecycleRevision:1}).status,'LOCAL_NOTE_SAVED');
 assert.equal(s.list({}).items[0].title,'external edit');
 assert.equal(other.change({id:'a',action:'trash',expectedRevision:1,expectedNoteRevision:2,at:'2026-12-30T01:00:00.000Z'}).status,'TRASH_TRANSITION_READY');
 assert.equal(s.list({}).total,0);assert.equal(s.list({trash:true}).total,1);
 }finally{b.close();a.close();rmSync(dir,{recursive:true,force:true})}});
