import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,symlinkSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepareNote} from './invest-note.mjs';
import {prepareNoteSnapshot} from './invest-note-snapshot.mjs';
import {prepareMixedBackup} from './note-backup-mixed.mjs';
const t='2026-12-28T08:00:00.000Z',u='2026-12-29T08:00:00.000Z',instrumentId='KR:KOSPI:000001';
function row(revision=1,id='fixture'){
 const observedAt=revision===1?t:u;
 const note=prepareNote({id,title:'기록',body:'모의 기록 '+revision,category:'instrument',instrumentId,createdAt:t}).note;
 const c={instrumentId,syntheticOnly:true,asOf:observedAt,currency:'KRW'};
 const snapshot=prepareNoteSnapshot({note:{...note,createdAt:observedAt},quote:{...c,close:'1000',final:true},position:{...c,accountId:'fixture',averagePrice:'900',quantity:'2'},decision:{...c,signal:'BUY',reason:'fixture',quoteAsOf:observedAt}}).snapshot;
 return {note,revision,observedAt,snapshot};
}

const memo=(id='memo')=>({note:prepareNote({id,category:'memo',title:'공부',body:'한글 기록',createdAt:t}).note,revision:4});
const make=(untimed=[memo()],timed=[row()])=>prepareMixedBackup({untimed,timed,syntheticOnly:true});


import {writeEncryptedMixedBackupFile as write,readEncryptedMixedBackupFile as read} from './note-backup-mixed-encrypted-file.mjs';
const opts={syntheticOnly:true,localFileAuthorized:true,password:'synthetic-test-password'};
const b=make();
function fixture(t){const dir=mkdtempSync(join(tmpdir(),'ieum-enc-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return join(dir,'backup.ieum-mixed.enc')}
test('encrypted file round trip',t=>{const p=fixture(t);assert.equal(write(p,{...b,...opts}).status,'ENCRYPTED_FILE_WRITTEN');const r=read(p,opts);assert.equal(r.status,'ENCRYPTED_FILE_REVIEW_READY');assert.equal(r.payload,b.payload);assert.equal(r.digest,b.digest)});
test('no plaintext fields and private mode',t=>{const p=fixture(t);write(p,{...b,...opts});const s=readFileSync(p,'utf8');assert.deepEqual(Object.keys(JSON.parse(s)).sort(),['data','format','iv','salt','tag']);assert.ok(!s.includes(opts.password));if(process.platform==='linux')assert.equal(statSync(p).mode&0o777,0o600)});
test('no overwrite',t=>{const p=fixture(t);writeFileSync(p,'original');assert.equal(write(p,{...b,...opts}).status,'WAIT');assert.equal(readFileSync(p,'utf8'),'original')});
test('wrong password',t=>{const p=fixture(t);write(p,{...b,...opts});assert.equal(read(p,{...opts,password:'incorrect-password'}).status,'WAIT')});
test('tampered file',t=>{const p=fixture(t);write(p,{...b,...opts});const e=JSON.parse(readFileSync(p,'utf8'));e.tag=(e.tag[0]==='0'?'1':'0')+e.tag.slice(1);writeFileSync(p,JSON.stringify(e));assert.equal(read(p,opts).status,'WAIT')});
test('authorization required',t=>{const p=fixture(t);assert.equal(write(p,{...b,...opts,localFileAuthorized:false}).status,'WAIT');assert.equal(read(p,{...opts,syntheticOnly:false}).status,'WAIT')});
test('symlink blocked',{skip:process.platform!=='linux'},t=>{const p=fixture(t);write(p,{...b,...opts});const q=p+'.ieum-mixed.enc';symlinkSync(p,q);assert.equal(read(q,opts).status,'WAIT')});

test('wrong extension blocked',t=>{const p=fixture(t)+'.json';assert.equal(write(p,{...b,...opts}).reason,'AUTHORIZATION');assert.equal(read(p,opts).reason,'AUTHORIZATION')});
