import assert from 'node:assert/strict';
import {historySandboxOrchestrator as run} from '../research/history-sandbox-orchestrator.mjs';
const now=Date.parse('2026-12-29T01:00:00Z'),windowId='2026-12-29',resetAt=Date.parse('2026-12-30T00:00:00Z');
const d={limit:1000,used:700,reserved:100,costPerRow:4};
const quota={verified:true,freeOnly:true,source:'synthetic',accountWide:true,overheadVerified:true,
 windowId,resetAt,observedAt:now,reads:d,writes:d,workerRequests:d};
const estimate={status:'ANALYTICS_ESTIMATE',verified:false,executionAuthorized:false,windowId,queriedThrough:now,reads:700,writes:700};
const storage={verified:true,source:'synthetic',observedAt:now,account:d,database:d};
const rows=['20261224','20261223'].map(date=>['0167B0',date,100,0,0,1000,'KRX-ETF',new Date(now).toISOString()]);
const policy={verified:true,freeOnly:true,maxAttempts:3,minIntervalMs:60000,reservationOverhead:{verified:true,reads:2,writes:2,workerRequests:1}};
const ledger={verified:true,windowId,attempts:0,lastAttemptAt:null,observedAt:now};
let calls=[],mode='ok',time=now;
const db={prepare(sql){return {bind(){return {async run(){
 const attempt=sql.includes('UPDATE kr_history_attempt_budget_v17');
 calls.push(attempt?'attempt':sql.startsWith('UPDATE')?'reserve':'insert');
 if(attempt&&mode==='throw')throw Error('uncertain');
 if(attempt&&mode==='cross')time=resetAt;
 return {success:true,meta:{changes:attempt&&mode==='reject'?0:1,rows_read:attempt&&mode==='excess'?3:1,rows_written:1}};
 }}}}}};
const input={db,clock:()=>time,rows,policy,ledger,estimate,quota,storage,sandboxAuthorized:true};
let r=await run(input);assert.equal(r.status,'STORAGE_READY');assert.deepEqual(calls,['attempt','reserve','insert','insert']);assert.equal(r.executionAuthorized,false);
for(const m of ['throw','cross','reject','excess']){
 calls=[];time=now;mode=m;r=await run(input);assert.notEqual(r.status,'STORAGE_READY');assert.deepEqual(calls,['attempt']);
}
calls=[];time=now;mode='ok';r=await run({...input,sandboxAuthorized:false});assert.equal(calls.length,0);
r=await run({...input,estimate:null});assert.equal(calls.length,0);
const tight={...quota,reads:{...d,used:896}};
r=await run({...input,quota:tight});assert.deepEqual(calls,['attempt']);assert.equal(r.reason,'POST_ATTEMPT_PREFLIGHT_WAIT');
console.log('Sandbox orchestration checks passed');
