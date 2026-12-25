import assert from 'node:assert/strict';
import {historyReadiness} from '../research/history-readiness.mjs';
// Synthetic weekdays only, not an official exchange calendar.
const sessions=[];for(let d=new Date('2025-01-01T00:00:00Z');sessions.length<252;d.setUTCDate(d.getUTCDate()+1)){if(d.getUTCDay()%6)sessions.push(d.toISOString().slice(0,10).replaceAll('-',''));}
const base={market:'US',dates:sessions,verifiedSessions:sessions,expected:sessions.at(-1)};
const check=(patch,status,reason)=>{const r=historyReadiness({...base,...patch});assert.equal(r.status,status);assert.equal(r.reason,reason);assert.deepEqual(r.orders,[]);return r;};
check({},'INVENTORY_READY','DATES_ONLY');
check({market:'KR'},'INVENTORY_READY','DATES_ONLY');
assert.equal(check({dates:sessions.slice(-40)},'WAIT','MISSING_SESSIONS').missing.length,212);
assert.equal(check({dates:sessions.slice(-60)},'WAIT','MISSING_SESSIONS').missing.length,192);
assert.equal(check({dates:[]},'WAIT','MISSING_SESSIONS').missing.length,252);
check({dates:[...sessions,sessions[0]]},'WAIT','DATES');
check({dates:[...sessions,'20990101']},'WAIT','DATES');
check({dates:['20250230']},'WAIT','DATES');
check({verifiedSessions:sessions.slice(1)},'WAIT','CALENDAR');
check({verifiedSessions:[...sessions].reverse()},'WAIT','CALENDAR');
check({expected:'20250101'},'WAIT','CALENDAR');
check({market:'OTHER'},'WAIT','INPUT');
assert.deepEqual(historyReadiness(base),historyReadiness(base));
console.log('PASS 13 synthetic research inventory cases; no order authorization');
