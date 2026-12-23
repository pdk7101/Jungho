import assert from 'node:assert/strict';
import {allocationCandidate as f} from '../long-term-allocation-candidate-v17.mjs';
const b={symbol:'SCHD',budgetKRW:10000,basePercent:70,verifiedClose:true,calendarConfirmed:true,risk:'clear'};
for(const symbol of ['SCHD','AGNC','JEPQ','SPYM']) for(const basePercent of [100,80,70,60,0]) for(const opportunity of [false,true]){
 const r=f({...b,symbol,basePercent,opportunity});
 assert.equal(r.baseKRW+r.extraKRW+r.unspentKRW,10000);
 assert.equal(r.baseKRW,basePercent*100);
 assert.equal(r.extraKRW,opportunity?10000-r.baseKRW:0);
 assert.equal(r.researchOnly,true);
}
for(const patch of [{verifiedClose:false},{calendarConfirmed:false},{risk:'unknown'},{risk:'high'},{symbol:'CONY'},{paused:true},{basePercent:101},{budgetKRW:-1},{symbol:'OTHER'}]){
 const r=f({...b,...patch,opportunity:true});assert.equal(r.baseKRW+r.extraKRW,0);assert.notEqual(r.direction,'매수');
}
console.log('PASS allocation candidate boundaries');
