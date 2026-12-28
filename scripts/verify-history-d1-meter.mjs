import assert from 'node:assert/strict';
import {quotaWindow,meterD1} from '../research/history-d1-meter.mjs';
const a=quotaWindow(Date.parse('2026-12-29T08:59:59+09:00')),b=quotaWindow(Date.parse('2026-12-29T09:00:00+09:00'));
assert.equal(a.windowId,'2026-12-28');assert.equal(b.windowId,'2026-12-29');assert.equal(a.resetAt,b.startAt);
assert.equal(quotaWindow(NaN),null);
const row=(reads,writes)=>({success:true,meta:{rows_read:reads,rows_written:writes}});
assert.deepEqual(meterD1([row(4,0),row(1,2)]),{status:'METERED',reads:5,writes:2,accountWide:false});
for(const x of [[],[row(undefined,0)],[row(-1,0)],[{success:false}],[row(Number.MAX_SAFE_INTEGER,0),row(1,0)]])assert.equal(meterD1(x).status,'UNKNOWN');
console.log('D1 meter and UTC window tests passed');
