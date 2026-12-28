import assert from 'node:assert/strict';
import {requestPlan} from '../research/history-request-plan.mjs';
const registry=[{symbol:'000001',venue:'KRX-ETF',verified:true},{symbol:'000002',venue:'KRX-ETF',verified:true},{symbol:'000003',venue:'KOSPI',verified:true}];
const plan={status:'PLAN_READY',tasks:registry.map(x=>({market:'KR',symbol:x.symbol,date:'20261224'}))};
const input={plan,registry,maxRequests:2};const a=requestPlan(input);assert.equal(a.totalRequests,2);assert.equal(a.requests.find(x=>x.venue==='KRX-ETF').symbols.length,2);assert.equal(a.providerCalls,0);assert.equal(a.executionAuthorized,false);assert.equal(requestPlan({...input,maxRequests:0}).requests.length,0);assert.equal(requestPlan({...input,registry:[]}).status,'WAIT');assert.equal(requestPlan({...input,registry:[...registry,registry[0]]}).status,'WAIT');console.log('Request planning checks passed');
