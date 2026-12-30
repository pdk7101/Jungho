import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openTimedNoteStore} from './timed-note-revision.mjs';
import {openTrashStore} from './note-trash-store.mjs';
import {installTrashWriteGuard} from './note-trash-guard.mjs';
import {queryTrashNotes} from './note-trash-query.mjs';
import {prepareNote} from './invest-note.mjs';
import {prepareMixedBackup} from './note-backup-mixed.mjs';
import {prepareTrashEnvelope} from './note-trash-backup-envelope.mjs';
import {restoreTrashBackup} from './note-trash-backup-restore.mjs';
const opts={sandboxAuthorized:true,syntheticOnly:true};
const note=prepareNote({id:'a',category:'memo',title:'test',body:'synthetic',createdAt:'2026-12-30T00:00:00.000Z'}).note;
const base=prepareMixedBackup({untimed:[{note,revision:1}],timed:[],syntheticOnly:true});
const at='2026-12-30T01:00:00.000Z';
const p=prepareTrashEnvelope({...base,states:[{id:'a',revision:2,status:'TRASHED',changedAt:at,deletedAt:at}],syntheticOnly:true});
function setup(){const db=new DatabaseSync(':memory:');openTimedNoteStore(db,opts);openTrashStore(db,opts);installTrashWriteGuard(db,opts);return db}
test('restore trash and history atomically and reject nonempty destination',()=>{const db=setup();try{assert.equal(restoreTrashBackup(db,{...p,...opts}).status,'TRASH_RESTORE_READY');assert.equal(queryTrashNotes(db,opts).total,0);assert.equal(queryTrashNotes(db,{...opts,trash:true}).total,1);assert.equal(db.prepare('SELECT count(*) n FROM research_note_history').get().n,1);assert.equal(restoreTrashBackup(db,{...p,...opts}).reason,'DESTINATION_NOT_EMPTY')}finally{db.close()}});
test('metadata write failure rolls back restored note and history',()=>{const db=setup();try{db.exec("CREATE TRIGGER reject_state BEFORE INSERT ON research_note_lifecycle BEGIN SELECT RAISE(ABORT,'test'); END");assert.equal(restoreTrashBackup(db,{...p,...opts}).status,'WAIT');for(const t of ['research_notes','research_note_history','research_note_lifecycle','research_timed_note_snapshots'])assert.equal(db.prepare('SELECT count(*) n FROM '+t).get().n,0)}finally{db.close()}});
