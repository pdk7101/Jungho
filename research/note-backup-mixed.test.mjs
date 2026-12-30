import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {prepareNote} from './invest-note.mjs';
import {prepareNoteSnapshot} from './invest-note-snapshot.mjs';
import {prepareMixedBackup,reviewMixedBackup} from './note-backup-mixed.mjs';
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
const review=b=>reviewMixedBackup({...b,syntheticOnly:true});
test('mixed roundtrip',()=>{const b=make();assert.equal(b.status,'MIXED_BACKUP_READY');const r=review(b);assert.equal(r.status,'MIXED_REVIEW_READY');assert.deepEqual(r.untimed,[memo()]);assert.deepEqual(r.timed,[row()]);assert.equal(r.count,2)});
test('overlapping identities blocked',()=>assert.equal(make([memo('fixture')]).reason,'OVERLAP'));
test('component invalid history blocked',()=>assert.equal(make([memo(),memo()]).reason,'COMPONENT'));
test('canonical ordering',()=>assert.equal(make([memo('b'),memo('a')],[row(2),row()]).digest,make([memo('a'),memo('b')],[row(),row(2)]).digest));
test('tampering blocked',()=>{const b=make();assert.equal(review({...b,payload:b.payload+' '}).reason,'INTEGRITY')});
test('rehashed wrong format blocked',()=>{const b=make();const payload=b.payload.replace('IEUM_MIXED_NOTE_V1','IEUM_MIXED_NOTE_V2');assert.equal(review({payload,digest:createHash('sha256').update(payload).digest('hex')}).reason,'FORMAT')});
test('empty and single type backups',()=>{assert.equal(review(make([],[])).count,0);assert.equal(review(make([memo()],[])).count,1);assert.equal(review(make([],[row()])).count,1)});
test('combined limit and explicit synthetic scope',()=>{assert.equal(make(Array(1000).fill(memo()),[row()]).reason,'INPUT');assert.equal(prepareMixedBackup({untimed:[],timed:[]}).reason,'INPUT')});
