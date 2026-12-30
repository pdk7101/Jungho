import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openNoteHistory} from './invest-note-history.mjs';
import {exportUntimedBackup} from './note-backup-untimed-export.mjs';
import {reviewUntimedBackup} from './note-backup-untimed.mjs';
const opts={sandboxAuthorized:true,syntheticOnly:true};
function fixture(t){const db=new DatabaseSync(':memory:');t.after(()=>db.close());const store=openNoteHistory(db,opts);return {db,store}}
const note={id:'a',category:'memo',title:'일반 노트',body:'모의 기록',createdAt:'2026-12-30T00:00:00.000Z'};
test('empty export',t=>{const {db}=fixture(t);assert.equal(exportUntimedBackup(db,opts).count,0)});
test('history preserved without writes',t=>{const {db,store}=fixture(t);store.save(note,0);store.save({...note,body:'수정'},1);const before=db.prepare('SELECT * FROM research_notes').all();const b=exportUntimedBackup(db,opts);assert.equal(b.status,'UNTIMED_BACKUP_READY');assert.equal(b.count,2);assert.equal(reviewUntimedBackup({...b,...opts}).records[1].note.body,'수정');assert.deepEqual(db.prepare('SELECT * FROM research_notes').all(),before);assert.equal(db.isTransaction,false)});
test('missing history blocked',t=>{const {db,store}=fixture(t);store.save(note,0);db.exec('DELETE FROM research_note_history');assert.equal(exportUntimedBackup(db,opts).status,'WAIT');assert.equal(db.isTransaction,false)});
test('changed history blocked',t=>{const {db,store}=fixture(t);store.save(note,0);db.prepare('UPDATE research_note_history SET payload=?').run('{}');assert.equal(exportUntimedBackup(db,opts).status,'WAIT')});
test('snapshot presence blocks lossy export',t=>{const {db}=fixture(t);db.exec('CREATE TABLE research_note_snapshots(id TEXT); INSERT INTO research_note_snapshots VALUES (\'a\')');assert.equal(exportUntimedBackup(db,opts).status,'WAIT')});
test('authorization and outer transaction',t=>{const {db}=fixture(t);assert.equal(exportUntimedBackup(db,{}).reason,'AUTHORIZATION');db.exec('BEGIN');assert.equal(exportUntimedBackup(db,opts).reason,'AUTHORIZATION');assert.equal(db.isTransaction,true);db.exec('ROLLBACK')});
