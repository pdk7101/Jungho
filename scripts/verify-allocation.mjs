import assert from 'node:assert/strict';
import {allocate} from '../research/allocation.mjs';
const row={market:'KR',symbol:'329200',weightBps:5000,signal:'BUY',eligible:true,confirmed:true,date:'20261224',expectedDate:'20261224',close:4000,sessions:5};
const us={...row,market:'US',symbol:'SCHD',close:25,fx:1350,fxVerified:true};
const input={budget:1000000,ratioBps:8000,baseSpent:200000,opportunitySpent:0,month:'2026-12',spendingMonth:'2026-12',revision:1,expectedRevision:1,rows:[row,us]};
const run=patch=>allocate({...input,...patch});
assert.equal(run({}).rows[0].base,60000);
assert.equal(run({budget:1500000}).rows[0].base,100000);
assert.equal(run({budget:500000}).rows[0].base,20000);
assert.equal(run({budget:100000}).reason,'POOL_OVERSPENT');
assert.equal(run({budget:0,baseSpent:0}).rows[0].base,0);
assert.equal(run({budget:undefined}).status,'WAIT');
assert.equal(run({revision:2}).status,'WAIT');
assert.equal(run({spendingMonth:'2026-11'}).status,'WAIT');
assert.equal(run({rows:[row,row]}).reason,'DUPLICATE_SYMBOL');
assert.equal(run({rows:[{...row,weightBps:6000},us]}).reason,'WEIGHT_OVERFLOW');
for(const patch of [{signal:'STOP'},{signal:'WAIT'},{confirmed:false},{date:'20261223'},{sessions:0},{close:NaN},{eligible:false}]){
 assert.equal(run({rows:[{...row,...patch}]}).rows[0].base,0);
}
assert.equal(run({rows:[{...us,fxVerified:false}]}).rows[0].base,0);
assert.equal(run({rows:[{...us,fx:undefined}]}).rows[0].base,0);
assert.equal(run({ratioBps:0,baseSpent:0}).rows[0].base,0);
assert.equal(run({ratioBps:10000}).pools.opportunityCap,0);
assert.equal(run({opportunitySpent:200001}).status,'WAIT');
assert.equal(run({baseSpent:undefined}).status,'WAIT');
const before=JSON.stringify(input);const out=allocate(input);
assert.equal(JSON.stringify(input),before);
assert.deepEqual(out.orders,[]);
assert.equal(out.researchOnly,true);
assert.ok(out.rows.every(r=>r.opportunity===0));
for(let budget=0;budget<1000;budget+=7){
 const a=run({budget,baseSpent:0});
 assert.equal(a.pools.baseCap+a.pools.opportunityCap,budget);
 assert.ok(a.rows.reduce((s,r)=>s+r.base,0)<=a.pools.baseRemaining);
}
console.log('Allocation regression checks passed');
