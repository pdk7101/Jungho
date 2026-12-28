import assert from 'node:assert/strict';
import {settlePlan} from '../research/backtest-fill.mjs';
import {reconcileSpending} from '../research/backtest-spending.mjs';
import {replay} from '../research/backtest-ledger.mjs';
const plan={allocationKRW:100000,baseAllocation:40000,opportunityAllocation:60000,eventKey:'US:TEST:20260105:v1',signal:{id:'test',market:'US',symbol:'TEST',date:'2026-01-05',direction:'BUY',verified:true,mode:'synthetic'},execution:{market:'US',symbol:'TEST',date:'2026-01-06',nextSession:'2026-01-06',calendarVerified:true,verified:true,mode:'synthetic',rawPrice:20,fx:1300,fxVerified:true},feeBps:10,shareMode:'whole',quantityStep:1,mode:'synthetic'};
const input={plan,availableCash:60000,month:'2026-01'};
const a=settlePlan(input);assert.equal(a.status,'SIMULATED_BUY');assert.equal(a.fill.baseSpent,40000);assert.equal(a.fill.opportunitySpent,12052);assert.equal(a.remainingCash,7948);
assert.equal(replay({initialCash:60000,events:[a.event],sourceVerified:true}).cash,a.remainingCash);
const s=reconcileSpending({month:input.month,budget:100000,ratioBps:4000,fills:[a.fill]});assert.equal(s.status,'SPENDING_READY');assert.equal(s.baseRemaining,0);assert.equal(s.opportunityRemaining,47948);
assert.equal(settlePlan({...input,availableCash:0}).status,'NO_AFFORDABLE_BUY');
assert.equal(settlePlan({...input,month:'2026-02'}).reason,'INPUT');
assert.equal(settlePlan({...input,plan:{...plan,eventKey:undefined}}).reason,'POOL');
assert.equal(settlePlan({...input,plan:{...plan,baseAllocation:1}}).reason,'INPUT');
for(let cash=0;cash<=100000;cash+=137){const x=settlePlan({...input,availableCash:cash});if(x.fill){assert.equal(x.fill.total,x.fill.baseSpent+x.fill.opportunitySpent);assert.ok(x.fill.baseSpent<=plan.baseAllocation&&x.fill.opportunitySpent<=plan.opportunityAllocation);assert.equal(x.remainingCash,cash-x.fill.total);}else assert.equal(x.status,'NO_AFFORDABLE_BUY');assert.deepEqual(x.orders,[]);}
console.log('Simulated fill reconciliation checks passed');
