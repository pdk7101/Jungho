import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openQuotaReservationStore} from './history-quota-reservation-store.mjs';
const now='2026-12-30T08:00:00.000Z';
const evidence={syntheticOnly:true,localReservationsExcluded:true,sourceKind:'PROVIDER_CONFIRMED_USAGE',independentlyReviewed:true,exactCounter:true,allConsumersIncluded:true,reservationsReviewed:true,provider:'FSC_DATA_GO_KR',bindingName:'DATA_GO_KR_SERVICE_KEY',accountScopeReviewed:true,freeOnly:true,noPaidFallback:true,approvalCurrent:true,resetVerified:true,scope:'OPERATION',operation:'getStockPriceInfo_V3',limit:10000,used:9990,reserved:2,costPerRequest:1,observedAt:now,windowStartAt:'2026-12-30T00:00:00.000Z',resetAt:'2026-12-31T00:00:00.000Z'};
const req={id:'r1',kind:'stock',state:'QUEUED',calls:3};
function use(fn){const db=new DatabaseSync(':memory:');try{const q=openQuotaReservationStore(db,{sandboxAuthorized:true});fn(q,db)}finally{db.close()}}
const reserve=(q,request=req,e=evidence)=>q.reserve({request,now,evidence:e});
test('explicit sandbox',()=>use((q,db)=>assert.throws(()=>openQuotaReservationStore(db))));
test('reservation reduces remaining',()=>use(q=>{assert.equal(reserve(q).remainingAfterQueue,5);assert.equal(reserve(q,{...req,id:'r2',calls:5}).remainingAfterQueue,0);assert.equal(q.count(),2)}));
test('over capacity blocked',()=>use(q=>{reserve(q);assert.equal(reserve(q,{...req,id:'r2',calls:6}).status,'WAIT');assert.equal(q.count(),1)}));
test('duplicate ID blocked',()=>use(q=>{reserve(q);assert.equal(reserve(q).status,'WAIT');assert.equal(q.count(),1)}));
test('synthetic only',()=>use(q=>assert.equal(reserve(q,req,{...evidence,syntheticOnly:false}).status,'WAIT')));
test('disjoint evidence required',()=>use(q=>assert.equal(reserve(q,req,{...evidence,localReservationsExcluded:false}).status,'WAIT')));
test('changed reset blocked',()=>use(q=>{reserve(q);assert.equal(reserve(q,{...req,id:'r2'},{...evidence,resetAt:'2026-12-31T01:00:00.000Z'}).status,'WAIT');assert.equal(q.count(),1)}));
test('insert failure rollback',()=>use((q,db)=>{db.exec("CREATE TRIGGER fail_quota BEFORE INSERT ON research_quota_reservations BEGIN SELECT RAISE(ABORT,'test'); END");assert.equal(reserve(q).status,'WAIT');assert.equal(q.count(),0)}));
test('locked outputs',()=>use(q=>{const r=reserve(q);assert.equal(r.dispatchAuthorized,false);assert.equal(r.executionAuthorized,false);assert.equal(r.storageAuthorized,false);assert.equal(r.providerCalls,0)}));
