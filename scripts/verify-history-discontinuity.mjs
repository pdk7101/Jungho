import assert from 'node:assert/strict';
import {inspectDiscontinuity as run} from '../research/history-discontinuity.mjs';
const previous={symbol:'0167B0',date:'20261223',close:100,verified:true},current={symbol:previous.symbol,date:'20261224',close:105,change:5,rate:5,verified:true},input={previous,current,adjacentVerified:true,rateTolerance:0.01};
assert.equal(run(input).status,'NO_DISCREPANCY');assert.equal(run({...input,current:{...current,close:50,change:0,rate:0}}).status,'REVIEW_REQUIRED');assert.equal(run({...input,current:{...current,rate:20}}).reason,'SOURCE_INCONSISTENT');assert.equal(run({...input,adjacentVerified:false}).status,'WAIT');assert.equal(run(input).adjustmentVerified,false);console.log('Discontinuity checks passed');
