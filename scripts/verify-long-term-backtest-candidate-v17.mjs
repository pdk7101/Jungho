import assert from 'node:assert/strict';
import {backtest,compareStrategies} from '../long-term-backtest-candidate-v17.mjs';
const bars=[{date:'20261201',open:100,close:100,distribution:0,eligible:true,opportunity:false},{date:'20261202',open:100,close:100,distribution:0,eligible:true,opportunity:true},{date:'20261203',open:100,close:100,distribution:1,eligible:false,opportunity:false}];
const input={bars,contributionKRW:10000};
for(const r of compareStrategies(input)){
 assert.equal(r.history[0].shares,0);
 assert.equal(r.history[1].shares,r.basePercent);
 assert.equal(r.cash,0);
 assert.ok(Math.abs(r.finalValue-(r.invested+r.dividends))<1e-8);
 assert.ok(Math.abs(r.maxDrawdown)<1e-12);
}
const blocked=backtest({...input,basePercent:70,bars:bars.map(b=>({...b,eligible:false}))});
assert.equal(blocked.cash,30000);assert.equal(blocked.shares,0);
assert.throws(()=>backtest({...input,basePercent:70,bars:[bars[0],bars[0]]}));
console.log('PASS backtest timing and cash conservation');
