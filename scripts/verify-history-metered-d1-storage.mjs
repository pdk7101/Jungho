import assert from 'node:assert/strict';
import {meteredD1Storage as run} from '../research/history-metered-d1-storage.mjs';
const now=Date.parse('2026-12-29T01:00:00Z'),windowId='2026-12-29',resetAt=Date.parse('2026-12-30T00:00:00Z');
const d={limit:1000,used:700,reserved:100,costPerRow:4};
const quota={verified:true,freeOnly:true,source:'synthetic',accountWide:true,overheadVerified:true,
 windowId,resetAt,observedAt:now,reads:d,writes:d,workerRequests:d};
const estimate={status:'ANALYTICS_ESTIMATE',verified:false,executionAuthorized:false,windowId,queriedThrough:now,reads:700,writes:700};
const storage={verified:true,source:'synthetic',observedAt:now,account:d,database:d};
const rows=['20261224','20261223'].map(date=>['0167B0',date,100,0,0,1000,'KRX-ETF',new Date(now).toISOString()]);
let calls=[],time=now,mode='ok',reserved=0,capacity=2;
const db={prepare(sql){return {bind(...args){return {async run(){
 const reserve=sql.startsWith('UPDATE');calls.push({reserve,args});
 if(mode==='throw'&&!reserve)throw Error('synthetic');
 if(mode==='cross'&&reserve)time=resetAt;
 if(mode==='stale'&&reserve)time=now+300001;
 let changes=1;
 if(reserve){changes=reserved+args[0]<=capacity?1:0;if(changes)reserved+=args[0];}
 if(mode==='duplicate'&&!reserve)changes=0;
 return {success:true,meta:{changes,rows_read:mode==='excess'&&reserve?9:1,rows_written:mode==='unknown'&&reserve?undefined:changes}};
 }}}}}};
const base={db,rows,quota,estimate,storage,clock:()=>time,sandboxAuthorized:true};
function reset(m='ok'){calls=[];reserved=0;time=now;mode=m;capacity=2;}
let r=await run({...base,sandboxAuthorized:false});assert.equal(r.status,'WAIT');assert.equal(calls.length,0);
r=await run({...base,estimate:null});assert.equal(r.status,'WAIT');assert.equal(calls.length,0);
r=await run(base);assert.equal(r.status,'STORAGE_READY');assert.equal(r.confirmed,2);assert.equal(r.reserved,2);assert.equal(r.statementsAttempted,3);assert.deepEqual(r.meter,{status:'METERED',reads:3,writes:3,accountWide:false});assert.equal(r.executionAuthorized,false);
r=await run(base);assert.equal(r.status,'WAIT');assert.equal(r.statementsAttempted,1);assert.equal(reserved,2);
reset();capacity=2;const pair=await Promise.all([run(base),run(base)]);assert.equal(pair.filter(x=>x.status==='STORAGE_READY').length,1);assert.equal(reserved,2);assert.equal(calls.filter(x=>!x.reserve).length,2);
for(const [m,reason,n] of [['duplicate','WRITE_NOT_CONFIRMED',2],['throw','D1_RESPONSE_UNCERTAIN',2],['unknown','METER_UNKNOWN',1],['excess','METER_BUDGET_EXCEEDED',1],['cross','PREFLIGHT_EXPIRED_AFTER_STATEMENT',1],['stale','PREFLIGHT_EXPIRED_AFTER_STATEMENT',1]]){
 reset(m);r=await run(base);assert.equal(r.status,'PARTIAL_UNCERTAIN');assert.equal(r.reason,reason);assert.equal(r.statementsAttempted,n);assert.equal(calls.length,n);assert.equal(reserved,2);assert.equal(r.executionAuthorized,false);
}
reset();time=resetAt;r=await run(base);assert.equal(r.status,'WAIT');assert.equal(calls.length,0);
reset();r=await run({...base,rows:[['INVALID']]});assert.equal(r.status,'WAIT');assert.equal(calls.length,0);
console.log('Metered D1 sandbox integration checks passed');
