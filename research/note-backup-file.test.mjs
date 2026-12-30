import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,readdirSync,symlinkSync,truncateSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepareNoteBackup} from './note-backup-envelope.mjs';
import {writeNoteBackupFile,readNoteBackupFile} from './note-backup-file.mjs';
const opts={syntheticOnly:true,localFileAuthorized:true};
const b=prepareNoteBackup({records:[],syntheticOnly:true});
function use(fn){const dir=mkdtempSync(join(tmpdir(),'ieum-test-'));try{fn(join(dir,'backup.json'),dir)}finally{rmSync(dir,{recursive:true,force:true})}}
test('file round trip',()=>use(p=>{assert.equal(writeNoteBackupFile(p,{...b,...opts}).status,'LOCAL_FILE_WRITTEN');const r=readNoteBackupFile(p,opts);assert.equal(r.status,'LOCAL_FILE_REVIEW_READY');assert.equal(r.payload,b.payload);assert.equal(r.digest,b.digest)}));
test('existing file preserved and temp cleaned',()=>use((p,d)=>{writeFileSync(p,'original');assert.equal(writeNoteBackupFile(p,{...b,...opts}).reason,'WRITE_BLOCKED');assert.equal(readFileSync(p,'utf8'),'original');assert.deepEqual(readdirSync(d),['backup.json'])}));
test('invalid digest never creates file',()=>use((p,d)=>{assert.equal(writeNoteBackupFile(p,{...b,...opts,digest:'bad'}).reason,'INTEGRITY');assert.deepEqual(readdirSync(d),[])}));
test('corrupted file blocked',()=>use(p=>{writeNoteBackupFile(p,{...b,...opts});const data=JSON.parse(readFileSync(p,'utf8'));data.payload+=' ';writeFileSync(p,JSON.stringify(data));assert.equal(readNoteBackupFile(p,opts).reason,'INTEGRITY')}));
test('authorization required',()=>use((p,d)=>{assert.equal(writeNoteBackupFile(p,b).reason,'AUTHORIZATION');assert.equal(readNoteBackupFile(p).reason,'AUTHORIZATION');assert.deepEqual(readdirSync(d),[])}));
test('oversized file blocked',()=>use(p=>{writeFileSync(p,'');truncateSync(p,64000001);assert.equal(readNoteBackupFile(p,opts).reason,'SIZE_OR_TYPE')}));
test('symlink rejected on Linux',{skip:process.platform!=='linux'},()=>use((p,d)=>{const target=join(d,'target');writeFileSync(target,'original');symlinkSync(target,p);assert.equal(readNoteBackupFile(p,opts).reason,'READ_BLOCKED');assert.equal(writeNoteBackupFile(p,{...b,...opts}).reason,'WRITE_BLOCKED');assert.equal(readFileSync(target,'utf8'),'original')}));
test('private mode on Linux',{skip:process.platform!=='linux'},()=>use(p=>{assert.equal(writeNoteBackupFile(p,{...b,...opts}).status,'LOCAL_FILE_WRITTEN');assert.equal(statSync(p).mode&0o777,0o600)}));
