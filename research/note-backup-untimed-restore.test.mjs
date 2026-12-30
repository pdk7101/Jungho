import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openNoteHistory} from './invest-note-history.mjs';
import {prepareNote} from './invest-note.mjs';
import {prepareUntimedBackup} from './note-backup-untimed.mjs';
import {restoreUntimedBackup} from './note-backup-untimed-restore.mjs';
import {exportUntimedBackup} from './note-backup-untimed-export.mjs';
const opts={sandboxAuthorized:true,syntheticOnly:true};
const note={id:'a',category:'memo',title:'일반 노트',body:'모의 기록',createdAt:'2026-12-30T00:00:00.000Z'};
const backup=prepareUntimedBackup({syntheticOnly:true,records:[{note:prepareNote(note).note,revision:4},{note:prepareNote({...note,body:'수정'}).note,revision:5}]});
function fixture(t){const db=new DatabaseSync(':memory:');t.after(()=>db.close());const store=openNoteHistory(db,opts);return {db,store}}
const restore=(db,extra={})=>restoreUntimedBackup(db,{...backup,...opts,...extra});
test('exact roundtrip preserves migrated revision',t=>{const {db}=fixture(t);assert.equal(restore(db).status,'UNTIMED_RESTORE_READY');assert.equal(exportUntimedBackup(db,opts).digest,backup.digest);assert.equal(db.prepare('SELECT revision FROM research_notes').get().revision,5)});
test('nonempty target unchanged',t=>{const {db,store}=fixture(t);store.save(note,0);const before=exportUntimedBackup(db,opts).digest;assert.equal(restore(db).status,'WAIT');assert.equal(exportUntimedBackup(db,opts).digest,before)});
test('tampered payload blocked',t=>{const {db}=fixture(t);assert.equal(restore(db,{payload:backup.payload+' '}).status,'WAIT');assert.equal(exportUntimedBackup(db,opts).count,0)});
test('mid-restore failure rolls back all records',t=>{const {db}=fixture(t);db.exec("CREATE TRIGGER fail_second BEFORE UPDATE ON research_notes BEGIN SELECT RAISE(ABORT,'test'); END");assert.equal(restore(db).status,'WAIT');assert.equal(exportUntimedBackup(db,opts).count,0);assert.equal(db.isTransaction,false)});
test('snapshot collision blocked',t=>{const {db}=fixture(t);db.exec("CREATE TABLE research_note_snapshots(id TEXT); INSERT INTO research_note_snapshots VALUES ('a')");assert.equal(restore(db).status,'WAIT');assert.equal(db.prepare('SELECT COUNT(*) AS n FROM research_notes').get().n,0)});
test('authorization and outer transaction preserved',t=>{const {db}=fixture(t);assert.equal(restore(db,{sandboxAuthorized:false}).reason,'AUTHORIZATION');db.exec('BEGIN');assert.equal(restore(db).reason,'AUTHORIZATION');assert.equal(db.isTransaction,true);db.exec('ROLLBACK')});
