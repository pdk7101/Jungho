import assert from 'node:assert/strict';
import {simulateBuy} from '../research/backtest-order-simulation.mjs';
import {replay} from '../research/backtest-ledger.mjs';
const signal={id:'test',market:'US',symbol:'TEST',date:'2026-01-05',direction:'BUY',verified:true,mode:'synthetic'};
const execution={market:'US',symbol:'TEST',date:'2026-01-06',nextSession:'2026-01-06',calendarVerified:true,verified:true,mode:'synthetic',rawPrice:20,fx:1300,fxVerified:true};
const input={allocationKRW:100000,availableCash:60000,signal,execution,feeBps:10,shareMode:'whole',quantityStep:1,mode:'synthetic'};
const run=p=>simulateBuy({...input,...p});
const out=run({});assert.equal(out.status,'SIMULATED_BUY');assert.equal(out.event.quantity,2);assert.equal(out.spent,52052);assert.deepEqual(out.orders,[]);
assert.equal(replay({initialCash:60000,events:[out.event],sourceVerified:true}).cash,7948);
assert.equal(run({availableCash:0}).status,'NO_AFFORDABLE_BUY');
assert.equal(run({allocationKRW:1000}).status,'NO_AFFORDABLE_BUY');
for(const direction of ['STOP','WAIT'])assert.equal(run({signal:{...signal,direction}}).status,'INSUFFICIENT_EVIDENCE');
for(const patch of [{fxVerified:false},{date:signal.date},{nextSession:'2026-01-07'},{calendarVerified:false},{symbol:'OTHER'},{mode:'historical'}])assert.equal(run({execution:{...execution,...patch}}).status,'INSUFFICIENT_EVIDENCE');
assert.equal(run({feeBps:-1}).status,'INSUFFICIENT_EVIDENCE');
for(let budget=0;budget<=100000;budget+=137){const x=run({allocationKRW:budget,availableCash:budget,shareMode:'fractional',quantityStep:.001});assert.ok(['SIMULATED_BUY','NO_AFFORDABLE_BUY'].includes(x.status));assert.ok(x.spent<=budget);if(x.event){const ledger=replay({initialCash:budget,events:[x.event],sourceVerified:true});assert.equal(ledger.cash,budget-x.spent);}}
console.log('Simulated buy checks passed');
