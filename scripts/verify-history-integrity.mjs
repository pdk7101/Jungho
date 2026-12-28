import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyHistoryBytes as run} from '../research/history-integrity.mjs';
const bytes=Buffer.from(JSON.stringify([{symbol:'0167B0',trade_date:'20261224',open:100,high:110,low:90,close:105,volume:1000}]));
const sha256=createHash('sha256').update(bytes).digest('hex'),input={bytes,sha256,source:'synthetic'};
const a=run(input);assert.equal(a.hashVerified,true);assert.equal(a.backtestReady,false);assert.equal(a.adjustmentVerified,false);
assert.equal(run({...input,bytes:Buffer.concat([bytes,Buffer.from(' ')])}).reason,'HASH_MISMATCH');
const bad=Buffer.from('not json');assert.equal(run({...input,bytes:bad,sha256:createHash('sha256').update(bad).digest('hex')}).reason,'JSON');
console.log('History byte integrity checks passed');
