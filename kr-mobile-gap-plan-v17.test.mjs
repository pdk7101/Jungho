import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {planMobileGaps as plan,readMobileGapPlan} from './kr-mobile-gap-plan-v17.mjs';
import {normalizeCandidate} from './kr-mobile-candidate-worker-v17.mjs';
const symbols=['329200','0167B0','469070','0131V0','455030','278530'];
function row(date,at){
 const now=new Date(at),payload=normalizeCandidate({schema:'v17-kiwoom-mobile-candidate-1',date,bars:symbols.map(symbol=>({symbol,date,open:100,high:110,low:90,close:105,volume:10}))},now);
 return {trade_date:date,payload:JSON.stringify(payload),received_at:now.toISOString()};
}
const first=row('20261222','2026-12-23T03:04:38Z');
const at=s=>new Date(s+'+09:00');
test('pilot before/after close, no same-day upload',()=>{
 const a=plan({now:at('2026-12-23T13:00:00'),rows:[first]});
 assert.deepEqual(a.stored,['20261222']);assert.deepEqual(a.pending,[]);assert.equal(a.sameDay[0].state,'WAIT_CLOSE');
 assert.equal(plan({now:at('2026-12-23T16:30:00'),rows:[first]}).sameDay[0].state,'RECEIVER_SAME_DAY_DISABLED');
});
test('next day and holiday gap backfill, oldest first',()=>{
 const a=plan({now:at('2026-12-28T09:00:00'),rows:[first]});
 assert.deepEqual(a.pending,['20261223','20261224']);assert.deepEqual(a.closed,['20261225','20261226','20261227']);assert.equal(a.nextHistoricalCandidate,'20261223');
 assert.equal(a.verified,false);assert.equal(a.signalEligible,false);
});
test('year rollover and January opening, no yearly code change within coverage',()=>{
 const a=plan({now:at('2027-01-04T09:30:00'),rows:[first]});
 assert.deepEqual(a.closed.slice(-4),['20261231','20270101','20270102','20270103']);assert.equal(a.sameDay[0].state,'WAIT_CLOSE');
 assert.equal(plan({now:at('2027-01-04T16:30:00'),rows:[first]}).sameDay[0].state,'RECEIVER_SAME_DAY_DISABLED');
});
test('unknown coverage fails closed, never extrapolates',()=>{
 const a=plan({now:at('2027-02-01T10:00:00'),rows:[first]});assert.deepEqual(a.unknown,['20270201']);assert.equal(a.nextHistoricalCandidate,null);
 const b=plan({now:at('2026-12-24T10:00:00'),rows:[first],calendar:null});assert.equal(b.nextHistoricalCandidate,null);
});
test('tampered, duplicate, unexpected dates block planning',()=>{
 const corrupt={...first,payload:first.payload.replace('"verified":false','"verified":true')};
 assert.equal(plan({now:at('2026-12-24T10:00:00'),rows:[corrupt]}).nextHistoricalCandidate,null);
 assert.throws(()=>plan({now:at('2026-12-24T10:00:00'),rows:[first,first]}));
 const holiday=row('20261225','2026-12-28T03:00:00Z');
 assert.deepEqual(plan({now:at('2026-12-28T13:00:00'),rows:[first,holiday]}).unexpected,['20261225']);
});
test('D1 audit runs only a bound SELECT and makes no writes',async()=>{
 const sql=new DatabaseSync(':memory:');
 sql.exec("CREATE TABLE kr_mobile_candidate_v17(trade_date TEXT PRIMARY KEY,payload TEXT,received_at TEXT); CREATE TABLE portfolio(id INTEGER); INSERT INTO portfolio VALUES(1)");
 sql.prepare('INSERT INTO kr_mobile_candidate_v17 VALUES(?,?,?)').run(first.trade_date,first.payload,first.received_at);
 let calls=0;
 const db={prepare(query){calls++;assert.match(query,/^SELECT /);return {bind(...args){return {all:async()=>({success:true,results:sql.prepare(query).all(...args)})};}};}};
 const a=await readMobileGapPlan(db,{now:at('2026-12-24T10:00:00')});
 assert.equal(calls,1);assert.equal(a.nextHistoricalCandidate,'20261223');assert.equal(sql.prepare('SELECT count(*) n FROM portfolio').get().n,1);assert.equal(sql.prepare('SELECT count(*) n FROM kr_mobile_candidate_v17').get().n,1);
 await assert.rejects(readMobileGapPlan(db,{start:'20260230',now:at('2026-12-24T10:00:00')}));assert.equal(calls,1);
 await assert.rejects(readMobileGapPlan({prepare(){return {bind(){return {all:async()=>({success:false})};}};}},{now:at('2026-12-24T10:00:00')}));
 sql.close();
});
test('same-day plan opt-in and stored candidate validation uses receive timestamp',()=>{
 const now=at('2026-12-23T16:30:00');
 const a=plan({now,rows:[first],sameDayEnabled:true});assert.equal(a.nextSameDayCandidate,'20261223');assert.equal(a.sameDay[0].state,'READY_CANDIDATE');
 assert.equal(plan({now:at('2026-12-23T16:29:59'),rows:[first],sameDayEnabled:true}).nextSameDayCandidate,null);
 const r={trade_date:'20261223',received_at:now.toISOString(),payload:JSON.stringify(normalizeCandidate({schema:'v17-kiwoom-mobile-candidate-1',date:'20261223',bars:symbols.map(symbol=>({symbol,date:'20261223',open:100,high:110,low:90,close:105,volume:10}))},now,{sameDayEnabled:true}))};
 const b=plan({now,rows:[first,r],sameDayEnabled:true});assert.deepEqual(b.stored,['20261222','20261223']);assert.equal(b.nextSameDayCandidate,null);
 assert.deepEqual(plan({now:at('2026-12-24T10:00:00'),rows:[first,r]}).stored,['20261222','20261223']);
 const early={...r,received_at:at('2026-12-23T16:29:59').toISOString()};const c=plan({now,rows:[first,early],sameDayEnabled:true});assert.deepEqual(c.invalid,['20261223']);assert.equal(c.nextSameDayCandidate,null);
});
