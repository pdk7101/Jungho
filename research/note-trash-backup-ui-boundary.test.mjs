import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openSyntheticNoteSession} from './note-trash-save-boundary.mjs';
import {createBackupUIBoundary} from './note-trash-backup-ui-boundary.mjs';
import {exportTrashBackup} from './note-trash-backup-export.mjs';
test('backup UI boundary exposes no plaintext and restores only confirmed empty target',()=>{const a=new DatabaseSync(':memory:'),b=new DatabaseSync(':memory:');try{
 const flags={sandboxAuthorized:true,syntheticOnly:true},s=openSyntheticNoteSession(a,flags);openSyntheticNoteSession(b,flags);
 const note={id:'a',category:'memo',title:'가상 비공개 기록',body:'synthetic private body',createdAt:'2026-12-30T00:00:00.000Z'};
 assert.equal(s.save({note,expectedRevision:0}).status,'LOCAL_NOTE_SAVED');
 const x=createBackupUIBoundary(a,flags),y=createBackupUIBoundary(b,flags),password='synthetic-test-password';
 assert.equal(x.exportEncrypted({password}).status,'WAIT');
 const encrypted=x.exportEncrypted({password,confirmed:true});assert.equal(encrypted.status,'ENCRYPTED_BACKUP_READY');assert.ok(!JSON.stringify(encrypted).includes(note.body));
 const args={envelope:encrypted.envelope,password};
 assert.equal(y.inspectEncrypted({...args,password:'wrong-test-password'}).status,'WAIT');
 const review=y.inspectEncrypted(args);assert.equal(review.status,'BACKUP_REVIEW_READY');assert.ok(!Object.hasOwn(review,'payload'));
 assert.equal(y.restoreEncrypted(args).status,'WAIT');assert.equal(y.restoreEncrypted({...args,confirmed:true}).status,'TRASH_RESTORE_READY');
 assert.deepEqual(exportTrashBackup(a,flags),exportTrashBackup(b,flags));assert.equal(y.restoreEncrypted({...args,confirmed:true}).status,'WAIT');
 }finally{a.close();b.close()}});
