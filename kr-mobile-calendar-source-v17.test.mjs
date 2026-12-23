import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseReviewedCalendar,calendarForRequest,CALENDAR_URL} from './kr-mobile-calendar-source-v17.mjs';
import {receiveMobileRequest} from './kr-mobile-plan-worker-v17.mjs';
import {DatabaseSync} from 'node:sqlite';
const doc=()=>JSON.parse(readFileSync(new URL('./kr-mobile-calendar-data-v17.json',import.meta.url),'utf8'));
const now=new Date('2026-12-23T08:00:00Z'),token='a'.repeat(64);
const env={KR_COLLECTOR_MODE:'candidate',KR_COLLECTOR_PLAN_MODE:'enabled',KR_COLLECTOR_CLOSE_MODE:'scheduled_candidate',KR_COLLECTOR_CALENDAR_MODE:'repo',KR_COLLECTOR_TOKEN:token};
const resp=x=>new Response(JSON.stringify(x),{status:200,headers:{'Content-Type':'application/json'}});
test('reviewed data covers public holiday and special session, no inferred day',()=>{
 const c=parseReviewedCalendar(doc(),now);
 assert.equal(c.sessions['20261225'],null);assert.equal(c.sessions['20261231'],null);assert.equal(c.sessions['20270101'],null);
 assert.deepEqual(c.sessions['20270104'],{open:600,ready:990});assert.equal(c.sessions['20270201'],undefined);
});
test('missing date, invalid review or weekend, malformed hours and extra fields rejected',()=>{
 for(const change of [d=>delete d.sessions['20261223'],d=>d.sessions['20261223']={open:540,ready:10},d=>d.sessions['20261226']={open:540,ready:990},d=>d.reviewedDate='20261224',d=>d.start='20260929',d=>d.sessions['20261223'].verified=true,d=>d.source='']){
  const d=doc();change(d);assert.throws(()=>parseReviewedCalendar(d,now));
 }
});
test('trusted fixed URL, read-only download, no keys forwarded, no stale fallback',async()=>{
 let calls=0;
 const f=async(url,opts)=>{calls++;assert.equal(url,CALENDAR_URL);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');assert.deepEqual(opts.headers,{Accept:'application/json'});return resp(doc());};
 assert.equal((await calendarForRequest(env,now,f)).end,'20270131');assert.equal(calls,1);
 assert.equal((await calendarForRequest({},now,()=>{throw Error('must not fetch')})).sessions['20261225'],null);
 await assert.rejects(calendarForRequest(env,now,async()=>new Response('missing',{status:404})));
 await assert.rejects(calendarForRequest(env,now,async()=>new Response('x'.repeat(262145))));
 await assert.rejects(calendarForRequest(env,now,async()=>{throw Error('offline')}));
 await assert.rejects(calendarForRequest({...env,KR_COLLECTOR_CALENDAR_MODE:'unknown'},now,f));
});
test('updated schedule is used by both plan and upload with no APK or Worker code change',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec('CREATE TABLE kr_mobile_candidate_v17(trade_date TEXT PRIMARY KEY,payload TEXT,received_at TEXT)');
 const db={prepare(q){return {args:[],bind(...args){this.args=args;return this;},async all(){return {success:true,results:sql.prepare(q).all(...this.args)}},async run(){return {meta:{changes:sql.prepare(q).run(...this.args).changes}}},async first(){return sql.prepare(q).get(...this.args)}};}};
 const e={...env,DB:db},headers={Authorization:'Bearer '+token};
 const get=()=>new Request('https://example.invalid/collector/kr-plan',{headers});
 const date='20261223',symbols=['329200','0167B0','469070','0131V0','455030','278530'];
 const upload=()=>new Request('https://example.invalid/collector/kr-candidate',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({schema:'v17-kiwoom-mobile-candidate-1',date,bars:symbols.map(symbol=>({symbol,date,open:100,high:110,low:90,close:105,volume:10}))})});
 const standard=async()=>resp(doc());const closed=async()=>{const d=doc();d.sessions[date]=null;return resp(d)};
 let r=await receiveMobileRequest(get(),e,now,standard);assert.equal((await r.json()).target,date);
 r=await receiveMobileRequest(get(),e,now,closed);assert.equal((await r.json()).target,'20261222');
 assert.equal((await receiveMobileRequest(upload(),e,now,closed)).status,400);
 assert.equal(sql.prepare('SELECT count(*) n FROM kr_mobile_candidate_v17').get().n,0);
 assert.equal((await receiveMobileRequest(upload(),e,now,standard)).status,200);
 let stored=JSON.parse(sql.prepare('SELECT payload FROM kr_mobile_candidate_v17').get().payload);assert.equal(stored.verified,false);assert.equal(stored.signalEligible,false);
 assert.equal((await receiveMobileRequest(get(),e,now,async()=>{throw Error('offline')})).status,503);
 assert.equal((await receiveMobileRequest(upload(),e,now,async()=>{throw Error('offline')})).status,503);
 let calls=0;
 const unauthorized=new Request('https://example.invalid/collector/kr-plan',{headers:{Authorization:'Bearer '+'b'.repeat(64)}});
 assert.equal((await receiveMobileRequest(unauthorized,e,now,async()=>{calls++;return resp(doc())})).status,401);assert.equal(calls,0);
 sql.close();
});
test('future dates can be added as explicit reviewed data, without code changes',()=>{
 const d=doc();d.end='20270201';d.reviewedDate='20270120';d.sessions['20270201']={open:540,ready:990};
 // Synthetic extension for testing only; never publish as an actual trading calendar.
 assert.deepEqual(parseReviewedCalendar(d,new Date('2027-01-21T02:00:00Z')).sessions['20270201'],{open:540,ready:990});
});
