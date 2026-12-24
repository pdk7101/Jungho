import test from 'node:test';
import assert from 'node:assert/strict';
import {verifySession} from './ieum-trading-calendar-v17.mjs';
// Synthetic fixtures only; not an official exchange calendar.
const day='2026-12-24';
const now=new Date('2026-12-24T09:00:00Z');
const calendar={exchange:'KRX',source:'synthetic test fixture',from:'2026-12-01',through:'2026-12-31',updatedAt:'2026-12-01T00:00:00Z',expiresAt:'2027-01-01T00:00:00Z',sessions:{[day]:{openUtc:'2026-12-24T00:00:00Z',closeUtc:'2026-12-24T06:30:00Z'},'2026-12-25':null}};
test('session ended',()=>assert.equal(verifySession(calendar,'KRX',day,now).regularSessionConfirmed,true));
test('one second before close',()=>assert.equal(verifySession(calendar,'KRX',day,new Date('2026-12-24T06:29:59Z')).regularSessionConfirmed,false));
test('exact close',()=>assert.equal(verifySession(calendar,'KRX',day,new Date('2026-12-24T06:30:00Z')).regularSessionConfirmed,true));
test('holiday',()=>assert.equal(verifySession(calendar,'KRX','2026-12-25',now).reason,'market_closed'));
test('unknown date',()=>assert.equal(verifySession(calendar,'KRX','2026-12-23',now).reason,'session_unknown'));
test('expired calendar',()=>assert.equal(verifySession({...calendar,expiresAt:now.toISOString().replace('.000','')},'KRX',day,now).reason,'calendar_stale'));
test('wrong exchange',()=>assert.equal(verifySession(calendar,'NYSE',day,now).calendarConfirmed,false));
test('invalid date',()=>assert.equal(verifySession(calendar,'KRX','2026-02-30',now).reason,'invalid_input'));
test('reversed session',()=>assert.equal(verifySession({...calendar,sessions:{[day]:{openUtc:'2026-12-24T07:00:00Z',closeUtc:'2026-12-24T06:30:00Z'}}},'KRX',day,now).reason,'invalid_session'));
test('missing calendar',()=>assert.equal(verifySession(null,'KRX',day,now).calendarConfirmed,false));
