import assert from 'node:assert/strict';
import {buildKRBacktestPeriod,simulateKRResearchPeriod} from '../research/backtest-kr-evidence-period.mjs';
import {buildUSBacktestPeriod,simulateUSResearchPeriod} from '../research/backtest-us-evidence-period.mjs';
for(const fn of [buildKRBacktestPeriod,simulateKRResearchPeriod,buildUSBacktestPeriod,simulateUSResearchPeriod]){
 const result=fn({mode:'historical'});
 assert.equal(result.status,'WAIT');assert.equal(result.executionAuthorized,false);assert.deepEqual(result.orders,[]);
}
console.log('PASS period builder imports and unverified historical input boundary');
