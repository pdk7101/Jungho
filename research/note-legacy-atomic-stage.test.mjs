import test from 'node:test';import assert from 'node:assert/strict';
import {prepareNote} from './invest-note.mjs';
import {prepareMixedBackup} from './note-backup-mixed.mjs';
import {prepareTrashEnvelope} from './note-trash-backup-envelope.mjs';
import {encryptTrashBackup} from './note-trash-backup-crypto.mjs';
import {rehearseAtomicStage} from './note-legacy-atomic-stage.mjs';
const flags={syntheticOnly:true,sandboxAuthorized:true},password='synthetic-fixture-only-password',at='2026-12-30T00:00:00.000Z',later='2026-12-30T04:00:00.000Z';
function source(){const note=prepareNote({id:'a',title:'a',body:'fixture',category:'memo',createdAt:at}).note;const b=prepareMixedBackup({untimed:[{note,revision:1}],timed:[],...flags});const e=prepareTrashEnvelope({...b,states:[{id:'gone',revision:3,status:'PURGED',changedAt:later,deletedAt:null}],...flags});const c=encryptTrashBackup({...e,password,...flags});assert.equal(c.status,'ENCRYPTED_BACKUP_READY');return {envelope:c.envelope,password,...flags}}
test('atomic stage reopens and preserves tombstone',()=>{const r=rehearseAtomicStage(source());assert.equal(r.status,'STAGE_REHEARSAL_READY');assert.equal(r.counts.tombstones,1);assert.equal(r.rows,3);assert.equal(r.published,false)});
test('injected failure after first row rolls back entire stage',()=>{const r=rehearseAtomicStage(source(),{failAfter:1});assert.equal(r.reason,'STAGE_ROLLED_BACK');assert.equal(r.remainingRows,0)});
