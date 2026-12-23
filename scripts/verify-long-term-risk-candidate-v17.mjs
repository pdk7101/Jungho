import assert from 'node:assert/strict';
import {assessRisk,requiredEvidence} from '../long-term-risk-candidate-v17.mjs';
import {allocationCandidate} from '../long-term-allocation-candidate-v17.mjs';
const asOf=100;
for(const [symbol,keys] of Object.entries(requiredEvidence)){
 const evidence=Object.fromEntries(keys.map(k=>[k,{verified:true,source:'synthetic test',observedAt:90,validUntil:110,status:'clear'}]));
 const base={symbol,evidence,asOf};
 assert.equal(assessRisk(base).risk,'clear');
 for(const key of keys){
  for(const patch of [{verified:false},{validUntil:99},{observedAt:101},{source:''},{status:'unknown'},{status:'high'}]){
   const risk=assessRisk({...base,evidence:{...evidence,[key]:{...evidence[key],...patch}}}).risk;
   assert.equal(risk,patch.status==='high'?'high':'unknown');
   assert.equal(allocationCandidate({symbol,budgetKRW:10000,basePercent:70,verifiedClose:true,calendarConfirmed:true,risk,opportunity:true}).baseKRW,0);
  }
 }
}
assert.equal(assessRisk({symbol:'CONY'}).risk,'high');
assert.equal(assessRisk({symbol:'OTHER',asOf}).risk,'unknown');
console.log('PASS risk evidence gate');
