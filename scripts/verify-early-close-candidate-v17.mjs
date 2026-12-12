import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const s=await fs.readFile(new URL('../private-portfolio-sync-early-close-candidate-v17.js',import.meta.url),'utf8');
const f=new Function(s.replace('export default {','const worker={')+'\nreturn {closeSchedule,completeKRClose,repairSessions,KR_CODES,scheduledUSCalendar};')();
const at=(d,h,early=true)=>f.closeSchedule(Date.parse(d+'T'+h+':00+09:00'),early);
for(const [d,h,kr,us] of [["2026-12-15","05:20",true,false],["2026-12-15","05:40",false,false],["2026-12-15","06:40",false,true],["2026-07-14","05:40",false,true],["2026-07-14","06:40",false,false],["2026-12-15","08:30",true,true],["2026-12-15","18:00",true,false],["2026-12-15","20:00",true,false],["2026-12-15","22:00",true,false],["2026-12-13","06:40",false,false],["2026-12-12","06:40",false,true],["2026-12-15","07:00",false,false]]){const p=at(d,h);assert.equal(p?.kr||false,kr);assert.equal(p?.us||false,us);}
assert.equal(at('2026-12-15','07:00',false).us,true);assert.equal(at('2026-12-15','05:20',false),null);
assert.equal(f.scheduledUSCalendar.closeContext(new Date('2026-12-15T05:30:00+09:00')).expected,'20261211');
assert.equal(f.scheduledUSCalendar.closeContext(new Date('2026-12-15T06:40:00+09:00')).expected,'20261214');
assert.equal(f.scheduledUSCalendar.closeContext(new Date('2026-07-14T05:40:00+09:00')).expected,'20260713');
const day='20261211',official=Object.fromEntries(Object.keys(f.KR_CODES).map(id=>[id,{source:'KRX 공식 확정 종가',date:'2026-12-11',amount:1000}])),stored=Object.values(f.KR_CODES).map(symbol=>({symbol,trade_date:day})),plan={instruments:[{venue:'KOSDAQ',symbol:'321370'},{venue:'KRX-ETF',symbol:'123456'}]},dynamic=plan.instruments.map(i=>({id:'KR:'+i.venue+':'+i.symbol,trade_date:day,close:1000}));
assert.ok(f.completeKRClose(day,official,stored,dynamic,plan));assert.ok(!f.completeKRClose(day,official,stored.slice(1),dynamic,plan));assert.ok(!f.completeKRClose(day,official,stored,dynamic.slice(1),plan));assert.ok(!f.completeKRClose(day,{...official,sensor:{...official.sensor,date:'2026-12-10'}},stored,dynamic,plan));assert.ok(!f.completeKRClose('20261212',official,stored,dynamic,plan));
console.log('PASS early schedule, daylight saving, prior confirmed close, complete-only KRX skip and legacy gate');
