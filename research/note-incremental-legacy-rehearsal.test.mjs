import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareNote} from './invest-note.mjs';
import {prepareNoteSnapshot} from './invest-note-snapshot.mjs';
import {prepareMixedBackup} from './note-backup-mixed.mjs';
import {prepareTrashEnvelope} from './note-trash-backup-envelope.mjs';
import {encryptTrashBackup} from './note-trash-backup-crypto.mjs';
import {rehearseLegacyBackup} from './note-incremental-legacy-rehearsal.mjs';
const flags={syntheticOnly:true,sandboxAuthorized:true},password='synthetic-fixture-only-password';
const at='2026-12-30T00:00:00.000Z',later='2026-12-30T01:00:00.000Z';
const note=(id,body='synthetic memo')=>prepareNote({id,title:id,body,category:'memo',createdAt:at}).note;
const row=(id,revision=1,body)=>({note:note(id,body),revision});
function archive(untimed,states=[],timed=[]){
 const b=prepareMixedBackup({untimed,timed,...flags});assert.equal(b.status,'MIXED_BACKUP_READY');
 const e=prepareTrashEnvelope({...b,states,...flags});assert.equal(e.status,'TRASH_ENVELOPE_READY');
 const a=encryptTrashBackup({...e,password,...flags});assert.equal(a.status,'ENCRYPTED_BACKUP_READY');return a.envelope;
}
const run=(envelope,over={})=>rehearseLegacyBackup({envelope,password,...flags,...over});
test('encrypted legacy note revisions and trash restore into isolated reopened incremental vault',()=>{
 const envelope=archive([row('a'),row('a',2,'updated'),row('b'),row('b',2,'new')],[{id:'b',revision:2,status:'TRASHED',changedAt:later,deletedAt:later}]);
 const before=JSON.stringify(envelope),r=run(envelope);assert.equal(r.status,'REHEARSAL_READY');assert.deepEqual([r.notes,r.revisions,r.active,r.trashed,r.implicitActive],[2,4,1,1,1]);assert.equal(r.published,false);assert.equal(JSON.stringify(envelope),before);
 console.log('LEGACY_REHEARSAL_EVIDENCE',JSON.stringify(r));
});
test('wrong password, tampering, explicit authorization and bounded replay fail closed',()=>{
 const envelope=archive([row('a',1,'가'.repeat(18000))]);
 assert.equal(run(envelope,{password:'wrong-fixture-password'}).reason,'BACKUP_AUTH');
 const e={...envelope,tag:(envelope.tag[0]==='0'?'1':'0')+envelope.tag.slice(1)};assert.equal(run(e).reason,'BACKUP_AUTH');
 assert.equal(run(envelope,{sandboxAuthorized:false}).reason,'CONFIG');
 assert.equal(run(envelope,{maxBytes:4096}).reason,'REPLAY_OR_VERIFY_BLOCKED');
 assert.equal(run(envelope).status,'REHEARSAL_READY');
});
test('purged identity, missing starting revision and advanced lifecycle are not silently discarded',()=>{
 const purged={id:'gone',revision:3,status:'PURGED',changedAt:later,deletedAt:null};
 assert.equal(run(archive([row('a')],[purged])).reason,'PURGED_IDENTITY_UNSUPPORTED');
 assert.equal(run(archive([row('a',2)])).reason,'HISTORY_START_OR_GAP');
 const restored={id:'a',revision:3,status:'ACTIVE',changedAt:later,deletedAt:null};
 assert.equal(run(archive([row('a')],[restored])).reason,'LIFECYCLE_HISTORY_UNSUPPORTED');
});
test('actual legacy timed analysis snapshot is blocked rather than flattened to a note',()=>{
 const instrumentId='KR:KOSPI:000001',currency='KRW',common={instrumentId,syntheticOnly:true,asOf:at};
 const n=prepareNote({id:'timed',title:'synthetic timed',body:'fixture',createdAt:at,category:'instrument',instrumentId}).note;
 const s=prepareNoteSnapshot({note:n,quote:{...common,currency,close:'1000',final:true},position:{...common,currency,accountId:'fixture',averagePrice:'900',quantity:'2'},decision:{...common,signal:'HOLD',reason:'fixture',quoteAsOf:at}});
 assert.equal(s.status,'NOTE_SNAPSHOT_READY');
 assert.equal(run(archive([],[],[{note:n,revision:1,observedAt:at,snapshot:s.snapshot}])).reason,'TIMED_SNAPSHOT_UNSUPPORTED');
});
