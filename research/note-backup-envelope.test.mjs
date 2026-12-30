import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {prepareNote} from './invest-note.mjs';
import {prepareNoteSnapshot} from './invest-note-snapshot.mjs';
import {prepareNoteBackup,reviewNoteBackup} from './note-backup-envelope.mjs';
const t='2026-12-28T08:00:00.000Z',u='2026-12-29T08:00:00.000Z',instrumentId='KR:KOSPI:000001';
function row(revision=1,id='fixture'){
 const observedAt=revision===1?t:u;
 const note=prepareNote({id,title:'기록',body:'모의 기록 '+revision,category:'instrument',instrumentId,createdAt:t}).note;
 const c={instrumentId,syntheticOnly:true,asOf:observedAt,currency:'KRW'};
 const snapshot=prepareNoteSnapshot({note:{...note,createdAt:observedAt},quote:{...c,close:'1000',final:true},position:{...c,accountId:'fixture',averagePrice:'900',quantity:'2'},decision:{...c,signal:'BUY',reason:'fixture',quoteAsOf:observedAt}}).snapshot;
 return {note,revision,observedAt,snapshot};
}
const make=records=>prepareNoteBackup({records,syntheticOnly:true});
const review=b=>reviewNoteBackup({...b,syntheticOnly:true});
test('round trip preserves both revisions and Korean text',()=>{const rows=[row(),row(2)];const b=make(rows);assert.equal(b.status,'BACKUP_READY');assert.deepEqual(review(b).records,rows)});
test('order independent',()=>assert.equal(make([row(2),row()]).digest,make([row(),row(2)]).digest));
test('duplicate blocked',()=>assert.equal(make([row(),row()]).reason,'HISTORY'));
test('missing first revision blocked',()=>assert.equal(make([row(2)]).reason,'HISTORY'));
test('tampered payload blocked',()=>{const b=make([row()]);assert.equal(review({...b,payload:b.payload+' '}).reason,'INTEGRITY')});
test('rehashed invalid version blocked',()=>{const b=make([row()]);const payload=b.payload.replace('"version":1','"version":2');assert.equal(review({payload,digest:createHash('sha256').update(payload).digest('hex')}).reason,'FORMAT')});
test('snapshot identity mismatch blocked',()=>{const r=row();r.snapshot.noteId='other';assert.equal(make([r]).reason,'SNAPSHOT')});
test('unknown note field blocked',()=>{const r=row();r.note.extra='fixture';assert.equal(make([r]).reason,'RECORD')});
test('nonincreasing observation blocked',()=>{const r=row(2);r.observedAt=t;assert.equal(make([row(),r]).reason,'HISTORY')});
test('synthetic lock',()=>assert.equal(prepareNoteBackup({records:[row()]}).reason,'INPUT'));
test('empty backup explicit',()=>assert.equal(review(make([])).count,0));
test('capacity bounded',()=>assert.equal(make(Array(1001).fill(row())).reason,'INPUT'));
