import assert from 'node:assert/strict';
import {validateKRBar,storeKRHistory} from '../kr-history-store-v17.mjs';
const expected='20261127',row={code:'329200',date:expected,open:3700,high:3750,low:3650,close:3675,volume:1000};
assert.equal(validateKRBar(row,expected).close,3675);
for(const patch of [{date:'20261130'},{date:'20261122'},{date:'20261131'},{date:'20260230'},{code:'bad'},{close:0},{high:3600},{low:3800},{volume:null},{volume:-1},{volume:1.5},{open:'3700'}])assert.equal(validateKRBar({...row,...patch},expected),null);
const calls=[],db={prepare(sql){return {run:async()=>calls.push({sql}),bind(...args){return {sql,args}}}},batch:async statements=>calls.push(...statements)};
const result=await storeKRHistory(db,[row,row,{...row,code:'0167B0'},{...row,code:'0167B0',close:3680},{...row,date:'20261126'},{...row,volume:-1}],expected);
assert.deepEqual(result,{accepted:2,conflicts:1,inserted:null,alreadyStored:null});
assert.equal(calls.length,3);
assert.ok(calls.every(c=>c.sql.includes('kr_daily_history_v17')));
assert.ok(calls.slice(1).every(c=>c.sql.includes('DO NOTHING')));
assert.deepEqual(calls[1].args,['329200','20261127',3700,3750,3650,3675,1000]);
await assert.rejects(storeKRHistory(db,null,expected));
console.log('PASS KR history validation, deduplication, conflict exclusion and isolated writes');

// Reject non-string market dates and impossible calendar boundaries.
for(const limit of ['20261131','20260229','20261301',20261127])assert.equal(validateKRBar(row,limit),null);
assert.equal(validateKRBar({...row,date:20261127},expected),null);
// A repeated bar may be accepted for validation but is not a new insertion.
const metadataDb=changes=>({prepare(sql){return {run:async()=>{},bind(...args){return {sql,args}}}},batch:async statements=>changes.map(n=>({meta:{changes:n}}))});
const two=[row,{...row,date:'20261126'}];
assert.deepEqual(await storeKRHistory(metadataDb([1,0]),two,expected),{accepted:2,conflicts:0,inserted:1,alreadyStored:1});
assert.deepEqual(await storeKRHistory(metadataDb([0,0]),two,expected),{accepted:2,conflicts:0,inserted:0,alreadyStored:2});
assert.deepEqual(await storeKRHistory(metadataDb([1]),two,expected),{accepted:2,conflicts:0,inserted:null,alreadyStored:null});
assert.deepEqual(await storeKRHistory(metadataDb([1,2]),two,expected),{accepted:2,conflicts:0,inserted:null,alreadyStored:null});
console.log('PASS invalid calendar bounds, accurate D1 insert counts and unknown metadata fallback');
