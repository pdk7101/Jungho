import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewJournalAllocation as review} from './note-bounded-admission.mjs';
const unit={rowsRead:1,rowsWritten:1,workerRequests:1,storageBytes:1};
const input={syntheticOnly:true,core:unit,journal:unit,safety:unit,other:unit};
test('allocation arithmetic never authorizes execution',()=>{
 const r=review(input);assert.equal(r.status,'ALLOCATION_ARITHMETIC_READY');assert.equal(r.executionAuthorized,false);assert.equal(r.storageAuthorized,false);
});
test('missing, excessive or unsafe allocation fails closed',()=>{
 for(const patch of [{syntheticOnly:false},{other:undefined},{safety:{...unit,rowsRead:0}},{journal:{...unit,rowsWritten:100000}},{core:{...unit,workerRequests:NaN}},{other:{...unit,storageBytes:5000000000}}])assert.equal(review({...input,...patch}).status,'WAIT');
});
