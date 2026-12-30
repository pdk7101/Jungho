import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openTimedNoteStore} from './timed-note-revision.mjs';
import {openNoteHistory} from './invest-note-history.mjs';
import {exportMixedBackup} from './note-backup-mixed-export.mjs';
import {reviewMixedBackup} from './note-backup-mixed.mjs';
const instrumentId='KR:KOSPI:000001',currency='KRW',createdAt='2026-12-28T08:00:00.000Z';
const common={instrumentId,currency,syntheticOnly:true};
const input=(day='28',signal='BUY',close='1000')=>{
 const asOf='2026-12-'+day+'T07:00:00.000Z',observedAt='2026-12-'+day+'T08:00:00.000Z';
 return {syntheticOnly:true,observedAt,note:{id:'n1',category:'instrument',title:'fixture',body:'version '+day,createdAt,instrumentId},quote:{...common,asOf,close,final:true},position:{...common,asOf,accountId:'fixture',averagePrice:'900',quantity:'2'},decision:{...common,asOf,signal,reason:'fixture',quoteAsOf:asOf}};
};

const opts={sandboxAuthorized:true,syntheticOnly:true};
function setup(t){const db=new DatabaseSync(':memory:');t.after(()=>db.close());const general=openNoteHistory(db,opts);const timed=openTimedNoteStore(db,opts);assert.equal(general.save({id:'memo',category:'memo',title:'공부',body:'기록',createdAt},0).status,'LOCAL_NOTE_SAVED');assert.equal(timed.save(input(),0).status,'TIMED_NOTE_SAVED');return db}
test('mixed export works in query-only mode',t=>{const db=setup(t);db.exec('PRAGMA query_only=ON');const b=exportMixedBackup(db,opts);assert.equal(b.status,'MIXED_BACKUP_READY');const r=reviewMixedBackup({...b,...opts});assert.equal(r.untimed[0].note.id,'memo');assert.equal(r.timed[0].snapshot.quote.close,'1000');assert.equal(r.count,2);assert.equal(db.isTransaction,false)});
test('orphan snapshot blocked',t=>{const db=setup(t);db.exec("UPDATE research_timed_note_snapshots SET id='orphan'");assert.equal(exportMixedBackup(db,opts).reason,'LINKAGE')});
test('changed history hash blocked',t=>{const db=setup(t);db.exec("UPDATE research_note_history SET payload=json_set(payload,'$.body','changed') WHERE id='n1'");assert.equal(exportMixedBackup(db,opts).reason,'LINKAGE')});
test('current mismatch blocked',t=>{const db=setup(t);db.exec("DELETE FROM research_notes WHERE id='memo'");assert.equal(exportMixedBackup(db,opts).reason,'CURRENT_MISMATCH')});
test('legacy snapshot blocks export',t=>{const db=setup(t);db.exec("CREATE TABLE research_note_snapshots(id TEXT); INSERT INTO research_note_snapshots VALUES ('memo')");assert.equal(exportMixedBackup(db,opts).reason,'LEGACY_UNSUPPORTED')});
test('authorization and transaction guard',t=>{const db=setup(t);assert.equal(exportMixedBackup(db,{}).reason,'SANDBOX');db.exec('BEGIN');assert.equal(exportMixedBackup(db,opts).reason,'SANDBOX');assert.equal(db.isTransaction,true);db.exec('ROLLBACK')});
