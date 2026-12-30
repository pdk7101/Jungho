import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,symlinkSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepareNoteBackup} from './note-backup-envelope.mjs';
import {writeEncryptedNoteBackupFile as write,readEncryptedNoteBackupFile as read} from './note-backup-encrypted-file.mjs';
const opts={syntheticOnly:true,localFileAuthorized:true,password:'synthetic-test-password'};
const b=prepareNoteBackup({records:[],syntheticOnly:true});
function fixture(t){const dir=mkdtempSync(join(tmpdir(),'ieum-enc-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return join(dir,'backup.ieum.enc')}
test('encrypted file round trip',t=>{const p=fixture(t);assert.equal(write(p,{...b,...opts}).status,'ENCRYPTED_FILE_WRITTEN');const r=read(p,opts);assert.equal(r.status,'ENCRYPTED_FILE_REVIEW_READY');assert.equal(r.payload,b.payload);assert.equal(r.digest,b.digest)});
test('no plaintext fields and private mode',t=>{const p=fixture(t);write(p,{...b,...opts});const s=readFileSync(p,'utf8');assert.deepEqual(Object.keys(JSON.parse(s)).sort(),['data','format','iv','salt','tag']);assert.ok(!s.includes(opts.password));if(process.platform==='linux')assert.equal(statSync(p).mode&0o777,0o600)});
test('no overwrite',t=>{const p=fixture(t);writeFileSync(p,'original');assert.equal(write(p,{...b,...opts}).status,'WAIT');assert.equal(readFileSync(p,'utf8'),'original')});
test('wrong password',t=>{const p=fixture(t);write(p,{...b,...opts});assert.equal(read(p,{...opts,password:'incorrect-password'}).status,'WAIT')});
test('tampered file',t=>{const p=fixture(t);write(p,{...b,...opts});const e=JSON.parse(readFileSync(p,'utf8'));e.tag=(e.tag[0]==='0'?'1':'0')+e.tag.slice(1);writeFileSync(p,JSON.stringify(e));assert.equal(read(p,opts).status,'WAIT')});
test('authorization required',t=>{const p=fixture(t);assert.equal(write(p,{...b,...opts,localFileAuthorized:false}).status,'WAIT');assert.equal(read(p,{...opts,syntheticOnly:false}).status,'WAIT')});
test('symlink blocked',{skip:process.platform!=='linux'},t=>{const p=fixture(t);write(p,{...b,...opts});const q=p+'.ieum.enc';symlinkSync(p,q);assert.equal(read(q,opts).status,'WAIT')});
