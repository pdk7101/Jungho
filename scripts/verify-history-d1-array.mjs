import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {importD1Array as run} from '../research/history-d1-array.mjs';
const check=x=>{const bytes=Buffer.from(JSON.stringify(x));return run({bytes,sha256:createHash('sha256').update(bytes).digest('hex'),source:'synthetic'});};
const row=['0167B0','20261224',100,110,90,105,1000],a=check([row]);assert.equal(a.hashVerified,true);assert.equal(a.rows[0].close,105);assert.equal(a.backtestReady,false);assert.equal(check([row,row]).reason,'DUPLICATE');assert.equal(check([row.slice(1)]).reason,'TUPLE_SCHEMA');console.log('D1 tuple checks passed');
