import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareNote} from './invest-note.mjs';
import {prepareNoteSnapshot} from './invest-note-snapshot.mjs';
import {prepareMixedBackup} from './note-backup-mixed.mjs';
import {prepareTrashEnvelope} from './note-trash-backup-envelope.mjs';
import {encryptTrashBackup} from './note-trash-backup-crypto.mjs';
import {prepareLegacyLifecycleProjection,verifyLegacyLifecycleProjection} from './note-legacy-lifecycle-projection.mjs';
const flags={syntheticOnly:true,sandboxAuthorized:true},password='synthetic-fixture-only-password';
const at='2026-12-30T00:00:00.000Z',later='2026-12-30T04:00:00.000Z';
const row=(id,revision=1)=>({note:prepareNote({id,title:id,body:'synthetic revision '+revision,category:'memo',createdAt:at}).note,revision});
const state=(id,revision,status,changedAt=later)=>({id,revision,status,changedAt,deletedAt:status==='TRASHED'?changedAt:null});
function archive(untimed,states,timed=[]){
 const b=prepareMixedBackup({untimed,timed,...flags});assert.equal(b.status,'MIXED_BACKUP_READY');
 const e=prepareTrashEnvelope({...b,states,...flags});assert.equal(e.status,'TRASH_ENVELOPE_READY');
 const c=encryptTrashBackup({...e,password,...flags});assert.equal(c.status,'ENCRYPTED_BACKUP_READY');
 return {envelope:c.envelope,password,...flags};
}
test('exact advanced lifecycle and purged identity projection; no invented body or note revision',()=>{
 const states=[state('restored',3,'ACTIVE'),state('retrashed',4,'TRASHED'),state('gone',5,'PURGED')];
 const source=archive([row('restored'),row('restored',2),row('retrashed'),row('implicit')],states);
 const p=prepareLegacyLifecycleProjection(source);assert.equal(p.status,'IMPORT_PROJECTION_READY');
 assert.deepEqual(p.counts,{heads:4,revisions:4,active:2,trashed:1,tombstones:1,timedRevisions:0,implicitActive:1});
 const h=id=>p.heads.find(x=>x.id===id);
 assert.deepEqual(h('gone'),{id:'gone',kind:'TOMBSTONE',records:[],state:states[2],stateOrigin:'EXPLICIT',latestNoteRevision:null});
 assert.deepEqual(h('restored').state,states[0]);assert.deepEqual(h('retrashed').state,states[1]);
 assert.equal(h('implicit').stateOrigin,'LEGACY_DEFAULT');assert.equal(h('implicit').state.changedAt,at);
 assert.equal(verifyLegacyLifecycleProjection({...source,candidate:structuredClone(p)}).status,'PROJECTION_MATCH');
 const revived=structuredClone(p);revived.heads.find(x=>x.id==='gone').latestNoteRevision=1;
 assert.equal(verifyLegacyLifecycleProjection({...source,candidate:revived}).reason,'DESTINATION_MISMATCH');
 const dropped=structuredClone(p);dropped.heads= dropped.heads.filter(x=>x.id!=='gone');
 assert.equal(verifyLegacyLifecycleProjection({...source,candidate:dropped}).reason,'DESTINATION_MISMATCH');
 const reset=structuredClone(p);reset.heads.find(x=>x.id==='restored').state.revision=1;
 assert.equal(verifyLegacyLifecycleProjection({...source,candidate:reset}).reason,'DESTINATION_MISMATCH');
 console.log('LIFECYCLE_PROJECTION_EVIDENCE',JSON.stringify(p.counts));
});
test('inconsistent lifecycle sequence or timestamps fail closed',()=>{
 for(const s of [state('a',2,'ACTIVE'),state('a',3,'TRASHED'),state('a',3,'ACTIVE',at),state('gone',2,'PURGED')]){
  const source=archive(s.id==='gone'?[]:[row('a')],[s]);
  assert.equal(prepareLegacyLifecycleProjection(source).reason,'LIFECYCLE_INCONSISTENT');
 }
});
test('timed record remains typed with its full analysis snapshot, never flattened',()=>{
 const instrumentId='KR:KOSPI:000001',currency='KRW',common={instrumentId,syntheticOnly:true,asOf:at};
 const note=prepareNote({id:'timed',title:'synthetic',body:'fixture',createdAt:at,category:'instrument',instrumentId}).note;
 const s=prepareNoteSnapshot({note,quote:{...common,currency,close:'1000',final:true},position:{...common,currency,accountId:'fixture',averagePrice:'900',quantity:'2'},decision:{...common,signal:'HOLD',reason:'fixture',quoteAsOf:at}});
 assert.equal(s.status,'NOTE_SNAPSHOT_READY');
 const record={note,revision:1,observedAt:at,snapshot:s.snapshot},source=archive([],[],[record]);
 const p=prepareLegacyLifecycleProjection(source);assert.equal(p.status,'IMPORT_PROJECTION_READY');assert.equal(p.counts.timedRevisions,1);assert.equal(p.heads[0].kind,'TIMED');assert.deepEqual(p.heads[0].records,[record]);
 const flattened=structuredClone(p);delete flattened.heads[0].records[0].snapshot;
 assert.equal(verifyLegacyLifecycleProjection({...source,candidate:flattened}).reason,'DESTINATION_MISMATCH');
});
test('missing initial history and unauthorized source are rejected',()=>{
 const source=archive([row('a',2)],[]);assert.equal(prepareLegacyLifecycleProjection(source).reason,'HISTORY_START_OR_GAP');assert.equal(prepareLegacyLifecycleProjection({...source,sandboxAuthorized:false}).reason,'CONFIG');
});
