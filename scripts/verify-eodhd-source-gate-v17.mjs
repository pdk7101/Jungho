// Development-only assessment. Synthetic bars only; no fetch, credentials, DB, orders or runtime integration.
// Contract references:
// https://eodhd.com/financial-apis/api-for-historical-data-and-volumes
// https://eodhd.com/financial-apis/api-limits
// https://eodhd.com/help/methodology
// Published EOD fields: raw OHLC; adjusted_close is not the original close;
// volume may be split-adjusted. Neither documentation nor HTTP success proves KRX finality.
import assert from 'node:assert/strict';
import {validateKRBar} from '../kr-history-store-v17.mjs';
import {analyzeKRHistory} from '../kr-history-analysis-v17.mjs';
import {krHistorySessions,KR_REVIEWED_SCHEDULE_2026 as calendar} from '../kr-calendar-v17.mjs';

const phase=krHistorySessions(new Date('2026-12-22T08:30:00Z'),calendar);
assert.equal(phase.confirmed,true);
assert.equal(phase.expected,'20261222');
assert.equal(phase.nextSession,'20261223');
const symbols=['329200','0167B0','469070','0131V0','455030','278530','0229F0','228810','003280','321370'];
assert.equal(new Set(symbols).size,10);
const asOf=phase.expected;
const dates=new Set(phase.sessions);
const iso=d=>d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6);
// Test-only shape adapter. No actual EODHD symbol coverage is asserted.
function candidateRows(symbol,rows){
 if(!symbols.includes(symbol)||!Array.isArray(rows)||rows.length!==40)return null;
 const seen=new Set(),bars=[];
 for(const r of rows){
  if(!r||typeof r.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date))return null;
  const date=r.date.replaceAll('-','');
  if(!dates.has(date)||seen.has(date))return null;
  const b=validateKRBar({code:symbol,date,open:r.open,high:r.high,low:r.low,close:r.close,volume:r.volume},asOf);
  if(!b)return null;
  seen.add(date);bars.push({...b,code:b.symbol});
 }
 return bars.sort((a,b)=>a.date.localeCompare(b.date));
}
function compareWithOfficial(symbol,raw,official){
 const rows=candidateRows(symbol,raw);
 if(!rows||!Array.isArray(official)||official.length!==40)return false;
 const ref=new Map();
 for(const r of official){
  const b=validateKRBar(r,asOf);
  if(!b||b.symbol!==symbol||!dates.has(b.date)||ref.has(b.date))return false;
  ref.set(b.date,b);
 }
 // Exact price AND volume comparison, never use adjusted_close or infer a holiday from a missing row.
 for(const r of rows){
  const b=ref.get(r.date);
  if(!b||['open','high','low','close','volume'].some(k=>r[k]!==b[k]))return false;
 }
 // This proves only fixture parity, not provider authority. No result can enter V17 in this test.
 const a=analyzeKRHistory({symbol,rows,expected:asOf,sessions:phase.sessions,calendarConfirmed:true});
 return a.ok===true;
}
let comparisons=0;
for(const symbol of symbols){
 const official=phase.sessions.map((date,i)=>({code:symbol,date,open:10000+i,high:10100+i,low:9900+i,close:10010+i,volume:100+i}));
 const raw=official.map(r=>({date:iso(r.date),open:r.open,high:r.high,low:r.low,close:r.close,adjusted_close:r.close-1000,volume:r.volume}));
 // The adjusted close differs deliberately: original close must be used.
 assert.equal(compareWithOfficial(symbol,raw,official),true); comparisons++;
 for(const rows of [
  raw.slice(1),
  [...raw.slice(0,-1),raw[0]],
  [...raw.slice(0,-1),{...raw.at(-1),date:'2026-12-23'}],
  [...raw.slice(0,-1),{...raw.at(-1),close:raw.at(-1).close+1}],
  [...raw.slice(0,-1),{...raw.at(-1),volume:raw.at(-1).volume*2}],
  [...raw.slice(0,-1),{...raw.at(-1),close:raw.at(-1).adjusted_close}],
  [...raw.slice(0,-1),{...raw.at(-1),close:String(raw.at(-1).close)}]
 ]){assert.equal(compareWithOfficial(symbol,rows,official),false);comparisons++}
 assert.equal(compareWithOfficial(symbol,raw,null),false);comparisons++;
 assert.equal(compareWithOfficial(symbol,raw,official.slice(1)),false);comparisons++;
}
// A conservative 20 calls / UTC day budget. Simulated only; no new schedule.
// Entire exchange bulk request (100 calls) cannot fit. Already stored or successful symbols are skipped.
// After 429 nothing is retried in that UTC day; after unknown failures only unresolved symbols are candidates.
function simulatedPlan({spent=0,verified=[],attempted=[],rateLimited=false}={}){
 if(rateLimited||!Number.isSafeInteger(spent)||spent<0||spent>=20)return [];
 const known=new Set(verified),tried=new Map();
 for(const s of attempted)tried.set(s,(tried.get(s)||0)+1);
 return symbols.filter(s=>!known.has(s)&&(tried.get(s)||0)<2).slice(0,20-spent);
}
assert.deepEqual(simulatedPlan(),symbols);
assert.deepEqual(simulatedPlan({spent:10,verified:symbols.slice(0,8),attempted:symbols}),symbols.slice(8));
assert.equal(simulatedPlan({spent:19,attempted:symbols}).length,1);
assert.equal(simulatedPlan({spent:20}).length,0);
assert.equal(simulatedPlan({spent:5,rateLimited:true}).length,0);
assert.equal(simulatedPlan({spent:10,verified:symbols}).length,0);
assert.equal(simulatedPlan({spent:18,attempted:[...symbols,...symbols.slice(0,8)]}).length,2);
assert.equal(simulatedPlan({spent:20,attempted:[...symbols,...symbols]}).length,0);
assert.ok(100>20);
console.log('PASS '+comparisons+' synthetic parity and rejection checks, 9 quota assertions; no network, DB or trading. Real symbol coverage, actual KRX finality and free entitlement remain unverified. No integration.');
