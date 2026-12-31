import assert from 'node:assert/strict';
import {compareReplays,candidateRatios} from '../research/backtest-compare.mjs';
const date='2027-01-04';
const scenarios=candidateRatios.map(baseBps=>({baseBps,mode:'synthetic',conditionsId:'transfer',conditionsVerified:true,events:[{id:'deposit',type:'contribution',date,verified:true,startOfDayVerified:true,amount:100000}],valuations:[{date,verified:true,preFlowQuotes:[],closeQuotes:[]}]}));
const result=compareReplays({initialCash:0,scenarios,mode:'synthetic',sourceVerified:true});
assert.equal(result.status,'COMPARISON_READY');assert.equal(result.results.length,5);assert.ok(result.results.every(r=>r.endingValue===100000));assert.equal(result.policyApproved,false);assert.deepEqual(result.orders,[]);
console.log('PASS transferred comparison dependency graph and synthetic boundary');
