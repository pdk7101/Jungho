import assert from 'node:assert/strict';
import {validateHistory} from '../research/backtest-history.mjs';
import {prepareKRBacktestFrame} from '../research/backtest-kr-evidence-frame.mjs';
import {prepareUSBacktestFrame} from '../research/backtest-us-evidence-frame.mjs';
import {fullBacktest} from '../research/backtest-full.mjs';
assert.equal(validateHistory({}).status,'INSUFFICIENT_EVIDENCE');
for(const prepare of [prepareKRBacktestFrame,prepareUSBacktestFrame]){
 const r=prepare({mode:'historical'});assert.equal(r.status,'WAIT');assert.deepEqual(r.orders,[]);assert.equal(r.executionAuthorized,false);
}
assert.equal(fullBacktest({mode:'historical',sourceVerified:false}).status,'INSUFFICIENT_EVIDENCE');
console.log('PASS historical evidence dependency graph and unverified input boundary');
