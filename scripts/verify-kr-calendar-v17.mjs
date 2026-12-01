import assert from 'node:assert/strict';
import {resolveKRCalendar as resolve} from '../kr-calendar-v17.mjs';
const c={verified:true,source:'synthetic test only',sessions:{20261224:{open:540,ready:990},20261225:null,20261226:null,20261227:null,20261228:{open:540,ready:990}}};
assert.equal(resolve(new Date('2026-12-27T22:00:00Z'),c).expected,'20261224');
assert.equal(resolve(new Date('2026-12-28T06:45:00Z'),c).confirmed,false);
assert.equal(resolve(new Date('2026-12-28T07:30:00Z'),c).expected,'20261228');
assert.equal(resolve(new Date('2026-12-29T00:00:00Z'),c).confirmed,false);
assert.equal(resolve(new Date(),null).confirmed,false);
console.log('PASS bounded KR calendar');

import {confirmKRCloseDate as check} from '../kr-calendar-v17.mjs';
const verified=resolve(new Date('2026-12-28T07:30:00Z'),c),q={date:'20261228',symbol:'329200',close:4000};
assert.equal(check(verified,q,'329200'),true);
assert.equal(check(verified,{...q,date:'20261224'},'329200'),false);
assert.equal(check(verified,q,'000000'),false);
assert.equal(check(verified,{...q,close:0},'329200'),false);
assert.equal(check(verified,null,'329200'),false);
assert.equal(check(resolve(new Date(),null),q,'329200'),false);
console.log('PASS KR close date matching');

import {resolveKRNextSession as next} from '../kr-calendar-v17.mjs';
const before=new Date('2026-12-27T22:00:00Z');
assert.equal(next(before,c).nextSession,'20261228');
assert.equal(next(before,c).expected,'20261224');
assert.equal(next(new Date('2026-12-28T01:00:00Z'),c).confirmed,false);
assert.equal(next(new Date('2026-12-28T08:00:00Z'),c).confirmed,false);
assert.equal(next(before,null).confirmed,false);
const special={verified:true,source:'synthetic special session',sessions:{20261118:{open:540,ready:990},20261119:{open:600,ready:1050},20261120:{open:540,ready:990}}};
assert.equal(next(new Date('2026-11-19T00:30:00Z'),special).nextSession,'20261119');
assert.equal(next(new Date('2026-11-19T07:45:00Z'),special).confirmed,false);
assert.equal(next(new Date('2026-11-19T08:30:00Z'),special).nextSession,'20261120');
console.log('PASS next session explicit coverage and special hours');

import {krHistorySessions} from '../kr-calendar-v17.mjs';
const full={verified:true,source:'synthetic only',sessions:{}};
for(let i=0;i<90;i++){const d=new Date(Date.UTC(2026,8,1+i));full.sessions[d.toISOString().slice(0,10).replaceAll('-','')]=[0,6].includes(d.getUTCDay())?null:{open:540,ready:990};}
const at=new Date('2026-11-27T08:00:00Z');
full.sessions['20261130']={open:540,ready:990};
const h=krHistorySessions(at,full);assert.equal(h.sessions.length,40);assert.equal(h.sessions.at(-1),'20261127');assert.equal(h.nextSession,'20261130');
delete full.sessions['20261120'];assert.equal(krHistorySessions(at,full).confirmed,false);
assert.equal(krHistorySessions(at,null).confirmed,false);

import {KR_REVIEWED_SCHEDULE_2026 as reviewed} from '../kr-calendar-v17.mjs';
assert.equal(reviewed.sessions['20261005'],null);assert.equal(reviewed.sessions['20261009'],null);
assert.deepEqual(reviewed.sessions['20261119'],{open:600,ready:1050});
assert.equal(resolve(new Date('2026-11-19T07:45:00Z'),reviewed).confirmed,false);
assert.equal(resolve(new Date('2026-11-19T08:30:00Z'),reviewed).expected,'20261119');
assert.equal(next(new Date('2026-12-01T12:00:00Z'),reviewed).nextSession,'20261202');
assert.equal(resolve(new Date('2026-12-01T23:30:00Z'),reviewed).expected,'20261201');
assert.equal(krHistorySessions(new Date('2026-12-01T23:30:00Z'),reviewed).sessions.length,40);
assert.equal(krHistorySessions(new Date('2026-12-01T23:30:00Z'),reviewed).sessions.includes('20261009'),false);
assert.equal(resolve(new Date('2027-01-04T00:00:00Z'),reviewed).confirmed,false);
assert.equal(next(new Date('2026-12-30T12:00:00Z'),reviewed).confirmed,false);
console.log('PASS bounded published KRX schedule, holidays, special hours and no extrapolation');
