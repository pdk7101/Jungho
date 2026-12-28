import assert from 'node:assert/strict';
import {integratedAllocation as run} from '../research/allocation-integrated.mjs';
const policy={approved:true,version:'synthetic',profile:'index',eventBps:2500,minPullbackBps:300,maxPullbackBps:1000};
const evidence={profile:'index',riskVerified:true,adjustedHistoryVerified:true,recoveryConfirmed:true,pullbackBps:500};
const kr={market:'KR',symbol:'329200',weightBps:5000,signal:'BUY',eligible:true,confirmed:true,date:'20261228',expectedDate:'20261228',close:4000,sessions:5,opportunityPolicy:policy,opportunityEvidence:evidence};
const us={...kr,market:'US',symbol:'TEST',date:'20261224',expectedDate:'20261224',close:25,fx:1350,fxVerified:true};
const input={budget:1000000,ratioBps:8000,baseSpent:200000,opportunitySpent:0,month:'2026-12',spendingMonth:'2026-12',revision:1,expectedRevision:1,rows:[kr,us],reconciliation:{confirmed:true,pending:0,usedEventKeys:[]}};
const out=run(input);assert.deepEqual(out.totals,{base:120000,opportunity:50000,combined:170000});
assert.deepEqual(out.orders,[]);
for(const signal of ['STOP','WAIT']){const a=run({...input,rows:[{...kr,signal},us]});assert.equal(a.rows[0].base,0);assert.equal(a.rows[0].opportunity,0);}
assert.equal(run({...input,rows:[kr,kr]}).status,'WAIT');
assert.equal(run({...input,budget:100000}).status,'WAIT');
assert.equal(run({...input,reconciliation:undefined}).totals.opportunity,0);
assert.equal(run({...input,rows:[kr,{...us,fxVerified:false}]}).rows[1].opportunity,0);
assert.equal(run({...input,reconciliation:{...input.reconciliation,usedEventKeys:[out.rows[0].eventKey]}}).rows[0].opportunity,0);
const before=JSON.stringify(input);run(input);assert.equal(JSON.stringify(input),before);
for(let budget=0;budget<=1500000;budget+=7919){for(const ratioBps of [0,6000,7000,8000,9000,10000]){const a=run({...input,budget,ratioBps,baseSpent:0});assert.equal(a.status,'READY');assert.ok(a.totals.combined<=budget);assert.ok(a.totals.base<=a.pools.baseRemaining);assert.ok(a.totals.opportunity<=a.pools.opportunityRemaining);}}
console.log('Integrated allocation checks passed');
