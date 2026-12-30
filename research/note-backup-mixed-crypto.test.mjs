import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareNote} from './invest-note.mjs';
import {prepareNoteSnapshot} from './invest-note-snapshot.mjs';
import {prepareMixedBackup,reviewMixedBackup} from './note-backup-mixed.mjs';
import {encryptMixedBackup,decryptMixedBackup} from './note-backup-mixed-crypto.mjs';
import {decryptNoteBackup} from './note-backup-crypto.mjs';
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

const password='synthetic-test-password',syntheticOnly=true;
const b=make();
const encrypt=()=>encryptMixedBackup({...b,password,syntheticOnly});
const e=encrypt().envelope;
const decrypt=(envelope=e,p=password)=>decryptMixedBackup({envelope,password:p,syntheticOnly});
test('authenticated round trip',()=>{const r=decrypt();assert.equal(r.status,'DECRYPTED_BACKUP_READY');assert.equal(r.payload,b.payload);assert.equal(r.digest,b.digest)});
test('random salt and nonce',()=>{const x=encrypt().envelope;assert.notEqual(x.salt,e.salt);assert.notEqual(x.iv,e.iv)});
test('wrong password rejected',()=>assert.equal(decrypt(e,'wrong-test-password').reason,'DECRYPT_BLOCKED'));
test('tag tampering rejected',()=>assert.equal(decrypt({...e,tag:(e.tag[0]==='0'?'1':'0')+e.tag.slice(1)}).reason,'DECRYPT_BLOCKED'));
test('ciphertext tampering rejected',()=>{const d=Buffer.from(e.data,'base64');d[0]^=1;assert.equal(decrypt({...e,data:d.toString('base64')}).reason,'DECRYPT_BLOCKED')});
test('invalid version rejected',()=>assert.equal(decrypt({...e,format:'unknown'}).reason,'INPUT'));
test('short password rejected',()=>assert.equal(encryptMixedBackup({...b,password:'short',syntheticOnly}).reason,'INPUT'));
test('synthetic authorization required',()=>assert.equal(encryptMixedBackup({...b,password}).reason,'INPUT'));
test('invalid original digest rejected',()=>assert.equal(encryptMixedBackup({...b,digest:'bad',password,syntheticOnly}).reason,'INTEGRITY'));
test('no plaintext or password fields',()=>{assert.deepEqual(Object.keys(e).sort(),['data','format','iv','salt','tag']);assert.equal(JSON.stringify(e).includes(password),false)});

test('both note types preserved',()=>{const r=reviewMixedBackup({...decrypt(),syntheticOnly:true});assert.deepEqual(r.untimed,[memo()]);assert.deepEqual(r.timed,[row()])});
test('old format cannot decrypt mixed envelope',()=>assert.equal(decryptNoteBackup({envelope:e,password,syntheticOnly}).reason,'INPUT'));
