import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openTimedNoteStore,readTimedNoteRevision} from './timed-note-revision.mjs';
import {prepareNote} from './invest-note.mjs';
import {prepareNoteSnapshot} from './invest-note-snapshot.mjs';
import {prepareNoteBackup} from './note-backup-envelope.mjs';
import {restoreNoteBackup} from './note-backup-restore.mjs';
const opts={sandboxAuthorized:true,syntheticOnly:true};
function row(revision){
 const createdAt='2026-12-28T08:00:00.000Z',observedAt=revision===1?createdAt:'2026-12-29T08:00:00.000Z',instrumentId='KR:KOSPI:000001';
 const note=prepareNote({id:'fixture',category:'instrument',title:'기록',body:'기록 '+revision,createdAt,instrumentId}).note;
 const c={instrumentId,syntheticOnly:true,asOf:observedAt,currency:'KRW'};
 const snapshot=prepareNoteSnapshot({note:{...note,createdAt:observedAt},quote:{...c,close:'1000',final:true},position:{...c,accountId:'fixture',averagePrice:'900',quantity:'2'},decision:{...c,signal:'BUY',reason:'fixture',quoteAsOf:observedAt}}).snapshot;
 return {note,revision,observedAt,snapshot};
}
const rows=[row(1),row(2)],backup=prepareNoteBackup({records:rows,syntheticOnly:true});
function use(fn){const db=new DatabaseSync(':memory:');try{openTimedNoteStore(db,opts);fn(db)}finally{db.close()}}
const restore=db=>restoreNoteBackup(db,{...backup,...opts});
const counts=db=>['research_notes','research_note_history','research_timed_note_snapshots'].map(t=>db.prepare('SELECT count(*) n FROM '+t).get().n);
test('restore preserves history and readable snapshots',()=>use(db=>{assert.equal(restore(db).status,'LOCAL_RESTORE_READY');assert.deepEqual(counts(db),[1,2,2]);for(const r of rows){assert.deepEqual(readTimedNoteRevision(db,{...opts,id:'fixture',revision:r.revision}).snapshot,r.snapshot)}assert.equal(JSON.parse(db.prepare('SELECT payload FROM research_notes').get().payload).body,'기록 2')}));
test('nonempty destination unchanged',()=>use(db=>{assert.equal(restore(db).status,'LOCAL_RESTORE_READY');assert.equal(restore(db).reason,'DESTINATION_NOT_EMPTY');assert.deepEqual(counts(db),[1,2,2])}));
test('late failure rolls back all records',()=>use(db=>{db.exec("CREATE TRIGGER fail_restore BEFORE INSERT ON research_timed_note_snapshots WHEN NEW.revision=2 BEGIN SELECT RAISE(ABORT,'fixture'); END");assert.equal(restore(db).reason,'RESTORE_BLOCKED');assert.deepEqual(counts(db),[0,0,0]);assert.equal(db.isTransaction,false)}));
test('corrupt backup leaves empty store',()=>use(db=>{assert.equal(restoreNoteBackup(db,{...backup,...opts,digest:'bad'}).reason,'INTEGRITY');assert.deepEqual(counts(db),[0,0,0])}));
test('authorization required',()=>use(db=>{assert.equal(restoreNoteBackup(db,backup).reason,'SANDBOX');assert.deepEqual(counts(db),[0,0,0])}));
test('outer transaction untouched',()=>use(db=>{db.exec('BEGIN');assert.equal(restore(db).reason,'SANDBOX');assert.equal(db.isTransaction,true);db.exec('ROLLBACK')}));
test('uninitialized database rejected',()=>{const db=new DatabaseSync(':memory:');try{assert.equal(restore(db).reason,'RESTORE_BLOCKED');assert.equal(db.isTransaction,false)}finally{db.close()}});

import {exportNoteBackup} from './note-backup-export.mjs';
test('export round trip exact digest',()=>use(db=>{assert.equal(restore(db).status,'LOCAL_RESTORE_READY');const b=exportNoteBackup(db,opts);assert.equal(b.status,'BACKUP_READY');assert.equal(b.digest,backup.digest);assert.equal(b.payload,backup.payload)}));
test('export rejects missing timed revision',()=>use(db=>{restore(db);db.exec('DELETE FROM research_timed_note_snapshots WHERE revision=1');assert.equal(exportNoteBackup(db,opts).reason,'COVERAGE')}));
test('export rejects changed historical payload',()=>use(db=>{restore(db);db.exec("UPDATE research_note_history SET payload='{}' WHERE revision=1");assert.equal(exportNoteBackup(db,opts).reason,'LINKAGE')}));
test('export rejects missing current note',()=>use(db=>{restore(db);db.exec('DELETE FROM research_notes');assert.equal(exportNoteBackup(db,opts).reason,'CURRENT_MISMATCH')}));
test('export refuses legacy snapshots rather than omitting them',()=>use(db=>{db.exec("CREATE TABLE research_note_snapshots(id TEXT); INSERT INTO research_note_snapshots VALUES('fixture')");assert.equal(exportNoteBackup(db,opts).reason,'LEGACY_UNSUPPORTED')}));
test('export requires sandbox authorization',()=>use(db=>assert.equal(exportNoteBackup(db).reason,'SANDBOX')));
test('empty store exports empty backup',()=>use(db=>{const b=exportNoteBackup(db,opts);assert.equal(b.status,'BACKUP_READY');assert.equal(b.count,0)}));

test('restore rejects nonempty legacy snapshot table',()=>use(db=>{db.exec("CREATE TABLE research_note_snapshots(id TEXT); INSERT INTO research_note_snapshots VALUES('fixture')");assert.equal(restore(db).reason,'DESTINATION_NOT_EMPTY');assert.deepEqual(counts(db),[0,0,0]);assert.equal(db.prepare('SELECT id FROM research_note_snapshots').get().id,'fixture')}));
