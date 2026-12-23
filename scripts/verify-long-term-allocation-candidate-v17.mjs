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

import {resolveResearchInstrument} from '../long-term-instrument-registry-candidate-v17.mjs';
import {assessRisk} from '../long-term-risk-candidate-v17.mjs';
import {researchDecision} from '../long-term-opportunity-candidate-v17.mjs';
// Synthetic instrument identifiers; no actual securities, data feeds or approvals.
for(const instrument of [
 {symbol:'000001',market:'KR',currency:'KRW',assetType:'EQUITY',registered:true},
 {symbol:'TEST01',market:'KR',currency:'KRW',assetType:'ETF',registered:true},
 {symbol:'NEWTEST',market:'US',currency:'USD',assetType:'EQUITY',registered:true}
]){
 const {symbol}=instrument;
 const profile=resolveResearchInstrument({symbol,instrument});
 assert.equal(profile.id,instrument.market+':'+symbol);
 const evidence=Object.fromEntries(profile.requiredEvidence.map(k=>[k,{verified:true,source:'synthetic',observedAt:1,validUntil:3,status:'clear'}]));
 assert.equal(assessRisk({symbol,instrument,evidence,asOf:2}).risk,'clear');
 assert.equal(assessRisk({symbol,instrument,evidence:{},asOf:2}).risk,'unknown');
 const bars=Array.from({length:21},(_,i)=>({date:'202601'+String(i+1).padStart(2,'0'),close:100}));
 const result=researchDecision({...b,symbol,instrument,riskInput:{evidence,asOf:2},bars,expected:bars.at(-1).date,thresholds:{minDrawdown:.03,maxDrawdown:.1,minRecovery:.005}});
 assert.equal(result.baseKRW,7000);
 assert.equal(result.researchOnly,true);
 assert.equal(researchDecision({...b,symbol,instrument,riskInput:{evidence:{},asOf:2}}).baseKRW,0);
 assert.equal(f({...b,symbol,instrument:{...instrument,registered:false}}).baseKRW,0);
 assert.equal(f({...b,symbol,instrument:{...instrument,currency:'EUR'}}).baseKRW,0);
}
assert.equal(f({...b,symbol:'CONY',instrument:{symbol:'CONY',market:'US',currency:'USD',assetType:'ETF',registered:true}}).baseKRW,0);
console.log('PASS explicit KR/US instrument registration, evidence and hold boundaries');
