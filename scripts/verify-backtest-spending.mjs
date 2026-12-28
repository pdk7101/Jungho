import assert from 'node:assert/strict';
import {reconcileSpending as run} from '../research/backtest-spending.mjs';
const fills=[{id:'a',month:'2026-12',verified:true,baseSpent:300000,opportunitySpent:50000,total:350000,eventKey:'KR:TEST:20261201:v1'},{id:'b',month:'2026-11',verified:true,baseSpent:100000,opportunitySpent:0,total:100000}];
const input={month:'2026-12',budget:1000000,ratioBps:8000,fills};
const a=run(input);assert.equal(a.status,'SPENDING_READY');assert.equal(a.baseRemaining,500000);assert.equal(a.opportunityRemaining,150000);
const b=run({...input,budget:500000});assert.equal(b.baseRemaining,100000);assert.equal(b.opportunityRemaining,50000);assert.equal(b.baseSpent,300000);
assert.equal(run({...input,budget:300000}).status,'WAIT');
assert.equal(run({...input,budget:0}).status,'WAIT');
assert.equal(run({...input,month:'2027-01'}).baseSpent,0);
assert.equal(run({...input,fills:[...fills,{...fills[0],id:'c'}]}).reason,'DUPLICATE_OPPORTUNITY');
assert.equal(run({...input,fills:[...fills,fills[0]]}).reason,'FILL');
assert.equal(run({...input,fills:[{...fills[0],total:1}]}).reason,'FILL');
assert.equal(run({...input,fills:[{...fills[0],verified:false}]}).reason,'FILL');
for(let budget=0;budget<=2000000;budget+=7919){const x=run({...input,budget});assert.equal(x.baseSpent,300000);assert.equal(x.opportunitySpent,50000);assert.ok(x.baseRemaining>=0&&x.opportunityRemaining>=0);assert.deepEqual(x.orders,[]);}
console.log('Monthly spending reconciliation checks passed');
