import assert from 'node:assert/strict';
import {resolveReferenceFx} from '../long-term-fx-candidate-v17.mjs';
const observations=[{date:'20261218',rate:1400,verified:true},{date:'20261222',rate:1500,verified:true}];
const r=resolveReferenceFx({sessions:['20261218','20261221','20261222','20261224','20261230'],observations});
assert.equal(r[0].ok,false);assert.equal(r[1].rate,1400);assert.equal(r[2].rate,1400);assert.equal(r[3].rate,1500);assert.equal(r[4].ok,false);
assert.equal(r[1].pointInTimeVerified,false);
assert.throws(()=>resolveReferenceFx({sessions:[],observations:[observations[0],observations[0]]}));
console.log('PASS lagged reference FX and stale data gates');
