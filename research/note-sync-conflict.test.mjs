import test from 'node:test';
import assert from 'node:assert/strict';
import {compareJournalCopies as compare} from './note-sync-conflict.mjs';
const copy=(body='base',revision=1,id='fixture')=>({revision,note:{id,category:'memo',title:'Synthetic',body,createdAt:'2027-01-01T00:00:00.000Z',instrumentId:null}});
test('three-way comparison never authorizes writes',()=>{
 const b=copy(),l=copy('local',2),r=copy('remote',3);
 for(const [local,remote,base,decision] of [[b,b,b,'UNCHANGED'],[l,b,b,'LOCAL_CHANGED'],[b,r,b,'REMOTE_CHANGED'],[l,r,b,'REVIEW_CONFLICT'],[l,null,b,'REVIEW_MISSING_COPY'],[l,r,null,'REVIEW_NO_BASE'],[l,copy('remote',3,'other'),b,'WAIT'],[{...l,deletedAt:'2027-01-02'},r,b,'WAIT'],[copy('base',9),b,b,'UNCHANGED']]){
 assert.deepEqual(compare({local,remote,base,syntheticOnly:true}),{decision,researchOnly:true,writeAuthorized:false});
 }
 assert.equal(compare({local:l,remote:r,base:b}).decision,'WAIT');
});

import {compareJournalLifecycle as lifecycle} from './note-sync-conflict.mjs';
test('lifecycle changes never authorize deletion or resurrection',()=>{
 const a={id:'fixture',revision:1,status:'ACTIVE',changedAt:'2027-01-01T00:00:00.000Z',deletedAt:null};
 const t={...a,revision:2,status:'TRASHED',changedAt:'2027-01-02T00:00:00.000Z',deletedAt:'2027-01-02T00:00:00.000Z'};
 const p={...t,revision:3,status:'PURGED',deletedAt:null};
 const restored={...a,revision:3,changedAt:'2027-01-03T00:00:00.000Z'};
 for(const [local,remote,base,decision] of [[a,a,a,'COMPARE_CONTENT'],[t,a,a,'REVIEW_LIFECYCLE'],[restored,t,t,'REVIEW_LIFECYCLE'],[p,a,t,'REVIEW_PURGED'],[t,t,t,'COMPARE_CONTENT'],[a,a,p,'REVIEW_PURGED'],[{...t,deletedAt:null},a,a,'WAIT']]){
 assert.deepEqual(lifecycle({local,remote,base,syntheticOnly:true}),{decision,researchOnly:true,writeAuthorized:false});
 }
});

import {planJournalDelta} from './note-sync-plan.mjs';
test('delta plan selects only changed active copies and never writes',()=>{
 const c=(id,body='base',revision=1)=>({revision,note:{id,category:'memo',title:'Synthetic',body,createdAt:'2027-01-01T00:00:00.000Z'},lifecycle:{id,revision:1,status:'ACTIVE',changedAt:'2027-01-01T00:00:00.000Z',deletedAt:null}});
 const entries=Array.from({length:100},(_,i)=>{const id='n'+i,b=c(id);return {id,base:b,local:i<2?c(id,'local',2):b,remote:i===2?c(id,'remote',2):b}});
 const p=planJournalDelta({entries,syntheticOnly:true});
 assert.equal(p.status,'DELTA_PLAN_READY');assert.deepEqual(p.upload,['n0','n1']);assert.deepEqual(p.download,['n2']);assert.equal(p.unchanged,97);assert.equal(p.writeAuthorized,false);
 const e=entries[0];const conflict={...e,remote:c(e.id,'other',2)};
 assert.equal(planJournalDelta({entries:[conflict],syntheticOnly:true}).review[0].reason,'REVIEW_CONFLICT');
 assert.equal(planJournalDelta({entries:[e,e],syntheticOnly:true}).status,'WAIT');
 assert.equal(planJournalDelta({entries:Array(1001).fill(e),syntheticOnly:true}).status,'WAIT');
 assert.equal(planJournalDelta({entries}).status,'WAIT');
 const trash={...e.local,lifecycle:{...e.local.lifecycle,status:'TRASHED',deletedAt:e.local.lifecycle.changedAt}};
 const q=planJournalDelta({entries:[{...e,local:trash}],syntheticOnly:true});
 assert.equal(q.upload.length,0);assert.equal(q.review.length,1);
});

import {planJournalSaveRequests} from './note-sync-save-plan.mjs';
test('save requests use destination revisions, not source revisions',()=>{
 const c=(body,revision,lifecycleRevision)=>({revision,note:{id:'fixture',category:'memo',title:'Synthetic',body,createdAt:'2027-01-01T00:00:00.000Z'},lifecycle:{id:'fixture',revision:lifecycleRevision,status:'ACTIVE',changedAt:'2027-01-01T00:00:00.000Z',deletedAt:null}});
 const base=c('base',1,1),local=c('edited',8,2),remote=c('base',3,4);
 for(const [l,r,d,target] of [[local,remote,'upload',remote],[remote,local,'download',remote]]){
 const p=planJournalSaveRequests({entries:[{id:'fixture',local:l,remote:r,base}],syntheticOnly:true});
 assert.equal(p.status,'SAVE_PLAN_READY');assert.equal(p.writeAuthorized,false);assert.equal(p.requests.length,1);
 assert.equal(p.requests[0].direction,d);assert.equal(p.requests[0].request.action,'save');
 assert.equal(p.requests[0].request.args.expectedRevision,target.revision);
 assert.equal(p.requests[0].request.args.expectedLifecycleRevision,target.lifecycle.revision);
 assert.equal(p.requests[0].request.args.note.body,'edited');
 }
 assert.equal(planJournalSaveRequests({entries:[{id:'fixture',local,remote:c('other',4,1),base}],syntheticOnly:true}).requests.length,0);
 assert.equal(planJournalSaveRequests({entries:[]}).status,'WAIT');
});

test('new records are review candidates only, never automatic resurrection',()=>{
 const at='2027-01-01T00:00:00.000Z',id='new-note';
 const fresh={revision:1,note:{id,category:'memo',title:'Synthetic',body:'new',createdAt:at},lifecycle:{id,revision:1,status:'ACTIVE',changedAt:at,deletedAt:null}};
 for(const [local,remote] of [[fresh,null],[null,fresh]]){
 const entries=[{id,local,remote,base:null}];
 const p=planJournalDelta({entries,syntheticOnly:true});
 assert.equal(p.review[0].reason,'REVIEW_NEW_RECORD');
 assert.equal(p.upload.length+p.download.length,0);
 assert.equal(planJournalSaveRequests({entries,syntheticOnly:true}).requests.length,0);
 }
 for(const local of [{...fresh,revision:2},{...fresh,lifecycle:{...fresh.lifecycle,status:'TRASHED',deletedAt:at}},{...fresh,lifecycle:{...fresh.lifecycle,status:'PURGED'}},{...fresh,lifecycle:{...fresh.lifecycle,revision:3}}]){
 const p=planJournalDelta({entries:[{id,local,remote:null,base:null}],syntheticOnly:true});
 assert.equal(p.review[0].reason,'REVIEW_MISSING_COPY');assert.equal(p.upload.length,0);
 }
 const p=planJournalDelta({entries:[{id,local:fresh,remote:null,base:fresh}],syntheticOnly:true});
 assert.notEqual(p.review[0].reason,'REVIEW_NEW_RECORD');assert.equal(p.upload.length,0);
});

import {confirmJournalCommonBase} from './note-sync-base.mjs';
test('common base requires matching active readbacks with independent revisions',()=>{
 const note={id:'base-fixture',category:'memo',title:'Synthetic',body:'same',createdAt:'2027-01-01T00:00:00.000Z'};
 const local={status:'NOTE_DETAIL_READY',note,revision:5,lifecycleRevision:2,deletedAt:null};
 const remote={...local,revision:3,lifecycleRevision:1};
 const check=(l,r)=>confirmJournalCommonBase({local:l,remote:r,syntheticOnly:true});
 const p=check(local,remote);
 assert.equal(p.status,'COMMON_BASE_CANDIDATE');assert.equal(p.writeAuthorized,false);
 assert.deepEqual([p.base.localRevision,p.base.remoteRevision,p.base.localLifecycleRevision,p.base.remoteLifecycleRevision],[5,3,2,1]);
 for(const bad of [null,{...remote,status:'WAIT'},{...remote,deletedAt:note.createdAt},{...remote,revision:0},{...remote,lifecycleRevision:0},{...remote,note:{...note,body:'different'}},{...remote,note:{...note,id:'other'}}])assert.equal(check(local,bad).status,'WAIT');
 assert.equal(confirmJournalCommonBase({local,remote}).status,'WAIT');
});

import {createCommonBaseCodec} from './note-sync-base-crypto.mjs';
test('common base encryption isolates scope, identity and generation',async()=>{
 const key=crypto.getRandomValues(new Uint8Array(32));
 const note={id:'base-fixture',category:'memo',title:'Synthetic',body:'private-fixture-body',createdAt:'2027-01-01T00:00:00.000Z'};
 const detail={status:'NOTE_DETAIL_READY',note,revision:2,lifecycleRevision:1,deletedAt:null};
 const candidate=confirmJournalCommonBase({local:detail,remote:detail,syntheticOnly:true});
 const codec=await createCommonBaseCodec({key,scope:'fixture',syntheticOnly:true});
 const row=await codec.seal({candidate,generation:1});
 assert.equal(JSON.stringify(row).includes(note.body),false);
 assert.deepEqual(await codec.open({id:note.id,generation:1,row}),candidate.base);
 await assert.rejects(codec.open({id:'other',generation:1,row}));
 await assert.rejects(codec.open({id:note.id,generation:2,row:{...row,generation:2}}));
 const altered={...row,data:row.data.slice()};altered.data[0]^=1;
 await assert.rejects(codec.open({id:note.id,generation:1,row:altered}));
 const other=await createCommonBaseCodec({key,scope:'other',syntheticOnly:true});
 await assert.rejects(other.open({id:note.id,generation:1,row}));
 const wrong=await createCommonBaseCodec({key:crypto.getRandomValues(new Uint8Array(32)),scope:'fixture',syntheticOnly:true});
 await assert.rejects(wrong.open({id:note.id,generation:1,row}));
 await assert.rejects(createCommonBaseCodec({key,scope:'fixture'}));
});

import {planConfirmedNewJournal} from './note-sync-new-plan.mjs';
import {prepareNote} from './invest-note.mjs';
test('new creation requires exact explicit confirmation and destination revision zero',()=>{
 const note=prepareNote(copy().note).note,id=note.id;
 const fresh={note,revision:1,lifecycle:{id,revision:1,status:'ACTIVE',changedAt:note.createdAt,deletedAt:null}};
 for(const direction of ['upload','download']){
 const entry={id,local:direction==='upload'?fresh:null,remote:direction==='download'?fresh:null,base:null};
 const confirmation={confirmed:true,id,direction,sourceRevision:1,note};
 const run=(e,c)=>planConfirmedNewJournal({entry:e,confirmation:c,syntheticOnly:true});
 const p=run(entry,confirmation);
 assert.equal(p.status,'NEW_SAVE_PLAN_READY');assert.equal(p.writeAuthorized,false);
 assert.deepEqual(p.request,{action:'save',args:{note,expectedRevision:0}});
 for(const c of [null,{...confirmation,confirmed:false},{...confirmation,id:'other'},{...confirmation,direction:'other'},{...confirmation,sourceRevision:2},{...confirmation,note:{...note,body:'changed'}}])assert.equal(run(entry,c).status,'WAIT');
 assert.equal(run({...entry,base:fresh},confirmation).status,'WAIT');
 assert.equal(run({...entry,local:fresh,remote:fresh},confirmation).status,'WAIT');
 assert.equal(planConfirmedNewJournal({entry,confirmation}).status,'WAIT');
 }
});
