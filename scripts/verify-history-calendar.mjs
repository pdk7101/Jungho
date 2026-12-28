import assert from 'node:assert/strict';
import {historyCalendar as run} from '../research/history-calendar.mjs';
const sessions={};for(let i=0;i<400;i++){const d=new Date(Date.UTC(2025,0,1+i));sessions[d.toISOString().slice(0,10).replaceAll('-','')]=[0,6].includes(d.getUTCDay())?null:{open:540,ready:990};}
const expected=Object.keys(sessions).filter(k=>sessions[k]).at(-1),calendar={verified:true,source:'synthetic fixture',sessions};
const input={calendar,expected};const a=run(input);assert.equal(a.status,'CALENDAR_READY');assert.equal(a.sessions.length,252);assert.equal(a.sessions.at(-1),expected);
const missing={...sessions};delete missing[a.sessions[100]];assert.equal(run({...input,calendar:{...calendar,sessions:missing}}).reason,'COVERAGE');
assert.equal(run({...input,calendar:{...calendar,verified:false}}).reason,'INPUT');
assert.equal(run({...input,expected:'20250230'}).reason,'DATE');
assert.equal(run({...input,expected:'20250104'}).reason,'EXPECTED_CLOSED');
assert.deepEqual(a.orders,[]);console.log('Historical calendar checks passed');
