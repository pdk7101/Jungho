// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic offline integration.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openNoteHistory} from './invest-note-history.mjs';
import {openTimedNoteStore,readTimedNoteRevision} from './timed-note-revision.mjs';
import {purgeTrashNote} from './note-trash-purge.mjs';
import {openTrashStore} from './note-trash-store.mjs';
import {installTrashWriteGuard} from './note-trash-guard.mjs';
import {queryTrashNotes} from './note-trash-query.mjs';
import {exportTrashBackup} from './note-trash-backup-export.mjs';
import {restoreTrashBackup} from './note-trash-backup-restore.mjs';
import {writeEncryptedTrashBackupFile,readEncryptedTrashBackupFile} from './note-trash-backup-file.mjs';
const opts={sandboxAuthorized:true,syntheticOnly:true,localFileAuthorized:true,password:'synthetic-test-password'};
test('DB to encrypted file to fresh DB preserves revisions and trash; wrong password blocks restore',()=>{const a=new DatabaseSync(':memory:'),b=new DatabaseSync(':memory:');const dir=mkdtempSync(join(tmpdir(),'ieum-trash-e2e-'));try{
const notes=openNoteHistory(a,opts),trash=openTrashStore(a,opts);installTrashWriteGuard(a,opts);
for(const id of ['a','b']){const n={id,category:'memo',title:id,body:'synthetic first',createdAt:'2026-12-30T00:00:00.000Z'};assert.equal(notes.save(n,0).status,'LOCAL_NOTE_SAVED');assert.equal(notes.save({...n,body:'synthetic revised'},1).status,'LOCAL_NOTE_SAVED')}
assert.equal(trash.change({id:'b',action:'trash',expectedRevision:1,expectedNoteRevision:2,at:'2026-12-30T01:00:00.000Z'}).status,'TRASH_TRANSITION_READY');
const p=exportTrashBackup(a,opts);assert.equal(p.status,'TRASH_ENVELOPE_READY');const path=join(dir,'test.ieum-trash.enc');assert.equal(writeEncryptedTrashBackupFile(path,{...p,...opts}).status,'ENCRYPTED_FILE_WRITTEN');
openTimedNoteStore(b,opts);const target=openTrashStore(b,opts);installTrashWriteGuard(b,opts);
const bad=readEncryptedTrashBackupFile(path,{...opts,password:'wrong-test-password'});assert.equal(bad.status,'WAIT');assert.equal(restoreTrashBackup(b,{...bad,...opts}).status,'WAIT');assert.equal(dbCount(b),0);
const read=readEncryptedTrashBackupFile(path,opts);assert.equal(read.status,'ENCRYPTED_FILE_REVIEW_READY');assert.equal(restoreTrashBackup(b,{...read,...opts}).status,'TRASH_RESTORE_READY');assert.deepEqual(exportTrashBackup(b,opts),p);assert.equal(queryTrashNotes(b,opts).total,1);assert.equal(queryTrashNotes(b,{...opts,trash:true}).total,1);assert.equal(b.prepare('SELECT count(*) n FROM research_note_history').get().n,4);
assert.equal(target.change({id:'b',action:'restore',expectedRevision:2,expectedNoteRevision:2,at:'2026-12-30T02:00:00.000Z'}).status,'TRASH_TRANSITION_READY');assert.equal(queryTrashNotes(b,opts).total,2);
}finally{a.close();b.close();rmSync(dir,{recursive:true,force:true})}});
function dbCount(db){return db.prepare('SELECT count(*) n FROM research_notes').get().n}

test('purged identity remains blocked after encrypted backup restoration',()=>{const a=new DatabaseSync(':memory:'),b=new DatabaseSync(':memory:');const dir=mkdtempSync(join(tmpdir(),'ieum-purge-backup-'));try{
 openTimedNoteStore(a,opts);const notes=openNoteHistory(a,opts),trash=openTrashStore(a,opts);installTrashWriteGuard(a,opts);
 const note={id:'purged',category:'memo',title:'synthetic',body:'removed body',createdAt:'2026-12-30T00:00:00.000Z'};
 assert.equal(notes.save(note,0).status,'LOCAL_NOTE_SAVED');
 assert.equal(trash.change({id:note.id,action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2026-12-30T01:00:00.000Z'}).status,'TRASH_TRANSITION_READY');
 assert.equal(purgeTrashNote(a,{...opts,id:note.id,expectedRevision:2,expectedNoteRevision:1,confirmed:true,at:'2026-12-30T02:00:00.000Z'}).status,'TRASH_PURGED');
 const p=exportTrashBackup(a,opts);assert.equal(p.status,'TRASH_ENVELOPE_READY');assert.ok(!p.payload.includes(note.body));
 const path=join(dir,'purged.ieum-trash.enc');assert.equal(writeEncryptedTrashBackupFile(path,{...p,...opts}).status,'ENCRYPTED_FILE_WRITTEN');
 openTimedNoteStore(b,opts);openTrashStore(b,opts);installTrashWriteGuard(b,opts);
 const read=readEncryptedTrashBackupFile(path,opts);assert.equal(read.status,'ENCRYPTED_FILE_REVIEW_READY');assert.equal(restoreTrashBackup(b,{...read,...opts}).status,'TRASH_RESTORE_READY');
 assert.deepEqual(exportTrashBackup(b,opts),p);assert.equal(dbCount(b),0);assert.equal(openNoteHistory(b,opts).save(note,0).status,'WAIT');
 }finally{a.close();b.close();rmSync(dir,{recursive:true,force:true})}});

test('encrypted backup restores timed analysis revisions and trash state exactly',()=>{const a=new DatabaseSync(':memory:'),b=new DatabaseSync(':memory:');const dir=mkdtempSync(join(tmpdir(),'ieum-timed-backup-'));try{
 const store=openTimedNoteStore(a,opts),trash=openTrashStore(a,opts);installTrashWriteGuard(a,opts);
 const instrumentId='KR:KOSPI:000001',currency='KRW',createdAt='2026-12-28T08:00:00.000Z',common={instrumentId,currency,syntheticOnly:true};
 for(const [day,signal,close,revision] of [['28','BUY','1000',0],['29','HOLD','1200',1]]){
 const asOf='2026-12-'+day+'T07:00:00.000Z',observedAt='2026-12-'+day+'T08:00:00.000Z';
 const input={syntheticOnly:true,observedAt,note:{id:'timed',category:'instrument',title:'synthetic timed',body:'version '+day,createdAt,instrumentId},quote:{...common,asOf,close,final:true},position:{...common,asOf,accountId:'fixture',averagePrice:'900',quantity:'2'},decision:{...common,asOf,signal,reason:'fixture',quoteAsOf:asOf}};
 assert.equal(store.save(input,revision).status,'TIMED_NOTE_SAVED');
 }
 assert.equal(trash.change({id:'timed',action:'trash',expectedRevision:1,expectedNoteRevision:2,at:'2026-12-30T01:00:00.000Z'}).status,'TRASH_TRANSITION_READY');
 const p=exportTrashBackup(a,opts);assert.equal(p.status,'TRASH_ENVELOPE_READY',p.reason);
 const path=join(dir,'timed.ieum-trash.enc');assert.equal(writeEncryptedTrashBackupFile(path,{...p,...opts}).status,'ENCRYPTED_FILE_WRITTEN');
 openTimedNoteStore(b,opts);const target=openTrashStore(b,opts);installTrashWriteGuard(b,opts);
 const read=readEncryptedTrashBackupFile(path,opts);assert.equal(read.status,'ENCRYPTED_FILE_REVIEW_READY');const restored=restoreTrashBackup(b,{...read,...opts});assert.equal(restored.status,'TRASH_RESTORE_READY',restored.reason);
 assert.deepEqual(exportTrashBackup(b,opts),p);assert.equal(queryTrashNotes(b,opts).total,0);assert.equal(queryTrashNotes(b,{...opts,trash:true}).total,1);
 assert.equal(target.change({id:'timed',action:'restore',expectedRevision:2,expectedNoteRevision:2,at:'2026-12-30T02:00:00.000Z'}).status,'TRASH_TRANSITION_READY');
 for(const revision of [1,2]){const args={...opts,id:'timed',revision};const actual=readTimedNoteRevision(b,args);assert.equal(actual.status,'TIMED_REVISION_FOUND');assert.deepEqual(actual,readTimedNoteRevision(a,args));}
 }finally{a.close();b.close();rmSync(dir,{recursive:true,force:true})}});
