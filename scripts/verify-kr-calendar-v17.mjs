import assert from 'node:assert/strict';
import {resolveKRCalendar as resolve} from '../kr-calendar-v17.mjs';
const c={verified:true,source:'synthetic test only',sessions:{20261224:{open:540,ready:990},20261225:null,20261226:null,20261227:null,20261228:{open:540,ready:990}}};
assert.equal(resolve(new Date('2026-12-27T22:00:00Z'),c).expected,'20261224');
assert.equal(resolve(new Date('2026-12-28T06:45:00Z'),c).confirmed,false);
assert.equal(resolve(new Date('2026-12-28T07:30:00Z'),c).expected,'20261228');
assert.equal(resolve(new Date('2026-12-29T00:00:00Z'),c).confirmed,false);
assert.equal(resolve(new Date(),null).confirmed,false);
console.log('PASS bounded KR calendar');
