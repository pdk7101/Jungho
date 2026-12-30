import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openTimedNoteStore} from './timed-note-revision.mjs';
import {openNoteHistory} from './invest-note-history.mjs';
import {exportMixedBackup} from './note-backup-mixed-export.mjs';
import {restoreMixedBackup} from './note-backup-mixed-restore.mjs';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {writeEncryptedMixedBackupFile as write,readEncryptedMixedBackupFile as read} from './note-backup-mixed-encrypted-file.mjs';
const instrumentId='KR:KOSPI:000001',currency='KRW',createdAt='2026-12-28T08:00:00.000Z';
const common={instrumentId,currency,syntheticOnly:true};
const input=(day='28',signal='BUY',close='1000')=>{
 const asOf='2026-12-'+day+'T07:00:00.000Z',observedAt='2026-12-'+day+'T08:00:00.000Z';
 return {syntheticOnly:true,observedAt,note:{id:'n1',category:'instrument',title:'fixture',body:'version '+day,createdAt,instrumentId},quote:{...common,asOf,close,final:true},position:{...common,asOf,accountId:'fixture',averagePrice:'900',quantity:'2'},decision:{...common,asOf,signal,reason:'fixture',quoteAsOf:asOf}};
};

const opts={sandboxAuthorized:true,syntheticOnly:true};
function setup(t){const db=new DatabaseSync(':memory:');t.after(()=>db.close());const general=openNoteHistory(db,opts);const timed=openTimedNoteStore(db,opts);assert.equal(general.save({id:'memo',category:'memo',title:'공부',body:'기록',createdAt},0).status,'LOCAL_NOTE_SAVED');assert.equal(timed.save(input(),0).status,'TIMED_NOTE_SAVED');return db}

function target(t){const db=new DatabaseSync(':memory:');t.after(()=>db.close());openTimedNoteStore(db,opts);return db}

const fileOpts={...opts,localFileAuthorized:true,password:'synthetic-test-password'};
function file(t){const d=mkdtempSync(join(tmpdir(),'ieum-e2e-'));t.after(()=>rmSync(d,{recursive:true,force:true}));return join(d,'backup.ieum-mixed.enc')}
test('full multi-revision DB to encrypted file to fresh DB exact recovery',t=>{
 const src=setup(t),dst=target(t),p=file(t);
 const general=openNoteHistory(src,opts),timed=openTimedNoteStore(src,opts);
 assert.equal(general.save({id:'memo',category:'memo',title:'공부',body:'수정 기록',createdAt},1).status,'LOCAL_NOTE_SAVED');
 assert.equal(timed.save(input('29','HOLD','1200'),1).status,'TIMED_NOTE_SAVED');
 const b=exportMixedBackup(src,opts);assert.equal(b.count,4);
 assert.equal(write(p,{...b,...fileOpts}).status,'ENCRYPTED_FILE_WRITTEN');
 assert.ok(!readFileSync(p,'utf8').includes('수정 기록'));
 const r=read(p,fileOpts);assert.equal(r.status,'ENCRYPTED_FILE_REVIEW_READY');
 assert.equal(restoreMixedBackup(dst,{...r,...opts}).status,'MIXED_RESTORE_READY');
 assert.equal(exportMixedBackup(dst,opts).payload,b.payload);
 assert.equal(exportMixedBackup(src,opts).digest,b.digest);
});
test('wrong password leaves target empty',t=>{const src=setup(t),dst=target(t),p=file(t),b=exportMixedBackup(src,opts);assert.equal(write(p,{...b,...fileOpts}).status,'ENCRYPTED_FILE_WRITTEN');const r=read(p,{...fileOpts,password:'wrong-test-password'});assert.equal(r.status,'WAIT');assert.equal(restoreMixedBackup(dst,{...r,...opts}).status,'WAIT');assert.equal(exportMixedBackup(dst,opts).count,0)});
test('valid file cannot overwrite existing database',t=>{const src=setup(t),dst=setup(t),p=file(t),b=exportMixedBackup(src,opts),before=exportMixedBackup(dst,opts).digest;assert.equal(write(p,{...b,...fileOpts}).status,'ENCRYPTED_FILE_WRITTEN');const r=read(p,fileOpts);assert.equal(restoreMixedBackup(dst,{...r,...opts}).reason,'DESTINATION_NOT_EMPTY');assert.equal(exportMixedBackup(dst,opts).digest,before)});

test('new categories and legacy notes survive encrypted recovery',t=>{const src=setup(t),dst=target(t),p=file(t),general=openNoteHistory(src,opts);for(const category of ['dividend','psychology'])assert.equal(general.save({id:category,category,title:category,body:'synthetic',createdAt},0).status,'LOCAL_NOTE_SAVED');const b=exportMixedBackup(src,opts);assert.equal(b.count,4);assert.equal(write(p,{...b,...fileOpts}).status,'ENCRYPTED_FILE_WRITTEN');const r=read(p,fileOpts);assert.equal(restoreMixedBackup(dst,{...r,...opts}).status,'MIXED_RESTORE_READY');assert.equal(exportMixedBackup(dst,opts).payload,b.payload)});
