import assert from 'node:assert/strict';
import {analyzeKRHistory} from '../kr-history-analysis-v17.mjs';
const sessions=[];for(let d=new Date('2026-09-01T00:00:00Z');sessions.length<40;d.setUTCDate(d.getUTCDate()+1))if(![0,6].includes(d.getUTCDay()))sessions.push(d.toISOString().slice(0,10).replaceAll('-',''));
const symbol='329200',rows=sessions.map((date,i)=>({code:symbol,date,open:100+i,high:101+i,low:99+i,close:100+i,volume:100+i}));
const args={symbol,rows,expected:sessions.at(-1),sessions,calendarConfirmed:true};
const x=analyzeKRHistory(args);assert.equal(x.ok,true);assert.equal(x.trend.ma5,137);assert.equal(x.trend.ma20,129.5);assert.equal(x.trend.previousMa20,128.5);assert.equal(x.low20,119);assert.equal(x.high20,140);assert.equal(x.previousVolumeAverage,128.5);assert.equal(x.trend.maRising,true);
assert.equal(analyzeKRHistory({...args,calendarConfirmed:false}).ok,false);
assert.equal(analyzeKRHistory({...args,rows:rows.slice(1)}).ok,false);
assert.equal(analyzeKRHistory({...args,rows:[...rows,{...rows[0],volume:1}]}).ok,false);
console.log('PASS KR analysis arithmetic and missing/conflicting session gates');

 
// Regression: the previous confirmed close remains a reference only, never a
// fabricated current-session bar. A real new bar rolls the 40-session window.
{
 const {storeKRHistory}=await import('../kr-history-store-v17.mjs');
 const {KR_REVIEWED_SCHEDULE_2026}=await import('../kr-calendar-v17.mjs');
 const dates=Object.entries(KR_REVIEWED_SCHEDULE_2026.sessions).filter(([d,v])=>v&&d<='20261203').map(([d])=>d).sort().slice(-41);
 assert.equal(dates.length,41);
 assert.equal(dates.at(-2),'20261202');
 assert.equal(dates.at(-1),'20261203');
 const make=(date,close)=>({code:symbol,date,open:close,high:close+1,low:close-1,close,volume:100});
 const persisted=new Map(dates.slice(0,-1).map(date=>[date,make(date,100)]));
 const db={prepare(sql){return {async run(){},bind(...values){return {sql,values}}}},async batch(items){for(const {sql,values:[code,date,open,high,low,close,volume]} of items){assert.match(sql,/ON CONFLICT\(symbol,trade_date\) DO NOTHING/);if(!persisted.has(date))persisted.set(date,{code,date,open,high,low,close,volume});}}};
 const analyze=(window)=>analyzeKRHistory({symbol,rows:[...persisted.values()],expected:window.at(-1),sessions:window,calendarConfirmed:true});
 const prior=analyze(dates.slice(0,-1));
 assert.equal(prior.ok,true);
 assert.equal(prior.close,100);
 assert.equal(prior.trend.ma5,100);
 assert.equal(prior.trend.ma20,100);
 await storeKRHistory(db,[],dates.at(-1));
 assert.equal(persisted.size,40);
 assert.equal(analyze(dates.slice(1)).ok,false);
 assert.equal(persisted.has(dates.at(-1)),false);
 const fresh=make(dates.at(-1),120);
 await storeKRHistory(db,[fresh],dates.at(-1));
 const latest=analyze(dates.slice(1));
 assert.equal(latest.ok,true);
 assert.equal(latest.date,'20261203');
 assert.equal(latest.close,120);
 assert.equal(latest.trend.ma5,104);
 assert.equal(latest.trend.ma20,101);
 assert.equal(latest.trend.previousMa5,100);
 assert.equal(latest.trend.previousMa20,100);
 await storeKRHistory(db,[fresh,make(dates.at(-2),99)],dates.at(-1));
 assert.equal(persisted.size,41);
 assert.deepEqual(analyze(dates.slice(1)),latest);
 console.log('PASS confirmed daily bar persistence, no fabricated fallback, rolling MA5/MA20 and replay protection (synthetic DB)');
}
