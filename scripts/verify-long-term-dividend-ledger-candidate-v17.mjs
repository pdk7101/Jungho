import assert from 'node:assert/strict';
import {createDividendLedger} from '../long-term-dividend-ledger-candidate-v17.mjs';
const l=createDividendLedger({records:[{exDate:'20261201',payDate:'20261203',perShare:1}],withholdingRate:0.15});
assert.deepEqual(l.advance('20261201',10,1400),{paidKRW:0,receivableKRW:11900});
assert.deepEqual(l.advance('20261202',20,1400),{paidKRW:0,receivableKRW:11900});
assert.deepEqual(l.advance('20261203',30,1400),{paidKRW:11900,receivableKRW:0});
assert.deepEqual(l.advance('20261204',30,1400),{paidKRW:0,receivableKRW:0});
console.log('PASS dividend entitlement and payment ledger');
