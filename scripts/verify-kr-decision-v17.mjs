import assert from 'node:assert/strict';
import {krExpected,krDecision} from '../kr-decision-v17.mjs';
assert.equal(krExpected(new Date('2026-11-29T05:00:00Z')),'20261127');
assert.equal(krExpected(new Date('2026-11-30T01:00:00Z')),null);
assert.equal(krExpected(new Date('2026-11-30T07:00:00Z')),'20261130');
const base={account:'kiwoom-isa',symbol:'469070',quote:{symbol:'469070',date:'20261127',close:9500},basis:{qty:1,avgKRW:9400},expected:'20261127',confirmed:true,calendarConfirmed:true};
assert.equal(krDecision({...base,calendarConfirmed:false}).label,'보류');
assert.equal(krDecision(base).label,'보류');
assert.equal(krDecision({...base,quote:{...base.quote,close:9501}}).label,'보류');
assert.equal(krDecision({...base,expected:'20261130'}).label,'보류');
assert.equal(krDecision({...base,confirmed:false}).label,'보류');
assert.equal(krDecision({...base,basis:null}).label,'보류');
assert.equal(krDecision({...base,account:'toss-kr'}).label,'매도 검토');
assert.equal(krDecision({...base,account:'toss-kr',basis:{qty:1,avgKRW:9600}}).label,'보류');
for(const symbol of ['0167B0','278530','329200','455030','0131V0','469070']){
 const x={...base,symbol,quote:{...base.quote,symbol}};
 assert.equal(krDecision(x).label,'보류');
 assert.equal(krDecision({...x,substitute:true,trTarget:9500}).label,'보류');
}
console.log('PASS Korean decision boundaries');
