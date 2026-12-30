import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openTimedNoteStore} from './timed-note-revision.mjs';
import {openNoteHistory} from './invest-note-history.mjs';
import {exportMixedBackup} from './note-backup-mixed-export.mjs';
import {restoreMixedBackup} from './note-backup-mixed-restore.mjs';
const instrumentId='KR:KOSPI:000001',currency='KRW',createdAt='2026-12-28T08:00:00.000Z';
const common={instrumentId,currency,syntheticOnly:true};
const input=(day='28',signal='BUY',close='1000')=>{
 const asOf='2026-12-'+day+'T07:00:00.000Z',observedAt='2026-12-'+day+'T08:00:00.000Z';
 return {syntheticOnly:true,observedAt,note:{id:'n1',category:'instrument',title:'fixture',body:'version '+day,createdAt,instrumentId},quote:{...common,asOf,close,final:true},position:{...common,asOf,accountId:'fixture',averagePrice:'900',quantity:'2'},decision:{...common,asOf,signal,reason:'fixture',quoteAsOf:asOf}};
};

const opts={sandboxAuthorized:true,syntheticOnly:true};
function setup(t){const db=new DatabaseSync(':memory:');t.after(()=>db.close());const general=openNoteHistory(db,opts);const timed=openTimedNoteStore(db,opts);assert.equal(general.save({id:'memo',category:'memo',title:'공부',body:'기록',createdAt},0).status,'LOCAL_NOTE_SAVED');assert.equal(timed.save(input(),0).status,'TIMED_NOTE_SAVED');return db}

function target(t){const db=new DatabaseSync(':memory:');t.after(()=>db.close());openTimedNoteStore(db,opts);return db}
const backup=t=>exportMixedBackup(setup(t),opts);
const restore=(db,b,extra={})=>restoreMixedBackup(db,{...b,...opts,...extra});
test('exact mixed roundtrip',t=>{const b=backup(t),db=target(t);assert.equal(restore(db,b).status,'MIXED_RESTORE_READY');assert.equal(exportMixedBackup(db,opts).digest,b.digest)});
test('existing records preserved',t=>{const db=setup(t),b=backup(t),before=exportMixedBackup(db,opts).digest;assert.equal(restore(db,b).reason,'DESTINATION_NOT_EMPTY');assert.equal(exportMixedBackup(db,opts).digest,before)});
test('tampered payload rejected',t=>{const db=target(t),b=backup(t);assert.equal(restore(db,b,{payload:b.payload+' '}).status,'WAIT');assert.equal(exportMixedBackup(db,opts).count,0)});
test('snapshot failure rolls back both note types',t=>{const db=target(t),b=backup(t);db.exec("CREATE TRIGGER fail_snap BEFORE INSERT ON research_timed_note_snapshots BEGIN SELECT RAISE(ABORT,'fixture'); END");assert.equal(restore(db,b).status,'WAIT');assert.equal(exportMixedBackup(db,opts).count,0);assert.equal(db.isTransaction,false)});
test('legacy snapshot collision blocked',t=>{const db=target(t),b=backup(t);db.exec("CREATE TABLE research_note_snapshots(id TEXT); INSERT INTO research_note_snapshots VALUES ('memo')");assert.equal(restore(db,b).reason,'DESTINATION_NOT_EMPTY')});
test('authorization and outer transaction preserved',t=>{const db=target(t),b=backup(t);assert.equal(restore(db,b,{syntheticOnly:false}).reason,'SANDBOX');db.exec('BEGIN');assert.equal(restore(db,b).reason,'SANDBOX');assert.equal(db.isTransaction,true);db.exec('ROLLBACK')});
