import assert from 'node:assert/strict';
import {buildAllocationPlans} from '../research/backtest-allocation-plans.mjs';
const row={market:'KR',symbol:'TEST',weightBps:10000,signal:'BUY',eligible:true,confirmed:true,date:'20260105',expectedDate:'20260105',close:10000,sessions:1};
const allocationInput={budget:100000,ratioBps:10000,baseSpent:0,opportunitySpent:0,month:'2026-01',spendingMonth:'2026-01',revision:1,expectedRevision:1,rows:[row]};
const x={mode:'synthetic',signal:{market:'KR',symbol:'TEST',date:'2026-01-05',direction:'BUY',verified:true},execution:{market:'KR',symbol:'TEST'}};
const input={allocationInput,executionInputs:[x],mode:'synthetic'};
for(const baseBps of [10000,9000,8000,7000,6000]){const out=buildAllocationPlans({...input,baseBps});assert.equal(out.status,'PLANS_READY');assert.equal(out.plans[0].allocationKRW,baseBps*10);assert.deepEqual(out.orders,[]);}
assert.equal(buildAllocationPlans({...input,baseBps:8000,executionInputs:[]}).reason,'EXECUTION_MATCH');
assert.equal(buildAllocationPlans({...input,baseBps:8000,executionInputs:[{...x,signal:{...x.signal,date:'2026-01-06'}}]}).reason,'SIGNAL_MATCH');
assert.equal(buildAllocationPlans({...input,baseBps:8000,allocationInput:{...allocationInput,rows:[{...row,signal:'STOP'}]}}).plans.length,0);
console.log('Allocation plan checks passed');
