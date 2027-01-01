import assert from 'node:assert/strict';
import {inspectLocalBacktestInput as inspect} from '../research/backtest-local-input.mjs';
const encode=x=>new TextEncoder().encode(JSON.stringify(x));
const r=inspect(encode({schema:'ieum-history-inventory-v1',universe:[{market:'KR',symbol:'000001'}],histories:[]}));
assert.equal(r.status,'WAIT');assert.equal(r.results[0].reason,'MISSING_HISTORY');assert.equal(r.executionAuthorized,false);assert.deepEqual(r.orders,[]);
assert.equal(inspect(encode({schema:'unknown'})).reason,'SCHEMA');
assert.equal(inspect(new Uint8Array([255])).reason,'INVALID_JSON');
assert.equal(inspect(new Uint8Array(16*1024*1024+1)).reason,'FILE_SIZE');
console.log('PASS local input inventory boundary');
