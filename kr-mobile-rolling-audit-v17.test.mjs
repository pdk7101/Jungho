import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {inventoryMobileDates,readRollingMobileGapPlan as rolling} from './kr-mobile-rolling-audit-v17.mjs';
import {normalizeCandidate} from './kr-mobile-candidate-worker-v17.mjs';
import {readMobileGapPlan} from './kr-mobile-gap-plan-v17.mjs';
const DAY=86400000,start=Date.UTC(2026,11,22),symbols=['329200','0167B0','469070','0131V0','455030','278530'];
const key=t=>new Date(t).toISOString().slice(0,10).replaceAll('-','');
function synthetic(days){
 const sessions={};for(let i=0;i<days;i++){const t=start+i*DAY; sessions[key(t)]=[0,6].includes(new Date(t).getUTCDay())?null:{open:540,ready:990};}
 return {verified:true,source:'synthetic test calendar only',sessions};
}
const dateAt=i=>key(start+i*DAY);
const nowAt=i=>new Date(start+i*DAY+8*3600000);
function fixture(calendar,until,skip=[]){
 const sql=new DatabaseSync(':memory:');sql.exec("CREATE TABLE kr_mobile_candidate_v17(trade_date TEXT PRIMARY KEY,payload TEXT,received_at TEXT); CREATE TABLE portfolio(id INTEGER); INSERT INTO portfolio VALUES(1)");
 const insert=sql.prepare('INSERT INTO kr_mobile_candidate_v17 VALUES(?,?,?)');
 for(const [date,s] of Object.entries(calendar.sessions)){
  if(!s||date>=until||skip.includes(date))continue;
  const at=new Date(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T08:00:00Z');
  const p=normalizeCandidate({schema:'v17-kiwoom-mobile-candidate-1',date,bars:symbols.map(symbol=>({symbol,date,open:100,high:110,low:90,close:105,volume:10}))},at,{sameDayEnabled:true,calendar});
  insert.run(date,JSON.stringify(p),at.toISOString());
 }
 const calls=[];
 const db={prepare(q){assert.match(q,/^SELECT /);return {bind(...args){return {all:async()=>{const results=sql.prepare(q).all(...args);calls.push({q,args,count:results.length});return {success:true,results}}};}};}};
 return {sql,db,calls};
}
test('past 180 days: date inventory finds oldest gap, recent and archive payload reads bounded',async()=>{
 const c=synthetic(370),now=nowAt(369),gap=dateAt(1),{sql,db,calls}=fixture(c,dateAt(369),[gap]);
 await assert.rejects(readMobileGapPlan(db,{now,calendar:c}));
 const p=await rolling(db,{now,calendar:c,sameDayEnabled:true});
 assert.equal(p.nextHistoricalCandidate,gap);assert.equal(p.calendarCoverageComplete,true);assert.equal(p.verified,false);assert.equal(p.signalEligible,false);
 assert.equal(calls.length,3);assert.match(calls[0].q,/^SELECT trade_date FROM/);assert.ok(calls.slice(1).every(x=>x.count<=45));assert.ok(calls[0].count>180);
 assert.equal(sql.prepare('SELECT count(*) n FROM portfolio').get().n,1);sql.close();
});
test('10-year synthetic horizon never hides early missing dates or requires fixed annual start changes',async()=>{
 const c=synthetic(3653),now=nowAt(3652),gap=dateAt(2),{sql,db,calls}=fixture(c,dateAt(3652),[gap]);
 const p=await rolling(db,{now,calendar:c,sameDayEnabled:true});
 assert.equal(p.nextHistoricalCandidate,gap);assert.equal(calls.length,3);assert.ok(calls.slice(1).reduce((a,b)=>a+b.count,0)<=90);assert.ok(calls[0].count>2000);
 assert.equal(sql.prepare('SELECT count(*) n FROM kr_mobile_candidate_v17').get().n,calls[0].count);sql.close();
});
test('current candidate preferred by planner, closed day never proposed, rotating archive windows bounded',()=>{
 const c=synthetic(370),now=nowAt(369);
 const a=inventoryMobileDates({now,calendar:c,dates:[]});
 assert.ok(a.pending.every(d=>c.sessions[d]!==null));assert.equal(a.pending[0],dateAt(0));assert.equal(a.windows.length,2);
 assert.notDeepEqual(a.windows[1],inventoryMobileDates({now:nowAt(368),calendar:c,dates:[]}).windows[1]);
 assert.throws(()=>inventoryMobileDates({now:nowAt(4000),calendar:c,dates:[]}));
});
test('unknown calendar date blocks without database access',async()=>{
 const c=synthetic(370);delete c.sessions[dateAt(20)];
 const p=await rolling({prepare(){throw Error('must not query')}},{now:nowAt(369),calendar:c,sameDayEnabled:true});
 assert.equal(p.calendarCoverageComplete,false);assert.equal(p.nextHistoricalCandidate,null);assert.equal(p.nextSameDayCandidate,null);
});
test('payload corruption within current or rotating window blocks; old holiday row detected globally',async()=>{
 const c=synthetic(370),now=nowAt(369),{sql,db}=fixture(c,dateAt(369));
 const window=inventoryMobileDates({now,calendar:c,dates:[]}).windows[1];
 const archived=Object.keys(c.sessions).find(d=>d>=window.start&&d<=window.end&&c.sessions[d]);
 sql.prepare('UPDATE kr_mobile_candidate_v17 SET payload=? WHERE trade_date=?').run('{}',archived);
 const p=await rolling(db,{now,calendar:c});assert.deepEqual(p.invalid,[archived]);assert.equal(p.nextHistoricalCandidate,null);assert.equal(p.nextSameDayCandidate,null);
 const closed=Object.keys(c.sessions).find(d=>c.sessions[d]===null);
 sql.prepare('INSERT INTO kr_mobile_candidate_v17 VALUES(?,?,?)').run(closed,'{}',now.toISOString());
 const q=await rolling(db,{now,calendar:c});assert.ok(q.unexpected.includes(closed));assert.equal(q.nextHistoricalCandidate,null);sql.close();
});
test('concurrent index/payload disagreement is rejected',async()=>{
 const c=synthetic(370),now=nowAt(369),{sql,db}=fixture(c,dateAt(369));const wrapped={prepare(q){const stmt=db.prepare(q);return {bind(...args){const b=stmt.bind(...args);return {all:async()=>{const r=await b.all();if(q.includes('payload')&&r.results.length)r.results.pop();return r;}}}}}};
 await assert.rejects(rolling(wrapped,{now,calendar:c}),/inventory_changed/);sql.close();
});
import {readFileSync} from 'node:fs';
import {receiveMobileRequest} from './kr-mobile-plan-worker-v17.mjs';
test('opt-in endpoint remains compatible beyond old 180-day limit, latest close first',async()=>{
 const d=JSON.parse(readFileSync(new URL('./kr-mobile-calendar-data-v17.json',import.meta.url),'utf8'));
 // Unpublished synthetic extension is strictly a test fixture.
 d.end='20270701';d.reviewedDate='20270630';
 for(let t=Date.UTC(2027,1,1);t<=Date.UTC(2027,6,1);t+=DAY)d.sessions[key(t)]=[0,6].includes(new Date(t).getUTCDay())?null:{open:540,ready:990};
 const c={verified:true,source:'synthetic only',sessions:d.sessions};
 // Empty candidate DB (including old date) makes pending date selection straightforward.
 const {sql,db}=fixture(c,'20260928');
 const token='a'.repeat(64),env={KR_COLLECTOR_MODE:'candidate',KR_COLLECTOR_PLAN_MODE:'enabled',KR_COLLECTOR_CLOSE_MODE:'scheduled_candidate',KR_COLLECTOR_CALENDAR_MODE:'repo',KR_COLLECTOR_ROLLING_MODE:'enabled',KR_COLLECTOR_TOKEN:token,DB:db};
 const get=()=>new Request('https://example.invalid/collector/kr-plan',{headers:{Authorization:'Bearer '+token}});
 const f=async()=>new Response(JSON.stringify(d));
 let r=await receiveMobileRequest(get(),env,new Date('2027-07-01T07:29:59Z'),f);assert.equal(r.status,200);assert.equal((await r.json()).target,PILOT_START_FOR_TEST);
 r=await receiveMobileRequest(get(),env,new Date('2027-07-01T07:30:00Z'),f);assert.equal(r.status,200);const p=await r.json();assert.equal(p.target,'20270701');assert.equal(p.kind,'same_day');assert.equal(p.signalEligible,false);assert.equal(Object.keys(p).length,8);
 r=await receiveMobileRequest(get(),{...env,KR_COLLECTOR_ROLLING_MODE:'off'},new Date('2027-07-01T07:30:00Z'),f);assert.equal(r.status,503);
 sql.close();
});
const PILOT_START_FOR_TEST='20261222';
