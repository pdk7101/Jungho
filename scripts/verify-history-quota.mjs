import assert from 'node:assert/strict';
import {quotaPreflight as run} from '../research/history-quota.mjs';
const now='2026-12-28T10:00:00Z',quota={verified:true,freeOnly:true,source:'synthetic',limit:100,used:90,reserved:6,costPerRequest:2,observedAt:now,resetAt:'2026-12-29T00:00:00Z'},plan={status:'REQUEST_PLAN_READY',requests:[1,2,3]};
const input={now,quota,plan};const a=run(input);assert.equal(a.capacity,2);assert.deepEqual(a.requests,[1,2]);assert.equal(a.executionAuthorized,false);assert.equal(a.providerCalls,0);
assert.equal(run({...input,quota:{...quota,used:100}}).reason,'QUOTA_EXHAUSTED');assert.equal(run({...input,quota:{...quota,freeOnly:false}}).status,'WAIT');assert.equal(run({...input,now:'2026-12-28T10:06:00Z'}).reason,'QUOTA_STALE');console.log('Quota preflight checks passed');
