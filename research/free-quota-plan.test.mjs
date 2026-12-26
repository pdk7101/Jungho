import test from 'node:test';
import assert from 'node:assert/strict';
import {planQuota} from './free-quota-plan.mjs';
const base={limit:200,used:40,reserved:10,inflight:10,safety:20,unitCost:4,userCap:50,eligible:100,rightsConfirmed:true};
test('bounded plan',()=>assert.deepEqual(planQuota(base),{allowed:true,reason:'plan-only',available:120,count:30,planned:120}));
for(const [name,patch,count] of [['user cap',{userCap:5},5],['eligible cap',{eligible:3},3],['exhausted',{used:200},0],['one request short',{used:157},0],['zero eligible',{eligible:0},0],['zero cap',{userCap:0},0]]) test(name,()=>assert.equal(planQuota({...base,...patch}).count,count));
for(const [name,patch] of [['unknown',{limit:undefined}],['negative',{used:-1}],['fraction',{unitCost:1.5}],['zero cost',{unitCost:0}],['unsafe',{limit:Number.MAX_SAFE_INTEGER+1}],['NaN',{safety:NaN}],['rights',{rightsConfirmed:false}],['string',{limit:'200'}]]) test(name,()=>assert.equal(planQuota({...base,...patch}).allowed,false));
test('missing input',()=>assert.equal(planQuota().allowed,false));
test('safe large deductions',()=>assert.equal(planQuota({...base,used:Number.MAX_SAFE_INTEGER,reserved:Number.MAX_SAFE_INTEGER}).available,0));

for (const input of [null,undefined,0,'invalid',[],true]) test('invalid quota input '+String(input),()=>assert.deepEqual(planQuota(input),{allowed:false,reason:'invalid-or-unknown-budget',available:0,count:0,planned:0}));
