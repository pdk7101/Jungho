import assert from 'node:assert/strict';
import {importRawHistory as run} from '../research/history-raw-import.mjs';
const row={symbol:'0167B0',trade_date:'20261224',open:100,high:110,low:90,close:105,volume:1000};
const input={rows:[row],source:'synthetic',sha256:'a'.repeat(64)};
const a=run(input);assert.equal(a.status,'RAW_INVENTORY_READY');assert.equal(a.backtestReady,false);assert.equal(a.hashVerified,false);assert.equal(a.adjustmentVerified,false);
for(const patch of [{trade_date:'20260230'},{high:90},{volume:-1},{close:'105'}])assert.equal(run({...input,rows:[{...row,...patch}]}).status,'WAIT');
assert.equal(run({...input,rows:[row,row]}).reason,'DUPLICATE');console.log('Raw history import checks passed');
