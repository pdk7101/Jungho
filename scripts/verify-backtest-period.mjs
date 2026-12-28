import assert from 'node:assert/strict';
import {runPeriod} from '../research/backtest-period.mjs';
const frame=(date,signalDate,budget,deposit,id)=>({date,events:deposit?[{id:'d'+id,date,type:'contribution',amount:deposit,verified:true,startOfDayVerified:true}]:[],allocationInput:{budget,month:date.slice(0,7),revision:1,expectedRevision:1,rows:[{market:'KR',symbol:'TEST',weightBps:10000,signal:'BUY',eligible:true,confirmed:true,date:signalDate.replaceAll('-',''),expectedDate:signalDate.replaceAll('-',''),close:10000,sessions:1}]},executionInputs:[{mode:'synthetic',feeBps:0,shareMode:'whole',quantityStep:1,signal:{id,market:'KR',symbol:'TEST',date:signalDate,direction:'BUY',verified:true,mode:'synthetic'},execution:{market:'KR',symbol:'TEST',date,nextSession:date,calendarVerified:true,verified:true,mode:'synthetic',rawPrice:10000}}]});
const frames=[frame('2026-01-06','2026-01-05',100000,100000,'a'),frame('2026-02-03','2026-02-02',50000,50000,'b')];
const input={initialCash:0,frames,baseBps:8000,mode:'synthetic',sourceVerified:true};
const out=runPeriod(input);assert.equal(out.status,'PERIOD_READY');assert.equal(out.cash,30000);assert.equal(out.fills.length,2);assert.equal(out.cycles[0].spending.baseSpent,80000);assert.equal(out.cycles[1].spending.baseSpent,40000);assert.deepEqual(out.orders,[]);
assert.equal(runPeriod({...input,frames:[...frames].reverse()}).reason,'FRAME');
assert.equal(runPeriod({...input,sourceVerified:false}).reason,'INPUT');
assert.equal(runPeriod({...input,frames:[{...frames[0],executionInputs:[{...frames[0].executionInputs[0],signal:{...frames[0].executionInputs[0].signal,date:'2026-01-07'}}]}]}).reason,'CHRONOLOGY');
for(const baseBps of [10000,9000,8000,7000,6000]){const x=runPeriod({...input,baseBps});assert.equal(x.status,'PERIOD_READY');assert.ok(x.cash>=0);assert.equal(x.cash+x.fills.reduce((s,f)=>s+f.total,0),150000);}
console.log('Chronological allocation replay checks passed');
