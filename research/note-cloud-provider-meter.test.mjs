import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createIsolatedD1Meter} from './note-cloud-provider-meter.mjs';
const opts={syntheticOnly:true,sandboxAuthorized:true};
const result=(reads,writes,size,attempts=1)=>({success:true,meta:{rows_read:reads,rows_written:writes,size_after:size,total_attempts:attempts},results:[{private:'never reported'}]});
test('D1 binding reuses the existing batch, sums statement metrics, exposes no records or authorization',async()=>{
 let calls=0;const rows=[result(7,0,100),result(3,2,110)],db={prepare:sql=>({sql}),async batch(s){calls++;assert.equal(s.length,2);return rows}};
 assert.throws(()=>createIsolatedD1Meter(db));
 const meter=createIsolatedD1Meter(db,opts),b=meter.binding;
 assert.equal(meter.snapshot().status,'D1_METADATA_INCOMPLETE');
 assert.equal(await b.batch([b.prepare('select'),b.prepare('update')]),rows);
 assert.deepEqual(meter.snapshot(),{status:'D1_METADATA_OBSERVED',batches:1,statements:2,rowsRead:10,rowsWritten:2,maxObservedDatabaseBytes:110,pending:0,retried:false,researchOnly:true,verified:false,executionAuthorized:false,storageAuthorized:false,additionalProviderCalls:0});
 assert.equal(calls,1);
});
test('missing metadata, retries and failed batch remain incomplete without causing a write retry',async()=>{
 const bad=[{success:true,results:[]},result(1,1,20,2)];
 let calls=0;const db={prepare:()=>({}),async batch(){calls++;if(calls===1)return bad;throw Error('provider failure')}};
 const m=createIsolatedD1Meter(db,opts);
 assert.equal(await m.binding.batch([{},{}]),bad);
 assert.equal(m.snapshot().status,'D1_METADATA_INCOMPLETE');
 assert.equal(m.snapshot().retried,true);
 await assert.rejects(m.binding.batch([{}]),/provider failure/);
 assert.equal(m.snapshot().status,'D1_METADATA_INCOMPLETE');
 assert.equal(calls,2);
});
