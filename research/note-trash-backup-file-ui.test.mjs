import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareEncryptedDownload,readEncryptedSelection} from './note-trash-backup-file-ui.mjs';
import {DatabaseSync} from 'node:sqlite';
import {openSyntheticNoteSession} from './note-trash-save-boundary.mjs';
import {createBackupUIBoundary} from './note-trash-backup-ui-boundary.mjs';
test('browser File roundtrip preserves encrypted envelope and rejects invalid selection',async()=>{const db=new DatabaseSync(':memory:');try{
 const flags={sandboxAuthorized:true,syntheticOnly:true};const s=openSyntheticNoteSession(db,flags);
 assert.equal(s.save({note:{id:'a',category:'memo',title:'가상 기록',body:'synthetic body',createdAt:'2026-12-30T00:00:00.000Z'},expectedRevision:0}).status,'LOCAL_NOTE_SAVED');
 const encrypted=createBackupUIBoundary(db,flags).exportEncrypted({password:'synthetic-test-password',confirmed:true});
 assert.equal(encrypted.status,'ENCRYPTED_BACKUP_READY');const d=prepareEncryptedDownload(encrypted.envelope,flags);assert.equal(d.status,'DOWNLOAD_READY');assert.ok(!d.text.includes('synthetic body'));
 const file=new File([d.text],d.filename,{type:d.mime});assert.deepEqual(await readEncryptedSelection(file,flags),{status:'FILE_FORMAT_READY',envelope:encrypted.envelope});
 assert.equal((await readEncryptedSelection(new File([d.text],'wrong.json'),flags)).status,'WAIT');
 assert.equal((await readEncryptedSelection(new File(['{}'],d.filename),flags)).status,'WAIT');
 assert.equal((await readEncryptedSelection({name:d.filename,size:172001001,text(){throw Error('must not read')}},flags)).status,'WAIT');
 assert.equal(prepareEncryptedDownload(encrypted.envelope,{}).status,'WAIT');
 }finally{db.close()}});
