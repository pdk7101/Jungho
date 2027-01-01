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
