import assert from 'node:assert/strict';
import {krBackfillPage} from '../kr-history-backfill-v17.mjs';
const expected='20261127',counts=Object.fromEntries(['329200','0167B0','469070','0131V0','455030','278530'].map(s=>[s,40]));
assert.equal(krBackfillPage({counts,expected}),null);
for(let i=0;i<4;i++)assert.equal(krBackfillPage({counts:{...counts,'329200':39},expected,completedPages:[1,2,3,4].slice(0,i)}),i+1);
assert.equal(krBackfillPage({counts:{},expected,completedPages:[1,2,3,4]}),null);
assert.equal(krBackfillPage({counts:{},expected:'unknown'}),null);
console.log('PASS bounded backfill planner');

for(let i=0;i<4;i++)assert.equal(krBackfillPage({counts:{},expected,attemptedPages:[1,2,3,4].slice(0,i)}),i+1);
assert.equal(krBackfillPage({counts:{},expected,attemptedPages:[1,2,3,4],completedPages:[1,3]}),2);
assert.equal(krBackfillPage({counts,expected,attemptedPages:[1]}),null);
assert.equal(krBackfillPage({counts:{},expected,attemptedPages:null}),null);
console.log('PASS unattempted page priority, retry and stop boundary');
