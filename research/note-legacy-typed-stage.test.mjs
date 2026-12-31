import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareNote} from './invest-note.mjs';
import {prepareNoteSnapshot} from './invest-note-snapshot.mjs';
import {prepareMixedBackup} from './note-backup-mixed.mjs';
import {prepareTrashEnvelope} from './note-trash-backup-envelope.mjs';
import {encryptTrashBackup} from './note-trash-backup-crypto.mjs';
import {rehearseAtomicStage} from './note-legacy-atomic-stage.mjs';
const flags={syntheticOnly:true,sandboxAuthorized:true},password='synthetic-fixture-only-password',at='2026-12-30T00:00:00.000Z',later='2026-12-30T04:00:00.000Z';
function source(){
 const instrumentId='KR:KOSPI:000001',currency='KRW',common={instrumentId,syntheticOnly:true,asOf:at};
 const note=prepareNote({id:'timed',title:'synthetic',body:'fixture',createdAt:at,category:'instrument',instrumentId}).note;
 const s=prepareNoteSnapshot({note,quote:{...common,currency,close:'1000',final:true},position:{...common,currency,accountId:'fixture',averagePrice:'900',quantity:'2'},decision:{...common,signal:'HOLD',reason:'fixture',quoteAsOf:at}});
 assert.equal(s.status,'NOTE_SNAPSHOT_READY');
 const b=prepareMixedBackup({untimed:[],timed:[{note,revision:1,observedAt:at,snapshot:s.snapshot}],...flags});
 assert.equal(b.status,'MIXED_BACKUP_READY');
 const e=prepareTrashEnvelope({...b,states:[{id:'timed',revision:4,status:'TRASHED',changedAt:later,deletedAt:later}],...flags});
 assert.equal(e.status,'TRASH_ENVELOPE_READY');
 const c=encryptTrashBackup({...e,password,...flags});assert.equal(c.status,'ENCRYPTED_BACKUP_READY');return {envelope:c.envelope,password,...flags};
}
test('typed snapshot and advanced lifecycle survive encrypted staging and reopen',()=>{const r=rehearseAtomicStage(source());assert.equal(r.status,'STAGE_REHEARSAL_READY');assert.equal(r.counts.timedRevisions,1);assert.equal(r.counts.trashed,1);assert.equal(r.published,false);console.log('TYPED_STAGE_EVIDENCE',JSON.stringify(r))});
test('capacity below measured encrypted payload blocks staging without residual rows',()=>{const s=source(),r=rehearseAtomicStage(s);assert.equal(r.status,'STAGE_REHEARSAL_READY');if(r.bytes>1024){const x=rehearseAtomicStage(s,{maxBytes:r.bytes-1});assert.equal(x.reason,'STAGE_ROLLED_BACK');assert.equal(x.remainingRows,0)}else{assert.equal(rehearseAtomicStage(s,{maxBytes:1023}).reason,'CAP')}});
